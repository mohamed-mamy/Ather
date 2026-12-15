import { resolveExperimentLanguage } from '../../shared/language/language.js';
import { notFoundError } from '../../shared/errors/app-error.js';
import { findOwnedExperimentOrThrow } from '../experiments/ownership.js';
import { ExplanationModel } from '../explanations/explanation.model.js';
import { explanationProposalOutputSchema } from './recommendation.schemas.js';

const SUGGEST_PROMPT_VERSION = 'ai-suggest-explanation-v2';
const IMPROVE_PROMPT_VERSION = 'ai-improve-explanation-v2';
const PROPOSAL_TEMPERATURE = 0.4;

function buildSuggestPrompts({ experiment, learningObjectives, instruction }) {
  const systemPrompt = [
    'You are an instructional design assistant in the Ather virtual educational laboratory.',
    'Generate ONE alternative teaching explanation proposal for the teacher to review.',
    'Rules:',
    '1. Ground the proposal in the academic concept, education level, subject, and supplied learning objectives.',
    '2. Return strictly valid JSON with no extra text:',
    '{',
    '  "title": "concise explanation title",',
    '  "content": "clear structured explanation text",',
    '  "examples": ["worked example string"],',
    '  "analogies": ["real-world analogy string"]',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    subject: experiment.subject,
    educationLevel: experiment.educationLevel,
    concept: experiment.concept,
    description: experiment.description ?? '',
    learningObjectives,
    prerequisites: experiment.prerequisites ?? [],
    teacherInstruction: instruction ?? '',
  });

  return { systemPrompt, userPrompt };
}

function buildImprovePrompts({ experiment, explanation, instruction }) {
  const systemPrompt = [
    'You are an instructional design assistant in the Ather virtual educational laboratory.',
    'Propose an improved version of the provided teacher explanation for the teacher to review and optionally adopt.',
    'Rules:',
    '1. Preserve alignment with the concept and learning objectives while improving clarity, progression, examples, and misconception prevention.',
    '2. Return strictly valid JSON with no extra text:',
    '{',
    '  "title": "revised explanation title",',
    '  "content": "revised explanation content",',
    '  "examples": ["worked example string"],',
    '  "analogies": ["real-world analogy string"]',
    '}',
  ].join('\n');

  const userPrompt = JSON.stringify({
    experiment: {
      subject: experiment.subject,
      educationLevel: experiment.educationLevel,
      concept: experiment.concept,
      description: experiment.description ?? '',
      learningObjectives: experiment.learningObjectives ?? [],
      prerequisites: experiment.prerequisites ?? [],
    },
    currentExplanation: {
      title: explanation.title,
      content: explanation.content,
      examples: explanation.examples ?? [],
      analogies: explanation.analogies ?? [],
      teachingMethod: explanation.teachingMethod ?? '',
    },
    teacherInstruction: instruction ?? '',
  });

  return { systemPrompt, userPrompt };
}

export function createRecommendationsService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  return {
    /**
     * POST /api/v1/ai/suggest-explanation — proposal-only, NEVER mutates DB.
     */
    async suggestExplanation(userId, { experimentId, learningObjectives, instruction }) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });

      const { systemPrompt, userPrompt } = buildSuggestPrompts({
        experiment,
        learningObjectives,
        instruction,
      });

      const { data, metadata } = await aiProvider.generateStructured({
        operation: 'suggest_explanation',
        language: resolveExperimentLanguage(experiment),
        systemPrompt,
        userPrompt,
        schema: explanationProposalOutputSchema,
        promptVersion: SUGGEST_PROMPT_VERSION,
        temperature: PROPOSAL_TEMPERATURE,
        maxOutputTokens,
        contextMetadata: {
          userId: String(userId),
          experimentId: String(experiment._id),
          route: 'POST /ai/suggest-explanation',
        },
        mockInput: {
          experiment,
          learningObjectives,
          instruction,
        },
      });

      logger?.info('ai.proposal_generated', {
        operation: 'suggest_explanation',
        userId: String(userId),
        experimentId: String(experiment._id),
        provider: metadata.provider,
        model: metadata.model,
      });

      return {
        language: resolveExperimentLanguage(experiment),
        proposal: {
          title: data.title,
          content: data.content,
          examples: data.examples,
          analogies: data.analogies,
        },
      };
    },

    /**
     * POST /api/v1/ai/improve-explanation — proposal-only, NEVER mutates DB.
     */
    async improveExplanation(userId, { explanationId, instruction }) {
      const explanation = await ExplanationModel.findById(explanationId).lean();
      if (!explanation) {
        throw notFoundError('Explanation not found.');
      }

      const experiment = await findOwnedExperimentOrThrow({
        experimentId: String(explanation.experimentId),
        userId,
      });

      const { systemPrompt, userPrompt } = buildImprovePrompts({
        experiment,
        explanation,
        instruction,
      });

      const { data, metadata } = await aiProvider.generateStructured({
        operation: 'improve_explanation',
        language: resolveExperimentLanguage(experiment),
        systemPrompt,
        userPrompt,
        schema: explanationProposalOutputSchema,
        promptVersion: IMPROVE_PROMPT_VERSION,
        temperature: PROPOSAL_TEMPERATURE,
        maxOutputTokens,
        contextMetadata: {
          userId: String(userId),
          experimentId: String(experiment._id),
          explanationId: String(explanation._id),
          route: 'POST /ai/improve-explanation',
        },
        mockInput: {
          experiment,
          explanation,
          instruction,
        },
      });

      logger?.info('ai.proposal_generated', {
        operation: 'improve_explanation',
        userId: String(userId),
        experimentId: String(experiment._id),
        explanationId: String(explanation._id),
        provider: metadata.provider,
        model: metadata.model,
      });

      return {
        language: resolveExperimentLanguage(experiment),
        proposal: {
          title: data.title,
          content: data.content,
          examples: data.examples,
          analogies: data.analogies,
        },
      };
    },
  };
}
