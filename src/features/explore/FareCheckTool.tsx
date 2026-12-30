import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { STOP_BY_ID } from '../../data/locations';
import { formatNaira, formatNairaRange, formatShortDate, modeLabel } from '../../engine/format';
import { getNetworkDataset } from '../../engine/router';
import { useWaka } from '../../storage/WakaContext';

export const FareCheckTool: React.FC = () => {
  const navigate = useNavigate();
  const { preferences, promotedVerifiedSegments, logPilotEvent } = useWaka();

  const dataset = useMemo(
    () => getNetworkDataset(preferences.dataMode, promotedVerifiedSegments),
    [preferences.dataMode, promotedVerifiedSegments]
  );

  const [selectedSegmentId, setSelectedSegmentId] = useState<string>(
    () => dataset.segments[0]?.id ?? ''
  );
  const [period, setPeriod] = useState<'offPeak' | 'peak'>('peak');
  const [quotedInput, setQuotedInput] = useState<string>('');
  const [checkedQuote, setCheckedQuote] = useState<number | null>(null);

  const activeSegment = useMemo(() => {
    return (
      dataset.segments.find((s) => s.id === selectedSegmentId) ??
      dataset.segments[0] ??
      null
    );
  }, [dataset.segments, selectedSegmentId]);

  if (dataset.segments.length === 0 || !activeSegment) {
    return (
      <div className="empty-state">
        <h2>No fare records in Verified Mode yet</h2>
        <p className="helper-text">
          Fare Check only compares against real recorded fares — we never guess or invent prices.
          Switch to Demo Mode to try it out, or log a fare in Community.
        </p>
        <div className="row-wrap" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn--primary" onClick={() => navigate('/community')}>
            Log a fare observation
          </button>
        </div>
      </div>
    );
  }

  const range = period === 'peak' ? activeSegment.fare.peak : activeSegment.fare.offPeak;
  const fromStop = STOP_BY_ID.get(activeSegment.fromStopId);
  const toStop = STOP_BY_ID.get(activeSegment.toStopId);

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(quotedInput);
    if (!Number.isFinite(val) || val <= 0) return;
    setCheckedQuote(val);
    void logPilotEvent('fare_checked', {
      corridor: `${fromStop?.name ?? activeSegment.fromStopId} → ${toStop?.name ?? activeSegment.toStopId}`,
      dataMode: preferences.dataMode,
      meta: { quotedNgn: val, period, mode: activeSegment.mode },
    });
  };

  let verdict: {
    tone: 'fair' | 'low' | 'high';
    headline: string;
    detail: string;
  } | null = null;

  if (checkedQuote !== null) {
    if (checkedQuote < range.minNgn) {
      verdict = {
        tone: 'low',
        headline: `${formatNaira(range.minNgn - checkedQuote)} below typical range`,
        detail: `That is cheaper than the usual ${formatNairaRange(range.minNgn, range.maxNgn)}. Confirm the exact drop-off point ("${activeSegment.alightingLandmark}") before entering so there is no surprise.`,
      };
    } else if (checkedQuote <= range.maxNgn) {
      verdict = {
        tone: 'fair',
        headline: 'Fair — inside observed range',
        detail: `Matches typical ${period === 'peak' ? 'rush-hour' : 'off-peak'} fares (${formatNairaRange(range.minNgn, range.maxNgn)}).${
          activeSegment.fare.bargainingTip ? ` Tip: ${activeSegment.fare.bargainingTip}` : ''
        }`,
      };
    } else {
      const over = checkedQuote - range.maxNgn;
      verdict = {
        tone: 'high',
        headline: `${formatNaira(over)} above typical max`,
        detail: `Higher than the usual ${formatNairaRange(range.minNgn, range.maxNgn)} for ${modeLabel(activeSegment.mode)}. Unless it is raining heavily or late night, you can politely price down to ${formatNaira(range.maxNgn)} or wait for the next vehicle.`,
      };
    }
  }

  // Visual gauge scale
  const gaugeMax = Math.max(range.maxNgn * 1.5, checkedQuote ?? range.maxNgn * 1.3);
  const minPct = Math.min(100, Math.round((range.minNgn / gaugeMax) * 100));
  const maxPct = Math.min(100, Math.round((range.maxNgn / gaugeMax) * 100));
  const quotePct =
    checkedQuote !== null ? Math.min(98, Math.max(2, Math.round((checkedQuote / gaugeMax) * 100))) : null;

  return (
    <section aria-label="Abuja fare check tool" className="stack-4">
      <div className="card stack-4">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: '1.2rem' }}>Driver called a price? Check if it’s fair</h2>
            <p className="helper-text" style={{ marginTop: 4 }}>
              Compare a driver’s quote against recorded Abuja fares before you enter the vehicle.
            </p>
          </div>
          <span className={`badge ${preferences.dataMode === 'demo' ? 'badge--demo' : 'badge--easiest'}`}>
            {preferences.dataMode === 'demo' ? 'Demo reference' : 'Verified data'}
          </span>
        </div>

        <form className="stack-3" onSubmit={handleCheck}>
          <div className="field-group">
            <label htmlFor="fc-corridor" className="field-label">
              ROUTE &amp; VEHICLE
            </label>
            <select
              id="fc-corridor"
              className="select"
              value={activeSegment.id}
              onChange={(e) => {
                setSelectedSegmentId(e.target.value);
                setCheckedQuote(null);
              }}
            >
              {dataset.segments.map((seg) => {
                const f = STOP_BY_ID.get(seg.fromStopId);
                const t = STOP_BY_ID.get(seg.toStopId);
                return (
                  <option key={seg.id} value={seg.id}>
                    {f?.name ?? seg.fromStopId} → {t?.name ?? seg.toStopId} ({modeLabel(seg.mode)})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid-2">
            <div className="field-group">
              <span className="field-label">TRAFFIC PERIOD</span>
              <div className="period-row" role="group" aria-label="Traffic period">
                <button
                  type="button"
                  className={`period-btn${period === 'offPeak' ? ' active' : ''}`}
                  aria-pressed={period === 'offPeak'}
                  onClick={() => setPeriod('offPeak')}
                >
                  Off-peak
                </button>
                <button
                  type="button"
                  className={`period-btn${period === 'peak' ? ' active' : ''}`}
                  aria-pressed={period === 'peak'}
                  onClick={() => setPeriod('peak')}
                >
                  Rush hour
                </button>
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="fc-quote" className="field-label">
                PRICE DRIVER QUOTED (₦)
              </label>
              <input
                id="fc-quote"
                className="input"
                type="number"
                min={50}
                step={50}
                inputMode="numeric"
                placeholder={`e.g. ${range.maxNgn}`}
                value={quotedInput}
                onChange={(e) => setQuotedInput(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <button type="submit" className="btn btn--primary">
              Check this fare
            </button>
          </div>
        </form>

        {/* Reference summary & gauge */}
        <div className="card card--subtle stack-3">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div>
              <span className="field-label">
                OBSERVED {period === 'peak' ? 'RUSH-HOUR' : 'OFF-PEAK'} RANGE ({activeSegment.fare.pricingBasis === 'per_person' ? 'PER PERSON' : 'PER VEHICLE'})
              </span>
              <div className="fare-figure tabular" style={{ marginTop: 4 }}>
                {formatNairaRange(range.minNgn, range.maxNgn)}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              {preferences.dataMode === 'demo' ? (
                <span className="helper-text" style={{ display: 'block' }}>
                  Demo estimate — not field-verified
                </span>
              ) : (
                <span className="helper-text" style={{ display: 'block' }}>
                  {activeSegment.fare.observationCount} reports · checked{' '}
                  {formatShortDate(activeSegment.fare.lastCheckedDate)}
                </span>
              )}
              <span className="helper-text">
                {period === 'peak'
                  ? `Off-peak: ${formatNairaRange(activeSegment.fare.offPeak.minNgn, activeSegment.fare.offPeak.maxNgn)}`
                  : `Rush hour: ${formatNairaRange(activeSegment.fare.peak.minNgn, activeSegment.fare.peak.maxNgn)}`}
              </span>
            </div>
          </div>

          {/* Visual range bar */}
          <div className="fare-gauge" aria-hidden="true">
            <div
              className="fare-gauge-band"
              style={{ left: `${minPct}%`, width: `${Math.max(4, maxPct - minPct)}%` }}
            />
            {quotePct !== null && (
              <div
                className={`fare-gauge-pin fare-gauge-pin--${verdict?.tone ?? 'fair'}`}
                style={{ left: `${quotePct}%` }}
              />
            )}
          </div>

          {verdict && (
            <div
              className={`fare-verdict fare-verdict--${verdict.tone}`}
              role="status"
            >
              <strong>{verdict.headline}</strong>
              <p style={{ marginTop: 4, fontSize: '0.9rem' }}>{verdict.detail}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
