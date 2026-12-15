import { useEffect, useState } from 'react';
import {
  ChartNoAxesColumnIncreasing,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  FlaskConical,
  Globe,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  UserCog,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useLocale } from '../i18n/LocaleContext.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { AtherMark } from '../components/AtherMark.jsx';
import { experimentsApi } from '../api/experiments.api.js';
import { DemoModeBar } from '../components/v2/DemoModeBar.jsx';
import { endDemo } from '../demo/demoMode.js';

function routeFamily(pathname) {
  return pathname
    .replace(/\/insights(?:\/[^/]+)?$/, '/insights')
    .replace(/^(\/runs\/[^/]+)\/(?:results|comparison|recommendations|learners(?:\/[^/]+)?)$/, '$1/report');
}

export function TeacherLayout() {
  const { t, toggleLocale, dir } = useLocale();
  const { user, signOut, isDemo } = useAuth();
  const location = useLocation();
  const pathname = location.pathname;
  const isDashboard = pathname === '/dashboard';
  const isExperimentIndex = pathname === '/history';
  const isConceptStep = pathname === '/experiments/new' || /^\/experiments\/[^/]+\/edit$/.test(pathname);
  const isExplanationStep = /^\/experiments\/[^/]+\/explanations$/.test(pathname);
  const isLearnerStep = /^\/experiments\/[^/]+\/learners$/.test(pathname);
  const isReviewStep = /^\/experiments\/[^/]+\/review$/.test(pathname);
  const isRunStatus = /^\/runs\/[^/]+$/.test(pathname);
  const isLearnerReport = /^\/runs\/[^/]+\/learners(?:\/[^/]+)?\/?$/.test(pathname);
  const isReportPage = /^\/runs\/[^/]+\/(?:results|comparison|recommendations|insights(?:\/[^/]+)?)\/?$/.test(pathname);
  const isReport = isReportPage || isLearnerReport;
  const isExperimentFlow = isConceptStep || isExplanationStep || isLearnerStep || isReviewStep;
  const isExperimentJourney = /^\/experiments\/(?:new|[^/]+(?:\/edit|\/explanations|\/learners|\/review)?)$/.test(pathname);
  const isProfile = /^\/profile\/?$/.test(pathname);
  const isDarkWorkspace = isProfile || isDashboard || isExperimentIndex || isExperimentJourney || isExperimentFlow || isRunStatus || isLearnerReport || isReportPage;
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [openDashboardMenu, setOpenDashboardMenu] = useState('');
  const [dashboardExperiments, setDashboardExperiments] = useState([]);

  function goBackInJourney() {
    if (typeof window !== 'undefined' && window.history.state?.idx > 0) {
      navigate(-1);
      return;
    }
    const runMatch = pathname.match(/^\/runs\/([^/]+)/);
    const experimentMatch = pathname.match(/^\/experiments\/([^/]+)/);
    const fallback = runMatch
      ? pathname === `/runs/${runMatch[1]}` ? '/history' : `/runs/${runMatch[1]}`
      : pathname.endsWith('/review')
        ? `/experiments/${experimentMatch?.[1]}/learners`
        : pathname.endsWith('/learners')
          ? `/experiments/${experimentMatch?.[1]}/explanations`
          : pathname.endsWith('/explanations')
            ? `/experiments/${experimentMatch?.[1]}/edit`
            : pathname.endsWith('/edit')
              ? `/experiments/${experimentMatch?.[1]}`
              : '/dashboard';
    navigate(fallback, { replace: true });
  }

  useEffect(() => {
    if (!isDarkWorkspace || isReport) return undefined;
    let cancelled = false;
    Promise.resolve()
      .then(() => experimentsApi.list({ page: 1, limit: 20, sortBy: 'updatedAt', sortOrder: 'desc' }))
      .then((result) => {
        if (!cancelled) setDashboardExperiments(result.items);
      })
      .catch(() => {
        if (!cancelled) setDashboardExperiments([]);
      });
    return () => { cancelled = true; };
  }, [isDarkWorkspace, isReport]);

  const navItems = isDarkWorkspace ? [
    { to: '/dashboard', label: t.nav.dashboard, Icon: Home },
    { to: '/history', label: t.nav.experiments, Icon: FlaskConical },
    { menu: 'reports', label: t.nav.reports, Icon: ChartNoAxesColumnIncreasing },
  ] : [
    { to: '/dashboard', label: t.nav.dashboard, Icon: LayoutDashboard },
    { to: '/history', label: t.nav.history, Icon: History },
    { to: '/profile', label: t.nav.profile, Icon: UserCog },
  ];
  const reportExperiments = dashboardExperiments.filter((experiment) => experiment.latestCompletedRunId);

  async function handleSignOut() {
    setSigningOut(true);
    if (isDemo) {
      endDemo();
      window.location.assign('/');
      return;
    }
    await signOut();
    setSigningOut(false);
    navigate('/login', { replace: true });
  }

  return (
    <div className={isDarkWorkspace ? 'teacher-dashboard-shell' : 'flex min-h-screen flex-col bg-[#f6f5f0] text-[#142326]'}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:rounded-lg focus:bg-[#0d5c57] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        {t.skipToContent}
      </a>
      <DemoModeBar />

      {isReport ? null : isExperimentJourney ? (
        <header className="experiment-journey-header">
          <button type="button" onClick={goBackInJourney} aria-label={t.nav.backPrevious}>
            {dir === 'rtl' ? <ArrowRight aria-hidden="true" /> : <ArrowLeft aria-hidden="true" />}<span>{t.nav.backPrevious}</span>
          </button>
        </header>
      ) : <header className={isDarkWorkspace ? 'teacher-dashboard-header' : 'sticky top-0 z-30 border-b border-[#e2dfd6] bg-white'}>
        <div className={isDarkWorkspace ? 'teacher-dashboard-topbar' : 'mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6'}>
          <div className={isDarkWorkspace ? 'contents' : 'flex items-center gap-6'}>
            <Link
              to="/dashboard"
              className={isDarkWorkspace ? 'teacher-dashboard-brand' : 'inline-flex items-center gap-2.5 text-[#142326] no-underline'}
            >
              {isDarkWorkspace ? <><AtherMark className="landing-brand-mark" /><span>ATHER</span></> : (
                <>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0d5c57] text-white">
                    <FlaskConical className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="flex items-baseline gap-2">
                    <span className="text-lg font-bold tracking-tight">{t.brand}</span>
                    <span className="text-xs font-medium text-[#5f7174]">{t.brandLatin}</span>
                  </span>
                </>
              )}
            </Link>

            <nav aria-label="Workspace" className={isDarkWorkspace ? 'teacher-dashboard-nav' : 'hidden items-center gap-1 md:flex'}>
              {navItems.map(({ to, menu, label, Icon }) => menu ? (
                <div className="teacher-dashboard-nav-menu" key={menu}>
                  <button
                    type="button"
                    className={`teacher-dashboard-nav-link${openDashboardMenu === menu || (menu === 'reports' && (isReportPage || isLearnerReport)) ? ' is-active' : ''}`}
                    aria-expanded={openDashboardMenu === menu}
                    onClick={() => setOpenDashboardMenu((current) => current === menu ? '' : menu)}
                  >
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                    <ChevronDown aria-hidden="true" className="dashboard-nav-chevron" />
                  </button>
                  {openDashboardMenu === menu ? (
                    <div className="teacher-dashboard-nav-popover">
                      <p>{t.dashboard.chooseReport}</p>
                      {reportExperiments.length ? (
                        reportExperiments.map((experiment) => (
                          <Link key={experiment.id} to={`/runs/${experiment.latestCompletedRunId}/results`} onClick={() => setOpenDashboardMenu('')}>
                            <span>{experiment.title}</span><small>{t.dashboard.latestReport}</small>
                          </Link>
                        ))
                      ) : <span className="teacher-dashboard-nav-empty">{t.dashboard.noReports}</span>}
                    </div>
                  ) : null}
                </div>
              ) : (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    isDarkWorkspace
                      ? `teacher-dashboard-nav-link${(isActive || ((isExperimentFlow || isRunStatus) && to === '/history')) ? ' is-active' : ''}`
                      : [
                          'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-[#e6f2f0] text-[#0b4743]'
                            : 'text-[#44575a] hover:bg-[#eeece4] hover:text-[#142326]',
                        ].join(' ')
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className={isDarkWorkspace ? 'teacher-dashboard-account' : 'hidden items-center gap-2.5 md:flex'}>
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t.langSwitchAria}
              className={isDarkWorkspace ? 'teacher-dashboard-language' : 'inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-[#f6f5f0] px-3 py-1.5 text-xs font-medium text-[#142326] hover:border-[#c9c4b8] hover:bg-[#eeece4]'}
            >
              <Globe className={`h-3.5 w-3.5 ${isDarkWorkspace ? 'text-cyan-300' : 'text-[#0d5c57]'}`} aria-hidden="true" />
              <span>{t.langSwitch}</span>
            </button>

            {user && isDarkWorkspace ? (
              <Link to="/profile" className="teacher-dashboard-user" aria-label={t.nav.profile} aria-current={isProfile ? 'page' : undefined}>
                <span className="teacher-dashboard-avatar" aria-hidden="true">{user.fullName?.trim().at(0)?.toUpperCase() || <UserRound />}</span>
                <span className="max-w-[130px] truncate">{user.fullName}</span>
                <ChevronDown aria-hidden="true" />
              </Link>
            ) : user ? (
              <span className="max-w-[180px] truncate text-xs font-medium text-[#44575a]">
                {user.fullName}
              </span>
            ) : null}

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className={isDarkWorkspace ? 'teacher-dashboard-signout' : 'inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-white px-3 py-1.5 text-sm font-medium text-[#142326] hover:border-[#c9c4b8] hover:bg-[#f6f5f0] disabled:opacity-60'}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{signingOut ? t.nav.signingOut : t.nav.signOut}</span>
            </button>
          </div>

          <div className={isDarkWorkspace ? 'teacher-dashboard-mobile-tools' : 'flex items-center gap-2 md:hidden'}>
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t.langSwitchAria}
              className={isDarkWorkspace ? 'teacher-dashboard-mobile-language' : 'inline-flex items-center gap-1 rounded-lg border border-[#e2dfd6] bg-[#f6f5f0] px-2.5 py-1.5 text-xs font-medium text-[#142326]'}
            >
              <Globe className={`h-3.5 w-3.5 ${isDarkWorkspace ? 'text-cyan-300' : 'text-[#0d5c57]'}`} aria-hidden="true" />
              <span>{t.langSwitch}</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? t.nav.closeMenu : t.nav.openMenu}
              className={isDarkWorkspace ? 'teacher-dashboard-menu-toggle' : 'inline-flex items-center justify-center rounded-lg border border-[#e2dfd6] p-2 text-[#142326] hover:bg-[#f6f5f0]'}
            >
              {menuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div className={isDarkWorkspace ? 'teacher-dashboard-mobile-menu' : 'border-t border-[#e2dfd6] bg-white px-4 py-3 md:hidden'}>
            <nav aria-label="Mobile workspace" className="flex flex-col gap-1">
              {navItems.map(({ to, menu, label, Icon }) => menu ? (
                <div key={menu}>
                  <button
                    type="button"
                    className={`teacher-dashboard-mobile-link w-full${(menu === 'reports' && (isReportPage || isLearnerReport)) ? ' is-active' : ''}`}
                    aria-expanded={openDashboardMenu === menu}
                    onClick={() => setOpenDashboardMenu((current) => current === menu ? '' : menu)}
                  >
                    <Icon aria-hidden="true" /><span>{label}</span><ChevronDown aria-hidden="true" />
                  </button>
                  {openDashboardMenu === menu ? (
                    <div className="teacher-dashboard-mobile-submenu">
                      {reportExperiments.length ? (
                        reportExperiments.map((experiment) => (
                          <Link
                            key={experiment.id}
                            to={`/runs/${experiment.latestCompletedRunId}/results`}
                            onClick={() => { setOpenDashboardMenu(''); setMenuOpen(false); }}
                          >
                            {experiment.title}
                          </Link>
                        ))
                      ) : <span>{t.dashboard.noReports}</span>}
                    </div>
                  ) : null}
                </div>
              ) : (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) => [
                    isDarkWorkspace ? 'teacher-dashboard-mobile-link' : 'inline-flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium',
                    (isActive || ((isConceptStep || isReviewStep || isRunStatus) && to === '/history'))
                      ? (isDarkWorkspace ? 'is-active' : 'bg-[#e6f2f0] text-[#0b4743]')
                      : (isDarkWorkspace ? '' : 'text-[#44575a] hover:bg-[#eeece4] hover:text-[#142326]'),
                  ].join(' ')}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" /><span>{label}</span>
                </NavLink>
              ))}
              {isDarkWorkspace && (
                <NavLink to="/profile" onClick={() => setMenuOpen(false)}
                  className={`teacher-dashboard-mobile-link${isProfile ? ' is-active' : ''}`}>
                  <UserCog aria-hidden="true" /><span>{t.nav.profile}</span>
                </NavLink>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className={isDarkWorkspace ? 'teacher-dashboard-mobile-signout' : 'mt-2 inline-flex items-center gap-2.5 rounded-lg border border-[#e2dfd6] px-3 py-2.5 text-start text-sm font-medium text-[#142326] hover:bg-[#f6f5f0]'}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{signingOut ? t.nav.signingOut : t.nav.signOut}</span>
              </button>
            </nav>
          </div>
        ) : null}
      </header>}

      <main id="main-content" className={isDarkWorkspace ? `teacher-dashboard-main${isDashboard ? ' teacher-dashboard-home-main' : ''}${isExperimentIndex ? ' teacher-history-main' : ''}${isConceptStep ? ' teacher-concept-main' : ''}${isExplanationStep ? ' teacher-explanation-main' : ''}${isLearnerStep ? ' teacher-learner-main' : ''}${isReviewStep ? ' teacher-review-main' : ''}${isRunStatus ? ' teacher-run-status-main' : ''}${isLearnerReport ? ' teacher-learner-report-main' : ''}${isReportPage ? ' teacher-report-main' : ''}` : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6'}>
        {isReport && (
          <div className="report-return">
            <Link to="/dashboard">
              {dir === 'rtl' ? <ArrowRight aria-hidden="true" /> : <ArrowLeft aria-hidden="true" />}
              {t.notFound.backDashboard}
            </Link>
          </div>
        )}
        {/* Keyed by page (not by tab or report section) so each new page animates in
            without remounting tab switches. */}
        <div key={routeFamily(pathname)} className="ath-route-enter">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
