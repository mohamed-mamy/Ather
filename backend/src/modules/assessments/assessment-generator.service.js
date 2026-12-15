import { resolveExperimentLanguage } from '../../shared/language/language.js';
import mongoose from 'mongoose';
import { invalidStateError } from '../../shared/errors/app-error.js';
import { ExperimentRunModel } from '../runs/experiment-run.model.js';
import { SimulationModel } from '../simulations/simulation.model.js';
import {
  ASSESSMENT_DIFFICULTY_LEVELS,
  ASSESSMENT_QUESTION_TYPES,
  AssessmentModel,
} from './assessment.model.js';
import {
  assertComparableAssessmentSets,
  assessmentGenerationOutputSchema,
} from './assessment.schemas.js';

export const ASSESSMENT_GENERATION_PROMPT_VERSION = 'stage4-assessment-generation-v3';
const ASSESSMENT_GENERATION_TEMPERATURE = 0.2;

function buildStage4Prompts(experimentSnapshot, explanationSnapshots, conceptAnalysis) {
  const systemPrompt = [
    'You are the Stage 4 Automated Assessment Generation Engine for the Ather virtual educational laboratory.',
    'Generate standardized, comparable assessment sets for every explanation snapshot.',
    'Rules:',
    '1. Every explanation set MUST measure the same shared learningObjectives and evaluationCriteria.',
    '2. Write exactly six concise questions per explanation. Use foundational for questions 1-2, intermediate for 3-4 and transfer for 5-6. Keep expectedFocus to one short sentence.',
    `3. Use each type exactly once per set, in this order: ${ASSESSMENT_QUESTION_TYPES.join(', ')}.`,
    '4. Use equivalent parallel phrasing per explanation to reduce recall bias without making one explanation easier than another.',
    '5. Return strictly valid JSON with no extra text:',
    '{',
    '  "sharedObjectives": ["string"],',
    '  "evaluationCriteria": ["string"],',
    '  "setsByExplanation": [',
    '    {',
    '      "explanationId": "exact ObjectId string",',
    '      "questions": [',
    '        {',
    '          "questionId": "unique id string",',
    `          "type": "${ASSESSMENT_QUESTION_TYPES.join('|')}",`,
    '          "objective": "string from sharedObjectives",',
    `          "difficulty": "${ASSESSMENT_DIFFICULTY_LEVELS.join('|')}",`,
    '          "prompt": "assessment question prompt",',
    '          "expectedFocus": "what a strong answer demonstrates"',
    '        }',
    '      ]',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    concept: experimentSnapshot.concept,
    subject: experimentSnapshot.subject,
    educationLevel: experimentSnapshot.educationLevel,
    description: experimentSnapshot.description ?? '',
    learningObjectives: experimentSnapshot.learningObjectives ?? [],
    prerequisites: experimentSnapshot.prerequisites ?? [],
    conceptAnalysis: {
      keyIdeas: conceptAnalysis?.keyIdeas ?? [],
      targetSkills: conceptAnalysis?.targetSkills ?? [],
      relatedConcepts: conceptAnalysis?.relatedConcepts ?? [],
      evaluationCriteria: conceptAnalysis?.evaluationCriteria ?? [],
    },
    explanations: explanationSnapshots.map((exp) => ({
      explanationId: String(exp.explanationId),
      title: exp.title,
    })),
  });

  return { systemPrompt, userPrompt };
}

