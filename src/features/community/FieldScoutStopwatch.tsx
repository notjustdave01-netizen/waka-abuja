import React, { useEffect, useMemo, useState } from 'react';
import { ABUJA_LOCATIONS, LOCATION_BY_ID, STOP_BY_ID } from '../../data/locations';
import { modeLabel } from '../../engine/format';
import { useWaka } from '../../storage/WakaContext';
import type { PublicTransportMode } from '../../types/transport';

interface PilotLegDef {
  id: string;
  originId: string;
  destId: string;
  label: string;
}

const PILOT_DIRECTIONAL_LEGS: PilotLegDef[] = [
  { id: 'lugbe-area1', originId: 'lugbe', destId: 'garki-area-1', label: 'Lugbe → Garki Area 1' },
  { id: 'area1-lugbe', originId: 'garki-area-1', destId: 'lugbe', label: 'Garki Area 1 → Lugbe' },
  { id: 'wuse-area1', originId: 'wuse-market', destId: 'garki-area-1', label: 'Wuse Market → Garki Area 1' },
  { id: 'area1-wuse', originId: 'garki-area-1', destId: 'wuse-market', label: 'Garki Area 1 → Wuse Market' },
  { id: 'berger-jabi', originId: 'berger-junction', destId: 'jabi', label: 'Berger Junction → Jabi' },
  { id: 'jabi-berger', originId: 'jabi', destId: 'berger-junction', label: 'Jabi → Berger Junction' },
  { id: 'utako-gwarinpa', originId: 'utako', destId: 'gwarinpa', label: 'Utako → Gwarinpa' },
  { id: 'gwarinpa-utako', originId: 'gwarinpa', destId: 'utako', label: 'Gwarinpa → Utako' },
  { id: 'kubwa-central', originId: 'kubwa', destId: 'central-area', label: 'Kubwa → Central Area' },
  { id: 'central-kubwa', originId: 'central-area', destId: 'kubwa', label: 'Central Area → Kubwa' },
];

type ScoutPhase = 'idle' | 'waiting' | 'riding' | 'alighted';

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTimePeriodNow(): 'morning' | 'afternoon' | 'evening' {
  const hr = new Date().getHours();
  if (hr < 12) return 'morning';
  if (hr < 17) return 'afternoon';
  return 'evening';
}

