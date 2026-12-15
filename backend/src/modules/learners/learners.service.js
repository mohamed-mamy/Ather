import { notFoundError } from '../../shared/errors/app-error.js';
import { buildPaginationMeta, escapeRegex } from '../../shared/pagination/pagination.js';
import { VirtualLearnerModel } from './virtual-learner.model.js';
import { toVirtualLearnerDto } from './learner.dto.js';

/**
 * Deterministic, profile-preserving suggested group selection (P3-DEC-02).
 * Prioritizes diverse cognitiveProfile and learningBehavior traits without
 * mutating any learner profile or experiment record.
 */
function selectDiverseGroup(learners, targetSize) {
  if (learners.length <= targetSize) {
    return learners;
  }

  const selected = [];
  const selectedIds = new Set();
  const seenProfiles = new Set();
  const seenBehaviors = new Set();

  // Pass 1: pick learners with distinct cognitiveProfile + learningBehavior traits
  for (const learner of learners) {
    if (selected.length >= targetSize) break;
    const profileKey = (learner.cognitiveProfile ?? '').trim().toLowerCase();
    const behaviorKey = (learner.learningBehavior ?? '').trim().toLowerCase();
    const hasNewProfile = profileKey && !seenProfiles.has(profileKey);
    const hasNewBehavior = behaviorKey && !seenBehaviors.has(behaviorKey);

    if (hasNewProfile || hasNewBehavior) {
      selected.push(learner);
      selectedIds.add(String(learner._id));
      if (profileKey) seenProfiles.add(profileKey);
      if (behaviorKey) seenBehaviors.add(behaviorKey);
    }
  }

  // Pass 2: fill any remaining slots deterministically in sorted order
  for (const learner of learners) {
    if (selected.length >= targetSize) break;
    if (!selectedIds.has(String(learner._id))) {
      selected.push(learner);
      selectedIds.add(String(learner._id));
    }
  }

  return selected;
}

export function createLearnersService({ suggestedGroupSize = 4 } = {}) {
  return {
    async listActiveLearners(query, language = 'en') {
      const filter = { isActive: true };

      if (query.search) {
        const pattern = new RegExp(escapeRegex(query.search), 'i');
        filter.$or = [
          { name: pattern },
          { description: pattern },
          { cognitiveProfile: pattern },
          { 'translations.ar.name': pattern },
          { 'translations.ar.description': pattern },
        ];
      }

      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        VirtualLearnerModel.find(filter)
          .sort({ name: 1, _id: 1 })
          .skip(skip)
          .limit(query.limit)
          .lean(),
        VirtualLearnerModel.countDocuments(filter),
      ]);

      return {
        data: items.map((item) => toVirtualLearnerDto(item, language)),
        meta: buildPaginationMeta({
          page: query.page,
          limit: query.limit,
          total,
        }),
      };
    },

    async getLearnerById(learnerId, language = 'en') {
      const learner = await VirtualLearnerModel.findOne({
        _id: learnerId,
        isActive: true,
      }).lean();

      if (!learner) {
        throw notFoundError('Virtual learner profile not found.');
      }

      return toVirtualLearnerDto(learner, language);
    },

    async getSuggestedGroup(_context, language = 'en') {
      const activeLearners = await VirtualLearnerModel.find({ isActive: true })
        .sort({ name: 1, _id: 1 })
        .lean();

      const chosen = selectDiverseGroup(activeLearners, suggestedGroupSize);
      return {
        learners: chosen.map((item) => toVirtualLearnerDto(item, language)),
      };
    },
  };
}
