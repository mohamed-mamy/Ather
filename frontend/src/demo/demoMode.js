// Guided demo mode. The visitor walks through the real experiment pages (concept → explanations →
// learners → review → run → results), but every API request is answered inside the browser from
// prepared, illustrative data. Nothing reaches the server, no AI provider is called, no account
// is used and nothing is saved beyond this browser tab. A real session, if any, is left untouched
// and resumes when the demo ends.
import { AxiosError } from 'axios';
import { buildDemoDataset, exampleExperimentValues } from './demoData.js';
import { buildDemoReport, demoCaveat } from './demoReport.js';

const STORAGE_KEY = 'ather.demo.v1';
const EXPERIMENT_ID = 'demo-experiment';
const RUN_NUMBER = 1;

// Replayed run timeline (ms after start). Counts come from the prepared records, not a model.
const TIMELINE = { initializing: 1200, perSimulation: 550, perAssessment: 550, analyzing: 1600 };

function storage() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function readState() {
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeState(state) {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the demo still works for this page view.
  }
}

export function isDemoActive() {
  return readState() !== null;
}

export function startDemo() {
  writeState({ startedAt: Date.now(), experiment: null, explanations: [], runStartedAt: null });
}

export function endDemo() {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function demoUser(locale) {
  return {
    id: 'demo-teacher',
    fullName: locale === 'ar' ? 'معلم العرض التجريبي' : 'Demo teacher',
    email: 'demo@ather.example',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    isDemo: true,
  };
}

/** Values the demo pre-fills in the concept step. */
export function demoExperimentValues(locale) {
  return exampleExperimentValues(locale);
}

const uiLocale = () => (typeof document !== 'undefined' && document.documentElement.lang === 'ar' ? 'ar' : 'en');
const datasetCache = new Map();

// The content language of the demo experiment is fixed when it is created, like a real one.
function datasetFor(locale) {
  if (!datasetCache.has(locale)) {
    const dataset = buildDemoDataset(locale);
    const { V1, runId } = dataset.ids;
    // A single, first run: the improved version is linked to the first one but tested alongside it.
    dataset.results = {
      ...dataset.results,
      experimentId: EXPERIMENT_ID,
      runNumber: RUN_NUMBER,
      experimentSnapshot: { ...dataset.results.experimentSnapshot, language: locale },
      scientificCaveat: demoCaveat(locale),
    };
    dataset.explanations = dataset.explanations.map((e) => (e.derivedFrom ? { ...e, derivedFrom: { explanationId: V1, version: 1, runId: null } } : e));
    dataset.history = {
      lineage: dataset.explanations,
      testedVersions: dataset.history.testedVersions.filter((v) => v.runId === runId).map((v) => ({ ...v, runNumber: RUN_NUMBER })),
    };
    dataset.report = buildDemoReport(dataset, locale, { experimentId: EXPERIMENT_ID });
    datasetCache.set(locale, dataset);
  }
  return datasetCache.get(locale);
}

function contentLocale(state) {
  return state.experiment?.locale ?? uiLocale();
}

// ---------- DTO builders ----------

function explanationDtos(locale) {
  const dataset = datasetFor(locale);
  return dataset.results.explanationSnapshots.map((snap, index) => {
    const meta = dataset.explanations.find((e) => e.id === snap.explanationId) ?? {};
    return {
      id: snap.explanationId,
      experimentId: EXPERIMENT_ID,
      title: snap.title,
      content: snap.content,
      examples: [...snap.examples],
      analogies: [...snap.analogies],
      teachingMethod: snap.teachingMethod,
      sequence: index,
      version: 1,
      revision: meta.revision ?? 1,
      derivedFrom: meta.derivedFrom ?? null,
      changeSummary: meta.changeSummary ?? '',
      createdAt: new Date(Date.UTC(2026, 11, 1, 9, index)).toISOString(),
      updatedAt: new Date(Date.UTC(2026, 11, 1, 9, index)).toISOString(),
    };
  });
}

function learnerDtos(locale) {
  return datasetFor(locale).results.learnerSnapshots.map((l) => ({
    id: l.learnerId,
    name: l.name,
    avatar: l.avatar,
    description: l.description,
    cognitiveProfile: l.cognitiveProfile,
    initialKnowledge: l.initialKnowledge,
    strengths: [...l.strengths],
    weaknesses: [...l.weaknesses],
    commonMisconceptions: [...l.commonMisconceptions],
    learningBehavior: l.learningBehavior,
    responsePatterns: l.responsePatterns,
    language: locale,
  }));
}

function runProgress(state) {
  const elapsed = Date.now() - state.runStartedAt;
  const total = 6;
  const simStart = TIMELINE.initializing;
  const assessStart = simStart + total * TIMELINE.perSimulation;
  const analyzeStart = assessStart + total * TIMELINE.perAssessment;
  const done = analyzeStart + TIMELINE.analyzing;
  const clamp = (value) => Math.max(0, Math.min(total, value));
  const sims = clamp(Math.floor((elapsed - simStart) / TIMELINE.perSimulation));
  const assessments = clamp(Math.floor((elapsed - assessStart) / TIMELINE.perAssessment));
  let status = 'Initializing';
  if (elapsed >= done) status = 'Completed';
  else if (elapsed >= analyzeStart) status = 'Analyzing';
  else if (elapsed >= assessStart) status = 'Assessing';
  else if (elapsed >= simStart) status = 'Simulating';
  return {
    status,
    completed: status === 'Completed',
    completedAt: status === 'Completed' ? new Date(state.runStartedAt + done).toISOString() : null,
    executionProgress: {
      pairsTotal: total,
      simulations: { completed: status === 'Completed' ? total : sims, failed: 0, total },
      assessments: { completed: status === 'Completed' ? total : assessments, failed: 0, total },
      reportReady: status === 'Completed',
    },
  };
}

function runDto(state) {
  const locale = contentLocale(state);
  const dataset = datasetFor(locale);
  const progress = runProgress(state);
  return {
    id: dataset.ids.runId,
    experimentId: EXPERIMENT_ID,
    runNumber: RUN_NUMBER,
    status: progress.status,
    currentStage: progress.status,
    explanationCount: dataset.results.explanationSnapshots.length,
    learnerCount: dataset.results.learnerSnapshots.length,
    startedAt: new Date(state.runStartedAt).toISOString(),
    completedAt: progress.completedAt,
    error: null,
    explanations: dataset.results.explanationSnapshots.map((e) => ({ explanationId: e.explanationId, title: e.title, version: e.version, sequence: e.sequence })),
    learners: dataset.results.learnerSnapshots.map((l) => ({ learnerId: l.learnerId, name: l.name })),
    executionProgress: progress.executionProgress,
    isDemo: true,
  };
}

function experimentDto(state) {
  const exp = state.experiment;
  const run = state.runStartedAt ? runProgress(state) : null;
  const runId = datasetFor(exp.locale).ids.runId;
  return {
    id: EXPERIMENT_ID,
    ...exp.values,
    selectedLearners: [...exp.selectedLearners],
    language: exp.locale,
    status: run ? run.status : exp.selectedLearners.length ? 'Ready' : 'Draft',
    explanationCount: state.explanations.length,
    createdAt: new Date(exp.createdAt).toISOString(),
    updatedAt: new Date(exp.updatedAt).toISOString(),
    lastRunAt: state.runStartedAt ? new Date(state.runStartedAt).toISOString() : null,
    latestRunId: run ? runId : null,
    latestCompletedRunId: run?.completed ? runId : null,
    isDemo: true,
  };
}

// ---------- prepared translation between the two demo languages ----------

function collectStrings(value, out) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, out));
  else if (value && typeof value === 'object') Object.keys(value).sort().forEach((key) => collectStrings(value[key], out));
  return out;
}

