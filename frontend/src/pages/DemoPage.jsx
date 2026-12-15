import { useMemo, useState } from 'react';
import { ArrowRight, Globe, Info, LogIn, Sparkles } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { AtherMark } from '../components/AtherMark.jsx';
import { buildDemoDataset } from '../demo/demoData.js';
import { INSIGHT_TABS, InsightsTabs } from '../components/v2/InsightsTabs.jsx';
import { VirtualClassroom } from '../components/v2/VirtualClassroom.jsx';
import { UnderstandingHeatmap } from '../components/v2/UnderstandingHeatmap.jsx';
import { XRayView } from '../components/v2/XRayView.jsx';
import { ImpactView } from '../components/v2/ImpactView.jsx';
import { LearnerAvatar } from '../components/v2/LearnerAvatar.jsx';
import { formatScore, mean } from '../analysis/metrics.js';
import { locatePassage } from '../analysis/xray.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Public Instant Demo: renders the real V2 components on an isolated, prerecorded dataset.
 * No API calls, no authentication, no AI provider. Nothing here touches any account.
 */
export function DemoPage() {
  const { tab: rawTab } = useParams();
  const tab = rawTab === undefined ? 'overview' : INSIGHT_TABS.includes(rawTab) ? rawTab : null;
  const { t, locale, toggleLocale } = useLocale();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const d = t.v2.demo;
  const demo = useMemo(() => buildDemoDataset(locale), [locale]);
  const { results, ids } = demo;
  const [explanationId, setExplanationId] = useState(ids.V1);
  const [pair, setPair] = useState({ baselineKey: `${ids.runId}::${ids.V1}`, comparisonKey: `${ids.runId}::${ids.V2}` });

  const options = results.explanationSnapshots.map((e) => ({ runId: results.runId, runNumber: results.runNumber, explanationId: e.explanationId, title: e.title, version: e.version }));
  const hrefFor = (name) => (name === 'overview' ? '/demo' : `/demo/${name}`);

  if (!tab) return <Navigate to="/demo" replace />;

  const meanOverall = (id) => mean(results.assessments.filter((a) => a.explanationId === id).map((a) => a.scores.overall));

  return (
    <div className="ath-demo-shell">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-lg focus:bg-cyan-300 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950">{t.skipToContent}</a>
      <header className="ath-demo-header">
        <div>
          <div className="ath-row" style={{ gap: 14 }}>
            <Link to="/" className="teacher-dashboard-brand" aria-label={d.backHome} style={{ fontSize: 20, gap: 12 }}>
              <AtherMark className="landing-brand-mark" /><span>ATHER</span>
            </Link>
            <span className="ath-badge ath-badge--gold"><Sparkles aria-hidden="true" />{d.badge}</span>
          </div>
          <div className="ath-row">
            <button type="button" className="ath-btn ath-btn--ghost ath-btn--sm" onClick={toggleLocale} aria-label={t.langSwitchAria}>
              <Globe aria-hidden="true" />{t.langSwitch}
            </button>
            {!isAuthenticated ? <Link className="ath-btn ath-btn--sm" to="/login"><LogIn aria-hidden="true" />{d.signIn}</Link> : null}
            <Link className="ath-btn ath-btn--primary ath-btn--sm" to={isAuthenticated ? '/experiments/new' : '/register'}>{d.start}<ArrowRight aria-hidden="true" className="rtl:rotate-180" /></Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="ath-demo-main">
        <div className="ath-page">
          <p className="ath-demo-banner" role="note"><Info aria-hidden="true" /><span>{d.banner}</span></p>
          <header className="ath-stack" style={{ gap: 4 }}>
            <span className="ath-kicker">{d.experiment} · {t.v2.common.run} #{results.runNumber}</span>
            <h1 className="ath-h1" dir="auto">{results.experimentSnapshot.title}</h1>
            <p className="ath-sub">{[results.experimentSnapshot.subject, results.experimentSnapshot.educationLevel, results.experimentSnapshot.concept].join(' · ')}</p>
          </header>
          <InsightsTabs active={tab} hrefFor={hrefFor} />

          {tab === 'overview' ? (
            <div className="ath-stack">
              <section className="ath-card ath-card--accent ath-reveal">
                <header><h2 className="ath-h2">{d.title}</h2></header>
                <p className="ath-sub">{d.subtitle}</p>
                <ol className="ath-journey" style={{ marginTop: 14 }} aria-label={d.journey}>
                  {d.journeySteps.map((step, i) => <li key={step}>{i + 1}. {step}</li>)}
                </ol>
              </section>
              <div className="ath-split">
                <section className="ath-card ath-reveal" style={{ '--i': 1 }} aria-labelledby="demo-obj">
                  <header><h3 className="ath-h3" id="demo-obj">{d.objectives}</h3></header>
                  <ul className="ath-bullets">{results.experimentSnapshot.learningObjectives.map((o) => <li key={o}>{o}</li>)}</ul>
                  <h3 className="ath-h3" style={{ marginTop: 18 }}>{d.learners}</h3>
                  <ul className="ath-detail-list" style={{ marginTop: 10 }}>
                    {results.learnerSnapshots.map((l, i) => (
                      <li key={l.learnerId} className="ath-row">
                        <LearnerAvatar name={l.name} avatar={l.avatar} index={i} size={44} />
                        <span><b>{l.name}</b><br /><span className="ath-small">{l.description}</span></span>
                      </li>
                    ))}
                  </ul>
                  <p className="ath-small" style={{ marginTop: 10 }}>{t.v2.classroom.profileDisclaimer}</p>
                </section>
                <section className="ath-card ath-reveal" style={{ '--i': 2 }} aria-labelledby="demo-versions">
                  <header><h3 className="ath-h3" id="demo-versions">{d.versions}</h3></header>
                  <div className="ath-stack">
                    {results.explanationSnapshots.map((e) => (
                      <article key={e.explanationId} className="ath-answer">
                        <div className="ath-row" style={{ justifyContent: 'space-between' }}>
                          <b dir="auto">{e.title}</b>
                          <span className="ath-badge ath-badge--aqua">{d.meanOverall}: <span className="ath-num">{formatScore(meanOverall(e.explanationId))}</span></span>
                        </div>
                        <p dir="auto">{e.content}</p>
                      </article>
                    ))}
                  </div>
                </section>
              </div>
              <section className="ath-stack" aria-labelledby="demo-explore">
                <h2 className="ath-h2" id="demo-explore">{d.explore}</h2>
                <p className="ath-small">{d.exploreHint}</p>
                <div className="ath-templates">
                  {INSIGHT_TABS.map((name, i) => (
                    <Link key={name} to={hrefFor(name)} className="ath-template ath-reveal" style={{ '--i': i, textDecoration: 'none' }}>
                      <strong>{t.v2.tabs[name]}</strong>
                      <span>{d.tabDescriptions[name]}</span>
                      <em>{d.explore} →</em>
                    </Link>
                  ))}
                </div>
              </section>
            </div>
          ) : null}

          {tab === 'heatmap' || tab === 'xray' ? (
            <label className="ath-field" style={{ maxWidth: 420, marginBottom: 16 }}>
              <span>{t.v2.insights.explanationPicker}</span>
              <select className="ath-select" value={explanationId} onChange={(e) => setExplanationId(e.target.value)}>
                {results.explanationSnapshots.map((e) => <option key={e.explanationId} value={e.explanationId}>{e.title}</option>)}
              </select>
            </label>
          ) : null}
          {tab === 'classroom' ? <VirtualClassroom key={locale} results={results} /> : null}
          {tab === 'heatmap' ? <UnderstandingHeatmap results={results} explanationId={explanationId} /> : null}
          {tab === 'xray' ? (
            <XRayView
              key={`${locale}-${explanationId}`}
              mode="demo"
              results={results}
              explanationId={explanationId}
              requestSuggestion={async (finding) => {
                await wait(450);
                const match = demo.xraySuggestions.find((s) => locatePassage(finding.passage, s.passage));
                if (!match) throw new Error(d.noSuggestion);
                return {
                  suggestion: { originalPassage: match.passage, revisedPassage: match.revisedPassage, rationale: match.rationale, addressedMisconceptions: [] },
                  generatedBy: 'demo',
                };
              }}
              saveVersion={async () => {
                await wait(350);
                const source = results.explanationSnapshots.find((e) => e.explanationId === explanationId);
                return { id: 'demo-local-version', title: `${source.title.replace(/\s+—\s+.*$/u, '')} — v3` };
              }}
              retest={async () => navigate('/demo/impact')}
            />
          ) : null}
          {tab === 'impact' ? (
            <ImpactView
              options={options}
              baselineKey={pair.baselineKey}
              comparisonKey={pair.comparisonKey}
              onChange={(side, key) => setPair((p) => ({ ...p, [side === 'baseline' ? 'baselineKey' : 'comparisonKey']: key }))}
              resultsByRun={{ [results.runId]: results }}
              history={demo.history}
            />
          ) : null}
          <p className="ath-small" style={{ marginTop: 18 }}>{d.banner}</p>
        </div>
      </main>
    </div>
  );
}
