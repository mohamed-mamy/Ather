import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  FileEdit,
  FileText,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { experimentsApi } from '../api/experiments.api.js';
import { explanationsApi } from '../api/explanations.api.js';
import { ApiError, mapApiErrorMessage } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { Skeleton } from '../components/Skeleton.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { fmt } from '../i18n/v2.messages.js';
import { NotFoundPage } from './NotFoundPage.jsx';
import { getExperimentDestination } from '../utils/experimentNavigation.js';

export function ExperimentDetailsPage() {
  const { id } = useParams();
  const { t, dir } = useLocale();
  const navigate = useNavigate();
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'ready' | 'not_found' | 'error'
    experiment: null,
    explanations: [],
    error: '',
  });
  const [actionError, setActionError] = useState('');
  const [confirmMode, setConfirmMode] = useState(null); // 'copy' | 'delete' | null
  const [busy, setBusy] = useState(false);

  const loadDetails = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', error: '' }));
    try {
      const [experiment, explanationsRes] = await Promise.all([
        experimentsApi.getById(id),
        explanationsApi.listByExperiment(id, { page: 1, limit: 100, sortBy: 'sequence', sortOrder: 'asc' }),
      ]);
      setState({
        status: 'ready',
        experiment,
        explanations: explanationsRes.items,
        error: '',
      });
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
        setState((prev) => ({ ...prev, status: 'not_found' }));
        return;
      }
      setState((prev) => ({
        ...prev,
        status: 'error',
        error: mapApiErrorMessage(error, t),
      }));
    }
  }, [id, t]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  useEffect(() => {
    if (state.status === 'ready' && state.experiment) {
      navigate(getExperimentDestination(state.experiment), { replace: true });
    }
  }, [navigate, state.experiment, state.status]);

  async function handleCopyConfirm() {
    setBusy(true);
    setActionError('');
    try {
      const copied = await experimentsApi.copy(id);
      setConfirmMode(null);
      navigate(`/experiments/${copied.id}`);
    } catch (error) {
      setActionError(mapApiErrorMessage(error, t));
      setConfirmMode(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteConfirm() {
    setBusy(true);
    setActionError('');
    try {
      await experimentsApi.remove(id);
      setConfirmMode(null);
      navigate('/history', { replace: true });
    } catch (error) {
      setActionError(mapApiErrorMessage(error, t));
      setConfirmMode(null);
    } finally {
      setBusy(false);
    }
  }

  if (state.status === 'not_found') {
    return <NotFoundPage />;
  }

  const experiment = state.experiment;
  const canDelete =
    experiment && experiment.status === 'Draft' && experiment.lastRunAt === null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#e2dfd6] pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d5c57] hover:underline"
          >
            <BackIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.experiments.backToHistory}</span>
          </Link>

          {state.status === 'loading' ? (
            <div className="space-y-2 pt-1">
              <Skeleton className="h-8 w-72 rounded-lg" />
              <Skeleton className="h-4 w-52 rounded-md" />
            </div>
          ) : experiment ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-2xl font-semibold text-[#142326] sm:text-3xl">
                  {experiment.title}
                </h1>
                <StatusBadge status={experiment.status} />
              </div>
              <p className="text-sm text-[#44575a]">
                {experiment.subject} · {experiment.educationLevel} · {experiment.concept}
                {experiment.language ? (
                  <> · <span data-testid="experiment-language">{fmt(t.v2.contentLanguage.badge, { language: t.v2.contentLanguage.names[experiment.language] })}</span></>
                ) : null}
              </p>
            </>
          ) : null}
        </div>

        {experiment ? (
          <div className="flex flex-wrap items-center gap-2">
            {experiment.latestCompletedRunId ? (
              <Link
                to={`/runs/${experiment.latestCompletedRunId}/results`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#114a30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0d3a25]"
              >
                <span>{t.reports.viewReportAction}</span>
              </Link>
            ) : experiment.latestRunId ? (
              <Link
                to={`/runs/${experiment.latestRunId}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0d5c57] bg-white px-3.5 py-2 text-sm font-semibold text-[#0d5c57] hover:bg-[#e6f2f0]"
              >
                <span>{t.reports.viewStatusAction}</span>
              </Link>
            ) : null}
            <Link
              to={`/experiments/${id}/explanations`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d5c57] px-4 py-2 text-sm font-semibold text-white hover:bg-[#094642]"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>{t.experiments.details.manageExplanations}</span>
            </Link>
            <Link
              to={`/experiments/${id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c9c4b8] bg-white px-3.5 py-2 text-sm font-medium text-[#142326] hover:bg-[#f6f5f0]"
            >
              <FileEdit className="h-4 w-4 text-[#44575a]" aria-hidden="true" />
              <span>{t.experiments.details.editSetup}</span>
            </Link>
            <button
              type="button"
              onClick={() => setConfirmMode('copy')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c9c4b8] bg-white px-3.5 py-2 text-sm font-medium text-[#142326] hover:bg-[#f6f5f0]"
            >
              <Copy className="h-4 w-4 text-[#44575a]" aria-hidden="true" />
              <span>{t.experiments.details.copyExperiment}</span>
            </button>
            <button
              type="button"
              disabled={!canDelete}
              title={!canDelete ? t.experiments.details.deleteDisabledHint : undefined}
              onClick={() => setConfirmMode('delete')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e8b8b5] bg-white px-3.5 py-2 text-sm font-medium text-[#b3322c] hover:bg-[#fdeceb] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.experiments.details.deleteExperiment}</span>
            </button>
          </div>
        ) : null}
      </div>

      {actionError ? <AlertBanner variant="error">{actionError}</AlertBanner> : null}

      {state.status === 'error' ? (
        <AlertBanner
          variant="error"
          title={t.experiments.details.loadError}
          action={
            <button
              type="button"
              onClick={loadDetails}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d69894] bg-white px-3 py-1.5 text-xs font-semibold text-[#7a1f1b]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.dashboard.retry}</span>
            </button>
          }
        >
          <p>{state.error}</p>
        </AlertBanner>
      ) : null}

      {state.status === 'loading' ? (
        <div className="grid gap-6 lg:grid-cols-12" role="status" aria-label="Loading details">
          <Skeleton className="h-64 rounded-2xl lg:col-span-7" />
          <Skeleton className="h-64 rounded-2xl lg:col-span-5" />
        </div>
      ) : experiment ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="space-y-6 rounded-2xl border border-[#e2dfd6] bg-white p-6 lg:col-span-7">
            <div className="space-y-2">
              <h2 className="text-base font-semibold text-[#142326]">
                {t.experiments.fields.description}
              </h2>
              <p className="text-sm leading-relaxed text-[#44575a] whitespace-pre-line">
                {experiment.description}
              </p>
            </div>

            <div className="space-y-2 border-t border-[#e2dfd6] pt-5">
              <h2 className="text-base font-semibold text-[#142326]">
                {t.experiments.details.objectivesHeading}
              </h2>
              <ul className="list-disc space-y-1.5 ps-5 text-sm text-[#142326]">
                {experiment.learningObjectives.map((objective, idx) => (
                  <li key={`${objective}-${idx}`}>{objective}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2 border-t border-[#e2dfd6] pt-5">
              <h2 className="text-base font-semibold text-[#142326]">
                {t.experiments.details.prerequisitesHeading}
              </h2>
              {experiment.prerequisites.length > 0 ? (
                <ul className="list-disc space-y-1.5 ps-5 text-sm text-[#44575a]">
                  {experiment.prerequisites.map((prereq, idx) => (
                    <li key={`${prereq}-${idx}`}>{prereq}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[#5f7174]">{t.experiments.details.noPrerequisites}</p>
              )}
            </div>
          </section>

          <div className="space-y-6 lg:col-span-5">
            <section
              aria-labelledby="details-explanations-heading"
              className="rounded-2xl border border-[#e2dfd6] bg-white p-6"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#e2dfd6] pb-3.5">
                <h2
                  id="details-explanations-heading"
                  className="text-base font-semibold text-[#142326]"
                >
                  {t.experiments.details.explanationsHeading} ({state.explanations.length})
                </h2>
                <Link
                  to={`/experiments/${id}/explanations`}
                  className="text-xs font-semibold text-[#0d5c57] hover:underline"
                >
                  {t.experiments.details.manageExplanations}
                </Link>
              </div>

              {state.explanations.length === 0 ? (
                <div className="mt-4 space-y-3 rounded-xl bg-[#f6f5f0] p-4">
                  <p className="text-sm font-semibold text-[#142326]">
                    {t.experiments.details.emptyExplanationsTitle}
                  </p>
                  <p className="text-xs leading-relaxed text-[#44575a]">
                    {t.experiments.details.emptyExplanationsBody}
                  </p>
                  <Link
                    to={`/experiments/${id}/explanations`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d5c57] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#094642]"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.experiments.details.addFirstExplanation}</span>
                  </Link>
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-[#e2dfd6]">
                  {state.explanations.map((item) => (
                    <li key={item.id} className="py-3 first:pt-1 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-[#142326]">
                          {item.title}
                        </p>
                        <span className="shrink-0 rounded-full bg-[#eeece4] px-2 py-0.5 text-[11px] font-medium text-[#354649] tabular-nums">
                          {t.experiments.details.versionBadge.replace(
                            '{version}',
                            String(item.version)
                          )}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#44575a]">
                        {item.content}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="details-learners-heading"
              className="rounded-2xl border border-[#e2dfd6] bg-white p-6"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#e2dfd6] pb-3.5">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#0d5c57]" aria-hidden="true" />
                  <h2
                    id="details-learners-heading"
                    className="text-base font-semibold text-[#142326]"
                  >
                    {t.experiments.details.learnersHeading}
                  </h2>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <p className="text-sm text-[#44575a]">
                  {experiment.selectedLearners.length > 0
                    ? t.experiments.details.learnersCount.replace(
                        '{count}',
                        String(experiment.selectedLearners.length)
                      )
                    : t.experiments.details.learnersEmpty}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/experiments/${id}/learners`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#c9c4b8] bg-[#f6f5f0] px-3.5 py-2 text-xs font-semibold text-[#142326] hover:bg-[#eeece4]"
                  >
                    <span>{t.experiments.details.selectLearners}</span>
                  </Link>
                  <Link
                    to={`/experiments/${id}/review`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d5c57] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#094642]"
                  >
                    <span>{t.experiments.details.reviewExperiment}</span>
                  </Link>
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmMode === 'copy'}
        title={t.experiments.details.copyConfirmTitle}
        description={t.experiments.details.copyConfirmBody}
        confirmLabel={busy ? t.experiments.details.copying : t.experiments.details.copyExperiment}
        cancelLabel={t.experiments.cancel}
        busy={busy}
        onConfirm={handleCopyConfirm}
        onCancel={() => setConfirmMode(null)}
      />

      <ConfirmDialog
        open={confirmMode === 'delete'}
        title={t.experiments.details.deleteConfirmTitle}
        description={t.experiments.details.deleteConfirmBody}
        confirmLabel={
          busy ? t.experiments.details.deleting : t.experiments.details.deleteExperiment
        }
        cancelLabel={t.experiments.cancel}
        destructive
        busy={busy}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmMode(null)}
      />
    </div>
  );
}
