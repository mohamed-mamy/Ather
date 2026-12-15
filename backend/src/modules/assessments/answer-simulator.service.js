import { resolveExperimentLanguage } from '../../shared/language/language.js';
import { aiProviderError, invalidStateError, toSafeRunFailure } from '../../shared/errors/app-error.js';
import { SimulationModel } from '../simulations/simulation.model.js';
import { AssessmentModel } from './assessment.model.js';
import { learnerAnswersOutputSchema } from './assessment.schemas.js';

export const ANSWER_SIMULATION_PROMPT_VERSION = 'stage5-constrained-answers-v3';
const ANSWER_SIMULATION_TEMPERATURE = 0.25;

function buildStage5Prompts({ experimentSnapshot, learnerSnapshot, simulation, questions }) {
  const systemPrompt = [
    'You are the Stage 5 Constrained Virtual Learner Answer Simulator for the Ather virtual educational laboratory.',
    'Answer each assessment question strictly as this virtual learner using ONLY the knowledge, partial understandings, errors, and misconceptions acquired in the provided simulation state.',
    'Critical Rules:',
    '1. DO NOT answer correctly using unrestricted model knowledge if the learner did NOT acquire that understanding in the simulation.',
    '2. Preserve the learner cognitive profile and reflect their simulated misconceptions honestly.',
    '3. Provide exactly one answer for every questionId supplied.',
    '4. Return strictly valid JSON with no extra commentary:',
    '{',
    '  "answers": [',
    '    {',
    '      "questionId": "exact questionId from input",',
    '      "responseText": "learner answer grounded in acquired simulation state",',
    '      "groundedKnowledgeUsed": ["string"],',
    '      "reflectsMisconception": true|false,',
    '      "confidenceLevel": "low|medium|high"',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    context: {
      subject: experimentSnapshot.subject,
      educationLevel: experimentSnapshot.educationLevel,
      concept: experimentSnapshot.concept,
      learningObjectives: experimentSnapshot.learningObjectives ?? [],
    },
    learnerProfile: {
      name: learnerSnapshot.name,
      cognitiveProfile: learnerSnapshot.cognitiveProfile ?? '',
      initialKnowledge: learnerSnapshot.initialKnowledge ?? '',
      strengths: learnerSnapshot.strengths ?? [],
      weaknesses: learnerSnapshot.weaknesses ?? [],
      commonMisconceptions: learnerSnapshot.commonMisconceptions ?? [],
      learningBehavior: learnerSnapshot.learningBehavior ?? '',
      responsePatterns: learnerSnapshot.responsePatterns ?? '',
    },
    acquiredSimulationState: {
      learningProcess: simulation.learningProcess ?? [],
      understoodConcepts: simulation.understoodConcepts ?? [],
      misunderstoodConcepts: simulation.misunderstoodConcepts ?? [],
      // triggerInExplanation quotes the explanation verbatim (X-Ray metadata). It is withheld here so
      // Stage 5 answers stay constrained to the learner's simulated state, not the explanation text.
      misconceptions: (simulation.misconceptions ?? []).map((m) => ({
        concept: m?.concept ?? '',
        description: m?.description ?? '',
      })),
      errorsMade: simulation.simulationOutput?.errorsMade ?? [],
      keyIdeaUnderstanding: simulation.simulationOutput?.keyIdeaUnderstanding ?? [],
      ideaConnections: simulation.simulationOutput?.ideaConnections ?? '',
      theoryToApplicationTransition:
        simulation.simulationOutput?.theoryToApplicationTransition ?? '',
    },
    questions: questions.map((q) => ({
      questionId: q.questionId,
      type: q.type,
      objective: q.objective,
      difficulty: q.difficulty,
      prompt: q.prompt,
    })),
  });

  return { systemPrompt, userPrompt };
}

function alignAndValidateAnswers(rawAnswers, questions) {
  const byId = new Map(rawAnswers.map((item) => [item.questionId, item]));
  if (byId.size !== questions.length) {
    throw aiProviderError('Learner answer simulation did not answer every assessment question.');
  }

  return questions.map((q) => {
    const matched = byId.get(q.questionId);
    if (!matched) {
      throw aiProviderError(`Missing simulated answer for question ${q.questionId}.`);
    }
    return matched;
  });
}

