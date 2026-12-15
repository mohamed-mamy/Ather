import { useEffect } from 'react';
import { Award, Lightbulb, UsersRound, ArrowDown } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { SimulationCaveatBanner } from './SimulationCaveatBanner.jsx';
import { ExplanationComparison } from '../pages/ExplanationComparisonPage.jsx';
import { LearnerAnalysis } from '../pages/LearnerAnalysisPage.jsx';
import { Recommendations } from '../pages/RecommendationsPage.jsx';
import { InsightsTabs } from './v2/InsightsTabs.jsx';
import { ContentLanguageBar, ContentLanguageProvider, GeneratedText } from './v2/ContentLanguage.jsx';
import '../styles/report.css';
import { AnimatedNumber } from './v2/Motion.jsx';

export function ReportShell({ runId, report, section, learnerId }) {
  const { t, locale } = useLocale();
  const labels = t.reports;
  const summary = report.overallResults;
  const findings = [...new Set([...(summary.keyFindings ?? []), ...(report.insights ?? [])])];
  const date = report.generatedAt && new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(report.generatedAt));

  useEffect(() => {
    const target = section || window.location.hash.slice(1);
    if (['learners', 'recommendations', 'comparison'].includes(target)) {
      const element = document.getElementById(target);
      if (target === 'learners' && element) element.open = true;
      element?.scrollIntoView?.({ block: 'start' });
    }
  }, [section, learnerId]);

  return (
    <ContentLanguageProvider language={report.language} runId={runId}>
    <div className="report-shell unified-report">
      <header className="report-intro">
        <div>
          <p>{labels.resultsOverview} · {labels.runBadge.replace('{number}', report.runNumber)} · {date}</p>
          <h1 dir="auto">{report.experimentTitle}</h1>
          <p>{[report.subject, report.educationLevel, labels.aiSimulation,
            labels.summary.explanationsTested + ' ' + summary.explanationsTested,
            labels.summary.learnersParticipated + ' ' + summary.learnersParticipated].filter(Boolean).join(' · ')}</p>
        </div>
        <nav aria-label={labels.reportNavigation}>
          <a href="#learners" onClick={() => { document.getElementById('learners').open = true; }}>{labels.tabs.learners}<ArrowDown /></a>
          <a href="#recommendations">{labels.tabs.recommendations}<ArrowDown /></a>
        </nav>
      </header>
      {runId ? (
        <InsightsTabs localeToggle active="overview" hrefFor={(name) => (name === 'overview' ? `/runs/${runId}/results` : `/runs/${runId}/insights/${name}`)} />
      ) : null}
      <ContentLanguageBar />
      <div className="report-top">
        <section className="result-highlight report-surface">
          <h2><Award aria-hidden="true" />{labels.summary.bestExplanation}</h2>
          <strong dir="auto">{summary.bestExplanationTitle || '—'}</strong>
          <h3>{labels.summary.keyFindings}</h3>
          <p dir="auto">{findings[0] ? <GeneratedText text={findings[0]} /> : labels.noKeyInsight}</p>
          <dl>
            <div><dt>{labels.summary.avgUnderstanding}</dt><dd><AnimatedNumber value={summary.averageUnderstandingScore} suffix="/100" /></dd></div>
            <div><dt>{labels.summary.avgApplication}</dt><dd><AnimatedNumber value={summary.averageApplicationScore} suffix="/100" /></dd></div>
          </dl>
        </section>
        <ExplanationComparison report={report} expanded={section === 'comparison'} findings={findings.slice(1)} />
      </div>
      <details className="report-fold" id="learners" open={section === 'learners'}>
        <summary><UsersRound aria-hidden="true" /><span>{labels.learnerQuestion}</span></summary>
        <LearnerAnalysis report={report} initialLearnerId={learnerId} />
      </details>
      <section className="report-next" id="recommendations">
        <h2><Lightbulb aria-hidden="true" />{labels.recommendations.heading}</h2>
        <Recommendations report={report} />
      </section>
      <SimulationCaveatBanner caveat={report.scientificCaveat} />
    </div>
    </ContentLanguageProvider>
  );
}
