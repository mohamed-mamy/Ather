import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Cog,
  Copy,
  FilePlus2,
  FlaskConical,
  Lightbulb,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { aiApi } from '../api/ai.api.js';
import { experimentsApi } from '../api/experiments.api.js';
import { explanationsApi } from '../api/explanations.api.js';
import { ApiError, mapApiErrorMessage } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { ExperimentStepNav } from '../components/ExperimentStepNav.jsx';
import { FormField } from '../components/FormField.jsx';
import { Skeleton } from '../components/Skeleton.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { StringListField } from '../components/StringListField.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { NotFoundPage } from './NotFoundPage.jsx';
import { useUnsavedChangesGuard } from '../utils/useUnsavedChangesGuard.js';

const PRE_RUN_STATUSES = ['Draft', 'Ready'];
const ACTIVE_RUN_STATUSES = ['Initializing', 'Simulating', 'Assessing', 'Analyzing'];

function emptyDraft(nextSequence = 0) {
  return {
    title: '',
    content: '',
    examples: [],
    analogies: [],
    teachingMethod: '',
    sequence: nextSequence,
  };
}

function toEditorDraft(item) {
  return {
    title: item.title ?? '',
    content: item.content ?? '',
    examples: Array.isArray(item.examples) ? [...item.examples] : [],
    analogies: Array.isArray(item.analogies) ? [...item.analogies] : [],
    teachingMethod: item.teachingMethod ?? '',
    sequence: typeof item.sequence === 'number' ? item.sequence : 0,
  };
}

