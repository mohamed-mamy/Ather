import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Info, RefreshCw } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { reportsApi } from '../api/reports.api.js';
import { runsApi } from '../api/runs.api.js';
import { explanationsApi } from '../api/explanations.api.js';
import { aiApi } from '../api/ai.api.js';
import { ApiError, mapApiErrorMessage } from '../api/client.js';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { fmt } from '../i18n/v2.messages.js';
import { defaultImpactPair } from '../analysis/impact.js';
import { INSIGHT_TABS, InsightsTabs } from '../components/v2/InsightsTabs.jsx';
import { VirtualClassroom } from '../components/v2/VirtualClassroom.jsx';
import { UnderstandingHeatmap } from '../components/v2/UnderstandingHeatmap.jsx';
import { XRayView } from '../components/v2/XRayView.jsx';
import { ImpactView, optionKey } from '../components/v2/ImpactView.jsx';
import { ContentLanguageBar, ContentLanguageProvider } from '../components/v2/ContentLanguage.jsx';
import { NotFoundPage } from './NotFoundPage.jsx';
import '../styles/report.css';

function ExplanationPicker({ results, value, onChange, label }) {
  const snapshots = results.explanationSnapshots ?? [];
  if (snapshots.length < 2) return null;
  return (
    <label className="ath-field" style={{ maxWidth: 420 }}>
      <span>{label}</span>
      <select className="ath-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {snapshots.map((e) => <option key={e.explanationId} value={e.explanationId}>{e.title}</option>)}
      </select>
    </label>
  );
}

