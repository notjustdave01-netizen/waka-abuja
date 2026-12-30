import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModeIcon } from '../components/Icons';
import { ABUJA_LOCATIONS, LOCATION_BY_ID } from '../data/locations';
import { calculateCommuteBudget } from '../engine/commuteCalculator';
import { formatNairaRange, formatShortDate, formatTimeRange, modeLabel } from '../engine/format';
import { MultiStopBudgetPlanner } from '../features/saved/MultiStopBudgetPlanner';
import { useWaka } from '../storage/WakaContext';
import type { DeparturePeriod, PublicTransportMode, SavedJourneyRecord } from '../types/transport';

export const SavedPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    preferences,
    savedJourneys,
    removeSavedJourney,
    recentSearches,
    clearRecents,
    toggleFavoriteLocation,
    startGuidedTrip,
    isOnline,
  } = useWaka();

  const [tab, setTab] = useState<'journeys' | 'calculator' | 'multistop'>('journeys');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Commute calculator state (evaluates outward & return independently)
  const [calcOrigin, setCalcOrigin] = useState('lugbe');
  const [calcDest, setCalcDest] = useState('garki-area-1');
  const [calcDays, setCalcDays] = useState(5);
  const [outwardPeriod, setOutwardPeriod] = useState<DeparturePeriod>('morning');
  const [returnPeriod, setReturnPeriod] = useState<DeparturePeriod>('evening');
  const [calcModes, setCalcModes] = useState<PublicTransportMode[]>(['bus', 'shuttle', 'keke']);

  const commuteResult = useMemo(
    () =>
      calculateCommuteBudget({
        originId: calcOrigin,
        destinationId: calcDest,
        daysPerWeek: calcDays,
        outwardPeriod,
        returnPeriod,
        preferredModes: calcModes,
        dataMode: preferences.dataMode,
      }),
    [calcOrigin, calcDest, calcDays, outwardPeriod, returnPeriod, calcModes, preferences.dataMode]
  );

  const toggleCalcMode = (mode: PublicTransportMode) => {
    setCalcModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  };

  const handleOpenGuided = async (rec: SavedJourneyRecord) => {
    await startGuidedTrip(rec.journey);
    navigate('/guided');
  };

  return (
    <div className="page-container stack-4">
      <header className="row-between">
        <div>
          <h1 style={{ fontSize: '1.6rem' }}>Saved &amp; Commute</h1>
          <p className="helper-text" style={{ marginTop: 4 }}>
            {user
              ? 'Synced to your Waka account and cached offline on this device.'
              : 'Stored on this device only (sign in on Profile to cloud-sync). Saved itineraries stay readable offline.'}
          </p>
        </div>
        <span className={`badge ${isOnline ? 'badge--balanced' : 'badge--demo'}`}>
          {isOnline ? 'Online · Cached locally' : 'Offline · Reading device copy'}
        </span>
      </header>

      <div className="tabs-bar" role="tablist" aria-label="Saved sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'journeys'}
          className={`tab-btn${tab === 'journeys' ? ' active' : ''}`}
          onClick={() => setTab('journeys')}
        >
          Saved journeys ({savedJourneys.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'calculator'}
          className={`tab-btn${tab === 'calculator' ? ' active' : ''}`}
          onClick={() => setTab('calculator')}
        >
          Weekly &amp; monthly calculator
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'multistop'}
          className={`tab-btn${tab === 'multistop' ? ' active' : ''}`}
          onClick={() => setTab('multistop')}
        >
          Abuja Run (Multi-Stop)
        </button>
      </div>

      {tab === 'multistop' ? (
        <MultiStopBudgetPlanner />
      ) : tab === 'journeys' ? (
        <div className="stack-4">
          {/* Saved Offline Journeys */}
          <section aria-label="Saved offline journeys" className="stack-3">
            <h2 style={{ fontSize: '1.15rem' }}>Offline journey itineraries</h2>
            {savedJourneys.length === 0 ? (
              <div className="empty-state">
                <strong>No saved journeys yet</strong>
                <p className="helper-text">
                  Tap &ldquo;Save for offline&rdquo; on any route in Plan to store its full
                  landmarks, road sides, destination calls, and fare ranges on this device.
                </p>
                <div>
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate('/')}>
                    Plan a route
                  </button>
                </div>
              </div>
            ) : (
              <div className="stack-3">
                {savedJourneys.map((rec) => {
                  const j = rec.journey;
                  const expanded = expandedId === rec.id;
                  return (
                    <article key={rec.id} className="card stack-3">
                      <div className="row-between">
                        <div>
                          <h3 style={{ fontSize: '1.08rem' }}>
                            {j.origin.name} → {j.destination.name}
                          </h3>
                          <p className="helper-text">
                            Saved {formatShortDate(rec.savedAt)} ·{' '}
                            {j.dataset === 'demo' ? 'Demo snapshot' : 'Verified snapshot'}
                          </p>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <strong className="tabular" style={{ fontSize: '1.15rem' }}>
                            {formatNairaRange(j.totalFareMinNgn, j.totalFareMaxNgn)}
                          </strong>
                          <div className="helper-text tabular">
                            {formatTimeRange(j.totalTimeMin, j.totalTimeMax)}
                          </div>
                        </div>
                      </div>

                      <div className="leg-chain">
                        {j.legs.map((leg, i) => (
                          <React.Fragment key={leg.id}>
                            {i > 0 && <span aria-hidden="true">→</span>}
                            <span className={`mode-pill mode-pill--${leg.mode}`}>
                              <ModeIcon mode={leg.mode} size={14} /> {modeLabel(leg.mode)}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>

                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn--forest btn--sm"
                          onClick={() => handleOpenGuided(rec)}
                        >
                          Start offline trip
                        </button>
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() =>
                            navigate(
                              `/?from=${encodeURIComponent(j.origin.id)}&to=${encodeURIComponent(j.destination.id)}&period=${j.period}`
                            )
                          }
                        >
                          Plan again
                        </button>
                        <button
                          type="button"
                          className="btn btn--outline btn--sm"
                          onClick={() =>
                            navigate(
                              `/?from=${encodeURIComponent(j.destination.id)}&to=${encodeURIComponent(j.origin.id)}&period=${j.period}`
                            )
                          }
                        >
                          Reverse journey
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          aria-expanded={expanded}
                          onClick={() => setExpandedId(expanded ? null : rec.id)}
                        >
                          {expanded ? 'Hide steps' : 'Read offline steps'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          onClick={() => void removeSavedJourney(rec.id)}
                        >
                          Delete
                        </button>
                      </div>

                      {expanded && (
                        <div className="timeline" style={{ marginTop: 8 }}>
                          {j.legs.map((leg) => (
                            <div key={leg.id} className="timeline-step">
                              <span className="timeline-dot" aria-hidden="true" />
                              <strong>
                                {leg.type === 'transfer_walk'
                                  ? `Walk to ${leg.toStop.name}`
                                  : `${modeLabel(leg.mode)}: ${leg.fromStop.name} → ${leg.toStop.name}`}
                              </strong>
                              <p className="helper-text" style={{ marginTop: 4 }}>
                                {leg.boardingLandmark}
                                {leg.destinationCall ? ` · Call: ${leg.destinationCall}` : ''}
                              </p>
                              <p className="helper-text">{leg.alightingInstruction}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Favourite Places */}
          <section aria-label="Favourite Abuja places" className="card stack-3">
            <h2 style={{ fontSize: '1.08rem' }}>Favourite places</h2>
            <p className="helper-text">
              Tap places to pin or unpin them as quick destination shortcuts on Plan.
            </p>
            <div className="chips-scroll">
              {ABUJA_LOCATIONS.slice(0, 12).map((loc) => {
                const pinned = preferences.favoriteLocationIds.includes(loc.id);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    className={`chip${pinned ? ' chip--active' : ''}`}
                    aria-pressed={pinned}
                    onClick={() => toggleFavoriteLocation(loc.id)}
                  >
                    {pinned ? '★' : '☆'} {loc.name}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Recent Searches */}
          <section aria-label="Recent searches" className="card stack-3">
            <div className="row-between">
              <h2 style={{ fontSize: '1.08rem' }}>Recent searches</h2>
              {recentSearches.length > 0 && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => void clearRecents()}
                >
                  Clear history
                </button>
              )}
            </div>
            {recentSearches.length === 0 ? (
              <p className="helper-text">Your recent route lookups will appear here.</p>
            ) : (
              <div className="stack-2">
                {recentSearches.map((rec) => {
                  const from = LOCATION_BY_ID.get(rec.originId);
                  const to = LOCATION_BY_ID.get(rec.destinationId);
                  if (!from || !to) return null;
                  return (
                    <div
                      key={rec.id}
                      className="row-between"
                      style={{
                        padding: '8px 0',
                        borderBottom: '1px solid var(--waka-border)',
                      }}
                    >
                      <span>
                        <strong>{from.name}</strong> → <strong>{to.name}</strong>
                      </span>
                      <div className="row-wrap">
                        <button
                          type="button"
                          className="btn btn--outline btn--sm"
                          onClick={() =>
                            navigate(
                              `/?from=${encodeURIComponent(rec.originId)}&to=${encodeURIComponent(rec.destinationId)}`
                            )
                          }
                        >
                          Plan again
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() =>
                            navigate(
                              `/?from=${encodeURIComponent(rec.destinationId)}&to=${encodeURIComponent(rec.originId)}`
                            )
                          }
                        >
                          Reverse
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Weekly & Monthly Commute Cost Calculator */
        <section aria-label="Commuting cost calculator" className="grid-2">
          <div className="card stack-3">
            <h2 style={{ fontSize: '1.15rem' }}>Plan your commute budget</h2>
            <p className="helper-text">
              Outward and return journeys are calculated independently — Waka never assumes your
              evening return costs the same as your morning trip.
            </p>

            <div className="field-group">
              <label htmlFor="calc-origin" className="field-label">
                HOME / ORIGIN
              </label>
              <select
                id="calc-origin"
                className="select"
                value={calcOrigin}
                onChange={(e) => setCalcOrigin(e.target.value)}
              >
                {ABUJA_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.district})
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="calc-dest" className="field-label">
                WORK / DESTINATION
              </label>
              <select
                id="calc-dest"
                className="select"
                value={calcDest}
                onChange={(e) => setCalcDest(e.target.value)}
              >
                {ABUJA_LOCATIONS.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.district})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid-2">
              <div className="field-group">
                <label htmlFor="calc-out-period" className="field-label">
                  OUTWARD TIME
                </label>
                <select
                  id="calc-out-period"
                  className="select"
                  value={outwardPeriod}
                  onChange={(e) => setOutwardPeriod(e.target.value as DeparturePeriod)}
                >
                  <option value="morning">Morning (peak)</option>
                  <option value="afternoon">Afternoon (off-peak)</option>
                  <option value="evening">Evening (peak)</option>
                </select>
              </div>
              <div className="field-group">
                <label htmlFor="calc-ret-period" className="field-label">
                  RETURN TIME
                </label>
                <select
                  id="calc-ret-period"
                  className="select"
                  value={returnPeriod}
                  onChange={(e) => setReturnPeriod(e.target.value as DeparturePeriod)}
                >
                  <option value="evening">Evening (peak)</option>
                  <option value="afternoon">Afternoon (off-peak)</option>
                  <option value="morning">Morning (peak)</option>
                </select>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="calc-days" className="field-label">
                TRAVEL DAYS PER WEEK: {calcDays} day{calcDays === 1 ? '' : 's'}
              </label>
              <input
                id="calc-days"
                type="range"
                min={1}
                max={7}
                value={calcDays}
                onChange={(e) => setCalcDays(Number(e.target.value))}
                style={{ width: '100%', minHeight: 44 }}
              />
            </div>

            <div className="field-group">
              <span className="field-label">PREFERRED MODES</span>
              <div className="row-wrap">
                {(['bus', 'shuttle', 'keke'] as PublicTransportMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip${calcModes.includes(m) ? ' chip--active' : ''}`}
                    aria-pressed={calcModes.includes(m)}
                    onClick={() => toggleCalcMode(m)}
                  >
                    <ModeIcon mode={m} size={15} /> {modeLabel(m)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="card stack-3">
            <h2 style={{ fontSize: '1.15rem' }}>Estimated commuting range</h2>

            {commuteResult.dailyMinNgn !== null &&
            commuteResult.dailyMaxNgn !== null &&
            commuteResult.weeklyMinNgn !== null &&
            commuteResult.weeklyMaxNgn !== null &&
            commuteResult.monthlyMinNgn !== null &&
            commuteResult.monthlyMaxNgn !== null ? (
              <div className="stack-3">
                <div className="card card--subtle stack-2">
                  <div className="row-between">
                    <span className="helper-text">Outward ({outwardPeriod})</span>
                    <strong className="tabular">
                      {formatNairaRange(
                        commuteResult.outwardJourney!.totalFareMinNgn,
                        commuteResult.outwardJourney!.totalFareMaxNgn
                      )}
                    </strong>
                  </div>
                  <div className="row-between">
                    <span className="helper-text">Return ({returnPeriod})</span>
                    <strong className="tabular">
                      {formatNairaRange(
                        commuteResult.returnJourney!.totalFareMinNgn,
                        commuteResult.returnJourney!.totalFareMaxNgn
                      )}
                    </strong>
                  </div>
                  <div
                    className="row-between"
                    style={{ borderTop: '1px solid var(--waka-border)', paddingTop: 8 }}
                  >
                    <strong>Daily round-trip</strong>
                    <strong className="tabular">
                      {formatNairaRange(commuteResult.dailyMinNgn, commuteResult.dailyMaxNgn)}
                    </strong>
                  </div>
                </div>

                <div>
                  <span className="field-label">WEEKLY ({calcDays} DAYS)</span>
                  <div className="fare-figure tabular">
                    {formatNairaRange(commuteResult.weeklyMinNgn, commuteResult.weeklyMaxNgn)}
                  </div>
                </div>

                <div>
                  <span className="field-label">MONTHLY (~4.33 WEEKS)</span>
                  <div className="fare-figure tabular" style={{ color: 'var(--waka-forest)' }}>
                    {formatNairaRange(commuteResult.monthlyMinNgn, commuteResult.monthlyMaxNgn)}
                  </div>
                </div>

                <p className="helper-text">
                  Based on lowest-cost recorded {preferences.dataMode === 'demo' ? 'demo' : 'verified'}{' '}
                  public transport options in each direction. Peak surges and rain can push costs
                  towards the upper end.
                </p>
              </div>
            ) : (
              <div className="empty-state">
                <strong>Insufficient directional data</strong>
                {commuteResult.outwardMissingReason && (
                  <p className="helper-text">
                    <strong>Outward:</strong> {commuteResult.outwardMissingReason}
                  </p>
                )}
                {commuteResult.returnMissingReason && (
                  <p className="helper-text">
                    <strong>Return:</strong> {commuteResult.returnMissingReason}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
