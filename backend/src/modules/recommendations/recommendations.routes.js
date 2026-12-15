import { Router } from 'express';
import { validateRequest } from '../../middleware/validate.js';
import {
  improveExplanationRequestSchema,
  suggestExplanationRequestSchema,
} from './recommendation.schemas.js';
import { xraySuggestionRequestSchema } from '../xray/xray.schemas.js';
import { translateRequestSchema } from '../translation/translation.schemas.js';

export function createAiRouter({ recommendationsController, authenticate, aiRateLimiter }) {
  const router = Router();

  router.post(
    '/suggest-explanation',
    authenticate,
    aiRateLimiter,
    validateRequest({ body: suggestExplanationRequestSchema }),
    recommendationsController.suggestExplanation
  );

  router.post(
    '/improve-explanation',
    authenticate,
    aiRateLimiter,
    validateRequest({ body: improveExplanationRequestSchema }),
    recommendationsController.improveExplanation
  );

  if (recommendationsController.xraySuggestion) {
    router.post(
      '/xray-suggestion',
      authenticate,
      aiRateLimiter,
      validateRequest({ body: xraySuggestionRequestSchema }),
      recommendationsController.xraySuggestion
    );
  }

  if (recommendationsController.translate) {
    router.post(
      '/translate',
      authenticate,
      aiRateLimiter,
      validateRequest({ body: translateRequestSchema }),
      recommendationsController.translate
    );
  }

  return router;
}
