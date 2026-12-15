import { z } from 'zod';
import { isValidObjectId } from '../../shared/validation/object-id.js';
import { EXPERIMENT_STATUSES } from './experiment.model.js';
import { SUPPORTED_LANGUAGES } from '../../shared/language/language.js';

const languageField = z.enum(SUPPORTED_LANGUAGES, {
  errorMap: () => ({ message: 'Language must be "ar" or "en".' }),
});

const objectIdString = z
  .string({ invalid_type_error: 'Identifier must be a string.' })
  .refine((val) => isValidObjectId(val), 'Invalid identifier format.');

const shortText = (label) =>
  z
    .string({
      required_error: `${label} is required.`,
      invalid_type_error: `${label} must be a string.`,
    })
    .trim()
    .min(1, `${label} is required.`)
    .max(200, `${label} must be at most 200 characters.`);

const descriptionField = z
  .string({
    required_error: 'Description is required.',
    invalid_type_error: 'Description must be a string.',
  })
  .trim()
  .min(1, 'Description is required.')
  .max(2000, 'Description must be at most 2000 characters.');

const listItemText = (label) =>
  z
    .string({ invalid_type_error: `${label} item must be a string.` })
    .trim()
    .min(1, `${label} item cannot be empty.`)
    .max(500, `${label} item must be at most 500 characters.`);

export const experimentIdParamSchema = z
  .object({
    experimentId: objectIdString,
  })
  .strict();

export const createExperimentSchema = z
  .object({
    title: shortText('Title'),
    subject: shortText('Subject'),
    educationLevel: shortText('Education level'),
    concept: shortText('Concept'),
    description: descriptionField,
    learningObjectives: z
      .array(listItemText('Learning objective'), {
        required_error: 'At least one learning objective is required.',
        invalid_type_error: 'Learning objectives must be an array of strings.',
      })
      .min(1, 'At least one learning objective is required.'),
    prerequisites: z
      .array(listItemText('Prerequisite'), {
        invalid_type_error: 'Prerequisites must be an array of strings.',
      })
      .default([]),
    selectedLearners: z
      .array(objectIdString, {
        invalid_type_error: 'Selected learners must be an array of identifiers.',
      })
      .default([]),
    language: languageField.optional(),
  })
  .strict();

export const updateExperimentSchema = z
  .object({
    title: shortText('Title').optional(),
    subject: shortText('Subject').optional(),
    educationLevel: shortText('Education level').optional(),
    concept: shortText('Concept').optional(),
    description: descriptionField.optional(),
    learningObjectives: z
      .array(listItemText('Learning objective'), {
        invalid_type_error: 'Learning objectives must be an array of strings.',
      })
      .min(1, 'At least one learning objective is required.')
      .optional(),
    prerequisites: z
      .array(listItemText('Prerequisite'), {
        invalid_type_error: 'Prerequisites must be an array of strings.',
      })
      .optional(),
    selectedLearners: z
      .array(objectIdString, {
        invalid_type_error: 'Selected learners must be an array of identifiers.',
      })
      .optional(),
    language: languageField.optional(),
  })
  .strict();

export function createListExperimentsQuerySchema({ defaultLimit = 20, maxLimit = 100 } = {}) {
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
      subject: z.string().trim().min(1).max(200).optional(),
      educationLevel: z.string().trim().min(1).max(200).optional(),
      status: z.enum(EXPERIMENT_STATUSES).optional(),
      search: z.string().trim().min(1).max(200).optional(),
      sortBy: z.enum(['createdAt', 'updatedAt']).default('updatedAt'),
      sortOrder: z.enum(['asc', 'desc']).default('desc'),
    })
    .strict();
}
