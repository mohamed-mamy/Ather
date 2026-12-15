import { useState } from 'react';
import { Award, UserCheck } from 'lucide-react';
import { AlertBanner } from '../components/AlertBanner.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { GeneratedText } from '../components/v2/ContentLanguage.jsx';
import { AnimatedNumber } from '../components/v2/Motion.jsx';

export function LearnerAnalysis({ report, initialLearnerId }) {
  const { t } = useLocale();
  const [learnerId, selectLearner] = useState(initialLearnerId);
  const learners = report.learnerComparisons ?? [];
  const selectedLearner =
    learners.find((l) => l.learnerId === learnerId) ?? learners[0] ?? null;
  const averageOutcome = (key) => {
    const values = (selectedLearner?.outcomesByExplanation ?? []).map((outcome) => Number(outcome[key])).filter(Number.isFinite);
    return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
  };

  return (
    <>
      {!selectedLearner ? (
        <AlertBanner variant="info">{t.reports.learnerAnalysis.noLearners}</AlertBanner>
      ) : (
        <div className="learner-analysis-reference">
          <nav className="learner-report-selector" aria-label={t.reports.learnerAnalysis.selectLearnerLabel}>
              {learners.map((learner) => {
                const active = learner.learnerId === selectedLearner.learnerId;
                return (
                  <button
                    key={learner.learnerId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectLearner(learner.learnerId)}
                    className={`learner-report-selector-link${active ? ' is-active' : ''}`}
                  >
                    <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{learner.learnerName}</span>
                  </button>
                );
              })}
          </nav>

          <div className="learner-analysis-grid">
            <section className="learner-profile-reference-card">
              <header className="learner-profile-reference-heading">
                <span className="learner-profile-initial" aria-hidden="true">{selectedLearner.learnerName.slice(0, 1).toUpperCase()}</span>
                <div><h2 dir="auto">{selectedLearner.learnerName}</h2><p dir="auto">{selectedLearner.cognitiveProfile ? <GeneratedText text={selectedLearner.cognitiveProfile} /> : '—'}</p></div>
                <span className="learner-virtual-badge">{t.reports.learnerAnalysis.virtualLearner}</span>
              </header>
              <div className="learner-profile-scores">
                <article><span>{t.reports.learnerAnalysis.understandingScore}</span><strong>{averageOutcome('understandingLevel') !== null ? <AnimatedNumber value={averageOutcome('understandingLevel')} suffix="%" /> : '—'}</strong></article>
                <article><span>{t.reports.learnerAnalysis.applicationScore}</span><strong>{averageOutcome('applicationLevel') !== null ? <AnimatedNumber value={averageOutcome('applicationLevel')} suffix="%" /> : '—'}</strong></article>
              </div>
              <div className="learner-profile-insight">
                <h3>{t.reports.learnerAnalysis.profileInsight}</h3>
                <p dir="auto">{selectedLearner.differenceExplanation ? <GeneratedText text={selectedLearner.differenceExplanation} /> : '—'}</p>
              </div>
              {selectedLearner.bestExplanationTitle ? <p className="learner-best-result"><Award aria-hidden="true" />{t.reports.learnerAnalysis.bestExplanationForLearner}: <strong>{selectedLearner.bestExplanationTitle} · {selectedLearner.bestOverallScore}%</strong></p> : null}
            </section>

            <section className="learner-evidence-reference-card">
              <div className="learner-evidence-columns">
                <div><h3 className="is-understood">{t.reports.learnerAnalysis.understoodConcepts}</h3>
                  {(selectedLearner.understoodConcepts ?? []).length ? <ul>{selectedLearner.understoodConcepts.map((item, index) => <li key={`${item}-${index}`}><span aria-hidden="true">✓</span><span dir="auto"><GeneratedText text={item} /></span></li>)}</ul> : <p className="learner-evidence-empty">{t.reports.learnerAnalysis.noEvidence}</p>}
                </div>
                <div><h3 className="is-support">{t.reports.learnerAnalysis.needsSupport}</h3>
                  {(selectedLearner.misunderstoodConcepts ?? []).length || (selectedLearner.errorsMade ?? []).length ? <ul>{[...(selectedLearner.misunderstoodConcepts ?? []), ...(selectedLearner.errorsMade ?? [])].map((item, index) => <li key={`${item}-${index}`}><span aria-hidden="true">!</span><span dir="auto"><GeneratedText text={item} /></span></li>)}</ul> : <p className="learner-evidence-empty">{t.reports.learnerAnalysis.noEvidence}</p>}
                </div>
              </div>
              {selectedLearner.cognitiveProfile ? <div className="learner-learning-profile"><span>{t.reports.learnerAnalysis.learningProfile}</span><p dir="auto"><GeneratedText text={selectedLearner.cognitiveProfile} /></p></div> : null}
              <details className="learner-outcomes-details">
                <summary>{t.reports.learnerAnalysis.outcomesHeading}</summary>
                <div className="learner-outcomes-scroll"><table><thead><tr><th>{t.reports.metrics.explanation}</th><th>{t.reports.metrics.understanding}</th><th>{t.reports.metrics.application}</th><th>{t.reports.metrics.transfer}</th><th>{t.reports.metrics.overall}</th></tr></thead><tbody>{(selectedLearner.outcomesByExplanation ?? []).map((outcome) => <tr key={outcome.explanationId}><th>{outcome.explanationTitle}</th><td>{outcome.understandingLevel}%</td><td>{outcome.applicationLevel}%</td><td>{outcome.transferLevel}%</td><td>{outcome.overallScore}%</td></tr>)}</tbody></table></div>
              </details>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
