// Guided demo: real pages and real API modules, answered in the browser from prepared data.
// The network adapter is replaced by a spy that fails loudly, so any request that escaped the
// demo would be caught.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../auth/AuthContext.jsx';
import { LocaleProvider } from '../i18n/LocaleContext.jsx';
import { ToastProvider } from '../components/v2/Toast.jsx';
import { httpClient } from '../api/client.js';
import { experimentsApi } from '../api/experiments.api.js';
import { explanationsApi } from '../api/explanations.api.js';
import { learnersApi } from '../api/learners.api.js';
import { runsApi } from '../api/runs.api.js';
import { reportsApi } from '../api/reports.api.js';
import { aiApi } from '../api/ai.api.js';
import { bypassesDemo, endDemo, isDemoActive, startDemo } from '../demo/demoMode.js';
import { buildDemoDataset, exampleExperimentValues } from '../demo/demoData.js';
import { demoCaveat } from '../demo/demoReport.js';

let network;
let originalAdapter;

beforeEach(() => {
  originalAdapter = httpClient.defaults.adapter;
  network = vi.fn(async () => {
    throw new Error('network must not be used in the demo');
  });
  httpClient.defaults.adapter = network;
  document.documentElement.lang = 'en';
});

afterEach(() => {
  httpClient.defaults.adapter = originalAdapter;
  endDemo();
  vi.restoreAllMocks();
});

function renderApp(path, locale = 'en') {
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

describe('V2 — guided demo (data layer)', () => {
  it('walks experiment → explanations → learners → run → results → report without any network request', async () => {
    startDemo();
    const values = exampleExperimentValues('en');
    const experiment = await experimentsApi.create(values);
    expect(experiment).toMatchObject({ title: values.title, concept: values.concept });

    // Later steps arrive pre-filled with prepared content.
    const explanations = await explanationsApi.listByExperiment(experiment.id);
    expect(explanations.items.length).toBe(2);
    const fetched = await experimentsApi.getById(experiment.id);
    expect(fetched.selectedLearners.length).toBe(3);
    expect((await learnersApi.list()).items?.length ?? 0).toBeGreaterThan(0);

    const t0 = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(t0);
    const run = await runsApi.startRun(experiment.id);
    expect(run.status).toBe('Initializing');
    await expect(reportsApi.getRunResults(run.id)).rejects.toMatchObject({ status: 409 });

    // Replay: progress counts come from the prepared records, never a percentage.
    now.mockReturnValue(t0 + 1200 + 3 * 550);
    const mid = await runsApi.getStatus(run.id);
    expect(mid.status).toBe('Simulating');
    expect(mid.executionProgress.simulations).toEqual({ completed: 3, failed: 0, total: 6 });

    now.mockReturnValue(t0 + 60_000);
    const done = await runsApi.getStatus(run.id);
    expect(done.status).toBe('Completed');

    const results = await reportsApi.getRunResults(run.id);
    expect(results.isDemo).toBe(true);
    expect(results.scientificCaveat).toBe(demoCaveat('en'));
    const report = await reportsApi.getReport(run.id);
    expect(report.isDemo).toBe(true);
    expect(report.scientificCaveat).toBe(demoCaveat('en'));

    // AI tools return the prepared explanation — no model is called.
    const suggestion = await aiApi.suggestExplanation({ experimentId: experiment.id });
    expect(suggestion.content).toBe(explanations.items[1].content);

    expect(network).not.toHaveBeenCalled();
  });

  it('sends requests to the server again once the demo ends, and never intercepts sign-in', async () => {
    startDemo();
    expect(isDemoActive()).toBe(true);
    endDemo();
    expect(isDemoActive()).toBe(false);
    await expect(experimentsApi.list()).rejects.toBeTruthy();
    expect(network).toHaveBeenCalled();
    expect(bypassesDemo('/auth/login')).toBe(true);
    expect(bypassesDemo('/auth/register')).toBe(true);
    expect(bypassesDemo('/experiments')).toBe(false);
  });
});

describe('V2 — guided demo (pages)', () => {
  it('starts without an account and opens the real concept step, already filled in', async () => {
    renderApp('/demo');
    const title = await screen.findByLabelText(/Experiment name/, { selector: 'input' }, { timeout: 4000 });
    expect(title).toHaveValue(exampleExperimentValues('en').title);
    expect(isDemoActive()).toBe(true);

    // Pressing Next moves on to the explanations step with prepared explanations.
    fireEvent.click(screen.getByRole('button', { name: /Next: Add explanations/ }));
    const firstExplanation = buildDemoDataset('en').results.explanationSnapshots[0];
    expect(await screen.findByDisplayValue(firstExplanation.title, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Experiment name/, { selector: 'input' })).not.toBeInTheDocument();
    expect(network).not.toHaveBeenCalled();
  });

  it('shows the Arabic demo in Arabic', async () => {
    document.documentElement.lang = 'ar';
    renderApp('/demo', 'ar');
    const title = await screen.findByLabelText(/اسم التجربة/, { selector: 'input' }, { timeout: 4000 });
    expect(title).toHaveValue(exampleExperimentValues('ar').title);
    expect(network).not.toHaveBeenCalled();
  });

  it('offers Exit demo in the workspace header instead of Sign out, and exiting clears the demo', async () => {
    startDemo();
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign });
    renderApp('/dashboard');
    const exit = (await screen.findAllByRole('button', { name: 'Exit demo' }, { timeout: 4000 }))[0];
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    fireEvent.click(exit);
    expect(isDemoActive()).toBe(false);
    expect(assign).toHaveBeenCalledWith('/');
    expect(network).not.toHaveBeenCalled();
  });
});
