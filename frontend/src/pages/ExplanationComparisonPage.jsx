import { useState } from 'react';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { GeneratedText } from '../components/v2/ContentLanguage.jsx';
import { AnimatedNumber } from '../components/v2/Motion.jsx';

function Evidence({ title, items }) {
  if (!items?.length) return null;
  return <div><h4>{title}</h4><ul>{items.map((item, i) => <li key={i} dir="auto"><GeneratedText text={item} /></li>)}</ul></div>;
}

export function ExplanationComparison({ report, expanded, findings }) {
  const { t } = useLocale();
  const labels = t.reports;
  const detail = labels.explanationDetails;
  const [metric, setMetric] = useState('overallPerformance');
  const metrics = {
    overallPerformance: labels.metrics.overall,
    understandingScore: labels.metrics.understanding,
    applicationScore: labels.metrics.application,
    conceptDistinctionScore: labels.metrics.conceptDistinction,
    transferScore: labels.metrics.transfer,
  };
  return (
    <>
      <section className="report-surface report-chart" id="comparison">
        <header>
          <h2>{labels.comparisonTitle}</h2>
          <select aria-label={labels.metricLabel} value={metric} onChange={event => setMetric(event.target.value)}>
            {Object.entries(metrics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </header>
        <table aria-label={labels.metrics.tableTitle}>
          <thead className="sr-only"><tr><th>{labels.metrics.explanation}</th><th>{metrics[metric]}</th></tr></thead>
          <tbody>
            {(report.explanationComparisons ?? []).map(item => (
              <tr key={item.explanationId}>
                <th scope="row"><bdi>{item.title}</bdi></th>
                <td>
                  <b>{item[metric] != null ? <AnimatedNumber value={item[metric]} suffix="%" duration={700} /> : '—'}</b>
                  <span aria-hidden="true"><i style={{ width: (item[metric] ?? 0) + '%' }} /></span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>{labels.higherScoresNote}</p>
      </section>
      <details className="report-fold report-evidence" open={expanded}>
        <summary>{detail.heading}</summary>
        <div className="evidence-grid">
          <Evidence title={labels.summary.insightsHeading} items={findings} />
          <Evidence title={labels.summary.overallStrengths} items={report.strengths} />
          <Evidence title={labels.summary.overallWeaknesses} items={report.weaknesses} />
          {(report.explanationAnalyses ?? []).map(item => (
            <article key={item.explanationId}>
              <h3 dir="auto">{item.title}</h3>
              <Evidence title={detail.strengths} items={item.strengths} />
              <Evidence title={detail.weaknesses} items={item.weaknesses} />
              <Evidence title={detail.supportingElements} items={item.supportingElements} />
              <Evidence title={detail.difficultyElements} items={item.difficultyElements} />
              <Evidence title={detail.misconceptions} items={item.resultingMisconceptions} />
              <Evidence title={detail.benefitedProfiles} items={item.benefitedLearnerProfiles} />
              <Evidence title={detail.strugglingProfiles} items={item.strugglingLearnerProfiles} />
            </article>
          ))}
        </div>
      </details>
    </>
  );
}
