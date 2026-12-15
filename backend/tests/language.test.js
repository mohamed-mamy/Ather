import fs from 'node:fs';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { loadConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { createRunJobQueue } from '../src/infrastructure/jobs/run-job-queue.js';
import {
  buildRunProcessingRuntime,
  createRunWorkerLoop,
} from '../src/infrastructure/jobs/run-worker.js';
import { createMockAdapter } from '../src/modules/ai-provider/mock.adapter.js';
import {
  ErrorCodes,
  aiProviderTimeoutError,
} from '../src/shared/errors/app-error.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { AuthSessionModel } from '../src/modules/auth/auth-session.model.js';
import { ExperimentModel } from '../src/modules/experiments/experiment.model.js';
import { ExplanationModel } from '../src/modules/explanations/explanation.model.js';
import { VirtualLearnerModel } from '../src/modules/learners/virtual-learner.model.js';
import { ExperimentRunModel } from '../src/modules/runs/experiment-run.model.js';
import { SimulationModel } from '../src/modules/simulations/simulation.model.js';
import { AssessmentModel } from '../src/modules/assessments/assessment.model.js';
import { ReportModel } from '../src/modules/reports/report.model.js';

let mongoServer;
let config;
let app;
let aiCallCounter = 0;

function detectSystemMongod() {
  if (process.env.MONGOMS_SYSTEM_BINARY && fs.existsSync(process.env.MONGOMS_SYSTEM_BINARY)) {
    return process.env.MONGOMS_SYSTEM_BINARY;
  }
  const windowsCandidates = [
    'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe',
    'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
    'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe',
  ];
  for (const candidate of windowsCandidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

async function registerAndLogin(email, targetApp = app) {
  const payload = {
    fullName: `Teacher ${email}`,
    email,
    password: 'StrongPassword123!',
    subject: 'Physics',
    specialization: 'Optics',
    educationLevel: 'High School',
  };
  await request(targetApp).post('/api/v1/auth/register').send(payload);
  const res = await request(targetApp).post('/api/v1/auth/login').send({
    email: payload.email,
    password: payload.password,
  });
  return {
    user: res.body.data.user,
    token: res.body.data.credential,
  };
}

/**
 * Clearly marked SYNTHETIC test fixtures only — never product catalogue entries.
 */
async function createSyntheticLearnerFixtures() {
  return VirtualLearnerModel.create([
    {
      name: 'Synthetic Learner Alpha',
      avatar: 'synthetic-alpha',
      description: 'Synthetic stepwise test learner.',
      cognitiveProfile: 'Stepwise reasoner',
      initialKnowledge: 'Foundational',
      strengths: ['Structured definitions'],
      weaknesses: ['Fast conceptual jumps'],
      commonMisconceptions: ['Confuses speed with wavelength'],
      learningBehavior: 'Step-by-step progression',
      responsePatterns: 'Prefers worked examples',
      isActive: true,
    },
    {
      name: 'Synthetic Learner Beta',
      avatar: 'synthetic-beta',
      description: 'Synthetic analogy test learner.',
      cognitiveProfile: 'Analogy learner',
      initialKnowledge: 'Beginner',
      strengths: ['Real-world analogies'],
      weaknesses: ['Abstract symbolic transfer'],
      commonMisconceptions: ['Overgeneralizes concrete example'],
      learningBehavior: 'Analogy-driven',
      responsePatterns: 'Maps concepts to everyday events',
      isActive: true,
    },
  ]);
}

async function setupConfiguredExperiment(token, learners, targetApp = app) {
  const expRes = await request(targetApp)
    .post('/api/v1/experiments')
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Refraction Full Analysis Lab',
      subject: 'Physics',
      educationLevel: 'High School',
      concept: 'Refraction of light',
      description: 'Compare two teaching approaches end-to-end.',
      learningObjectives: ['Explain why light bends', 'Apply refraction in new media'],
      prerequisites: ['Wave speed basics'],
      selectedLearners: learners.map((l) => String(l._id)),
    });
  const experimentId = expRes.body.data.id;

  const exp1 = await request(targetApp)
    .post(`/api/v1/experiments/${experimentId}/explanations`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Explanation One — Analogy',
      content: 'Light slows down and bends like car wheels crossing from pavement into mud.',
      examples: ['Bent straw in a glass of water'],
      analogies: ['Car wheels hitting mud at an angle'],
      teachingMethod: 'Analogy first',
      sequence: 1,
    });

  const exp2 = await request(targetApp)
    .post(`/api/v1/experiments/${experimentId}/explanations`)
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'Explanation Two — Formal Law',
      content: 'Snell law relates refractive index and angle via n1*sin(theta1) = n2*sin(theta2).',
      examples: [],
      analogies: [],
      teachingMethod: 'Formal definition',
      sequence: 2,
    });

  return {
    experimentId,
    explanations: [exp1.body.data, exp2.body.data],
  };
}

