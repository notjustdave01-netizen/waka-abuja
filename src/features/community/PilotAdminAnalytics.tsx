import React, { useMemo } from 'react';
import { formatNaira, modeLabel } from '../../engine/format';
import { triggerFileDownload } from '../../storage/exportImport';
import type { CommunityObservation, PublicTransportMode } from '../../types/transport';

interface CorridorRollup {
  key: string;
  originName: string;
  destinationName: string;
  mode: PublicTransportMode;
  totalCount: number;
  approvedCount: number;
  minFare: number | null;
  medianFare: number | null;
  maxFare: number | null;
  avgWaitMin: number | null;
  avgRideMin: number | null;
  topCallout: string | null;
  morningCount: number;
  afternoonCount: number;
  eveningCount: number;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((s, v) => s + v, 0) / values.length);
}

interface PilotAdminAnalyticsProps {
  observations: CommunityObservation[];
  guestSubmissions: CommunityObservation[];
  isPilotAdmin: boolean;
  onPromoteGuestSubmission?: (obs: CommunityObservation) => Promise<void>;
  onDismissGuestSubmission?: (id: string) => Promise<void>;
}

export const PilotAdminAnalytics: React.FC<PilotAdminAnalyticsProps> = ({
  observations,
  guestSubmissions,
  isPilotAdmin,
  onPromoteGuestSubmission,
  onDismissGuestSubmission,
}) => {
  const rollups = useMemo<CorridorRollup[]>(() => {
    const groups = new Map<string, CommunityObservation[]>();
    for (const obs of observations) {
      if (obs.status === 'stale') continue;
      const key = `${obs.originName.trim().toLowerCase()}__${obs.destinationName
        .trim()
        .toLowerCase()}__${obs.mode}`;
      const list = groups.get(key) ?? [];
      list.push(obs);
      groups.set(key, list);
    }

    const result: CorridorRollup[] = [];
    for (const [key, list] of groups.entries()) {
      const fares = list
        .map((o) => o.farePaidNgn)
        .filter((n): n is number => typeof n === 'number' && n > 0);
      const waits = list
        .map((o) => o.waitMinutes)
        .filter((n): n is number => typeof n === 'number' && n >= 0);
      const rides = list
        .map((o) => o.rideMinutes)
        .filter((n): n is number => typeof n === 'number' && n > 0);

      const calloutCounts = new Map<string, number>();
      for (const o of list) {
        const c = o.destinationCall.trim();
        if (c) calloutCounts.set(c, (calloutCounts.get(c) ?? 0) + 1);
      }
      const topCallout =
        Array.from(calloutCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

      result.push({
        key,
        originName: list[0].originName,
        destinationName: list[0].destinationName,
        mode: list[0].mode,
        totalCount: list.length,
        approvedCount: list.filter((o) => o.status === 'approved').length,
        minFare: fares.length ? Math.min(...fares) : null,
        medianFare: median(fares),
        maxFare: fares.length ? Math.max(...fares) : null,
        avgWaitMin: avg(waits),
        avgRideMin: avg(rides),
        topCallout,
        morningCount: list.filter((o) => o.timePeriod === 'morning').length,
        afternoonCount: list.filter((o) => o.timePeriod === 'afternoon').length,
        eveningCount: list.filter((o) => o.timePeriod === 'evening').length,
      });
    }

    return result.sort((a, b) => b.totalCount - a.totalCount);
  }, [observations]);

  const handleExportAggregatedDataset = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'waka-3.0-pilot-rollup',
      corridorSummaries: rollups,
      approvedObservations: observations.filter((o) => o.status === 'approved'),
    };
    triggerFileDownload(
      `waka-abuja-verified-rollup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  return (
    <div className="stack-4">
      {/* Anonymous Guest Submissions Inbox (Pilot Admin Only) */}
      {isPilotAdmin && (
        <section className="card stack-3" aria-label="Anonymous guest submissions inbox">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ fontSize: '1.08rem' }}>
                Guest Submissions Inbox ({guestSubmissions.length})
              </h3>
              <p className="helper-text" style={{ marginTop: 2 }}>
                Anonymous route observations submitted by Abuja commuters without signing in. Only
                you (Pilot Admin) can see this queue.
              </p>
            </div>
            <span className="badge badge--demo">Admin only</span>
          </div>

          {guestSubmissions.length === 0 ? (
            <p className="helper-text">
              No pending anonymous guest submissions right now. When casual WhatsApp testers submit
              a route without signing in, it lands here immediately.
            </p>
          ) : (
            <div className="stack-2">
              {guestSubmissions.map((sub) => (
                <div key={sub.id} className="card card--subtle stack-2">
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <strong>
                      {sub.originName} → {sub.destinationName} ({modeLabel(sub.mode)})
                    </strong>
                    <span className="badge badge--demo">Guest submission</span>
                  </div>
                  <div className="journey-meta-row">
                    <span>Board: {sub.boardingLandmark}</span>
                    <span>Alight: {sub.alightingLandmark}</span>
                    {sub.farePaidNgn !== null && (
                      <span className="tabular">Paid: {formatNaira(sub.farePaidNgn)}</span>
                    )}
                    {sub.rideMinutes !== null && (
                      <span className="tabular">Ride: {sub.rideMinutes} min</span>
                    )}
                    {sub.destinationCall && <span>Call: &ldquo;{sub.destinationCall}&rdquo;</span>}
                  </div>
                  {sub.additionalNotes && <p className="helper-text">{sub.additionalNotes}</p>}
                  <div className="row-wrap" style={{ gap: 8 }}>
                    {onPromoteGuestSubmission && (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => void onPromoteGuestSubmission(sub)}
                      >
                        ✓ Approve &amp; publish to Verified Mode
                      </button>
                    )}
                    {onDismissGuestSubmission && (
                      <button
                        type="button"
                        className="btn btn--outline btn--sm"
                        onClick={() => void onDismissGuestSubmission(sub.id)}
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Corridor Fare & Time Rollup Analytics */}
      <section className="card stack-3" aria-label="Corridor fare and time aggregator">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ fontSize: '1.08rem' }}>Corridor Intelligence Rollup</h3>
            <p className="helper-text" style={{ marginTop: 2 }}>
              Live aggregation of collected observations by directional corridor &amp; mode (min,
              median, max paid fare, average times, and top street callout).
            </p>
          </div>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            disabled={rollups.length === 0}
            onClick={handleExportAggregatedDataset}
          >
            Export Verified Rollup (JSON)
          </button>
        </div>

        {rollups.length === 0 ? (
          <p className="helper-text">
            No observations collected yet. Once commuters submit field observations, per-corridor
            fare ranges and timings will aggregate here automatically.
          </p>
        ) : (
          <div className="stack-2">
            {rollups.map((r) => (
              <div key={r.key} className="card card--subtle stack-2">
                <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <strong>
                    {r.originName} → {r.destinationName} ({modeLabel(r.mode)})
                  </strong>
                  <span className="badge badge--balanced tabular">
                    {r.approvedCount} approved / {r.totalCount} total
                  </span>
                </div>
                <div className="journey-meta-row tabular">
                  {r.minFare !== null && r.maxFare !== null && (
                    <span>
                      <strong>Paid range:</strong> {formatNaira(r.minFare)} – {formatNaira(r.maxFare)}
                      {r.medianFare !== null ? ` (median ${formatNaira(r.medianFare)})` : ''}
                    </span>
                  )}
                  {r.avgWaitMin !== null && <span>Avg wait: {r.avgWaitMin}m</span>}
                  {r.avgRideMin !== null && <span>Avg ride: {r.avgRideMin}m</span>}
                  <span>
                    Periods: {r.morningCount} AM · {r.afternoonCount} PM · {r.eveningCount} Eve
                  </span>
                </div>
                {r.topCallout && (
                  <p className="helper-text">
                    Most-reported callout: <strong>&ldquo;{r.topCallout}&rdquo;</strong>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
