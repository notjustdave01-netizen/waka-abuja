import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ABUJA_LOCATIONS, BOARDING_STOPS, LOCATION_BY_ID, STOP_BY_ID } from '../data/locations';
import { formatNaira, formatShortDate, modeLabel, statusLabel } from '../engine/format';
import { FieldScoutStopwatch } from '../features/community/FieldScoutStopwatch';
import { PilotAdminAnalytics } from '../features/community/PilotAdminAnalytics';
import { PilotInviteCard } from '../features/community/PilotInviteCard';
import {
  observationsToCsv,
  triggerFileDownload,
  validateObservationImport,
} from '../storage/exportImport';
import { useWaka } from '../storage/WakaContext';
import type {
  CommunityObservation,
  EvidenceType,
  IssueReportCategory,
  PublicTransportMode,
  VerificationStatus,
} from '../types/transport';

const REVIEW_STATUSES: VerificationStatus[] = [
  'draft',
  'submitted_for_review',
  'needs_verification',
  'reviewed',
  'approved',
  'stale',
];

function matchLocationByName(name: string) {
  const q = name.trim().toLowerCase();
  if (!q) return undefined;
  return ABUJA_LOCATIONS.find(
    (loc) =>
      loc.name.toLowerCase() === q || loc.aliases.some((a) => a.toLowerCase() === q)
  );
}

