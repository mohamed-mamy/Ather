import { ChartNoAxesColumnIncreasing, Globe, Grid3x3, ScanSearch, Scale, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../i18n/LocaleContext.jsx';

export const INSIGHT_TABS = ['classroom', 'heatmap', 'xray', 'impact'];
const ICONS = { overview: ChartNoAxesColumnIncreasing, classroom: UsersRound, heatmap: Grid3x3, xray: ScanSearch, impact: Scale };

/**
 * hrefFor(tab) returns the link target for 'overview' | 'classroom' | 'heatmap' | 'xray' | 'impact'.
 */
export function InsightsTabs({ active, hrefFor, localeToggle = false }) {
  const { t, toggleLocale } = useLocale();
  return (
    <nav className="ath-tabs" aria-label={t.v2.tabs.label}>
      {['overview', ...INSIGHT_TABS].map((tab) => {
        const Icon = ICONS[tab];
        return (
          <Link key={tab} className="ath-tab" to={hrefFor(tab)} aria-current={active === tab ? 'page' : undefined}>
            <Icon aria-hidden="true" />
            <span>{t.v2.tabs[tab]}</span>
          </Link>
        );
      })}
      {localeToggle ? (
        <button type="button" className="ath-tab ath-tab--locale" onClick={toggleLocale} aria-label={t.langSwitchAria}>
          <Globe aria-hidden="true" /><span>{t.langSwitch}</span>
        </button>
      ) : null}
    </nav>
  );
}
