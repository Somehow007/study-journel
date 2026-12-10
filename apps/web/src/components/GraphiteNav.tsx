import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import {
  BarChart3,
  CalendarDays,
  Clock3,
  ListChecks,
  Search,
  Settings,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { formatDate } from '../lib/dateUtils';

type NavKey = 'today' | 'plan' | 'calendar' | 'stats' | 'memory' | 'search' | 'settings';

interface NavItem {
  key: NavKey;
  to: string;
  label: string;
  icon: LucideIcon;
}

function todayTo(): string {
  return `/day/${formatDate(new Date())}`;
}

function navItems(): NavItem[] {
  return [
    { key: 'today', to: todayTo(), label: '今日', icon: Sun },
    { key: 'plan', to: '/plan', label: '计划', icon: ListChecks },
    { key: 'calendar', to: '/', label: '日历', icon: CalendarDays },
    { key: 'stats', to: '/stats', label: '统计', icon: BarChart3 },
    { key: 'memory', to: '/memory', label: '时光', icon: Clock3 },
  ];
}

function activeNav(pathname: string): NavKey {
  if (pathname.startsWith('/day/')) return 'today';
  if (pathname.startsWith('/plan')) return 'plan';
  if (pathname === '/') return 'calendar';
  if (pathname.startsWith('/stats') || pathname.startsWith('/annual')) return 'stats';
  if (pathname.startsWith('/memory')) return 'memory';
  if (pathname.startsWith('/search')) return 'search';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'calendar';
}

const CRUMB: Record<NavKey, [string, string]> = {
  today: ['今日', 'TODAY'],
  plan: ['计划', 'PLAN'],
  calendar: ['日历', 'CALENDAR'],
  stats: ['统计', 'STATS'],
  memory: ['时光', 'MEMORY'],
  search: ['搜索', 'SEARCH'],
  settings: ['设置', 'SETTINGS'],
};

function dateCrumb() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const week = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${week}`;
}

function mobileDateCrumb() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const week = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
  return `${p(d.getMonth() + 1)}.${p(d.getDate())} ${week}`;
}

function Logo() {
  return (
    <Link to={todayTo()} className="ga-logo" aria-label="回到今日">
      考
    </Link>
  );
}

/** A 石墨桌面 Rail：64px 纯图标导航，底部搜索/设置（SPEC-A §3） */
export function GraphiteRail() {
  const { pathname } = useLocation();
  const active = activeNav(pathname);
  return (
    <nav className="ga-rail" aria-label="主导航">
      <Logo />
      {navItems().map(({ key, to, label, icon: Icon }) => (
        <Link key={key} to={to} className={`ga-ri${active === key ? ' on' : ''}`} aria-label={label} title={label}>
          <Icon size={19} strokeWidth={1.7} />
        </Link>
      ))}
      <div className="ga-rail-spacer" />
      <Link to="/search" className={`ga-ri${active === 'search' ? ' on' : ''}`} aria-label="搜索" title="搜索">
        <Search size={19} strokeWidth={1.7} />
      </Link>
      <Link to="/settings" className={`ga-ri${active === 'settings' ? ' on' : ''}`} aria-label="设置" title="设置">
        <Settings size={19} strokeWidth={1.7} />
      </Link>
    </nav>
  );
}

/** A 石墨桌面顶栏：等宽 crumb + 右侧搜索入口 */
export function GraphiteTopbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const active = activeNav(pathname);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        navigate('/search');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);
  return (
    <header className="ga-topbar">
      <div className="ga-crumb">
        JOURNAL / <b>{CRUMB[active][0]}</b> · {dateCrumb()}
      </div>
      <Link to="/search" className="ga-kbd">
        <Search size={13} strokeWidth={1.7} />
        <span>搜索记录、科目、日记…</span>
        <kbd>⌘K</kbd>
      </Link>
    </header>
  );
}

/** A 石墨手机页头：页面 crumb + 搜索/设置/橙色 logo（概念稿无独立系统头，功能入口保留为图标） */
export function GraphiteMobileHead() {
  const { pathname } = useLocation();
  const active = activeNav(pathname);
  return (
    <header className="ga-mhead">
      <div className="ga-mcrumb">
        {CRUMB[active][1]} · {mobileDateCrumb()}
      </div>
      <div className="ga-mhead-right">
        <Link to="/search" className="ga-micon" aria-label="搜索">
          <Search size={18} strokeWidth={1.7} />
        </Link>
        <Link to="/settings" className="ga-micon" aria-label="设置">
          <Settings size={18} strokeWidth={1.7} />
        </Link>
        <Logo />
      </div>
    </header>
  );
}

/** A 石墨手机底部 Tab：图标 + 10px 标签，激活橙色（SPEC-A §3） */
export function GraphiteBottomNav() {
  const { pathname } = useLocation();
  const active = activeNav(pathname);
  return (
    <nav className="journal-bottom-nav ga-tabbar" aria-label="底部导航">
      {navItems().map(({ key, to, label, icon: Icon }) => (
        <Link key={key} to={to} className={active === key ? 'on' : ''} aria-label={label}>
          <Icon size={20} strokeWidth={1.7} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