export function RunInsightsPage() {
  const { runId, tab: rawTab } = useParams();
  const tab = INSIGHT_TABS.includes(rawTab) ? rawTab : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useLocale();
  const v = t.v2;

  const [state, setState] = useState({ status: 'loading', results: null, error: '' });
  const [runs, setRuns] = useState([]);
  const [explanations, setExplanations] = useState([]);
  const [resultsByRun, setResultsByRun] = useState({});
  const [pair, setPair] = useState(null); // { baselineKey, comparisonKey }
  const [loadingRunId, setLoadingRunId] = useState(null);
  const [history, setHistory] = useState(null);

  const load = useCallback(async () => {
    setState({ status: 'loading', results: null, error: '' });
    try {
      const results = await reportsApi.getRunResults(runId);
      setState({ status: 'ready', results, error: '' });
      setResultsByRun({ [results.runId]: results });
      const [runList, explanationList] = await Promise.all([
        runsApi.listByExperiment(results.experimentId).catch(() => []),
        explanationsApi.listByExperiment(results.experimentId, { page: 1, limit: 100 }).then((r) => r.items).catch(() => []),
      ]);
      setRuns(runList);
      setExplanations(explanationList);
      const def = defaultImpactPair({ currentResults: results, explanations: explanationList, otherRuns: runList });
      setPair(def ? { baselineKey: `${def.baseline.runId}::${def.baseline.explanationId}`, comparisonKey: `${def.comparison.runId}::${def.comparison.explanationId}` } : null);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
        setState({ status: 'not_found', results: null, error: '' });
      } else if (error instanceof ApiError && error.code === 'RUN_NOT_COMPLETE') {
        setState({ status: 'not_complete', results: null, error: '' });
      } else {
        setState({ status: 'error', results: null, error: mapApiErrorMessage(error, t) });
      }
    }
  }, [runId, t]);

  useEffect(() => { load(); }, [load]);

  const results = state.results;
  const explanationId = useMemo(() => {
    const requested = searchParams.get('e');
    const snapshots = results?.explanationSnapshots ?? [];
    return snapshots.some((s) => s.explanationId === requested) ? requested : snapshots[0]?.explanationId ?? null;
  }, [results, searchParams]);
  const setExplanationId = (id) => setSearchParams((params) => { const next = new URLSearchParams(params); next.set('e', id); return next; }, { replace: true });

  // Impact options: every explanation of every completed run of this experiment (current run first).
  const impactOptions = useMemo(() => {
    if (!results) return [];
    const current = (results.explanationSnapshots ?? []).map((e) => ({ runId: results.runId, runNumber: results.runNumber, explanationId: e.explanationId, title: e.title, version: e.version }));
    const others = runs
      .filter((run) => run.status === 'Completed' && run.id !== results.runId)
      .flatMap((run) => (run.explanations ?? []).map((e) => ({ runId: run.id, runNumber: run.runNumber, explanationId: e.explanationId, title: e.title, version: e.version })));
    return [...current, ...others];
  }, [results, runs]);

  // Lazily load the other run's results for a cross-run comparison.
  useEffect(() => {
    if (!pair) return;
    const needed = [pair.baselineKey, pair.comparisonKey].map((key) => key.split('::')[0]).find((id) => !resultsByRun[id]);
    if (!needed) return;
    let cancelled = false;
    setLoadingRunId(needed);
    reportsApi.getRunResults(needed)
      .then((other) => { if (!cancelled) setResultsByRun((map) => ({ ...map, [needed]: other })); })
      .catch(() => { if (!cancelled) setPair((p) => p && { ...p, [p.baselineKey.startsWith(needed) ? 'baselineKey' : 'comparisonKey']: optionKey(impactOptions[0]) }); })
      .finally(() => { if (!cancelled) setLoadingRunId(null); });
    return () => { cancelled = true; };
  }, [pair, resultsByRun, impactOptions]);

  // Version history for the comparison explanation (Impact tab only).
  useEffect(() => {
    if (tab !== 'impact' || !pair) return;
    const id = pair.comparisonKey.split('::')[1];
    let cancelled = false;
    explanationsApi.history(id).then((h) => { if (!cancelled) setHistory(h); }).catch(() => { if (!cancelled) setHistory(null); });
    return () => { cancelled = true; };
  }, [tab, pair]);

  if (!tab) return <Navigate to={`/runs/${runId}/insights/classroom`} replace />;
  if (state.status === 'not_found') return <NotFoundPage />;
  if (state.status === 'not_complete') {
    return (
      <div className="ath-page"><div className="ath-notice ath-notice--gold"><Info aria-hidden="true" />
        <div className="ath-stack" style={{ gap: 8 }}><p style={{ margin: 0 }}>{v.insights.notComplete}</p>
          <Link className="ath-btn ath-btn--sm" to={`/runs/${runId}`}>{v.insights.backToProcessing}</Link></div></div></div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="ath-page"><div className="ath-notice ath-notice--bad" role="alert"><AlertTriangle aria-hidden="true" />
        <div className="ath-stack" style={{ gap: 8 }}><p style={{ margin: 0 }}><b>{v.insights.loadError}</b> {state.error}</p>
          <button type="button" className="ath-btn ath-btn--sm" onClick={load}><RefreshCw aria-hidden="true" />{v.common.retry}</button></div></div></div>
    );
  }
  if (state.status === 'loading' || !results) {
    return (
      <div className="ath-page ath-stack" role="status" aria-label={v.common.loading}>
        <div className="ath-skeleton" style={{ height: 70 }} />
        <div className="ath-skeleton" style={{ height: 54 }} />
        <div className="ath-skeleton" style={{ height: 380 }} />
      </div>
    );
  }

  const isMock = /mock provider/i.test(results.scientificCaveat ?? '');
  const isDemo = Boolean(results.isDemo);

  return (
    <ContentLanguageProvider language={results.experimentSnapshot?.language} runId={results.runId}>
    <div className="ath-page">
      <header className="ath-stack" style={{ gap: 4 }}>
        <span className="ath-kicker">{fmt(v.insights.kicker, { number: results.runNumber })}</span>
        <h1 className="ath-h1" dir="auto">{results.experimentSnapshot?.title}</h1>
        <p className="ath-sub">{[results.experimentSnapshot?.subject, results.experimentSnapshot?.educationLevel, results.experimentSnapshot?.concept].filter(Boolean).join(' · ')}</p>
      </header>
      <InsightsTabs localeToggle active={tab} hrefFor={(name) => (name === 'overview' ? `/runs/${runId}/results` : `/runs/${runId}/insights/${name}${explanationId ? `?e=${explanationId}` : ''}`)} />
      <div className="ath-stack">
        <ContentLanguageBar />
        {isMock ? <p className="ath-notice ath-notice--gold"><AlertTriangle aria-hidden="true" />{v.insights.mockNotice}</p> : null}
        {isDemo ? <p className="ath-notice ath-notice--gold"><AlertTriangle aria-hidden="true" />{results.scientificCaveat}</p> : null}
        {tab === 'heatmap' || tab === 'xray' ? (
          <ExplanationPicker results={results} value={explanationId} onChange={setExplanationId} label={v.insights.explanationPicker} />
        ) : null}

        {tab === 'classroom' ? <VirtualClassroom results={results} /> : null}
        {tab === 'heatmap' && explanationId ? <UnderstandingHeatmap results={results} explanationId={explanationId} /> : null}
        {tab === 'xray' && explanationId ? (
          <XRayView
            key={explanationId}
            mode={isDemo ? 'demo' : 'live'}
            results={results}
            explanationId={explanationId}
            errorMessage={(error) => mapApiErrorMessage(error, t)}
            requestSuggestion={(finding) => aiApi.xraySuggestion({ runId: results.runId, explanationId, passage: finding.passage })}
            saveVersion={async ({ content, changeSummary }) => {
              const created = await explanationsApi.createRevision(explanationId, { content, changeSummary, sourceRunId: results.runId });
              setExplanations((list) => [...list, created]);
              return created;
            }}
            retest={async () => {
              const run = await runsApi.startRun(results.experimentId);
              navigate(`/runs/${run.id}`, { state: { experimentTitle: results.experimentSnapshot?.title } });
            }}
          />
        ) : null}
        {tab === 'impact' ? (
          <ImpactView
            options={impactOptions}
            baselineKey={pair?.baselineKey}
            comparisonKey={pair?.comparisonKey}
            onChange={(side, key) => setPair((p) => ({ ...(p ?? { baselineKey: key, comparisonKey: key }), [side === 'baseline' ? 'baselineKey' : 'comparisonKey']: key }))}
            resultsByRun={resultsByRun}
            loadingRunId={loadingRunId}
            history={history}
            xrayHref={`/runs/${runId}/insights/xray`}
          />
        ) : null}
        <p className="ath-small"><Info aria-hidden="true" width={14} height={14} style={{ display: 'inline', marginInlineEnd: 6, verticalAlign: '-2px' }} />{v.insights.evidenceNote}</p>
      </div>
    </div>
    </ContentLanguageProvider>
  );
}
