import { useEffect, useRef, useState } from 'react';
import { Check, LoaderCircle, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { aiApi } from '../api/ai.api.js';
import { explanationsApi } from '../api/explanations.api.js';
import { mapApiErrorMessage } from '../api/client.js';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { GeneratedText } from '../components/v2/ContentLanguage.jsx';

export function Recommendations({ report }) {
  const { t } = useLocale();
  const feedback = useRef(null);
  const [guidanceByExp, setGuidanceByExp] = useState({});
  const [proposingExpId, setProposingExpId] = useState(null);
  const [proposalState, setProposalState] = useState(null); // { explanationId, explanationTitle, proposal }
  const [proposalError, setProposalError] = useState('');
  const [savingApproval, setSavingApproval] = useState(false);
  const [approvedSuccess, setApprovedSuccess] = useState('');

  useEffect(() => {
    if (proposalState || approvedSuccess || proposalError) feedback.current?.focus();
  }, [proposalState, approvedSuccess, proposalError]);

  async function handleRequestProposal(explanationId, explanationTitle) {
    setProposingExpId(explanationId);
    setProposalError('');
    setApprovedSuccess('');
    try {
      const proposal = await aiApi.improveExplanation({
        explanationId,
        instruction: guidanceByExp[explanationId] ?? '',
      });
      setProposalState({
        explanationId,
        explanationTitle,
        proposal,
      });
    } catch (error) {
      setProposalError(mapApiErrorMessage(error, t));
    } finally {
      setProposingExpId(null);
    }
  }

  async function handleApproveAndSave() {
    if (!proposalState || savingApproval) return;
    setSavingApproval(true);
    setProposalError('');
    try {
      await explanationsApi.update(proposalState.explanationId, {
        title: proposalState.proposal.title,
        content: proposalState.proposal.content,
        examples: proposalState.proposal.examples ?? [],
        analogies: proposalState.proposal.analogies ?? [],
      });
      setProposalState(null);
      setApprovedSuccess(t.reports.recommendations.approvedSaved);
    } catch (error) {
      setProposalError(mapApiErrorMessage(error, t));
    } finally {
      setSavingApproval(false);
    }
  }

  const priorityLabel = (priority) => {
    if (priority === 'high') return t.reports.recommendations.priorityHigh;
    if (priority === 'low') return t.reports.recommendations.priorityLow;
    return t.reports.recommendations.priorityMedium;
  };
  const recommendations = report.recommendations ?? [];

  return (
      <div className="recommendations-reference-page">
        <div tabIndex={-1} ref={feedback} className="proposal-feedback">
        {proposalError ? <AlertBanner variant="error">{proposalError}</AlertBanner> : null}

        {approvedSuccess ? (
          <AlertBanner variant="success">
            <p>{approvedSuccess}</p>
            <div className="mt-2">
              <Link
                to={`/experiments/${report.experimentId}/review`}
                className="inline-flex items-center rounded-lg bg-[#0d5c57] px-3 py-1.5 text-xs font-semibold text-white"
              >
                {t.reports.recommendations.rerunLink}
              </Link>
            </div>
          </AlertBanner>
        ) : null}

        {/* Transient AI proposal preview — requires explicit teacher approval before saving */}
        {proposalState ? (
          <section
            aria-label={t.reports.recommendations.proposalPreviewTitle}
            className="space-y-4 rounded-2xl border-2 border-[#0d5c57] bg-[#f4faf9] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[#0b4743]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{t.reports.recommendations.proposalPreviewTitle}</span>
              </h3>
              <span className="text-xs font-medium text-[#355654]">
                {proposalState.explanationTitle}
              </span>
            </div>

            <AlertBanner variant="info">{t.reports.recommendations.proposalNotice}</AlertBanner>

            <div className="space-y-3 rounded-xl border border-[#d4e4e2] bg-white p-4">
              <p className="text-sm font-semibold text-[#142326]">
                {proposalState.proposal.title}
              </p>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[#2c3e41]">
                {proposalState.proposal.content}
              </p>
              {proposalState.proposal.examples?.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold text-[#44575a]">
                    {t.explanations.fields.examples}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 ps-4 text-xs text-[#2c3e41]">
                    {proposalState.proposal.examples.map((ex, idx) => (
                      <li key={idx}>{ex}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {proposalState.proposal.analogies?.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold text-[#44575a]">
                    {t.explanations.fields.analogies}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 ps-4 text-xs text-[#2c3e41]">
                    {proposalState.proposal.analogies.map((an, idx) => (
                      <li key={idx}>{an}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={savingApproval}
                onClick={handleApproveAndSave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0d5c57] px-4 py-2 text-sm font-semibold text-white hover:bg-[#094743] disabled:opacity-60"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>
                  {savingApproval
                    ? t.reports.recommendations.savingApproval
                    : t.reports.recommendations.approveAndSave}
                </span>
              </button>
              <button
                type="button"
                disabled={savingApproval}
                onClick={() => setProposalState(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#c9c4b8] bg-white px-4 py-2 text-sm font-medium text-[#2c3e41] hover:bg-[#f6f5f0]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>{t.reports.recommendations.discardProposal}</span>
              </button>
            </div>
          </section>
        ) : null}

        </div>
        {/* Persisted recommendations list */}
        <div className="recommendations-reference-grid">
          {recommendations.map((rec, idx) => (
            <article
              key={`${rec.explanationId ?? 'general'}-${idx}`}
              className="recommendation-reference-card"
            >
              <span className="recommendation-number">{String(idx + 1).padStart(2, '0')}</span>
              <div className="recommendation-card-heading">
                {rec.explanationTitle ? <p>{rec.explanationTitle}</p> : null}
                <h2 dir="auto"><GeneratedText text={rec.title} /></h2>
                <span>
                  {priorityLabel(rec.priority)}
                </span>
              </div>

              <p className="recommendation-action" dir="auto"><GeneratedText text={rec.action} /></p>
              <p className="recommendation-rationale" dir="auto"><GeneratedText text={rec.rationale} /></p>

              {rec.targetLearnerProfiles?.length > 0 ? (
                <p className="recommendation-target">
                  <span className="font-semibold">{t.reports.recommendations.targetProfiles}:</span>{' '}
                  {rec.targetLearnerProfiles.join(', ')}
                </p>
              ) : null}

              {rec.explanationId ? (
                <details className="recommendation-review-details" open={recommendations.length === 1}>
                  <summary>{t.reports.recommendations.reviewSuggestion}</summary>
                  <div className="recommendation-review-tools">
                  <label>
                    {t.reports.recommendations.guidanceLabel}
                    <input
                      type="text"
                      value={guidanceByExp[rec.explanationId] ?? ''}
                      onChange={(e) =>
                        setGuidanceByExp((prev) => ({
                          ...prev,
                          [rec.explanationId]: e.target.value,
                        }))
                      }
                      placeholder={t.reports.recommendations.guidancePlaceholder}
                      className="recommendation-guidance-input"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={Boolean(proposingExpId || proposalState || savingApproval)}
                    onClick={() =>
                      handleRequestProposal(rec.explanationId, rec.explanationTitle)
                    }
                    className="recommendation-proposal-button"
                  >
                    {proposingExpId === rec.explanationId ? <LoaderCircle className="ai-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
                    <span>
                      {proposingExpId === rec.explanationId
                        ? t.reports.recommendations.requestingProposal
                        : t.reports.recommendations.requestProposal}
                    </span>
                  </button>
                  </div>
                </details>
              ) : null}
            </article>
          ))}
        </div>
        {recommendations.length === 0 ? <AlertBanner variant="info">{t.reports.recommendations.noRecommendations}</AlertBanner> : null}
      </div>
  );
}
