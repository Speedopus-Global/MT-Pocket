import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/layout/layout.jsx';
import RequireAuth from './components/guards/RequireAuth.jsx';
import RequireAdmin from './components/guards/RequireAdmin.jsx';
import ScrollToTop from './components/ScrollToTop.jsx';
import Home from './pages/Home.jsx';
import ThemeToggle from './components/ui/ThemeToggle';

const DashboardLayout     = lazy(() => import('./components/layout/DashboardLayout.jsx'));

const Login               = lazy(() => import('./pages/Login.jsx'));
const Register            = lazy(() => import('./pages/Register.jsx'));
const Dashboard           = lazy(() => import('./pages/Dashboard.jsx'));
const Profile             = lazy(() => import('./pages/Profile.jsx'));
const Settings            = lazy(() => import('./pages/Settings.jsx'));
const AdminDashboard      = lazy(() => import('./pages/AdminDashboard.jsx'));
const Unauthorized        = lazy(() => import('./pages/Unauthorized.jsx'));
const Marketplace         = lazy(() => import('./pages/MarketPlace'));
const UserProfile         = lazy(() => import('./pages/UserProfile'));
const AboutUs             = lazy(() => import('./pages/AboutUs'));
const TermsConditions     = lazy(() => import('./pages/TermsConditions'));
const PrivacyPolicy       = lazy(() => import('./pages/PrivacyPolicy'));
const KYCConsentNotice    = lazy(() => import('./pages/Kyconsentnotice'));
const RefundPolicy        = lazy(() => import('./pages/RefundPolicy'));
const CookiePolicy        = lazy(() => import('./pages/CookiePolicy'));
const CommunityGuidelines = lazy(() => import('./pages/CommunityGuidelines'));
const Chat                = lazy(() => import('./pages/Chat'));
const HelpAndSupport      = lazy(() => import('./pages/HelpAndSupport'));
const NotFound            = lazy(() => import('./pages/NotFound'));

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-sm font-medium">
      Loading…
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <div className="fixed bottom-4 right-4 z-[1001]">
          <ThemeToggle />
        </div>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Auth pages — public guest access */}
          <Route path="/login"    element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected Dashboard pages — requires logged-in user */}
          <Route element={<RequireAuth />}>
            <Route path="/dashboard" element={<DashboardLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="profile" element={<Profile />} />
              <Route path="settings" element={<Settings />} />
              <Route path="messages" element={<Chat />} />
              <Route path="support" element={<HelpAndSupport />} />
            </Route>
            <Route path="/chat" element={<Navigate to="/dashboard/messages" replace />} />
            <Route path="/messages" element={<Navigate to="/dashboard/messages" replace />} />
          </Route>

          {/* Unauthorized access fallback */}
          <Route path="/unauthorized" element={<Unauthorized />} />

          {/* Main website layout pages */}
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="how-it-works" element={<Home />} />
            <Route path="trust-safety" element={<Home />} />
            <Route path="trust" element={<Home />} />
            <Route path="faq" element={<Home />} />
            <Route path="contact" element={<Home />} />
            <Route path="support" element={<HelpAndSupport />} />
          </Route>

          {/* Marketplace & Member public profiles */}
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/users/:id" element={<UserProfile />} />

          {/* Protected Admin pages — requires admin role */}
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminDashboard />} />
          </Route>

          {/* Legal / Policy pages */}
          <Route path="/terms" element={<TermsConditions />} />
          <Route path="/Terms" element={<TermsConditions />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/Privacy" element={<PrivacyPolicy />} />
          <Route path="/kyc-consent" element={<KYCConsentNotice />} />
          <Route path="/refund" element={<RefundPolicy />} />
          <Route path="/cookie-policy" element={<CookiePolicy />} />
          <Route path="/community-guidelines" element={<CommunityGuidelines />} />
          <Route path="/about" element={<AboutUs />} />
          <Route path="/About" element={<AboutUs />} />

          {/* 404 Catch-All Route */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;