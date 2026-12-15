import { z } from 'zod';
import { SUPPORTED_LANGUAGES } from '../../shared/language/language.js';
import { isValidObjectId } from '../../shared/validation/object-id.js';

export const MAX_TRANSLATION_ITEMS = 30;
export const MAX_TRANSLATION_CHARS = 12000;

export const translateRequestSchema = z
  .object({
    runId: z
      .string({ invalid_type_error: 'Identifier must be a string.' })
      .refine((val) => isValidObjectId(val), 'Invalid identifier format.'),
    targetLanguage: z.enum(SUPPORTED_LANGUAGES),
    items: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(120),
            text: z.string().trim().min(1, 'Text is required.').max(4000, 'Text must be at most 4000 characters.'),
          })
          .strict()
      )
      .min(1, 'At least one text is required.')
      .max(MAX_TRANSLATION_ITEMS, `At most ${MAX_TRANSLATION_ITEMS} texts per request.`)
      .refine((items) => new Set(items.map((item) => item.id)).size === items.length, 'Item ids must be unique.')
      .refine(
        (items) => items.reduce((sum, item) => sum + item.text.length, 0) <= MAX_TRANSLATION_CHARS,
        `At most ${MAX_TRANSLATION_CHARS} characters per request.`
      ),
  })
  .strict();

export const translateOutputSchema = z.object({
  translations: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(120),
        text: z.string().trim().min(1).max(8000),
      })
    )
    .min(1)
    .max(MAX_TRANSLATION_ITEMS),
});
