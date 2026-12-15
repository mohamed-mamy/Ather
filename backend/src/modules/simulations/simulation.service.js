import { resolveExperimentLanguage } from '../../shared/language/language.js';
import { toSafeRunFailure } from '../../shared/errors/app-error.js';
import { SimulationModel } from './simulation.model.js';
import { learnerSimulationOutputSchema } from './simulation.schemas.js';

export const SIMULATION_PROMPT_VERSION = 'stage3-learning-simulation-v3';
const SIMULATION_TEMPERATURE = 0.25;

function buildIsolatedSimulationPrompts({
  experimentSnapshot,
  explanationSnapshot,
  learnerSnapshot,
  initialState,
  conceptAnalysis,
}) {
  // Strictly filter Stage 1 analysis to ONLY the target explanation — never pass sibling explanations
  const explanationAnalysis = (conceptAnalysis?.explanationAnalyses ?? []).find(
    (entry) => String(entry.explanationId) === String(explanationSnapshot.explanationId)
  );

  const systemPrompt = [
    'You are the Stage 3 Independent Learning Simulation Engine for the Ather virtual educational laboratory.',
    'Simulate how ONE virtual learner responds to ONE teacher explanation from a clean reset baseline.',
    'Rules:',
    '1. Ground every finding strictly in the explanation text, examples, analogies, learning objectives, and the learner profile.',
    '2. Assume zero prior exposure to any other explanation of this concept.',
    '3. Keep the learner fixed profile traits unchanged.',
    '4. For each misconception, "triggerInExplanation" must be a short quote copied VERBATIM from the explanation content that most plausibly triggered it, or an empty string when no specific passage is responsible. Never paraphrase it.',
    '5. Return strictly valid JSON with no extra text:',
    '{',
    '  "learningProcess": [{ "stage": "string", "observation": "string" }],',
    '  "understoodConcepts": ["string"],',
    '  "misunderstoodConcepts": ["string"],',
    '  "misconceptions": [{ "concept": "string", "description": "string", "triggerInExplanation": "string" }],',
    '  "errorsMade": ["string"],',
    '  "keyIdeaUnderstanding": [{ "idea": "string", "level": "strong|partial|weak|none", "evidence": "string" }],',
    '  "ideaConnections": "string",',
    '  "theoryToApplicationTransition": "string",',
    '  "groundedRationale": "string"',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    experiment: {
      subject: experimentSnapshot.subject,
      educationLevel: experimentSnapshot.educationLevel,
      concept: experimentSnapshot.concept,
      description: experimentSnapshot.description ?? '',
      learningObjectives: experimentSnapshot.learningObjectives ?? [],
      prerequisites: experimentSnapshot.prerequisites ?? [],
    },
    conceptAnalysis: {
      keyIdeas: conceptAnalysis?.keyIdeas ?? [],
      requiredInformation: conceptAnalysis?.requiredInformation ?? [],
      targetSkills: conceptAnalysis?.targetSkills ?? [],
      relatedConcepts: conceptAnalysis?.relatedConcepts ?? [],
      evaluationCriteria: conceptAnalysis?.evaluationCriteria ?? [],
      targetExplanationAnalysis: explanationAnalysis
        ? {
            coreClaims: explanationAnalysis.coreClaims ?? [],
            pedagogicalApproach: explanationAnalysis.pedagogicalApproach ?? '',
            potentialFrictionPoints: explanationAnalysis.potentialFrictionPoints ?? [],
          }
        : null,
    },
    explanation: {
      title: explanationSnapshot.title,
      content: explanationSnapshot.content,
      examples: explanationSnapshot.examples ?? [],
      analogies: explanationSnapshot.analogies ?? [],
      teachingMethod: explanationSnapshot.teachingMethod ?? '',
      sequence: explanationSnapshot.sequence ?? 0,
    },
    learnerBaseline: {
      name: learnerSnapshot.name,
      description: learnerSnapshot.description ?? '',
      cognitiveProfile: initialState.cognitiveProfile,
      initialKnowledge: initialState.initialKnowledge,
      strengths: initialState.strengths,
      weaknesses: initialState.weaknesses,
      commonMisconceptions: initialState.commonMisconceptions,
      learningBehavior: initialState.learningBehavior,
      responsePatterns: initialState.responsePatterns,
      baselineReset: true,
      priorExplanationExposure: false,
    },
  });

  return { systemPrompt, userPrompt };
}

