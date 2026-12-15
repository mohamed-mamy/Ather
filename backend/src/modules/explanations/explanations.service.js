import { invalidStateError, notFoundError } from '../../shared/errors/app-error.js';
import { buildPaginationMeta } from '../../shared/pagination/pagination.js';
import {
  ACTIVE_RUN_STATUSES,
  ExperimentModel,
  PRE_RUN_STATUSES,
} from '../experiments/experiment.model.js';
import { findOwnedExperimentOrThrow } from '../experiments/ownership.js';
import { ExperimentRunModel } from '../runs/experiment-run.model.js';
import { ExplanationModel } from './explanation.model.js';
import { toExplanationDto } from './explanation.dto.js';

const REVISION_SUFFIX = /\s+—\s+v\d+$/u;

function revisionTitle(sourceTitle, revision) {
  const base = String(sourceTitle ?? '').replace(REVISION_SUFFIX, '').trim();
  const suffix = ` — v${revision}`;
  return `${base.slice(0, 200 - suffix.length)}${suffix}`;
}

function arraysEqual(a = [], b = []) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function hasExplanationChanged(existing, updates) {
  if (updates.title !== undefined && updates.title !== existing.title) return true;
  if (updates.content !== undefined && updates.content !== existing.content) return true;
  if (
    updates.teachingMethod !== undefined &&
    updates.teachingMethod !== (existing.teachingMethod ?? '')
  ) {
    return true;
  }
  if (updates.sequence !== undefined && updates.sequence !== existing.sequence) return true;
  if (updates.examples !== undefined && !arraysEqual(updates.examples, existing.examples ?? [])) {
    return true;
  }
  if (
    updates.analogies !== undefined &&
    !arraysEqual(updates.analogies, existing.analogies ?? [])
  ) {
    return true;
  }
  return false;
}

async function syncExplanationCount(experimentId) {
  const count = await ExplanationModel.countDocuments({ experimentId });
  await ExperimentModel.updateOne({ _id: experimentId }, { $set: { explanationCount: count } });
  return count;
}

async function findOwnedExplanationOrThrow({ explanationId, userId }) {
  const explanation = await ExplanationModel.findById(explanationId).lean();
  if (!explanation) {
    throw notFoundError('Explanation not found.');
  }

  // Ownership always resolves through the parent experiment (returns 404 for foreign owners)
  const experiment = await findOwnedExperimentOrThrow({
    experimentId: String(explanation.experimentId),
    userId,
  });

  return { explanation, experiment };
}

