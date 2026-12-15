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
      AUTH_JWT_SECRET: 'test-secret-for-v2-impact-heatmap-xray-tests-1234567890',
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

async function completedRun(teacher, learners) {
  const setup = await setupConfiguredExperiment(teacher.token, learners);
  const start = await request(app)
    .post(`/api/v1/experiments/${setup.experimentId}/runs`)
    .set('Authorization', `Bearer ${teacher.token}`)
    .send({});
  expect(start.status).toBe(202);
  const cycle = await processAllRuns('v2-worker');
  expect(cycle.outcome.status).toBe('Completed');
  return { ...setup, runId: start.body.data.id };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('V2 Backend — real execution progress & run history', () => {
  it('reports real persisted pair counts (never percentages) and lists owned runs only', async () => {
    const teacher = await registerAndLogin('v2-progress@example.test');
    const other = await registerAndLogin('v2-progress-other@example.test');
    const learners = await createSyntheticLearnerFixtures();
    const { experimentId } = await setupConfiguredExperiment(teacher.token, learners);

    const start = await request(app)
      .post(`/api/v1/experiments/${experimentId}/runs`)
      .set(auth(teacher.token))
      .send({});
    const runId = start.body.data.id;
    expect(start.body.data.executionProgress).toBeUndefined();

    const before = await request(app).get(`/api/v1/runs/${runId}/status`).set(auth(teacher.token));
    expect(before.status).toBe(200);
    expect(before.body.data.executionProgress).toEqual({
      pairsTotal: 4,
      simulations: { completed: 0, failed: 0, total: 4 },
      assessments: { completed: 0, failed: 0, total: 4 },
      reportReady: false,
    });
    expect(before.body.data).not.toHaveProperty('progressPercent');

    await processAllRuns('v2-progress-worker');

    const after = await request(app).get(`/api/v1/runs/${runId}/status`).set(auth(teacher.token));
    expect(after.body.data.executionProgress).toEqual({
      pairsTotal: 4,
      simulations: { completed: 4, failed: 0, total: 4 },
      assessments: { completed: 4, failed: 0, total: 4 },
      reportReady: true,
    });
    // Counts agree with the persisted collections
    expect(await SimulationModel.countDocuments({ experimentRunId: runId, status: 'Completed' })).toBe(4);

    const list = await request(app).get(`/api/v1/experiments/${experimentId}/runs`).set(auth(teacher.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ id: runId, runNumber: 1, status: 'Completed' });
    expect(list.body.data[0].explanations).toHaveLength(2);
    expect(list.body.data[0].learners.map((l) => l.name).sort()).toEqual([
      'Synthetic Learner Alpha',
      'Synthetic Learner Beta',
    ]);

    const foreign = await request(app).get(`/api/v1/experiments/${experimentId}/runs`).set(auth(other.token));
    expect(foreign.status).toBe(404);
    const anonymous = await request(app).get(`/api/v1/experiments/${experimentId}/runs`);
    expect(anonymous.status).toBe(401);
    const foreignStatus = await request(app).get(`/api/v1/runs/${runId}/status`).set(auth(other.token));
    expect(foreignStatus.status).toBe(404);
  });
});

describe('V2 Backend — explanation versions preserve the original', () => {
  it('creates a linked revision without modifying the source, exposes lineage history, and isolates owners', async () => {
    const teacher = await registerAndLogin('v2-revision@example.test');
    const other = await registerAndLogin('v2-revision-other@example.test');
    const learners = await createSyntheticLearnerFixtures();
    const { experimentId, explanations, runId } = await completedRun(teacher, learners);
    const source = explanations[0];
    const sourceDocBefore = await ExplanationModel.findById(source.id).lean();

    const created = await request(app)
      .post(`/api/v1/explanations/${source.id}/revisions`)
      .set(auth(teacher.token))
      .send({
        content: 'Improved: light changes speed at the boundary, so the wavefront turns toward the normal.',
        sourceRunId: runId,
        changeSummary: 'Clarified the boundary condition flagged by X-Ray.',
      });
    expect(created.status).toBe(201);
    const revision = created.body.data;
    expect(revision.id).not.toBe(source.id);
    expect(revision.revision).toBe(2);
    expect(revision.title).toBe('Explanation One — Analogy — v2');
    expect(revision.derivedFrom).toEqual({ explanationId: source.id, version: 1, runId });
    expect(revision.changeSummary).toMatch(/X-Ray/);
    // Unspecified fields are carried from the source
    expect(revision.examples).toEqual(source.examples);

    // Source explanation is byte-for-byte unchanged
    const sourceDocAfter = await ExplanationModel.findById(source.id).lean();
    expect(sourceDocAfter.content).toBe(sourceDocBefore.content);
    expect(sourceDocAfter.version).toBe(sourceDocBefore.version);
    expect(sourceDocAfter.updatedAt.toISOString()).toBe(sourceDocBefore.updatedAt.toISOString());

    // Titles do not accumulate suffixes on revision of a revision
    const third = await request(app)
      .post(`/api/v1/explanations/${revision.id}/revisions`)
      .set(auth(teacher.token))
      .send({ content: 'Third version content.' });
    expect(third.body.data.title).toBe('Explanation One — Analogy — v3');
    expect(third.body.data.revision).toBe(3);

    const history = await request(app)
      .get(`/api/v1/explanations/${third.body.data.id}/history`)
      .set(auth(teacher.token));
    expect(history.status).toBe(200);
    expect(history.body.data.rootExplanationId).toBe(source.id);
    expect(history.body.data.lineage.map((e) => e.id)).toEqual([source.id, revision.id, third.body.data.id]);
    // Only the original was tested so far; snapshot content is the original text
    expect(history.body.data.testedVersions).toHaveLength(1);
    expect(history.body.data.testedVersions[0]).toMatchObject({
      runId,
      runNumber: 1,
      explanationId: source.id,
      content: sourceDocBefore.content,
    });

    // Experiment explanation count is synchronized
    const exp = await request(app).get(`/api/v1/experiments/${experimentId}`).set(auth(teacher.token));
    expect(exp.body.data.explanationCount).toBe(4);

    // Isolation and validation
    const foreign = await request(app)
      .post(`/api/v1/explanations/${source.id}/revisions`)
      .set(auth(other.token))
      .send({ content: 'x' });
    expect(foreign.status).toBe(404);
    const foreignHistory = await request(app)
      .get(`/api/v1/explanations/${source.id}/history`)
      .set(auth(other.token));
    expect(foreignHistory.status).toBe(404);
    const emptyContent = await request(app)
      .post(`/api/v1/explanations/${source.id}/revisions`)
      .set(auth(teacher.token))
      .send({ content: '   ' });
    expect(emptyContent.status).toBe(400);
    const unknownField = await request(app)
      .post(`/api/v1/explanations/${source.id}/revisions`)
      .set(auth(teacher.token))
      .send({ content: 'ok', version: 99 });
    expect(unknownField.status).toBe(400);

    // A run from another experiment cannot be claimed as the source run
    const otherSetup = await completedRun(other, learners);
    const crossRun = await request(app)
      .post(`/api/v1/explanations/${source.id}/revisions`)
      .set(auth(teacher.token))
      .send({ content: 'ok', sourceRunId: otherSetup.runId });
    expect(crossRun.status).toBe(404);

    // A re-run tests the original and the improved versions under the same run conditions
    const rerun = await request(app).post(`/api/v1/experiments/${experimentId}/runs`).set(auth(teacher.token)).send({});
    expect(rerun.status).toBe(202);
    const duringRun = await request(app)
      .post(`/api/v1/explanations/${source.id}/revisions`)
      .set(auth(teacher.token))
      .send({ content: 'blocked while processing?' });
    // A queued (Ready) run has already frozen its snapshots, so a new version is allowed and
    // is NOT part of that run; it would be included in the next run.
    expect(duringRun.status).toBe(201);
    await processAllRuns('v2-rerun-worker');
    const results = await request(app).get(`/api/v1/runs/${rerun.body.data.id}/results`).set(auth(teacher.token));
    expect(results.status).toBe(200);
    const testedIds = results.body.data.explanationSnapshots.map((e) => e.explanationId);
    expect(testedIds).toEqual(expect.arrayContaining([source.id, revision.id]));
    expect(testedIds).not.toContain(duringRun.body.data.id);
    // Run #1 snapshot remains immutable
    const run1 = await request(app).get(`/api/v1/runs/${runId}/results`).set(auth(teacher.token));
    expect(run1.body.data.explanationSnapshots).toHaveLength(2);
  });
});

describe('V2 Backend — X-Ray suggestions are evidence-linked and proposal-only', () => {
  it('rejects non-verbatim or unlinked passages, returns validated suggestions with evidence, and never mutates data', async () => {
    const teacher = await registerAndLogin('v2-xray@example.test');
    const other = await registerAndLogin('v2-xray-other@example.test');
    const learners = await createSyntheticLearnerFixtures();
    const { runId, explanations } = await completedRun(teacher, learners);
    const target = explanations[0];

    const results = await request(app).get(`/api/v1/runs/${runId}/results`).set(auth(teacher.token));
    const sims = results.body.data.simulations.filter((s) => s.explanationId === target.id);
    const triggers = sims.flatMap((s) => s.misconceptions.map((m) => m.triggerInExplanation)).filter(Boolean);
    expect(triggers.length).toBeGreaterThan(0);
    // Mock triggers are verbatim quotes from the tested explanation
    for (const trigger of triggers) expect(target.content).toContain(trigger);

    const explanationCountBefore = await ExplanationModel.countDocuments({});
    const callsBefore = aiCallCounter;

    const notVerbatim = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId, explanationId: target.id, passage: 'This sentence is not in the explanation.' });
    expect(notVerbatim.status).toBe(400);
    expect(notVerbatim.body.error.fields.passage).toMatch(/verbatim/);

    const ok = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId, explanationId: target.id, passage: `“${triggers[0]}”` });
    expect(ok.status).toBe(200);
    expect(ok.body.data.suggestion.originalPassage).toBe(triggers[0]);
    expect(ok.body.data.suggestion.revisedPassage.length).toBeGreaterThan(0);
    expect(ok.body.data.generatedBy).toBe('mock');
    expect(ok.body.data.evidence.inferredLinks.length).toBeGreaterThan(0);
    for (const link of ok.body.data.evidence.inferredLinks) {
      expect(link.description).toBeTruthy();
      expect(['Synthetic Learner Alpha', 'Synthetic Learner Beta']).toContain(link.learnerName);
    }
    for (const answer of ok.body.data.evidence.observedAnswers) {
      expect(answer.responseText).toBeTruthy();
    }
    expect(aiCallCounter).toBe(callsBefore + 1);
    expect(await ExplanationModel.countDocuments({})).toBe(explanationCountBefore);

    // A verbatim passage with no linked learner evidence is refused (no invented diagnostics).
    // Deterministic fixture: mock picks sentence index = learnerName.length % 3
    // ('Synthetic Learner Alpha' -> 2, 'Synthetic Learner Beta' -> 1), so sentence 0 is never a trigger.
    const multi = await request(app)
      .post('/api/v1/experiments')
      .set(auth(teacher.token))
      .send({
        title: 'X-Ray multi-sentence', subject: 'Physics', educationLevel: 'High School',
        concept: 'Refraction', description: 'd', learningObjectives: ['Explain refraction'],
        selectedLearners: learners.map((l) => String(l._id)),
      });
    const multiExp = await request(app)
      .post(`/api/v1/experiments/${multi.body.data.id}/explanations`)
      .set(auth(teacher.token))
      .send({ title: 'Three sentences', content: 'Sentence zero is neutral framing. Sentence one mentions speed change. Sentence two mentions bending angle.' });
    const multiRun = await request(app).post(`/api/v1/experiments/${multi.body.data.id}/runs`).set(auth(teacher.token)).send({});
    await processAllRuns('v2-xray-multi');
    const unlinked = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId: multiRun.body.data.id, explanationId: multiExp.body.data.id, passage: 'Sentence zero is neutral framing.' });
    expect(unlinked.status).toBe(400);
    expect(unlinked.body.error.fields.passage).toMatch(/No simulated learner evidence/);
    const linked = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId: multiRun.body.data.id, explanationId: multiExp.body.data.id, passage: 'Sentence two mentions bending angle.' });
    expect(linked.status).toBe(200);
    expect(linked.body.data.evidence.inferredLinks.map((l) => l.learnerName)).toEqual(['Synthetic Learner Alpha']);
    expect(await ExplanationModel.countDocuments({})).toBe(explanationCountBefore + 1);

    const foreign = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(other.token))
      .send({ runId, explanationId: target.id, passage: triggers[0] });
    expect(foreign.status).toBe(404);

    const malformed = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId: 'nope', explanationId: target.id, passage: triggers[0] });
    expect(malformed.status).toBe(400);
  });

  it('returns 409 for runs that are not completed and propagates provider failures safely', async () => {
    const teacher = await registerAndLogin('v2-xray-pending@example.test');
    const learners = await createSyntheticLearnerFixtures();
    const { experimentId, explanations } = await setupConfiguredExperiment(teacher.token, learners);
    const start = await request(app).post(`/api/v1/experiments/${experimentId}/runs`).set(auth(teacher.token)).send({});
    const pending = await request(app)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId: start.body.data.id, explanationId: explanations[0].id, passage: 'Light slows down' });
    expect(pending.status).toBe(409);
    expect(pending.body.error.code).toBe('RUN_NOT_COMPLETE');
  });
});

