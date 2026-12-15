import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  ClipboardList,
  CheckCircle2,
  Circle,
  CircleDot,
  RefreshCw,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { experimentsApi } from '../api/experiments.api.js';
import { runsApi } from '../api/runs.api.js';
import '../styles/report.css';
import { ApiError, mapApiErrorMessage } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { Skeleton } from '../components/Skeleton.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { NotFoundPage } from './NotFoundPage.jsx';
import { RunProgress } from '../components/v2/RunProgress.jsx';
import { isDemoActive } from '../demo/demoMode.js';
import { Celebration } from '../components/v2/Motion.jsx';

const ACTIVE_RUN_STATUSES = new Set([
  'Ready',
  'Initializing',
  'Simulating',
  'Assessing',
  'Analyzing',
]);

const DEFAULT_POLL_INTERVAL_MS = 3000;
const MAX_BACKOFF_MS = 30000;

export function RunStatusPage({ pollIntervalMs: requestedPollMs = DEFAULT_POLL_INTERVAL_MS }) {
  const isDemo = isDemoActive();
  // The guided demo replays a prepared run in a few seconds, so it is checked more often.
  const pollIntervalMs = isDemo ? Math.min(requestedPollMs, 700) : requestedPollMs;
  const { runId } = useParams();
  const location = useLocation();
  const { t } = useLocale();

  const initialExperimentTitle = location.state?.experimentTitle ?? '';

  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'ready' | 'not_found' | 'error'
    run: null,
    error: '',
  });
  const [experimentTitle, setExperimentTitle] = useState(initialExperimentTitle);
  const [refreshing, setRefreshing] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState('');
  // Celebrate only when this page sees the run finish, not when opening a finished run.
  const [celebrating, setCelebrating] = useState(false);
  const lastStatusRef = useRef(null);
  const runStatus = state.run?.status ?? null;
  useEffect(() => {
    const previous = lastStatusRef.current;
    lastStatusRef.current = runStatus;
    if (runStatus !== 'Completed' || !previous || !ACTIVE_RUN_STATUSES.has(previous)) return undefined;
    setCelebrating(true);
    const timer = setTimeout(() => setCelebrating(false), 2200);
    return () => clearTimeout(timer);
  }, [runStatus]);

  const mountedRef = useRef(true);
  const runRef = useRef(null);
  const pollTimerRef = useRef(null);
  const failureCountRef = useRef(0);
  const fetchedExperimentIdRef = useRef(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  const clearScheduledPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadExperimentTitleIfNeeded = useCallback(async (experimentId) => {
    if (!experimentId || fetchedExperimentIdRef.current === experimentId) {
      return;
    }
    fetchedExperimentIdRef.current = experimentId;
    try {
      const exp = await experimentsApi.getById(experimentId);
      if (mountedRef.current && exp?.title) {
        setExperimentTitle(exp.title);
      }
    } catch {
      // Best-effort enrichment only; never block Simulation Processing if experiment lookup fails
    }
  }, []);

  const scheduleNextPoll = useCallback(
    (status, pollFn) => {
      clearScheduledPoll();
      if (!mountedRef.current || !ACTIVE_RUN_STATUSES.has(status)) {
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const backoffFactor = 2 ** Math.min(failureCountRef.current, 4);
      const delay = Math.min(pollIntervalMs * backoffFactor, MAX_BACKOFF_MS);
      pollTimerRef.current = setTimeout(() => {
        pollFn({ silent: true, fromPoll: true });
      }, delay);
    },
    [clearScheduledPoll, pollIntervalMs]
  );

  const loadRunStatus = useCallback(
    async ({ silent = false, fromPoll = false } = {}) => {
      if (inFlightRef.current && fromPoll) {
        return;
      }
      inFlightRef.current = true;

      if (!silent) {
        setState((prev) => ({ ...prev, status: 'loading', error: '' }));
      } else {
        setRefreshing(true);
      }

      try {
        const nextRun = await runsApi.getStatus(runId);
        if (!mountedRef.current) {
          return;
        }

        // Guard against empty mock responses on background polls
        if (!nextRun || !nextRun.id) {
          if (runRef.current && ACTIVE_RUN_STATUSES.has(runRef.current.status)) {
            scheduleNextPoll(runRef.current.status, loadRunStatus);
          }
          return;
        }

        failureCountRef.current = 0;
        runRef.current = nextRun;
        setReconnecting(false);
        setState({ status: 'ready', run: nextRun, error: '' });

        if (!initialExperimentTitle && nextRun.experimentId) {
          loadExperimentTitleIfNeeded(nextRun.experimentId);
        }

        if (ACTIVE_RUN_STATUSES.has(nextRun.status)) {
          scheduleNextPoll(nextRun.status, loadRunStatus);
        } else {
          clearScheduledPoll();
        }
      } catch (error) {
        if (!mountedRef.current) {
          return;
        }
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
          clearScheduledPoll();
          setState({ status: 'not_found', run: null, error: '' });
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          clearScheduledPoll();
          return;
        }

        // If we already have a persisted run loaded, preserve it and enter safe reconnecting state
        if (runRef.current) {
          failureCountRef.current += 1;
          setReconnecting(true);
          if (ACTIVE_RUN_STATUSES.has(runRef.current.status)) {
            scheduleNextPoll(runRef.current.status, loadRunStatus);
          }
        } else {
          setState((prev) => ({
            ...prev,
            status: 'error',
            error: mapApiErrorMessage(error, t),
          }));
        }
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setRefreshing(false);
        }
      }
    },
    [
      runId,
      t,
      initialExperimentTitle,
      loadExperimentTitleIfNeeded,
      scheduleNextPoll,
      clearScheduledPoll,
    ]
  );

  // Initial load when runId changes
  useEffect(() => {
    runRef.current = null;
    failureCountRef.current = 0;
    fetchedExperimentIdRef.current = null;
    setRetryError('');
    setReconnecting(false);
    loadRunStatus();
    return () => {
      clearScheduledPoll();
    };
  }, [runId, loadRunStatus, clearScheduledPoll]);

  // Pause polling when tab hidden; refetch immediately on visibility return or network online
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return undefined;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearScheduledPoll();
      } else if (runRef.current && ACTIVE_RUN_STATUSES.has(runRef.current.status)) {
        loadRunStatus({ silent: true });
      }
    };

    const handleReconnect = () => {
      if (runRef.current && (ACTIVE_RUN_STATUSES.has(runRef.current.status) || reconnecting)) {
        loadRunStatus({ silent: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleReconnect);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleReconnect);
    };
  }, [clearScheduledPoll, loadRunStatus, reconnecting]);

  async function handleRetryRun() {
    if (retrying || !state.run) {
      return;
    }
    setRetrying(true);
    setRetryError('');
    try {
      const retriedRun = await runsApi.retryRun(runId);
      if (!mountedRef.current) {
        return;
      }
      failureCountRef.current = 0;
      runRef.current = retriedRun;
      setReconnecting(false);
      setState({ status: 'ready', run: retriedRun, error: '' });
      if (ACTIVE_RUN_STATUSES.has(retriedRun.status)) {
        scheduleNextPoll(retriedRun.status, loadRunStatus);
      }
    } catch (error) {
      if (!mountedRef.current) {
        return;
      }
      setRetryError(mapApiErrorMessage(error, t));
    } finally {
      if (mountedRef.current) {
        setRetrying(false);
      }
    }
  }

  if (state.status === 'not_found') {
    return <NotFoundPage />;
  }

  const run = state.run;
  const isActive = run ? ACTIVE_RUN_STATUSES.has(run.status) : false;
  const isFailed = run?.status === 'Failed';
  const isCompleted = run?.status === 'Completed';
  const stageDescription = run
    ? t.runs.stageDescriptions?.[run.currentStage] ?? ''
    : '';

  const referenceStages = [
    { label: t.runs.stageConcept, stage: 'Initializing', Icon: BookOpen },
    { label: t.runs.stageSimulation, stage: 'Simulating', Icon: Settings },
    { label: t.runs.stageAssessment, stage: 'Assessing', Icon: ClipboardList },
    { label: t.runs.stageAnalysis, stage: 'Analyzing', Icon: ChartNoAxesColumnIncreasing },
  ];

  const referenceStageState = (stage) => {
    if (!run || run.status === 'Ready') return 'waiting';
    if (run.status === 'Completed') return 'done';
    const order = ['Initializing', 'Simulating', 'Assessing', 'Analyzing'];
    const currentIndex = order.indexOf(run.currentStage);
    const stageIndex = order.indexOf(stage);
    if (run.status === 'Failed') {
      if (stageIndex < currentIndex) return 'done';
      if (stageIndex === currentIndex) return 'failed';
      return 'waiting';
    }
    if (stageIndex < currentIndex) return 'done';
    if (stageIndex === currentIndex) return 'active';
    return 'waiting';
  };

  return (
    <div className="run-status-shell live-run">

      <div className="run-status-reference">
        {state.status === 'loading' ? <Skeleton className="mx-auto h-[500px] max-w-4xl rounded-2xl" /> : null}
        {state.status === 'error' ? <AlertBanner variant="error" title={t.runs.loadError}
          action={<button type="button" onClick={() => loadRunStatus()}>{t.dashboard.retry}</button>}>
          <p>{state.error}</p>
        </AlertBanner> : null}
        {run ? (
          <>
            <header className="run-reference-heading">
              <span className="run-kicker">{t.runs.pageTitle}</span>
              <h1 dir="auto">{experimentTitle || t.runs.experimentInProgress}</h1>
              <div className="run-counts">
                <span>{t.runs.runNumberLabel}: #{run.runNumber}</span>
                <span>{t.runs.explanationsLabel} <b>{run.explanationCount}</b></span>
                <span>{t.runs.learnersLabel} <b>{run.learnerCount}</b></span>
              </div>
            </header>
            {celebrating ? <Celebration /> : null}
            <div role="status" className={`run-live-panel ${isActive && !reconnecting ? 'is-live' : ''} ${isFailed ? 'has-error' : ''}${celebrating ? ' ath-complete-glow' : ''}`}>
              <span className="run-beacon" aria-hidden="true">
                {reconnecting ? <RefreshCw /> : isActive ? <Settings /> : isFailed ? <AlertTriangle /> : <CheckCircle2 />}
              </span>
              <div>
                <h2>{reconnecting ? t.runs.reconnectingTitle : isActive ? t.runs.processing : t.statuses[run.status]}</h2>
                <p>{reconnecting ? t.runs.reconnectingBody : isFailed ? run.error || t.errors.INTERNAL : stageDescription}</p>
              </div>
            </div>
            <section className="run-reference-stage-list" aria-label={t.runs.stagePipelineHeading}>
              {referenceStages.map(({ label, stage, Icon }) => {
                const visual = referenceStageState(stage);
                return (
                  <div className={`run-reference-stage is-${visual}`} key={label} aria-current={visual === 'active' ? 'step' : undefined}>
                    <span className="run-reference-stage-icon">
                      {visual === 'failed' ? <AlertTriangle aria-hidden="true" /> : <Icon aria-hidden="true" />}
                    </span>
                    <span className="run-reference-stage-label">{label}</span>
                    <span className="run-reference-stage-status">
                      {visual === 'done' ? <CheckCircle2 aria-hidden="true" /> : visual === 'active' ? <CircleDot aria-hidden="true" /> : visual === 'failed' ? <AlertTriangle aria-hidden="true" /> : <Circle aria-hidden="true" />}
                      <span>{visual === 'done' ? t.runs.stageCompleted : visual === 'active' ? t.runs.stageInProgress : visual === 'failed' ? t.runs.stageFailed : t.runs.waiting}</span>
                    </span>
                  </div>
                );
              })}
            </section>
            <RunProgress run={run} />
            {isDemo ? <p className="ath-small ath-demo-run-note">{t.v2.demo.runNote}</p> : null}
            <p className="run-reference-footnote">
              {isCompleted ? t.runs.completedNoticeBody : isFailed ? t.runs.retrySavedWorkNote : t.runs.processingGatingNote}
            </p>
            {retryError ? <AlertBanner variant="error" title={t.runs.retryError}><p>{retryError}</p></AlertBanner> : null}
            {isFailed ? (
              <button type="button" className="run-reference-retry" disabled={retrying} onClick={handleRetryRun}>
                <RotateCcw aria-hidden="true" className={retrying ? 'ai-spin' : ''} />
                <span>{retrying ? t.runs.retryingRun : t.runs.retryRun}</span>
              </button>
            ) : null}
            {isCompleted ? <Link to={`/runs/${run.id}/results`} className="run-reference-retry run-report-link">{t.runs.viewResultsReport}</Link> : null}
            {isCompleted ? (
              <Link to={`/runs/${run.id}/insights/classroom`} className="ath-btn ath-run-insights-link" title={`${t.v2.tabs.classroom} · ${t.v2.tabs.heatmap} · ${t.v2.tabs.xray} · ${t.v2.tabs.impact}`}>
                {t.v2.run.openInsights}
              </Link>
            ) : null}
            <button type="button" className="run-reference-refresh" disabled={refreshing} onClick={() => loadRunStatus({ silent: true })}>
              <RefreshCw aria-hidden="true" className={refreshing ? 'ai-spin' : ''} />
              <span>{t.runs.refreshStatus}</span>
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