export const CommunityPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    observations,
    guestSubmissions,
    saveObservation,
    promoteGuestSubmission,
    dismissGuestSubmission,
    setObservationStatus,
    deleteObservation,
    promotedVerifiedSegments,
    promotionBlockers,
    issues,
    submitIssueReport,
    setIssueStatus,
    pilotEvents,
    tripFeedback,
    setDataMode,
    user,
    isPilotAdmin,
    signInWithGoogle,
  } = useWaka();

  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'contribute' | 'scout' | 'report' | 'review'>(() =>
    initialTab === 'scout' || initialTab === 'report' || initialTab === 'review'
      ? initialTab
      : 'contribute'
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Contribution form state
  const [originName, setOriginName] = useState('');
  const [destinationName, setDestinationName] = useState('');
  const [originLocationId, setOriginLocationId] = useState<string>('');
  const [destinationLocationId, setDestinationLocationId] = useState<string>('');
  const [fromStopId, setFromStopId] = useState<string>('');
  const [toStopId, setToStopId] = useState<string>('');
  const [mode, setMode] = useState<PublicTransportMode>('bus');
  const [boardingLandmark, setBoardingLandmark] = useState('');
  const [alightingLandmark, setAlightingLandmark] = useState('');
  const [roadSide, setRoadSide] = useState('');
  const [transferInstructions, setTransferInstructions] = useState('');
  const [destinationCall, setDestinationCall] = useState('');
  const [handGestureDescription, setHandGestureDescription] = useState('');
  const [fareQuoted, setFareQuoted] = useState('');
  const [farePaid, setFarePaid] = useState('');
  const [waitMin, setWaitMin] = useState('');
  const [rideMin, setRideMin] = useState('');
  const [walkMin, setWalkMin] = useState('');
  const [observedDate, setObservedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timePeriod, setTimePeriod] = useState<'morning' | 'afternoon' | 'evening'>('morning');
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('personally_travelled');
  const [accessibilityNotes, setAccessibilityNotes] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Issue report form state
  const [issueCategory, setIssueCategory] = useState<IssueReportCategory>('wrong_price');
  const [issueCorridor, setIssueCorridor] = useState('');
  const [issueDetails, setIssueDetails] = useState('');
  const [issueMessage, setIssueMessage] = useState<string | null>(null);

  // Import feedback state
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const originStops = useMemo(() => {
    if (!originLocationId) return [];
    const loc = LOCATION_BY_ID.get(originLocationId);
    if (!loc) return [];
    return BOARDING_STOPS.filter((s) => loc.stopIds.includes(s.id));
  }, [originLocationId]);

  const destStops = useMemo(() => {
    if (!destinationLocationId) return [];
    const loc = LOCATION_BY_ID.get(destinationLocationId);
    if (!loc) return [];
    return BOARDING_STOPS.filter((s) => loc.stopIds.includes(s.id));
  }, [destinationLocationId]);

  const blockerByObsId = useMemo(
    () => new Map(promotionBlockers.map((b) => [b.observationId, b.reasons])),
    [promotionBlockers]
  );

  const handleOriginChange = (value: string) => {
    setOriginName(value);
    const matched = matchLocationByName(value);
    if (matched) {
      setOriginLocationId(matched.id);
      const firstStopId = matched.stopIds[0] ?? '';
      setFromStopId(firstStopId);
      const stop = firstStopId ? STOP_BY_ID.get(firstStopId) : undefined;
      if (stop && !boardingLandmark) setBoardingLandmark(stop.publicLandmark);
      if (stop?.roadSide && !roadSide) setRoadSide(stop.roadSide);
    } else {
      setOriginLocationId('');
      setFromStopId('');
    }
  };

  const handleDestChange = (value: string) => {
    setDestinationName(value);
    const matched = matchLocationByName(value);
    if (matched) {
      setDestinationLocationId(matched.id);
      const firstStopId = matched.stopIds[0] ?? '';
      setToStopId(firstStopId);
      const stop = firstStopId ? STOP_BY_ID.get(firstStopId) : undefined;
      if (stop && !alightingLandmark) setAlightingLandmark(stop.publicLandmark);
    } else {
      setDestinationLocationId('');
      setToStopId('');
    }
  };

  const parseOptionalNumber = (val: string): number | null => {
    if (!val.trim()) return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const handleContributionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!originName.trim() || !destinationName.trim()) {
      setFormError('Enter both origin and destination.');
      return;
    }
    if (originName.trim().toLowerCase() === destinationName.trim().toLowerCase()) {
      setFormError('Origin and destination must be different.');
      return;
    }
    if (!boardingLandmark.trim() || !alightingLandmark.trim()) {
      setFormError('Provide exact public boarding and alighting landmarks.');
      return;
    }

    const now = new Date().toISOString();
    const obs: CommunityObservation = {
      id: `obs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
      originName: originName.trim(),
      destinationName: destinationName.trim(),
      originLocationId: originLocationId || undefined,
      destinationLocationId: destinationLocationId || undefined,
      fromStopId: fromStopId || undefined,
      toStopId: toStopId || undefined,
      mode,
      boardingLandmark: boardingLandmark.trim(),
      alightingLandmark: alightingLandmark.trim(),
      roadSide: roadSide.trim(),
      transferInstructions: transferInstructions.trim(),
      destinationCall: destinationCall.trim(),
      handGestureDescription: handGestureDescription.trim(),
      fareQuotedNgn: parseOptionalNumber(fareQuoted),
      farePaidNgn: parseOptionalNumber(farePaid),
      waitMinutes: parseOptionalNumber(waitMin),
      rideMinutes: parseOptionalNumber(rideMin),
      walkMinutes: parseOptionalNumber(walkMin),
      observedDate,
      timePeriod,
      evidenceType,
      accessibilityNotes: accessibilityNotes.trim(),
      additionalNotes: additionalNotes.trim(),
      status: user ? 'submitted_for_review' : 'draft',
    };

    const ok = await saveObservation(obs);
    if (ok) {
      setFormSuccess(
        user
          ? 'Delivered to the Waka Abuja pilot team for verification! Once approved, it will help power Verified Mode for everyone.'
          : typeof navigator !== 'undefined' && navigator.onLine
            ? 'Saved locally on this device and sent anonymously to the Waka Abuja pilot team for review.'
            : 'Saved locally on this device (offline). Reconnect or sign in with Google to send it to the Waka team.'
      );
      setOriginName('');
      setDestinationName('');
      setOriginLocationId('');
      setDestinationLocationId('');
      setFromStopId('');
      setToStopId('');
      setBoardingLandmark('');
      setAlightingLandmark('');
      setRoadSide('');
      setTransferInstructions('');
      setDestinationCall('');
      setHandGestureDescription('');
      setFareQuoted('');
      setFarePaid('');
      setWaitMin('');
      setRideMin('');
      setWalkMin('');
      setAccessibilityNotes('');
      setAdditionalNotes('');
    }
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssueMessage(null);
    if (!issueCorridor.trim() || !issueDetails.trim()) return;
    const ok = await submitIssueReport({
      category: issueCategory,
      corridorOrStop: issueCorridor.trim(),
      details: issueDetails.trim(),
    });
    if (ok) {
      setIssueMessage('Issue report saved locally on this device as a Draft for pilot review.');
      setIssueCorridor('');
      setIssueDetails('');
    }
  };

  const handleExportJson = () => {
    triggerFileDownload(
      `waka-field-observations-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ schemaVersion: 'waka-3.0-observations', observations }, null, 2),
      'application/json'
    );
  };

  const handleExportCsv = () => {
    triggerFileDownload(
      `waka-field-observations-${new Date().toISOString().slice(0, 10)}.csv`,
      observationsToCsv(observations),
      'text/csv;charset=utf-8'
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateObservationImport(text, observations);
      for (const obs of result.validObservations) {
        await saveObservation(obs);
      }
      setImportFeedback(
        `Imported ${result.validObservations.length} observation(s). Skipped ${result.skippedDuplicates} duplicate(s). Rejected ${result.rejectedCount} invalid row(s).${
          result.errors.length > 0 ? ` First issue: ${result.errors[0]}` : ''
        }`
      );
    } catch {
      setImportFeedback('Could not read the selected file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    const qOrigin = searchParams.get('origin');
    const qDest = searchParams.get('dest');
    const qMode = searchParams.get('mode');
    if (qOrigin) {
      const matched = LOCATION_BY_ID.get(qOrigin) ?? matchLocationByName(qOrigin);
      if (matched) {
        setOriginName(matched.name);
        setOriginLocationId(matched.id);
        const firstStop = matched.stopIds[0] ?? '';
        setFromStopId(firstStop);
        const stop = firstStop ? STOP_BY_ID.get(firstStop) : undefined;
        if (stop) {
          setBoardingLandmark(stop.publicLandmark);
          if (stop.roadSide) setRoadSide(stop.roadSide);
        }
      }
    }
    if (qDest) {
      const matched = LOCATION_BY_ID.get(qDest) ?? matchLocationByName(qDest);
      if (matched) {
        setDestinationName(matched.name);
        setDestinationLocationId(matched.id);
        const firstStop = matched.stopIds[0] ?? '';
        setToStopId(firstStop);
        const stop = firstStop ? STOP_BY_ID.get(firstStop) : undefined;
        if (stop) setAlightingLandmark(stop.publicLandmark);
      }
    }
    if (qMode === 'bus' || qMode === 'shuttle' || qMode === 'keke') {
      setMode(qMode);
    }
  }, [searchParams]);

  return (
    <div className="page-container stack-4">
      <header className="stack-2">
        <h1 style={{ fontSize: '1.6rem' }}>Community Fieldwork</h1>
        <p className="helper-text">
          Help map Abuja’s real boarding landmarks, destination calls, and paid fares. Every
          verified submission improves Waka’s route data for the whole city.
        </p>

        {isPilotAdmin ? (
          <div className="banner banner--verified" role="status">
            <strong>Pilot Admin Inbox Active:</strong> You are receiving live route observations,
            issue reports, and trip feedback from all signed-in Abuja commuters. Review and approve
            stop-linked entries in <strong>Pilot review workspace</strong> to publish them to
            Verified Mode for everyone.
          </div>
        ) : user ? (
          <div className="banner banner--verified" role="status">
            <strong>Connected to Waka Abuja Data Collection:</strong> Observations and issue reports
            you submit here are shared directly with the Waka team to verify landmarks, fares, and
            travel times. Unreviewed entries are never published automatically.
          </div>
        ) : (
          <div className="banner banner--demo row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span style={{ flex: '1 1 240px' }}>
              <strong>Share your street data with Waka:</strong> Right now entries save on this
              device only. Sign in with Google (1 tap) to send your observations directly to the
              Waka Abuja team.
            </span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => void signInWithGoogle()}
            >
              Sign in to share data
            </button>
          </div>
        )}
      </header>

      <div className="tabs-bar" role="tablist" aria-label="Community sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'contribute'}
          className={`tab-btn${tab === 'contribute' ? ' active' : ''}`}
          onClick={() => setTab('contribute')}
        >
          Log route observation
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'scout'}
          className={`tab-btn${tab === 'scout' ? ' active' : ''}`}
          onClick={() => setTab('scout')}
        >
          Field Scout (Live)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'report'}
          className={`tab-btn${tab === 'report' ? ' active' : ''}`}
          onClick={() => setTab('report')}
        >
          Report an issue
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'review'}
          className={`tab-btn${tab === 'review' ? ' active' : ''}`}
          onClick={() => setTab('review')}
        >
          Pilot review workspace ({observations.length + issues.length})
        </button>
      </div>

      {/* TAB: Field Scout (Live Stopwatch + Pilot Coverage Tracker + WhatsApp Invite) */}
      {tab === 'scout' && (
        <div className="stack-4">
          <FieldScoutStopwatch />
          <PilotInviteCard />
        </div>
      )}

      {/* TAB 1: Contribution Form */}
      {tab === 'contribute' && (
        <form className="card stack-4" onSubmit={handleContributionSubmit} noValidate>
          <div>
            <h2 style={{ fontSize: '1.15rem' }}>Record a real Abuja journey observation</h2>
            <p className="helper-text" style={{ marginTop: 4 }}>
              No personal contact details required. Focus on landmarks and what you actually paid.
            </p>
          </div>

          <datalist id="abuja-place-suggestions">
            {ABUJA_LOCATIONS.map((loc) => (
              <option key={loc.id} value={loc.name} />
            ))}
          </datalist>

          <div className="grid-2">
            <div className="field-group">
              <label htmlFor="obs-origin" className="field-label">
                ORIGIN *
              </label>
              <input
                id="obs-origin"
                className="input"
                list="abuja-place-suggestions"
                placeholder="e.g. Lugbe"
                value={originName}
                onChange={(e) => handleOriginChange(e.target.value)}
                required
              />
              {originStops.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <label htmlFor="obs-from-stop" className="helper-text" style={{ display: 'block', marginBottom: 4 }}>
                    Mapped boarding stop (enables Verified Mode promotion)
                  </label>
                  <select
                    id="obs-from-stop"
                    className="select"
                    value={fromStopId}
                    onChange={(e) => {
                      setFromStopId(e.target.value);
                      const stop = STOP_BY_ID.get(e.target.value);
                      if (stop) {
                        setBoardingLandmark(stop.publicLandmark);
                        if (stop.roadSide) setRoadSide(stop.roadSide);
                      }
                    }}
                  >
                    {originStops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="obs-dest" className="field-label">
                DESTINATION *
              </label>
              <input
                id="obs-dest"
                className="input"
                list="abuja-place-suggestions"
                placeholder="e.g. Garki Area 1"
                value={destinationName}
                onChange={(e) => handleDestChange(e.target.value)}
                required
              />
              {destStops.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <label htmlFor="obs-to-stop" className="helper-text" style={{ display: 'block', marginBottom: 4 }}>
                    Mapped alighting stop
                  </label>
                  <select
                    id="obs-to-stop"
                    className="select"
                    value={toStopId}
                    onChange={(e) => {
                      setToStopId(e.target.value);
                      const stop = STOP_BY_ID.get(e.target.value);
                      if (stop) setAlightingLandmark(stop.publicLandmark);
                    }}
                  >
                    {destStops.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label htmlFor="obs-mode" className="field-label">
                TRANSPORT MODE *
              </label>
              <select
                id="obs-mode"
                className="select"
                value={mode}
                onChange={(e) => setMode(e.target.value as PublicTransportMode)}
              >
                <option value="bus">Bus</option>
                <option value="shuttle">Shuttle</option>
                <option value="keke">Keke</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="obs-paid" className="field-label">
                FARE ACTUALLY PAID (₦)
              </label>
              <input
                id="obs-paid"
                className="input"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="e.g. 500"
                value={farePaid}
                onChange={(e) => setFarePaid(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label htmlFor="obs-board" className="field-label">
                EXACT BOARDING LANDMARK *
              </label>
              <input
                id="obs-board"
                className="input"
                placeholder="e.g. Under Lugbe FHA pedestrian bridge"
                value={boardingLandmark}
                onChange={(e) => setBoardingLandmark(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="obs-alight" className="field-label">
                EXACT ALIGHTING LANDMARK *
              </label>
              <input
                id="obs-alight"
                className="input"
                placeholder="e.g. Area 1 Roundabout lay-by"
                value={alightingLandmark}
                onChange={(e) => setAlightingLandmark(e.target.value)}
                required
              />
            </div>
          </div>

          <details className="card card--subtle">
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.92rem',
                color: 'var(--waka-ink)',
                listStyle: 'none',
              }}
            >
              + Add optional street details (road side, callout, timings &amp; notes)
            </summary>

            <div className="stack-3" style={{ marginTop: 14 }}>
              <div className="grid-2">
                <div className="field-group">
                  <label htmlFor="obs-roadside" className="field-label">
                    SIDE OF THE ROAD (WHERE RELEVANT)
                  </label>
                  <input
                    id="obs-roadside"
                    className="input"
                    placeholder="e.g. City-bound service lane facing City Gate"
                    value={roadSide}
                    onChange={(e) => setRoadSide(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="obs-call" className="field-label">
                    DRIVER / CONDUCTOR DESTINATION CALL
                  </label>
                  <input
                    id="obs-call"
                    className="input"
                    placeholder='e.g. "Area One straight!"'
                    value={destinationCall}
                    onChange={(e) => setDestinationCall(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label htmlFor="obs-gesture" className="field-label">
                    HAND GESTURE (ONLY IF ACTUALLY OBSERVED)
                  </label>
                  <input
                    id="obs-gesture"
                    className="input"
                    placeholder="Leave blank if no gesture was observed"
                    value={handGestureDescription}
                    onChange={(e) => setHandGestureDescription(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="obs-transfer" className="field-label">
                    TRANSFER INSTRUCTIONS (IF APPLICABLE)
                  </label>
                  <input
                    id="obs-transfer"
                    className="input"
                    placeholder="e.g. Cross pedestrian bridge to north-bound bay"
                    value={transferInstructions}
                    onChange={(e) => setTransferInstructions(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label htmlFor="obs-quoted" className="field-label">
                    FARE QUOTED (₦)
                  </label>
                  <input
                    id="obs-quoted"
                    className="input"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="e.g. 600"
                    value={fareQuoted}
                    onChange={(e) => setFareQuoted(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="obs-evidence" className="field-label">
                    EVIDENCE TYPE
                  </label>
                  <select
                    id="obs-evidence"
                    className="select"
                    value={evidenceType}
                    onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                  >
                    <option value="personally_travelled">Personally travelled</option>
                    <option value="observed">Observed at stop</option>
                    <option value="reported">Reported by commuter</option>
                  </select>
                </div>
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label htmlFor="obs-date" className="field-label">
                    DATE OBSERVED
                  </label>
                  <input
                    id="obs-date"
                    className="input"
                    type="date"
                    value={observedDate}
                    onChange={(e) => setObservedDate(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="obs-period" className="field-label">
                    TIME PERIOD
                  </label>
                  <select
                    id="obs-period"
                    className="select"
                    value={timePeriod}
                    onChange={(e) =>
                      setTimePeriod(e.target.value as 'morning' | 'afternoon' | 'evening')
                    }
                  >
                    <option value="morning">Morning</option>
                    <option value="afternoon">Afternoon</option>
                    <option value="evening">Evening</option>
                  </select>
                </div>
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label htmlFor="obs-wait" className="field-label">
                    WAIT TIME (MIN)
                  </label>
                  <input
                    id="obs-wait"
                    className="input"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="e.g. 8"
                    value={waitMin}
                    onChange={(e) => setWaitMin(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="obs-ride" className="field-label">
                    RIDE TIME (MIN)
                  </label>
                  <input
                    id="obs-ride"
                    className="input"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="e.g. 25"
                    value={rideMin}
                    onChange={(e) => setRideMin(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label htmlFor="obs-walk" className="field-label">
                    WALKING TIME TO / FROM STOP (MIN)
                  </label>
                  <input
                    id="obs-walk"
                    className="input"
                    type="number"
                    min={0}
                    inputMode="numeric"
                    placeholder="e.g. 4"
                    value={walkMin}
                    onChange={(e) => setWalkMin(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="obs-access" className="field-label">
                    ACCESSIBILITY / PUBLIC NOTES (OPTIONAL)
                  </label>
                  <input
                    id="obs-access"
                    className="input"
                    placeholder="e.g. High curb, pedestrian bridge stairs"
                    value={accessibilityNotes}
                    onChange={(e) => setAccessibilityNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="obs-notes" className="field-label">
                  OTHER PUBLIC OBSERVATIONS (OPTIONAL)
                </label>
                <textarea
                  id="obs-notes"
                  className="textarea"
                  placeholder="Any traffic pattern, rain surge, or helpful landmark detail..."
                  value={additionalNotes}
                  onChange={(e) => setAdditionalNotes(e.target.value)}
                />
              </div>
            </div>
          </details>

          {formError && (
            <p className="error-text" role="alert">
              {formError}
            </p>
          )}
          {formSuccess && (
            <p style={{ color: 'var(--waka-success-ink)', fontWeight: 600 }} role="status">
              {formSuccess}
            </p>
          )}

          <div className="row-wrap" style={{ gap: 10 }}>
            <button type="submit" className="btn btn--primary">
              {user ? 'Submit observation to Waka team →' : 'Save observation draft locally'}
            </button>
            {!user && (
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => void signInWithGoogle()}
              >
                Sign in &amp; send (keeps your form)
              </button>
            )}
          </div>
        </form>
      )}

      {/* TAB 2: Issue Reports */}
      {tab === 'report' && (
        <form className="card stack-3" onSubmit={handleIssueSubmit}>
          <h2 style={{ fontSize: '1.15rem' }}>Report a route or stop issue</h2>
          <p className="helper-text">
            Flag wrong prices, moved stops, unavailable services, confusing directions, or missing
            corridors. Saved locally on this device for pilot review.
          </p>

          <div className="field-group">
            <label htmlFor="issue-cat" className="field-label">
              ISSUE TYPE
            </label>
            <select
              id="issue-cat"
              className="select"
              value={issueCategory}
              onChange={(e) => setIssueCategory(e.target.value as IssueReportCategory)}
            >
              <option value="wrong_price">Wrong price</option>
              <option value="moved_stop">Moved stop</option>
              <option value="unavailable_service">Unavailable service</option>
              <option value="confusing_directions">Confusing directions</option>
              <option value="missing_route">Missing route</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="issue-corridor" className="field-label">
              CORRIDOR OR STOP *
            </label>
            <input
              id="issue-corridor"
              className="input"
              placeholder="e.g. Berger Junction → Jabi"
              value={issueCorridor}
              onChange={(e) => setIssueCorridor(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label htmlFor="issue-details" className="field-label">
              WHAT HAPPENED? *
            </label>
            <textarea
              id="issue-details"
              className="textarea"
              placeholder="Share what you observed..."
              value={issueDetails}
              onChange={(e) => setIssueDetails(e.target.value)}
              required
            />
          </div>

          {issueMessage && (
            <p style={{ color: 'var(--waka-success-ink)', fontWeight: 600 }} role="status">
              {issueMessage}
            </p>
          )}

          <div>
            <button type="submit" className="btn btn--forest">
              Save issue report draft
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: Local Pilot Review Workspace */}
      {tab === 'review' && (() => {
        const routeTimes = pilotEvents
          .filter((e) => e.type === 'route_found' && typeof e.durationMs === 'number')
          .map((e) => e.durationMs as number)
          .sort((a, b) => a - b);
        const medianRouteSec =
          routeTimes.length > 0
            ? (routeTimes[Math.floor(routeTimes.length / 2)] / 1000).toFixed(1)
            : null;
        const guidedStarted = pilotEvents.filter((e) => e.type === 'guided_started').length;
        const guidedCompleted = pilotEvents.filter((e) => e.type === 'guided_completed').length;
        const avgClarity =
          tripFeedback.length > 0
            ? (
                tripFeedback.reduce((sum, f) => sum + f.stepClarity, 0) / tripFeedback.length
              ).toFixed(1)
            : null;

        const handleExportPilotPack = () => {
          triggerFileDownload(
            `waka-pilot-evaluation-${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(
              {
                schemaVersion: 'waka-3.0-pilot-pack',
                exportedAt: new Date().toISOString(),
                summary: {
                  observationsCount: observations.length,
                  promotedVerifiedSegments: promotedVerifiedSegments.length,
                  issuesCount: issues.length,
                  medianTimeToRouteSec: medianRouteSec ? Number(medianRouteSec) : null,
                  guidedStarted,
                  guidedCompleted,
                  tripFeedbackCount: tripFeedback.length,
                  averageStepClarity: avgClarity ? Number(avgClarity) : null,
                },
                observations,
                issues,
                pilotEvents,
                tripFeedback,
              },
              null,
              2
            ),
            'application/json'
          );
        };

        return (
          <section aria-label="Local pilot owner review workspace" className="stack-4">
            <PilotAdminAnalytics
              observations={observations}
              guestSubmissions={guestSubmissions}
              isPilotAdmin={isPilotAdmin}
              onPromoteGuestSubmission={promoteGuestSubmission}
              onDismissGuestSubmission={dismissGuestSubmission}
            />

            <div className="card card--subtle stack-3">
              <div className="row-between">
                <div>
                  <h2 style={{ fontSize: '1.12rem' }}>Local Pilot Review Workspace</h2>
                  <p className="helper-text">
                    For the pilot owner. Export drafts as JSON/CSV or import validated field packs.
                    Only observations explicitly marked <strong>Approved</strong> (with mapped stops,
                    paid fare, and ride time) are promoted to Verified Mode on this device.
                  </p>
                </div>
                <span className="badge badge--demo">Device-local only</span>
              </div>

              <div className="callout-box row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <strong>
                    {promotedVerifiedSegments.length} locally verified segment
                    {promotedVerifiedSegments.length === 1 ? '' : 's'} active
                  </strong>
                  <p className="helper-text" style={{ marginTop: 2 }}>
                    {promotedVerifiedSegments.length > 0
                      ? 'Switch to Verified Mode to test your approved fieldwork in the planner and map.'
                      : 'Approve a stop-linked observation with paid fare & ride time to unlock Verified Mode.'}
                  </p>
                </div>
                {promotedVerifiedSegments.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--forest btn--sm"
                    onClick={() => {
                      setDataMode('verified');
                      navigate('/');
                    }}
                  >
                    Test in Verified Mode
                  </button>
                )}
              </div>

              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={observations.length === 0}
                  onClick={handleExportJson}
                >
                  Export JSON ({observations.length})
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={observations.length === 0}
                  onClick={handleExportCsv}
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Import JSON file
                </button>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={handleExportPilotPack}
                >
                  Export Pilot Metrics Pack
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  aria-label="Import observations JSON file"
                  onChange={handleImportFile}
                />
              </div>

              {importFeedback && (
                <p className="helper-text" role="status">
                  <strong>Import result:</strong> {importFeedback}
                </p>
              )}
            </div>

            {/* Pilot Acceptance Scorecard */}
            <div className="card stack-3">
              <div className="row-between">
                <h3 style={{ fontSize: '1.05rem' }}>Pilot acceptance metrics (this device)</h3>
                <span className="badge badge--muted">Local telemetry</span>
              </div>
              <div className="metric-grid">
                <div className="metric-tile">
                  <span className="metric-label">Median time to route</span>
                  <strong className="metric-value tabular">
                    {medianRouteSec ? `${medianRouteSec}s` : '—'}
                  </strong>
                  <span className="helper-text">{routeTimes.length} searches</span>
                </div>
                <div className="metric-tile">
                  <span className="metric-label">Guided completions</span>
                  <strong className="metric-value tabular">
                    {guidedCompleted}/{guidedStarted}
                  </strong>
                  <span className="helper-text">Started vs completed</span>
                </div>
                <div className="metric-tile">
                  <span className="metric-label">Step clarity rating</span>
                  <strong className="metric-value tabular">
                    {avgClarity ? `${avgClarity}/5` : '—'}
                  </strong>
                  <span className="helper-text">{tripFeedback.length} trip reviews</span>
                </div>
              </div>
              {tripFeedback.length > 0 && (
                <div className="stack-2">
                  <p className="field-label">RECENT TRIP FEEDBACK</p>
                  {tripFeedback.slice(0, 4).map((fb) => (
                    <div key={fb.id} className="callout-box">
                      <div className="row-between">
                        <strong>{fb.corridor}</strong>
                        <span className="badge badge--muted">
                          {fb.reachedDestination ? 'Arrived' : 'Did not finish'} · Clarity {fb.stepClarity}/5
                        </span>
                      </div>
                      <p className="helper-text" style={{ marginTop: 4 }}>
                        Fare accuracy: {fb.fareAccuracy.replace('_', ' ')}
                        {fb.actualFarePaidNgn !== null ? ` · Paid ${formatNaira(fb.actualFarePaidNgn)}` : ''}
                        {fb.comment ? ` — "${fb.comment}"` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Observations Queue */}
            <div className="stack-3">
              <h3 style={{ fontSize: '1.05rem' }}>Field observations ({observations.length})</h3>
              {observations.length === 0 ? (
                <div className="empty-state">
                  <p className="helper-text">
                    No local field observations recorded yet. Use &ldquo;Log route observation&rdquo;
                    or import a JSON pack.
                  </p>
                </div>
              ) : (
                observations.map((obs) => {
                  const blockers = blockerByObsId.get(obs.id);
                  const isLiveVerified = obs.status === 'approved' && !blockers;
                  return (
                    <article key={obs.id} className="card stack-2">
                      <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                        <strong>
                          {obs.originName} → {obs.destinationName} ({modeLabel(obs.mode)})
                        </strong>
                        <div className="row-wrap">
                          {isLiveVerified && (
                            <span className="badge badge--easiest">Live in Verified Mode</span>
                          )}
                          <span className="badge badge--muted">{statusLabel(obs.status)}</span>
                        </div>
                      </div>
                      <p className="helper-text">
                        Board: {obs.boardingLandmark} · Alight: {obs.alightingLandmark}
                      </p>
                      <div className="journey-meta-row">
                        {obs.farePaidNgn !== null && (
                          <span className="tabular">Paid: {formatNaira(obs.farePaidNgn)}</span>
                        )}
                        {obs.fareQuotedNgn !== null && (
                          <span className="tabular">Quoted: {formatNaira(obs.fareQuotedNgn)}</span>
                        )}
                        {obs.rideMinutes !== null && (
                          <span className="tabular">Ride: {obs.rideMinutes} min</span>
                        )}
                        <span>{formatShortDate(obs.observedDate)} ({obs.timePeriod})</span>
                        <span>Evidence: {obs.evidenceType.replace('_', ' ')}</span>
                      </div>
                      {blockers && blockers.length > 0 && (
                        <p className="error-text" style={{ fontSize: '0.84rem' }}>
                          Not promoted to Verified Mode yet: {blockers.join('; ')}.
                        </p>
                      )}
                      <div className="row-wrap" style={{ marginTop: 4 }}>
                        <label className="sr-only" htmlFor={`status-${obs.id}`}>
                          Review status
                        </label>
                        <select
                          id={`status-${obs.id}`}
                          className="select"
                          style={{ width: 'auto', minWidth: 190 }}
                          value={obs.status}
                          onChange={(e) =>
                            void setObservationStatus(obs.id, e.target.value as VerificationStatus)
                          }
                        >
                          {REVIEW_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {statusLabel(st)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          onClick={() => void deleteObservation(obs.id)}
                        >
                          Delete draft
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {/* Issue Reports Queue */}
            <div className="stack-3">
              <h3 style={{ fontSize: '1.05rem' }}>Reported issues ({issues.length})</h3>
              {issues.length === 0 ? (
                <p className="helper-text">No local issue reports yet.</p>
              ) : (
                issues.map((iss) => (
                  <article key={iss.id} className="card stack-2">
                    <div className="row-between">
                      <strong>{iss.corridorOrStop}</strong>
                      <span className="badge badge--demo">{iss.category.replace('_', ' ')}</span>
                    </div>
                    <p style={{ fontSize: '0.9rem' }}>{iss.details}</p>
                    <div className="row-between">
                      <span className="helper-text">Logged {formatShortDate(iss.createdAt)}</span>
                      <select
                        aria-label={`Status for issue ${iss.corridorOrStop}`}
                        className="select"
                        style={{ width: 'auto' }}
                        value={iss.status}
                        onChange={(e) =>
                          void setIssueStatus(iss.id, e.target.value as VerificationStatus)
                        }
                      >
                        {REVIEW_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {statusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        );
      })()}
    </div>
  );
};
