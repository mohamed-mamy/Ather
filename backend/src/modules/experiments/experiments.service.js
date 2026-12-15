import { invalidStateError, notFoundError } from '../../shared/errors/app-error.js';
import { buildPaginationMeta, escapeRegex } from '../../shared/pagination/pagination.js';
import { ExplanationModel } from '../explanations/explanation.model.js';
import { VirtualLearnerModel } from '../learners/virtual-learner.model.js';
import { ACTIVE_RUN_STATUSES, ExperimentModel } from './experiment.model.js';
import { toExperimentDto } from './experiment.dto.js';
import { findOwnedExperimentOrThrow } from './ownership.js';
import { resolveExperimentLanguage } from '../../shared/language/language.js';

async function validateAndDeduplicateLearners(selectedLearners) {
  const uniqueIds = [...new Set(selectedLearners.map(String))];
  if (uniqueIds.length === 0) {
    return [];
  }

  const availableCount = await VirtualLearnerModel.countDocuments({
    _id: { $in: uniqueIds },
    isActive: true,
  });

  if (availableCount !== uniqueIds.length) {
    throw notFoundError('One or more selected virtual learners are unavailable.');
  }

  return uniqueIds;
}

export function createExperimentsService() {
  return {
    async createExperiment(userId, payload) {
      const validatedLearners = await validateAndDeduplicateLearners(payload.selectedLearners ?? []);

      const created = await ExperimentModel.create({
        userId,
        title: payload.title,
        subject: payload.subject,
        educationLevel: payload.educationLevel,
        concept: payload.concept,
        description: payload.description,
        learningObjectives: payload.learningObjectives,
        prerequisites: payload.prerequisites ?? [],
        selectedLearners: validatedLearners,
        // Explicit choice, else inferred from the teacher's own text.
        language: payload.language ?? resolveExperimentLanguage(payload),
        status: 'Draft',
        explanationCount: 0,
        lastRunAt: null,
      });

      return toExperimentDto(created);
    },

    async listOwnedExperiments(userId, query) {
      const filter = { userId };

      if (query.subject) {
        filter.subject = query.subject;
      }
      if (query.educationLevel) {
        filter.educationLevel = query.educationLevel;
      }
      if (query.status) {
        filter.status = query.status;
      }
      if (query.search) {
        const pattern = new RegExp(escapeRegex(query.search), 'i');
        filter.$or = [{ title: pattern }, { concept: pattern }];
      }

      const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
      const sort = { [query.sortBy]: sortDirection, _id: sortDirection };
      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        ExperimentModel.find(filter).sort(sort).skip(skip).limit(query.limit).lean(),
        ExperimentModel.countDocuments(filter),
      ]);

      return {
        data: items.map(toExperimentDto),
        meta: buildPaginationMeta({
          page: query.page,
          limit: query.limit,
          total,
        }),
      };
    },

    async getExperimentById(userId, experimentId) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });
      return toExperimentDto(experiment);
    },

    async updateExperiment(userId, experimentId, updates) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });

      if (ACTIVE_RUN_STATUSES.includes(experiment.status)) {
        throw invalidStateError('Cannot modify an experiment while a run is actively processing.');
      }

      const allowedUpdates = {};
      for (const key of [
        'title',
        'subject',
        'educationLevel',
        'concept',
        'description',
        'learningObjectives',
        'prerequisites',
        'language',
      ]) {
        if (updates[key] !== undefined) {
          allowedUpdates[key] = updates[key];
        }
      }

      // Without an explicit language, the content language follows the teacher's text:
      // editing the experiment text re-infers it for future runs (past runs keep their snapshot).
      const textKeys = ['title', 'subject', 'concept', 'description', 'learningObjectives'];
      if (allowedUpdates.language === undefined && textKeys.some((key) => allowedUpdates[key] !== undefined)) {
        allowedUpdates.language = resolveExperimentLanguage({
          ...experiment,
          ...allowedUpdates,
          language: undefined,
        });
      }

      if (updates.selectedLearners !== undefined) {
        allowedUpdates.selectedLearners = await validateAndDeduplicateLearners(
          updates.selectedLearners
        );
      }

      if (Object.keys(allowedUpdates).length === 0) {
        return toExperimentDto(experiment);
      }

      const updated = await ExperimentModel.findOneAndUpdate(
        { _id: experiment._id, userId },
        { $set: allowedUpdates },
        { new: true, runValidators: true }
      ).lean();

      if (!updated) {
        throw notFoundError('Experiment not found.');
      }

      return toExperimentDto(updated);
    },

    async deleteExperiment(userId, experimentId) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });

      // P2-DEC-01: allow safe deletion of unstarted Drafts only until historical retention policy is approved
      if (experiment.status !== 'Draft' || experiment.lastRunAt !== null) {
        throw invalidStateError(
          'Only unstarted draft experiments can be deleted under the current deletion policy.'
        );
      }

      await ExplanationModel.deleteMany({ experimentId: experiment._id });
      await ExperimentModel.deleteOne({ _id: experiment._id, userId });
    },

    async copyExperiment(userId, experimentId) {
      const source = await findOwnedExperimentOrThrow({ experimentId, userId });
      const sourceExplanations = await ExplanationModel.find({
        experimentId: source._id,
      })
        .sort({ sequence: 1, createdAt: 1, _id: 1 })
        .lean();

      const copiedExperiment = await ExperimentModel.create({
        userId,
        title: resolveExperimentLanguage(source) === 'ar' ? `${source.title} (نسخة)` : `${source.title} (Copy)`,
        language: resolveExperimentLanguage(source),
        subject: source.subject,
        educationLevel: source.educationLevel,
        concept: source.concept,
        description: source.description ?? '',
        learningObjectives: [...(source.learningObjectives ?? [])],
        prerequisites: [...(source.prerequisites ?? [])],
        selectedLearners: [...(source.selectedLearners ?? [])],
        status: 'Draft',
        explanationCount: sourceExplanations.length,
        lastRunAt: null,
      });

      if (sourceExplanations.length > 0) {
        await ExplanationModel.insertMany(
          sourceExplanations.map((exp, index) => ({
            experimentId: copiedExperiment._id,
            title: exp.title,
            content: exp.content,
            examples: [...(exp.examples ?? [])],
            analogies: [...(exp.analogies ?? [])],
            teachingMethod: exp.teachingMethod ?? '',
            sequence: typeof exp.sequence === 'number' ? exp.sequence : index,
            version: 1,
          }))
        );
      }

      return toExperimentDto(copiedExperiment);
    },
  };
}