export function ExplanationEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, dir } = useLocale();
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const [loadStatus, setLoadStatus] = useState('loading'); // 'loading' | 'ready' | 'not_found' | 'error'
  const [loadError, setLoadError] = useState('');
  const [experiment, setExperiment] = useState(null);
  const [explanations, setExplanations] = useState([]);

  // selectedId === 'new' means creating a new unsaved explanation
  const [selectedId, setSelectedId] = useState('new');
  const [draft, setDraft] = useState(() => emptyDraft(0));
  const [aiLoading, setAiLoading] = useState(false);
  const [aiProposal, setAiProposal] = useState(null); // { mode: 'suggest' | 'improve', proposal }
  const [isDirty, setIsDirty] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [feedback, setFeedback] = useState(null); // { variant: 'success' | 'error', text: string }
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingSelectTarget, setPendingSelectTarget] = useState(null); // string | null
  useUnsavedChangesGuard(isDirty && !saving, t.v2.wizard.leaveWarning);

  const titleRef = useRef(null);
  const contentRef = useRef(null);
  const location = useLocation();
  // A template chosen in step 1 hands its starter explanation over through navigation state.
  const templateExplanationRef = useRef(location.state?.templateExplanation ?? null);

  const loadAll = useCallback(async () => {
    setLoadStatus('loading');
    setLoadError('');
    try {
      const [exp, listRes] = await Promise.all([
        experimentsApi.getById(id),
        explanationsApi.listByExperiment(id, {
          page: 1,
          limit: 100,
          sortBy: 'sequence',
          sortOrder: 'asc',
        }),
      ]);
      setExperiment(exp);
      setExplanations(listRes.items);

      if (listRes.items.length > 0) {
        setSelectedId(listRes.items[0].id);
        setDraft(toEditorDraft(listRes.items[0]));
      } else {
        setSelectedId('new');
        // Not cleared after use: StrictMode (dev) runs this load twice, and the template must
        // survive both. It only applies while the experiment still has no saved explanation.
        const template = templateExplanationRef.current;
        if (template) {
          setDraft({ ...emptyDraft(0), title: template.title ?? '', content: template.content ?? '', teachingMethod: template.teachingMethod ?? '' });
          setIsDirty(true);
          setFieldErrors({});
          setFeedback({ variant: 'success', text: t.v2.wizard.templateExplanationReady });
          setLoadStatus('ready');
          return;
        }
        setDraft(emptyDraft(0));
      }
      setIsDirty(false);
      setFieldErrors({});
      setLoadStatus('ready');
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
        setLoadStatus('not_found');
        return;
      }
      setLoadError(mapApiErrorMessage(error, t));
      setLoadStatus('error');
    }
  }, [id, t]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const activeExplanation =
    selectedId !== 'new' ? explanations.find((item) => item.id === selectedId) ?? null : null;

  const isExperimentRunning = experiment
    ? ACTIVE_RUN_STATUSES.includes(experiment.status)
    : false;
  const canDeleteExplanation =
    Boolean(activeExplanation) &&
    Boolean(experiment) &&
    PRE_RUN_STATUSES.includes(experiment.status) &&
    experiment.lastRunAt === null;

  function applySelection(targetId, list = explanations) {
    setFeedback(null);
    setFieldErrors({});
    setIsDirty(false);
    setSelectedId(targetId);

    if (targetId === 'new') {
      setDraft(emptyDraft(list.length));
    } else {
      const found = list.find((item) => item.id === targetId);
      setDraft(found ? toEditorDraft(found) : emptyDraft(list.length));
    }
  }

  function requestSelection(targetId) {
    if (targetId === selectedId) return;
    if (isDirty) {
      setPendingSelectTarget(targetId);
      return;
    }
    applySelection(targetId);
  }

  function handleAddExplanation() {
    if (!isDirty && selectedId !== 'new') {
      applySelection('new');
      return;
    }
    const addButton = document.getElementById('explanation-add-another');
    addButton?.form?.requestSubmit(addButton);
  }

  function updateField(name, value) {
    setDraft((prev) => ({ ...prev, [name]: value }));
    setIsDirty(true);
    setFeedback(null);
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    if (saving || isExperimentRunning) return;
    const intent = event.nativeEvent.submitter?.value ?? 'save';

    if (intent === 'add' && selectedId !== 'new' && !isDirty) {
      applySelection('new');
      return;
    }

    const errors = {};
    if (!draft.title.trim()) {
      errors.title = t.errors.requiredField;
    }
    if (!draft.content.trim()) {
      errors.content = t.errors.requiredField;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.title) titleRef.current?.focus();
      else if (errors.content) contentRef.current?.focus();
      return;
    }

    const payload = {
      title: draft.title.trim(),
      content: draft.content.trim(),
      examples: draft.examples.map((item) => item.trim()).filter(Boolean),
      analogies: draft.analogies.map((item) => item.trim()).filter(Boolean),
      teachingMethod: draft.teachingMethod.trim(),
      sequence: Math.max(0, Number.isFinite(Number(draft.sequence)) ? Math.floor(Number(draft.sequence)) : 0),
    };

    setSaving(true);
    setFieldErrors({});
    setFeedback(null);
    try {
      if (selectedId === 'new') {
        const created = await explanationsApi.create(id, payload);
        templateExplanationRef.current = null;
        const nextList = [...explanations, created].sort(
          (a, b) => a.sequence - b.sequence || a.createdAt.localeCompare(b.createdAt)
        );
        setExplanations(nextList);
        if (intent === 'add') {
          setSelectedId('new');
          setDraft(emptyDraft(nextList.length));
          setIsDirty(false);
          setFeedback({ variant: 'success', text: t.explanations.savedSuccess });
        } else {
          setSelectedId(created.id);
          setDraft(toEditorDraft(created));
          setIsDirty(false);
          setFeedback({ variant: 'success', text: t.explanations.savedSuccess });
        }
      } else {
        const updated = await explanationsApi.update(selectedId, payload);
        const nextList = explanations
          .map((item) => (item.id === updated.id ? updated : item))
          .sort((a, b) => a.sequence - b.sequence || a.createdAt.localeCompare(b.createdAt));
        setExplanations(nextList);
        if (intent === 'add') {
          setSelectedId('new');
          setDraft(emptyDraft(nextList.length));
        } else {
          setDraft(toEditorDraft(updated));
        }
        setIsDirty(false);
        setFeedback({ variant: 'success', text: t.explanations.savedSuccess });
      }
      if (intent === 'next') navigate(`/experiments/${id}/learners`);
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        setFieldErrors(error.fields);
      }
      setFeedback({ variant: 'error', text: mapApiErrorMessage(error, t) });
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate() {
    if (!activeExplanation || duplicating || isExperimentRunning) return;
    setDuplicating(true);
    setFeedback(null);
    try {
      const created = await explanationsApi.duplicate(activeExplanation.id);
      const nextList = [...explanations, created].sort(
        (a, b) => a.sequence - b.sequence || a.createdAt.localeCompare(b.createdAt)
      );
      setExplanations(nextList);
      setSelectedId(created.id);
      setDraft(toEditorDraft(created));
      setIsDirty(false);
      setFeedback({ variant: 'success', text: t.explanations.duplicatedSuccess });
    } catch (error) {
      setFeedback({ variant: 'error', text: mapApiErrorMessage(error, t) });
    } finally {
      setDuplicating(false);
    }
  }

  async function handleSuggestAlternative() {
    if (!experiment || aiLoading || isExperimentRunning) return;
    setAiLoading(true);
    setFeedback(null);
    try {
      const proposal = await aiApi.suggestExplanation({
        experimentId: id,
        learningObjectives: experiment.learningObjectives ?? [],
      });
      setAiProposal({ mode: 'suggest', proposal });
    } catch (error) {
      setFeedback({ variant: 'error', text: mapApiErrorMessage(error, t) });
    } finally {
      setAiLoading(false);
    }
  }

  async function handleProposeImprovement() {
    if (!activeExplanation || aiLoading || isExperimentRunning) return;
    setAiLoading(true);
    setFeedback(null);
    try {
      const proposal = await aiApi.improveExplanation({
        explanationId: activeExplanation.id,
      });
      setAiProposal({ mode: 'improve', proposal });
    } catch (error) {
      setFeedback({ variant: 'error', text: mapApiErrorMessage(error, t) });
    } finally {
      setAiLoading(false);
    }
  }

  function handleApproveProposalIntoEditor() {
    if (!aiProposal) return;
    if (aiProposal.mode === 'suggest') {
      setSelectedId('new');
      setDraft({
        title: aiProposal.proposal.title ?? '',
        content: aiProposal.proposal.content ?? '',
        examples: [...(aiProposal.proposal.examples ?? [])],
        analogies: [...(aiProposal.proposal.analogies ?? [])],
        teachingMethod: '',
        sequence: explanations.length,
      });
    } else {
      setDraft((prev) => ({
        ...prev,
        title: aiProposal.proposal.title ?? prev.title,
        content: aiProposal.proposal.content ?? prev.content,
        examples: [...(aiProposal.proposal.examples ?? [])],
        analogies: [...(aiProposal.proposal.analogies ?? [])],
      }));
    }
    setIsDirty(true);
    setAiProposal(null);
  }

  async function handleDeleteConfirm() {
    if (!activeExplanation || deleting) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await explanationsApi.remove(activeExplanation.id);
      const remaining = explanations.filter((item) => item.id !== activeExplanation.id);
      setExplanations(remaining);
      setDeleteDialogOpen(false);
      if (remaining.length > 0) {
        applySelection(remaining[0].id, remaining);
      } else {
        applySelection('new', []);
      }
      setFeedback({ variant: 'success', text: t.explanations.deletedSuccess });
    } catch (error) {
      setDeleteDialogOpen(false);
      setFeedback({ variant: 'error', text: mapApiErrorMessage(error, t) });
    } finally {
      setDeleting(false);
    }
  }

  if (loadStatus === 'not_found') {
    return <NotFoundPage />;
  }

  return (
    <div className="explanation-reference-grid">
      <aside className="explanation-reference-art" aria-hidden="true">
        <div className="explanation-orbit">
          <span className="explanation-orbit-ring explanation-orbit-ring-outer" />
          <span className="explanation-orbit-ring explanation-orbit-ring-middle" />
          <span className="explanation-orbit-ring explanation-orbit-ring-inner" />
          <svg className="explanation-orbit-lines" viewBox="0 0 500 590" fill="none">
            <path d="M158 142 C270 143 327 196 337 274" />
            <path d="M104 335 C220 335 273 312 313 306" />
            <path d="M179 506 C274 476 326 425 338 354" />
            <circle cx="158" cy="142" r="8" />
            <circle cx="104" cy="335" r="8" />
            <circle cx="179" cy="506" r="8" />
          </svg>
          <span className="explanation-orbit-node explanation-orbit-book"><BookOpen /></span>
          <span className="explanation-orbit-node explanation-orbit-flask"><FlaskConical /></span>
          <span className="explanation-orbit-node explanation-orbit-cog"><Cog /></span>
          <span className="explanation-orbit-core"><Lightbulb /></span>
        </div>
      </aside>
      <div className="explanation-reference-content">
      <ExperimentStepNav experimentId={id} activeStep={1} className="explanation-stepper" />
      <div className="explanation-reference-body">
      <div className="flex flex-col gap-4 border-b border-[#e2dfd6] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Link
            to={`/experiments/${id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0d5c57] hover:underline"
          >
            <BackIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.experiments.backToDetails}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-semibold text-[#142326] sm:text-3xl">
              {t.explanations.pageTitle}
            </h1>
            {experiment ? <StatusBadge status={experiment.status} /> : null}
          </div>

          {experiment ? (
            <p className="text-sm text-[#44575a]">
              {t.explanations.pageSubtitle}
            </p>
          ) : (
            <p className="text-sm text-[#44575a]">{t.explanations.pageSubtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExperimentRunning || aiLoading || !experiment}
            onClick={handleSuggestAlternative}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#0d5c57] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0d5c57] hover:bg-[#e6f2f0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>
              {aiLoading
                ? t.reports.recommendations.suggestingAlternative
                : t.reports.recommendations.suggestAlternative}
            </span>
          </button>
          {activeExplanation ? (
            <button
              type="button"
              disabled={isExperimentRunning || aiLoading}
              onClick={handleProposeImprovement}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c9c4b8] bg-white px-3.5 py-2.5 text-sm font-medium text-[#142326] hover:bg-[#f6f5f0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 text-[#0d5c57]" aria-hidden="true" />
              <span>{t.reports.recommendations.requestProposal}</span>
            </button>
          ) : null}
          <Link
            to={`/experiments/${id}/learners`}
            className="inline-flex items-center justify-center rounded-lg border border-[#c9c4b8] bg-white px-3.5 py-2.5 text-sm font-medium text-[#142326] hover:bg-[#f6f5f0]"
          >
            {t.experiments.details.selectLearners}
          </Link>
          <button
            type="button"
            disabled={isExperimentRunning}
            onClick={handleAddExplanation}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0d5c57] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#094642] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>{t.explanations.addNew}</span>
          </button>
        </div>
      </div>

      {aiProposal ? (
        <section
          aria-label={t.reports.recommendations.proposalPreviewTitle}
          className="space-y-3 rounded-2xl border-2 border-[#0d5c57] bg-[#f4faf9] p-5"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0b4743]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{t.reports.recommendations.proposalPreviewTitle}</span>
          </h2>
          <p className="text-xs text-[#315452]">{t.reports.recommendations.proposalNotice}</p>
          <div className="space-y-2 rounded-xl border border-[#d4e4e2] bg-white p-4">
            <p className="text-sm font-semibold text-[#142326]">{aiProposal.proposal.title}</p>
            <p className="whitespace-pre-line text-sm text-[#2c3e41]">
              {aiProposal.proposal.content}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleApproveProposalIntoEditor}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d5c57] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#094743]"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {aiProposal.mode === 'suggest'
                  ? t.reports.recommendations.approveAndAdd
                  : t.reports.recommendations.approveAndSave}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setAiProposal(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c9c4b8] bg-white px-3.5 py-2 text-xs font-medium text-[#2c3e41]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.reports.recommendations.discardProposal}</span>
            </button>
          </div>
        </section>
      ) : null}

      {loadStatus === 'error' ? (
        <AlertBanner
          variant="error"
          title={t.explanations.loadError}
          action={
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d69894] bg-white px-3 py-1.5 text-xs font-semibold text-[#7a1f1b]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.dashboard.retry}</span>
            </button>
          }
        >
          <p>{loadError}</p>
        </AlertBanner>
      ) : null}

      {loadStatus === 'loading' ? (
        <div className="grid gap-6 lg:grid-cols-12" role="status" aria-label="Loading explanations">
          <Skeleton className="h-80 rounded-2xl lg:col-span-4" />
          <Skeleton className="h-80 rounded-2xl lg:col-span-8" />
        </div>
      ) : loadStatus === 'ready' ? (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <aside
            aria-label={t.explanations.listHeading.replace('{count}', String(explanations.length))}
            className="rounded-2xl border border-[#e2dfd6] bg-white p-4 lg:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-[#e2dfd6] pb-3">
              <h2 className="text-sm font-semibold text-[#142326]">
                {t.explanations.listHeading.replace('{count}', String(explanations.length))}
              </h2>
            </div>

            {explanations.length === 0 && selectedId !== 'new' ? (
              <div className="mt-4 space-y-2 rounded-xl bg-[#f6f5f0] p-4">
                <p className="text-sm font-semibold text-[#142326]">
                  {t.explanations.emptyListTitle}
                </p>
                <p className="text-xs leading-relaxed text-[#44575a]">
                  {t.explanations.emptyListBody}
                </p>
              </div>
            ) : (
              <ul className="mt-3 space-y-1.5" role="tablist" aria-label={t.explanations.listHeading.replace('{count}', String(explanations.length))}>
                {explanations.map((item) => {
                  const isActive = selectedId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => requestSelection(item.id)}
                        className={[
                          'w-full rounded-xl border px-3.5 py-3 text-start transition-colors',
                          isActive
                            ? 'border-[#0d5c57] bg-[#e6f2f0] text-[#0b4743]'
                            : 'border-transparent bg-[#f6f5f0] text-[#142326] hover:border-[#c9c4b8]',
                        ].join(' ')}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">{item.title}</span>
                          <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-medium text-[#354649] tabular-nums">
                            {t.experiments.details.versionBadge.replace(
                              '{version}',
                              String(item.version)
                            )}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#44575a] tabular-nums">
                          {t.experiments.details.sequenceBadge.replace(
                            '{sequence}',
                            String(item.sequence)
                          )}
                        </p>
                      </button>
                    </li>
                  );
                })}

                {selectedId === 'new' ? (
                  <li>
                    <div role="tab" aria-selected="true" className="rounded-xl border border-[#0d5c57] bg-[#e6f2f0] px-3.5 py-3 text-start text-[#0b4743]">
                      <p className="text-sm font-semibold">
                        {draft.title.trim() || t.explanations.visualModelFallback}
                      </p>
                      <p className="mt-0.5 text-xs">{t.explanations.newDraftBadge}</p>
                    </div>
                  </li>
                ) : null}
              </ul>
            )}
          </aside>

          <section className="rounded-2xl border border-[#e2dfd6] bg-white p-6 sm:p-7 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2dfd6] pb-4">
              <div className="flex flex-wrap items-center gap-2">
                {activeExplanation ? (
                  <span className="rounded-full bg-[#eeece4] px-2.5 py-0.5 text-xs font-medium text-[#354649] tabular-nums">
                    {t.experiments.details.versionBadge.replace(
                      '{version}',
                      String(activeExplanation.version)
                    )}
                  </span>
                ) : (
                  <span className="rounded-full bg-[#e6f2f0] px-2.5 py-0.5 text-xs font-medium text-[#0b4743]">
                    {t.explanations.newDraftBadge}
                  </span>
                )}
                {isDirty ? (
                  <span className="rounded-full bg-[#fbf1e6] px-2.5 py-0.5 text-xs font-medium text-[#7a3f0e]">
                    {t.explanations.unsavedBadge}
                  </span>
                ) : null}
              </div>

              {activeExplanation ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={duplicating || isExperimentRunning}
                    onClick={handleDuplicate}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#c9c4b8] bg-white px-3 py-1.5 text-xs font-semibold text-[#142326] hover:bg-[#f6f5f0] disabled:opacity-50"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#44575a]" aria-hidden="true" />
                    <span>
                      {duplicating ? t.explanations.duplicating : t.explanations.duplicate}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!canDeleteExplanation || deleting}
                    title={!canDeleteExplanation ? t.explanations.deleteBlockedHint : undefined}
                    onClick={() => setDeleteDialogOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e8b8b5] bg-white px-3 py-1.5 text-xs font-semibold text-[#b3322c] hover:bg-[#fdeceb] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{deleting ? t.explanations.deleting : t.explanations.delete}</span>
                  </button>
                </div>
              ) : null}
            </div>

            {activeExplanation && !canDeleteExplanation ? (
              <p className="mt-3 text-xs text-[#44575a]">{t.explanations.deleteBlockedHint}</p>
            ) : null}

            <form onSubmit={handleSave} noValidate className="mt-5 space-y-5">
              {feedback ? (
                <AlertBanner variant={feedback.variant}>{feedback.text}</AlertBanner>
              ) : null}

              <FormField
                ref={titleRef}
                id="explanation-title"
                name="title"
                label={t.explanations.fields.title}
                value={draft.title}
                onChange={(e) => updateField('title', e.target.value)}
                placeholder={t.explanations.visualModelFallback}
                error={fieldErrors.title}
                required
                disabled={saving || isExperimentRunning}
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="explanation-content"
                  className="block text-sm font-medium text-[#142326]"
                >
                  {t.explanations.fields.content}
                  <span className="ms-1 text-[#b3322c]" aria-hidden="true">
                    *
                  </span>
                </label>
                <textarea
                  ref={contentRef}
                  id="explanation-content"
                  name="content"
                  rows={8}
                  maxLength={25000}
                  value={draft.content}
                  onChange={(e) => updateField('content', e.target.value)}
                  required
                  disabled={saving || isExperimentRunning}
                  aria-invalid={Boolean(fieldErrors.content)}
                  aria-describedby={fieldErrors.content ? 'explanation-content-error' : undefined}
                  className={[
                    'block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#142326] transition-colors',
                    'placeholder:text-[#5f7174] disabled:cursor-not-allowed disabled:bg-[#eeece4]',
                    fieldErrors.content
                      ? 'border-[#b3322c] focus:border-[#b3322c]'
                      : 'border-[#c9c4b8] hover:border-[#8f8a7d] focus:border-[#0d5c57]',
                  ].join(' ')}
                />
                <div className="explanation-content-count" aria-live="polite">
                  {draft.content.length}/25000
                </div>
                {fieldErrors.content ? (
                  <p
                    id="explanation-content-error"
                    role="alert"
                    className="text-xs font-medium text-[#b3322c]"
                  >
                    {fieldErrors.content}
                  </p>
                ) : null}
              </div>

              <details className="explanation-additional-fields">
                <summary>{t.explanations.moreDetails}</summary>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="explanation-teachingMethod"
                  name="teachingMethod"
                  label={t.explanations.fields.teachingMethod}
                  value={draft.teachingMethod}
                  onChange={(e) => updateField('teachingMethod', e.target.value)}
                  error={fieldErrors.teachingMethod}
                  disabled={saving || isExperimentRunning}
                />

                <FormField
                  id="explanation-sequence"
                  name="sequence"
                  type="number"
                  label={t.explanations.fields.sequence}
                  value={String(draft.sequence)}
                  onChange={(e) => updateField('sequence', Number(e.target.value))}
                  error={fieldErrors.sequence}
                  dir="ltr"
                  disabled={saving || isExperimentRunning}
                />
              </div>

              <StringListField
                idPrefix="explanation-examples"
                label={t.explanations.fields.examples}
                items={draft.examples}
                onChange={(next) => updateField('examples', next)}
                addLabel={t.explanations.addExample}
                removeLabel={t.experiments.removeItem}
                itemPlaceholder={t.explanations.examplePlaceholder}
                minItems={0}
                disabled={saving || isExperimentRunning}
                error={fieldErrors.examples}
              />

              <StringListField
                idPrefix="explanation-analogies"
                label={t.explanations.fields.analogies}
                items={draft.analogies}
                onChange={(next) => updateField('analogies', next)}
                addLabel={t.explanations.addAnalogy}
                removeLabel={t.experiments.removeItem}
                itemPlaceholder={t.explanations.analogyPlaceholder}
                minItems={0}
                disabled={saving || isExperimentRunning}
                error={fieldErrors.analogies}
              />
              <div className="explanation-editor-tools">
                <button type="button" disabled={isExperimentRunning || aiLoading || !experiment} onClick={handleSuggestAlternative}>
                  <Sparkles aria-hidden="true" />
                  <span>{aiLoading ? t.reports.recommendations.suggestingAlternative : t.reports.recommendations.suggestAlternative}</span>
                </button>
                {activeExplanation ? (
                  <>
                    <button type="button" disabled={isExperimentRunning || aiLoading} onClick={handleProposeImprovement}>
                      <Sparkles aria-hidden="true" /><span>{t.reports.recommendations.requestProposal}</span>
                    </button>
                    <button type="button" disabled={duplicating || isExperimentRunning} onClick={handleDuplicate}>
                      <Copy aria-hidden="true" /><span>{duplicating ? t.explanations.duplicating : t.explanations.duplicate}</span>
                    </button>
                    <button type="button" disabled={!canDeleteExplanation || deleting} onClick={() => setDeleteDialogOpen(true)}>
                      <Trash2 aria-hidden="true" /><span>{deleting ? t.explanations.deleting : t.explanations.delete}</span>
                    </button>
                  </>
                ) : null}
              </div>
              </details>

              <button
                type="submit"
                id="explanation-add-another"
                name="submitIntent"
                value="add"
                disabled={saving || isExperimentRunning}
                className="explanation-add-another"
              >
                <FilePlus2 aria-hidden="true" />
                <span>{t.explanations.addAnother}</span>
              </button>

              <div className="explanation-editor-actions">
                <button type="submit" name="submitIntent" value="save" disabled={saving || isExperimentRunning} className="explanation-save-draft">
                  <Save aria-hidden="true" />
                  <span>{saving ? t.explanations.saving : t.explanations.saveDraft}</span>
                </button>
                <button type="submit" name="submitIntent" value="next" disabled={saving || isExperimentRunning} className="explanation-next-step">
                  <span>{t.explanations.nextChooseLearners}</span>
                  <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteDialogOpen}
        title={t.explanations.deleteConfirmTitle}
        description={t.explanations.deleteConfirmBody}
        confirmLabel={deleting ? t.explanations.deleting : t.explanations.delete}
        cancelLabel={t.experiments.cancel}
        destructive
        busy={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteDialogOpen(false)}
      />

      <ConfirmDialog
        open={pendingSelectTarget !== null}
        title={t.explanations.unsavedSwitchTitle}
        description={t.explanations.unsavedSwitchBody}
        confirmLabel={t.explanations.discardAndContinue}
        cancelLabel={t.experiments.cancel}
        destructive
        onConfirm={() => {
          const target = pendingSelectTarget;
          setPendingSelectTarget(null);
          applySelection(target);
        }}
        onCancel={() => setPendingSelectTarget(null)}
      />
      </div>
      </div>
    </div>
  );
}
