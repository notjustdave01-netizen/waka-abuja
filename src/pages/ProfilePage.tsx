import React, { useState } from 'react';
import { ModeIcon } from '../components/Icons';
import { modeLabel } from '../engine/format';
import { exportFullLocalBackup, triggerFileDownload } from '../storage/exportImport';
import { useWaka } from '../storage/WakaContext';
import type { PublicTransportMode } from '../types/transport';

export const ProfilePage: React.FC = () => {
  const {
    preferences,
    updatePreferences,
    setDataMode,
    savedJourneys,
    observations,
    issues,
    clearAllLocalData,
    isOnline,
  } = useWaka();

  const [nameInput, setNameInput] = useState(preferences.displayName);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({ displayName: nameInput.trim() });
    setSavedMsg('Local guest profile updated on this device.');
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

  return (
    <div className="page-container stack-4" style={{ maxWidth: 780 }}>
      <header>
        <h1 style={{ fontSize: '1.6rem' }}>Guest Profile &amp; Settings</h1>
        <p className="helper-text" style={{ marginTop: 4 }}>
          No account or sign-in required. All preferences, saved journeys, and fieldwork drafts are
          stored locally on this device and are not synced to any server.
        </p>
      </header>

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
      <form className="card stack-3" onSubmit={handleSaveName}>
        <h2 style={{ fontSize: '1.1rem' }}>Local guest preferences</h2>
        <div className="field-group">
          <label htmlFor="guest-name" className="field-label">
            OPTIONAL DISPLAY NAME (DEVICE ONLY)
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

        <div className="row-wrap">
          <button type="submit" className="btn btn--primary btn--sm">
            Save local preferences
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