const translationMaps = new Map();
function preparedTranslation(text, from, to) {
  const key = `${from}>${to}`;
  if (!translationMaps.has(key)) {
    const source = collectStrings([datasetFor(from).results, datasetFor(from).report], []);
    const target = collectStrings([datasetFor(to).results, datasetFor(to).report], []);
    const map = new Map();
    if (source.length === target.length) source.forEach((s, i) => { if (s && !map.has(s)) map.set(s, target[i]); });
    translationMaps.set(key, map);
  }
  return translationMaps.get(key).get(text) ?? null;
}

// ---------- request routing ----------

class DemoHttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const notFound = () => new DemoHttpError(404, 'NOT_FOUND', 'Not found in the demo.');
const unavailable = () =>
  new DemoHttpError(
    400,
    'DEMO_UNAVAILABLE',
    uiLocale() === 'ar' ? 'هذا الإجراء غير متاح في وضع العرض التجريبي.' : 'This action is not available in demo mode.'
  );

function requireExperiment(state, id) {
  if (!state.experiment || id !== EXPERIMENT_ID) throw notFound();
}

function handle(method, path, body, params) {
  const state = readState();
  if (!state) throw new DemoHttpError(401, 'CREDENTIAL_INVALID', 'Demo ended.');
  const save = () => writeState(state);
  const locale = uiLocale();
  let m;

  // Auth & profile
  if (path === '/auth/me' && method === 'get') return { data: demoUser(locale) };
  if (path === '/auth/logout') return { data: null };
  if (path === '/users/profile') {
    if (method === 'get') return { data: demoUser(locale) };
    throw unavailable();
  }

  // Experiments
  if (path === '/experiments' && method === 'get') {
    const items = state.experiment ? [experimentDto(state)] : [];
    const search = String(params?.search ?? '').trim().toLowerCase();
    const filtered = search ? items.filter((e) => e.title.toLowerCase().includes(search)) : items;
    return { data: filtered, meta: { page: 1, limit: Number(params?.limit) || 20, total: filtered.length } };
  }
  if (path === '/experiments' && method === 'post') {
    const now = Date.now();
    state.experiment = {
      locale,
      values: {
        title: body.title, subject: body.subject, educationLevel: body.educationLevel, concept: body.concept,
        description: body.description, learningObjectives: body.learningObjectives ?? [], prerequisites: body.prerequisites ?? [],
      },
      // Prepared next steps: the explanations and the learner group are already filled in.
      selectedLearners: learnerDtos(locale).map((l) => l.id),
      createdAt: now,
      updatedAt: now,
    };
    state.explanations = explanationDtos(locale);
    state.runStartedAt = null;
    save();
    return { status: 201, data: experimentDto(state) };
  }
  if ((m = path.match(/^\/experiments\/([^/]+)$/))) {
    requireExperiment(state, m[1]);
    if (method === 'get') return { data: experimentDto(state) };
    if (method === 'put') {
      const { selectedLearners, language, ...values } = body ?? {};
      void language;
      Object.assign(state.experiment.values, Object.fromEntries(Object.entries(values).filter(([k]) => k in state.experiment.values)));
      if (Array.isArray(selectedLearners)) state.experiment.selectedLearners = [...new Set(selectedLearners)];
      state.experiment.updatedAt = Date.now();
      save();
      return { data: experimentDto(state) };
    }
    if (method === 'delete') {
      state.experiment = null;
      state.explanations = [];
      state.runStartedAt = null;
      save();
      return { status: 204, data: null };
    }
  }
  if ((m = path.match(/^\/experiments\/([^/]+)\/copy$/))) throw unavailable();

  // Explanations
  if ((m = path.match(/^\/experiments\/([^/]+)\/explanations$/))) {
    requireExperiment(state, m[1]);
    if (method === 'get') {
      const items = [...state.explanations].sort((a, b) => a.sequence - b.sequence);
      return { data: items, meta: { page: 1, limit: 100, total: items.length } };
    }
    if (method === 'post') {
      const now = new Date().toISOString();
      const created = {
        id: `demo-expl-${Date.now().toString(36)}`, experimentId: EXPERIMENT_ID, title: body.title, content: body.content,
        examples: body.examples ?? [], analogies: body.analogies ?? [], teachingMethod: body.teachingMethod ?? '',
        sequence: body.sequence ?? state.explanations.length, version: 1, revision: 1, derivedFrom: null, changeSummary: '',
        createdAt: now, updatedAt: now,
      };
      state.explanations.push(created);
      save();
      return { status: 201, data: created };
    }
  }
  if ((m = path.match(/^\/explanations\/([^/]+)(\/(duplicate|revisions|history))?$/))) {
    const index = state.explanations.findIndex((e) => e.id === m[1]);
    const action = m[3];
    if (action === 'history' && method === 'get') return { data: datasetFor(contentLocale(state)).history };
    if (index < 0) throw notFound();
    const current = state.explanations[index];
    if (!action && method === 'put') {
      const updated = { ...current, ...body, version: current.version + 1, updatedAt: new Date().toISOString() };
      state.explanations[index] = updated;
      save();
      return { data: updated };
    }
    if (!action && method === 'delete') {
      state.explanations.splice(index, 1);
      save();
      return { status: 204, data: null };
    }
    if (action === 'duplicate' || action === 'revisions') {
      const now = new Date().toISOString();
      const copy = {
        ...current,
        ...(action === 'revisions' ? { content: body?.content ?? current.content, changeSummary: body?.changeSummary ?? '', revision: (current.revision ?? 1) + 1, derivedFrom: { explanationId: current.id, version: current.version, runId: body?.sourceRunId ?? null } } : {}),
        id: `demo-expl-${Date.now().toString(36)}`,
        title: action === 'revisions' ? `${current.title} — v${(current.revision ?? 1) + 1}` : `${current.title} (2)`,
        version: 1,
        sequence: state.explanations.length,
        createdAt: now,
        updatedAt: now,
      };
      state.explanations.push(copy);
      save();
      return { status: 201, data: copy };
    }
  }

  // Learner catalogue (catalogue data follows the interface language, like the real API)
  if (path === '/learners' && method === 'get') {
    const search = String(params?.search ?? '').trim().toLowerCase();
    const items = learnerDtos(locale).filter((l) => !search || `${l.name} ${l.description}`.toLowerCase().includes(search));
    return { data: items, meta: { page: 1, limit: 100, total: items.length } };
  }
  if (path === '/learners/suggested-group' && method === 'post') return { data: { learners: learnerDtos(locale) } };
  if ((m = path.match(/^\/learners\/([^/]+)$/)) && method === 'get') {
    const learner = learnerDtos(locale).find((l) => l.id === m[1]);
    if (!learner) throw notFound();
    return { data: learner };
  }

  // Runs: a replay of the prepared run, with counts taken from the prepared records
  if ((m = path.match(/^\/experiments\/([^/]+)\/runs$/))) {
    requireExperiment(state, m[1]);
    if (method === 'post') {
      if (state.runStartedAt && !runProgress(state).completed) {
        throw new DemoHttpError(409, 'RUN_IN_PROGRESS', 'A run is already in progress.');
      }
      state.runStartedAt = Date.now();
      save();
      return { status: 202, data: runDto(state) };
    }
    if (method === 'get') return { data: state.runStartedAt ? [runDto(state)] : [] };
  }
  const runId = datasetFor(contentLocale(state)).ids.runId;
  if ((m = path.match(/^\/runs\/([^/]+)\/(status|retry|results)$/))) {
    if (m[1] !== runId || !state.runStartedAt) throw notFound();
    if (m[2] === 'results') {
      if (!runProgress(state).completed) throw new DemoHttpError(409, 'RUN_NOT_COMPLETE', 'The run is not complete yet.');
      return { data: datasetFor(contentLocale(state)).results };
    }
    return { data: runDto(state) };
  }
  if ((m = path.match(/^\/reports\/([^/]+)$/)) && method === 'get') {
    if (m[1] !== runId || !state.runStartedAt) throw notFound();
    if (!runProgress(state).completed) throw new DemoHttpError(409, 'RUN_NOT_COMPLETE', 'The run is not complete yet.');
    return { data: datasetFor(contentLocale(state)).report };
  }

  // Teacher AI tools: prepared answers only — no model is called in the demo.
  if (path === '/ai/suggest-explanation' || path === '/ai/improve-explanation') {
    const improved = datasetFor(contentLocale(state)).results.explanationSnapshots[1];
    return {
      data: {
        proposal: { title: improved.title, content: improved.content, examples: [...improved.examples], analogies: [...improved.analogies], teachingMethod: improved.teachingMethod },
        language: contentLocale(state),
        generatedBy: 'demo',
      },
    };
  }
  if (path === '/ai/xray-suggestion') {
    const dataset = datasetFor(contentLocale(state));
    const passage = String(body?.passage ?? '').replace(/^[“"«]|[”"»]$/g, '');
    const match = dataset.xraySuggestions.find((s) => s.passage.includes(passage) || passage.includes(s.passage));
    if (!match) throw unavailable();
    return {
      data: {
        suggestion: { originalPassage: match.passage, revisedPassage: match.revisedPassage, rationale: match.rationale, addressedMisconceptions: [] },
        evidence: { inferredLinks: [], observedAnswers: [] },
        language: contentLocale(state),
        generatedBy: 'demo',
      },
    };
  }
  if (path === '/ai/translate') {
    const from = contentLocale(state);
    const to = body?.targetLanguage === 'ar' ? 'ar' : 'en';
    return {
      data: {
        sourceLanguage: from,
        targetLanguage: to,
        translations: (body?.items ?? []).map((item) => ({ id: item.id, text: preparedTranslation(item.text, from, to) ?? item.text })),
        generatedBy: 'demo',
      },
    };
  }

  throw notFound();
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** axios adapter: answers the request from the demo store. Never touches the network. */
export async function demoAdapter(config) {
  const method = String(config.method ?? 'get').toLowerCase();
  const path = String(config.url ?? '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\/v1/, '').split('?')[0];
  let body = config.data;
  if (typeof body === 'string' && body) {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  // A short, constant pause keeps loading states and transitions visible.
  await pause(method === 'get' ? 120 : 260);
  try {
    const result = handle(method, path, body ?? {}, config.params ?? {});
    return {
      data: { success: true, data: result.data, error: null, meta: result.meta ?? null },
      status: result.status ?? 200,
      statusText: 'OK',
      headers: {},
      config,
      request: {},
    };
  } catch (error) {
    if (!(error instanceof DemoHttpError)) throw error;
    const response = {
      data: { success: false, data: null, error: { code: error.code, message: error.message } },
      status: error.status,
      statusText: error.code,
      headers: {},
      config,
      request: {},
    };
    throw new AxiosError(error.message, AxiosError.ERR_BAD_REQUEST, config, {}, response);
  }
}

/** Requests that must keep reaching the server even while a demo is open. */
export function bypassesDemo(url) {
  const path = String(url ?? '');
  return /^\/auth\/(login|register|password)/.test(path);
}
