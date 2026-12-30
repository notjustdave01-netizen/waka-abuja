import { LOCATION_BY_ID } from '../data/locations';
import { suggestChangeBreakdown } from './format';
import { planJourneys } from './router';
import type {
  DataMode,
  DeparturePeriod,
  JourneyOption,
  LocationEntry,
  RouteSegment,
} from '../types/transport';

export type MultiStopPriority = 'cheapest' | 'fastest' | 'balanced';

export interface MultiStopHopResult {
  index: number;
  origin: LocationEntry;
  destination: LocationEntry;
  selectedJourney: JourneyOption | null;
  emptyReason: string | null;
  emptyMessage?: string;
}

export interface MultiStopPlanResult {
  hops: MultiStopHopResult[];
  coveredHopsCount: number;
  missingHopsCount: number;
  totalFareMinNgn: number;
  totalFareMaxNgn: number;
  totalTimeMin: number;
  totalTimeMax: number;
  totalTransfers: number;
  changeTip: string;
}

function pickByPriority(
  journeys: JourneyOption[],
  priority: MultiStopPriority
): JourneyOption | null {
  if (journeys.length === 0) return null;
  const exact = journeys.find(
    (j) => j.primaryCategory === priority || j.categories.includes(priority)
  );
  return exact ?? journeys[0];
}

/**
 * Chains 2–5 Abuja locations into a full-day "Abuja Run" budget plan using the real
 * directional routing engine for each hop. Never fabricates fares or connections:
 * any hop without a mapped directional path is reported honestly as uncovered.
 */
export function planMultiStopRun(params: {
  stopLocationIds: string[];
  period: DeparturePeriod;
  dataMode: DataMode;
  priority: MultiStopPriority;
  extraVerifiedSegments?: RouteSegment[];
}): MultiStopPlanResult {
  const { stopLocationIds, period, dataMode, priority, extraVerifiedSegments } = params;
  const hops: MultiStopHopResult[] = [];

  let totalFareMinNgn = 0;
  let totalFareMaxNgn = 0;
  let totalTimeMin = 0;
  let totalTimeMax = 0;
  let totalTransfers = 0;
  let coveredHopsCount = 0;
  let missingHopsCount = 0;

  for (let i = 0; i < stopLocationIds.length - 1; i++) {
    const fromId = stopLocationIds[i];
    const toId = stopLocationIds[i + 1];
    const origin = LOCATION_BY_ID.get(fromId);
    const destination = LOCATION_BY_ID.get(toId);
    if (!origin || !destination) continue;

    const res = planJourneys({
      originId: fromId,
      destinationId: toId,
      period,
      dataMode,
      extraVerifiedSegments,
    });
    const selected = pickByPriority(res.journeys, priority);

    if (selected) {
      coveredHopsCount++;
      totalFareMinNgn += selected.totalFareMinNgn;
      totalFareMaxNgn += selected.totalFareMaxNgn;
      totalTimeMin += selected.totalTimeMin;
      totalTimeMax += selected.totalTimeMax;
      totalTransfers += selected.transfers;
    } else {
      missingHopsCount++;
    }

    hops.push({
      index: i,
      origin,
      destination,
      selectedJourney: selected,
      emptyReason: selected ? null : res.emptyReason,
      emptyMessage: selected ? undefined : res.emptyMessage,
    });
  }

  return {
    hops,
    coveredHopsCount,
    missingHopsCount,
    totalFareMinNgn,
    totalFareMaxNgn,
    totalTimeMin,
    totalTimeMax,
    totalTransfers,
    changeTip:
      coveredHopsCount > 0 ? suggestChangeBreakdown(totalFareMinNgn, totalFareMaxNgn) : '',
  };
}