beforeAll(async () => {
  const systemBinary = detectSystemMongod();
  mongoServer = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  await mongoose.connect(mongoServer.getUri());

  await Promise.all([
    UserModel.syncIndexes(),
    AuthSessionModel.syncIndexes(),
    ExperimentModel.syncIndexes(),
    ExplanationModel.syncIndexes(),
    VirtualLearnerModel.syncIndexes(),
    ExperimentRunModel.syncIndexes(),
    SimulationModel.syncIndexes(),
    AssessmentModel.syncIndexes(),
    ReportModel.syncIndexes(),
  ]);

  config = loadConfig(
    {
      NODE_ENV: 'test',
      AI_PROVIDER_MODE: 'mock',
      GROK_MODEL: 'grok-3-mini',
      RUN_WORKER_CONCURRENCY: '2',
      AUTH_JWT_SECRET: 'test-secret-for-v2-language-consistency-tests-1234567890',
      AUTH_BCRYPT_ROUNDS: '4',
      RATE_LIMIT_AUTH_MAX: '500',
      RATE_LIMIT_AI_MAX: '500',
    },
    { requireDb: false }
  );

  const baseMock = createMockAdapter({ model: 'grok-3-mini' });
  const countedAdapter = {
    providerName: baseMock.providerName,
    modelName: baseMock.modelName,
    async generateJson(params) {
      aiCallCounter += 1;
      return baseMock.generateJson(params);
    },
  };

  app = createApp({
    config,
    runJobQueue: createRunJobQueue(),
    aiAdapter: countedAdapter,
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  aiCallCounter = 0;
  await Promise.all([
    UserModel.deleteMany({}),
    AuthSessionModel.deleteMany({}),
    ExperimentModel.deleteMany({}),
    ExplanationModel.deleteMany({}),
    VirtualLearnerModel.deleteMany({}),
    ExperimentRunModel.deleteMany({}),
    SimulationModel.deleteMany({}),
    AssessmentModel.deleteMany({}),
    ReportModel.deleteMany({}),
  ]);
});


async function processAllRuns(workerId) {
  const runtime = buildRunProcessingRuntime({ config });
  const workerLoop = createRunWorkerLoop({ runOrchestrator: runtime.runOrchestrator, config, workerId });
  const cycle = await workerLoop.runOneCycle();
  return cycle;
}

// ---------------------------------------------------------------------------
// V2 language consistency: experiment language → every AI stage → persisted records.
// Provider: deterministic MOCK adapter. These tests prove propagation, validation and
// retry behaviour; they are not evidence about a live AI provider.
// ---------------------------------------------------------------------------
import { z } from 'zod';
import {
  checkLanguage,
  detectLanguage,
  resolveExperimentLanguage,
} from '../src/shared/language/language.js';
import { createAiProviderService } from '../src/modules/ai-provider/ai-provider.service.js';
import { AppError } from '../src/shared/errors/app-error.js';

const AR_EXPLANATION =
  'الكسور المتكافئة تمثل الكمية نفسها. اضرب البسط والمقام في العدد نفسه للحصول على كسر مكافئ. المقام الأكبر لا يعني دائمًا كسرًا أكبر.';

async function createTranslatedLearners() {
  return VirtualLearnerModel.create([
    {
      name: 'Synthetic Learner Alpha', avatar: 'synthetic-alpha', description: 'Synthetic stepwise test learner.',
      cognitiveProfile: 'Stepwise reasoner', initialKnowledge: 'Foundational', strengths: ['Structured definitions'],
      weaknesses: ['Fast conceptual jumps'], commonMisconceptions: ['Confuses part and whole'],
      learningBehavior: 'Step-by-step progression', responsePatterns: 'Prefers worked examples', isActive: true,
      translations: { ar: {
        name: 'متعلم اصطناعي ألفا', description: 'متعلم اختبار اصطناعي يتقدم خطوة بخطوة.',
        cognitiveProfile: 'يستدل خطوة بخطوة', initialKnowledge: 'أساسي', strengths: ['التعريفات المنظمة'],
        weaknesses: ['القفزات المفاهيمية السريعة'], commonMisconceptions: ['يخلط بين الجزء والكل'],
        learningBehavior: 'تقدّم تدريجي', responsePatterns: 'يفضّل الأمثلة المحلولة',
      } },
    },
    {
      name: 'Synthetic Learner Beta', avatar: 'synthetic-beta', description: 'Synthetic analogy test learner.',
      cognitiveProfile: 'Analogy learner', initialKnowledge: 'Beginner', strengths: ['Real-world analogies'],
      weaknesses: ['Abstract symbolic transfer'], commonMisconceptions: ['Overgeneralizes concrete example'],
      learningBehavior: 'Analogy-driven', responsePatterns: 'Maps concepts to everyday events', isActive: true,
      translations: { ar: {
        name: 'متعلم اصطناعي بيتا', description: 'متعلم اختبار اصطناعي يعتمد على التشبيه.',
        cognitiveProfile: 'متعلم بالتشبيه', initialKnowledge: 'مبتدئ', strengths: ['التشبيهات الواقعية'],
        weaknesses: ['النقل الرمزي المجرد'], commonMisconceptions: ['يعمّم المثال المحسوس'],
        learningBehavior: 'يقوده التشبيه', responsePatterns: 'يربط المفاهيم بأحداث يومية',
      } },
    },
  ]);
}

async function setupExperiment(token, learners, { language, arabic }) {
  const body = arabic
    ? {
        title: 'مختبر الكسور المتكافئة', subject: 'الرياضيات', educationLevel: 'الصف الخامس',
        concept: 'الكسور المتكافئة', description: 'مقارنة شرحين للكسور المتكافئة.',
        // Mixed-language teacher input: one objective written in English.
        learningObjectives: ['تفسير تساوي كسرين مختلفين', 'Generate equivalent fractions'],
        prerequisites: ['الأنصاف والأرباع'],
      }
    : {
        title: 'Equivalent fractions lab', subject: 'Mathematics', educationLevel: 'Grade 5',
        concept: 'Equivalent fractions', description: 'Compare two explanations of equivalent fractions.',
        // Mixed-language teacher input: one objective written in Arabic.
        learningObjectives: ['Explain why two fractions can be equal', 'توليد كسور متكافئة'],
        prerequisites: ['Halves and quarters'],
      };
  const exp = await request(app)
    .post('/api/v1/experiments')
    .set('Authorization', `Bearer ${token}`)
    .send({ ...body, ...(language ? { language } : {}), selectedLearners: learners.map((l) => String(l._id)) });
  expect(exp.status).toBe(201);
  const experimentId = exp.body.data.id;
  const explanationBodies = arabic
    ? [
        { title: 'النموذج البصري', content: AR_EXPLANATION, examples: ['1/2 = 2/4'], analogies: ['تقسيم البيتزا'], teachingMethod: 'نموذج الشريط', sequence: 1 },
        { title: 'القاعدة أولًا', content: 'اضرب العددين في القيمة نفسها. كرر ذلك حتى تتقن القاعدة.', examples: [], analogies: [], teachingMethod: 'القاعدة', sequence: 2 },
      ]
    : [
        { title: 'Visual model', content: 'Draw two equal bars. Shade half of the first bar. Split the second bar into quarters and shade two.', examples: ['1/2 = 2/4'], analogies: ['Cutting a pizza'], teachingMethod: 'Bar model', sequence: 1 },
        { title: 'Rule first', content: 'Multiply both numbers by the same value. Repeat until the rule feels natural.', examples: [], analogies: [], teachingMethod: 'Rule', sequence: 2 },
      ];
  const explanations = [];
  for (const item of explanationBodies) {
    const res = await request(app).post(`/api/v1/experiments/${experimentId}/explanations`).set('Authorization', `Bearer ${token}`).send(item);
    expect(res.status).toBe(201);
    explanations.push(res.body.data);
  }
  return { experimentId, explanations, dto: exp.body.data };
}

async function runToCompletion(token, experimentId) {
  const start = await request(app).post(`/api/v1/experiments/${experimentId}/runs`).set('Authorization', `Bearer ${token}`).send({});
  expect(start.status).toBe(202);
  const cycle = await processAllRuns('language-worker');
  expect(cycle.outcome.status).toBe('Completed');
  return start.body.data.id;
}

function simulationProse(sim) {
  return {
    learningProcess: sim.learningProcess,
    understoodConcepts: sim.understoodConcepts,
    misunderstoodConcepts: sim.misunderstoodConcepts,
    misconceptions: sim.misconceptions,
    simulationOutput: sim.simulationOutput,
  };
}

function assessmentProse(a) {
  return {
    questions: a.questions.map((q) => ({ prompt: q.prompt, expectedFocus: q.expectedFocus })),
    answers: a.answers.map((x) => ({ responseText: x.responseText, groundedKnowledgeUsed: x.groundedKnowledgeUsed })),
    rationales: (a.scores?.perQuestion ?? []).map((p) => p.rationale),
    feedback: a.feedback,
  };
}

function reportProse(r) {
  return {
    strengths: r.strengths,
    weaknesses: r.weaknesses,
    insights: r.insights,
    analyses: (r.explanationAnalyses ?? []).map((x) => ({
      strengths: x.strengths, weaknesses: x.weaknesses, supportingElements: x.supportingElements,
      difficultyElements: x.difficultyElements, resultingMisconceptions: x.resultingMisconceptions,
    })),
    recommendations: (r.recommendations ?? []).map((x) => ({ title: x.title, action: x.action, rationale: x.rationale })),
  };
}

async function expectRunInLanguage(runId, language) {
  const plain = (doc) => JSON.parse(JSON.stringify(doc));
  const run = await ExperimentRunModel.findById(runId).lean();
  expect(run.experimentSnapshot.language).toBe(language);
  expect(run.conceptAnalysis.generationMetadata.language).toBe(language);

  const sims = await SimulationModel.find({ experimentRunId: runId }).lean();
  expect(sims.length).toBe(4);
  for (const sim of sims) {
    expect(sim.generationMetadata.language).toBe(language);
    const check = checkLanguage(plain(simulationProse(sim)), language);
    expect(check, JSON.stringify(check)).toMatchObject({ ok: true });
  }

  const assessments = await AssessmentModel.find({ experimentRunId: runId }).lean();
  expect(assessments.length).toBe(4);
  for (const a of assessments) {
    expect(a.generationMetadata.questionGeneration.language).toBe(language);
    expect(a.generationMetadata.answerSimulation.language).toBe(language);
    expect(a.generationMetadata.grading.language).toBe(language);
    const check = checkLanguage(plain(assessmentProse(a)), language);
    expect(check, JSON.stringify(check)).toMatchObject({ ok: true });
  }

  const report = await ReportModel.findOne({ experimentRunId: runId }).lean();
  expect(report.generationMetadata.language).toBe(language);
  const check = checkLanguage(plain(reportProse(report)), language);
  expect(check, JSON.stringify(check)).toMatchObject({ ok: true });
  return { run, sims, assessments, report };
}

describe('V2 language — detection and output checking (unit)', () => {
  it('detects and resolves languages, including experiments created before the field existed', () => {
    expect(detectLanguage(['الكسور المتكافئة', 'DNA'])).toBe('ar');
    expect(detectLanguage(['Equivalent fractions'])).toBe('en');
    expect(detectLanguage(['123 + 4'], 'ar')).toBe('ar');
    expect(resolveExperimentLanguage({ language: 'en', title: 'عنوان عربي' })).toBe('en');
    expect(resolveExperimentLanguage({ title: 'مختبر', concept: 'الكسور' })).toBe('ar');
    expect(resolveExperimentLanguage({ language: 'fr', title: 'Lab' })).toBe('en');
  });

  it('accepts output in the requested language and rejects the other language', () => {
    const arabic = { summary: 'أظهر المتعلم فهمًا جيدًا للمفهوم الأساسي في هذا الشرح.', type: 'concept_understanding' };
    const english = { summary: 'The learner showed a good understanding of the core concept in this explanation.' };
    expect(checkLanguage(arabic, 'ar').ok).toBe(true);
    expect(checkLanguage(english, 'ar').ok).toBe(false);
    expect(checkLanguage(english, 'en').ok).toBe(true);
    expect(checkLanguage(arabic, 'en').ok).toBe(false);
  });

  it('exempts verbatim quotations, identifiers and quoted spans from the check', () => {
    const data = {
      triggerInExplanation: 'Multiply both numbers by the same value to get an equivalent fraction.',
      questionId: 'q1-A',
      evidence: 'استند المتعلم إلى العبارة "multiply both numbers by the same value" من الشرح.',
    };
    expect(checkLanguage(data, 'ar').ok).toBe(true);
    expect(checkLanguage({ text: 'Multiply both numbers by the same value to get an equivalent fraction.' }, 'ar').ok).toBe(false);
  });
});

describe('V2 language — provider enforcement and bounded retry (unit)', () => {
  const schema = z.object({ summary: z.string() });
  const englishOut = { summary: 'The learner understood the core idea and applied it correctly.' };
  const arabicOut = { summary: 'فهم المتعلم الفكرة الأساسية وطبّقها بشكل صحيح.' };

  function scriptedAdapter(outputs) {
    const calls = [];
    return {
      calls,
      providerName: 'scripted',
      modelName: 'scripted-v1',
      async generateJson(request) {
        calls.push(request);
        return { data: outputs[Math.min(calls.length - 1, outputs.length - 1)], metadata: {} };
      },
    };
  }

  it('adds the language directive and retries once with a correction, then succeeds', async () => {
    const adapter = scriptedAdapter([englishOut, arabicOut]);
    const service = createAiProviderService({ config: { ai: { mode: 'mock', maxOutputTokens: 512, languageRetries: 1 } }, adapter });
    const result = await service.generateStructured({ operation: 'report_analysis', systemPrompt: 'S', userPrompt: 'U', schema, language: 'ar' });
    expect(result.data).toEqual(arabicOut);
    expect(result.metadata.language).toBe('ar');
    expect(adapter.calls).toHaveLength(2);
    expect(adapter.calls[0].systemPrompt).toContain('OUTPUT LANGUAGE: Arabic');
    expect(adapter.calls[0].userPrompt).toBe('U');
    expect(adapter.calls[1].userPrompt).toContain('LANGUAGE CORRECTION');
  });

  it('fails with a recoverable AI_PROVIDER_ERROR after the bounded retries', async () => {
    const adapter = scriptedAdapter([englishOut]);
    const service = createAiProviderService({ config: { ai: { mode: 'mock', maxOutputTokens: 512, languageRetries: 1 } }, adapter });
    const error = await service
      .generateStructured({ operation: 'report_analysis', systemPrompt: 'S', userPrompt: 'U', schema, language: 'ar' })
      .catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(502);
    expect(error.code).toBe(ErrorCodes.AI_PROVIDER_ERROR);
    expect(error.message).toMatch(/experiment language/);
    expect(adapter.calls).toHaveLength(2);
  });

  it('rejects a translation that only echoes its source text', async () => {
    const source = 'فهم المتعلم الفكرة الأساسية وطبّقها بشكل صحيح في كل الأمثلة.';
    const adapter = scriptedAdapter([{ summary: source }]);
    const service = createAiProviderService({ config: { ai: { mode: 'mock', maxOutputTokens: 512, languageRetries: 0 } }, adapter });
    const req = { operation: 'translate_content', systemPrompt: 's', userPrompt: JSON.stringify({ text: source }), schema, language: 'en' };
    await expect(service.generateStructured({ ...req, languageAllowEchoes: false })).rejects.toMatchObject({ code: ErrorCodes.AI_PROVIDER_ERROR });
    // Pipeline stages may quote their input verbatim, so the same echo passes there.
    await expect(service.generateStructured(req)).resolves.toBeTruthy();
  });

  it('honours languageRetries = 0 and skips checking when no language is requested', async () => {
    const noRetry = scriptedAdapter([englishOut]);
    const strict = createAiProviderService({ config: { ai: { mode: 'mock', maxOutputTokens: 512, languageRetries: 0 } }, adapter: noRetry });
    await expect(strict.generateStructured({ operation: 'x', systemPrompt: 'S', userPrompt: 'U', schema, language: 'ar' })).rejects.toBeInstanceOf(AppError);
    expect(noRetry.calls).toHaveLength(1);

    const plain = scriptedAdapter([englishOut]);
    const legacy = createAiProviderService({ config: { ai: { mode: 'mock', maxOutputTokens: 512 } }, adapter: plain });
    const result = await legacy.generateStructured({ operation: 'x', systemPrompt: 'S', userPrompt: 'U', schema });
    expect(result.data).toEqual(englishOut);
    expect(plain.calls[0].systemPrompt).toBe('S');
  });
});

describe('V2 language — end-to-end pipeline (mock provider)', () => {
  it('Arabic experiment: every stage, record and learner snapshot is Arabic; X-Ray keeps the verbatim quote', async () => {
    const teacher = await registerAndLogin('arabic.language@example.test');
    const learners = await createTranslatedLearners();
    const { experimentId, explanations, dto } = await setupExperiment(teacher.token, learners, { language: 'ar', arabic: true });
    expect(dto.language).toBe('ar');
    const runId = await runToCompletion(teacher.token, experimentId);
    const { run, sims } = await expectRunInLanguage(runId, 'ar');
    expect(run.learnerSnapshots.map((l) => l.name).sort()).toEqual(['متعلم اصطناعي ألفا', 'متعلم اصطناعي بيتا']);
    expect(run.learnerSnapshots[0].weaknesses[0]).toMatch(/[؀-ۿ]/);

    const results = await request(app).get(`/api/v1/runs/${runId}/results`).set('Authorization', `Bearer ${teacher.token}`);
    expect(results.status).toBe(200);
    expect(results.body.data.experimentSnapshot.language).toBe('ar');
    const reportRes = await request(app).get(`/api/v1/reports/${runId}`).set('Authorization', `Bearer ${teacher.token}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.language).toBe('ar');

    const linked = sims.find((s) => String(s.explanationId) === explanations[0].id && s.misconceptions[0]?.triggerInExplanation);
    const quote = linked.misconceptions[0].triggerInExplanation;
    expect(AR_EXPLANATION).toContain(quote);
    const xray = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ runId, explanationId: explanations[0].id, passage: quote });
    expect(xray.status, JSON.stringify(xray.body.error)).toBe(200);
    expect(xray.body.data.language).toBe('ar');
    expect(xray.body.data.suggestion.originalPassage).toBe(quote);
    expect(checkLanguage({ rationale: xray.body.data.suggestion.rationale }, 'ar').ok).toBe(true);
    expect(xray.body.data.suggestion.revisedPassage.startsWith(quote)).toBe(true);

    const improve = await request(app)
      .post('/api/v1/ai/improve-explanation')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ explanationId: explanations[1].id });
    expect(improve.status, JSON.stringify(improve.body.error)).toBe(200);
    expect(improve.body.data.language).toBe('ar');
    expect(checkLanguage(improve.body.data.proposal, 'ar').ok).toBe(true);

    const suggest = await request(app)
      .post('/api/v1/ai/suggest-explanation')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ experimentId, learningObjectives: ['تفسير تساوي كسرين مختلفين'] });
    expect(suggest.status, JSON.stringify(suggest.body.error)).toBe(200);
    expect(checkLanguage(suggest.body.data.proposal, 'ar').ok).toBe(true);
  });

  it('English experiment with Arabic teacher input stays English, and analyses are never shared across languages', async () => {
    const teacher = await registerAndLogin('english.language@example.test');
    const learners = await createTranslatedLearners();
    const { experimentId, dto } = await setupExperiment(teacher.token, learners, { language: 'en', arabic: false });
    expect(dto.language).toBe('en');
    const runId = await runToCompletion(teacher.token, experimentId);
    const { run } = await expectRunInLanguage(runId, 'en');
    expect(run.learnerSnapshots.map((l) => l.name).sort()).toEqual(['Synthetic Learner Alpha', 'Synthetic Learner Beta']);

    // Same content, switched to Arabic: the concept analysis must be regenerated, not reused.
    const update = await request(app).put(`/api/v1/experiments/${experimentId}`).set('Authorization', `Bearer ${teacher.token}`).send({ language: 'ar' });
    expect(update.status).toBe(200);
    expect(update.body.data.language).toBe('ar');
    const second = await runToCompletion(teacher.token, experimentId);
    const secondRun = await ExperimentRunModel.findById(second).lean();
    expect(secondRun.experimentSnapshot.language).toBe('ar');
    expect(secondRun.conceptAnalysis.reusedFromCache).toBe(false);
    // The teacher's objectives are still English text: echoing them verbatim is allowed.
    const sourceTexts = [...secondRun.experimentSnapshot.learningObjectives, ...secondRun.experimentSnapshot.prerequisites];
    expect(checkLanguage(JSON.parse(JSON.stringify(secondRun.conceptAnalysis.keyIdeas)), 'ar', { sourceTexts }).ok).toBe(true);
    // The first run keeps its frozen English snapshot and records.
    const firstRun = await ExperimentRunModel.findById(runId).lean();
    expect(firstRun.experimentSnapshot.language).toBe('en');
  });

  it('infers the language of experiments created before the field existed', async () => {
    const teacher = await registerAndLogin('legacy.language@example.test');
    const learners = await createTranslatedLearners();
    const { experimentId } = await setupExperiment(teacher.token, learners, { arabic: true });
    await ExperimentModel.updateOne({ _id: experimentId }, { $unset: { language: 1 } });
    const raw = await ExperimentModel.findById(experimentId).lean();
    expect(raw.language).toBeUndefined();
    const read = await request(app).get(`/api/v1/experiments/${experimentId}`).set('Authorization', `Bearer ${teacher.token}`);
    expect(read.body.data.language).toBe('ar');
    const runId = await runToCompletion(teacher.token, experimentId);
    await expectRunInLanguage(runId, 'ar');
  });

  it('validates the language field and localizes the learner catalogue by Accept-Language', async () => {
    const teacher = await registerAndLogin('validation.language@example.test');
    await createTranslatedLearners();
    const bad = await request(app)
      .post('/api/v1/experiments')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ title: 'T', subject: 'S', educationLevel: 'L', concept: 'C', description: 'D', learningObjectives: ['O'], language: 'fr' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe(ErrorCodes.VALIDATION_ERROR);

    const inferred = await request(app)
      .post('/api/v1/experiments')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ title: 'مختبر', subject: 'علوم', educationLevel: 'ثانوي', concept: 'الانكسار', description: 'وصف', learningObjectives: ['تفسير'] });
    expect(inferred.status).toBe(201);
    expect(inferred.body.data.language).toBe('ar');

    // With no explicit language, editing the text re-infers it; an explicit value wins.
    const english = await request(app)
      .put(`/api/v1/experiments/${inferred.body.data.id}`)
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ title: 'Refraction lab', concept: 'Refraction of light', description: 'Light bends at boundaries', learningObjectives: ['Explain refraction'] , subject: 'Physics' });
    expect(english.body.data.language).toBe('en');
    const explicit = await request(app)
      .put(`/api/v1/experiments/${inferred.body.data.id}`)
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ title: 'Refraction lab 2', language: 'ar' });
    expect(explicit.body.data.language).toBe('ar');
    const untouched = await request(app)
      .put(`/api/v1/experiments/${inferred.body.data.id}`)
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ educationLevel: 'Grade 9' });
    expect(untouched.body.data.language).toBe('ar');

    const ar = await request(app).get('/api/v1/learners').set('Authorization', `Bearer ${teacher.token}`).set('Accept-Language', 'ar');
    const en = await request(app).get('/api/v1/learners').set('Authorization', `Bearer ${teacher.token}`).set('Accept-Language', 'en-US,en;q=0.9');
    expect(ar.body.data.map((l) => l.name)).toContain('متعلم اصطناعي ألفا');
    expect(ar.body.data[0].language).toBe('ar');
    expect(en.body.data.map((l) => l.name)).toContain('Synthetic Learner Alpha');
    expect(ar.body.data.map((l) => l.id).sort()).toEqual(en.body.data.map((l) => l.id).sort());
  });
  it('translates run content into the reader language as a labelled proposal, never modifying the evidence', async () => {
    const teacher = await registerAndLogin('translate.language@example.test');
    const other = await registerAndLogin('translate.other@example.test');
    const learners = await createTranslatedLearners();
    const { experimentId } = await setupExperiment(teacher.token, learners, { language: 'ar', arabic: true });
    const runId = await runToCompletion(teacher.token, experimentId);
    const sim = await SimulationModel.findOne({ experimentRunId: runId }).lean();
    const original = sim.misconceptions[0].description;

    const body = { runId, targetLanguage: 'en', items: [{ id: 'summary', text: original }] };
    const res = await request(app).post('/api/v1/ai/translate').set('Authorization', `Bearer ${teacher.token}`).send(body);
    expect(res.status, JSON.stringify(res.body.error)).toBe(200);
    expect(res.body.data).toMatchObject({ sourceLanguage: 'ar', targetLanguage: 'en', generatedBy: 'mock' });
    const [translated] = res.body.data.translations;
    expect(translated.id).toBe('summary');
    // The mock cannot translate: it says so in the target language and quotes the original.
    expect(translated.text).toMatch(/^Mock translation: no AI provider is configured/);
    expect(translated.text).toContain(`«${original}»`);
    expect(checkLanguage({ text: translated.text }, 'en').ok).toBe(true);

    const after = await SimulationModel.findById(sim._id).lean();
    expect(after.misconceptions[0].description).toBe(original);

    const foreign = await request(app).post('/api/v1/ai/translate').set('Authorization', `Bearer ${other.token}`).send(body);
    expect(foreign.status).toBe(404);
    const tooMany = await request(app)
      .post('/api/v1/ai/translate')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ ...body, items: Array.from({ length: 31 }, (_, i) => ({ id: `t${i}`, text: 'نص' })) });
    expect(tooMany.status).toBe(400);
    const badLanguage = await request(app)
      .post('/api/v1/ai/translate')
      .set('Authorization', `Bearer ${teacher.token}`)
      .send({ ...body, targetLanguage: 'fr' });
    expect(badLanguage.status).toBe(400);
    const anonymous = await request(app).post('/api/v1/ai/translate').send(body);
    expect(anonymous.status).toBe(401);
  });
});
