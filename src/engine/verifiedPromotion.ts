import { STOP_BY_ID } from '../data/locations';
import type {
  CommunityObservation,
  ConfidenceLevel,
  FarePeriodRange,
  PublicTransportMode,
  RouteSegment,
} from '../types/transport';

/**
 * Community → Verified promotion pipeline.
 *
 * Only observations that a pilot reviewer has explicitly marked "approved" AND that are
 * linked to known boarding/alighting stop IDs AND that contain a paid fare and ride time
 * are aggregated into verified route segments. Nothing is inferred or invented:
 * - Directionality is preserved (fromStop → toStop only).
 * - Fare ranges are the min/max of fares people actually reported paying.
 * - Peak (morning/evening) and off-peak (afternoon) are kept separate. If one period has
 *   no observations, the other period's range is reused and clearly annotated.
 */

export interface PromotionBlocker {
  observationId: string;
  reasons: string[];
}

export interface PromotionResult {
  segments: RouteSegment[];
  blockers: PromotionBlocker[];
  promotedObservationIds: string[];
}

export function promotionBlockers(obs: CommunityObservation): string[] {
  const reasons: string[] = [];
  if (!obs.fromStopId || !STOP_BY_ID.has(obs.fromStopId)) reasons.push('Boarding stop not linked to a mapped stop');
  if (!obs.toStopId || !STOP_BY_ID.has(obs.toStopId)) reasons.push('Alighting stop not linked to a mapped stop');
  if (obs.fromStopId && obs.fromStopId === obs.toStopId) reasons.push('Boarding and alighting stop are the same');
  if (obs.farePaidNgn === null || obs.farePaidNgn <= 0) reasons.push('No fare actually paid recorded');
  if (obs.rideMinutes === null || obs.rideMinutes <= 0) reasons.push('No ride time recorded');
  return reasons;
}

function minMax(values: number[]): [number, number] | null {
  if (values.length === 0) return null;
  return [Math.min(...values), Math.max(...values)];
}

function fareRangeFor(group: CommunityObservation[]): FarePeriodRange | null {
  const paid = minMax(group.map((o) => o.farePaidNgn).filter((v): v is number => v !== null && v > 0));
  if (!paid) return null;
  const quoted = minMax(group.map((o) => o.fareQuotedNgn).filter((v): v is number => v !== null && v > 0));
  return {
    minNgn: paid[0],
    maxNgn: paid[1],
    paidMinNgn: paid[0],
    paidMaxNgn: paid[1],
    quotedMinNgn: quoted?.[0],
    quotedMaxNgn: quoted?.[1],
    note: `${group.length} paid fare report${group.length === 1 ? '' : 's'}`,
  };
}

export function confidenceFromObservations(group: CommunityObservation[]): ConfidenceLevel {
  const travelled = group.filter((o) => o.evidenceType === 'personally_travelled').length;
  if (group.length >= 4 && travelled >= 2) return 'high';
  if (group.length >= 2 && travelled >= 1) return 'medium';
  return 'low';
}

function mostRecent<T>(group: CommunityObservation[], pick: (o: CommunityObservation) => T | ''): T | '' {
  const sorted = [...group].sort((a, b) => b.observedDate.localeCompare(a.observedDate));
  for (const o of sorted) {
    const v = pick(o);
    if (v) return v;
  }
  return '';
}

