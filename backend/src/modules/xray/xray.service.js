import { resolveExperimentLanguage } from '../../shared/language/language.js';
import {
  notFoundError,
  runNotCompleteError,
  validationError,
} from '../../shared/errors/app-error.js';
import { findOwnedExperimentOrThrow } from '../experiments/ownership.js';
import { ExperimentRunModel } from '../runs/experiment-run.model.js';
import { SimulationModel } from '../simulations/simulation.model.js';
import { AssessmentModel } from '../assessments/assessment.model.js';
import { xraySuggestionOutputSchema } from './xray.schemas.js';
import { isVerbatimPassage, stripQuotes, triggerMatchesPassage } from './xray.text.js';

export const XRAY_PROMPT_VERSION = 'xray-passage-suggestion-v2';
const MAX_EVIDENCE_ANSWERS = 6;

/**
 * Collects persisted learner evidence linked to a verbatim passage of one tested explanation.
 * Observed evidence = graded learner answers; inferred link = the simulation's misconception
 * trigger that points at this passage. Both are returned separately so the UI never conflates them.
 */
export async function collectPassageEvidence({ run, explanationId, passage }) {
  const [simulations, assessments] = await Promise.all([
    SimulationModel.find({
      experimentRunId: run._id,
      explanationId,
      status: 'Completed',
    }).lean(),
    AssessmentModel.find({
      experimentRunId: run._id,
      explanationId,
      status: 'Completed',
    }).lean(),
  ]);

  const learnerName = new Map(
    (run.learnerSnapshots ?? []).map((l) => [String(l.learnerId), l.name])
  );

  const inferredLinks = [];
  for (const sim of simulations) {
    (sim.misconceptions ?? []).forEach((misconception, index) => {
      if (triggerMatchesPassage(misconception.triggerInExplanation, passage)) {
        inferredLinks.push({
          learnerId: String(sim.learnerId),
          learnerName: learnerName.get(String(sim.learnerId)) ?? '',
          misconceptionIndex: index,
          concept: misconception.concept,
          description: misconception.description,
        });
      }
    });
  }

  const linkedLearners = new Set(inferredLinks.map((link) => link.learnerId));
  const observedAnswers = [];
  for (const assessment of assessments) {
    if (!linkedLearners.has(String(assessment.learnerId))) continue;
    const scoreById = new Map(
      (assessment.scores?.perQuestion ?? []).map((item) => [item.questionId, item])
    );
    const questionById = new Map((assessment.questions ?? []).map((q) => [q.questionId, q]));
    for (const answer of assessment.answers ?? []) {
      const grade = scoreById.get(answer.questionId);
      const flagged = answer.reflectsMisconception || grade?.correctness === 'incorrect';
      if (!flagged) continue;
      observedAnswers.push({
        learnerId: String(assessment.learnerId),
        learnerName: learnerName.get(String(assessment.learnerId)) ?? '',
        questionId: answer.questionId,
        question: questionById.get(answer.questionId)?.prompt ?? '',
        responseText: answer.responseText,
        correctness: grade?.correctness ?? null,
        score: typeof grade?.score === 'number' ? grade.score : null,
        graderRationale: grade?.rationale ?? '',
      });
    }
  }

  return {
    inferredLinks,
    observedAnswers: observedAnswers.slice(0, MAX_EVIDENCE_ANSWERS),
  };
}

