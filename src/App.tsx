import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import Layout from './layout/Layout';
import Login from './pages/auth/Login/LoginPage';
import CreateAccount from './pages/auth/Login/CreateAccount';
import Verify from './pages/auth/Login/Verify';
import LoginOtpPage from './pages/auth/Login/LoginOtpPage';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import PageLoader from './components/PageLoader';
import { Toaster } from './components/ui/sonner';
import { getAllowedRoles } from './config/menu.config';
import { adminSubPageRoles, SETTINGS_ALLOWED_ROLE_IDS } from './routes/routes.config';
import { useAuthStore } from './store/useAuthStore';

// -------------------------
// Lazy-loaded page components (Code Splitting)
// -------------------------
// Main pages
const HomePage = lazy(() => import('./pages/HomePage'));
const NotificationsPage = lazy(() => import('./pages/NotificationPage'));
const SelfNominationPage = lazy(() => import('./pages/SelfNominationPage'));
const NominationPage = lazy(() => import('./pages/NominationPage'));
const ApprovalComponent = lazy(() => import('./components/ManagerPage/ApprovalComponent'));
const AdminInner = lazy(() => import('./components/AdminSetting/AdminInner'));

// Admin sub-pages
const AwardCategories = lazy(() => import('./components/AdminSetting/AwardCategories'));
const EntitiesDepartments = lazy(() => import('./components/AdminSetting/EntitiesDepartments'));
const JuryEvaluationConfiguration = lazy(() => import('./components/AdminSetting/JuryEvaluationConfiguration'));
const JuryRoleMapping = lazy(() => import('./components/AdminSetting/JuryRoleMapping'));
const RoleAccessLevels = lazy(() => import('./components/AdminSetting/RoleAccessLevels'));
const NominationCycleMaster = lazy(() => import('./components/AdminSetting/NominationCycleMaster'));
const JuryPanelSetup = lazy(() => import('./components/AdminSetting/JuryPanelSetup'));

// Nomination pages
const AddNomination = lazy(() => import('./components/NominationContent/AddNomination'));

// Profile pages
const ProfileCardPage = lazy(() => import('./pages/ProfileCardPage'));

// Request detail pages
const RequestDetailsPage = lazy(() => import('./pages/RequestDetailsPage'));
const ModifyRequestPage = lazy(() => import('./pages/ModifyRequestPage'));

