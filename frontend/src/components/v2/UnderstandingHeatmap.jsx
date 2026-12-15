import { useMemo, useState } from 'react';
import { AlertTriangle, Flag, Info, Microscope } from 'lucide-react';
import { useLocale } from '../../i18n/LocaleContext.jsx';
import { fmt } from '../../i18n/v2.messages.js';
import { buildHeatmap } from '../../analysis/heatmap.js';
import { formatScore } from '../../analysis/metrics.js';
import { GeneratedText } from './ContentLanguage.jsx';

const BAND_GLYPH = { strong: '●', developing: '◐', weak: '○', missing: '—' };

function cellText(cell, c, levels) {
  if (cell.state === 'missing') return { main: '—', sub: c.states[cell.reason] ?? '' };
  if (cell.value !== null) return { main: formatScore(cell.value), sub: cell.state === 'partial' ? c.states.incomplete : '' };
  return { main: BAND_GLYPH[cell.band], sub: levels[cell.level] ?? cell.level };
}

export function UnderstandingHeatmap({ results, explanationId }) {
  const { t } = useLocale();
  const c = t.v2.heatmap;
  const levels = t.v2.classroom.levels;
  const [mode, setMode] = useState('objectives');
  const [selected, setSelected] = useState(null); // { rowKey, learnerId }
  const map = useMemo(() => buildHeatmap(results, explanationId, mode), [results, explanationId, mode]);

  const selectedRow = selected ? map.rows.find((r) => r.key === selected.rowKey) : null;
  const selectedCell = selectedRow?.cells.find((cell) => cell.learnerId === selected.learnerId) ?? null;
  const selectedLearner = map.learners.find((l) => l.learnerId === selected?.learnerId);
  let cellIndex = 0;

  return (
    <div className="ath-stack">
      <header className="ath-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div className="ath-stack" style={{ gap: 6 }}>
          <h2 className="ath-h2">{c.title}</h2>
          <p className="ath-sub">{c.subtitle}</p>
        </div>
        <div className="ath-seg" role="group" aria-label={c.modeLabel}>
          <button type="button" aria-pressed={mode === 'objectives'} onClick={() => { setMode('objectives'); setSelected(null); }}>{c.modeObjectives}</button>
          <button type="button" aria-pressed={mode === 'ideas'} onClick={() => { setMode('ideas'); setSelected(null); }}>{c.modeIdeas}</button>
        </div>
      </header>

      <p className="ath-notice"><Info aria-hidden="true" />{mode === 'objectives' ? c.objectivesHelp : c.ideasHelp}</p>

      {map.rows.length === 0 ? (
        <div className="ath-empty"><Microscope aria-hidden="true" /><p>{c.empty}</p></div>
      ) : (
        <>
          <section className="ath-card ath-card--accent" aria-labelledby="hm-attn">
            <header>
              <h3 className="ath-h3" id="hm-attn"><Flag aria-hidden="true" width={16} height={16} color="#ffd15b" style={{ display: 'inline', marginInlineEnd: 8, verticalAlign: '-2px' }} />{c.needsAttention}</h3>
              <span className="ath-small">{mode === 'objectives' ? c.attentionRuleObjectives : c.attentionRuleIdeas}</span>
            </header>
            {map.attention.length === 0 ? <p className="ath-small">{c.needsAttentionNone}</p> : (
              <ul className="ath-bullets">
                {map.attention.map((row) => (
                  <li key={row.key} dir="auto">{row.label}{row.rowMean !== null ? <> — <b className="ath-num">{formatScore(row.rowMean)}</b></> : null}</li>
                ))}
              </ul>
            )}
          </section>

          <div className="ath-heatmap-wrap">
            <table className="ath-heatmap">
              <caption className="sr-only">{c.title} — {mode === 'objectives' ? c.modeObjectives : c.modeIdeas}</caption>
              <thead>
                <tr>
                  <th scope="col" style={{ textAlign: 'start' }}>{c.concept}</th>
                  {map.learners.map((l) => <th scope="col" key={l.learnerId} dir="auto">{l.name}</th>)}
                  {mode === 'objectives' ? <th scope="col">{c.rowAverage}</th> : null}
                </tr>
              </thead>
              <tbody>
                {map.rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row" dir="auto">
                      {row.label}
                      {row.needsAttention ? <span className="ath-attn-flag" title={c.needsAttention}><AlertTriangle aria-label={c.needsAttention} /></span> : null}
                    </th>
                    {row.cells.map((cell) => {
                      const learner = map.learners.find((l) => l.learnerId === cell.learnerId);
                      const { main, sub } = cellText(cell, c, levels);
                      const isSelected = selected?.rowKey === row.key && selected?.learnerId === cell.learnerId;
                      cellIndex += 1;
                      return (
                        <td key={cell.learnerId}>
                          <button
                            type="button"
                            className={`ath-cell ath-cell--${cell.band}${cell.state === 'partial' ? ' ath-cell--partial' : ''}`}
                            style={{ '--i': cellIndex }}
                            aria-pressed={isSelected}
                            aria-label={fmt(c.cellLabel, { concept: row.label, learner: learner?.name, value: `${main} ${sub}`.trim() })}
                            onClick={() => setSelected(isSelected ? null : { rowKey: row.key, learnerId: cell.learnerId })}
                          >
                            <span className="ath-num">{main}</span>
                            {sub ? <small>{sub}</small> : null}
                          </button>
                        </td>
                      );
                    })}
                    {mode === 'objectives' ? <td className="ath-row-mean ath-num">{row.rowMean === null ? '—' : formatScore(row.rowMean)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="ath-legend" aria-label={c.legend}>
            <li><i style={{ background: 'var(--ath-band-strong)' }} />{BAND_GLYPH.strong} {mode === 'objectives' ? c.bands.strong : levels.strong}</li>
            <li><i style={{ background: 'var(--ath-band-developing)' }} />{BAND_GLYPH.developing} {mode === 'objectives' ? c.bands.developing : levels.partial}</li>
            <li><i style={{ background: 'var(--ath-band-weak)' }} />{BAND_GLYPH.weak} {mode === 'objectives' ? c.bands.weak : `${levels.weak} / ${levels.none}`}</li>
            <li><i style={{ background: 'repeating-linear-gradient(135deg,#0d2f48 0 4px,#0a2639 4px 8px)', border: '1px solid var(--ath-line)' }} />— {c.bands.missing}</li>
          </ul>

          <section className="ath-card" aria-live="polite" aria-labelledby="hm-detail">
            <header><h3 className="ath-h3" id="hm-detail">{c.cellDetails}</h3></header>
            {!selectedCell ? <p className="ath-small">{c.selectCell}</p> : (
              <div className="ath-stack ath-reveal">
                <p className="ath-row">
                  <b dir="auto"><GeneratedText text={selectedRow.label} /></b>
                  <span className="ath-badge ath-badge--aqua" dir="auto">{selectedLearner?.name}</span>
                  {selectedCell.value !== null ? <span className="ath-badge ath-badge--muted ath-num">{formatScore(selectedCell.value)}/100</span> : null}
                  {selectedCell.state === 'missing' ? <span className="ath-badge ath-badge--gold">{c.states[selectedCell.reason]}</span> : null}
                </p>
                {mode === 'objectives' && selectedCell.evidence.length > 0 ? (
                  <>
                    <p className="ath-small">
                      {fmt(c.questionsUsed, { count: selectedCell.evidence.filter((e) => e.score !== null).length })}
                      {selectedCell.unscoredCount ? ` · ${fmt(c.unscored, { count: selectedCell.unscoredCount })}` : ''}
                    </p>
                    <ul className="ath-detail-list">
                      {selectedCell.evidence.map((e) => (
                        <li className="ath-answer" key={e.questionId}>
                          <p className="ath-q" dir="auto"><GeneratedText text={e.prompt} /></p>
                          <p dir="auto">{e.responseText ? <GeneratedText text={e.responseText} /> : '—'}</p>
                          <div className="ath-answer-meta">
                            <span className="ath-badge ath-badge--muted ath-num">{e.score === null ? '—' : `${e.score}/100`}</span>
                            {e.correctness ? <span className="ath-badge">{t.v2.classroom.correctness[e.correctness] ?? e.correctness}</span> : null}
                            {e.reflectsMisconception ? <span className="ath-badge ath-badge--bad">{t.v2.classroom.reflectsMisconception}</span> : null}
                          </div>
                          {e.rationale ? <p className="ath-small" dir="auto"><b>{t.v2.classroom.graderNote}:</b> <GeneratedText text={e.rationale} /></p> : null}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {mode === 'ideas' && selectedCell.evidence.length > 0 ? (
                  <p className="ath-answer" dir="auto">{selectedCell.evidence[0].text ? <GeneratedText text={selectedCell.evidence[0].text} /> : '—'}</p>
                ) : null}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