export function createAssessmentGeneratorService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  async function verifyAllSimulationsCompleted(run) {
    const explanations = run.explanationSnapshots ?? [];
    const learners = run.learnerSnapshots ?? [];
    const expectedPairs = explanations.length * learners.length;

    const simulations = await SimulationModel.find({
      experimentRunId: run._id,
      status: 'Completed',
    })
      .select('_id explanationId learnerId status')
      .lean();

    const simMap = new Map(
      simulations.map((sim) => [`${sim.explanationId}:${sim.learnerId}`, sim])
    );

    if (simulations.length < expectedPairs) {
      throw invalidStateError(
        'Assessments cannot be generated until all required learning simulations are completed.'
      );
    }

    for (const exp of explanations) {
      for (const learner of learners) {
        if (!simMap.has(`${exp.explanationId}:${learner.learnerId}`)) {
          throw invalidStateError(
            'Assessments cannot be generated until all required learning simulations are completed.'
          );
        }
      }
    }

    return simMap;
  }

  async function upsertPairAssessments({ run, blueprints, simMap }) {
    const setByExplanation = new Map(
      blueprints.setsByExplanation.map((s) => [String(s.explanationId), s.questions])
    );

    const ops = [];
    for (const explanation of run.explanationSnapshots ?? []) {
      const expIdStr = String(explanation.explanationId);
      const questions = setByExplanation.get(expIdStr) ?? [];

      for (const learner of run.learnerSnapshots ?? []) {
        const sim = simMap.get(`${expIdStr}:${learner.learnerId}`);
        ops.push({
          updateOne: {
            filter: {
              experimentRunId: run._id,
              explanationId: explanation.explanationId,
              learnerId: learner.learnerId,
            },
            update: {
              $setOnInsert: {
                experimentRunId: run._id,
                explanationId: explanation.explanationId,
                learnerId: learner.learnerId,
                simulationId: sim._id,
                status: 'QuestionsReady',
                questions,
                answers: [],
                scores: null,
                evaluationCriteria: {
                  sharedCriteria: blueprints.evaluationCriteria,
                  rubricDimensions: [
                    'answerCorrectness',
                    'conceptualUnderstanding',
                    'applicationCorrectness',
                    'reasoningQuality',
                    'conceptDistinction',
                  ],
                  blueprintVersion: ASSESSMENT_GENERATION_PROMPT_VERSION,
                },
                feedback: null,
                generationMetadata: {
                  questionGeneration: blueprints.generationMetadata ?? null,
                  answerSimulation: null,
                  grading: null,
                },
                errorCode: null,
                errorDetails: null,
                startedAt: null,
                completedAt: null,
              },
            },
            upsert: true,
          },
        });
      }
    }

    if (ops.length > 0) {
      await AssessmentModel.bulkWrite(ops, { ordered: false });
    }
  }

  return {
    verifyAllSimulationsCompleted,

    async generateAndPersistAssessments(run) {
      // Hard gate: assessments strictly require all simulations to be Completed
      const simMap = await verifyAllSimulationsCompleted(run);

      if (
        run.assessmentBlueprints &&
        Array.isArray(run.assessmentBlueprints.setsByExplanation) &&
        run.assessmentBlueprints.setsByExplanation.length ===
          (run.explanationSnapshots?.length ?? 0)
      ) {
        await upsertPairAssessments({
          run,
          blueprints: run.assessmentBlueprints,
          simMap,
        });

        logger?.info('assessment.stage4_skipped_existing_blueprints', {
          runId: String(run._id),
          experimentId: String(run.experimentId),
        });

        return run.assessmentBlueprints;
      }

      const startedAt = Date.now();
      const { systemPrompt, userPrompt } = buildStage4Prompts(
        run.experimentSnapshot,
        run.explanationSnapshots,
        run.conceptAnalysis
      );

      const { data, metadata } = await aiProvider.generateStructured({
        operation: 'assessment_generation',
        language: resolveExperimentLanguage(run.experimentSnapshot),
        systemPrompt,
        userPrompt,
        schema: assessmentGenerationOutputSchema,
        promptVersion: ASSESSMENT_GENERATION_PROMPT_VERSION,
        temperature: ASSESSMENT_GENERATION_TEMPERATURE,
        maxOutputTokens,
        contextMetadata: {
          runId: String(run._id),
          experimentId: String(run.experimentId),
          stage: 'Assessing',
        },
        mockInput: {
          experimentSnapshot: run.experimentSnapshot,
          explanationSnapshots: run.explanationSnapshots,
          conceptAnalysis: run.conceptAnalysis,
        },
      });

      const { orderedSets, difficultyDistribution } = assertComparableAssessmentSets(
        data,
        run.explanationSnapshots
      );

      const persistedBlueprints = {
        sharedObjectives: data.sharedObjectives,
        evaluationCriteria: data.evaluationCriteria,
        difficultyDistribution,
        setsByExplanation: orderedSets.map((set) => ({
          explanationId: new mongoose.Types.ObjectId(set.explanationId),
          questions: set.questions,
        })),
        generationMetadata: metadata,
        generatedAt: new Date(),
      };

      await ExperimentRunModel.updateOne(
        { _id: run._id },
        {
          $set: {
            assessmentBlueprints: persistedBlueprints,
            'stageCheckpoints.assessmentBlueprintsCompletedAt': new Date(),
          },
        }
      );

      await upsertPairAssessments({
        run,
        blueprints: persistedBlueprints,
        simMap,
      });

      logger?.info('assessment.stage4_blueprints_generated', {
        runId: String(run._id),
        experimentId: String(run.experimentId),
        explanationCount: orderedSets.length,
        questionsPerSet: orderedSets[0]?.questions?.length ?? 0,
        durationMs: Date.now() - startedAt,
        provider: metadata.provider,
        model: metadata.model,
      });

      return persistedBlueprints;
    },
  };
}
