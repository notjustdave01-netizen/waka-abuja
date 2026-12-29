import React, { useState } from 'react';
import { hasCompletedOnboarding, Onboarding } from './Onboarding';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useWaka } from '../storage/WakaContext';
import {
  BookmarkIcon,
  CommunityIcon,
  MapIcon,
  MoonIcon,
  ProfileIcon,
  RouteIcon,
  SunIcon,
} from './Icons';

const NAV_ITEMS = [
  { to: '/', label: 'Plan', icon: RouteIcon, end: true },
  { to: '/explore', label: 'Explore', icon: MapIcon, end: false },
  { to: '/saved', label: 'Saved', icon: BookmarkIcon, end: false },
  { to: '/community', label: 'Community', icon: CommunityIcon, end: false },
  { to: '/profile', label: 'Profile', icon: ProfileIcon, end: false },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    cloudSyncStatus,
    preferences,
    updatePreferences,
    setDataMode,
    isOnline,
    storageError,
    dismissStorageError,
    activeGuidedTrip,
  } = useWaka();
  const location = useLocation();
  const navigate = useNavigate();

  const onGuidedPage = location.pathname === '/guided';
  const [showOnboarding, setShowOnboarding] = useState(() => !hasCompletedOnboarding());

  const isDark =
    preferences.theme === 'dark' ||
    (preferences.theme === 'system' &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = () => {
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  return (
    <div className="app-shell">
      {showOnboarding && <Onboarding onDone={() => setShowOnboarding(false)} />}
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Left Navigation */}
      <aside className="desktop-sidebar" aria-label="Primary navigation">
        <div>
          <NavLink to="/" className="brand-mark">
            <span className="brand-wordmark">
              waka<span className="brand-dot" aria-hidden="true" />
            </span>
          </NavLink>
          <p style={{ fontSize: '0.78rem', color: 'var(--waka-on-dark-muted)', marginTop: 4 }}>
            Abuja Transit · Private Pilot
          </p>

          <nav className="sidebar-nav" aria-label="Sections">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <Icon size={20} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="theme-toggle-btn"
            style={{ width: '100%', justifyContent: 'flex-start', paddingLeft: 12 }}
            onClick={() => navigate('/profile')}
          >
            <ProfileIcon size={16} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user ? user.displayName || user.email || 'Account' : 'Sign in / Account'}
            </span>
          </button>
          <button
            type="button"
            className="theme-toggle-btn"
            style={{ width: '100%', justifyContent: 'flex-start', paddingLeft: 12 }}
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to Day mode' : 'Switch to Dark mode'}
          >
            {isDark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            <span>{isDark ? 'Day mode' : 'Dark mode'}</span>
          </button>
          <div className="row-wrap">
            <span
              className={`status-pill ${
                preferences.dataMode === 'demo' ? 'status-pill--demo' : 'status-pill--verified'
              }`}
            >
              {preferences.dataMode === 'demo' ? 'Demo data' : 'Verified mode'}
            </span>
            {!isOnline && <span className="status-pill status-pill--offline">Offline</span>}
          </div>
          <span>
            {user
              ? cloudSyncStatus === 'synced'
                ? 'Cloud synced · Offline ready'
                : 'Signed in · Syncing'
              : 'Guest mode · Sign in to sync'}
          </span>
        </div>
      </aside>

      {/* Main Column */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Mobile Top Bar */}
        <header className="mobile-topbar">
          <NavLink to="/" className="brand-mark" aria-label="Waka Home">
            <span className="brand-wordmark">
              waka<span className="brand-dot" aria-hidden="true" />
            </span>
          </NavLink>
          <div className="topbar-meta">
            {!isOnline && (
              <span className="status-pill status-pill--offline" role="status">
                Offline
              </span>
            )}
            <span
              className={`status-pill ${
                preferences.dataMode === 'demo' ? 'status-pill--demo' : 'status-pill--verified'
              }`}
            >
              {preferences.dataMode === 'demo' ? 'Demo data' : 'Verified'}
            </span>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={() => navigate('/profile')}
              aria-label={user ? 'Open account settings' : 'Sign in to Waka'}
              title={user ? user.email || 'Account' : 'Sign in'}
            >
              <ProfileIcon size={17} />
            </button>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day mode' : 'Switch to Dark mode'}
              title={isDark ? 'Switch to Day mode' : 'Switch to Dark mode'}
            >
              {isDark ? <SunIcon size={17} /> : <MoonIcon size={17} />}
            </button>
          </div>
        </header>

        {/* Honest Connectivity Banner */}
        {!isOnline && (
          <div className="banner banner--offline" role="status">
            <div className="banner-text">
              <strong>You are offline.</strong> Showing cached app data and saved journeys stored on
              this device (not live transit updates).
            </div>
          </div>
        )}

        {/* Compact Demo Mode Notice */}
        {preferences.dataMode === 'demo' && (
          <div className="banner banner--demo" role="status">
            <div className="banner-text">
              <span>
                <strong>Demo mode:</strong> Using fictional pilot test routes &amp; fare ranges to
                validate the planner. Confirm fares locally before boarding.
              </span>
            </div>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => setDataMode('verified')}
            >
              Switch to Verified mode
            </button>
          </div>
        )}

        {/* Storage Error Notice */}
        {storageError && (
          <div className="banner banner--error" role="alert">
            <div className="banner-text">{storageError}</div>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={dismissStorageError}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Resume Guided Trip Banner */}
        {activeGuidedTrip && !onGuidedPage && (
          <div className="banner banner--resume" role="region" aria-label="Active guided journey">
            <div className="banner-text">
              <span>
                <strong>Journey in progress:</strong> {activeGuidedTrip.journey.origin.name} →{' '}
                {activeGuidedTrip.journey.destination.name} (Step{' '}
                {activeGuidedTrip.currentStepIndex + 1})
              </span>
            </div>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => navigate('/guided')}
            >
              Resume trip
            </button>
          </div>
        )}

        <main id="main-content" className="app-main" tabIndex={-1}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="bottom-nav" aria-label="Primary mobile navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `bottom-nav-link${isActive ? ' active' : ''}`}
          >
            <Icon size={20} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
