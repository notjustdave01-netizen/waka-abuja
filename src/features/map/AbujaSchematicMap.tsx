import React, { useMemo, useState } from 'react';
import { ABUJA_LOCATIONS, BOARDING_STOPS, STOP_BY_ID } from '../../data/locations';
import { formatNairaRange, modeLabel } from '../../engine/format';
import { getNetworkDataset } from '../../engine/router';
import { useWaka } from '../../storage/WakaContext';
import type { DataMode, JourneyOption, LocationEntry, TransportMode } from '../../types/transport';

interface AbujaSchematicMapProps {
  dataMode: DataMode;
  selectedJourney?: JourneyOption | null;
  onSelectLocationForPlan?: (locationId: string) => void;
}

const MODE_COLORS: Record<TransportMode, string> = {
  bus: 'var(--mode-bus)',
  shuttle: 'var(--mode-shuttle)',
  keke: 'var(--mode-keke)',
  walking: 'var(--mode-walk)',
  car_hailing: 'var(--mode-hail)',
};

const BASE_VIEWBOX = { x: 40, y: 20, w: 860, h: 640 };

export const AbujaSchematicMap: React.FC<AbujaSchematicMapProps> = ({
  dataMode,
  selectedJourney = null,
  onSelectLocationForPlan,
}) => {
  const { promotedVerifiedSegments } = useWaka();
  const [zoom, setZoom] = useState(1);
  const [focusedOnJourney, setFocusedOnJourney] = useState(true);
  const [selectedLocId, setSelectedLocId] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<'all' | 'bus' | 'shuttle' | 'keke'>('all');

  const dataset = useMemo(
    () => getNetworkDataset(dataMode, promotedVerifiedSegments),
    [dataMode, promotedVerifiedSegments]
  );

  const activeLegKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!selectedJourney) return keys;
    for (const leg of selectedJourney.legs) {
      keys.add(leg.id);
    }
    return keys;
  }, [selectedJourney]);

  const activeStopIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedJourney) return ids;
    for (const leg of selectedJourney.legs) {
      ids.add(leg.fromStop.id);
      ids.add(leg.toStop.id);
    }
    return ids;
  }, [selectedJourney]);

  const transferStopIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedJourney) return ids;
    selectedJourney.legs.forEach((leg, i) => {
      if (leg.type === 'transfer_walk') {
        ids.add(leg.fromStop.id);
        ids.add(leg.toStop.id);
      } else if (i > 0) {
        ids.add(leg.fromStop.id);
      }
    });
    return ids;
  }, [selectedJourney]);

  const viewBox = useMemo(() => {
    if (focusedOnJourney && selectedJourney && selectedJourney.legs.length > 0) {
      const xs = selectedJourney.legs.flatMap((l) => [l.fromStop.schematic.x, l.toStop.schematic.x]);
      const ys = selectedJourney.legs.flatMap((l) => [l.fromStop.schematic.y, l.toStop.schematic.y]);
      const minX = Math.max(20, Math.min(...xs) - 110);
      const maxX = Math.min(940, Math.max(...xs) + 110);
      const minY = Math.max(10, Math.min(...ys) - 90);
      const maxY = Math.min(680, Math.max(...ys) + 90);
      const w = Math.max(260, maxX - minX);
      const h = Math.max(200, maxY - minY);
      return `${minX} ${minY} ${w} ${h}`;
    }

    const w = BASE_VIEWBOX.w / zoom;
    const h = BASE_VIEWBOX.h / zoom;
    const cx = BASE_VIEWBOX.x + BASE_VIEWBOX.w / 2;
    const cy = BASE_VIEWBOX.y + BASE_VIEWBOX.h / 2;
    return `${cx - w / 2} ${cy - h / 2} ${w} ${h}`;
  }, [focusedOnJourney, selectedJourney, zoom]);

  const selectedLocation: LocationEntry | null = useMemo(
    () => ABUJA_LOCATIONS.find((l) => l.id === selectedLocId) ?? null,
    [selectedLocId]
  );

  const departuresForSelected = useMemo(() => {
    if (!selectedLocation) return [];
    const stopSet = new Set(selectedLocation.stopIds);
    return dataset.segments.filter((s) => stopSet.has(s.fromStopId));
  }, [dataset.segments, selectedLocation]);

  const coveredCount = ABUJA_LOCATIONS.filter((l) =>
    dataMode === 'demo' ? l.hasDemoCoverage : l.hasVerifiedCoverage
  ).length;

  return (
    <section className="map-shell" aria-label="Abuja schematic transit network diagram">
      <div className="map-header">
        <div>
          <strong style={{ fontSize: '0.92rem', display: 'block' }}>
            Abuja Schematic Transit Diagram
          </strong>
          <span className="helper-text">
            Schematic topology only (not street-level GPS geometry) · {coveredCount} of{' '}
            {ABUJA_LOCATIONS.length} areas mapped in {dataMode === 'demo' ? 'Demo' : 'Verified'}{' '}
            mode
          </span>
        </div>
        <div className="row-wrap" style={{ gap: 6 }}>
          {(['all', 'bus', 'shuttle', 'keke'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`chip${modeFilter === m ? ' chip--active' : ''}`}
              aria-pressed={modeFilter === m}
              onClick={() => setModeFilter(m)}
            >
              {m === 'all' ? 'All modes' : modeLabel(m)}
            </button>
          ))}
          {selectedJourney && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setFocusedOnJourney((prev) => !prev)}
            >
              {focusedOnJourney ? 'Show full network' : 'Focus on route'}
            </button>
          )}
        </div>
      </div>

      <div className="map-viewport">
        <svg
          className="map-svg"
          viewBox={viewBox}
          role="img"
          aria-label="Schematic map of Abuja transit corridors and boarding hubs"
        >
          <defs>
            <pattern id="waka-map-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <circle cx="16" cy="16" r="1.2" fill="var(--map-grid)" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="1000" height="700" fill="url(#waka-map-grid)" />

          {/* Subtle corridor labels for orientation */}
          <text x="85" y="55" fill="var(--map-zone-label)" fontSize="11" fontWeight="700" letterSpacing="1">
            KUBWA EXPRESSWAY AXIS (NW)
          </text>
          <text x="72" y="635" fill="var(--map-zone-label)" fontSize="11" fontWeight="700" letterSpacing="1">
            AIRPORT ROAD CORRIDOR (SW)
          </text>
          <text x="640" y="340" fill="var(--map-zone-label)" fontSize="11" fontWeight="700" letterSpacing="1">
            CENTRAL DISTRICT
          </text>

          {/* Network segments */}
          {dataset.segments
            .filter((seg) => modeFilter === 'all' || seg.mode === modeFilter)
            .map((seg) => {
            const from = STOP_BY_ID.get(seg.fromStopId);
            const to = STOP_BY_ID.get(seg.toStopId);
            if (!from || !to) return null;
            const isHighlighted = activeLegKeys.has(seg.id);
            if (focusedOnJourney && selectedJourney && !isHighlighted) return null;
            const dimmed = Boolean(selectedJourney) && !isHighlighted;
            const offset = seg.mode === 'shuttle' ? 5 : seg.mode === 'keke' ? -5 : 0;

            return (
              <line
                key={seg.id}
                x1={from.schematic.x + offset}
                y1={from.schematic.y + offset}
                x2={to.schematic.x + offset}
                y2={to.schematic.y + offset}
                stroke={isHighlighted ? 'var(--waka-yellow)' : MODE_COLORS[seg.mode]}
                strokeWidth={isHighlighted ? 7 : 3}
                strokeDasharray={seg.mode === 'keke' ? '6 4' : undefined}
                strokeOpacity={dimmed ? 0.2 : 0.88}
                strokeLinecap="round"
              />
            );
          })}

          {/* Overlay crisp foreground stroke for highlighted journey legs */}
          {selectedJourney?.legs.map((leg) => (
            <line
              key={`hl-${selectedJourney.id}-${leg.id}`}
              className={leg.type === 'transfer_walk' ? undefined : 'map-route-animated'}
              x1={leg.fromStop.schematic.x}
              y1={leg.fromStop.schematic.y}
              x2={leg.toStop.schematic.x}
              y2={leg.toStop.schematic.y}
              stroke={leg.type === 'transfer_walk' ? 'var(--mode-walk)' : MODE_COLORS[leg.mode]}
              strokeWidth={leg.type === 'transfer_walk' ? 3 : 4}
              strokeDasharray={leg.type === 'transfer_walk' ? '4 4' : undefined}
              strokeLinecap="round"
            />
          ))}

          {/* Location nodes (clickable) */}
          {ABUJA_LOCATIONS.map((loc) => {
            const covered =
              dataMode === 'demo'
                ? loc.hasDemoCoverage
                : loc.hasVerifiedCoverage ||
                  dataset.segments.some(
                    (s) => loc.stopIds.includes(s.fromStopId) || loc.stopIds.includes(s.toStopId)
                  );
            const isOrigin = selectedJourney?.origin.id === loc.id;
            const isDest = selectedJourney?.destination.id === loc.id;
            const isSelected = selectedLocId === loc.id;
            const hasActiveStop = loc.stopIds.some((id) => activeStopIds.has(id));
            const isTransferLoc = loc.stopIds.some((id) => transferStopIds.has(id));
            if (focusedOnJourney && selectedJourney && !isOrigin && !isDest && !hasActiveStop && !isTransferLoc) {
              return null;
            }

            return (
              <g
                key={loc.id}
                transform={`translate(${loc.schematic.x}, ${loc.schematic.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${loc.name} (${covered ? 'mapped' : 'no route coverage yet'})`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedLocId(loc.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedLocId(loc.id);
                  }
                }}
              >
                {/* Larger invisible hit target */}
                <circle r="20" fill="transparent" />

                {/* Selection ring */}
                {(isSelected || isOrigin || isDest) && (
                  <circle
                    r="15"
                    className={isOrigin || isDest ? 'map-node-halo-pulse' : undefined}
                    fill={isOrigin || isDest ? 'rgba(244, 216, 75, 0.35)' : 'var(--waka-accent-soft)'}
                    stroke={isOrigin || isDest ? 'var(--waka-yellow)' : 'var(--map-node-stroke)'}
                    strokeWidth="2"
                  />
                )}

                {/* Main node marker */}
                <circle
                  r={covered ? 8 : 5}
                  fill={
                    isOrigin || isDest
                      ? 'var(--waka-yellow)'
                      : isTransferLoc
                        ? 'var(--waka-surface)'
                        : covered
                          ? 'var(--map-node-stroke)'
                          : 'var(--map-node-idle)'
                  }
                  stroke={
                    isTransferLoc
                      ? 'var(--mode-keke)'
                      : covered
                        ? 'var(--waka-surface)'
                        : 'var(--map-zone-label)'
                  }
                  strokeWidth={isTransferLoc ? 3.5 : 2.5}
                />

                {/* Label */}
                <text
                  x="0"
                  y={covered ? -15 : -11}
                  textAnchor="middle"
                  fill={hasActiveStop || covered ? 'var(--map-node-text)' : 'var(--map-node-text-muted)'}
                  fontSize={covered ? '13' : '11'}
                  fontWeight={isOrigin || isDest || hasActiveStop ? '800' : covered ? '700' : '500'}
                >
                  {loc.name}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Zoom Controls */}
        <div className="map-controls" aria-label="Map zoom controls">
          <button
            type="button"
            className="map-ctrl-btn"
            aria-label="Zoom in"
            onClick={() => {
              setFocusedOnJourney(false);
              setZoom((z) => Math.min(2.2, +(z + 0.25).toFixed(2)));
            }}
          >
            +
          </button>
          <button
            type="button"
            className="map-ctrl-btn"
            aria-label="Zoom out"
            onClick={() => {
              setFocusedOnJourney(false);
              setZoom((z) => Math.max(0.85, +(z - 0.25).toFixed(2)));
            }}
          >
            −
          </button>
          <button
            type="button"
            className="map-ctrl-btn"
            aria-label="Reset map view"
            onClick={() => {
              setFocusedOnJourney(false);
              setZoom(1);
            }}
          >
            ⟲
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="map-legend" aria-label="Map legend">
        <span className="legend-item">
          <span className="legend-line" style={{ background: MODE_COLORS.bus }} /> Bus
        </span>
        <span className="legend-item">
          <span className="legend-line" style={{ background: MODE_COLORS.shuttle }} /> Shuttle
        </span>
        <span className="legend-item">
          <span
            className="legend-line"
            style={{
              background: 'repeating-linear-gradient(90deg, #9A5B13 0 6px, transparent 6px 10px)',
            }}
          />{' '}
          Keke
        </span>
        <span className="legend-item">
          <span
            className="legend-line"
            style={{
              background: 'repeating-linear-gradient(90deg, #52675E 0 4px, transparent 4px 8px)',
            }}
          />{' '}
          Walk transfer
        </span>
        <span className="legend-item">
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: '#C2CEC7',
              display: 'inline-block',
            }}
          />{' '}
          Unmapped area
        </span>
      </div>

      {/* Stop Departure Sheet when user taps a node */}
      {selectedLocation && (
        <div className="map-stop-sheet" role="region" aria-label={`${selectedLocation.name} details`}>
          <div className="row-between" style={{ marginBottom: 8 }}>
            <div>
              <strong>{selectedLocation.name}</strong>{' '}
              <span className="helper-text">· {selectedLocation.district}</span>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setSelectedLocId(null)}
            >
              Close
            </button>
          </div>

          <p className="helper-text" style={{ marginBottom: 8 }}>
            Landmarks: {selectedLocation.publicLandmarks.join(' · ')}
          </p>

          {departuresForSelected.length > 0 ? (
            <div className="stack-2">
              <strong style={{ fontSize: '0.82rem' }}>
                Recorded departures ({dataMode === 'demo' ? 'Demo fixtures' : 'Verified'}):
              </strong>
              {departuresForSelected.map((seg) => {
                const toStop = BOARDING_STOPS.find((s) => s.id === seg.toStopId);
                return (
                  <div
                    key={seg.id}
                    className="row-between"
                    style={{
                      padding: '8px 10px',
                      background: 'var(--waka-surface)',
                      border: '1px solid var(--waka-border)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.84rem',
                    }}
                  >
                    <span>
                      <strong>{modeLabel(seg.mode)}</strong> → {toStop?.name ?? seg.toStopId}
                    </span>
                    <span className="tabular" style={{ fontWeight: 700 }}>
                      {formatNairaRange(seg.fare.offPeak.minNgn, seg.fare.offPeak.maxNgn)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="helper-text">
              {dataMode === 'verified'
                ? 'No verified departures recorded here yet.'
                : 'No demo route departures mapped here yet. Contribute local observations in Community.'}
            </p>
          )}

          {onSelectLocationForPlan && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onSelectLocationForPlan(selectedLocation.id)}
              >
                Use {selectedLocation.name} in planner
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
