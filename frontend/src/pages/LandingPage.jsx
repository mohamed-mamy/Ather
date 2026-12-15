import {
  ArrowRight,
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Lightbulb,
  Play,
  Settings,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useLocale } from '../i18n/LocaleContext.jsx';

function LearningDiagram() {
  return (
    <div className="landing-diagram" aria-hidden="true">
      <div className="landing-orbit landing-orbit-outer" />
      <div className="landing-orbit landing-orbit-middle" />
      <div className="landing-orbit landing-orbit-inner" />
      <svg className="landing-connections" viewBox="0 0 600 560" fill="none">
        <path d="M147 129 C280 132 348 179 350 263" />
        <path d="M117 305 C221 309 269 293 307 293" />
        <path d="M178 468 C282 444 337 400 350 342" />
        <circle cx="147" cy="129" r="8" />
        <circle cx="117" cy="305" r="8" />
        <circle cx="178" cy="468" r="8" />
        <circle className="landing-star" cx="528" cy="178" r="3" />
        <circle className="landing-star" cx="488" cy="485" r="3" />
        <circle className="landing-star" cx="28" cy="299" r="3" />
      </svg>
      <div className="landing-node landing-node-user"><UserRound /></div>
      <div className="landing-node landing-node-book"><BookOpen /></div>
      <div className="landing-node landing-node-settings"><Settings /></div>
      <div className="landing-core"><Lightbulb /></div>
    </div>
  );
}

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const { dir, t } = useLocale();
  const isArabic = dir === 'rtl';
  const copy = isArabic
    ? {
        title: 'اختبر أسلوب شرحك قبل أن يصل إلى الصف.',
        subtitle: 'قارن استجابات المتعلمين الافتراضيين لكل شرح، واكتشف لماذا ينجح أحدها أكثر.',
        cta: isAuthenticated ? 'انتقل إلى لوحة التحكم' : 'ابدأ تجربة',
        how: 'اكتشف كيف يعمل',
        steps: ['أضف مفهوماً', 'اختبر الشروحات', 'افهم الأثر'],
        caveat: 'تدعم محاكاة الذكاء الاصطناعي قرارات التدريس، لكنها لا تتنبأ باستجابة كل متعلم حقيقي.',
      }
    : {
        title: 'Test your teaching before it reaches the classroom.',
        subtitle: 'Compare how virtual learners respond to each explanation—and see why one works better.',
        cta: isAuthenticated ? 'Go to your dashboard' : 'Start an experiment',
        how: 'See how it works',
        steps: ['Add a concept', 'Test explanations', 'Understand the impact'],
        caveat: 'AI simulations support teaching decisions; they do not predict every real learner.',
      };

  return (
    <div className="landing-page">
      <section className="landing-hero" aria-labelledby="landing-title">
        <LearningDiagram />
        <div className="landing-copy">
          <h1 id="landing-title">{copy.title}</h1>
          <p className="landing-subtitle">{copy.subtitle}</p>
          <div className="landing-actions">
            <Link className="landing-primary" to={isAuthenticated ? '/dashboard' : '/register'}>
              <span>{copy.cta}</span>
              <ArrowRight aria-hidden="true" />
            </Link>
            <a className="landing-secondary" href="#how-it-works">{copy.how}</a>
          </div>
          <Link className="landing-demo-cta" to="/demo" style={{ marginTop: 18 }}>
            <Sparkles aria-hidden="true" />
            <span>{t.v2.demo.cta}</span>
            <small>{t.v2.demo.ctaSub}</small>
          </Link>
        </div>
      </section>

      <section className="landing-process" id="how-it-works" aria-label="How it works">
        <div className="landing-step">
          <span className="landing-step-icon"><ChartNoAxesColumnIncreasing /></span>
          <span>{copy.steps[0]}</span>
        </div>
        <span className="landing-step-connector" aria-hidden="true"><i /><ArrowRight /><i /></span>
        <div className="landing-step">
          <span className="landing-step-icon"><Play /></span>
          <span>{copy.steps[1]}</span>
        </div>
        <span className="landing-step-connector" aria-hidden="true"><i /><ArrowRight /><i /></span>
        <div className="landing-step">
          <span className="landing-step-icon"><Lightbulb /></span>
          <span>{copy.steps[2]}</span>
        </div>
      </section>

      <p className="landing-caveat" id="about-ather">
        {copy.caveat}
      </p>
    </div>
  );
}
