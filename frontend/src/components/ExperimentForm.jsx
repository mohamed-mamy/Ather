import { memo, useCallback, useRef, useState } from 'react';
import { Wand2 } from 'lucide-react';
import { AlertBanner } from './AlertBanner.jsx';
import { FormField } from './FormField.jsx';
import { StringListField } from './StringListField.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';

const TEXT_FIELDS = ['title', 'subject', 'educationLevel', 'concept', 'description'];

export function ExperimentForm({
  initialValues,
  submitLabel,
  submittingLabel,
  submitting = false,
  serverError = '',
  serverFieldErrors = {},
  onSubmit,
  onCancel,
  conceptStep = false,
  fillExamples,
}) {
  const { t } = useLocale();
  const [filled, setFilled] = useState(null);
  const [values, setValues] = useState(() => ({
    title: initialValues?.title ?? '',
    subject: initialValues?.subject ?? '',
    educationLevel: initialValues?.educationLevel ?? '',
    concept: initialValues?.concept ?? '',
    description: initialValues?.description ?? '',
    learningObjectives:
      initialValues?.learningObjectives?.length > 0 ? [...initialValues.learningObjectives] : [''],
    prerequisites: initialValues?.prerequisites ? [...initialValues.prerequisites] : [],
  }));
  const [clientErrors, setClientErrors] = useState({});
  const fieldRefs = useRef({});

  const mergedErrors = { ...serverFieldErrors, ...clientErrors };

  function handleTextChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (clientErrors[name]) {
      setClientErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  function handleObjectivesChange(nextItems) {
    setValues((prev) => ({ ...prev, learningObjectives: nextItems }));
    if (clientErrors.learningObjectives) {
      setClientErrors((prev) => {
        const next = { ...prev };
        delete next.learningObjectives;
        return next;
      });
    }
  }

  function handlePrerequisitesChange(nextItems) {
    setValues((prev) => ({ ...prev, prerequisites: nextItems }));
    if (clientErrors.prerequisites) {
      setClientErrors((prev) => {
        const next = { ...prev };
        delete next.prerequisites;
        return next;
      });
    }
  }

  // Small per-field button that fills one field with an example value.
  // Stable callback + memoised button: typing in a field does not re-render the seven buttons.
  const fillField = useCallback((key) => {
    const example = fillExamples?.[key];
    if (example === undefined) return;
    setValues((prev) => ({ ...prev, [key]: Array.isArray(example) ? [...example] : example }));
    setClientErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFilled({ key, at: Date.now() });
  }, [fillExamples]);

  function fillButton(key, label) {
    if (!conceptStep || !fillExamples || fillExamples[key] === undefined) return null;
    return (
      <FillButton
        fieldKey={key}
        onFill={fillField}
        disabled={submitting}
        text={t.experiments.fill}
        description={`${t.experiments.fillAria} ${label}`}
      />
    );
  }

  const flashClass = (key) => (filled?.key === key ? ' ath-just-filled' : '');

  function focusFirstInvalid(errorsObj) {
    for (const key of TEXT_FIELDS) {
      if (errorsObj[key] && fieldRefs.current[key]) {
        fieldRefs.current[key].focus();
        return;
      }
    }
    if (errorsObj.learningObjectives) {
      document.getElementById('experiment-objectives-0')?.focus();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const errors = {};
    for (const key of TEXT_FIELDS) {
      if (!values[key].trim()) {
        errors[key] = t.errors.requiredField;
      }
    }

    const cleanedObjectives = values.learningObjectives
      .map((item) => item.trim())
      .filter(Boolean);
    if (cleanedObjectives.length === 0) {
      errors.learningObjectives = t.experiments.errors.objectivesRequired;
    }

    const cleanedPrerequisites = values.prerequisites
      .map((item) => item.trim())
      .filter(Boolean);

    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      focusFirstInvalid(errors);
      return;
    }

    setClientErrors({});
    await onSubmit({
      title: values.title.trim(),
      subject: values.subject.trim(),
      educationLevel: values.educationLevel.trim(),
      concept: values.concept.trim(),
      description: values.description.trim(),
      learningObjectives: cleanedObjectives,
      prerequisites: cleanedPrerequisites,
    }, { intent: event.nativeEvent.submitter?.value ?? 'save' });
  }

  const errorKeys = [...TEXT_FIELDS, 'learningObjectives', 'prerequisites'].filter(
    (key) => mergedErrors[key]
  );

  return (
    <form onSubmit={handleSubmit} noValidate className={conceptStep ? 'concept-form' : 'space-y-6'}>
      {serverError ? (
        <div className={conceptStep ? 'concept-form-alert' : ''}>
          <AlertBanner variant="error" title={serverError}>
            {errorKeys.length > 0 ? (
              <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs">
                {errorKeys.map((key) => (
                  <li key={key}>
                    {t.experiments.fields[key]}: {mergedErrors[key]}
                  </li>
                ))}
              </ul>
            ) : null}
          </AlertBanner>
        </div>
      ) : errorKeys.length > 0 ? (
        <div className={conceptStep ? 'concept-form-alert' : ''}>
          <AlertBanner variant="error" title={t.errors.summaryHeading}>
            <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs">
              {errorKeys.map((key) => (
                <li key={key}>
                  {t.experiments.fields[key]}: {mergedErrors[key]}
                </li>
              ))}
            </ul>
          </AlertBanner>
        </div>
      ) : null}

      <FormField
        ref={(el) => (fieldRefs.current.title = el)}
        id="experiment-title"
        name="title"
        label={t.experiments.fields.title}
        className={(conceptStep ? 'concept-title-field' : '') + flashClass('title')}
        labelAction={fillButton('title', t.experiments.fields.title)}
        placeholder={conceptStep ? t.experiments.placeholders.title : undefined}
        value={values.title}
        onChange={handleTextChange}
        error={mergedErrors.title}
        required
        disabled={submitting}
      />

      <div className={`grid gap-4 sm:grid-cols-2 ${conceptStep ? 'concept-subject-level' : ''}`}>
        <FormField
          ref={(el) => (fieldRefs.current.subject = el)}
          id="experiment-subject"
          name="subject"
          label={t.experiments.fields.subject}
          className={(conceptStep ? 'concept-subject-field' : '') + flashClass('subject')}
          labelAction={fillButton('subject', t.experiments.fields.subject)}
          placeholder={conceptStep ? t.experiments.placeholders.subject : undefined}
          value={values.subject}
          onChange={handleTextChange}
          error={mergedErrors.subject}
          required
          disabled={submitting}
        />

        <FormField
          ref={(el) => (fieldRefs.current.educationLevel = el)}
          id="experiment-educationLevel"
          name="educationLevel"
          label={t.experiments.fields.educationLevel}
          className={(conceptStep ? 'concept-level-field' : '') + flashClass('educationLevel')}
          labelAction={fillButton('educationLevel', t.experiments.fields.educationLevel)}
          placeholder={conceptStep ? t.experiments.placeholders.educationLevel : undefined}
          value={values.educationLevel}
          onChange={handleTextChange}
          error={mergedErrors.educationLevel}
          required
          disabled={submitting}
        />
      </div>

      <FormField
        ref={(el) => (fieldRefs.current.concept = el)}
        id="experiment-concept"
        name="concept"
        label={t.experiments.fields.concept}
        className={(conceptStep ? 'concept-topic-field' : '') + flashClass('concept')}
        labelAction={fillButton('concept', t.experiments.fields.concept)}
        placeholder={conceptStep ? t.experiments.placeholders.concept : undefined}
        value={values.concept}
        onChange={handleTextChange}
        error={mergedErrors.concept}
        required
        disabled={submitting}
      />

      <StringListField
        idPrefix="experiment-objectives"
        label={conceptStep ? t.experiments.fields.learningObjective : t.experiments.fields.learningObjectives}
        items={values.learningObjectives}
        onChange={handleObjectivesChange}
        addLabel={t.experiments.addObjective}
        removeLabel={t.experiments.removeItem}
        itemPlaceholder={t.experiments.objectivePlaceholder}
        required
        minItems={1}
        disabled={submitting}
        error={mergedErrors.learningObjectives}
        multiline={conceptStep}
        className={(conceptStep ? 'concept-objectives' : '') + flashClass('learningObjectives')}
        labelAction={fillButton('learningObjectives', t.experiments.fields.learningObjectives)}
      />

      <div className={`space-y-1.5 ${conceptStep ? 'concept-description-field' : ''}${flashClass('description')}`}>
        <div className={conceptStep && fillExamples ? 'ath-label-row' : undefined}>
          <label htmlFor="experiment-description" className="block text-sm font-medium text-[#142326]">
            {t.experiments.fields.description}
            <span className="ms-1 text-[#b3322c]" aria-hidden="true">*</span>
          </label>
          {fillButton('description', t.experiments.fields.description)}
        </div>
        <textarea
          ref={(el) => (fieldRefs.current.description = el)}
          id="experiment-description"
          name="description"
          rows={conceptStep ? 2 : 4}
          value={values.description}
          onChange={handleTextChange}
          required
          disabled={submitting}
          aria-invalid={Boolean(mergedErrors.description)}
          aria-describedby={mergedErrors.description ? 'experiment-description-error' : undefined}
          className={[
            'block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#142326] transition-colors',
            conceptStep ? 'concept-textarea' : '',
            'placeholder:text-[#5f7174] disabled:cursor-not-allowed disabled:bg-[#eeece4]',
            mergedErrors.description
              ? 'border-[#b3322c] focus:border-[#b3322c]'
              : 'border-[#c9c4b8] hover:border-[#8f8a7d] focus:border-[#0d5c57]',
          ].join(' ')}
        />
        {mergedErrors.description ? (
          <p id="experiment-description-error" role="alert" className="text-xs font-medium text-[#b3322c]">
            {mergedErrors.description}
          </p>
        ) : null}
      </div>

      {conceptStep ? <details className="concept-prerequisites">
        <summary>{t.experiments.fields.prerequisites}</summary>
        <StringListField
          idPrefix="experiment-prerequisites"
          label={t.experiments.fields.prerequisites}
          hint={t.experiments.prerequisitesHint}
          items={values.prerequisites}
          onChange={handlePrerequisitesChange}
          addLabel={t.experiments.addPrerequisite}
          removeLabel={t.experiments.removeItem}
          itemPlaceholder={t.experiments.prerequisitePlaceholder}
          minItems={0}
          disabled={submitting}
          error={mergedErrors.prerequisites}
          labelAction={fillButton('prerequisites', t.experiments.fields.prerequisites)}
          className={flashClass('prerequisites')}
        />
      </details> : <StringListField
        idPrefix="experiment-prerequisites"
        label={t.experiments.fields.prerequisites}
        hint={t.experiments.prerequisitesHint}
        items={values.prerequisites}
        onChange={handlePrerequisitesChange}
        addLabel={t.experiments.addPrerequisite}
        removeLabel={t.experiments.removeItem}
        itemPlaceholder={t.experiments.prerequisitePlaceholder}
        minItems={0}
        disabled={submitting}
        error={mergedErrors.prerequisites}
      />}

      <div className={conceptStep ? 'concept-form-actions' : 'flex flex-wrap items-center justify-end gap-3 border-t border-[#e2dfd6] pt-5'}>
        {onCancel ? (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg border border-[#c9c4b8] bg-white px-4 py-2.5 text-sm font-medium text-[#142326] hover:bg-[#f6f5f0] disabled:opacity-60"
          >
            {t.experiments.cancel}
          </button>
        ) : null}
        {conceptStep ? (
          <>
            <button type="submit" name="submitIntent" value="save" disabled={submitting} className="concept-save-draft">
              {t.experiments.saveDraft}
            </button>
            <button type="submit" name="submitIntent" value="next" disabled={submitting} className="concept-next-step">
              <span>{submitting ? submittingLabel : t.experiments.nextExplanations}</span>
              <span aria-hidden="true">→</span>
            </button>
          </>
        ) : (
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#0d5c57] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#094642] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? submittingLabel : submitLabel}
          </button>
        )}
      </div>
    </form>
  );
}

const FillButton = memo(function FillButton({ fieldKey, onFill, disabled, text, description }) {
  return (
    <button type="button" className="ath-fill-btn" onClick={() => onFill(fieldKey)} disabled={disabled} title={description}>
      <Wand2 aria-hidden="true" />
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{description}</span>
    </button>
  );
});
