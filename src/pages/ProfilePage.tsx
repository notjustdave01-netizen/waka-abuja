import React, { useEffect, useRef, useState } from 'react';
import { ModeIcon } from '../components/Icons';
import { resetOnboarding } from '../components/Onboarding';
import { ABUJA_LOCATIONS } from '../data/locations';
import { modeLabel } from '../engine/format';
import { getStandaloneSignInUrl } from '../firebase/firebase';
import {
  exportFullLocalBackup,
  triggerFileDownload,
  validateObservationImport,
} from '../storage/exportImport';
import { useWaka } from '../storage/WakaContext';
import type { PublicTransportMode, SavedJourneyRecord } from '../types/transport';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const ProfilePage: React.FC = () => {
  const {
    user,
    authLoading,
    authError,
    needsStandaloneBrowser,
    isPilotAdmin,
    cloudSyncStatus,
    signInWithGoogle,
    signOut,
    dismissAuthError,
    preferences,
    updatePreferences,
    setDataMode,
    savedJourneys,
    saveJourneyOffline,
    observations,
    saveObservation,
    issues,
    submitIssueReport,
    clearAllLocalData,
    isOnline,
  } = useWaka();

  const [nameInput, setNameInput] = useState(preferences.displayName);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installMsg, setInstallMsg] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameInput(preferences.displayName);
  }, [preferences.displayName]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallMsg(
      choice.outcome === 'accepted'
        ? 'Waka added to your home screen!'
        : 'Install dismissed — you can install anytime from your browser menu.'
    );
    setInstallPrompt(null);
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({ displayName: nameInput.trim() });
    setSavedMsg(
      user
        ? 'Profile updated and synced to your Waka account.'
        : 'Local guest profile updated on this device.'
    );
  };

  const togglePreferredMode = (mode: PublicTransportMode) => {
    const exists = preferences.preferredModes.includes(mode);
    const next = exists
      ? preferences.preferredModes.filter((m) => m !== mode)
      : [...preferences.preferredModes, mode];
    if (next.length === 0) return; // keep at least one default mode
    updatePreferences({ preferredModes: next });
  };

  const handleExportBackup = () => {
    const json = exportFullLocalBackup({
      preferences,
      savedJourneys,
      observations,
      issues,
    });
    triggerFileDownload(
      `waka-local-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      'application/json'
    );
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        preferences?: Partial<typeof preferences>;
        savedJourneys?: SavedJourneyRecord[];
        observations?: unknown[];
        issues?: Array<{ category?: string; corridorOrStop?: string; details?: string }>;
      };
      let restoredTrips = 0;
      let restoredObs = 0;
      let restoredIssues = 0;

      if (parsed.preferences && typeof parsed.preferences === 'object') {
        updatePreferences({
          displayName:
            typeof parsed.preferences.displayName === 'string'
              ? parsed.preferences.displayName.slice(0, 60)
              : preferences.displayName,
          maxWalkMinutes:
            typeof parsed.preferences.maxWalkMinutes === 'number'
              ? Math.min(30, Math.max(5, parsed.preferences.maxWalkMinutes))
              : preferences.maxWalkMinutes,
          reducedMotionOverride: Boolean(parsed.preferences.reducedMotionOverride),
          theme:
            parsed.preferences.theme === 'dark' ||
            parsed.preferences.theme === 'light' ||
            parsed.preferences.theme === 'system'
              ? parsed.preferences.theme
              : preferences.theme,
        });
      }

      if (Array.isArray(parsed.savedJourneys)) {
        for (const rec of parsed.savedJourneys) {
          if (rec?.journey?.signature && rec.journey.origin && rec.journey.destination) {
            const ok = await saveJourneyOffline(rec.journey, rec.label);
            if (ok) restoredTrips++;
          }
        }
      }

      if (Array.isArray(parsed.observations) && parsed.observations.length > 0) {
        const res = validateObservationImport(
          JSON.stringify({ observations: parsed.observations }),
          observations
        );
        for (const obs of res.validObservations) {
          const ok = await saveObservation(obs);
          if (ok) restoredObs++;
        }
      }

      if (Array.isArray(parsed.issues)) {
        for (const iss of parsed.issues) {
          if (iss.corridorOrStop && iss.details) {
            const ok = await submitIssueReport({
              category:
                iss.category === 'wrong_price' ||
                iss.category === 'moved_stop' ||
                iss.category === 'unavailable_service' ||
                iss.category === 'confusing_directions' ||
                iss.category === 'missing_route'
                  ? iss.category
                  : 'confusing_directions',
              corridorOrStop: String(iss.corridorOrStop).slice(0, 120),
              details: String(iss.details).slice(0, 500),
            });
            if (ok) restoredIssues++;
          }
        }
      }

      setRestoreMsg(
        `Backup restored: ${restoredTrips} saved trip(s), ${restoredObs} observation(s), ${restoredIssues} issue(s).`
      );
    } catch {
      setRestoreMsg('Could not restore backup — file is not a valid Waka JSON backup.');
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };

  return (
    <div className="page-container stack-4" style={{ maxWidth: 780 }}>
      <header>
        <h1 style={{ fontSize: '1.6rem' }}>
          {user ? 'Your Waka Account & Settings' : 'Guest Profile & Settings'}
        </h1>
        <p className="helper-text" style={{ marginTop: 4 }}>
          {user
            ? 'Signed in with Google. Your preferences, saved Abuja journeys, and fieldwork sync across devices and stay cached offline.'
            : 'Use Waka as a guest on this device, or sign in with Google to create your account and sync saved routes across devices.'}
        </p>
      </header>

      {/* Account Creation / Google Sign-In & Cloud Sync */}
      <section className="card card--forest stack-3" aria-label="Waka account and cloud sync">
        {authLoading ? (
          <p style={{ color: 'var(--waka-on-dark-muted)' }}>Checking account status…</p>
        ) : user ? (
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  width={44}
                  height={44}
                  style={{ borderRadius: '50%', border: '2px solid var(--waka-yellow)' }}
                />
              ) : (
                <span
                  aria-hidden="true"
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: 'var(--waka-yellow)',
                    color: 'var(--waka-midnight)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '1.1rem',
                  }}
                >
                  {(user.displayName || user.email || 'W')[0].toUpperCase()}
                </span>
              )}
              <div>
                <div className="row-wrap" style={{ gap: 6 }}>
                  <strong style={{ color: 'var(--waka-on-dark)', fontSize: '1.05rem' }}>
                    {user.displayName || 'Waka Commuter'}
                  </strong>
                  <span className="status-pill status-pill--verified">
                    {cloudSyncStatus === 'synced'
                      ? 'Cloud synced'
                      : cloudSyncStatus === 'syncing'
                        ? 'Syncing…'
                        : 'Signed in'}
                  </span>
                  {isPilotAdmin && <span className="status-pill status-pill--demo">Pilot Admin</span>}
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--waka-on-dark-muted)', marginTop: 2 }}>
                  {user.email}
                </p>
              </div>
            </div>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        ) : (
          <div className="stack-3">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: '1.15rem', color: 'var(--waka-on-dark)' }}>
                  Create an account or sign in
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--waka-on-dark-muted)', marginTop: 4 }}>
                  One-tap Google Sign-In backs up your saved Abuja routes, favourite stops, theme,
                  and community fieldwork to the cloud — no passwords to remember.
                </p>
              </div>
              <button
                type="button"
                className="btn btn--primary"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
              >
                {signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}
              </button>
            </div>
            {needsStandaloneBrowser && (
              <div className="row-wrap">
                <a
                  href={getStandaloneSignInUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--secondary btn--sm"
                >
                  Open in Browser to Sign In ↗
                </a>
              </div>
            )}
          </div>
        )}

        {authError && (
          <div className="row-between" role="alert" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span style={{ color: '#FCE588', fontSize: '0.86rem', fontWeight: 600 }}>
              {authError}
            </span>
            <button type="button" className="btn btn--secondary btn--sm" onClick={dismissAuthError}>
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Install PWA Banner (when supported by browser) */}
      {installPrompt && (
        <section className="card card--forest stack-2" aria-label="Install Waka app">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: '1.08rem', color: 'var(--waka-on-dark)' }}>
                Install Waka on your phone
              </h2>
              <p style={{ fontSize: '0.88rem', color: 'var(--waka-on-dark-muted)', marginTop: 2 }}>
                Opens full-screen like a native app and keeps your saved Abuja routes offline.
              </p>
            </div>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleInstallPwa}>
              Install app
            </button>
          </div>
        </section>
      )}
      {installMsg && (
        <p className="helper-text" role="status">
          {installMsg}
        </p>
      )}

      {/* Data Mode Switcher */}
      <section className="card stack-3" aria-label="Network dataset mode">
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: '1.1rem' }}>Route data mode</h2>
            <p className="helper-text">
              Strictly separates fictional pilot demo fixtures from field-approved verified routes.
            </p>
          </div>
          <span
            className={`badge ${
              preferences.dataMode === 'demo' ? 'badge--demo' : 'badge--balanced'
            }`}
          >
            {preferences.dataMode === 'demo' ? 'Demo mode active' : 'Verified mode active'}
          </span>
        </div>

        <div className="grid-2">
          <button
            type="button"
            className={`btn ${preferences.dataMode === 'demo' ? 'btn--forest' : 'btn--outline'}`}
            aria-pressed={preferences.dataMode === 'demo'}
            onClick={() => setDataMode('demo')}
          >
            Demo mode (sample pilot routes)
          </button>
          <button
            type="button"
            className={`btn ${
              preferences.dataMode === 'verified' ? 'btn--forest' : 'btn--outline'
            }`}
            aria-pressed={preferences.dataMode === 'verified'}
            onClick={() => setDataMode('verified')}
          >
            Verified mode (approved only)
          </button>
        </div>
      </section>

      {/* Optional Guest Name & Preferences */}
      <form className="card stack-4" onSubmit={handleSaveName}>
        <h2 style={{ fontSize: '1.1rem' }}>Commute shortcuts &amp; preferences</h2>
        <div className="field-group">
          <label htmlFor="guest-name" className="field-label">
            OPTIONAL DISPLAY NAME
          </label>
          <input
            id="guest-name"
            className="input"
            maxLength={60}
            placeholder="e.g. Chidi or Amina"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="pref-home-loc" className="field-label">
              HOME AREA (1-TAP &ldquo;GET ME HOME&rdquo;)
            </label>
            <select
              id="pref-home-loc"
              className="select"
              value={preferences.homeLocationId ?? ''}
              onChange={(e) =>
                updatePreferences({ homeLocationId: e.target.value || undefined })
              }
            >
              <option value="">Not set</option>
              {ABUJA_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.district})
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label htmlFor="pref-work-loc" className="field-label">
              WORK / SCHOOL AREA (1-TAP &ldquo;GET ME TO WORK&rdquo;)
            </label>
            <select
              id="pref-work-loc"
              className="select"
              value={preferences.workLocationId ?? ''}
              onChange={(e) =>
                updatePreferences({ workLocationId: e.target.value || undefined })
              }
            >
              <option value="">Not set</option>
              {ABUJA_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} ({loc.district})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="pref-safety-name" className="field-label">
              TRUSTED SAFETY CONTACT (DEVICE ONLY)
            </label>
            <input
              id="pref-safety-name"
              className="input"
              maxLength={60}
              placeholder="e.g. Tunde or Sister Ada"
              value={preferences.trustedContactName ?? ''}
              onChange={(e) => updatePreferences({ trustedContactName: e.target.value })}
            />
          </div>
          <div className="field-group">
            <label htmlFor="pref-safety-phone" className="field-label">
              WHATSAPP NUMBER (FOR &ldquo;I&apos;VE BOARDED&rdquo; CHECK-IN)
            </label>
            <input
              id="pref-safety-phone"
              className="input"
              type="tel"
              inputMode="tel"
              maxLength={20}
              placeholder="e.g. 2348012345678"
              value={preferences.trustedContactPhone ?? ''}
              onChange={(e) =>
                updatePreferences({
                  trustedContactPhone: e.target.value.replace(/[^\d+]/g, ''),
                })
              }
            />
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">DEFAULT TRANSPORT MODES</span>
          <div className="row-wrap">
            {(['bus', 'shuttle', 'keke'] as PublicTransportMode[]).map((m) => {
              const active = preferences.preferredModes.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  className={`chip${active ? ' chip--active' : ''}`}
                  aria-pressed={active}
                  onClick={() => togglePreferredMode(m)}
                >
                  <ModeIcon mode={m} size={15} /> {modeLabel(m)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="pref-max-walk" className="field-label">
              MAX TRANSFER WALK ({preferences.maxWalkMinutes} MIN)
            </label>
            <input
              id="pref-max-walk"
              type="range"
              min={5}
              max={30}
              step={5}
              value={preferences.maxWalkMinutes}
              onChange={(e) => updatePreferences({ maxWalkMinutes: Number(e.target.value) })}
              style={{ accentColor: 'var(--waka-forest)', width: '100%', minHeight: 44 }}
            />
          </div>

          <div className="field-group">
            <span className="field-label">APPEARANCE (NIGHT COMMUTER MODE)</span>
            <div className="period-row" role="group" aria-label="Color theme">
              {(['light', 'dark', 'system'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`period-btn${(preferences.theme ?? 'light') === t ? ' active' : ''}`}
                  aria-pressed={(preferences.theme ?? 'light') === t}
                  onClick={() => updatePreferences({ theme: t })}
                >
                  {t === 'light' ? 'Day' : t === 'dark' ? 'Night' : 'Auto'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="row-wrap" style={{ cursor: 'pointer', minHeight: 44, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={preferences.reducedMotionOverride}
            onChange={(e) => updatePreferences({ reducedMotionOverride: e.target.checked })}
            style={{ width: 20, height: 20, accentColor: 'var(--waka-forest)' }}
          />
          <span style={{ fontSize: '0.92rem' }}>Reduce motion &amp; transitions</span>
        </label>

        <div className="row-wrap">
          <button type="submit" className="btn btn--primary btn--sm">
            Save local preferences
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              resetOnboarding();
              window.location.reload();
            }}
          >
            Replay intro cards
          </button>
          {savedMsg && (
            <span className="helper-text" role="status">
              {savedMsg}
            </span>
          )}
        </div>
      </form>

      {/* Offline & Local Data Management */}
      <section className="card stack-3" aria-label="Device storage and offline status">
        <h2 style={{ fontSize: '1.1rem' }}>Device storage &amp; offline status</h2>
        <div className="journey-meta-row">
          <span>Connection: <strong>{isOnline ? 'Online' : 'Offline'}</strong></span>
          <span>Saved journeys: <strong>{savedJourneys.length}</strong></span>
          <span>Field drafts: <strong>{observations.length}</strong></span>
          <span>Issue drafts: <strong>{issues.length}</strong></span>
        </div>
        <p className="helper-text">
          Waka caches the app shell and your saved itineraries on this device via IndexedDB and a
          Service Worker. Cached routes are offline snapshots, never live vehicle positions.
        </p>

        <div className="row-wrap">
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleExportBackup}>
            Export all local data (JSON)
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => backupInputRef.current?.click()}
          >
            Restore from backup (JSON)
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="Restore Waka local backup JSON"
            onChange={handleRestoreBackup}
          />
          {!confirmClear ? (
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => setConfirmClear(true)}
            >
              Clear all local data
            </button>
          ) : (
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={async () => {
                  await clearAllLocalData();
                  setNameInput('');
                  setConfirmClear(false);
                  setSavedMsg('All local Waka data on this device has been cleared.');
                }}
              >
                Confirm permanent clear
              </button>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
        {restoreMsg && (
          <p className="helper-text" role="status">
            {restoreMsg}
          </p>
        )}
      </section>

      {/* Privacy & Data Notice */}
      <section className="card card--subtle stack-2" aria-label="Privacy and data notice">
        <h2 style={{ fontSize: '1.05rem' }}>Privacy &amp; Your Data</h2>
        <p className="helper-text">
          <strong>On-device only:</strong> Your trusted safety contact name/WhatsApp number,
          Home/Work shortcuts, and offline saved trips stay on this device and are never uploaded
          without your action.
        </p>
        <p className="helper-text">
          <strong>Cloud sync &amp; fieldwork:</strong> If you sign in with Google, your display
          name, email, preferences, saved routes, and community observations sync to Google
          Firestore. Anonymous community route observations contain no personal contact details and
          are moderated before publication.
        </p>
        <p className="helper-text">
          <strong>Deletion:</strong> Tap <em>Clear all local data</em> above to wipe this device
          immediately. To request deletion of your synced cloud records, email the pilot owner at{' '}
          <a href="mailto:notjustdave01@gmail.com">notjustdave01@gmail.com</a>.
        </p>
      </section>

      {/* Private Pilot Strategy Info */}
      <section className="card card--subtle stack-2" aria-label="Abuja private pilot criteria">
        <h2 style={{ fontSize: '1.05rem' }}>Abuja Private Pilot (v3.0)</h2>
        <p className="helper-text">
          Priority research corridors: Lugbe ↔ Garki Area 1 · Wuse Market ↔ Garki Area 1 · Berger
          Junction ↔ Jabi · Utako ↔ Gwarinpa · Kubwa ↔ Central Area.
        </p>
        <p className="helper-text">
          Acceptance metrics tracked during testing: time to find a route, clarity of next boarding
          step, fare range comprehension, manual trip completion, and field observation quality.
        </p>
      </section>
    </div>
  );
};
