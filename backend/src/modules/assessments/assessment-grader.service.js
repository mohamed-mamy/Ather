import { resolveExperimentLanguage } from '../../shared/language/language.js';
import { aiProviderError, invalidStateError, toSafeRunFailure } from '../../shared/errors/app-error.js';
import { AssessmentModel } from './assessment.model.js';
import { assessmentGradingOutputSchema, gradingJsonSchema } from './assessment.schemas.js';

export const ASSESSMENT_GRADING_PROMPT_VERSION = 'stage6-rubric-grading-v3';
const ASSESSMENT_GRADING_TEMPERATURE = 0.15;

function buildStage6Prompts({ experimentSnapshot, assessment }) {
  const systemPrompt = [
    'You are the Stage 6 Standardized Assessment Grading Engine for the Ather virtual educational laboratory.',
    'Grade the virtual learner answers strictly against the standardized rubric and shared evaluation criteria.',
    'Required rubric dimensions (all normalized 0 to 100):',
    '- answerCorrectness',
    '- conceptualUnderstanding',
    '- applicationCorrectness',
    '- reasoningQuality',
    '- conceptDistinction',
    '- transferScore (new-context knowledge transfer)',
    '- overall',
    'Grade all answers together. Return one JSON object with a single scores object and a single feedback object. Include each input questionId exactly once in scores.perQuestion. Keep rationales concise.',
    '{',
    '  "scores": {',
    '    "overall": 0-100,',
    '    "answerCorrectness": 0-100,',
    '    "conceptualUnderstanding": 0-100,',
    '    "applicationCorrectness": 0-100,',
    '    "reasoningQuality": 0-100,',
    '    "conceptDistinction": 0-100,',
    '    "transferScore": 0-100,',
    '    "perQuestion": [',
    '      { "questionId": "exact questionId", "score": 0-100, "correctness": "correct|partial|incorrect", "rationale": "string" }',
    '    ]',
    '  },',
    '  "feedback": {',
    '    "summary": "string",',
    '    "strengths": ["string"],',
    '    "weaknesses": ["string"],',
    '    "misconceptionNotes": ["string"],',
    '    "groundedRationale": "string"',
    '  }',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    context: {
      subject: experimentSnapshot.subject,
      educationLevel: experimentSnapshot.educationLevel,
      concept: experimentSnapshot.concept,
      learningObjectives: experimentSnapshot.learningObjectives ?? [],
    },
    evaluationCriteria: assessment.evaluationCriteria?.sharedCriteria ?? [],
    questions: assessment.questions.map((q) => ({
      questionId: q.questionId,
      type: q.type,
      objective: q.objective,
      difficulty: q.difficulty,
      prompt: q.prompt,
      expectedFocus: q.expectedFocus ?? '',
    })),
    answers: assessment.answers.map((a) => ({
      questionId: a.questionId,
      responseText: a.responseText,
      groundedKnowledgeUsed: a.groundedKnowledgeUsed ?? [],
      reflectsMisconception: Boolean(a.reflectsMisconception),
      confidenceLevel: a.confidenceLevel ?? 'medium',
    })),
  });

  return { systemPrompt, userPrompt };
}

function alignPerQuestionScores(rawPerQuestion, questions) {
  const byId = new Map(rawPerQuestion.map((item) => [item.questionId, item]));
  if (byId.size !== questions.length) {
    throw aiProviderError('Assessment grading did not score every assessment question.');
  }
  return questions.map((q) => {
    const matched = byId.get(q.questionId);
    if (!matched) {
      throw aiProviderError(`Missing grade for question ${q.questionId}.`);
    }
    return matched;
  });
}

export function createAssessmentGraderService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  return {
    async gradePairAssessment(run, explanationSnapshot, learnerSnapshot) {
      const filter = {
        experimentRunId: run._id,
        explanationId: explanationSnapshot.explanationId,
        learnerId: learnerSnapshot.learnerId,
      };

      const assessment = await AssessmentModel.findOne(filter).lean();
      if (!assessment) {
        throw invalidStateError('Assessment record must exist before grading.');
      }

      if (assessment.status === 'Completed') {
        logger?.info('assessment.stage6_pair_skipped_completed', {
          runId: String(run._id),
          explanationId: String(explanationSnapshot.explanationId),
          learnerId: String(learnerSnapshot.learnerId),
        });
        return assessment;
      }

      if (
        !Array.isArray(assessment.answers) ||
        assessment.answers.length !== (assessment.questions?.length ?? 0) ||
        assessment.answers.length === 0
      ) {
        throw invalidStateError('Learner answers must be persisted before grading.');
      }

      const startedAt = Date.now();
      const { systemPrompt, userPrompt } = buildStage6Prompts({
        experimentSnapshot: run.experimentSnapshot,
        assessment,
      });

      try {
        const { data, metadata } = await aiProvider.generateStructured({
          operation: 'assessment_grading',
          language: resolveExperimentLanguage(run.experimentSnapshot),
          systemPrompt,
          userPrompt,
          schema: assessmentGradingOutputSchema,
          jsonSchema: gradingJsonSchema,
          promptVersion: ASSESSMENT_GRADING_PROMPT_VERSION,
          temperature: ASSESSMENT_GRADING_TEMPERATURE,
          maxOutputTokens,
          contextMetadata: {
            runId: String(run._id),
            experimentId: String(run.experimentId),
            explanationId: String(explanationSnapshot.explanationId),
            learnerId: String(learnerSnapshot.learnerId),
            stage: 'Assessing',
            substage: 'Stage6_Grading',
          },
          mockInput: {
            questions: assessment.questions,
            answers: assessment.answers,
            evaluationCriteria: assessment.evaluationCriteria,
          },
        });

        const alignedPerQuestion = alignPerQuestionScores(
          data.scores.perQuestion,
          assessment.questions
        );

        const completedAt = new Date();
        const updated = await AssessmentModel.findOneAndUpdate(
          filter,
          {
            $set: {
              status: 'Completed',
              scores: {
                ...data.scores,
                perQuestion: alignedPerQuestion,
              },
              feedback: data.feedback,
              'generationMetadata.grading': metadata,
              errorCode: null,
              errorDetails: null,
              completedAt,
            },
          },
          { new: true }
        ).lean();

        logger?.info('assessment.stage6_pair_graded', {
          runId: String(run._id),
          explanationId: String(explanationSnapshot.explanationId),
          learnerId: String(learnerSnapshot.learnerId),
          overallScore: data.scores.overall,
          durationMs: Date.now() - startedAt,
          provider: metadata.provider,
          model: metadata.model,
        });

        return updated;
      } catch (error) {
        const safeFailure = toSafeRunFailure(error);
        // Preserve existing questions & answers on grading failure so Stage 5 is not repeated on retry
        await AssessmentModel.updateOne(filter, {
          $set: {
            status: 'Failed',
            errorCode: safeFailure.code,
            errorDetails: safeFailure.message,
          },
        });

        logger?.error('assessment.stage6_pair_failed', {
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