export function promoteApprovedObservations(observations: CommunityObservation[]): PromotionResult {
  const blockers: PromotionBlocker[] = [];
  const groups = new Map<string, CommunityObservation[]>();

  for (const obs of observations) {
    if (obs.status !== 'approved') continue;
    const reasons = promotionBlockers(obs);
    if (reasons.length > 0) {
      blockers.push({ observationId: obs.id, reasons });
      continue;
    }
    const key = `${obs.fromStopId}__${obs.toStopId}__${obs.mode}`;
    const list = groups.get(key) ?? [];
    list.push(obs);
    groups.set(key, list);
  }

  const segments: RouteSegment[] = [];
  const promotedObservationIds: string[] = [];

  for (const [key, group] of groups) {
    const [fromStopId, toStopId, mode] = key.split('__') as [string, string, PublicTransportMode];
    const fromStop = STOP_BY_ID.get(fromStopId)!;
    const toStop = STOP_BY_ID.get(toStopId)!;

    const peakGroup = group.filter((o) => o.timePeriod !== 'afternoon');
    const offPeakGroup = group.filter((o) => o.timePeriod === 'afternoon');
    let peak = fareRangeFor(peakGroup);
    let offPeak = fareRangeFor(offPeakGroup);
    if (!peak && offPeak) peak = { ...offPeak, note: 'No rush-hour reports yet, showing quiet-time fares' };
    if (!offPeak && peak) offPeak = { ...peak, note: 'No quiet-time reports yet, showing rush-hour fares' };
    if (!peak || !offPeak) continue;

    const rides = minMax(group.map((o) => o.rideMinutes).filter((v): v is number => v !== null && v > 0))!;
    const waits = minMax(group.map((o) => o.waitMinutes).filter((v): v is number => v !== null && v >= 0));
    const walks = group.map((o) => o.walkMinutes).filter((v): v is number => v !== null && v > 0);
    const lastDate = group.map((o) => o.observedDate).sort().at(-1)!;
    const confidence = confidenceFromObservations(group);
    const gesture = mostRecent(group, (o) => o.handGestureDescription);
    const access = mostRecent(group, (o) => o.accessibilityNotes);
    const travelled = group.filter((o) => o.evidenceType === 'personally_travelled').length;

    segments.push({
      id: `community-${fromStopId}-${toStopId}-${mode}`,
      dataset: 'verified',
      status: 'approved',
      fromStopId,
      toStopId,
      mode,
      serviceLabel: `${mode === 'bus' ? 'Bus' : mode === 'shuttle' ? 'Shuttle' : 'Keke'} · ${fromStop.name} → ${toStop.name}`,
      boardingLandmark: mostRecent(group, (o) => o.boardingLandmark) || fromStop.publicLandmark,
      roadSide: mostRecent(group, (o) => o.roadSide) || fromStop.roadSide || 'Side of road not yet recorded',
      destinationCall: mostRecent(group, (o) => o.destinationCall) || toStop.name,
      handGestureNote: gesture || undefined,
      alightingLandmark: mostRecent(group, (o) => o.alightingLandmark) || toStop.publicLandmark,
      alightingInstruction:
        mostRecent(group, (o) => o.transferInstructions) ||
        `Tell the driver "${toStop.name}" ahead of time and alight at ${toStop.publicLandmark}.`,
      fare: {
        pricingBasis: 'per_person',
        peak,
        offPeak,
        lastCheckedDate: lastDate,
        observationCount: group.length,
        confidence,
        bargainingTip:
          peak.quotedMaxNgn && peak.paidMaxNgn && peak.quotedMaxNgn > peak.paidMaxNgn
            ? `Reporters were quoted up to ₦${peak.quotedMaxNgn.toLocaleString()} but paid at most ₦${peak.paidMaxNgn.toLocaleString()}. Confirm before entering.`
            : undefined,
      },
      time: {
        waitMin: waits?.[0] ?? 0,
        waitMax: waits?.[1] ?? 0,
        rideMin: rides[0],
        rideMax: rides[1],
        lastCheckedDate: lastDate,
      },
      walkDistanceMeters: undefined,
      restrictionsNote: [
        access ? `Accessibility: ${access}` : '',
        waits ? '' : 'Wait time not yet recorded.',
        walks.length ? `Reporters walked ${Math.min(...walks)}–${Math.max(...walks)} min to/from the stop.` : '',
      ]
        .filter(Boolean)
        .join(' ') || undefined,
      evidenceSummary: `Community verified: ${group.length} approved report${group.length === 1 ? '' : 's'} (${travelled} personally travelled), latest ${lastDate}.`,
      lastVerifiedDate: lastDate,
    });
    promotedObservationIds.push(...group.map((o) => o.id));
  }

  return { segments, blockers, promotedObservationIds };
}
