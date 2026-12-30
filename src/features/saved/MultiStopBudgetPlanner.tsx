import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ABUJA_LOCATIONS } from '../../data/locations';
import { formatNairaRange, formatTimeRange, modeLabel } from '../../engine/format';
import {
  planMultiStopRun,
  type MultiStopPriority,
} from '../../engine/multiStopPlanner';
import { useWaka } from '../../storage/WakaContext';
import type { DeparturePeriod } from '../../types/transport';

export const MultiStopBudgetPlanner: React.FC = () => {
  const navigate = useNavigate();
  const { preferences, promotedVerifiedSegments } = useWaka();

  const [stops, setStops] = useState<string[]>([
    preferences.homeLocationId || 'lugbe',
    'garki-area-1',
    'wuse-market',
  ]);
  const [period, setPeriod] = useState<DeparturePeriod>('morning');
  const [priority, setPriority] = useState<MultiStopPriority>('cheapest');

  const plan = useMemo(
    () =>
      planMultiStopRun({
        stopLocationIds: stops,
        period,
        dataMode: preferences.dataMode,
        priority,
        extraVerifiedSegments: promotedVerifiedSegments,
      }),
    [stops, period, preferences.dataMode, priority, promotedVerifiedSegments]
  );

  const updateStop = (index: number, locId: string) => {
    setStops((prev) => prev.map((v, i) => (i === index ? locId : v)));
  };

  const addStop = () => {
    if (stops.length >= 5) return;
    const nextDefault =
      ABUJA_LOCATIONS.find((l) => !stops.includes(l.id) && l.hasDemoCoverage)?.id ?? 'jabi';
    setStops((prev) => [...prev, nextDefault]);
  };

  const addReturnToStart = () => {
    if (stops.length >= 5) return;
    const first = stops[0];
    if (stops[stops.length - 1] === first) return;
    setStops((prev) => [...prev, first]);
  };

  const removeStop = (index: number) => {
    if (stops.length <= 2) return;
    setStops((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <section aria-label="Abuja Run multi-stop day budget planner" className="stack-4">
      <div className="card stack-4">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: '1.18rem' }}>Abuja Run · Multi-Stop Day Budget</h2>
            <p className="helper-text" style={{ marginTop: 4 }}>
              Chain 2–5 stops across Abuja to see how much cash to carry for the whole day. Each hop
              is calculated independently using real directional routes.
            </p>
          </div>
          <span
            className={`badge ${
              preferences.dataMode === 'demo' ? 'badge--demo' : 'badge--balanced'
            }`}
          >
            {preferences.dataMode === 'demo' ? 'Demo reference' : 'Verified data'}
          </span>
        </div>

        {/* Stop chain */}
        <div className="stack-2">
          {stops.map((locId, idx) => (
            <div key={`stop-row-${idx}`} className="row-between" style={{ gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <label htmlFor={`run-stop-${idx}`} className="field-label" style={{ display: 'block', marginBottom: 4 }}>
                  {idx === 0 ? 'START' : idx === stops.length - 1 ? `FINAL STOP (${idx + 1})` : `STOP ${idx + 1}`}
                </label>
                <select
                  id={`run-stop-${idx}`}
                  className="select"
                  value={locId}
                  onChange={(e) => updateStop(idx, e.target.value)}
                >
                  {ABUJA_LOCATIONS.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.district})
                    </option>
                  ))}
                </select>
              </div>
              {stops.length > 2 && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  style={{ marginTop: 22 }}
                  onClick={() => removeStop(idx)}
                  aria-label={`Remove stop ${idx + 1}`}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={stops.length >= 5}
            onClick={addStop}
          >
            + Add another stop ({stops.length}/5)
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            disabled={stops.length >= 5 || stops[stops.length - 1] === stops[0]}
            onClick={addReturnToStart}
          >
            + Add return to start
          </button>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <span className="field-label">PRIORITY PER HOP</span>
            <div className="period-row" role="group" aria-label="Multi-stop route priority">
              {(['cheapest', 'balanced', 'fastest'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`period-btn${priority === p ? ' active' : ''}`}
                  aria-pressed={priority === p}
                  onClick={() => setPriority(p)}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">TRAFFIC PERIOD</span>
            <div className="period-row" role="group" aria-label="Multi-stop traffic period">
              {(['morning', 'afternoon', 'evening'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`period-btn${period === p ? ' active' : ''}`}
                  aria-pressed={period === p}
                  onClick={() => setPeriod(p)}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Day Summary Hero */}
      <div className="card card--forest stack-3">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--waka-on-dark-muted)' }}>
              ESTIMATED FULL-DAY CASH BUDGET ({plan.coveredHopsCount}/{plan.hops.length} HOPS MAPPED)
            </span>
            <div className="fare-figure tabular" style={{ color: 'var(--waka-yellow)', marginTop: 4 }}>
              {plan.coveredHopsCount > 0
                ? formatNairaRange(plan.totalFareMinNgn, plan.totalFareMaxNgn)
                : 'No mapped hops'}
            </div>
          </div>
          {plan.coveredHopsCount > 0 && (
            <div style={{ textAlign: 'right' }}>
              <div className="time-figure tabular" style={{ color: 'var(--waka-on-dark)' }}>
                {formatTimeRange(plan.totalTimeMin, plan.totalTimeMax)}
              </div>
              <span style={{ fontSize: '0.82rem', color: 'var(--waka-on-dark-muted)' }}>
                Total transit time · {plan.totalTransfers} transfer{plan.totalTransfers === 1 ? '' : 's'}
              </span>
            </div>
          )}
        </div>

        {plan.changeTip && (
          <p style={{ fontSize: '0.88rem', color: 'var(--waka-on-dark)' }}>
            <strong>Carry change:</strong> {plan.changeTip}
          </p>
        )}

        {plan.missingHopsCount > 0 && (
          <p style={{ fontSize: '0.84rem', color: '#FCE588' }}>
            Note: {plan.missingHopsCount} hop{plan.missingHopsCount === 1 ? '' : 's'} had no mapped
            directional route in {preferences.dataMode === 'demo' ? 'Demo' : 'Verified'} Mode and
            {plan.missingHopsCount === 1 ? ' is' : ' are'} excluded from the total above.
          </p>
        )}
      </div>

      {/* Per-Hop Breakdown */}
      <div className="stack-3">
        {plan.hops.map((hop) => (
          <article key={`hop-${hop.index}-${hop.origin.id}-${hop.destination.id}`} className="card stack-2">
            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <strong>
                Hop {hop.index + 1}: {hop.origin.name} → {hop.destination.name}
              </strong>
              {hop.selectedJourney ? (
                <strong className="tabular">
                  {formatNairaRange(
                    hop.selectedJourney.totalFareMinNgn,
                    hop.selectedJourney.totalFareMaxNgn
                  )}
                </strong>
              ) : (
                <span className="badge badge--demo">No mapped route</span>
              )}
            </div>

            {hop.selectedJourney ? (
              <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span className="helper-text">
                  {hop.selectedJourney.modes.map(modeLabel).join(' → ')} ·{' '}
                  {formatTimeRange(
                    hop.selectedJourney.totalTimeMin,
                    hop.selectedJourney.totalTimeMax
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() =>
                    navigate(
                      `/?from=${encodeURIComponent(hop.origin.id)}&to=${encodeURIComponent(
                        hop.destination.id
                      )}&period=${encodeURIComponent(period)}`
                    )
                  }
                >
                  Open hop in Plan →
                </button>
              </div>
            ) : (
              <p className="helper-text">{hop.emptyMessage}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};