export function createExplanationsService() {
  return {
    async createExplanation(userId, experimentId, payload) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });

      if (ACTIVE_RUN_STATUSES.includes(experiment.status)) {
        throw invalidStateError(
          'Cannot add explanations while an experiment run is actively processing.'
        );
      }

      const currentCount = await ExplanationModel.countDocuments({
        experimentId: experiment._id,
      });

      const created = await ExplanationModel.create({
        experimentId: experiment._id,
        title: payload.title,
        content: payload.content,
        examples: payload.examples ?? [],
        analogies: payload.analogies ?? [],
        teachingMethod: payload.teachingMethod ?? '',
        sequence: payload.sequence !== undefined ? payload.sequence : currentCount,
        version: 1,
      });

      await syncExplanationCount(experiment._id);

      return toExplanationDto(created);
    },

    async listByExperiment(userId, experimentId, query) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });

      const sortDirection = query.sortOrder === 'desc' ? -1 : 1;
      const sort =
        query.sortBy === 'sequence'
          ? { sequence: sortDirection, createdAt: 1, _id: 1 }
          : { createdAt: sortDirection, _id: sortDirection };

      const skip = (query.page - 1) * query.limit;

      const [items, total] = await Promise.all([
        ExplanationModel.find({ experimentId: experiment._id })
          .sort(sort)
          .skip(skip)
          .limit(query.limit)
          .lean(),
        ExplanationModel.countDocuments({ experimentId: experiment._id }),
      ]);

      return {
        data: items.map(toExplanationDto),
        meta: buildPaginationMeta({
          page: query.page,
          limit: query.limit,
          total,
        }),
      };
    },

    async updateExplanation(userId, explanationId, updates) {
      const { explanation, experiment } = await findOwnedExplanationOrThrow({
        explanationId,
        userId,
      });

      if (ACTIVE_RUN_STATUSES.includes(experiment.status)) {
        throw invalidStateError(
          'Cannot edit explanations while an experiment run is actively processing.'
        );
      }

      if (!hasExplanationChanged(explanation, updates)) {
        return toExplanationDto(explanation);
      }

      const allowedUpdates = {};
      for (const key of [
        'title',
        'content',
        'examples',
        'analogies',
        'teachingMethod',
        'sequence',
      ]) {
        if (updates[key] !== undefined) {
          allowedUpdates[key] = updates[key];
        }
      }

      const updated = await ExplanationModel.findByIdAndUpdate(
        explanation._id,
        {
          $set: allowedUpdates,
          $inc: { version: 1 },
        },
        { new: true, runValidators: true }
      ).lean();

      if (!updated) {
        throw notFoundError('Explanation not found.');
      }

      return toExplanationDto(updated);
    },

    async deleteExplanation(userId, explanationId) {
      const { explanation, experiment } = await findOwnedExplanationOrThrow({
        explanationId,
        userId,
      });

      // Pre-run deletion only per docs/api-contract.md §5.4 and docs/cahier_charge.md §5.12
      if (!PRE_RUN_STATUSES.includes(experiment.status) || experiment.lastRunAt !== null) {
        throw invalidStateError(
          'Cannot delete an explanation after the experiment has started.'
        );
      }

      await ExplanationModel.deleteOne({ _id: explanation._id });
      await syncExplanationCount(experiment._id);
    },

    /**
     * Creates an improved version as a NEW explanation document that records its lineage.
     * The source explanation and every historical run snapshot remain unchanged.
     */
    async createRevision(userId, explanationId, payload) {
      const { explanation: source, experiment } = await findOwnedExplanationOrThrow({
        explanationId,
        userId,
      });

      if (ACTIVE_RUN_STATUSES.includes(experiment.status)) {
        throw invalidStateError(
          'Cannot create explanation versions while an experiment run is actively processing.'
        );
      }

      let sourceRunId = null;
      if (payload.sourceRunId) {
        const run = await ExperimentRunModel.findOne({
          _id: payload.sourceRunId,
          experimentId: experiment._id,
          'explanationSnapshots.explanationId': source._id,
        })
          .select('_id')
          .lean();
        if (!run) {
          throw notFoundError('Source run not found for this explanation.');
        }
        sourceRunId = run._id;
      }

      const revision = (typeof source.revision === 'number' ? source.revision : 1) + 1;
      const currentCount = await ExplanationModel.countDocuments({ experimentId: experiment._id });

      const created = await ExplanationModel.create({
        experimentId: experiment._id,
        title: payload.title ?? revisionTitle(source.title, revision),
        content: payload.content,
        examples: payload.examples ?? [...(source.examples ?? [])],
        analogies: payload.analogies ?? [...(source.analogies ?? [])],
        teachingMethod: payload.teachingMethod ?? source.teachingMethod ?? '',
        sequence: currentCount,
        version: 1,
        revision,
        derivedFrom: {
          explanationId: source._id,
          version: typeof source.version === 'number' ? source.version : 1,
          runId: sourceRunId,
        },
        changeSummary: payload.changeSummary ?? '',
      });

      await syncExplanationCount(experiment._id);

      return toExplanationDto(created);
    },

    /**
     * Returns the explanation's lineage (all linked versions within the experiment) and the
     * immutable run snapshots in which each version was tested. Reads persisted data only.
     */
    async getHistory(userId, explanationId) {
      const { explanation, experiment } = await findOwnedExplanationOrThrow({
        explanationId,
        userId,
      });

      const [allExplanations, runs] = await Promise.all([
        ExplanationModel.find({ experimentId: experiment._id })
          .sort({ createdAt: 1, _id: 1 })
          .limit(500)
          .lean(),
        ExperimentRunModel.find({ experimentId: experiment._id })
          .sort({ runNumber: 1 })
          .select('runNumber status startedAt completedAt explanationSnapshots')
          .lean(),
      ]);

      const byId = new Map(allExplanations.map((item) => [String(item._id), item]));
      // Walk up to the root (cycle-safe), then collect the whole lineage tree.
      let root = explanation;
      const seen = new Set();
      while (root.derivedFrom?.explanationId && !seen.has(String(root._id))) {
        seen.add(String(root._id));
        const parent = byId.get(String(root.derivedFrom.explanationId));
        if (!parent) break;
        root = parent;
      }
      const lineageIds = new Set([String(root._id)]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const item of allExplanations) {
          const parentId = item.derivedFrom?.explanationId
            ? String(item.derivedFrom.explanationId)
            : null;
          if (parentId && lineageIds.has(parentId) && !lineageIds.has(String(item._id))) {
            lineageIds.add(String(item._id));
            grew = true;
          }
        }
      }
      // Lineage of a since-deleted root still includes the requested explanation.
      lineageIds.add(String(explanation._id));

      const lineage = allExplanations
        .filter((item) => lineageIds.has(String(item._id)))
        .map(toExplanationDto);

      const testedVersions = [];
      for (const run of runs) {
        for (const snapshot of run.explanationSnapshots ?? []) {
          if (!lineageIds.has(String(snapshot.explanationId))) continue;
          testedVersions.push({
            runId: String(run._id),
            runNumber: run.runNumber,
            runStatus: run.status,
            startedAt: run.startedAt ? new Date(run.startedAt).toISOString() : null,
            completedAt: run.completedAt ? new Date(run.completedAt).toISOString() : null,
            explanationId: String(snapshot.explanationId),
            title: snapshot.title,
            version: snapshot.version ?? 1,
            content: snapshot.content,
          });
        }
      }

      return {
        explanationId: String(explanation._id),
        rootExplanationId: String(root._id),
        lineage,
        testedVersions,
      };
    },

    async duplicateExplanation(userId, explanationId) {
      const { explanation, experiment } = await findOwnedExplanationOrThrow({
        explanationId,
        userId,
      });

      if (ACTIVE_RUN_STATUSES.includes(experiment.status)) {
        throw invalidStateError(
          'Cannot duplicate explanations while an experiment run is actively processing.'
        );
      }

      const currentCount = await ExplanationModel.countDocuments({
        experimentId: experiment._id,
      });

      const duplicated = await ExplanationModel.create({
        experimentId: experiment._id,
        title: `${explanation.title} (Copy)`,
        content: explanation.content,
        examples: [...(explanation.examples ?? [])],
        analogies: [...(explanation.analogies ?? [])],
        teachingMethod: explanation.teachingMethod ?? '',
        sequence: currentCount,
        version: 1,
      });

      await syncExplanationCount(experiment._id);

      return toExplanationDto(duplicated);
    },
  };
}
