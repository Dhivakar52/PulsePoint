import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import Layout from './layout/Layout';
import Login from './pages/auth/Login/LoginPage';
import CreateAccount from './pages/auth/Login/CreateAccount';
import Verify from './pages/auth/Login/Verify';
import LoginOtpPage from './pages/auth/Login/LoginOtpPage';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import FullPageLoader from './components/FullPageLoader';
import { Toaster } from './components/ui/sonner';
import { getAllowedRoles, menuConfig } from './config/menu.config';
import { useAuthStore } from './store/useAuthStore';

// -------------------------
// Lazy-loaded page components (Code Splitting)
// -------------------------
const HomePage = lazy(() => import('./pages/HomePage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationPage'));
const SelfNominationPage = lazy(() => import('./pages/SelfNominationPage'));
const NominationPage = lazy(() => import('./pages/NominationPage'));
const ProfileCardPage = lazy(() => import('./pages/ProfileCardPage'));
const ModifyRequestPage = lazy(() => import('./pages/ModifyRequestPage'));
const InvitePage = lazy(() => import('./pages/InvitePage'));
const InboxPage = lazy(() => import('./pages/InboxPage'));
const TicketPage = lazy(() => import('./pages/TicketPage'));
const RedemptionPage = lazy(() => import('./pages/RedemptionPage'));
const SurveyResponsePage = lazy(() => import('./pages/SurveyResponsePage'));
const SearchPatientPage = lazy(() => import('./pages/SearchPatientPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const SurveyConfigurationPage = lazy(() => import('./pages/SurveyConfigurationPage'));
const ModulePlaceholderPage = lazy(() => import('./pages/ModulePlaceholderPage'));

// -------------------------
// Backward Compatibility Helper: Redirect /my-nominations/:id -> /my-request/:id
// -------------------------
const NominationRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/my-request/${id}` : '/my-request'} replace />;
};

// -------------------------
// Main page components map
// -------------------------
const pageComponents: Record<string, React.ComponentType> = {
  Home: HomePage,
  Notifications: NotificationsPage,
};

// -------------------------
// Survey & Settings placeholder routes derived from menuConfig
// (/dashboard reuses HomePage; /inbox, /invite, /ticket, /redemption, /survey-response, /search-patient render dedicated screens)
// -------------------------
const menuPlaceholderRoutes = menuConfig.flatMap((section) =>
  section.items
    .filter(
      (item) =>
        item.url !== '/dashboard' &&
        item.url !== '/inbox' &&
        item.url !== '/invite' &&
        item.url !== '/ticket' &&
        item.url !== '/redemption' &&
        item.url !== '/survey-response' &&
        item.url !== '/search-patient' &&
        item.url !== '/users' &&
        item.url !== '/survey-configuration'
    )
    .map((item) => ({
      sectionTitle: section.title,
      item,
    }))
);

// -------------------------
// App Component
// -------------------------
const App: React.FC = () => {
  const userRole = useAuthStore((state) => state.userRole);
  const roleId = useAuthStore((state) => state.roleId);
  const setUserRole = useAuthStore((state) => state.setUserRole);

  return (
    <ErrorBoundary>
      <Toaster />
      <Router>
        <Routes>
          {/* Public auth routes */}
          <Route path="/" element={<Login setUserRole={setUserRole} />} />
          <Route path="/login" element={<Login setUserRole={setUserRole} />} />
          <Route path="/create-account" element={<CreateAccount />} />
          <Route
            path="/verify-account"
            element={<Verify setUserRole={setUserRole} />}
          />
          <Route
            path="/login-otp"
            element={<LoginOtpPage setUserRole={setUserRole} />}
          />

          {/* Protected routes wrapped in Layout with Suspense */}
          <Route
            element={
              <Suspense fallback={<FullPageLoader />}>
                <Layout />
              </Suspense>
            }
          >
            {/* Main pages */}
            {Object.entries(pageComponents).map(([label, Component]) => {
              const path = '/' + label.toLowerCase().replace(/\s+/g, '-');
              const allowedRoles = getAllowedRoles(label);

              return (
                <Route
                  key={label}
                  path={path}
                  element={
                    <ProtectedRoute
                      userRole={userRole}
                      roleId={roleId}
                      allowedRoles={allowedRoles}
                    >
                      <Component />
                    </ProtectedRoute>
                  }
                />
              );
            })}

            {/* Survey: Dashboard */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Dashboard')}>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Survey: Inbox */}
            <Route
              path="/inbox"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Inbox')}>
                  <InboxPage />
                </ProtectedRoute>
              }
            />

            {/* Survey: Invite */}
            <Route
              path="/invite"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Invite')}>
                  <InvitePage />
                </ProtectedRoute>
              }
            />

            {/* Survey: Ticket */}
            <Route
              path="/ticket"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Ticket')}>
                  <TicketPage />
                </ProtectedRoute>
              }
            />

            {/* Survey: Redemption */}
            <Route
              path="/redemption"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Redemption')}>
                  <RedemptionPage />
                </ProtectedRoute>
              }
            />

            {/* Survey: Survey Response */}
            <Route
              path="/survey-response"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Survey Response')}>
                  <SurveyResponsePage />
                </ProtectedRoute>
              }
            />

            {/* Survey: SearchPatient */}
            <Route
              path="/search-patient"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('SearchPatient')}>
                  <SearchPatientPage />
                </ProtectedRoute>
              }
            />

            {/* Settings: Users */}
            <Route
              path="/users"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Users')}>
                  <UsersPage />
                </ProtectedRoute>
              }
            />

            {/* Settings: Survey Configuration */}
            <Route
              path="/survey-configuration"
              element={
                <ProtectedRoute
                  userRole={userRole}
                  allowedRoles={getAllowedRoles('Survey Configuration')}
                >
                  <SurveyConfigurationPage />
                </ProtectedRoute>
              }
            />

            {/* Survey & Settings placeholder routes */}
            {menuPlaceholderRoutes.map(({ sectionTitle, item }) => (
              <Route
                key={item.url}
                path={item.url}
                element={
                  <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles(item.title)}>
                    <ModulePlaceholderPage
                      title={item.title}
                      section={sectionTitle}
                      icon={item.icon}
                    />
                  </ProtectedRoute>
                }
              />
            ))}

            {/* Create Request */}
            <Route
              path="/create-request"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Create Request')}>
                  <SelfNominationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/create"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Create Request')}>
                  <SelfNominationPage />
                </ProtectedRoute>
              }
            />

            {/* My Request (Preserved) */}
            <Route
              path="/my-request"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('My Request')}>
                  <NominationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-requests"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('My Request')}>
                  <NominationPage />
                </ProtectedRoute>
              }
            />
            <Route path="/my-nominations" element={<Navigate to="/my-request" replace />} />
            <Route path="/my-nominations/:id" element={<NominationRedirect />} />

            {/* Profile Card */}
            <Route
              path="/profile-card"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Profile Card')}>
                  <ProfileCardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Profile Card')}>
                  <ProfileCardPage />
                </ProtectedRoute>
              }
            />

            {/* Modify Request */}
            <Route
              path="/modify/:id"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={['user', 'approver', 'admin']}>
                  <ModifyRequestPage />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </Router>
    </ErrorBoundary>
  );
};

export default App;
