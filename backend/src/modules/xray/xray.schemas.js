import { z } from 'zod';
import { isValidObjectId } from '../../shared/validation/object-id.js';

const objectIdString = z
  .string({ invalid_type_error: 'Identifier must be a string.' })
  .refine((val) => isValidObjectId(val), 'Invalid identifier format.');

export const xraySuggestionRequestSchema = z
  .object({
    runId: objectIdString,
    explanationId: objectIdString,
    passage: z
      .string({ required_error: 'Passage is required.' })
      .trim()
      .min(4, 'Passage must be at least 4 characters.')
      .max(2000, 'Passage must be at most 2000 characters.'),
    instruction: z.string().trim().max(1000).optional(),
  })
  .strict();

export const xraySuggestionOutputSchema = z.object({
  revisedPassage: z.string().trim().min(1).max(4000),
  rationale: z.string().trim().min(1).max(2000),
  addressedMisconceptions: z.array(z.string().trim().min(1).max(500)).max(10).default([]),
});