function buildPrompts({ experimentSnapshot, explanationSnapshot, passage, evidence, instruction }) {
  const systemPrompt = [
    'You are an instructional design assistant in the Ather virtual educational laboratory.',
    'A teacher explanation was tested on virtual learners. One verbatim passage is linked to simulated misconceptions.',
    'Propose a targeted rewrite of ONLY that passage, to be reviewed by the teacher.',
    'Rules:',
    '1. Address only the misconceptions listed in the evidence; do not invent new learner errors.',
    '2. Write the revised passage and rationale in the experiment language, at the same education level, with scientific accuracy. originalPassage stays a verbatim quotation.',
    '3. The rewrite must be able to replace the passage in place.',
    '4. Return strictly valid JSON with no extra text:',
    '{ "revisedPassage": "string", "rationale": "string", "addressedMisconceptions": ["string"] }',
  ].join('\n');

  const userPrompt = JSON.stringify({
    experiment: {
      subject: experimentSnapshot?.subject ?? '',
      educationLevel: experimentSnapshot?.educationLevel ?? '',
      concept: experimentSnapshot?.concept ?? '',
      learningObjectives: experimentSnapshot?.learningObjectives ?? [],
    },
    explanationTitle: explanationSnapshot.title,
    explanationContent: explanationSnapshot.content,
    passage,
    linkedMisconceptions: evidence.inferredLinks.map((link) => ({
      concept: link.concept,
      description: link.description,
    })),
    observedLearnerAnswers: evidence.observedAnswers.map((answer) => ({
      question: answer.question,
      responseText: answer.responseText,
      correctness: answer.correctness,
    })),
    teacherInstruction: instruction ?? '',
  });

  return { systemPrompt, userPrompt };
}

export function createXrayService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  return {
    /**
     * POST /api/v1/ai/xray-suggestion — proposal-only; NEVER mutates any document.
     */
    async suggestPassageRevision(userId, { runId, explanationId, passage, instruction }) {
      const run = await ExperimentRunModel.findById(runId).lean();
      if (!run) throw notFoundError('Run not found.');
      await findOwnedExperimentOrThrow({ experimentId: String(run.experimentId), userId });
      if (run.status !== 'Completed') throw runNotCompleteError();

      const explanationSnapshot = (run.explanationSnapshots ?? []).find(
        (snap) => String(snap.explanationId) === String(explanationId)
      );
      if (!explanationSnapshot) throw notFoundError('Explanation was not tested in this run.');

      const cleanPassage = stripQuotes(passage);
      if (!isVerbatimPassage(explanationSnapshot.content, cleanPassage)) {
        throw validationError({
          passage: 'The passage must be quoted verbatim from the tested explanation.',
        });
      }

      const evidence = await collectPassageEvidence({
        run,
        explanationId: explanationSnapshot.explanationId,
        passage: cleanPassage,
      });
      if (evidence.inferredLinks.length === 0) {
        throw validationError({
          passage: 'No simulated learner evidence is linked to this passage.',
        });
      }

      const { systemPrompt, userPrompt } = buildPrompts({
        experimentSnapshot: run.experimentSnapshot,
        explanationSnapshot,
        passage: cleanPassage,
        evidence,
        instruction,
      });

      const { data, metadata } = await aiProvider.generateStructured({
        operation: 'xray_suggestion',
        language: resolveExperimentLanguage(run.experimentSnapshot),
        systemPrompt,
        userPrompt,
        schema: xraySuggestionOutputSchema,
        promptVersion: XRAY_PROMPT_VERSION,
        temperature: 0.3,
        maxOutputTokens,
        contextMetadata: {
          userId: String(userId),
          runId: String(run._id),
          explanationId: String(explanationSnapshot.explanationId),
          route: 'POST /ai/xray-suggestion',
        },
        mockInput: {
          passage: cleanPassage,
          concept: run.experimentSnapshot?.concept ?? '',
          misconceptions: evidence.inferredLinks.map((link) => link.description),
          instruction,
        },
      });

      logger?.info('ai.xray_suggestion_generated', {
        userId: String(userId),
        runId: String(run._id),
        provider: metadata.provider,
        model: metadata.model,
      });

      return {
        suggestion: {
          originalPassage: cleanPassage,
          revisedPassage: data.revisedPassage,
          rationale: data.rationale,
          addressedMisconceptions: data.addressedMisconceptions,
        },
        evidence,
        language: resolveExperimentLanguage(run.experimentSnapshot),
        generatedBy: metadata.provider === 'mock' ? 'mock' : 'ai',
      };
    },
  };
}
