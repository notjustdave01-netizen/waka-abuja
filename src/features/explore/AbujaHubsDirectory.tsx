import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModeIcon } from '../../components/Icons';
import { ABUJA_LOCATIONS, BOARDING_STOPS, LOCATION_BY_ID, STOP_BY_ID } from '../../data/locations';
import { formatNairaRange, formatTimeRange, modeLabel } from '../../engine/format';
import { getNetworkDataset } from '../../engine/router';
import { useWaka } from '../../storage/WakaContext';

export const AbujaHubsDirectory: React.FC = () => {
  const navigate = useNavigate();
  const { preferences, promotedVerifiedSegments } = useWaka();
  const [search, setSearch] = useState('');
  const [selectedLocId, setSelectedLocId] = useState<string>('garki-area-1');

  const dataset = useMemo(
    () => getNetworkDataset(preferences.dataMode, promotedVerifiedSegments),
    [preferences.dataMode, promotedVerifiedSegments]
  );

  const locationsWithCounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ABUJA_LOCATIONS.map((loc) => {
      const stopSet = new Set(loc.stopIds);
      const departures = dataset.segments.filter((s) => stopSet.has(s.fromStopId));
      return { loc, departures };
    })
      .filter(({ loc }) => {
        if (!q) return true;
        return (
          loc.name.toLowerCase().includes(q) ||
          loc.district.toLowerCase().includes(q) ||
          loc.aliases.some((a) => a.toLowerCase().includes(q)) ||
          loc.publicLandmarks.some((l) => l.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.departures.length - a.departures.length || a.loc.name.localeCompare(b.loc.name));
  }, [dataset.segments, search]);

  const activeEntry =
    locationsWithCounts.find((e) => e.loc.id === selectedLocId) ?? locationsWithCounts[0] ?? null;

  const activeStops = useMemo(() => {
    if (!activeEntry) return [];
    const ids = new Set(activeEntry.loc.stopIds);
    return BOARDING_STOPS.filter((s) => ids.has(s.id));
  }, [activeEntry]);

  return (
    <section aria-label="Abuja Hubs and Departures Board" className="stack-4">
      <div className="card card--subtle stack-3">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: '1.15rem' }}>Abuja Hubs &amp; Departures Board</h2>
            <p className="helper-text" style={{ marginTop: 2 }}>
              Standing at a major Abuja junction or market? Pick a hub to see its boarding bays,
              road sides, and every documented outgoing route.
            </p>
          </div>
          <span
            className={`badge ${
              preferences.dataMode === 'demo' ? 'badge--demo' : 'badge--balanced'
            }`}
          >
            {preferences.dataMode === 'demo' ? 'Demo board' : 'Verified board'}
          </span>
        </div>

        <div className="field-group">
          <label htmlFor="hub-search" className="field-label">
            FIND AN ABUJA HUB OR LANDMARK
          </label>
          <input
            id="hub-search"
            className="input"
            placeholder="e.g. Area 1, Berger, Lugbe, Wuse Market, Jabi, Kubwa..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="chips-scroll" role="list" aria-label="Abuja hubs">
          {locationsWithCounts.map(({ loc, departures }) => (
            <button
              key={loc.id}
              type="button"
              role="listitem"
              className={`chip${activeEntry?.loc.id === loc.id ? ' chip--active' : ''}`}
              onClick={() => setSelectedLocId(loc.id)}
            >
              {loc.name} {departures.length > 0 ? `(${departures.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      {activeEntry && (
        <div className="stack-4">
          {/* Hub Overview & Boarding Bays */}
          <div className="card stack-3">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 style={{ fontSize: '1.2rem' }}>{activeEntry.loc.name}</h3>
                <p className="helper-text">
                  {activeEntry.loc.district} · Landmarks: {activeEntry.loc.publicLandmarks.join(', ')}
                </p>
              </div>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => navigate(`/?from=${encodeURIComponent(activeEntry.loc.id)}`)}
                >
                  Plan from here →
                </button>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => navigate(`/?to=${encodeURIComponent(activeEntry.loc.id)}`)}
                >
                  Plan to here
                </button>
              </div>
            </div>

            {activeStops.length > 0 && (
              <div className="stack-2">
                <span className="field-label">MAPPED BOARDING BAYS ({activeStops.length})</span>
                <div className="grid-2">
                  {activeStops.map((stop) => (
                    <div key={stop.id} className="callout-box">
                      <strong>{stop.name}</strong>
                      <p className="helper-text" style={{ marginTop: 2 }}>
                        {stop.publicLandmark}
                        {stop.roadSide ? ` · ${stop.roadSide}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Departures Board */}
          <div className="stack-3">
            <h3 style={{ fontSize: '1.05rem' }}>
              Outgoing routes from {activeEntry.loc.name} ({activeEntry.departures.length})
            </h3>
            {activeEntry.departures.length === 0 ? (
              <div className="empty-state">
                <p className="helper-text">
                  No recorded outgoing routes from {activeEntry.loc.name} in{' '}
                  {preferences.dataMode === 'demo' ? 'Demo' : 'Verified'} Mode yet. You can log real
                  departures from this hub in Community.
                </p>
                <div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => navigate('/community')}
                  >
                    Contribute a route from {activeEntry.loc.name}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid-2">
                {activeEntry.departures.map((seg) => {
                  const toStop = STOP_BY_ID.get(seg.toStopId);
                  const toLoc = toStop ? LOCATION_BY_ID.get(toStop.locationId) : undefined;
                  return (
                    <article key={seg.id} className="card stack-2">
                      <div className="row-between" style={{ gap: 8 }}>
                        <span className={`mode-pill mode-pill--${seg.mode}`}>
                          <ModeIcon mode={seg.mode} size={14} /> {modeLabel(seg.mode)}
                        </span>
                        <strong className="tabular">
                          {formatNairaRange(seg.fare.offPeak.minNgn, seg.fare.peak.maxNgn)}
                        </strong>
                      </div>
                      <strong>→ {toLoc?.name ?? toStop?.name ?? seg.toStopId}</strong>
                      <p className="helper-text">
                        <strong>Call:</strong> &ldquo;{seg.destinationCall}&rdquo; ·{' '}
                        {formatTimeRange(seg.time.rideMin, seg.time.rideMax)} ride
                      </p>
                      <p className="helper-text">
                        <strong>Board:</strong> {seg.boardingLandmark} ({seg.roadSide})
                      </p>
                      {toLoc && (
                        <div style={{ marginTop: 'auto', paddingTop: 6 }}>
                          <button
                            type="button"
                            className="btn btn--outline btn--sm"
                            onClick={() =>
                              navigate(
                                `/?from=${encodeURIComponent(activeEntry.loc.id)}&to=${encodeURIComponent(toLoc.id)}`
                              )
                            }
                          >
                            View full instructions →
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
