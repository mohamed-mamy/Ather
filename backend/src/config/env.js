import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required').optional(),
  AUTH_JWT_SECRET: z
    .string()
    .min(32, 'AUTH_JWT_SECRET must be at least 32 characters long')
    .optional(),
  AUTH_TOKEN_TTL: z.string().min(1).default('24h'),
  AUTH_RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  AUTH_BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  PAGINATION_MAX_LIMIT: z.coerce.number().int().min(1).max(500).default(100),
  SUGGESTED_GROUP_SIZE: z.coerce.number().int().min(1).max(20).default(4),
  RATE_LIMIT_AUTH_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(1).default(30),
  RATE_LIMIT_RECOVERY_MAX: z.coerce.number().int().min(1).default(10),
  RATE_LIMIT_AI_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  RATE_LIMIT_AI_MAX: z.coerce.number().int().min(1).default(30),
  RATE_LIMIT_API_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
  RATE_LIMIT_API_MAX: z.coerce.number().int().min(1).default(300),
  TRUST_PROXY: z.string().optional().default('false'),

  // Phase 4 — Server-side AI Provider & Worker Configuration
  AI_PROVIDER_MODE: z.enum(['grok', 'groq', 'mock']).optional(),
  GROQ_API_KEY: z.string().trim().optional(),
  GROQ_API_KEY_1: z.string().trim().optional(),
  GROQ_API_KEY_2: z.string().trim().optional(),
  GROQ_API_KEY_3: z.string().trim().optional(),
  GROQ_MODEL: z.string().trim().min(1).default('openai/gpt-oss-120b'),
  GROK_API_KEY: z.string().optional(),
  GROK_MODEL: z.string().min(1).default('grok-3-mini'),
  GROK_API_BASE_URL: z.string().url().default('https://api.x.ai/v1'),
  GROK_TIMEOUT_MS: z.coerce.number().int().min(500).max(120000).default(30000),
  GROK_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  AI_LANGUAGE_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
  GROK_MAX_INPUT_CHARS: z.coerce.number().int().min(1000).max(200000).default(32000),
  GROK_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(16384).default(2048),
  RUN_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(2),
  RUN_WORKER_POLL_MS: z.coerce.number().int().min(100).max(60000).default(2000),
  RUN_WORKER_LEASE_MS: z.coerce.number().int().min(5000).max(600000).default(120000),
  ENABLE_INLINE_WORKER: z.string().optional().default('true'),
});

export function loadConfig(source = process.env, { requireDb = true } = {}) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;

  if (requireDb && !data.MONGODB_URI) {
    throw new Error('Invalid environment configuration: MONGODB_URI is required');
  }

  if (!data.AUTH_JWT_SECRET) {
    if (data.NODE_ENV === 'test') {
      data.AUTH_JWT_SECRET = 'test-only-secret-at-least-32-characters-long-ather';
    } else {
      throw new Error(
        'Invalid environment configuration: AUTH_JWT_SECRET is required (minimum 32 characters)'
      );
    }
  }

  const aiProviderMode =
    data.AI_PROVIDER_MODE ??
    (data.NODE_ENV === 'production' || data.NODE_ENV === 'staging' ? 'grok' : 'mock');

  const stageKeys = [data.GROQ_API_KEY_1, data.GROQ_API_KEY_2, data.GROQ_API_KEY_3];
  const splitGroq = aiProviderMode === 'groq' && stageKeys.some(Boolean);
  const validKey = key => key && key !== 'your_groq_api_key_here';
  if (splitGroq) {
    if (!stageKeys.every(validKey) || new Set(stageKeys).size !== 3) {
      throw new Error('Configure three distinct keys in GROQ_API_KEY_1, GROQ_API_KEY_2 and GROQ_API_KEY_3.');
    }
  } else if (aiProviderMode === 'groq' && !validKey(data.GROQ_API_KEY)) {
    throw new Error('GROQ_API_KEY is required for single-key Groq mode, or configure all three numbered keys.');
  }

  const trimmedGrokKey = (data.GROK_API_KEY ?? '').trim();
  if (
    aiProviderMode === 'grok' &&
    (!trimmedGrokKey || trimmedGrokKey === 'your_grok_api_key_here')
  ) {
    throw new Error(
      'Invalid environment configuration: GROK_API_KEY is required when AI_PROVIDER_MODE=grok'
    );
  }

  const allowedOrigins = data.FRONTEND_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const rawTrustProxy = (data.TRUST_PROXY ?? 'false').trim().toLowerCase();
  const trustProxy =
    rawTrustProxy === 'true'
      ? 1
      : /^\d+$/.test(rawTrustProxy)
        ? Number(rawTrustProxy)
        : false;

  const rawInlineWorker = (data.ENABLE_INLINE_WORKER ?? 'true').trim().toLowerCase();
  const inlineWorker = !['false', '0', 'no'].includes(rawInlineWorker);

  return Object.freeze({
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    trustProxy,
    mongodbUri: data.MONGODB_URI ?? '',
    auth: Object.freeze({
      jwtSecret: data.AUTH_JWT_SECRET,
      tokenTtl: data.AUTH_TOKEN_TTL,
      resetTokenTtlMinutes: data.AUTH_RESET_TOKEN_TTL_MINUTES,
      bcryptRounds: data.AUTH_BCRYPT_ROUNDS,
    }),
    cors: Object.freeze({
      allowedOrigins,
    }),
    pagination: Object.freeze({
      defaultPage: 1,
      defaultLimit: 20,
      maxLimit: data.PAGINATION_MAX_LIMIT,
    }),
    learners: Object.freeze({
      suggestedGroupSize: data.SUGGESTED_GROUP_SIZE,
    }),
    rateLimit: Object.freeze({
      authWindowMs: data.RATE_LIMIT_AUTH_WINDOW_MS,
      authMax: data.RATE_LIMIT_AUTH_MAX,
      recoveryMax: data.RATE_LIMIT_RECOVERY_MAX,
      aiWindowMs: data.RATE_LIMIT_AI_WINDOW_MS,
      aiMax: data.RATE_LIMIT_AI_MAX,
      apiWindowMs: data.RATE_LIMIT_API_WINDOW_MS,
      apiMax: data.RATE_LIMIT_API_MAX,
    }),
    ai: Object.freeze({
      mode: aiProviderMode,
      grokApiKey: trimmedGrokKey,
      groqApiKey: splitGroq ? undefined : data.GROQ_API_KEY,
      groqApiKeys: splitGroq ? Object.freeze(stageKeys) : undefined,
      groqModel: data.GROQ_MODEL,
      grokModel: data.GROK_MODEL,
      grokApiBaseUrl: data.GROK_API_BASE_URL.replace(/\/+$/, ''),
      timeoutMs: data.GROK_TIMEOUT_MS,
      maxRetries: data.GROK_MAX_RETRIES,
      languageRetries: data.AI_LANGUAGE_RETRIES,
      maxInputChars: data.GROK_MAX_INPUT_CHARS,
      maxOutputTokens: data.GROK_MAX_OUTPUT_TOKENS,
    }),
    worker: Object.freeze({
      inlineEnabled: inlineWorker,
      concurrency: data.RUN_WORKER_CONCURRENCY,
      pollMs: data.RUN_WORKER_POLL_MS,
      leaseMs: data.RUN_WORKER_LEASE_MS,
    }),
  });
}
