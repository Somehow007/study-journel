import { Outlet, useLocation } from 'react-router-dom';
import { TopNav, MobileHead } from './NotebookNav';
import BottomNav from './BottomNav';
import { GraphiteBottomNav, GraphiteMobileHead, GraphiteRail, GraphiteTopbar } from './GraphiteNav';
import ToastHost from './ToastHost';
import ConfirmHost from './ui/ConfirmDialog';
import { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { themeConcept } from '../lib/theme';

export default function Layout() {
  const location = useLocation();
  const { theme } = useApp();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  if (themeConcept(theme) === 'graphite') {
    return (
      <div className="ga-shell relative z-10 min-h-screen">
        <GraphiteRail />
        <div className="ga-body">
          <GraphiteTopbar />
          <main ref={mainRef} className="ga-main flex-1 overflow-y-auto pb-[var(--journal-bottom-nav)] md:pb-0">
            <GraphiteMobileHead />
            <Outlet />
          </main>
        </div>

        <GraphiteBottomNav />
        <ToastHost />
        <ConfirmHost />
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-screen">
      <TopNav />
      <main ref={mainRef} className="nb-mobile-paper flex-1 overflow-y-auto pb-[var(--journal-bottom-nav)] md:pb-0">
        <MobileHead />
        <div className="mx-auto" style={{ maxWidth: 1600 }}>
          <Outlet />
        </div>
      </main>

      <BottomNav />
      <ToastHost />
      <ConfirmHost />
    </div>
  );
}
