import { Router } from 'express';
import { validateRequest } from '../../middleware/validate.js';
import {
  createExperimentSchema,
  createListExperimentsQuerySchema,
  experimentIdParamSchema,
  updateExperimentSchema,
} from './experiments.validation.js';
import {
  createExplanationSchema,
  createListExplanationsQuerySchema,
} from '../explanations/explanations.validation.js';
import { emptyRunStartBodySchema } from '../runs/runs.validation.js';

export function createExperimentsRouter({
  experimentsController,
  explanationsController,
  runsController,
  authenticate,
  paginationConfig,
}) {
  const router = Router();
  const listExperimentsQuerySchema = createListExperimentsQuerySchema(paginationConfig);
  const listExplanationsQuerySchema = createListExplanationsQuerySchema(paginationConfig);

  router.post(
    '/',
    authenticate,
    validateRequest({ body: createExperimentSchema }),
    experimentsController.create
  );

  router.get(
    '/',
    authenticate,
    validateRequest({ query: listExperimentsQuerySchema }),
    experimentsController.list
  );

  router.get(
    '/:experimentId',
    authenticate,
    validateRequest({ params: experimentIdParamSchema }),
    experimentsController.getById
  );

  router.put(
    '/:experimentId',
    authenticate,
    validateRequest({ params: experimentIdParamSchema, body: updateExperimentSchema }),
    experimentsController.update
  );

  router.delete(
    '/:experimentId',
    authenticate,
    validateRequest({ params: experimentIdParamSchema }),
    experimentsController.remove
  );

  router.post(
    '/:experimentId/copy',
    authenticate,
    validateRequest({ params: experimentIdParamSchema }),
    experimentsController.copy
  );

  // Nested explanation routes per docs/api-contract.md §5.1–5.2
  router.post(
    '/:experimentId/explanations',
    authenticate,
    validateRequest({ params: experimentIdParamSchema, body: createExplanationSchema }),
    explanationsController.create
  );

  router.get(
    '/:experimentId/explanations',
    authenticate,
    validateRequest({ params: experimentIdParamSchema, query: listExplanationsQuerySchema }),
    explanationsController.listByExperiment
  );

  // Nested run creation route per docs/api-contract.md §7.1
  router.post(
    '/:experimentId/runs',
    authenticate,
    validateRequest({ params: experimentIdParamSchema, body: emptyRunStartBodySchema }),
    runsController.startRun
  );

  // V2 additive read: owned run history for an experiment (newest first)
  router.get(
    '/:experimentId/runs',
    authenticate,
    validateRequest({ params: experimentIdParamSchema }),
    runsController.listByExperiment
  );

  return router;
}
