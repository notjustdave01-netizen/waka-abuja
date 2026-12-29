import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { CommunityPage } from './pages/CommunityPage';
import { ExplorePage } from './pages/ExplorePage';
import { GuidedTripPage } from './pages/GuidedTripPage';
import { PlanPage } from './pages/PlanPage';
import { ProfilePage } from './pages/ProfilePage';
import { SavedPage } from './pages/SavedPage';
import { WakaProvider } from './storage/WakaContext';

export const AppRoutes: React.FC = () => (
  <AppShell>
    <Routes>
      <Route path="/" element={<PlanPage />} />
      <Route path="/explore" element={<ExplorePage />} />
      <Route path="/saved" element={<SavedPage />} />
      <Route path="/community" element={<CommunityPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/guided" element={<GuidedTripPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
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