export const FieldScoutStopwatch: React.FC = () => {
  const { observations, saveObservation } = useWaka();

  const [originId, setOriginId] = useState('lugbe');
  const [destId, setDestId] = useState('garki-area-1');
  const [mode, setMode] = useState<PublicTransportMode>('bus');

  const [phase, setPhase] = useState<ScoutPhase>('idle');
  const [waitSec, setWaitSec] = useState(0);
  const [rideSec, setRideSec] = useState(0);

  const [destinationCall, setDestinationCall] = useState('');
  const [fareQuoted, setFareQuoted] = useState('');
  const [farePaid, setFarePaid] = useState('');
  const [roadSide, setRoadSide] = useState('');
  const [notes, setNotes] = useState('');
  const [gpsPin, setGpsPin] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMessage('Browser geolocation is not available on this device.');
      return;
    }
    setStatusMessage('Capturing boarding landmark GPS…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        const acc = Math.round(pos.coords.accuracy);
        const pin = `GPS ${lat}, ${lng} (±${acc}m)`;
        setGpsPin(pin);
        setStatusMessage(`Captured ${pin} — will be attached to this scout report.`);
        setErrorMessage(null);
      },
      () => {
        setErrorMessage('Could not capture GPS (permission denied or unavailable). Optional — you can still save without GPS.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  useEffect(() => {
    if (phase !== 'waiting' && phase !== 'riding') return;
    const timer = window.setInterval(() => {
      if (phase === 'waiting') setWaitSec((s) => s + 1);
      if (phase === 'riding') setRideSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const originLoc = LOCATION_BY_ID.get(originId);
  const destLoc = LOCATION_BY_ID.get(destId);
  const fromStop = originLoc?.stopIds[0] ? STOP_BY_ID.get(originLoc.stopIds[0]) : undefined;
  const toStop = destLoc?.stopIds[0] ? STOP_BY_ID.get(destLoc.stopIds[0]) : undefined;

  const corridorProgress = useMemo(() => {
    return PILOT_DIRECTIONAL_LEGS.map((leg) => {
      const matching = observations.filter(
        (obs) => obs.originLocationId === leg.originId && obs.destinationLocationId === leg.destId
      );
      const approved = matching.filter((o) => o.status === 'approved').length;
      const pending = matching.filter((o) => o.status !== 'approved' && o.status !== 'stale').length;
      return { ...leg, approved, pending };
    });
  }, [observations]);

  const verifiedLegCount = corridorProgress.filter((c) => c.approved > 0).length;

  const handleSelectCorridor = (leg: PilotLegDef) => {
    setOriginId(leg.originId);
    setDestId(leg.destId);
    setPhase('idle');
    setWaitSec(0);
    setRideSec(0);
    setStatusMessage(`Loaded ${leg.label} into Field Scout.`);
    setErrorMessage(null);
  };

  const handleSaveScoutRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!originLoc || !destLoc || originId === destId) {
      setErrorMessage('Pick two different Abuja locations before saving.');
      return;
    }
    const paidNum = Number(farePaid);
    if (!Number.isFinite(paidNum) || paidNum <= 0) {
      setErrorMessage('Enter the actual fare paid (₦) so this observation can qualify for Verified Mode.');
      return;
    }

    const waitMinutes = Math.max(1, Math.round(waitSec / 60));
    const rideMinutes = Math.max(1, Math.round(rideSec / 60));

    const nowIso = new Date().toISOString();
    const ok = await saveObservation({
      id: `obs-scout-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      originName: originLoc.name,
      destinationName: destLoc.name,
      originLocationId: originLoc.id,
      destinationLocationId: destLoc.id,
      fromStopId: fromStop?.id,
      toStopId: toStop?.id,
      mode,
      boardingLandmark: fromStop?.publicLandmark ?? `${originLoc.name} main boarding point`,
      alightingLandmark: toStop?.publicLandmark ?? `${destLoc.name} main drop-off`,
      roadSide: roadSide.trim() || fromStop?.roadSide || '',
      transferInstructions: '',
      destinationCall: destinationCall.trim(),
      handGestureDescription: '',
      fareQuotedNgn: fareQuoted ? Number(fareQuoted) : null,
      farePaidNgn: paidNum,
      waitMinutes,
      rideMinutes,
      walkMinutes: null,
      observedDate: new Date().toISOString().slice(0, 10),
      timePeriod: getTimePeriodNow(),
      evidenceType: 'personally_travelled',
      accessibilityNotes: '',
      additionalNotes: [
        '[Live Field Scout]',
        gpsPin ? `[${gpsPin}]` : '',
        notes.trim() || 'Timed live on corridor.',
      ]
        .filter(Boolean)
        .join(' '),
      status: 'submitted_for_review',
    });

    if (ok) {
      setPhase('idle');
      setWaitSec(0);
      setRideSec(0);
      setFareQuoted('');
      setFarePaid('');
      setDestinationCall('');
      setNotes('');
      setGpsPin(null);
      setStatusMessage(
        `Saved ${originLoc.name} → ${destLoc.name} (${modeLabel(mode)}, ₦${paidNum}, ${waitMinutes}m wait, ${rideMinutes}m ride) to Pilot Review Workspace!`
      );
    }
  };

  return (
    <div className="stack-4">
      {/* Live Field Stopwatch */}
      <form className="card stack-4" onSubmit={handleSaveScoutRun} noValidate>
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: '1.15rem' }}>Live Field Scout Stopwatch</h2>
            <p className="helper-text" style={{ marginTop: 2 }}>
              Standing at a bus stop? Time your real wait and ride with one thumb, then save a
              promotion-ready observation directly to your Pilot Review Workspace.
            </p>
          </div>
          <span className="badge badge--balanced">1-handed field mode</span>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="scout-origin" className="field-label">
              FROM AREA
            </label>
            <select
              id="scout-origin"
              className="select"
              value={originId}
              onChange={(e) => setOriginId(e.target.value)}
            >
              {ABUJA_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field-group">
            <label htmlFor="scout-dest" className="field-label">
              TO AREA
            </label>
            <select
              id="scout-dest"
              className="select"
              value={destId}
              onChange={(e) => setDestId(e.target.value)}
            >
              {ABUJA_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">VEHICLE MODE</span>
          <div className="row-wrap" role="group" aria-label="Scout transport mode">
            {(['bus', 'shuttle', 'keke'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`chip${mode === m ? ' chip--active' : ''}`}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {modeLabel(m)}
              </button>
            ))}
          </div>
        </div>

        {/* Live Timer Readout */}
        <div
          className="card card--subtle"
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, textAlign: 'center' }}
        >
          <div>
            <span className="field-label">WAIT TIME</span>
            <div className="fare-figure tabular" style={{ fontSize: '1.6rem', marginTop: 2 }}>
              {formatClock(waitSec)}
            </div>
            <span className="helper-text">
              {phase === 'waiting' ? 'Counting…' : `${Math.max(0, Math.round(waitSec / 60))} min`}
            </span>
          </div>
          <div>
            <span className="field-label">RIDE TIME</span>
            <div className="time-figure tabular" style={{ fontSize: '1.6rem', marginTop: 2 }}>
              {formatClock(rideSec)}
            </div>
            <span className="helper-text">
              {phase === 'riding' ? 'On board…' : `${Math.max(0, Math.round(rideSec / 60))} min`}
            </span>
          </div>
        </div>

        {/* 1-Tap Phase Controls */}
        <div className="row-wrap" style={{ gap: 8 }}>
          {phase === 'idle' && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setWaitSec(0);
                setRideSec(0);
                setPhase('waiting');
                setStatusMessage('Waiting timer started. Tap "I\'ve boarded!" when your vehicle moves.');
              }}
            >
              ▶ Start waiting timer
            </button>
          )}
          {phase === 'waiting' && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setPhase('riding');
                setStatusMessage('Ride timer running. Log the driver callout or quoted fare while on board.');
              }}
            >
              🚌 I’ve boarded — start ride timer
            </button>
          )}
          {phase === 'riding' && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setPhase('alighted');
                setStatusMessage('Timers locked! Confirm the fare you paid below and save.');
              }}
            >
              ✓ I’ve alighted — stop timer
            </button>
          )}
          {phase !== 'idle' && (
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setPhase('idle');
                setWaitSec(0);
                setRideSec(0);
              }}
            >
              Reset timer
            </button>
          )}
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={handleCaptureGps}
          >
            {gpsPin ? `✓ ${gpsPin}` : '📍 Capture Boarding GPS (optional)'}
          </button>
        </div>

        {/* Quick Field Inputs */}
        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="scout-fare-paid" className="field-label">
              FARE ACTUALLY PAID (₦) *
            </label>
            <input
              id="scout-fare-paid"
              type="number"
              min="50"
              step="50"
              className="input"
              placeholder="e.g. 500"
              value={farePaid}
              onChange={(e) => setFarePaid(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="scout-fare-quoted" className="field-label">
              FIRST QUOTED FARE (₦)
            </label>
            <input
              id="scout-fare-quoted"
              type="number"
              min="50"
              step="50"
              className="input"
              placeholder="Optional"
              value={fareQuoted}
              onChange={(e) => setFareQuoted(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="scout-callout" className="field-label">
              DRIVER DESTINATION CALL
            </label>
            <input
              id="scout-callout"
              className="input"
              placeholder='e.g. "Area 1! Straight!"'
              value={destinationCall}
              onChange={(e) => setDestinationCall(e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="scout-roadside" className="field-label">
              SIDE OF THE ROAD
            </label>
            <input
              id="scout-roadside"
              className="input"
              placeholder={fromStop?.roadSide ?? 'e.g. City-bound lane by pedestrian bridge'}
              value={roadSide}
              onChange={(e) => setRoadSide(e.target.value)}
            />
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="scout-notes" className="field-label">
            QUICK STREET NOTE (OPTIONAL)
          </label>
          <input
            id="scout-notes"
            className="input"
            placeholder="e.g. Rainy morning surge, or smooth flow past Stadium"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {errorMessage && (
          <div className="banner banner--danger" role="alert">
            {errorMessage}
          </div>
        )}
        {statusMessage && (
          <div className="banner banner--verified" role="status">
            {statusMessage}
          </div>
        )}

        <button type="submit" className="btn btn--forest">
          Save timed scout observation →
        </button>
      </form>

      {/* 5-Corridor Abuja Pilot Coverage Tracker */}
      <section className="card stack-3" aria-label="Abuja pilot corridor coverage tracker">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: '1.1rem' }}>Pilot Corridor Verification Tracker</h2>
            <p className="helper-text" style={{ marginTop: 2 }}>
              Directional progress across Abuja’s 5 priority pilot corridors (10 one-way legs).
              Approve at least 1 stop-linked observation per leg to light up Verified Mode.
            </p>
          </div>
          <span className="badge badge--balanced tabular">
            {verifiedLegCount} / {PILOT_DIRECTIONAL_LEGS.length} legs verified
          </span>
        </div>

        <div className="progress-track" aria-hidden="true">
          <div
            className="progress-fill"
            style={{ width: `${Math.round((verifiedLegCount / PILOT_DIRECTIONAL_LEGS.length) * 100)}%` }}
          />
        </div>

        <div className="stack-2">
          {corridorProgress.map((leg) => (
            <div
              key={leg.id}
              className="card card--subtle row-between"
              style={{ flexWrap: 'wrap', gap: 8, padding: '10px 14px' }}
            >
              <div>
                <strong style={{ fontSize: '0.92rem' }}>{leg.label}</strong>
                <div className="helper-text">
                  {leg.approved > 0
                    ? `${leg.approved} approved Verified observation${leg.approved > 1 ? 's' : ''}`
                    : leg.pending > 0
                    ? `${leg.pending} pending review — approve in Pilot Review Workspace`
                    : 'Not yet scouted'}
                </div>
              </div>
              <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                <span
                  className={`badge ${
                    leg.approved > 0
                      ? 'badge--balanced'
                      : leg.pending > 0
                      ? 'badge--demo'
                      : 'badge--muted'
                  }`}
                >
                  {leg.approved > 0 ? 'Verified' : leg.pending > 0 ? 'In review' : 'Needed'}
                </span>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => handleSelectCorridor(leg)}
                >
                  Scout this leg
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