export function createAnswerSimulatorService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  return {
    async simulatePairAnswers(run, explanationSnapshot, learnerSnapshot) {
      const filter = {
        experimentRunId: run._id,
        explanationId: explanationSnapshot.explanationId,
        learnerId: learnerSnapshot.learnerId,
      };

      const assessment = await AssessmentModel.findOne(filter).lean();
      if (!assessment) {
        throw invalidStateError('Assessment questions must be generated before simulating answers.');
      }

      // Skip Stage 5 if already Answered, Completed, or if answers were already persisted before a Stage 6 failure
      const hasCompleteAnswers =
        Array.isArray(assessment.questions) &&
        assessment.questions.length > 0 &&
        Array.isArray(assessment.answers) &&
        assessment.answers.length === assessment.questions.length;

      if (
        assessment.status === 'Answered' ||
        assessment.status === 'Completed' ||
        hasCompleteAnswers
      ) {
        logger?.info('assessment.stage5_pair_skipped_existing', {
          runId: String(run._id),
          explanationId: String(explanationSnapshot.explanationId),
          learnerId: String(learnerSnapshot.learnerId),
        });
        return assessment;
      }

      // Load ONLY this exact pair's completed Phase 4 simulation
      const simulation = await SimulationModel.findOne({
        _id: assessment.simulationId,
        experimentRunId: run._id,
        explanationId: explanationSnapshot.explanationId,
        learnerId: learnerSnapshot.learnerId,
        status: 'Completed',
      }).lean();

      if (!simulation) {
        throw invalidStateError(
          'Completed simulation record is required before simulating learner answers.'
        );
      }

      const startedAt = new Date();
      await AssessmentModel.updateOne(filter, {
        $set: {
          startedAt: assessment.startedAt ?? startedAt,
          errorCode: null,
          errorDetails: null,
        },
      });

      const { systemPrompt, userPrompt } = buildStage5Prompts({
        experimentSnapshot: run.experimentSnapshot,
        learnerSnapshot,
        simulation,
        questions: assessment.questions,
      });

      try {
        const { data, metadata } = await aiProvider.generateStructured({
          operation: 'learner_answer_simulation',
          language: resolveExperimentLanguage(run.experimentSnapshot),
          systemPrompt,
          userPrompt,
          schema: learnerAnswersOutputSchema,
          promptVersion: ANSWER_SIMULATION_PROMPT_VERSION,
          temperature: ANSWER_SIMULATION_TEMPERATURE,
          maxOutputTokens,
          contextMetadata: {
            runId: String(run._id),
            experimentId: String(run.experimentId),
            explanationId: String(explanationSnapshot.explanationId),
            learnerId: String(learnerSnapshot.learnerId),
            stage: 'Assessing',
            substage: 'Stage5_AnswerSimulation',
          },
          mockInput: {
            experimentSnapshot: run.experimentSnapshot,
            learnerSnapshot,
            simulation,
            questions: assessment.questions,
          },
        });

        const alignedAnswers = alignAndValidateAnswers(data.answers, assessment.questions);

        const updated = await AssessmentModel.findOneAndUpdate(
          filter,
          {
            $set: {
              status: 'Answered',
              answers: alignedAnswers,
              'generationMetadata.answerSimulation': metadata,
              errorCode: null,
              errorDetails: null,
            },
          },
          { new: true }
        ).lean();

        logger?.info('assessment.stage5_pair_answered', {
          runId: String(run._id),
          explanationId: String(explanationSnapshot.explanationId),
          learnerId: String(learnerSnapshot.learnerId),
          answerCount: alignedAnswers.length,
          durationMs: Date.now() - startedAt.getTime(),
          provider: metadata.provider,
          model: metadata.model,
        });

        return updated;
      } catch (error) {
        const safeFailure = toSafeRunFailure(error);
        await AssessmentModel.updateOne(filter, {
          $set: {
            status: 'Failed',
            errorCode: safeFailure.code,
            errorDetails: safeFailure.message,
          },
        });

        logger?.error('assessment.stage5_pair_failed', {
          runId: String(run._id),
          explanationId: String(explanationSnapshot.explanationId),
          learnerId: String(learnerSnapshot.learnerId),
          errorCode: safeFailure.code,
        });

        throw error;
      }
    },
  };
}
