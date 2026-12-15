import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { experimentsApi } from '../api/experiments.api.js';
import { ApiError, mapApiErrorMessage } from '../api/client.js';
import { ExperimentForm } from '../components/ExperimentForm.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { exampleExperimentValues } from '../demo/demoData.js';
import { isDemoActive } from '../demo/demoMode.js';

export function CreateExperimentPage() {
  const { t, locale } = useLocale();
  const isDemo = isDemoActive();
  const navigate = useNavigate();

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  async function handleCreate(payload, { intent } = {}) {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});
    try {
      const created = await experimentsApi.create(payload);
      navigate(intent === 'next'
        ? `/experiments/${created.id}/explanations`
        : `/experiments/${created.id}`, {
        replace: true,
        state: { created: true },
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

      <div className="concept-form-container">
        <ExperimentForm
          submitLabel={t.experiments.createSubmit}
          submittingLabel={t.experiments.createSubmitting}
          submitting={submitting}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          onSubmit={handleCreate}
          conceptStep
          // Guided demo: the step arrives already filled; the visitor only presses Next.
          initialValues={isDemo ? exampleExperimentValues(locale) : undefined}
          fillExamples={exampleExperimentValues(locale)}
        />
      </div>
    </div>
  );
}
