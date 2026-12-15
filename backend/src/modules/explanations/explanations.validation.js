import { z } from 'zod';
import { isValidObjectId } from '../../shared/validation/object-id.js';

const objectIdString = z
  .string({ invalid_type_error: 'Identifier must be a string.' })
  .refine((val) => isValidObjectId(val), 'Invalid identifier format.');

const titleField = z
  .string({
    required_error: 'Title is required.',
    invalid_type_error: 'Title must be a string.',
  })
  .trim()
  .min(1, 'Title is required.')
  .max(200, 'Title must be at most 200 characters.');

const contentField = z
  .string({
    required_error: 'Content is required.',
    invalid_type_error: 'Content must be a string.',
  })
  .trim()
  .min(1, 'Content is required.')
  .max(25000, 'Content must be at most 25000 characters.');

const listItemField = (label) =>
  z
    .string({ invalid_type_error: `${label} item must be a string.` })
    .trim()
    .min(1, `${label} item cannot be empty.`)
    .max(2000, `${label} item must be at most 2000 characters.`);

const teachingMethodField = z
  .string({ invalid_type_error: 'Teaching method must be a string.' })
  .trim()
  .max(500, 'Teaching method must be at most 500 characters.');

const sequenceField = z
  .number({ invalid_type_error: 'Sequence must be a non-negative integer.' })
  .int('Sequence must be a non-negative integer.')
  .min(0, 'Sequence must be at least 0.');

export const explanationIdParamSchema = z
  .object({
    explanationId: objectIdString,
  })
  .strict();

export const createExplanationSchema = z
  .object({
    title: titleField,
    content: contentField,
    examples: z
      .array(listItemField('Example'), {
        invalid_type_error: 'Examples must be an array of strings.',
      })
      .default([]),
    analogies: z
      .array(listItemField('Analogy'), {
        invalid_type_error: 'Analogies must be an array of strings.',
      })
      .default([]),
    teachingMethod: teachingMethodField.default(''),
    sequence: sequenceField.optional(),
  })
  .strict();

export const updateExplanationSchema = z
  .object({
    title: titleField.optional(),
    content: contentField.optional(),
    examples: z
      .array(listItemField('Example'), {
        invalid_type_error: 'Examples must be an array of strings.',
      })
      .optional(),
    analogies: z
      .array(listItemField('Analogy'), {
        invalid_type_error: 'Analogies must be an array of strings.',
      })
      .optional(),
    teachingMethod: teachingMethodField.optional(),
    sequence: sequenceField.optional(),
  })
  .strict();

export const createRevisionSchema = z
  .object({
    title: titleField.optional(),
    content: contentField,
    examples: z
      .array(listItemField('Example'), {
        invalid_type_error: 'Examples must be an array of strings.',
      })
      .optional(),
    analogies: z
      .array(listItemField('Analogy'), {
        invalid_type_error: 'Analogies must be an array of strings.',
      })
      .optional(),
    teachingMethod: teachingMethodField.optional(),
    sourceRunId: objectIdString.optional(),
    changeSummary: z
      .string({ invalid_type_error: 'Change summary must be a string.' })
      .trim()
      .max(2000, 'Change summary must be at most 2000 characters.')
      .optional(),
  })
  .strict();

export function createListExplanationsQuerySchema({ defaultLimit = 20, maxLimit = 100 } = {}) {
  return z
    .object({
      page: z.coerce
        .number({ invalid_type_error: 'Page must be a positive integer.' })
        .int('Page must be a positive integer.')
        .min(1, 'Page must be at least 1.')
        .default(1),
      limit: z.coerce
        .number({ invalid_type_error: 'Limit must be a positive integer.' })
        .int('Limit must be a positive integer.')
        .min(1, 'Limit must be at least 1.')
        .max(maxLimit, `Limit must be at most ${maxLimit}.`)
        .default(defaultLimit),
      sortBy: z.enum(['sequence', 'createdAt']).default('sequence'),
      sortOrder: z.enum(['asc', 'desc']).default('asc'),
    })
    .strict();
}