async function runWithConcurrency(items, concurrency, workerFn) {
  const limit = Math.max(1, Number(concurrency) || 1);
  let cursor = 0;
  let firstError = null;

  async function worker() {
    while (true) {
      if (firstError) {
        return;
      }
      const index = cursor;
      cursor += 1;
      if (index >= items.length) {
        return;
      }
      try {
        await workerFn(items[index]);
      } catch (error) {
        if (!firstError) {
          firstError = error;
        }
        return;
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);

  if (firstError) {
    throw firstError;
  }
}

export function createSimulationService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  async function simulateSinglePair(run, explanationSnapshot, learnerSnapshot) {
    const filter = {
      experimentRunId: run._id,
      explanationId: explanationSnapshot.explanationId,
      learnerId: learnerSnapshot.learnerId,
    };

    const existing = await SimulationModel.findOne(filter).lean();
    if (existing?.status === 'Completed') {
      logger?.info('simulation.stage3_pair_skipped_completed', {
        runId: String(run._id),
        explanationId: String(explanationSnapshot.explanationId),
        learnerId: String(learnerSnapshot.learnerId),
      });
      return existing;
    }

    const startedAt = new Date();
    const initialState = existing?.initialState ?? {
      learnerId: learnerSnapshot.learnerId,
      learnerName: learnerSnapshot.name,
      cognitiveProfile: learnerSnapshot.cognitiveProfile ?? '',
      initialKnowledge: learnerSnapshot.initialKnowledge ?? '',
      strengths: [...(learnerSnapshot.strengths ?? [])],
      weaknesses: [...(learnerSnapshot.weaknesses ?? [])],
      commonMisconceptions: [...(learnerSnapshot.commonMisconceptions ?? [])],
      learningBehavior: learnerSnapshot.learningBehavior ?? '',
      responsePatterns: learnerSnapshot.responsePatterns ?? '',
      baselineReset: true,
      priorExplanationExposure: false,
      initializedAt: startedAt,
    };

    await SimulationModel.updateOne(
      filter,
      {
        $set: {
          status: 'Running',
          startedAt,
          errorCode: null,
          errorDetails: null,
        },
      }
    );

    const { systemPrompt, userPrompt } = buildIsolatedSimulationPrompts({
      experimentSnapshot: run.experimentSnapshot,
      explanationSnapshot,
      learnerSnapshot,
      initialState,
      conceptAnalysis: run.conceptAnalysis,
    });

    try {
      const { data, metadata } = await aiProvider.generateStructured({
        operation: 'learner_simulation',
        language: resolveExperimentLanguage(run.experimentSnapshot),
        systemPrompt,
        userPrompt,
        schema: learnerSimulationOutputSchema,
        promptVersion: SIMULATION_PROMPT_VERSION,
        temperature: SIMULATION_TEMPERATURE,
        maxOutputTokens,
        contextMetadata: {
          runId: String(run._id),
          experimentId: String(run.experimentId),
          explanationId: String(explanationSnapshot.explanationId),
          learnerId: String(learnerSnapshot.learnerId),
          stage: 'Simulating',
        },
        mockInput: {
          experimentSnapshot: run.experimentSnapshot,
          explanationSnapshot,
          learnerSnapshot,
          conceptAnalysis: run.conceptAnalysis,
        },
      });

      const completedAt = new Date();
      const updated = await SimulationModel.findOneAndUpdate(
        filter,
        {
          $set: {
            status: 'Completed',
            learningProcess: data.learningProcess,
            understoodConcepts: data.understoodConcepts,
            misunderstoodConcepts: data.misunderstoodConcepts,
            misconceptions: data.misconceptions,
            simulationOutput: {
              errorsMade: data.errorsMade,
              keyIdeaUnderstanding: data.keyIdeaUnderstanding,
              ideaConnections: data.ideaConnections,
              theoryToApplicationTransition: data.theoryToApplicationTransition,
              groundedRationale: data.groundedRationale,
            },
            generationMetadata: metadata,
            errorCode: null,
            errorDetails: null,
            completedAt,
          },
        },
        { new: true }
      ).lean();

      logger?.info('simulation.stage3_pair_completed', {
        runId: String(run._id),
        explanationId: String(explanationSnapshot.explanationId),
        learnerId: String(learnerSnapshot.learnerId),
        durationMs: completedAt.getTime() - startedAt.getTime(),
        provider: metadata.provider,
        model: metadata.model,
      });

      return updated;
    } catch (error) {
      const safeFailure = toSafeRunFailure(error);
      await SimulationModel.updateOne(filter, {
        $set: {
          status: 'Failed',
          errorCode: safeFailure.code,
          errorDetails: safeFailure.message,
        },
      });

      logger?.error('simulation.stage3_pair_failed', {
        runId: String(run._id),
        explanationId: String(explanationSnapshot.explanationId),
        learnerId: String(learnerSnapshot.learnerId),
        errorCode: safeFailure.code,
      });

      throw error;
    }
  }

  return {
    simulateSinglePair,

    async simulateAllPairs(run, { concurrency = config?.worker?.concurrency ?? 2 } = {}) {
      const pairs = [];
      for (const explanationSnapshot of run.explanationSnapshots ?? []) {
        for (const learnerSnapshot of run.learnerSnapshots ?? []) {
          pairs.push({ explanationSnapshot, learnerSnapshot });
        }
      }

      await runWithConcurrency(pairs, concurrency, ({ explanationSnapshot, learnerSnapshot }) =>
        simulateSinglePair(run, explanationSnapshot, learnerSnapshot)
      );

      return { totalPairs: pairs.length };
    },
  };
}