describe('V2 Backend — X-Ray provider failure handling', () => {
  it('maps a provider timeout and an invalid structured output to safe errors without persisting anything', async () => {
    const teacher = await registerAndLogin('v2-xray-fail@example.test');
    const learners = await createSyntheticLearnerFixtures();
    const { runId, explanations } = await completedRun(teacher, learners);
    const results = await request(app).get(`/api/v1/runs/${runId}/results`).set(auth(teacher.token));
    const trigger = results.body.data.simulations
      .filter((s) => s.explanationId === explanations[0].id)
      .flatMap((s) => s.misconceptions.map((m) => m.triggerInExplanation))
      .find(Boolean);

    const timeoutApp = createApp({
      config,
      runJobQueue: createRunJobQueue(),
      aiAdapter: {
        providerName: 'grok',
        modelName: 'test',
        async generateJson() {
          throw aiProviderTimeoutError();
        },
      },
    });
    const timeoutRes = await request(timeoutApp)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId, explanationId: explanations[0].id, passage: trigger });
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.error.code).toBe(ErrorCodes.AI_PROVIDER_TIMEOUT);

    const invalidApp = createApp({
      config,
      runJobQueue: createRunJobQueue(),
      aiAdapter: {
        providerName: 'grok',
        modelName: 'test',
        async generateJson() {
          return { data: { revisedPassage: '', rationale: 42 }, metadata: { provider: 'grok' } };
        },
      },
    });
    const invalidRes = await request(invalidApp)
      .post('/api/v1/ai/xray-suggestion')
      .set(auth(teacher.token))
      .send({ runId, explanationId: explanations[0].id, passage: trigger });
    expect(invalidRes.status).toBe(502);
    expect(invalidRes.body.error.code).toBe(ErrorCodes.AI_PROVIDER_ERROR);
    expect(JSON.stringify(invalidRes.body)).not.toMatch(/revisedPassage|stack/);
  });
});

describe('V2 Backend — active-run guard on versions', () => {
  it('blocks creating a version while the experiment is actively processing', async () => {
    const teacher = await registerAndLogin('v2-active-guard@example.test');
    const learners = await createSyntheticLearnerFixtures();
    const { experimentId, explanations } = await setupConfiguredExperiment(teacher.token, learners);
    await ExperimentModel.updateOne({ _id: experimentId }, { $set: { status: 'Simulating' } });
    const res = await request(app)
      .post(`/api/v1/explanations/${explanations[0].id}/revisions`)
      .set(auth(teacher.token))
      .send({ content: 'blocked' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
  });
});
