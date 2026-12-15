import { sendSuccess } from '../../shared/http/response.js';

export function createRunsController(runsService) {
  return {
    async startRun(req, res, next) {
      try {
        const run = await runsService.startRun(req.user.id, req.validatedParams.experimentId);
        return sendSuccess(res, { status: 202, data: run });
      } catch (error) {
        return next(error);
      }
    },

    async getStatus(req, res, next) {
      try {
        const run = await runsService.getRunStatus(req.user.id, req.validatedParams.runId);
        return sendSuccess(res, { status: 200, data: run });
      } catch (error) {
        return next(error);
      }
    },

    async listByExperiment(req, res, next) {
      try {
        const runs = await runsService.listExperimentRuns(
          req.user.id,
          req.validatedParams.experimentId
        );
        return sendSuccess(res, { status: 200, data: runs });
      } catch (error) {
        return next(error);
      }
    },

    async retryRun(req, res, next) {
      try {
        const run = await runsService.retryRun(req.user.id, req.validatedParams.runId);
        return sendSuccess(res, { status: 202, data: run });
      } catch (error) {
        return next(error);
      }
    },
  };
}
