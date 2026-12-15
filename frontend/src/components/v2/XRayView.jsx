import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Check, CircleHelp, FlaskConical, LoaderCircle, PencilLine, RotateCcw, Save, ScanSearch, Sparkles, X,
} from 'lucide-react';
import { useLocale } from '../../i18n/LocaleContext.jsx';
import { fmt } from '../../i18n/v2.messages.js';
import { applyPassageRewrite, buildXray, segmentContent } from '../../analysis/xray.js';
import { useToast } from './Toast.jsx';
import { GeneratedText } from './ContentLanguage.jsx';

/**
 * Evidence-based explanation diagnostics.
 * - requestSuggestion(finding) → Promise<{ suggestion, generatedBy }>
 * - saveVersion({ content, changeSummary }) → Promise<{ id, title }>
 * - retest() → Promise<void> (optional)
 */
export function XRayView({ results, explanationId, requestSuggestion, saveVersion, retest, mode = 'live', errorMessage = (e) => String(e?.message ?? e) }) {
  const { t } = useLocale();
  const x = t.v2.xray;
  const { notify } = useToast();
  const xray = useMemo(() => buildXray(results, explanationId), [results, explanationId]);
  const segments = useMemo(() => segmentContent(xray.content, xray.findings), [xray]);
  const [selectedId, setSelectedId] = useState(xray.findings[0]?.id ?? null);
  const [suggestions, setSuggestions] = useState({});
  const [draft, setDraft] = useState(xray.content);
  const [applied, setApplied] = useState([]);
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [retesting, setRetesting] = useState(false);
  const detailRef = useRef(null);

  useEffect(() => {
    setSelectedId(xray.findings[0]?.id ?? null);
    setSuggestions({});
    setDraft(xray.content);
    setApplied([]);
    setSummary('');
    setSaved(null);
  }, [xray]);

  const finding = xray.findings.find((f) => f.id === selectedId) ?? null;
  const entry = finding ? suggestions[finding.id] ?? { status: 'idle' } : null;
  const dirty = draft !== xray.content;

  function selectFinding(id) {
    setSelectedId(id);
    window.requestAnimationFrame?.(() => detailRef.current?.focus());
  }

  async function handleSuggest() {
    if (!finding || entry?.status === 'loading') return;
    setSuggestions((s) => ({ ...s, [finding.id]: { status: 'loading' } }));
    try {
      const response = await requestSuggestion(finding);
      setSuggestions((s) => ({
        ...s,
        [finding.id]: { status: 'ready', data: response, decision: 'pending', edited: response.suggestion.revisedPassage, editing: false },
      }));
    } catch (error) {
      setSuggestions((s) => ({ ...s, [finding.id]: { status: 'error', error: errorMessage(error) } }));
    }
  }

  function updateEntry(patch) {
    setSuggestions((s) => ({ ...s, [finding.id]: { ...s[finding.id], ...patch } }));
  }

  function handleAccept() {
    const original = entry.data.suggestion.originalPassage || finding.passage;
    const result = applyPassageRewrite(draft, original, entry.edited);
    if (!result.applied) {
      notify(x.noChanges, 'error');
      return;
    }
    setDraft(result.content);
    setApplied((list) => [...list, { findingId: finding.id, from: original, to: entry.edited }]);
    updateEntry({ decision: 'accepted', editing: false });
    notify(x.acceptedIntoDraft, 'success');
  }

  function handleReset() {
    setDraft(xray.content);
    setApplied([]);
    setSuggestions((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.decision === 'accepted' ? { ...v, decision: 'pending' } : v])));
  }

  async function handleSave() {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      const version = await saveVersion({ content: draft.trim(), changeSummary: summary.trim() || undefined });
      setSaved(version);
      notify(x.savedVersion, 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleRetest() {
    if (!retest || retesting) return;
    setRetesting(true);
    try {
      await retest();
    } catch (error) {
      notify(errorMessage(error), 'error');
      setRetesting(false);
    }
  }

  return (
    <div className="ath-stack">
      <header className="ath-stack" style={{ gap: 6 }}>
        <h2 className="ath-h2">{x.title}</h2>
        <p className="ath-sub">{x.subtitle}</p>
      </header>
      <p className="ath-notice ath-notice--gold"><CircleHelp aria-hidden="true" />{x.causalityNote}</p>

      <div className="ath-split">
        <section className="ath-card" aria-labelledby="xr-text">
          <header>
            <h3 className="ath-h3" id="xr-text" dir="auto">{xray.explanation?.title}</h3>
            <span className="ath-badge ath-badge--gold"><ScanSearch aria-hidden="true" />{fmt(x.findings, { count: xray.findings.length })}</span>
          </header>
          <p className="ath-xray-text" dir="auto">
            {segments.map((segment, i) =>
              segment.findingId ? (
                <button
                  key={i}
                  type="button"
                  className="ath-mark"
                  aria-pressed={segment.findingId === selectedId}
                  aria-label={fmt(x.highlightLabel, { index: segment.index, text: segment.text })}
                  onClick={() => selectFinding(segment.findingId)}
                >
                  {segment.text}<sup aria-hidden="true">{segment.index}</sup>
                </button>
              ) : (
                <span key={i}>{segment.text}</span>
              )
            )}
          </p>
          {xray.findings.length === 0 ? <p className="ath-small" style={{ marginTop: 12 }}>{x.noFindings}</p> : null}

          {xray.unlocated.length > 0 ? (
            <details style={{ marginTop: 14 }}>
              <summary className="ath-small" style={{ cursor: 'pointer' }}>{x.unlocated} ({xray.unlocated.length})</summary>
              <p className="ath-small">{x.unlocatedHelp}</p>
              <ul className="ath-bullets">
                {xray.unlocated.map((link, i) => <li key={i} dir="auto">“{link.trigger}” — <bdi>{link.learnerName}</bdi>: <GeneratedText text={link.description} /></li>)}
              </ul>
            </details>
          ) : null}
          {xray.unattributed.length > 0 ? (
            <details style={{ marginTop: 10 }}>
              <summary className="ath-small" style={{ cursor: 'pointer' }}>{x.unattributed} ({xray.unattributed.length})</summary>
              <ul className="ath-bullets">
                {xray.unattributed.map((link, i) => <li key={i} dir="auto"><bdi>{link.learnerName}</bdi>: <GeneratedText text={link.description} /></li>)}
              </ul>
            </details>
          ) : null}
        </section>

        <section className="ath-card" aria-labelledby="xr-detail" tabIndex={-1} ref={detailRef}>
          {!finding ? (
            <div className="ath-empty"><ScanSearch aria-hidden="true" /><p>{x.noFindings}</p></div>
          ) : (
            <div className="ath-stack ath-reveal" key={finding.id}>
              <header className="ath-row" style={{ justifyContent: 'space-between' }}>
                <h3 className="ath-h3" id="xr-detail">{x.passage} {finding.index}</h3>
                <span className="ath-badge ath-badge--aqua">{fmt(x.learnersAffected, { count: finding.learnerIds.length })}</span>
              </header>
              <blockquote className="ath-answer" dir="auto" style={{ margin: 0 }}><p className="ath-q">“{finding.passage}”</p></blockquote>

              <div className="ath-evidence-block">
                <header><span className="ath-badge ath-badge--bad">{t.v2.common.observed}</span><h4 className="ath-h3">{x.observedEvidence}</h4></header>
                <p className="ath-small">{x.observedHelp}</p>
                {finding.observedAnswers.length === 0 ? <p className="ath-small">{x.noObserved}</p> : (
                  <ul className="ath-detail-list">
                    {finding.observedAnswers.map((a) => (
                      <li key={`${a.learnerId}-${a.questionId}`} className="ath-answer">
                        <p className="ath-small"><bdi>{a.learnerName}</bdi> · <span dir="auto"><GeneratedText text={a.question} /></span></p>
                        <p dir="auto"><GeneratedText text={a.responseText} /></p>
                        <div className="ath-answer-meta">
                          {a.correctness ? <span className="ath-badge">{t.v2.classroom.correctness[a.correctness] ?? a.correctness}</span> : null}
                          {a.score !== null ? <span className="ath-badge ath-badge--muted ath-num">{a.score}/100</span> : null}
                          {a.reflectsMisconception ? <span className="ath-badge ath-badge--bad">{t.v2.classroom.reflectsMisconception}</span> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="ath-evidence-block">
                <header><span className="ath-badge ath-badge--gold">{t.v2.common.inferred}</span><h4 className="ath-h3">{x.inferredLink}</h4></header>
                <p className="ath-small">{x.inferredHelp}</p>
                <h5 className="ath-small" style={{ fontWeight: 700, margin: 0 }}>{x.whyProblematic}</h5>
                <ul className="ath-bullets">
                  {finding.inferredLinks.map((link, i) => (
                    <li key={i} dir="auto"><bdi>{link.learnerName}</bdi> — {link.concept ? <b><GeneratedText text={link.concept} />: </b> : null}<GeneratedText text={link.description} /></li>
                  ))}
                  {finding.observedAnswers.filter((a) => a.rationale).slice(0, 2).map((a, i) => (
                    <li key={`r-${i}`} dir="auto">{t.v2.classroom.graderNote} (<bdi>{a.learnerName}</bdi>): <GeneratedText text={a.rationale} /></li>
                  ))}
                </ul>
              </div>

              {entry.status === 'idle' || entry.status === 'error' ? (
                <div className="ath-stack" style={{ gap: 8 }}>
                  {entry.status === 'error' ? <p className="ath-notice ath-notice--bad" role="alert"><AlertTriangle aria-hidden="true" />{entry.error}</p> : null}
                  <button type="button" className="ath-btn ath-btn--primary" onClick={handleSuggest}>
                    <Sparkles aria-hidden="true" />{entry.status === 'error' ? t.v2.common.retry : x.suggest}
                  </button>
                </div>
              ) : null}
              {entry.status === 'loading' ? (
                <p className="ath-notice" role="status"><LoaderCircle aria-hidden="true" className="ai-spin" />{x.suggesting}</p>
              ) : null}
              {entry.status === 'ready' ? (
                <div className="ath-evidence-block ath-reveal">
                  <header>
                    <Sparkles aria-hidden="true" width={16} height={16} color="#2de3eb" />
                    <h4 className="ath-h3">{x.suggestion}</h4>
                    {entry.data.generatedBy === 'mock' ? <span className="ath-badge ath-badge--gold">{x.suggestionMock}</span> : null}
                    {entry.data.generatedBy === 'demo' ? <span className="ath-badge ath-badge--gold">{x.suggestionDemo}</span> : null}
                    {entry.decision === 'accepted' ? <span className="ath-badge ath-badge--good"><Check aria-hidden="true" />{t.v2.common.accepted}</span> : null}
                    {entry.decision === 'rejected' ? <span className="ath-badge ath-badge--bad">{t.v2.common.rejected}</span> : null}
                  </header>
                  <div className="ath-diff">
                    <del dir="auto">{entry.data.suggestion.originalPassage || finding.passage}</del>
                    {entry.editing ? (
                      <label className="ath-field">
                        <span>{x.editSuggestion}</span>
                        <textarea className="ath-textarea" style={{ minHeight: 110 }} dir="auto" value={entry.edited} onChange={(e) => updateEntry({ edited: e.target.value })} />
                      </label>
                    ) : (
                      <ins dir="auto">{entry.edited}</ins>
                    )}
                  </div>
                  <p className="ath-small" dir="auto"><b>{x.rationale}:</b> <GeneratedText text={entry.data.suggestion.rationale} /></p>
                  {entry.decision === 'pending' ? (
                    <div className="ath-row">
                      <button type="button" className="ath-btn ath-btn--primary ath-btn--sm" onClick={handleAccept} disabled={!entry.edited.trim()}>
                        <Check aria-hidden="true" />{t.v2.common.accept}
                      </button>
                      <button type="button" className="ath-btn ath-btn--sm" onClick={() => updateEntry({ editing: !entry.editing })} aria-pressed={entry.editing}>
                        <PencilLine aria-hidden="true" />{t.v2.common.edit}
                      </button>
                      <button type="button" className="ath-btn ath-btn--danger ath-btn--sm" onClick={() => updateEntry({ decision: 'rejected', editing: false })}>
                        <X aria-hidden="true" />{t.v2.common.reject}
                      </button>
                    </div>
                  ) : null}
                  {entry.decision === 'rejected' ? (
                    <button type="button" className="ath-btn ath-btn--ghost ath-btn--sm" onClick={() => updateEntry({ decision: 'pending' })}>
                      <RotateCcw aria-hidden="true" />{t.v2.common.edit}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <section className="ath-card" aria-labelledby="xr-draft">
        <header>
          <h3 className="ath-h3" id="xr-draft">{x.draftTitle}</h3>
          <span className="ath-badge ath-badge--muted">{fmt(x.changes, { count: applied.length })}</span>
        </header>
        <p className="ath-small">{x.draftHelp}</p>
        {mode === 'demo' ? <p className="ath-small" style={{ color: 'var(--ath-gold)' }}>{x.demoSaveNote}</p> : null}
        <label className="ath-field" style={{ marginTop: 10 }}>
          <span>{x.draftTitle}</span>
          <textarea className="ath-textarea" dir="auto" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={Boolean(saved)} />
        </label>
        <label className="ath-field" style={{ marginTop: 10 }}>
          <span>{x.changeSummary}</span>
          <input className="ath-input" dir="auto" value={summary} maxLength={2000} onChange={(e) => setSummary(e.target.value)} disabled={Boolean(saved)} />
        </label>
        <div className="ath-row" style={{ marginTop: 12 }}>
          {!saved ? (
            <>
              <button type="button" className="ath-btn ath-btn--primary" onClick={handleSave} disabled={!dirty || saving || !draft.trim()} aria-disabled={!dirty}>
                {saving ? <LoaderCircle aria-hidden="true" className="ai-spin" /> : <Save aria-hidden="true" />}
                {saving ? x.savingVersion : x.saveVersion}
              </button>
              <button type="button" className="ath-btn ath-btn--ghost" onClick={handleReset} disabled={!dirty || saving}>
                <RotateCcw aria-hidden="true" />{x.resetDraft}
              </button>
              {!dirty ? <span className="ath-small">{x.noChanges}</span> : null}
            </>
          ) : (
            <>
              <p className="ath-notice ath-notice--good" role="status" style={{ flex: '1 1 320px' }}><Check aria-hidden="true" /><span>{x.savedVersion} <bdi><b>{saved.title}</b></bdi></span></p>
              {retest ? (
                <button type="button" className="ath-btn ath-btn--gold" onClick={handleRetest} disabled={retesting}>
                  {retesting ? <LoaderCircle aria-hidden="true" className="ai-spin" /> : <FlaskConical aria-hidden="true" />}
                  {retesting ? x.retesting : x.retest}
                </button>
              ) : null}
            </>
          )}
        </div>
        {saved && retest ? <p className="ath-small" style={{ marginTop: 8 }}>{x.retestHelp}</p> : null}
      </section>
    </div>
  );
}
