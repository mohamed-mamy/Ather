import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createLogger } from './infrastructure/logging/logger.js';
import { requestContextMiddleware } from './middleware/request-context.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createRateLimiter } from './middleware/rate-limit.js';
import { createAuthenticateMiddleware } from './middleware/authenticate.js';
import { createRecoveryDeliveryAdapter } from './modules/auth/recovery-delivery.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createAuthController } from './modules/auth/auth.controller.js';
import { createUsersService } from './modules/users/users.service.js';
import { createUsersController } from './modules/users/users.controller.js';
import { createExperimentsService } from './modules/experiments/experiments.service.js';
import { createExperimentsController } from './modules/experiments/experiments.controller.js';
import { createExplanationsService } from './modules/explanations/explanations.service.js';
import { createExplanationsController } from './modules/explanations/explanations.controller.js';
import { createLearnersService } from './modules/learners/learners.service.js';
import { createLearnersController } from './modules/learners/learners.controller.js';
import { createRunsService } from './modules/runs/runs.service.js';
import { createRunsController } from './modules/runs/runs.controller.js';
import { createReportsService } from './modules/reports/reports.service.js';
import { createReportsController } from './modules/reports/reports.controller.js';
import { createAiProviderService } from './modules/ai-provider/ai-provider.service.js';
import { createRecommendationsService } from './modules/recommendations/recommendations.service.js';
import { createRecommendationsController } from './modules/recommendations/recommendations.controller.js';
import { createXrayService } from './modules/xray/xray.service.js';
import { createTranslationService } from './modules/translation/translation.service.js';
import { createRunJobQueue } from './infrastructure/jobs/run-job-queue.js';
import { buildRunProcessingRuntime } from './infrastructure/jobs/run-worker.js';
import { createApiRouter } from './routes/index.js';

export function createApp({
  config,
  logger,
  recoveryDelivery,
  runJobQueue,
  runOrchestrator,
  aiProvider,
  aiAdapter,
  enableInlineWorker = false,
} = {}) {
  const appLogger = logger ?? createLogger({ silent: config.nodeEnv === 'test' });
  const deliveryAdapter =
    recoveryDelivery ??
    createRecoveryDeliveryAdapter({
      logger: appLogger,
      nodeEnv: config.nodeEnv,
    });

  const providerService =
    aiProvider ??
    createAiProviderService({
      config,
      logger: appLogger,
      adapter: aiAdapter,
    });

  const orchestrator =
    runOrchestrator ??
    (enableInlineWorker
      ? buildRunProcessingRuntime({
          config,
          logger: appLogger,
          aiProvider: providerService,
        }).runOrchestrator
      : null);

  const jobQueue =
    runJobQueue ??
    createRunJobQueue({
      logger: appLogger,
      processRun: orchestrator
        ? (runId) => orchestrator.processRun(runId, { workerId: 'inline-dev-worker' })
        : undefined,
    });

  const authService = createAuthService({
    config,
    recoveryDelivery: deliveryAdapter,
    logger: appLogger,
  });
  const usersService = createUsersService();
  const experimentsService = createExperimentsService();
  const explanationsService = createExplanationsService();
  const learnersService = createLearnersService({
    suggestedGroupSize: config.learners?.suggestedGroupSize ?? 4,
  });
  const runsService = createRunsService({ runJobQueue: jobQueue });
  const reportsService = createReportsService({ logger: appLogger });
  const recommendationsService = createRecommendationsService({
    aiProvider: providerService,
    config,
    logger: appLogger,
  });

  const authController = createAuthController(authService);
  const usersController = createUsersController(usersService);
  const experimentsController = createExperimentsController(experimentsService);
  const explanationsController = createExplanationsController(explanationsService);
  const learnersController = createLearnersController(learnersService);
  const runsController = createRunsController(runsService);
  const reportsController = createReportsController(reportsService);
  const xrayService = createXrayService({
    aiProvider: providerService,
    config,
    logger: appLogger,
  });
  const translationService = createTranslationService({
    aiProvider: providerService,
    config,
    logger: appLogger,
  });
  const recommendationsController = createRecommendationsController(
    recommendationsService,
    xrayService,
    translationService
  );

  const authenticate = createAuthenticateMiddleware(authService);

  const authRateLimiter = createRateLimiter({
    windowMs: config.rateLimit.authWindowMs,
    max: config.rateLimit.authMax,
    logger: appLogger,
  });

  const recoveryRateLimiter = createRateLimiter({
    windowMs: config.rateLimit.authWindowMs,
    max: config.rateLimit.recoveryMax,
    logger: appLogger,
  });

  const aiRateLimiter = createRateLimiter({
    windowMs: config.rateLimit.aiWindowMs ?? 15 * 60 * 1000,
    max: config.rateLimit.aiMax ?? 30,
    logger: appLogger,
  });

  const apiRateLimiter = createRateLimiter({
    windowMs: config.rateLimit.apiWindowMs ?? 15 * 60 * 1000,
    max: config.rateLimit.apiMax ?? 300,
    logger: appLogger,
  });

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) {
    app.set('trust proxy', config.trustProxy);
  }
  app.use(helmet());

  const allowedOrigins = config.cors.allowedOrigins;
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(requestContextMiddleware(appLogger));

  const apiRouter = createApiRouter({
    authController,
    usersController,
    experimentsController,
    explanationsController,
    learnersController,
    runsController,
    reportsController,
    recommendationsController,
    authenticate,
    authRateLimiter,
    recoveryRateLimiter,
    aiRateLimiter,
    paginationConfig: config.pagination,
  });

  app.use('/api/v1', (req, res, next) => {
    if (req.path === '/health') {
      return next();
    }
    return apiRateLimiter(req, res, next);
  });
  app.use('/api/v1', apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler(appLogger));

  return app;
}
