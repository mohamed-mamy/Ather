import { sendSuccess } from '../../shared/http/response.js';
import { requestLanguage } from '../../shared/language/request-language.js';

export function createLearnersController(learnersService) {
  return {
    async list(req, res, next) {
      try {
        const { data, meta } = await learnersService.listActiveLearners(req.validatedQuery, requestLanguage(req));
        return sendSuccess(res, { status: 200, data, meta });
      } catch (error) {
        return next(error);
      }
    },

    async getById(req, res, next) {
      try {
        const learner = await learnersService.getLearnerById(req.validatedParams.learnerId, requestLanguage(req));
        return sendSuccess(res, { status: 200, data: learner });
      } catch (error) {
        return next(error);
      }
    },

    async suggestedGroup(req, res, next) {
      try {
        const result = await learnersService.getSuggestedGroup(req.validatedBody, requestLanguage(req));
        return sendSuccess(res, { status: 200, data: result });
      } catch (error) {
        return next(error);
      }
    },
  };
}
