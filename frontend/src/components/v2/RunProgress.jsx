import { useLocale } from '../../i18n/LocaleContext.jsx';
import { fmt } from '../../i18n/v2.messages.js';

const ACTIVE = new Set(['Ready', 'Initializing', 'Simulating', 'Assessing', 'Analyzing']);

function Counter({ label, done, failed, total, activeStage, r }) {
  const known = Number.isInteger(total) && total > 0;
  const width = known ? Math.min(100, Math.round(((done + failed) / total) * 100)) : 0;
  const indeterminate = !known && activeStage;
  return (
    <div className="ath-progress-item">
      <div>
        <span>{label}</span>
        <span className="ath-num">
          {known ? `${done} / ${total}` : '—'}
          {failed > 0 ? <span className="ath-badge ath-badge--bad" style={{ marginInlineStart: 8 }}>{fmt(r.failedPairs, { count: failed })}</span> : null}
        </span>
      </div>
      {indeterminate ? (
        <div className="ath-progress ath-progress--indeterminate" role="progressbar" aria-label={label} aria-busy="true"><i /></div>
      ) : (
        <div className="ath-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={known ? total : 0} aria-valuenow={done}>
          <i style={{ width: `${width}%` }} />
        </div>
      )}
    </div>
  );
}

/**
 * Real execution counts from GET /runs/:id/status (executionProgress). The bars are driven only by
 * persisted simulation/assessment records; when the server has no counts yet the bar is indeterminate.
 */
export function RunProgress({ run }) {
  const { t } = useLocale();
  const r = t.v2.run;
  if (!run) return null;
  const p = run.executionProgress;
  const active = ACTIVE.has(run.status);
  if (!p) {
    return active ? (
      <div className="ath-progress-list" aria-label={r.pairsProgress}>
        <div className="ath-progress ath-progress--indeterminate" role="progressbar" aria-label={t.runs.processing} aria-busy="true"><i /></div>
        <p className="ath-small">{r.indeterminate}</p>
      </div>
    ) : null;
  }
  const total = p.pairsTotal;
  const simsActive = active && ['Initializing', 'Simulating'].includes(run.currentStage ?? run.status);
  const assessActive = active && run.currentStage === 'Assessing';
  const analyzing = active && run.currentStage === 'Analyzing';
  return (
    <section className="ath-progress-list" aria-label={r.pairsProgress}>
      <p className="ath-small" style={{ margin: 0 }}>{r.pairsProgress}: <b className="ath-num">{total}</b></p>
      <Counter label={r.simulations} done={p.simulations.completed} failed={p.simulations.failed} total={total} activeStage={simsActive} r={r} />
      <Counter label={r.assessments} done={p.assessments.completed} failed={p.assessments.failed} total={total} activeStage={assessActive} r={r} />
      <div className="ath-progress-item">
        <div>
          <span>{r.report}</span>
          <span className={`ath-badge ${p.reportReady ? 'ath-badge--good' : 'ath-badge--muted'}`}>{p.reportReady ? r.reportReady : r.reportPending}</span>
        </div>
        {analyzing && !p.reportReady ? (
          <div className="ath-progress ath-progress--indeterminate" role="progressbar" aria-label={r.report} aria-busy="true"><i /></div>
        ) : null}
      </div>
      {analyzing || (active && !total) ? <p className="ath-small" style={{ margin: 0 }}>{r.indeterminate}</p> : null}
    </section>
  );
}
