import { useMemo, useState } from 'react';
import { AlertTriangle, Award, CircleCheck, Info, Lightbulb } from 'lucide-react';
import { useLocale } from '../../i18n/LocaleContext.jsx';
import { buildClassroom } from '../../analysis/classroom.js';
import { formatScore, scoreBand } from '../../analysis/metrics.js';
import { LearnerAvatar } from './LearnerAvatar.jsx';
import { GeneratedText } from './ContentLanguage.jsx';

const CORRECTNESS_BADGE = { correct: 'ath-badge--good', partial: 'ath-badge--gold', incorrect: 'ath-badge--bad' };
const LEVEL_BADGE = { strong: 'ath-badge--good', partial: 'ath-badge--gold', weak: 'ath-badge--bad', none: 'ath-badge--bad' };

function avatarState(learner) {
  if (!learner.complete) return 'thinking';
  if (learner.best && learner.best.overall >= 75) return 'success';
  if (learner.best && learner.best.overall < 50) return 'struggle';
  return 'idle';
}

export function VirtualClassroom({ results, initialLearnerId }) {
  const { t } = useLocale();
  const c = t.v2.classroom;
  const learners = useMemo(() => buildClassroom(results), [results]);
  const [selectedId, setSelectedId] = useState(initialLearnerId ?? learners[0]?.learnerId ?? null);
  const selected = learners.find((l) => l.learnerId === selectedId) ?? learners[0] ?? null;
  const [explanationId, setExplanationId] = useState(results?.explanationSnapshots?.[0]?.explanationId ?? null);
  const outcome = selected?.outcomes.find((o) => o.explanationId === explanationId) ?? selected?.outcomes[0] ?? null;
  const avatarFor = (id) => results?.learnerSnapshots?.find((l) => l.learnerId === id)?.avatar;

  if (learners.length === 0) {
    return <div className="ath-empty"><Info aria-hidden="true" /><p>{t.v2.common.noData}</p></div>;
  }

  return (
    <div className="ath-stack">
      <header className="ath-stack" style={{ gap: 6 }}>
        <h2 className="ath-h2">{c.title}</h2>
        <p className="ath-sub">{c.subtitle}</p>
        <p className="ath-small"><Info aria-hidden="true" width={14} height={14} style={{ display: 'inline', marginInlineEnd: 6, verticalAlign: '-2px' }} />{c.profileDisclaimer}</p>
      </header>

      <div className="ath-classroom-grid" role="group" aria-label={c.title}>
        {learners.map((learner, index) => (
          <button
            key={learner.learnerId}
            type="button"
            className="ath-learner-card ath-reveal"
            style={{ '--i': index }}
            aria-pressed={selected?.learnerId === learner.learnerId}
            onClick={() => setSelectedId(learner.learnerId)}
          >
            <span className="ath-learner-head">
              <LearnerAvatar name={learner.name} avatar={avatarFor(learner.learnerId)} index={index} state={selected?.learnerId === learner.learnerId ? 'active' : avatarState(learner)} />
              <span style={{ minWidth: 0 }}>
                <strong dir="auto">{learner.name}</strong>
                <small dir="auto"><GeneratedText text={learner.description || learner.cognitiveProfile} /></small>
              </span>
            </span>
            <span className="ath-mini-bars">
              {learner.outcomes.map((o) => (
                <span className="ath-mini-bar" key={o.explanationId}>
                  <span dir="auto">{o.title}</span>
                  <b className="ath-num">{o.complete ? formatScore(o.scores.overall) : '—'}</b>
                  <span className="ath-progress" aria-hidden="true">
                    <i style={{ width: `${o.complete ? o.scores.overall : 0}%` }} />
                  </span>
                </span>
              ))}
            </span>
            <span className="ath-row">
              {learner.best ? (
                <span className="ath-badge ath-badge--aqua"><Award aria-hidden="true" />{c.bestWith}: <bdi>{learner.best.title}</bdi></span>
              ) : null}
              <span className={`ath-badge ${learner.complete ? 'ath-badge--good' : 'ath-badge--gold'}`}>
                {learner.complete ? c.statusDone : c.statusMissing}
              </span>
            </span>
          </button>
        ))}
      </div>

      {selected ? (
        <section className="ath-card ath-reveal" aria-labelledby="classroom-detail-title" key={selected.learnerId}>
          <header>
            <div className="ath-learner-head">
              <LearnerAvatar name={selected.name} avatar={avatarFor(selected.learnerId)} index={selected.visualIndex} state="active" size={52} />
              <div>
                <h3 className="ath-h2" id="classroom-detail-title" dir="auto">{selected.name}</h3>
                <p className="ath-small" dir="auto"><GeneratedText text={selected.cognitiveProfile} /></p>
              </div>
            </div>
            {selected.outcomes.length > 1 ? (
              <div className="ath-seg" role="group" aria-label={t.v2.insights.explanationPicker}>
                {selected.outcomes.map((o) => (
                  <button key={o.explanationId} type="button" aria-pressed={outcome?.explanationId === o.explanationId} onClick={() => setExplanationId(o.explanationId)}>
                    <bdi>{o.title}</bdi>
                  </button>
                ))}
              </div>
            ) : null}
          </header>

          {!outcome?.complete ? (
            <p className="ath-notice ath-notice--gold"><AlertTriangle aria-hidden="true" />{c.missingPair}</p>
          ) : (
            <div className="ath-stack">
              <div className="ath-kpis">
                {[
                  ['overall', outcome.scores.overall],
                  ['understanding', outcome.scores.conceptualUnderstanding],
                  ['application', outcome.scores.applicationCorrectness],
                  ['transfer', outcome.scores.transferScore],
                ].map(([key, value], i) => (
                  <div className="ath-kpi" key={key} style={{ '--i': i }}>
                    <span>{t.v2.impact.metrics[key]}</span>
                    <strong className="ath-num">{formatScore(value)}<small style={{ display: 'inline', fontSize: 13 }}>/100</small></strong>
                  </div>
                ))}
              </div>

              <div className="ath-split">
                <section className="ath-stack" aria-labelledby="cls-answers">
                  <h4 className="ath-h3" id="cls-answers">{c.answers}</h4>
                  {outcome.answers.length === 0 ? <p className="ath-small">{c.noAnswers}</p> : (
                    <ul className="ath-detail-list">
                      {outcome.answers.map((a) => (
                        <li className="ath-answer" key={a.questionId}>
                          <p className="ath-q" dir="auto"><GeneratedText text={a.prompt} /></p>
                          <p dir="auto">{a.responseText ? <GeneratedText text={a.responseText} /> : '—'}</p>
                          <div className="ath-answer-meta">
                            {a.correctness ? <span className={`ath-badge ${CORRECTNESS_BADGE[a.correctness] ?? ''}`}>{c.correctness[a.correctness] ?? a.correctness}</span> : null}
                            <span className="ath-badge ath-badge--muted ath-num">{a.score === null ? '—' : `${a.score}/100`}</span>
                            {a.reflectsMisconception ? <span className="ath-badge ath-badge--bad"><AlertTriangle aria-hidden="true" />{c.reflectsMisconception}</span> : null}
                          </div>
                          {a.rationale ? <p className="ath-small" dir="auto"><b>{c.graderNote}:</b> <GeneratedText text={a.rationale} /></p> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <div className="ath-stack">
                  <section className="ath-evidence-block" aria-labelledby="cls-ideas">
                    <header><Lightbulb aria-hidden="true" width={16} height={16} color="#2de3eb" /><h4 className="ath-h3" id="cls-ideas">{c.keyIdeas}</h4></header>
                    {outcome.keyIdeas.length === 0 ? <p className="ath-small">{c.noKeyIdeas}</p> : (
                      <ul className="ath-detail-list">
                        {outcome.keyIdeas.map((idea, i) => (
                          <li key={`${idea.idea}-${i}`} className="ath-row" style={{ justifyContent: 'space-between' }}>
                            <span dir="auto" style={{ fontSize: 14, color: 'var(--ath-text-2)' }}><GeneratedText text={idea.idea} /></span>
                            <span className={`ath-badge ${LEVEL_BADGE[idea.level] ?? ''}`}>{c.levels[idea.level] ?? idea.level}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <section className="ath-evidence-block" aria-labelledby="cls-mistakes">
                    <header><AlertTriangle aria-hidden="true" width={16} height={16} color="#ff9d8f" /><h4 className="ath-h3" id="cls-mistakes">{c.mistakes}</h4></header>
                    {outcome.errorsMade.length === 0 ? <p className="ath-small">{c.noMistakes}</p> : (
                      <ul className="ath-bullets">{outcome.errorsMade.map((e, i) => <li key={i} dir="auto"><GeneratedText text={e} /></li>)}</ul>
                    )}
                  </section>
                  <section className="ath-evidence-block" aria-labelledby="cls-misc">
                    <header><CircleCheck aria-hidden="true" width={16} height={16} color="#ffd15b" /><h4 className="ath-h3" id="cls-misc">{c.misconceptions}</h4></header>
                    {outcome.misconceptions.length === 0 ? <p className="ath-small">{c.noMisconceptions}</p> : (
                      <ul className="ath-bullets">{outcome.misconceptions.map((m, i) => <li key={i} dir="auto"><b><GeneratedText text={m.concept} />:</b> <GeneratedText text={m.description} /></li>)}</ul>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      <section className="ath-card" aria-labelledby="cls-compare">
        <header><h3 className="ath-h3" id="cls-compare">{c.compareTitle}</h3></header>
        <div className="ath-table-wrap">
          <table className="ath-table">
            <caption className="sr-only">{c.compareCaption}</caption>
            <thead>
              <tr>
                <th scope="col">{t.v2.common.learner}</th>
                {(results?.explanationSnapshots ?? []).map((e) => <th scope="col" key={e.explanationId}><bdi>{e.title}</bdi></th>)}
              </tr>
            </thead>
            <tbody>
              {learners.map((learner) => (
                <tr key={learner.learnerId}>
                  <th scope="row" dir="auto">{learner.name}</th>
                  {learner.outcomes.map((o) => (
                    <td key={o.explanationId} className="ath-num">
                      {o.complete ? (
                        <span className={`ath-badge ${scoreBand(o.scores.overall) === 'strong' ? 'ath-badge--good' : scoreBand(o.scores.overall) === 'weak' ? 'ath-badge--bad' : 'ath-badge--gold'}`}>{formatScore(o.scores.overall)}</span>
                      ) : <span className="ath-badge ath-badge--muted">{t.v2.common.missing}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ath-small" style={{ marginTop: 8 }}>{c.compareCaption}</p>
      </section>
    </div>
  );
}
