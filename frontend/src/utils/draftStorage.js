/**
 * Device-local wizard drafts. Every key is scoped to the signed-in account id, so a draft
 * written by one account can never be read by another account on the same browser.
 * Drafts expire after DRAFT_TTL_MS and are removed as soon as the experiment is created.
 */
const PREFIX = 'ather:draft:v1';
export const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export function draftKey(userId, scope) {
  if (!userId || !scope) return null;
  return `${PREFIX}:${userId}:${scope}`;
}

function storage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readDraft(userId, scope, now = Date.now()) {
  const key = draftKey(userId, scope);
  const store = storage();
  if (!key || !store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.userId !== userId || typeof parsed.savedAt !== 'number' || now - parsed.savedAt > DRAFT_TTL_MS) {
      store.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    store.removeItem(key);
    return null;
  }
}

export function writeDraft(userId, scope, data, now = Date.now()) {
  const key = draftKey(userId, scope);
  const store = storage();
  if (!key || !store) return null;
  const record = { ...data, userId, savedAt: now };
  try {
    store.setItem(key, JSON.stringify(record));
    return record;
  } catch {
    return null; // quota or privacy mode: autosave is best-effort
  }
}

export function clearDraft(userId, scope) {
  const key = draftKey(userId, scope);
  const store = storage();
  if (!key || !store) return;
  try {
    store.removeItem(key);
  } catch {
    // ignore
  }
}

export function hasMeaningfulExperimentValues(values) {
  if (!values) return false;
  const text = ['title', 'subject', 'educationLevel', 'concept', 'description'].some((k) => String(values[k] ?? '').trim());
  const lists = [...(values.learningObjectives ?? []), ...(values.prerequisites ?? [])].some((v) => String(v ?? '').trim());
  return text || lists;
}