// -------------------------
// Backward Compatibility Helper: Redirect /my-nominations/:id -> /my-request/:id
// -------------------------
const NominationRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/my-request/${id}` : '/my-request'} replace />;
};

// -------------------------
// Main page components map (Restricted to User and Admin)
// -------------------------
const pageComponents: Record<string, React.ComponentType> = {
  Home: HomePage,
  Notifications: NotificationsPage,
  Approvals: ApprovalComponent,
  'Admin Setting': AdminInner,
};

// -------------------------
// Admin sub-pages map
// -------------------------
const adminSubPages: Record<string, React.ComponentType> = {
  'award-categories': AwardCategories,
  'entities-departments': EntitiesDepartments,
  'nomination-cycle': NominationCycleMaster,
  'jury-panel-setup': JuryPanelSetup,
  'jury-evaluation-settings': JuryEvaluationConfiguration,
  'jury-role-mapping': JuryRoleMapping,
  'role-list': RoleAccessLevels,
};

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
              <Suspense fallback={<PageLoader />}>
                <Layout />
              </Suspense>
            }
          >
            {/* Main pages */}
            {Object.entries(pageComponents).map(([label, Component]) => {
              const path = '/' + label.toLowerCase().replace(/\s+/g, '-');
              const allowedRoles = getAllowedRoles(label);
              const allowedRoleIds = label === 'Admin Setting' ? SETTINGS_ALLOWED_ROLE_IDS : undefined;

              return (
                <Route
                  key={label}
                  path={path}
                  element={
                    <ProtectedRoute
                      userRole={userRole}
                      roleId={roleId}
                      allowedRoles={allowedRoles}
                      allowedRoleIds={allowedRoleIds}
                    >
                      <Component />
                    </ProtectedRoute>
                  }
                />
              );
            })}

            {/* Create Request (New URL: /create-request, previously /self-nominations) */}
            <Route
              path="/create-request"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Create Request')}>
                  <SelfNominationPage />
                </ProtectedRoute>
              }
            />

            {/* My Request (New URL: /my-request, previously /my-nominations) */}
            <Route
              path="/my-request"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('My Request')}>
                  <NominationPage />
                </ProtectedRoute>
              }
            />

            {/* Backward Compatibility Redirects */}
            <Route path="/self-nominations" element={<Navigate to="/create-request" replace />} />
            <Route path="/my-nominations" element={<Navigate to="/my-request" replace />} />
            <Route path="/my-nominations/:id" element={<NominationRedirect />} />
            <Route path="/my-nominations/add-nomination" element={<Navigate to="/my-request/add-nomination" replace />} />

            {/* Prototype Route Aliases for seamless navigation */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('Home')}>
                  <HomePage />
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
            <Route
              path="/my-requests"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={getAllowedRoles('My Request')}>
                  <NominationPage />
                </ProtectedRoute>
              }
            />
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
            <Route
              path="/users"
              element={
                <ProtectedRoute
                  userRole={userRole}
                  roleId={roleId}
                  allowedRoles={adminSubPageRoles['role-list']}
                  allowedRoleIds={SETTINGS_ALLOWED_ROLE_IDS}
                >
                  <RoleAccessLevels />
                </ProtectedRoute>
              }
            />

            {/* Inner Pages: Request Details & Modify */}
            <Route
              path="/request/:id"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={['user', 'approver', 'admin']}>
                  <RequestDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/requests/:id"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={['user', 'approver', 'admin']}>
                  <RequestDetailsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-request/:id"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={['user', 'approver', 'admin']}>
                  <RequestDetailsPage mode="my-requests" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/approvals/:id"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={['user', 'approver', 'admin']}>
                  <RequestDetailsPage mode="approvals" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/modify/:id"
              element={
                <ProtectedRoute userRole={userRole} allowedRoles={['user', 'approver', 'admin']}>
                  <ModifyRequestPage />
                </ProtectedRoute>
              }
            />

            {/* Obsolete Role Route Redirects */}
            <Route path="/business-jury" element={<Navigate to="/approvals" replace />} />
            <Route path="/president-unit" element={<Navigate to="/approvals" replace />} />
            <Route path="/president-level" element={<Navigate to="/approvals" replace />} />
            <Route path="/award-management" element={<Navigate to="/home" replace />} />

            {/* Admin sub-pages */}
            {Object.entries(adminSubPages).map(([slug, Component]) => (
              <Route
                key={slug}
                path={`/admin-setting/${slug}`}
                element={
                  <ProtectedRoute
                    userRole={userRole}
                    roleId={roleId}
                    allowedRoles={adminSubPageRoles[slug]}
                    allowedRoleIds={SETTINGS_ALLOWED_ROLE_IDS}
                  >
                    <Component />
                  </ProtectedRoute>
                }
              />
            ))}

            {/* Settings alias & nested routes protection */}
            <Route
              path="/settings"
              element={
                <ProtectedRoute
                  userRole={userRole}
                  roleId={roleId}
                  allowedRoles={['admin']}
                  allowedRoleIds={SETTINGS_ALLOWED_ROLE_IDS}
                >
                  <Navigate to="/admin-setting" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings/*"
              element={
                <ProtectedRoute
                  userRole={userRole}
                  roleId={roleId}
                  allowedRoles={['admin']}
                  allowedRoleIds={SETTINGS_ALLOWED_ROLE_IDS}
                >
                  <Navigate to="/admin-setting" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin-setting/*"
              element={
                <ProtectedRoute
                  userRole={userRole}
                  roleId={roleId}
                  allowedRoles={['admin']}
                  allowedRoleIds={SETTINGS_ALLOWED_ROLE_IDS}
                >
                  <Navigate to="/admin-setting" replace />
                </ProtectedRoute>
              }
            />

            {/* Add Nomination nested route (New URL: /my-request/add-nomination) */}
            <Route
              path="/my-request/add-nomination"
              element={
                <ProtectedRoute
                  userRole={userRole}
                  allowedRoles={getAllowedRoles('Add Nomination')}
                >
                  <AddNomination />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Route>
        </Routes>
      </Router>
    </ErrorBoundary>
  );
};

export default App;
