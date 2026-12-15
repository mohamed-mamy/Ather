import { sendNoContent, sendSuccess } from '../../shared/http/response.js';

export function createExplanationsController(explanationsService) {
  return {
    async create(req, res, next) {
      try {
        const explanation = await explanationsService.createExplanation(
          req.user.id,
          req.validatedParams.experimentId,
          req.validatedBody
        );
        return sendSuccess(res, { status: 201, data: explanation });
      } catch (error) {
        return next(error);
      }
    },

    async listByExperiment(req, res, next) {
      try {
        const { data, meta } = await explanationsService.listByExperiment(
          req.user.id,
          req.validatedParams.experimentId,
          req.validatedQuery
        );
        return sendSuccess(res, { status: 200, data, meta });
      } catch (error) {
        return next(error);
      }
    },

    async update(req, res, next) {
      try {
        const explanation = await explanationsService.updateExplanation(
          req.user.id,
          req.validatedParams.explanationId,
          req.validatedBody
        );
        return sendSuccess(res, { status: 200, data: explanation });
      } catch (error) {
        return next(error);
      }
    },

    async remove(req, res, next) {
      try {
        await explanationsService.deleteExplanation(
          req.user.id,
          req.validatedParams.explanationId
        );
        return sendNoContent(res);
      } catch (error) {
        return next(error);
      }
    },

    async createRevision(req, res, next) {
      try {
        const revision = await explanationsService.createRevision(
          req.user.id,
          req.validatedParams.explanationId,
          req.validatedBody
        );
        return sendSuccess(res, { status: 201, data: revision });
      } catch (error) {
        return next(error);
      }
    },

    async history(req, res, next) {
      try {
        const history = await explanationsService.getHistory(
          req.user.id,
          req.validatedParams.explanationId
        );
        return sendSuccess(res, { status: 200, data: history });
      } catch (error) {
        return next(error);
      }
    },

    async duplicate(req, res, next) {
      try {
        const duplicated = await explanationsService.duplicateExplanation(
          req.user.id,
          req.validatedParams.explanationId
        );
        return sendSuccess(res, { status: 201, data: duplicated });
      } catch (error) {
        return next(error);
      }
    },
  };
}
