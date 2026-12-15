import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { AtherMark } from '../components/AtherMark.jsx';

/**
 * Entry of the guided demo: switches this browser tab into demo mode and opens the first
 * step of the real experiment flow, pre-filled with prepared data.
 */
export function DemoStartPage() {
  const { enterDemo } = useAuth();
  const { t } = useLocale();
  const navigate = useNavigate();

  useEffect(() => {
    enterDemo();
    const timer = setTimeout(() => navigate('/experiments/new', { replace: true }), 650);
    return () => clearTimeout(timer);
  }, [enterDemo, navigate]);

  return (
    <div className="ath-demo-launch" role="status" aria-live="polite">
      <div className="ath-demo-launch-orb" aria-hidden="true"><AtherMark className="landing-brand-mark" /></div>
      <p>{t.v2.demo.starting}</p>
    </div>
  );
}
