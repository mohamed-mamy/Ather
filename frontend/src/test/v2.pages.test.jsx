import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { LocaleProvider } from '../i18n/LocaleContext.jsx';
import { ToastProvider } from '../components/v2/Toast.jsx';
import { RunProgress } from '../components/v2/RunProgress.jsx';
import { setStoredCredential, clearStoredCredential } from '../auth/token-storage.js';
import { authApi } from '../api/auth.api.js';
import { experimentsApi } from '../api/experiments.api.js';
import { explanationsApi } from '../api/explanations.api.js';
import { runsApi } from '../api/runs.api.js';
import { reportsApi } from '../api/reports.api.js';
import { aiApi } from '../api/ai.api.js';
import { buildDemoDataset } from '../demo/demoData.js';
import { DRAFT_TTL_MS, clearDraft, draftKey, readDraft, writeDraft } from '../utils/draftStorage.js';

vi.mock('../api/auth.api.js', () => ({
  authApi: { register: vi.fn(), login: vi.fn(), logout: vi.fn(), me: vi.fn(), forgotPassword: vi.fn(), resetPassword: vi.fn() },
}));
vi.mock('../api/users.api.js', () => ({ usersApi: { getProfile: vi.fn(), updateProfile: vi.fn() } }));
vi.mock('../api/experiments.api.js', () => ({
  experimentsApi: { list: vi.fn(), create: vi.fn(), getById: vi.fn(), update: vi.fn(), remove: vi.fn(), copy: vi.fn() },
}));
vi.mock('../api/explanations.api.js', () => ({
  explanationsApi: {
    listByExperiment: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), duplicate: vi.fn(),
    createRevision: vi.fn(), history: vi.fn(),
  },
}));
vi.mock('../api/learners.api.js', () => ({ learnersApi: { list: vi.fn(), getById: vi.fn(), getSuggestedGroup: vi.fn() } }));
vi.mock('../api/runs.api.js', () => ({
  runsApi: { startRun: vi.fn(), getStatus: vi.fn(), retryRun: vi.fn(), listByExperiment: vi.fn() },
}));
vi.mock('../api/reports.api.js', () => ({ reportsApi: { getReport: vi.fn(), getRunResults: vi.fn() } }));
vi.mock('../api/ai.api.js', () => ({
  aiApi: { suggestExplanation: vi.fn(), improveExplanation: vi.fn(), xraySuggestion: vi.fn(), translate: vi.fn() },
}));

const TEACHER_A = { id: '675c1234567890abcdef0001', fullName: 'Teacher A', email: 'a@example.test' };
const TEACHER_B = { id: '675c1234567890abcdef0002', fullName: 'Teacher B', email: 'b@example.test' };
const EXP_ID = '675c00000000000000000001';

function renderApp(path, { authenticated = true, locale = 'en' } = {}) {
  if (authenticated) setStoredCredential('active-jwt-token');
  else clearStoredCredential();
  return render(
    <LocaleProvider initialLocale={locale}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </LocaleProvider>
  );
}

function allApiMocks() {
  return [
    ...Object.values(experimentsApi), ...Object.values(explanationsApi), ...Object.values(runsApi),
    ...Object.values(reportsApi), ...Object.values(aiApi),
  ];
}

beforeEach(() => {
  vi.clearAllMocks();
  authApi.me.mockResolvedValue(TEACHER_A);
});

describe('V2 — draft storage isolation', () => {
  it('scopes drafts to the account id and never returns another account’s draft', () => {
    writeDraft(TEACHER_A.id, 'new-experiment', { values: { title: 'Private A' } });
    expect(readDraft(TEACHER_A.id, 'new-experiment').values.title).toBe('Private A');
    expect(readDraft(TEACHER_B.id, 'new-experiment')).toBeNull();
    expect(draftKey(null, 'new-experiment')).toBeNull();
    expect(writeDraft(null, 'new-experiment', { values: {} })).toBeNull();
  });

  it('rejects records whose embedded owner does not match, and expires old drafts', () => {
    window.localStorage.setItem(draftKey(TEACHER_B.id, 'new-experiment'), JSON.stringify({ userId: TEACHER_A.id, savedAt: Date.now(), values: {} }));
    expect(readDraft(TEACHER_B.id, 'new-experiment')).toBeNull();
    const old = Date.now() - DRAFT_TTL_MS - 1000;
    writeDraft(TEACHER_A.id, 'new-experiment', { values: { title: 'Old' } }, old);
    expect(readDraft(TEACHER_A.id, 'new-experiment')).toBeNull();
    writeDraft(TEACHER_A.id, 'new-experiment', { values: { title: 'X' } });
    clearDraft(TEACHER_A.id, 'new-experiment');
    expect(readDraft(TEACHER_A.id, 'new-experiment')).toBeNull();
  });
});

