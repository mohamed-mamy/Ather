import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, LoaderCircle, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { experimentsApi } from '../api/experiments.api.js';
import { ApiError, mapApiErrorMessage } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { ExperimentForm } from '../components/ExperimentForm.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { getExperimentTemplates } from '../data/experimentTemplates.js';
import { fmt } from '../i18n/v2.messages.js';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { useUnsavedChangesGuard } from '../utils/useUnsavedChangesGuard.js';
import { clearDraft, hasMeaningfulExperimentValues, readDraft, writeDraft } from '../utils/draftStorage.js';

const DRAFT_SCOPE = 'new-experiment';
const AUTOSAVE_DELAY_MS = 600;

export function CreateExperimentPage() {
  const { t, locale } = useLocale();
  const w = t.v2.wizard;
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const templates = useMemo(() => getExperimentTemplates(locale), [locale]);

  // Restore this account's draft (never another account's: keys are scoped by account id).
  const [restored] = useState(() => readDraft(userId, DRAFT_SCOPE));
  const [formSeed, setFormSeed] = useState(() => ({ key: 0, values: restored?.values, templateId: restored?.templateId ?? null }));
  const [restoredNotice, setRestoredNotice] = useState(Boolean(restored));
  const [templateNotice, setTemplateNotice] = useState(false);
  const [draftStatus, setDraftStatus] = useState(restored ? 'saved' : 'idle'); // idle | saving | saved
  const [dirty, setDirty] = useState(false);
  const [pendingTemplate, setPendingTemplate] = useState(null);
  const latestValues = useRef(restored?.values ?? null);
  const saveTimer = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  useUnsavedChangesGuard(dirty && !submitting, w.leaveWarning);
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const handleValuesChange = useCallback((values) => {
    latestValues.current = values;
    const meaningful = hasMeaningfulExperimentValues(values);
    setDirty(meaningful);
    if (!userId) return;
    clearTimeout(saveTimer.current);
    if (!meaningful) {
      clearDraft(userId, DRAFT_SCOPE);
      setDraftStatus('idle');
      return;
    }
    setDraftStatus('saving');
    saveTimer.current = setTimeout(() => {
      const saved = writeDraft(userId, DRAFT_SCOPE, { values, templateId: formSeed.templateId });
      setDraftStatus(saved ? 'saved' : 'idle');
    }, AUTOSAVE_DELAY_MS);
  }, [userId, formSeed.templateId]);

  function applyTemplate(template) {
    clearTimeout(saveTimer.current);
    setFormSeed((prev) => ({ key: prev.key + 1, values: template.values, templateId: template.id }));
    setRestoredNotice(false);
    setTemplateNotice(true);
    setPendingTemplate(null);
  }

  function requestTemplate(template) {
    if (hasMeaningfulExperimentValues(latestValues.current)) setPendingTemplate(template);
    else applyTemplate(template);
  }

  function discardDraft() {
    clearTimeout(saveTimer.current);
    clearDraft(userId, DRAFT_SCOPE);
    latestValues.current = null;
    setFormSeed((prev) => ({ key: prev.key + 1, values: undefined, templateId: null }));
    setRestoredNotice(false);
    setTemplateNotice(false);
    setDraftStatus('idle');
    setDirty(false);
  }

  async function handleCreate(payload, { intent } = {}) {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});
    try {
      const created = await experimentsApi.create(payload);
      clearTimeout(saveTimer.current);
      clearDraft(userId, DRAFT_SCOPE);
      setDirty(false);
      const template = templates.find((item) => item.id === formSeed.templateId);
      navigate(intent === 'next'
        ? `/experiments/${created.id}/explanations`
        : `/experiments/${created.id}`, {
        replace: true,
        state: { created: true, templateExplanation: template?.explanation ?? null },
      });
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        setServerFieldErrors(error.fields);
      }
      setServerError(mapApiErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  }

  const restoredTime = restored ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(restored.savedAt)) : '';

  return (
    <div className="concept-page">
      <nav className="concept-stepper" aria-label={t.experiments.stepProgress}>
        {t.experiments.steps.map((step, index) => (
          <div className={`concept-step${index === 0 ? ' is-current' : ''}`} key={step} aria-current={index === 0 ? 'step' : undefined}>
            <span className="concept-step-number">{index + 1}</span>
            <span className="concept-step-label">{step}</span>
          </div>
        ))}
      </nav>

      <div className="concept-heading">
        <h1>
          {t.experiments.createTitle}
        </h1>
        <p>{t.experiments.createSubtitle}</p>
      </div>

      <section className="ath-wizard-templates" aria-labelledby="wizard-templates-title">
        <div className="ath-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h2 className="ath-h3" id="wizard-templates-title">{w.templates}</h2>
            <p className="ath-small">{w.templatesHelp}</p>
          </div>
          <span className="ath-draft-status" role="status" aria-live="polite">
            {draftStatus === 'saving' ? <><LoaderCircle aria-hidden="true" className="ai-spin" />{w.draftSaving}</> : null}
            {draftStatus === 'saved' ? <><CheckCircle2 aria-hidden="true" />{w.draftSaved}</> : null}
          </span>
        </div>
        <div className="ath-templates" style={{ marginTop: 10 }}>
          {templates.map((template) => (
            <button
              type="button"
              key={template.id}
              className="ath-template"
              onClick={() => requestTemplate(template)}
              aria-pressed={formSeed.templateId === template.id}
              disabled={submitting}
            >
              <strong>{template.label}</strong>
              <span>{template.summary}</span>
              <em>{w.useTemplate}</em>
            </button>
          ))}
        </div>
        {restoredNotice ? (
          <p className="ath-notice ath-notice--gold ath-notice--split" role="status" style={{ marginTop: 12 }}>
            <span>{fmt(w.draftRestored, { time: restoredTime })}</span>
            <button type="button" className="ath-btn ath-btn--ghost ath-btn--sm" onClick={discardDraft}>
              <RotateCcw aria-hidden="true" />{w.discardDraft}
            </button>
          </p>
        ) : null}
        {templateNotice ? (
          <p className="ath-notice ath-notice--good ath-notice--split" role="status" style={{ marginTop: 12 }}>
            <span>{w.templateApplied}</span>
            <button type="button" className="ath-btn ath-btn--ghost ath-btn--sm" onClick={discardDraft}>
              <RotateCcw aria-hidden="true" />{w.blank}
            </button>
          </p>
        ) : null}
      </section>

      <div className="concept-form-container">
        <ExperimentForm
          key={formSeed.key}
          initialValues={formSeed.values}
          submitLabel={t.experiments.createSubmit}
          submittingLabel={t.experiments.createSubmitting}
          submitting={submitting}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          onSubmit={handleCreate}
          onValuesChange={handleValuesChange}
          fieldHelp={w.help}
          conceptStep
        />
      </div>

      <ConfirmDialog
        open={Boolean(pendingTemplate)}
        title={w.replaceTitle}
        description={w.replaceDescription}
        confirmLabel={w.useTemplate}
        cancelLabel={t.v2.common.cancel}
        closeLabel={t.v2.common.close}
        onConfirm={() => applyTemplate(pendingTemplate)}
        onCancel={() => setPendingTemplate(null)}
      />
    </div>
  );
}
