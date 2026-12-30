import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ModeIcon, SwapIcon } from '../components/Icons';
import { LOCATION_BY_ID, PILOT_CORRIDOR_CHIPS } from '../data/locations';
import {
  categoryLabel,
  confidenceLabel,
  formatDistance,
  formatNairaRange,
  formatShortDate,
  formatTimeRange,
  modeLabel,
} from '../engine/format';
import { DEFAULT_FILTERS, isPeakPeriod, planJourneys } from '../engine/router';
import { AbujaSchematicMap } from '../features/map/AbujaSchematicMap';
import { CorridorPulsePanel } from '../features/planner/CorridorPulsePanel';
import { JourneyDetail } from '../features/planner/JourneyDetail';
import { LocationAutocomplete } from '../features/planner/LocationAutocomplete';
import { useWaka } from '../storage/WakaContext';
import type {
  DeparturePeriod,
  JourneyOption,
  PublicTransportMode,
  RouteFilterOptions,
} from '../types/transport';

const PERIOD_OPTIONS: Array<{ value: DeparturePeriod; label: string }> = [
  { value: 'now', label: 'Now' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

const ALL_PUBLIC_MODES: PublicTransportMode[] = ['bus', 'shuttle', 'keke'];

export const PlanPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    preferences,
    setDataMode,
    recentSearches,
    recordSearch,
    isJourneySaved,
    saveJourneyOffline,
    promotedVerifiedSegments,
    logPilotEvent,
  } = useWaka();

  const [sessionStartMs] = useState<number>(() => Date.now());
  const [originId, setOriginId] = useState<string>(
    () => searchParams.get('from') || 'lugbe'
  );
  const [destinationId, setDestinationId] = useState<string>(
    () => searchParams.get('to') || 'garki-area-1'
  );
  const [period, setPeriod] = useState<DeparturePeriod>(
    () => (searchParams.get('period') as DeparturePeriod) || 'now'
  );
  const [hasSearched, setHasSearched] = useState<boolean>(
    () => Boolean(searchParams.get('from') && searchParams.get('to'))
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<RouteFilterOptions>({
    ...DEFAULT_FILTERS,
    allowedModes: preferences.preferredModes,
    maxWalkMinutes: preferences.maxWalkMinutes,
  });
  const [selectedJourneyId, setSelectedJourneyId] = useState<string | null>(null);
  const [detailJourney, setDetailJourney] = useState<JourneyOption | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [swapRotated, setSwapRotated] = useState(false);
  const [riders, setRiders] = useState<1 | 2 | 3 | 4>(1);

  // Sync URL query params when coming from Saved ("Plan again" / "Reverse")
  useEffect(() => {
    const qFrom = searchParams.get('from');
    const qTo = searchParams.get('to');
    const qPeriod = searchParams.get('period') as DeparturePeriod | null;
    if (qFrom && LOCATION_BY_ID.has(qFrom)) {
      setOriginId(qFrom);
      setHasSearched(true);
    }
    if (qTo && LOCATION_BY_ID.has(qTo)) {
      setDestinationId(qTo);
      setHasSearched(true);
    }
    if (qPeriod && ['now', 'morning', 'afternoon', 'evening'].includes(qPeriod)) {
      setPeriod(qPeriod);
    }
  }, [searchParams]);

  const queryResult = useMemo(() => {
    if (!hasSearched) return null;
    return planJourneys({
      originId,
      destinationId,
      period,
      dataMode: preferences.dataMode,
      filters,
      extraVerifiedSegments: promotedVerifiedSegments,
    });
  }, [
    hasSearched,
    originId,
    destinationId,
    period,
    preferences.dataMode,
    filters,
    promotedVerifiedSegments,
  ]);

  const activeJourneyForMap = useMemo(() => {
    if (detailJourney) return detailJourney;
    if (!queryResult || queryResult.journeys.length === 0) return null;
    return (
      queryResult.journeys.find((j) => j.id === selectedJourneyId) ?? queryResult.journeys[0]
    );
  }, [detailJourney, queryResult, selectedJourneyId]);

  const runSearch = (nextOrigin = originId, nextDest = destinationId, nextPeriod = period) => {
    setOriginId(nextOrigin);
    setDestinationId(nextDest);
    setPeriod(nextPeriod);
    setHasSearched(true);
    setDetailJourney(null);
    setSelectedJourneyId(null);
    setSearchParams({ from: nextOrigin, to: nextDest, period: nextPeriod }, { replace: true });
    void recordSearch(nextOrigin, nextDest, nextPeriod);
    const oName = LOCATION_BY_ID.get(nextOrigin)?.name ?? nextOrigin;
    const dName = LOCATION_BY_ID.get(nextDest)?.name ?? nextDest;
    void logPilotEvent('route_found', {
      durationMs: Math.max(0, Date.now() - sessionStartMs),
      corridor: `${oName} → ${dName}`,
      dataMode: preferences.dataMode,
    });
  };

  const handleSwap = () => {
    const nextFrom = destinationId;
    const nextTo = originId;
    setSwapRotated((r) => !r);
    setOriginId(nextFrom);
    setDestinationId(nextTo);
    setDetailJourney(null);
    if (hasSearched) {
      runSearch(nextFrom, nextTo, period);
    }
  };

  const handleOptionalLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoMessage('Location services are unavailable on this browser. Pick your area above.');
      return;
    }
    setGeoMessage('Checking permission… (optional, never required)');
    navigator.geolocation.getCurrentPosition(
      () => {
        setGeoMessage(
          'Location permission granted. Because Abuja boarding points depend on your exact road side, confirm your nearest landmark in the origin box above.'
        );
      },
      () => {
        setGeoMessage('Location permission declined — no problem. Select your starting area manually.');
      },
      { timeout: 6000 }
    );
  };

  const toggleModeFilter = (mode: PublicTransportMode) => {
    setFilters((prev) => {
      const exists = prev.allowedModes.includes(mode);
      const allowedModes = exists
        ? prev.allowedModes.filter((m) => m !== mode)
        : [...prev.allowedModes, mode];
      return { ...prev, allowedModes };
    });
  };

  const resetFilters = () => {
    setFilters({ ...DEFAULT_FILTERS });
  };

  const favoriteLocations = preferences.favoriteLocationIds
    .map((id) => LOCATION_BY_ID.get(id))
    .filter((loc): loc is NonNullable<typeof loc> => Boolean(loc));

  const peakNow = isPeakPeriod(period);

  return (
    <div className="page-container">
      <header className="planner-header">
        <h1>
          {preferences.displayName
            ? `Where we dey go today, ${preferences.displayName}?`
            : 'Where we dey go today?'}
        </h1>
        <p className="planner-tagline">
          Your city. Your route. Your move. Compare Abuja routes by landmark, fare range, and time.
        </p>
      </header>

      <div className="planner-workspace">
        {/* LEFT COLUMN: Search -> Progressive Results -> Detail */}
        <div className="stack-4" style={{ minWidth: 0 }}>
          {detailJourney ? (
            <JourneyDetail journey={detailJourney} onBack={() => setDetailJourney(null)} />
          ) : (
            <>
              {(preferences.homeLocationId || preferences.workLocationId) && (
                <div className="commute-shortcuts" aria-label="Quick Home and Work commute shortcuts">
                  {preferences.workLocationId && LOCATION_BY_ID.get(preferences.workLocationId) && (
                    <button
                      type="button"
                      className="commute-shortcut-btn"
                      onClick={() => {
                        const target = preferences.workLocationId!;
                        const from =
                          originId === target
                            ? preferences.homeLocationId && preferences.homeLocationId !== target
                              ? preferences.homeLocationId
                              : 'lugbe'
                            : originId;
                        runSearch(from, target, period);
                      }}
                    >
                      <span className="field-label">GET ME TO WORK</span>
                      <strong>{LOCATION_BY_ID.get(preferences.workLocationId)!.name} →</strong>
                    </button>
                  )}
                  {preferences.homeLocationId && LOCATION_BY_ID.get(preferences.homeLocationId) && (
                    <button
                      type="button"
                      className="commute-shortcut-btn"
                      onClick={() => {
                        const target = preferences.homeLocationId!;
                        const from =
                          originId === target
                            ? preferences.workLocationId && preferences.workLocationId !== target
                              ? preferences.workLocationId
                              : 'garki-area-1'
                            : originId;
                        runSearch(from, target, period);
                      }}
                    >
                      <span className="field-label">GET ME HOME</span>
                      <strong>{LOCATION_BY_ID.get(preferences.homeLocationId)!.name} →</strong>
                    </button>
                  )}
                </div>
              )}

              {/* Journey Search Card */}
              <form
                className="card planner-form-card"
                aria-label="Plan an Abuja journey"
                onSubmit={(e) => {
                  e.preventDefault();
                  runSearch();
                }}
              >
                <div className="od-stack">
                  <div className="od-row">
                    <span className="od-marker" aria-hidden="true" />
                    <LocationAutocomplete
                      id="origin-input"
                      label="FROM"
                      placeholder="e.g. Lugbe, Wuse Market, Berger..."
                      valueLocationId={originId}
                      dataMode={preferences.dataMode}
                      onSelectLocation={(id) => setOriginId(id)}
                    />
                  </div>

                  <div className="od-row">
                    <span className="od-marker od-marker--dest" aria-hidden="true" />
                    <LocationAutocomplete
                      id="destination-input"
                      label="TO"
                      placeholder="e.g. Garki Area 1, Jabi, Central Area..."
                      valueLocationId={destinationId}
                      dataMode={preferences.dataMode}
                      onSelectLocation={(id) => setDestinationId(id)}
                    />
                  </div>
                </div>

                <div className="od-actions-row">
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={handleSwap}
                    aria-label="Swap origin and destination"
                  >
                    <span className={`swap-icon-spin${swapRotated ? ' swap-icon-spin--rotated' : ''}`}>
                      <SwapIcon size={16} />
                    </span>{' '}
                    Swap
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={handleOptionalLocation}
                  >
                    Use my location (optional)
                  </button>
                </div>

                {geoMessage && (
                  <p className="helper-text" role="status">
                    {geoMessage}
                  </p>
                )}

                <div className="field-group">
                  <span className="field-label">DEPARTURE PERIOD</span>
                  <div className="period-row" role="group" aria-label="Departure period">
                    {PERIOD_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`period-btn${period === opt.value ? ' active' : ''}`}
                        aria-pressed={period === opt.value}
                        onClick={() => {
                          setPeriod(opt.value);
                          if (hasSearched) runSearch(originId, destinationId, opt.value);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button type="submit" className="btn btn--primary btn--full" id="find-my-way-btn">
                  Find my way →
                </button>
              </form>

              {/* Progressive Disclosure: Show Pilot Chips & Recents before search or compactly */}
              {!hasSearched && (
                <div className="stack-4">
                  <section aria-label="Pilot corridor quick routes" className="stack-2">
                    <span className="field-label">
                      PILOT CORRIDOR CANDIDATES ({preferences.dataMode === 'demo' ? 'DEMO' : 'VERIFIED'})
                    </span>
                    <div className="chips-scroll">
                      {PILOT_CORRIDOR_CHIPS.map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          className="chip"
                          onClick={() => runSearch(chip.originId, chip.destinationId, period)}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  {recentSearches.length > 0 && (
                    <section aria-label="Recent searches" className="stack-2">
                      <span className="field-label">RECENT SEARCHES</span>
                      <div className="chips-scroll">
                        {recentSearches.slice(0, 4).map((rec) => {
                          const from = LOCATION_BY_ID.get(rec.originId);
                          const to = LOCATION_BY_ID.get(rec.destinationId);
                          if (!from || !to) return null;
                          return (
                            <button
                              key={rec.id}
                              type="button"
                              className="chip"
                              onClick={() => runSearch(rec.originId, rec.destinationId, rec.period)}
                            >
                              {from.name} → {to.name}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {favoriteLocations.length > 0 && (
                    <section aria-label="Saved destinations" className="stack-2">
                      <span className="field-label">SAVED DESTINATIONS</span>
                      <div className="chips-scroll">
                        {favoriteLocations.map((loc) => (
                          <button
                            key={loc.id}
                            type="button"
                            className="chip"
                            onClick={() => setDestinationId(loc.id)}
                          >
                            ★ {loc.name}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* Results Section */}
              {hasSearched && queryResult && (
                <section aria-label="Journey options" aria-live="polite" className="stack-3">
                  <div className="results-toolbar">
                    <div>
                      <h2 style={{ fontSize: '1.2rem' }}>
                        {queryResult.origin?.name} → {queryResult.destination?.name}
                      </h2>
                      <p className="helper-text">
                        {queryResult.journeys.length} option
                        {queryResult.journeys.length === 1 ? '' : 's'} ·{' '}
                        {peakNow ? 'Peak range' : 'Off-peak range'} ·{' '}
                        {preferences.dataMode === 'demo' ? 'Demo fixtures' : 'Verified data'}
                      </p>
                    </div>

                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn--outline btn--sm"
                        aria-expanded={filtersOpen}
                        onClick={() => setFiltersOpen((p) => !p)}
                      >
                        Filters {filtersOpen ? '▲' : '▼'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm mobile-only"
                        onClick={() =>
                          setMobileView((v) => (v === 'list' ? 'map' : 'list'))
                        }
                      >
                        {mobileView === 'list' ? 'Map view' : 'List view'}
                      </button>
                    </div>
                  </div>

                  {/* Filters Drawer */}
                  {filtersOpen && (
                    <div className="filter-panel" role="region" aria-label="Route filters">
                      <div className="field-group">
                        <span className="field-label">MODES</span>
                        <div className="row-wrap">
                          {ALL_PUBLIC_MODES.map((m) => {
                            const active = filters.allowedModes.includes(m);
                            return (
                              <button
                                key={m}
                                type="button"
                                className={`chip${active ? ' chip--active' : ''}`}
                                aria-pressed={active}
                                onClick={() => toggleModeFilter(m)}
                              >
                                <ModeIcon mode={m} size={15} /> {modeLabel(m)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="field-group">
                        <label htmlFor="filter-budget" className="field-label">
                          MAX FARE BUDGET
                        </label>
                        <select
                          id="filter-budget"
                          className="select"
                          value={filters.maxBudgetNgn ?? ''}
                          onChange={(e) =>
                            setFilters((p) => ({
                              ...p,
                              maxBudgetNgn: e.target.value ? Number(e.target.value) : null,
                            }))
                          }
                        >
                          <option value="">Any budget</option>
                          <option value="300">Up to ₦300</option>
                          <option value="500">Up to ₦500</option>
                          <option value="800">Up to ₦800</option>
                          <option value="1200">Up to ₦1,200</option>
                          <option value="2000">Up to ₦2,000</option>
                        </select>
                      </div>

                      <div className="field-group">
                        <label htmlFor="filter-transfers" className="field-label">
                          MAX TRANSFERS
                        </label>
                        <select
                          id="filter-transfers"
                          className="select"
                          value={filters.maxTransfers ?? ''}
                          onChange={(e) =>
                            setFilters((p) => ({
                              ...p,
                              maxTransfers: e.target.value === '' ? null : Number(e.target.value),
                            }))
                          }
                        >
                          <option value="">Any transfers</option>
                          <option value="0">Direct only (0 transfers)</option>
                          <option value="1">Up to 1 transfer</option>
                          <option value="2">Up to 2 transfers</option>
                        </select>
                      </div>

                      <div className="field-group">
                        <label htmlFor="filter-walk" className="field-label">
                          WALKING TOLERANCE
                        </label>
                        <select
                          id="filter-walk"
                          className="select"
                          value={filters.maxWalkMinutes ?? ''}
                          onChange={(e) =>
                            setFilters((p) => ({
                              ...p,
                              maxWalkMinutes: e.target.value === '' ? null : Number(e.target.value),
                            }))
                          }
                        >
                          <option value="">Any walking time</option>
                          <option value="5">Up to 5 min transfer walk</option>
                          <option value="10">Up to 10 min transfer walk</option>
                          <option value="15">Up to 15 min transfer walk</option>
                        </select>
                      </div>

                      <div style={{ gridColumn: '1 / -1' }}>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={resetFilters}
                        >
                          Reset all filters
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Mobile Map Toggle View */}
                  {mobileView === 'map' && (
                    <div className="mobile-only" style={{ display: 'block', width: '100%' }}>
                      <AbujaSchematicMap
                        dataMode={preferences.dataMode}
                        selectedJourney={activeJourneyForMap}
                        onSelectLocationForPlan={(locId) => {
                          setDestinationId(locId);
                          setMobileView('list');
                        }}
                      />
                    </div>
                  )}

                  {/* Empty / Honest States */}
                  {queryResult.emptyReason && (
                    <div className="empty-state" role="status">
                      <h3 style={{ fontSize: '1.05rem' }}>
                        {queryResult.emptyReason === 'no_verified_data'
                          ? 'No verified routes published yet'
                          : queryResult.emptyReason === 'filtered_out' ||
                              queryResult.emptyReason === 'no_modes_selected'
                            ? 'No routes match your active filters'
                            : queryResult.emptyReason === 'same_location'
                              ? 'Pick two different places'
                              : 'No recorded route for this corridor yet'}
                      </h3>
                      <p className="helper-text">{queryResult.emptyMessage}</p>
                      <div className="row-wrap">
                        {(queryResult.emptyReason === 'filtered_out' ||
                          queryResult.emptyReason === 'no_modes_selected') && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={resetFilters}
                          >
                            Reset filters
                          </button>
                        )}
                        {queryResult.emptyReason === 'no_verified_data' && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => setDataMode('demo')}
                          >
                            Switch to Demo Mode
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Journey Cards */}
                  {queryResult.journeys.length > 0 && (
                    <div className="journey-list">
                      {queryResult.journeys.map((journey) => {
                        const saved = Boolean(isJourneySaved(journey.signature));
                        const isSelected = activeJourneyForMap?.id === journey.id;

                        return (
                          <article
                            key={journey.id}
                            className={`journey-card${isSelected ? ' journey-card--selected' : ''}`}
                            onClick={() => setSelectedJourneyId(journey.id)}
                          >
                            <div className="journey-card-top">
                              <div className="journey-badges">
                                {journey.categories.map((cat) => (
                                  <span key={cat} className={`badge badge--${cat}`}>
                                    {categoryLabel(cat)}
                                  </span>
                                ))}
                                <span
                                  className={`badge ${
                                    journey.dataset === 'demo' ? 'badge--demo' : 'badge--muted'
                                  }`}
                                >
                                  {journey.dataset === 'demo'
                                    ? 'Demo route — do not travel with this'
                                    : confidenceLabel(journey.confidence)}
                                </span>
                                {journey.isStale && journey.dataset !== 'demo' && (
                                  <span className="badge badge--danger">Stale check</span>
                                )}
                              </div>
                            </div>

                            <div className="journey-figures">
                              <div>
                                <div className="fare-figure tabular">
                                  {formatNairaRange(
                                    journey.totalFareMinNgn,
                                    journey.totalFareMaxNgn
                                  )}
                                </div>
                                <div className="helper-text">Per person</div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <div className="time-figure tabular">
                                  {formatTimeRange(journey.totalTimeMin, journey.totalTimeMax)}
                                </div>
                                <div className="helper-text">
                                  {journey.transfers === 0
                                    ? 'Direct'
                                    : `${journey.transfers} transfer${journey.transfers > 1 ? 's' : ''}`}
                                </div>
                              </div>
                            </div>

                            {/* Leg Chain */}
                            <div className="leg-chain" aria-label="Journey legs">
                              {journey.legs.map((leg, i) => (
                                <React.Fragment key={leg.id}>
                                  {i > 0 && (
                                    <span aria-hidden="true" style={{ color: 'var(--waka-ink-muted)' }}>
                                      →
                                    </span>
                                  )}
                                  <span className={`mode-pill mode-pill--${leg.mode}`}>
                                    <ModeIcon mode={leg.mode} size={14} /> {modeLabel(leg.mode)}
                                  </span>
                                </React.Fragment>
                              ))}
                            </div>

                            <p style={{ fontSize: '0.88rem', color: 'var(--waka-ink-secondary)' }}>
                              {journey.recommendationReason}
                            </p>

                            <div className="journey-meta-row">
                              {journey.totalWalkMeters !== undefined && (
                                <span>{formatDistance(journey.totalWalkMeters)}</span>
                              )}
                              {journey.dataset === 'verified' && (
                                <>
                                  <span>Checked {formatShortDate(journey.lastVerifiedDate)}</span>
                                  <span>{journey.totalObservations} observations</span>
                                </>
                              )}
                            </div>

                            <div className="journey-actions">
                              <button
                                type="button"
                                className="btn btn--forest btn--sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedJourneyId(journey.id);
                                  setDetailJourney(journey);
                                }}
                              >
                                View instructions &amp; fares →
                              </button>
                              <button
                                type="button"
                                className="btn btn--outline btn--sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void saveJourneyOffline(journey);
                                }}
                              >
                                {saved ? '★ Saved' : '☆ Save'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {/* Separate Car-Hailing Comparison Card (Lugbe -> Garki Area 1) */}
                  {queryResult.carHailing && (() => {
                    const hailMin = peakNow
                      ? queryResult.carHailing.peakMinNgn
                      : queryResult.carHailing.minNgn;
                    const hailMax = peakNow
                      ? queryResult.carHailing.peakMaxNgn
                      : queryResult.carHailing.maxNgn;
                    const splitMin = Math.round(hailMin / riders);
                    const splitMax = Math.round(hailMax / riders);
                    const cheapestTransit = queryResult.journeys[0] ?? null;

                    return (
                      <aside
                        className="card card--subtle stack-3"
                        aria-label="Car-hailing comparison"
                      >
                        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                          <span className="mode-pill mode-pill--car_hailing">
                            <ModeIcon mode="car_hailing" size={15} /> Car-hailing comparison
                          </span>
                          <span className="badge badge--muted">Per vehicle (not per person)</span>
                        </div>
                        <div className="journey-figures">
                          <div>
                            <div className="fare-figure tabular" style={{ fontSize: '1.25rem' }}>
                              {formatNairaRange(hailMin, hailMax)}
                            </div>
                            {riders > 1 && (
                              <div className="helper-text tabular" style={{ marginTop: 2 }}>
                                Split {riders} ways: <strong>{formatNairaRange(splitMin, splitMax)}</strong> / person
                                {cheapestTransit
                                  ? ` (vs ${formatNairaRange(
                                      cheapestTransit.totalFareMinNgn * riders,
                                      cheapestTransit.totalFareMaxNgn * riders
                                    )} total for ${riders} on ${modeLabel(cheapestTransit.modes[0] ?? 'bus')})`
                                  : ''}
                              </div>
                            )}
                          </div>
                          <div className="time-figure tabular">
                            {formatTimeRange(
                              queryResult.carHailing.etaMin,
                              queryResult.carHailing.etaMax
                            )}
                          </div>
                        </div>

                        <div className="row-wrap" style={{ alignItems: 'center', gap: 6 }}>
                          <span className="field-label">TRAVELLING WITH FRIENDS? SPLIT FARE:</span>
                          {([1, 2, 3, 4] as const).map((n) => (
                            <button
                              key={n}
                              type="button"
                              className={`chip${riders === n ? ' chip--active' : ''}`}
                              aria-pressed={riders === n}
                              onClick={() => setRiders(n)}
                            >
                              {n === 1 ? '1 rider' : `${n} riders`}
                            </button>
                          ))}
                        </div>

                        <p className="helper-text">{queryResult.carHailing.note}</p>
                        <p className="helper-text">
                          <strong>Note:</strong> {queryResult.carHailing.providerDisclaimer}
                        </p>
                        <div className="row-wrap" style={{ marginTop: 4 }}>
                          <a
                            href="https://bolt.eu/en-ng/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--outline btn--sm"
                          >
                            Check live quote on Bolt ↗
                          </a>
                          <a
                            href="https://indrive.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn--outline btn--sm"
                          >
                            inDrive ↗
                          </a>
                        </div>
                      </aside>
                    );
                  })()}

                  {/* Live Commuter Pulse sits below route results */}
                  {queryResult.origin && queryResult.destination && (
                    <CorridorPulsePanel
                      originId={queryResult.origin.id}
                      originName={queryResult.origin.name}
                      destinationId={queryResult.destination.id}
                      destinationName={queryResult.destination.name}
                    />
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* RIGHT COLUMN (Desktop): Sticky Interactive Schematic Map */}
        <div className="desktop-sticky-map">
          <AbujaSchematicMap
            dataMode={preferences.dataMode}
            selectedJourney={activeJourneyForMap}
            onSelectLocationForPlan={(locId) => {
              setDestinationId(locId);
              if (originId && originId !== locId) {
                runSearch(originId, locId, period);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
};
