import { aiProviderError, notFoundError } from '../../shared/errors/app-error.js';
import { findOwnedExperimentOrThrow } from '../experiments/ownership.js';
import { ExperimentRunModel } from '../runs/experiment-run.model.js';
import { resolveExperimentLanguage } from '../../shared/language/language.js';
import { translateOutputSchema } from './translation.schemas.js';

export const TRANSLATION_PROMPT_VERSION = 'content-translation-v1';

const SYSTEM_PROMPT = [
  'You translate generated content of the Ather virtual educational laboratory for a teacher who reads another language.',
  'Rules:',
  '1. Translate each item faithfully and completely. Do not summarise, add, soften or correct anything.',
  '2. Keep quotations (text inside quotation marks), code, formulas, numbers and proper names exactly as written.',
  '3. Keep every item id unchanged and return one translation per item, in the same order.',
  '4. Return strictly valid JSON with no extra text:',
  '{ "translations": [ { "id": "string", "text": "string" } ] }',
].join('\n');

/**
 * Proposal-only translation of run content into the reader's language. The original
 * evidence is never modified or stored: the response is shown beside it, labelled.
 */
export function createTranslationService({ aiProvider, config, logger }) {
  const maxOutputTokens = config?.ai?.maxOutputTokens ?? 2048;

  return {
    async translate(userId, { runId, targetLanguage, items }) {
      const run = await ExperimentRunModel.findById(runId).select('experimentId experimentSnapshot').lean();
      if (!run) throw notFoundError('Run not found.');
      await findOwnedExperimentOrThrow({ experimentId: String(run.experimentId), userId });

      const sourceLanguage = resolveExperimentLanguage(run.experimentSnapshot);
      const { data, metadata } = await aiProvider.generateStructured({
        operation: 'translate_content',
        language: targetLanguage,
        // A translation that merely echoes the source must fail the language check.
        languageAllowEchoes: false,
        systemPrompt: SYSTEM_PROMPT,
        userPrompt: JSON.stringify({ sourceLanguage, targetLanguage, items }),
        schema: translateOutputSchema,
        promptVersion: TRANSLATION_PROMPT_VERSION,
        temperature: 0.1,
        maxOutputTokens,
        contextMetadata: {
          userId: String(userId),
          runId: String(run._id),
          route: 'POST /ai/translate',
        },
        mockInput: { items },
      });

      const byId = new Map(data.translations.map((item) => [item.id, item.text]));
      if (items.some((item) => !byId.has(item.id))) {
        throw aiProviderError('The AI translation was incomplete. Please retry.');
      }

      logger?.info('ai.translation_generated', {
        userId: String(userId),
        runId: String(run._id),
        items: items.length,
        provider: metadata.provider,
      });

      return {
        sourceLanguage,
        targetLanguage,
        translations: items.map((item) => ({ id: item.id, text: byId.get(item.id) })),
        generatedBy: metadata.provider === 'mock' ? 'mock' : 'ai',
      };
    },
  };
}
