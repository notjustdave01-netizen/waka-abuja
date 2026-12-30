import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModeIcon } from '../../components/Icons';
import {
  confidenceLabel,
  formatDistance,
  formatNairaRange,
  formatShortDate,
  formatTimeRange,
  modeLabel,
  suggestChangeBreakdown,
} from '../../engine/format';
import { useWaka } from '../../storage/WakaContext';
import type { IssueReportCategory, JourneyOption } from '../../types/transport';

interface JourneyDetailProps {
  journey: JourneyOption;
  onBack: () => void;
}

export const JourneyDetail: React.FC<JourneyDetailProps> = ({ journey, onBack }) => {
  const navigate = useNavigate();
  const {
    isJourneySaved,
    saveJourneyOffline,
    removeSavedJourney,
    startGuidedTrip,
    submitIssueReport,
  } = useWaka();

  const savedRecord = isJourneySaved(journey.signature);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<IssueReportCategory>('wrong_price');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSaved, setReportSaved] = useState(false);

  const [shareMessage, setShareMessage] = useState<string | null>(null);

  const handleToggleSave = async () => {
    if (savedRecord) {
      await removeSavedJourney(savedRecord.id);
      setSaveMessage('Removed from saved journeys.');
    } else {
      const ok = await saveJourneyOffline(journey);
      setSaveMessage(ok ? 'Saved on this device for offline viewing.' : null);
    }
  };

  const handleShare = async () => {
    const lines: string[] = [
      `Waka Abuja Route: ${journey.origin.name} → ${journey.destination.name}`,
      `Budget: ${formatNairaRange(journey.totalFareMinNgn, journey.totalFareMaxNgn)} · Time: ${formatTimeRange(journey.totalTimeMin, journey.totalTimeMax)}`,
      journey.dataset === 'demo' ? '(Demo pilot route — confirm fares locally)' : '(Verified route)',
      '',
    ];
    let stepNum = 1;
    for (const leg of journey.legs) {
      if (leg.type === 'transfer_walk') {
        lines.push(`${stepNum}. Walk to transfer: ${leg.alightingInstruction}`);
      } else {
        lines.push(
          `${stepNum}. Board ${modeLabel(leg.mode)} at ${leg.boardingLandmark}${leg.roadSide ? ` (${leg.roadSide})` : ''}. Call "${leg.destinationCall ?? leg.toStop.name}". Fare: ${formatNairaRange(leg.fareMinNgn, leg.fareMaxNgn)}. Alight at ${leg.alightingLandmark}.`
        );
      }
      stepNum++;
    }
    const shareUrl = `${window.location.origin}/?from=${encodeURIComponent(journey.origin.id)}&to=${encodeURIComponent(journey.destination.id)}&period=${encodeURIComponent(journey.period)}`;
    lines.push('', `Open in Waka: ${shareUrl}`);
    const text = lines.join('\n');

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Waka: ${journey.origin.name} → ${journey.destination.name}`,
          text,
        });
        setShareMessage('Route shared.');
        return;
      }
    } catch {
      // User cancelled or share failed; fall through to clipboard
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareMessage('Directions copied! Ready to paste in WhatsApp or SMS.');
        return;
      }
    } catch {
      // ignore
    }
    setShareMessage('Could not copy automatically — use your browser share menu.');
  };

  const handleStartTrip = async () => {
    await startGuidedTrip(journey);
    navigate('/guided');
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportDetails.trim()) return;
    const ok = await submitIssueReport({
      category: reportCategory,
      corridorOrStop: `${journey.origin.name} → ${journey.destination.name}`,
      details: reportDetails.trim(),
      journeyId: journey.id,
    });
    if (ok) {
      setReportSaved(true);
      setReportDetails('');
    }
  };

  return (
    <section className="stack-4" aria-label="Journey details">
      <div className="row-between">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onBack}>
          ← Back to results
        </button>
        <span className={`badge ${journey.dataset === 'demo' ? 'badge--demo' : 'badge--balanced'}`}>
          {journey.dataset === 'demo' ? 'Demo route — do not travel with this' : 'Verified route'}
        </span>
      </div>

      {/* Summary Header Card */}
      <div className="card stack-3">
        <div>
          <h2 style={{ fontSize: '1.3rem' }}>
            {journey.origin.name} → {journey.destination.name}
          </h2>
          <p className="helper-text" style={{ marginTop: 4 }}>
            {journey.recommendationReason}
          </p>
        </div>

        <div className="journey-figures">
          <div>
            <div className="fare-figure tabular">
              {formatNairaRange(journey.totalFareMinNgn, journey.totalFareMaxNgn)}
            </div>
            <div className="helper-text">Estimated total · per person</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="time-figure tabular">
              {formatTimeRange(journey.totalTimeMin, journey.totalTimeMax)}
            </div>
            <div className="helper-text">
              {journey.transfers === 0
                ? 'Direct (0 transfers)'
                : `${journey.transfers} transfer${journey.transfers > 1 ? 's' : ''}`}
              {journey.totalWalkMeters ? ` · ${formatDistance(journey.totalWalkMeters)}` : ''}
            </div>
          </div>
        </div>

        <div className="journey-actions">
          <button type="button" className="btn btn--primary" onClick={handleStartTrip}>
            Start journey →
          </button>
          <button type="button" className="btn btn--secondary" onClick={handleToggleSave}>
            {savedRecord ? '★ Saved offline' : '☆ Save for offline'}
          </button>
          <button type="button" className="btn btn--outline btn--sm" onClick={handleShare}>
            Share / Copy route
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => {
              setReportOpen((prev) => !prev);
              setReportSaved(false);
            }}
          >
            Report issue
          </button>
        </div>

        {(saveMessage || shareMessage) && (
          <p className="helper-text" role="status">
            {shareMessage ?? saveMessage}
          </p>
        )}
      </div>

      {/* Inline Issue Report Drawer */}
      {reportOpen && (
        <form className="card card--subtle stack-3" onSubmit={handleIssueSubmit}>
          <div className="row-between">
            <h3 style={{ fontSize: '1rem' }}>Report incorrect information</h3>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setReportOpen(false)}
            >
              Close
            </button>
          </div>
          <p className="helper-text">
            Stored locally on this device as a draft for pilot review (not sent to a server).
          </p>
          <div className="field-group">
            <label htmlFor="detail-issue-cat" className="field-label">
              What is wrong?
            </label>
            <select
              id="detail-issue-cat"
              className="select"
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value as IssueReportCategory)}
            >
              <option value="wrong_price">Wrong fare range</option>
              <option value="moved_stop">Boarding stop moved</option>
              <option value="unavailable_service">Service unavailable</option>
              <option value="confusing_directions">Confusing directions or landmark</option>
              <option value="missing_route">Missing route</option>
            </select>
          </div>
          <div className="field-group">
            <label htmlFor="detail-issue-text" className="field-label">
              Details
            </label>
            <textarea
              id="detail-issue-text"
              className="textarea"
              placeholder="Share what you observed (fare paid, landmark name, time of day)..."
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              required
            />
          </div>
          <div className="row-wrap">
            <button type="submit" className="btn btn--forest btn--sm">
              Save issue draft
            </button>
            {reportSaved && (
              <span className="helper-text" role="status">
                Saved to local pilot review queue in Community.
              </span>
            )}
          </div>
        </form>
      )}

      {/* Vertical Step-by-Step Timeline */}
      <div className="card stack-3">
        <h3 style={{ fontSize: '1.08rem' }}>Step-by-step street instructions</h3>
        <div className="timeline">
          {journey.legs.map((leg, idx) => {
            if (leg.type === 'transfer_walk') {
              return (
                <div key={leg.id} className="timeline-step">
                  <span className="timeline-dot timeline-dot--transfer" aria-hidden="true" />
                  <div className="row-wrap" style={{ marginBottom: 4 }}>
                    <span className="mode-pill mode-pill--walking">
                      <ModeIcon mode="walking" /> Transfer walk
                    </span>
                    <span className="helper-text tabular">
                      {formatTimeRange(leg.walkMin, leg.walkMax)}
                      {leg.walkDistanceMeters ? ` · ~${leg.walkDistanceMeters} m` : ''}
                    </span>
                  </div>
                  <strong>Walk to {leg.toStop.name}</strong>
                  <p className="helper-text" style={{ marginTop: 4 }}>
                    {leg.alightingInstruction}
                  </p>
                  <p className="helper-text" style={{ marginTop: 2 }}>
                    <strong>Landmark cue:</strong> {leg.boardingLandmark}
                  </p>
                </div>
              );
            }

            const isFinal = idx === journey.legs.length - 1;
            return (
              <React.Fragment key={leg.id}>
                <div className="timeline-step">
                  <span className="timeline-dot" aria-hidden="true" />
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <span className={`mode-pill mode-pill--${leg.mode}`}>
                      <ModeIcon mode={leg.mode} /> {modeLabel(leg.mode)} · {leg.serviceLabel}
                    </span>
                    <strong className="tabular">
                      {formatNairaRange(leg.fareMinNgn, leg.fareMaxNgn)}
                    </strong>
                  </div>

                  <div className="stack-2" style={{ fontSize: '0.9rem' }}>
                    <p>
                      <strong>1. Boarding landmark:</strong> {leg.boardingLandmark}
                    </p>
                    {leg.roadSide && (
                      <p>
                        <strong>2. Side of the road:</strong> {leg.roadSide}
                      </p>
                    )}
                    {leg.destinationCall && (
                      <div className="callout-box">
                        <strong>3. Destination call:</strong> {leg.destinationCall}
                        <div className="helper-text" style={{ marginTop: 4 }}>
                          Confirm the fare ({formatNairaRange(leg.fareMinNgn, leg.fareMaxNgn)}{' '}
                          {leg.pricingBasis === 'per_vehicle' ? 'per vehicle' : 'per person'})
                          before entering.
                        </div>
                      </div>
                    )}
                    {leg.handGestureNote && (
                      <p className="helper-text">
                        <strong>Gesture note:</strong> {leg.handGestureNote}
                      </p>
                    )}
                    <p className="helper-text tabular">
                      Wait: {formatTimeRange(leg.waitMin, leg.waitMax)} · Ride:{' '}
                      {formatTimeRange(leg.rideMin, leg.rideMax)}
                    </p>
                    {leg.restrictionsNote && (
                      <p className="helper-text">
                        <strong>Restriction note:</strong> {leg.restrictionsNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="timeline-step">
                  <span
                    className={`timeline-dot ${isFinal ? 'timeline-dot--arrive' : ''}`}
                    aria-hidden="true"
                  />
                  <strong>
                    {isFinal ? 'Arrive & alight: ' : 'Alight for transfer: '}
                    {leg.alightingLandmark}
                  </strong>
                  <p className="helper-text" style={{ marginTop: 4 }}>
                    {leg.alightingInstruction}
                  </p>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Fare Intelligence Breakdown */}
      <div className="card stack-3">
        <div className="row-between">
          <h3 style={{ fontSize: '1.08rem' }}>Fare intelligence</h3>
          <span className="badge badge--muted">{confidenceLabel(journey.confidence)}</span>
        </div>

        <div className="stack-2">
          {journey.legs
            .filter((l) => l.type === 'transit')
            .map((leg) => (
              <div
                key={`fare-${leg.id}`}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--waka-surface-subtle)',
                  border: '1px solid var(--waka-border)',
                }}
              >
                <div className="row-between">
                  <strong>
                    {leg.fromStop.name} → {leg.toStop.name} ({modeLabel(leg.mode)})
                  </strong>
                  <strong className="tabular">
                    {formatNairaRange(leg.fareMinNgn, leg.fareMaxNgn)}
                  </strong>
                </div>
                <div className="journey-meta-row" style={{ marginTop: 6 }}>
                  {leg.offPeakFareMinNgn !== undefined && leg.offPeakFareMaxNgn !== undefined && (
                    <span className="tabular">
                      <strong>Off-peak:</strong> {formatNairaRange(leg.offPeakFareMinNgn, leg.offPeakFareMaxNgn)}
                    </span>
                  )}
                  {leg.peakFareMinNgn !== undefined && leg.peakFareMaxNgn !== undefined && (
                    <span className="tabular">
                      <strong>Peak:</strong> {formatNairaRange(leg.peakFareMinNgn, leg.peakFareMaxNgn)}
                    </span>
                  )}
                  <span>
                    Basis: {leg.pricingBasis === 'per_vehicle' ? 'Per vehicle' : 'Per person'}
                  </span>
                  {leg.quotedMinNgn !== undefined && leg.quotedMaxNgn !== undefined && (
                    <span className="tabular">
                      Quoted: {formatNairaRange(leg.quotedMinNgn, leg.quotedMaxNgn)}
                    </span>
                  )}
                  {leg.paidMinNgn !== undefined && leg.paidMaxNgn !== undefined && (
                    <span className="tabular">
                      Paid: {formatNairaRange(leg.paidMinNgn, leg.paidMaxNgn)}
                    </span>
                  )}
                  {journey.dataset === 'verified' && (
                    <>
                      <span>
                        {leg.observationCount} observation{leg.observationCount === 1 ? '' : 's'}
                      </span>
                      <span>Checked {formatShortDate(leg.lastVerifiedDate)}</span>
                    </>
                  )}
                </div>
                {leg.bargainingTip && (
                  <p className="helper-text" style={{ marginTop: 6 }}>
                    Tip: {leg.bargainingTip}
                  </p>
                )}
              </div>
            ))}
        </div>

        {/* Off-Peak vs Peak Reality Bar (strictly from recorded leg observations) */}
        {(() => {
          const transitLegs = journey.legs.filter((l) => l.type === 'transit');
          const hasBoth =
            transitLegs.length > 0 &&
            transitLegs.every(
              (l) =>
                l.offPeakFareMinNgn !== undefined &&
                l.offPeakFareMaxNgn !== undefined &&
                l.peakFareMinNgn !== undefined &&
                l.peakFareMaxNgn !== undefined
            );
          if (!hasBoth) return null;
          const offMin = transitLegs.reduce((s, l) => s + (l.offPeakFareMinNgn ?? 0), 0);
          const offMax = transitLegs.reduce((s, l) => s + (l.offPeakFareMaxNgn ?? 0), 0);
          const pkMin = transitLegs.reduce((s, l) => s + (l.peakFareMinNgn ?? 0), 0);
          const pkMax = transitLegs.reduce((s, l) => s + (l.peakFareMaxNgn ?? 0), 0);
          const maxScale = Math.max(pkMax, offMax, 1);
          const offWidth = Math.round((offMax / maxScale) * 100);
          const pkWidth = Math.round((pkMax / maxScale) * 100);
          return (
            <div className="card card--subtle stack-2" aria-label="Off-peak versus peak fare comparison">
              <span className="field-label">OFF-PEAK VS PEAK FARE REALITY</span>
              <div className="stack-2">
                <div>
                  <div className="row-between" style={{ fontSize: '0.84rem', marginBottom: 4 }}>
                    <span>Off-peak (midday / quiet hours)</span>
                    <strong className="tabular">{formatNairaRange(offMin, offMax)}</strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${offWidth}%`, background: 'var(--waka-forest)' }}
                    />
                  </div>
                </div>
                <div>
                  <div className="row-between" style={{ fontSize: '0.84rem', marginBottom: 4 }}>
                    <span>Peak (morning / evening rush)</span>
                    <strong className="tabular">{formatNairaRange(pkMin, pkMax)}</strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${pkWidth}%`, background: 'var(--waka-yellow)' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        <div className="callout-box">
          <strong>Carry change tip:</strong>{' '}
          {suggestChangeBreakdown(journey.totalFareMinNgn, journey.totalFareMaxNgn)}
        </div>

        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <p className="helper-text" style={{ flex: '1 1 220px' }}>
            Observed ranges vary with peak traffic, rain, fuel prices, and bargaining. Always agree
            on your fare before boarding.
          </p>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => {
              const firstMode =
                journey.legs.find((l) => l.type === 'transit')?.mode ?? 'bus';
              navigate(
                `/community?origin=${encodeURIComponent(journey.origin.id)}&dest=${encodeURIComponent(
                  journey.destination.id
                )}&mode=${encodeURIComponent(firstMode)}`
              );
            }}
          >
            Log what I actually paid →
          </button>
        </div>
      </div>
    </section>
  );
};
