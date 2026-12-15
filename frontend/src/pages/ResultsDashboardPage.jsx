import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { reportsApi } from '../api/reports.api.js';
import { ApiError, mapApiErrorMessage } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { ReportShell } from '../components/ReportShell.jsx';
import { Skeleton } from '../components/Skeleton.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { NotFoundPage } from './NotFoundPage.jsx';

export function ResultsDashboardPage({ section }) {
  const { runId, learnerId } = useParams();
  const { t } = useLocale();

  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'ready' | 'not_complete' | 'not_found' | 'error'
    report: null,
    error: '',
  });

  const loadReport = useCallback(async () => {
    setState({ status: 'loading', report: null, error: '' });
    try {
      const report = await reportsApi.getReport(runId);
      setState({ status: 'ready', report, error: '' });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
        setState({ status: 'not_found', report: null, error: '' });
        return;
      }
      if (error instanceof ApiError && error.code === 'RUN_NOT_COMPLETE') {
        setState({ status: 'not_complete', report: null, error: '' });
        return;
      }
      setState({
        status: 'error',
        report: null,
        error: mapApiErrorMessage(error, t),
      });
    }
  }, [runId, t]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  if (state.status === 'not_found') {
    return <NotFoundPage />;
  }

  if (state.status === 'not_complete') {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <AlertBanner variant="info" title={t.reports.notCompleteTitle}>
          <p>{t.reports.notCompleteBody}</p>
          <div className="mt-3">
            <Link
              to={`/runs/${runId}`}
              className="inline-flex items-center rounded-lg bg-[#0d5c57] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#094743]"
            >
              {t.reports.backToProcessing}
            </Link>
          </div>
        </AlertBanner>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="mx-auto max-w-2xl">
        <AlertBanner
          variant="error"
          title={t.reports.loadError}
          action={
            <button
              type="button"
              onClick={loadReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d69894] bg-white px-3 py-1.5 text-xs font-semibold text-[#7a1f1b]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.dashboard.retry}</span>
            </button>
          }
        >
          <p>{state.error}</p>
        </AlertBanner>
      </div>
    );
  }

  if (state.status === 'loading' || !state.report) {
    return <Skeleton className="h-80 w-full rounded-2xl" />;
  }

  return <ReportShell key={runId} runId={runId} report={state.report} section={section} learnerId={learnerId} />;
}
