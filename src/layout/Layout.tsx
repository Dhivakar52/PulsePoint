import React, { useState, useCallback, useEffect, Suspense } from 'react';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import { Outlet, useLocation } from 'react-router-dom';
import ErrorBoundary from '../components/ErrorBoundary';
import FullPageLoader from '../components/FullPageLoader';
import PageLoader from '../components/PageLoader';

const InitialRouteReadySignal: React.FC<{ onReady: () => void }> = ({
  onReady,
}) => {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
};

const Layout: React.FC = () => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hasLoadedInitialRoute, setHasLoadedInitialRoute] = useState(false);
  const location = useLocation();

  const handleInitialRouteReady = useCallback(() => {
    setHasLoadedInitialRoute(true);
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => !prev);
  };

  const toggleMobileMenu = () => {
    setMobileMenuOpen((prev) => !prev);
  };

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden">
      <Sidebar
        isCollapsed={sidebarCollapsed}
        isMobileOpen={mobileMenuOpen}
        onToggle={toggleSidebar}
        onMobileClose={closeMobileMenu}
      />

      <div className="flex-1 flex flex-col h-full bg-slate-50 overflow-hidden min-w-0">
        <Header
          onToggleSidebar={toggleSidebar}
          onMobileMenuToggle={toggleMobileMenu}
        />
        <main className="flex-1 overflow-auto">
          <ErrorBoundary resetKeys={[location.pathname]}>
            <Suspense
              fallback={hasLoadedInitialRoute ? <PageLoader /> : <FullPageLoader />}
            >
              <InitialRouteReadySignal onReady={handleInitialRouteReady} />
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

export default Layout;
