import { Router } from 'express';
import { validateRequest } from '../../middleware/validate.js';
import {
  createRevisionSchema,
  explanationIdParamSchema,
  updateExplanationSchema,
} from './explanations.validation.js';

export function createExplanationsRouter({ explanationsController, authenticate }) {
  const router = Router();

  router.put(
    '/:explanationId',
    authenticate,
    validateRequest({ params: explanationIdParamSchema, body: updateExplanationSchema }),
    explanationsController.update
  );

  router.delete(
    '/:explanationId',
    authenticate,
    validateRequest({ params: explanationIdParamSchema }),
    explanationsController.remove
  );

  router.post(
    '/:explanationId/duplicate',
    authenticate,
    validateRequest({ params: explanationIdParamSchema }),
    explanationsController.duplicate
  );

  // V2: create an improved version as a NEW explanation linked to its source (source is never modified)
  router.post(
    '/:explanationId/revisions',
    authenticate,
    validateRequest({ params: explanationIdParamSchema, body: createRevisionSchema }),
    explanationsController.createRevision
  );

  // V2: version lineage + immutable run-snapshot history (zero AI calls)
  router.get(
    '/:explanationId/history',
    authenticate,
    validateRequest({ params: explanationIdParamSchema }),
    explanationsController.history
  );

  return router;
}
