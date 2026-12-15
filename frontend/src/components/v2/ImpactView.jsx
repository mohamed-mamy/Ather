import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, GitBranch, Info, Minus, ScanSearch, Scale, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../i18n/LocaleContext.jsx';
import { fmt } from '../../i18n/v2.messages.js';
import { computeImpact } from '../../analysis/impact.js';
import { formatScore, formatSigned } from '../../analysis/metrics.js';

const OUTCOME_ICON = { improved: ArrowUpRight, declined: ArrowDownRight, unchanged: Minus, unavailable: Minus };

function Delta({ value, outcome, suffix = '' }) {
  const Icon = OUTCOME_ICON[outcome] ?? Minus;
  return (
    <span className={`ath-delta--${outcome} ath-num`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700 }}>
      <Icon aria-hidden="true" width={15} height={15} />{formatSigned(value)}{value !== null ? suffix : ''}
    </span>
  );
}

export const optionKey = (option) => `${option.runId}::${option.explanationId}`;

/**
 * options: [{ runId, runNumber, explanationId, title, version }]
 * resultsByRun: { [runId]: results DTO }
 */
export function ImpactView({ options, baselineKey, comparisonKey, onChange, resultsByRun, loadingRunId, history, xrayHref }) {
  const { t } = useLocale();
  const m = t.v2.impact;
  const baseOpt = options.find((o) => optionKey(o) === baselineKey) ?? null;
  const compOpt = options.find((o) => optionKey(o) === comparisonKey) ?? null;
  const baseResults = baseOpt ? resultsByRun[baseOpt.runId] : null;
  const compResults = compOpt ? resultsByRun[compOpt.runId] : null;

  const impact = useMemo(() => {
    if (!baseResults || !compResults || !baseOpt || !compOpt) return null;
    return computeImpact(
      { results: baseResults, explanationId: baseOpt.explanationId },
      { results: compResults, explanationId: compOpt.explanationId }
    );
  }, [baseResults, compResults, baseOpt, compOpt]);

  const label = (o) => `${t.v2.common.run} #${o.runNumber} · ${o.title}`;

  if (options.length < 2) {
    return (
      <div className="ath-stack">
        <header className="ath-stack" style={{ gap: 6 }}><h2 className="ath-h2">{m.title}</h2><p className="ath-sub">{m.subtitle}</p></header>
        <div className="ath-empty">
          <Scale aria-hidden="true" />
          <p>{m.needTwo}</p>
          {xrayHref ? <Link className="ath-btn ath-btn--primary" to={xrayHref}><ScanSearch aria-hidden="true" />{m.openXray}</Link> : null}
        </div>
      </div>
    );
  }

  const overall = impact?.metrics.find((x) => x.key === 'overall');

  return (
    <div className="ath-stack">
      <header className="ath-stack" style={{ gap: 6 }}>
        <h2 className="ath-h2">{m.title}</h2>
        <p className="ath-sub">{m.subtitle}</p>
      </header>

      <div className="ath-impact-pickers">
        <label className="ath-field">
          <span>{m.pickBaseline}</span>
          <select className="ath-select" value={baselineKey ?? ''} onChange={(e) => onChange('baseline', e.target.value)}>
            {options.map((o) => <option key={optionKey(o)} value={optionKey(o)}>{label(o)}</option>)}
          </select>
        </label>
        <label className="ath-field">
          <span>{m.pickComparison}</span>
          <select className="ath-select" value={comparisonKey ?? ''} onChange={(e) => onChange('comparison', e.target.value)}>
            {options.map((o) => <option key={optionKey(o)} value={optionKey(o)}>{label(o)}</option>)}
          </select>
        </label>
      </div>

      {loadingRunId ? <div className="ath-skeleton" style={{ height: 220 }} role="status" aria-label={m.loadingOther} /> : null}

      {impact ? (
        <>
          <section className="ath-card ath-card--accent" aria-labelledby="imp-cond">
            <header>
              <h3 className="ath-h3" id="imp-cond">{m.conditions}</h3>
              <span className={`ath-badge ${impact.conditions.sameRun ? 'ath-badge--good' : 'ath-badge--gold'}`}>
                {impact.conditions.sameRun ? m.sameRunBadge : m.crossRunBadge}
              </span>
            </header>
            <ul className="ath-bullets">
              <li>{impact.conditions.sameRun ? m.conditionsSame : m.conditionsCross}</li>
              <li>{fmt(m.learnersShared, { count: impact.conditions.sharedLearnerCount })}</li>
              {impact.conditions.baselineOnlyLearners.length ? <li>{fmt(m.learnersOnlyBaseline, { names: impact.conditions.baselineOnlyLearners.join(', ') })}</li> : null}
              {impact.conditions.comparisonOnlyLearners.length ? <li>{fmt(m.learnersOnlyComparison, { names: impact.conditions.comparisonOnlyLearners.join(', ') })}</li> : null}
              {impact.conditions.objectivesChanged ? <li>{m.objectivesChanged}</li> : null}
              <li>{m.providerNote}</li>
            </ul>
            {impact.conditions.sharedLearnerCount === 0 ? (
              <p className="ath-notice ath-notice--bad" style={{ marginTop: 10 }}><TriangleAlert aria-hidden="true" />{m.noSharedLearners}</p>
            ) : null}
          </section>

          {impact.conditions.sharedLearnerCount > 0 ? (
            <>
              <div className="ath-kpis">
                <div className="ath-kpi" style={{ '--i': 0 }}>
                  <span>{m.baseline} · {m.metrics.overall}</span>
                  <strong className="ath-num">{formatScore(overall.baseline)}</strong>
                  <small dir="auto"><bdi>{baseOpt.title}</bdi></small>
                </div>
                <div className="ath-kpi" style={{ '--i': 1 }}>
                  <span>{m.comparison} · {m.metrics.overall}</span>
                  <strong className="ath-num">{formatScore(overall.comparison)}</strong>
                  <small dir="auto"><bdi>{compOpt.title}</bdi></small>
                </div>
                <div className="ath-kpi" style={{ '--i': 2 }}>
                  <span>{m.delta}</span>
                  <strong><Delta value={overall.delta} outcome={overall.outcome} suffix={` ${t.v2.common.points}`} /></strong>
                  <small>{m.relative}: <span className="ath-num">{overall.relativePercent === null ? '—' : `${formatSigned(overall.relativePercent)}%`}</span></small>
                </div>
                <div className="ath-kpi" style={{ '--i': 3 }}>
                  <span>{m.learnerLevel}</span>
                  <strong style={{ fontSize: 18 }}>{fmt(m.summary, impact.summary)}</strong>
                </div>
              </div>

              <section className="ath-card" aria-labelledby="imp-chart">
                <header>
                  <h3 className="ath-h3" id="imp-chart">{m.chartTitle}</h3>
                  <span className="ath-chart-legend" aria-hidden="true">
                    <span><i style={{ background: '#5f86a6' }} />{m.baseline}</span>
                    <span><i style={{ background: 'var(--ath-aqua)' }} />{m.comparison}</span>
                  </span>
                </header>
                <ul className="ath-pair-chart" aria-hidden="true">
                  {impact.metrics.map((metric) => (
                    <li key={metric.key}>
                      <span>{m.metrics[metric.key]}</span>
                      <span className="ath-pair-bars">
                        <span className="ath-pair-bar ath-pair-bar--base"><i style={{ width: `${metric.baseline ?? 0}%` }} /></span>
                        <span className="ath-pair-bar ath-pair-bar--comp"><i style={{ width: `${metric.comparison ?? 0}%` }} /></span>
                      </span>
                      <Delta value={metric.delta} outcome={metric.outcome} />
                    </li>
                  ))}
                </ul>
                <p className="ath-small" style={{ marginTop: 10 }}>{m.chartCaption}</p>
                <div className="ath-table-wrap" style={{ marginTop: 12 }}>
                  <table className="ath-table">
                    <caption className="sr-only">{m.chartTitle}</caption>
                    <thead><tr><th scope="col">{m.metric}</th><th scope="col">{m.baseline}</th><th scope="col">{m.comparison}</th><th scope="col">{m.delta}</th><th scope="col">{m.relative}</th></tr></thead>
                    <tbody>
                      {impact.metrics.map((metric) => (
                        <tr key={metric.key}>
                          <th scope="row">{m.metrics[metric.key]}</th>
                          <td className="ath-num">{formatScore(metric.baseline)}</td>
                          <td className="ath-num">{formatScore(metric.comparison)}</td>
                          <td><Delta value={metric.delta} outcome={metric.outcome} /> <span className="sr-only">{m[metric.outcome]}</span></td>
                          <td className="ath-num">{metric.relativePercent === null ? '—' : `${formatSigned(metric.relativePercent)}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="ath-card" aria-labelledby="imp-learners">
                <header><h3 className="ath-h3" id="imp-learners">{m.learnerLevel}</h3></header>
                <div className="ath-table-wrap">
                  <table className="ath-table">
                    <thead>
                      <tr>
                        <th scope="col">{t.v2.common.learner}</th>
                        {['overall', 'understanding', 'application', 'transfer'].map((k) => <th scope="col" key={k}>{m.metrics[k]}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {impact.learners.map((learner) => (
                        <tr key={learner.learnerId}>
                          <th scope="row" dir="auto">{learner.name}</th>
                          {['overall', 'understanding', 'application', 'transfer'].map((k) => {
                            const cell = learner.metrics.find((x) => x.key === k);
                            return (
                              <td key={k}>
                                <span className="ath-num" style={{ color: 'var(--ath-muted)' }}>{formatScore(cell.baseline)} → {formatScore(cell.comparison)}</span>{' '}
                                <Delta value={cell.delta} outcome={cell.outcome} />
                                <span className="sr-only">{m[cell.outcome]}</span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <p className="ath-notice"><Info aria-hidden="true" />{m.calcNote}</p>
            </>
          ) : null}
        </>
      ) : null}

      {history?.lineage?.length ? (
        <section className="ath-card" aria-labelledby="imp-history">
          <header><h3 className="ath-h3" id="imp-history"><GitBranch aria-hidden="true" width={16} height={16} style={{ display: 'inline', marginInlineEnd: 8, verticalAlign: '-2px' }} />{m.history}</h3></header>
          <ol className="ath-timeline">
            {history.lineage.map((item, index) => {
              const tested = (history.testedVersions ?? []).filter((v) => v.explanationId === item.id);
              const parent = history.lineage.find((p) => p.id === item.derivedFrom?.explanationId);
              return (
                <li key={item.id}>
                  <span className="ath-timeline-dot">v{item.revision ?? index + 1}</span>
                  <div>
                    <b dir="auto">{item.title}</b>
                    {parent ? <p className="ath-small" dir="auto">{fmt(m.derivedFrom, { title: parent.title })}</p> : null}
                    {item.changeSummary ? <p className="ath-small" dir="auto">{item.changeSummary}</p> : null}
                    <p className="ath-small">
                      {tested.length === 0 ? m.historyUntested : tested.map((v) => fmt(m.historyTested, { run: v.runNumber, version: v.version })).join(' · ')}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
