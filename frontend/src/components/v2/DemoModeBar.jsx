import { LogOut, Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useLocale } from '../../i18n/LocaleContext.jsx';
import { endDemo } from '../../demo/demoMode.js';

// Leaving the demo reloads the destination so no demo state stays in memory, and a real
// session (if this browser had one) resumes cleanly.
function leaveTo(path) {
  endDemo();
  window.location.assign(path);
}

/** Persistent banner shown on every page while the guided demo is open. */
export function DemoModeBar() {
  const { isDemo } = useAuth();
  const { t } = useLocale();
  if (!isDemo) return null;
  const d = t.v2.demo;
  return (
    <div className="ath-demo-bar" role="note" aria-label={d.badge}>
      <span className="ath-demo-bar-badge"><Sparkles aria-hidden="true" />{d.badge}</span>
      <p>{d.banner}</p>
      <div className="ath-demo-bar-actions">
        <a href="/register" onClick={(event) => { event.preventDefault(); leaveTo('/register'); }} className="ath-demo-bar-cta"><UserPlus aria-hidden="true" />{d.createAccount}</a>
        <button type="button" onClick={() => leaveTo('/')}><LogOut aria-hidden="true" />{d.exit}</button>
      </div>
    </div>
  );
}
