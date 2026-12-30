import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { PlanPage } from './pages/PlanPage';
import { WakaProvider } from './storage/WakaContext';

const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const SavedPage = lazy(() =>
  import('./pages/SavedPage').then((m) => ({ default: m.SavedPage }))
);
const CommunityPage = lazy(() =>
  import('./pages/CommunityPage').then((m) => ({ default: m.CommunityPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const GuidedTripPage = lazy(() =>
  import('./pages/GuidedTripPage').then((m) => ({ default: m.GuidedTripPage }))
);

const RouteFallback: React.FC = () => (
  <div className="page-container">
    <div className="card card--subtle" role="status" aria-live="polite">
      <p className="helper-text">Loading view…</p>
    </div>
  </div>
);

export const AppRoutes: React.FC = () => (
  <AppShell>
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<PlanPage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/saved" element={<SavedPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/guided" element={<GuidedTripPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  </AppShell>
);

export const App: React.FC = () => (
  <BrowserRouter>
    <WakaProvider>
      <AppRoutes />
    </WakaProvider>
  </BrowserRouter>
);

export default App;
