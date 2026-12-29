import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModeIcon } from '../../components/Icons';
import { STOP_BY_ID } from '../../data/locations';
import { formatNairaRange, modeLabel } from '../../engine/format';
import { getNetworkDataset } from '../../engine/router';
import { useWaka } from '../../storage/WakaContext';
import type { PublicTransportMode, RouteSegment } from '../../types/transport';

export const CalloutPhrasebook: React.FC = () => {
  const navigate = useNavigate();
  const { preferences, promotedVerifiedSegments } = useWaka();
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | PublicTransportMode>('all');
  const [flashSegment, setFlashSegment] = useState<RouteSegment | null>(null);

  const dataset = useMemo(
    () => getNetworkDataset(preferences.dataMode, promotedVerifiedSegments),
    [preferences.dataMode, promotedVerifiedSegments]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.segments.filter((seg) => {
      if (modeFilter !== 'all' && seg.mode !== modeFilter) return false;
      if (!q) return true;
      const from = STOP_BY_ID.get(seg.fromStopId)?.name ?? '';
      const to = STOP_BY_ID.get(seg.toStopId)?.name ?? '';
      return (
        seg.destinationCall.toLowerCase().includes(q) ||
        seg.boardingLandmark.toLowerCase().includes(q) ||
        seg.alightingLandmark.toLowerCase().includes(q) ||
        from.toLowerCase().includes(q) ||
        to.toLowerCase().includes(q)
      );
    });
  }, [dataset.segments, query, modeFilter]);

  if (dataset.segments.length === 0) {
    return (
      <div className="empty-state">
        <h2>No verified destination calls yet</h2>
        <p className="helper-text">
          Waka only lists documented destination calls — we never invent street slang or gestures.
          Switch to Demo Mode to preview sample Abuja calls, or contribute real ones in Community.
        </p>
        <div className="row-wrap" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn--primary" onClick={() => navigate('/community')}>
            Contribute a destination call
          </button>
        </div>
      </div>
    );
  }

  return (
    <section aria-label="Abuja destination call phrasebook" className="stack-4">
      <div className="card card--subtle stack-3">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: '1.15rem' }}>What to call out at the bus stop</h2>
            <p className="helper-text" style={{ marginTop: 2 }}>
              Tap any card to open a high-contrast flashcard you can read or show at noisy stops.
            </p>
          </div>
          <span className={`badge ${preferences.dataMode === 'demo' ? 'badge--demo' : 'badge--easiest'}`}>
            {preferences.dataMode === 'demo' ? 'Demo calls' : 'Verified calls'}
          </span>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label htmlFor="pb-search" className="field-label">
              SEARCH CORRIDOR OR CALL
            </label>
            <input
              id="pb-search"
              className="input"
              placeholder="e.g. Area One, Berger, Wuse, Jabi..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="field-group">
            <span className="field-label">VEHICLE TYPE</span>
            <div className="period-row" role="group" aria-label="Filter by vehicle">
              {(['all', 'bus', 'shuttle', 'keke'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`period-btn${modeFilter === m ? ' active' : ''}`}
                  aria-pressed={modeFilter === m}
                  onClick={() => setModeFilter(m)}
                >
                  {m === 'all' ? 'All' : modeLabel(m)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p className="helper-text">No documented calls match &ldquo;{query}&rdquo;.</p>
        </div>
      ) : (
        <div className="grid-2">
          {filtered.map((seg) => {
            const from = STOP_BY_ID.get(seg.fromStopId);
            const to = STOP_BY_ID.get(seg.toStopId);
            return (
              <article key={seg.id} className="card stack-2">
                <div className="row-between" style={{ gap: 8 }}>
                  <span className={`mode-pill mode-pill--${seg.mode}`}>
                    <ModeIcon mode={seg.mode} size={14} /> {modeLabel(seg.mode)}
                  </span>
                  <span className="helper-text tabular">
                    {formatNairaRange(seg.fare.offPeak.minNgn, seg.fare.peak.maxNgn)}
                  </span>
                </div>
                <strong style={{ fontSize: '0.96rem' }}>
                  {from?.name ?? seg.fromStopId} → {to?.name ?? seg.toStopId}
                </strong>
                <div className="callout-box">
                  <span className="field-label" style={{ display: 'block', marginBottom: 2 }}>
                    CALL OUT
                  </span>
                  <strong style={{ fontSize: '1.12rem', color: 'var(--waka-forest)' }}>
                    &ldquo;{seg.destinationCall}&rdquo;
                  </strong>
                </div>
                <p className="helper-text">
                  <strong>Stand:</strong> {seg.boardingLandmark} ({seg.roadSide})
                </p>
                {seg.handGestureNote && (
                  <p className="helper-text">
                    <strong>Gesture:</strong> {seg.handGestureNote}
                  </p>
                )}
                <div style={{ marginTop: 'auto', paddingTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => setFlashSegment(seg)}
                  >
                    Open full-screen callout card
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {flashSegment && (
        <div
          className="onboard-backdrop"
          onClick={() => setFlashSegment(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen destination call card"
        >
          <div
            className="callout-flashcard callout-flashcard--modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row-between">
              <span className="callout-flashcard-label">
                {modeLabel(flashSegment.mode).toUpperCase()} · CALL OUT
              </span>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setFlashSegment(null)}
              >
                Close
              </button>
            </div>
            <strong className="callout-flashcard-phrase" style={{ fontSize: '2.1rem' }}>
              &ldquo;{flashSegment.destinationCall}&rdquo;
            </strong>
            <p style={{ fontSize: '0.95rem', color: 'var(--waka-on-dark-muted)' }}>
              Board at: {flashSegment.boardingLandmark}
              <br />
              Alight at: {flashSegment.alightingLandmark}
            </p>
            <span className="callout-flashcard-fare tabular">
              Off-peak {formatNairaRange(flashSegment.fare.offPeak.minNgn, flashSegment.fare.offPeak.maxNgn)} · Peak{' '}
              {formatNairaRange(flashSegment.fare.peak.minNgn, flashSegment.fare.peak.maxNgn)}
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
