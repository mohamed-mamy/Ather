import { resolveExperimentLanguage } from '../../shared/language/language.js';
import { localizeLearner } from '../learners/learner.dto.js';
import {
  duplicateRunRequestError,
  invalidStateError,
  notFoundError,
  runConfigurationIncompleteError,
} from '../../shared/errors/app-error.js';
import { ExperimentModel } from '../experiments/experiment.model.js';
import { findOwnedExperimentOrThrow } from '../experiments/ownership.js';
import { ExplanationModel } from '../explanations/explanation.model.js';
import { VirtualLearnerModel } from '../learners/virtual-learner.model.js';
import { SimulationModel } from '../simulations/simulation.model.js';
import { AssessmentModel } from '../assessments/assessment.model.js';
import { ACTIVE_RUN_RECORD_STATUSES, ExperimentRunModel } from './experiment-run.model.js';
import { toRunDto, toRunSummaryDto } from './run.dto.js';

/**
 * Real execution counts read from persisted Simulations/Assessments records.
 * Never a percentage estimate: totals are explanations x learners from the immutable run snapshot.
 */
async function loadExecutionProgress(run) {
  const total =
    (run.explanationSnapshots?.length ?? 0) * (run.learnerSnapshots?.length ?? 0);
  const [simCounts, assessCounts] = await Promise.all([
    SimulationModel.aggregate([
      { $match: { experimentRunId: run._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    AssessmentModel.aggregate([
      { $match: { experimentRunId: run._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);
  const countOf = (rows, status) => rows.find((row) => row._id === status)?.count ?? 0;
  return {
    pairsTotal: total,
    simulations: {
      completed: countOf(simCounts, 'Completed'),
      failed: countOf(simCounts, 'Failed'),
      total,
    },
    assessments: {
      completed: countOf(assessCounts, 'Completed'),
      failed: countOf(assessCounts, 'Failed'),
      total,
    },
    reportReady: Boolean(run.stageCheckpoints?.analyzingCompletedAt),
  };
}

function buildExperimentSnapshot(experiment) {
  return {
    title: experiment.title,
    subject: experiment.subject,
    educationLevel: experiment.educationLevel,
    concept: experiment.concept,
    description: experiment.description ?? '',
    learningObjectives: [...(experiment.learningObjectives ?? [])],
    prerequisites: [...(experiment.prerequisites ?? [])],
    // V2: frozen with the run so every stage and every re-read uses the same language.
    language: resolveExperimentLanguage(experiment),
  };
}

function buildExplanationSnapshots(explanations) {
  return explanations.map((exp) => ({
    explanationId: exp._id,
    title: exp.title,
    content: exp.content,
    examples: [...(exp.examples ?? [])],
    analogies: [...(exp.analogies ?? [])],
    teachingMethod: exp.teachingMethod ?? '',
    sequence: typeof exp.sequence === 'number' ? exp.sequence : 0,
    version: typeof exp.version === 'number' ? exp.version : 1,
  }));
}

function buildLearnerSnapshots(orderedLearners, language) {
  // Learner profiles are snapshotted in the experiment language (same traits, translated text).
  return orderedLearners.map((source) => localizeLearner(source, language)).map((learner) => ({
    learnerId: learner._id,
    name: learner.name,
    avatar: learner.avatar ?? '',
    description: learner.description ?? '',
    cognitiveProfile: learner.cognitiveProfile ?? '',
    initialKnowledge: learner.initialKnowledge ?? '',
    strengths: [...(learner.strengths ?? [])],
    weaknesses: [...(learner.weaknesses ?? [])],
    commonMisconceptions: [...(learner.commonMisconceptions ?? [])],
    learningBehavior: learner.learningBehavior ?? '',
    responsePatterns: learner.responsePatterns ?? '',
  }));
}

export function createRunsService({ runJobQueue }) {
  return {
    async startRun(userId, experimentId) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });

      // Duplicate active-run check
      const existingActive = await ExperimentRunModel.exists({
        experimentId: experiment._id,
        status: { $in: ACTIVE_RUN_RECORD_STATUSES },
      });
      if (existingActive) {
        throw duplicateRunRequestError();
      }

      const selectedLearnerIds = [
        ...new Set((experiment.selectedLearners ?? []).map((id) => String(id))),
      ];

      const [explanations, activeLearners] = await Promise.all([
        ExplanationModel.find({ experimentId: experiment._id })
          .sort({ sequence: 1, createdAt: 1, _id: 1 })
          .lean(),
        selectedLearnerIds.length > 0
          ? VirtualLearnerModel.find({
              _id: { $in: selectedLearnerIds },
              isActive: true,
            }).lean()
          : Promise.resolve([]),
      ]);

      const readinessErrors = {};
      if (explanations.length === 0) {
        readinessErrors.explanations = 'At least one saved explanation is required.';
      }
      if (selectedLearnerIds.length === 0) {
        readinessErrors.selectedLearners = 'At least one virtual learner must be selected.';
      } else if (activeLearners.length !== selectedLearnerIds.length) {
        readinessErrors.selectedLearners =
          'One or more selected virtual learners are unavailable.';
      }

      if (Object.keys(readinessErrors).length > 0) {
        throw runConfigurationIncompleteError(readinessErrors);
      }

      const learnerMap = new Map(activeLearners.map((l) => [String(l._id), l]));
      const orderedLearners = selectedLearnerIds.map((id) => learnerMap.get(id)).filter(Boolean);

      const latestRun = await ExperimentRunModel.findOne({ experimentId: experiment._id })
        .sort({ runNumber: -1 })
        .select('runNumber')
        .lean();
      const nextRunNumber = (latestRun?.runNumber ?? 0) + 1;
      const startedAt = new Date();

      let createdRun;
      try {
        createdRun = await ExperimentRunModel.create({
          experimentId: experiment._id,
          runNumber: nextRunNumber,
          experimentSnapshot: buildExperimentSnapshot(experiment),
          explanationSnapshots: buildExplanationSnapshots(explanations),
          learnerSnapshots: buildLearnerSnapshots(orderedLearners, resolveExperimentLanguage(experiment)),
          status: 'Ready',
          currentStage: 'Ready',
          startedAt,
          completedAt: null,
          errorDetails: null,
        });
      } catch (error) {
        if (error?.code === 11000) {
          throw duplicateRunRequestError();
        }
        throw error;
      }

      await ExperimentModel.updateOne(
        { _id: experiment._id, userId },
        {
          $set: {
            status: 'Ready',
            lastRunAt: startedAt,
            latestRunId: createdRun._id,
            explanationCount: explanations.length,
          },
        }
      );

      await runJobQueue.enqueueRun({
        runId: String(createdRun._id),
        experimentId: String(experiment._id),
        runNumber: createdRun.runNumber,
        idempotencyKey: `${experiment._id}:${createdRun.runNumber}`,
      });

      return toRunDto(createdRun);
    },

    async getRunStatus(userId, runId) {
      const run = await ExperimentRunModel.findById(runId).lean();
      if (!run) {
        throw notFoundError('Run not found.');
      }

      // Enforce ownership via parent experiment (returns 404 for foreign owners)
      await findOwnedExperimentOrThrow({
        experimentId: String(run.experimentId),
        userId,
      });

      return {
        ...toRunDto(run),
        executionProgress: await loadExecutionProgress(run),
      };
    },

    /**
     * GET /experiments/:experimentId/runs — owned run history (newest first) for
     * reopening saved experiments and selecting Impact comparisons. Zero AI calls.
     */
    async listExperimentRuns(userId, experimentId) {
      const experiment = await findOwnedExperimentOrThrow({ experimentId, userId });
      const runs = await ExperimentRunModel.find({ experimentId: experiment._id })
        .sort({ runNumber: -1 })
        .select(
          'experimentId runNumber status currentStage startedAt completedAt errorDetails explanationSnapshots learnerSnapshots'
        )
        .lean();
      return runs.map(toRunSummaryDto);
    },

    async retryRun(userId, runId) {
      const run = await ExperimentRunModel.findById(runId).lean();
      if (!run) {
        throw notFoundError('Run not found.');
      }

      // Enforce ownership via parent experiment (returns 404 for foreign owners)
      const experiment = await findOwnedExperimentOrThrow({
        experimentId: String(run.experimentId),
        userId,
      });

      if (run.status !== 'Failed') {
        throw invalidStateError('Only failed runs can be retried.');
      }

      const anotherActive = await ExperimentRunModel.exists({
        experimentId: experiment._id,
        _id: { $ne: run._id },
        status: { $in: ACTIVE_RUN_RECORD_STATUSES },
      });
      if (anotherActive) {
        throw invalidStateError('Another active run already exists for this experiment.');
      }

      let retriedRun;
      try {
        retriedRun = await ExperimentRunModel.findOneAndUpdate(
          {
            _id: run._id,
            status: 'Failed',
          },
          {
            $set: {
              status: 'Ready',
              currentStage: 'Ready',
              errorCode: null,
              errorDetails: null,
              'workerLease.workerId': null,
              'workerLease.lockedAt': null,
              'workerLease.expiresAt': null,
            },
          },
          { new: true }
        ).lean();
      } catch (error) {
        if (error?.code === 11000) {
          throw invalidStateError('Another active run already exists for this experiment.');
        }
        throw error;
      }

      if (!retriedRun) {
        throw invalidStateError('Run is no longer in a retryable state.');
      }

      await ExperimentModel.updateOne(
        { _id: experiment._id, userId },
        { $set: { status: 'Ready' } }
      );

      const attemptNumber = (retriedRun.stageCheckpoints?.attemptCount ?? 0) + 1;
      await runJobQueue.enqueueRun({
        runId: String(retriedRun._id),
        experimentId: String(experiment._id),
        runNumber: retriedRun.runNumber,
        idempotencyKey: `${experiment._id}:${retriedRun.runNumber}:retry:${attemptNumber}`,
        isRetry: true,
      });

      return toRunDto(retriedRun);
    },
  };
}