describe('V2 — experiment wizard', () => {
  it('applies a template, autosaves per account, restores only for the same account, and hands the explanation to step 2', async () => {
    const view = renderApp('/experiments/new');
    fireEvent.click(await screen.findByRole('button', { name: /Equivalent fractions/ }));
    expect(screen.getByLabelText(/Experiment name/)).toHaveValue('Equivalent fractions — rule vs. visual model');
    expect(screen.getByText(/Template applied/)).toBeInTheDocument();
    await waitFor(() => expect(readDraft(TEACHER_A.id, 'new-experiment')?.values.concept).toBe('Equivalent fractions'), { timeout: 3000 });
    expect(screen.getByText('Draft saved on this device')).toBeInTheDocument();
    view.unmount();

    // Another account on the same browser does not see teacher A's draft.
    authApi.me.mockResolvedValue(TEACHER_B);
    const other = renderApp('/experiments/new');
    expect(await screen.findByLabelText(/Experiment name/)).toHaveValue('');
    expect(screen.queryByText(/We restored your unsaved draft/)).not.toBeInTheDocument();
    other.unmount();

    // The same account gets its draft back.
    authApi.me.mockResolvedValue(TEACHER_A);
    renderApp('/experiments/new');
    expect(await screen.findByText(/We restored your unsaved draft/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Experiment name/)).toHaveValue('Equivalent fractions — rule vs. visual model');

    experimentsApi.create.mockResolvedValue({ id: EXP_ID });
    experimentsApi.getById.mockResolvedValue({ id: EXP_ID, title: 'Equivalent fractions — rule vs. visual model', status: 'Draft', lastRunAt: null, learningObjectives: ['x'], selectedLearners: [] });
    explanationsApi.listByExperiment.mockResolvedValue({ items: [], meta: { page: 1, limit: 100, total: 0 } });
    fireEvent.click(screen.getByRole('button', { name: /Next: Add explanations/ }));

    await waitFor(() => expect(experimentsApi.create).toHaveBeenCalledTimes(1));
    expect(experimentsApi.create.mock.calls[0][0]).toMatchObject({ language: 'en', concept: 'Equivalent fractions', learningObjectives: expect.arrayContaining([expect.stringMatching(/Distinguish/)]) });
    expect(await screen.findByDisplayValue(/Draw two bars of the same length/)).toBeInTheDocument();
    expect(screen.getByText(/template’s explanation was loaded/)).toBeInTheDocument();
    expect(readDraft(TEACHER_A.id, 'new-experiment')).toBeNull();
  });

  it('asks before a template overwrites typed values, and discard clears the draft', async () => {
    renderApp('/experiments/new');
    fireEvent.change(await screen.findByLabelText(/Experiment name/), { target: { value: 'My own title' } });
    fireEvent.click(screen.getByRole('button', { name: /Photosynthesis/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText(/Experiment name/)).toHaveValue('My own title');
    await waitFor(() => expect(readDraft(TEACHER_A.id, 'new-experiment')?.values.title).toBe('My own title'), { timeout: 3000 });
  });
});

describe('V2 — run progress', () => {
  function renderProgress(run) {
    return render(<LocaleProvider initialLocale="en"><RunProgress run={run} /></LocaleProvider>);
  }

  it('shows persisted counts, never a percentage', () => {
    renderProgress({
      status: 'Assessing', currentStage: 'Assessing',
      executionProgress: { pairsTotal: 6, simulations: { completed: 6, failed: 0, total: 6 }, assessments: { completed: 2, failed: 1, total: 3 }, reportReady: false },
    });
    expect(screen.getByText('6 / 6')).toBeInTheDocument();
    expect(screen.getByText('2 / 6')).toBeInTheDocument();
    expect(screen.getByText('1 failed')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\d+\s*%/);
    const bars = screen.getAllByRole('progressbar');
    expect(bars[1]).toHaveAttribute('aria-valuenow', '2');
  });

  it('falls back to an indeterminate indicator when the server reports no counts', () => {
    renderProgress({ status: 'Initializing', currentStage: 'Initializing' });
    const bar = screen.getByRole('progressbar');
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(bar).toHaveAttribute('aria-busy', 'true');
  });
});

describe('V2 — instant demo', () => {
  it('is reachable without an account, labelled illustrative, and makes no API call', async () => {
    renderApp('/demo', { authenticated: false });
    expect(await screen.findByText(/Illustrative, prerecorded dataset/, { selector: '[role="note"] span' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Equivalent fractions/ })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('link', { name: /Virtual Classroom/ })[0]);
    expect((await screen.findAllByText('Maya')).length).toBeGreaterThan(0);
    expect(screen.getByText('Omar', { selector: '.ath-learner-card *' })).toBeInTheDocument();
    for (const fn of allApiMocks()) expect(fn).not.toHaveBeenCalled();
    expect(authApi.me).not.toHaveBeenCalled();
  });

  it('serves prerecorded X-Ray suggestions, marked as demo output, and keeps versions local', async () => {
    renderApp('/demo/xray', { authenticated: false });
    fireEvent.click(await screen.findByRole('button', { name: 'Suggest a targeted rewrite' }));
    expect(await screen.findByText(/Prerecorded demo suggestion/, {}, { timeout: 3000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save as new version' }));
    expect(await screen.findByRole('button', { name: 'Run the experiment again' }, { timeout: 3000 })).toBeInTheDocument();
    for (const fn of allApiMocks()) expect(fn).not.toHaveBeenCalled();
  });

  it('renders in Arabic RTL', async () => {
    renderApp('/demo/heatmap', { authenticated: false, locale: 'ar' });
    expect(await screen.findByRole('heading', { level: 1, name: /الكسور المتكافئة/ })).toBeInTheDocument();
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
  });
});

describe('V2 — run insights (authenticated)', () => {
  const demo = buildDemoDataset('en');
  const RUN_ID = demo.results.runId;
  beforeEach(() => {
    reportsApi.getRunResults.mockResolvedValue(demo.results);
    runsApi.listByExperiment.mockResolvedValue([{ id: RUN_ID, runNumber: 2, status: 'Completed', explanations: [], learners: [] }]);
    explanationsApi.listByExperiment.mockResolvedValue({ items: demo.explanations, meta: { page: 1, limit: 100, total: 2 } });
    explanationsApi.history.mockResolvedValue(demo.history);
  });

  it('requires authentication', async () => {
    renderApp(`/runs/${RUN_ID}/insights`, { authenticated: false });
    expect((await screen.findAllByLabelText(/password/i, {}, { timeout: 3000 })).length).toBeGreaterThan(0);
    expect(reportsApi.getRunResults).not.toHaveBeenCalled();
  });

  it('opens the classroom tab by default for the owner', async () => {
    renderApp(`/runs/${RUN_ID}/insights`);
    expect(await screen.findByRole('link', { name: /Virtual Classroom/, current: 'page' }, { timeout: 3000 })).toBeInTheDocument();
    expect(reportsApi.getRunResults).toHaveBeenCalledWith(RUN_ID);
  });

  it('X-Ray requests an evidence-linked suggestion and saves a revision linked to the source run', async () => {
    const finding = demo.xraySuggestions[1];
    aiApi.xraySuggestion.mockResolvedValue({
      suggestion: { originalPassage: finding.passage, revisedPassage: finding.revisedPassage, rationale: finding.rationale, addressedMisconceptions: [] },
      evidence: {}, generatedBy: 'ai',
    });
    explanationsApi.createRevision.mockResolvedValue({ id: 'new-version-id', title: 'Rule-first explanation — v2' });

    renderApp(`/runs/${RUN_ID}/insights/xray?e=${demo.ids.V1}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Suggest a targeted rewrite' }));
    await waitFor(() => expect(aiApi.xraySuggestion).toHaveBeenCalledTimes(1));
    expect(aiApi.xraySuggestion.mock.calls[0][0]).toMatchObject({ runId: RUN_ID, explanationId: demo.ids.V1, passage: expect.any(String) });
    fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as new version' }));
    await waitFor(() => expect(explanationsApi.createRevision).toHaveBeenCalledTimes(1));
    const [sourceId, payload] = explanationsApi.createRevision.mock.calls[0];
    expect(sourceId).toBe(demo.ids.V1);
    expect(payload.sourceRunId).toBe(RUN_ID);
    expect(payload.content).toContain(finding.revisedPassage);
  });

  it('Impact compares the parent and its derived version from persisted results', async () => {
    renderApp(`/runs/${RUN_ID}/insights/impact`);
    expect((await screen.findAllByText('+15.7', {}, { timeout: 3000 })).length).toBeGreaterThan(0);
    expect(screen.getByText(/Same run — controlled comparison/)).toBeInTheDocument();
  });
});

describe('V2 — language consistency', () => {
  it('stores the experiment language: defaults to the interface language and can be chosen explicitly', async () => {
    const arView = renderApp('/experiments/new', { locale: 'ar' });
    expect(await screen.findByLabelText('لغة التجربة')).toHaveValue('ar');
    arView.unmount();

    renderApp('/experiments/new');
    const select = await screen.findByLabelText('Experiment language');
    expect(select).toHaveValue('en');
    fireEvent.click(await screen.findByRole('button', { name: /Equivalent fractions/ }));
    expect(screen.getByLabelText('Experiment language')).toHaveValue('en');
    fireEvent.change(screen.getByLabelText('Experiment language'), { target: { value: 'ar' } });
    experimentsApi.create.mockResolvedValue({ id: EXP_ID });
    experimentsApi.getById.mockResolvedValue({ id: EXP_ID, title: 'x', status: 'Draft', lastRunAt: null, learningObjectives: ['x'], selectedLearners: [] });
    explanationsApi.listByExperiment.mockResolvedValue({ items: [], meta: { page: 1, limit: 100, total: 0 } });
    fireEvent.click(screen.getByRole('button', { name: /Next: Add explanations/ }));
    await waitFor(() => expect(experimentsApi.create).toHaveBeenCalledTimes(1));
    expect(experimentsApi.create.mock.calls[0][0].language).toBe('ar');
  });

  it('shows Arabic run content as generated in an English interface, with labelled translations on request', async () => {
    const demo = buildDemoDataset('ar');
    const results = { ...demo.results, experimentSnapshot: { ...demo.results.experimentSnapshot, language: 'ar' } };
    reportsApi.getRunResults.mockResolvedValue(results);
    runsApi.listByExperiment.mockResolvedValue([]);
    explanationsApi.listByExperiment.mockResolvedValue({ items: demo.explanations, meta: { page: 1, limit: 100, total: 2 } });
    aiApi.translate.mockImplementation(async ({ items, targetLanguage }) => ({
      sourceLanguage: 'ar', targetLanguage, generatedBy: 'ai',
      translations: items.map((item) => ({ id: item.id, text: `EN: ${item.id}` })),
    }));

    renderApp(`/runs/${results.runId}/insights/classroom`);
    expect(await screen.findByText('Content language: Arabic', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText(/is in Arabic, the experiment language/)).toBeInTheDocument();
    const learner = results.learnerSnapshots[0];
    const original = await screen.findByText(learner.description || learner.cognitiveProfile);
    expect(original).toHaveAttribute('lang', 'ar');
    expect(aiApi.translate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Show translations' }));
    await waitFor(() => expect(aiApi.translate).toHaveBeenCalled());
    const request = aiApi.translate.mock.calls[0][0];
    expect(request).toMatchObject({ runId: results.runId, targetLanguage: 'en' });
    expect(request.items.map((item) => item.text)).toContain(learner.description || learner.cognitiveProfile);
    const labels = await screen.findAllByText('Translation (AI) · not part of the evidence');
    expect(labels.length).toBeGreaterThan(0);
    expect(labels[0].closest('.ath-translation')).toHaveAttribute('lang', 'en');
    // The original evidence is still shown, unchanged.
    expect(screen.getByText(learner.description || learner.cognitiveProfile)).toBeInTheDocument();
  });

  it('shows no translation control when the interface matches the content language', async () => {
    const demo = buildDemoDataset('en');
    reportsApi.getRunResults.mockResolvedValue({ ...demo.results, experimentSnapshot: { ...demo.results.experimentSnapshot, language: 'en' } });
    runsApi.listByExperiment.mockResolvedValue([]);
    explanationsApi.listByExperiment.mockResolvedValue({ items: demo.explanations, meta: { page: 1, limit: 100, total: 2 } });
    renderApp(`/runs/${demo.results.runId}/insights/classroom`);
    expect(await screen.findByText('Content language: English', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show translations' })).not.toBeInTheDocument();
  });
});
