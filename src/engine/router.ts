import { LOCATION_BY_ID, STOP_BY_ID } from '../data/locations';
import { DEMO_CAR_HAILING, DEMO_SEGMENTS, DEMO_TRANSFERS } from '../data/demoNetwork';
import {
  VERIFIED_CAR_HAILING,
  VERIFIED_SEGMENTS,
  VERIFIED_TRANSFERS,
} from '../data/verifiedNetwork';
import type {
  CarHailingComparison,
  ConfidenceLevel,
  DataMode,
  DeparturePeriod,
  JourneyCategory,
  JourneyLeg,
  JourneyOption,
  PublicTransportMode,
  RouteFilterOptions,
  RouteQueryResult,
  RouteSegment,
  TransferConnection,
  TransportMode,
} from '../types/transport';

export interface NetworkDataset {
  segments: RouteSegment[];
  transfers: TransferConnection[];
  carHailing: CarHailingComparison[];
}

export function getNetworkDataset(
  mode: DataMode,
  extraVerifiedSegments: RouteSegment[] = []
): NetworkDataset {
  if (mode === 'verified') {
    const base = VERIFIED_SEGMENTS.filter((s) => s.status === 'approved');
    const extra = extraVerifiedSegments.filter(
      (s) => s.status === 'approved' && s.dataset === 'verified'
    );
    return {
      segments: [...base, ...extra],
      transfers: VERIFIED_TRANSFERS.filter((t) => t.status === 'approved'),
      carHailing: VERIFIED_CAR_HAILING,
    };
  }
  return {
    segments: [
      ...DEMO_SEGMENTS.filter((s) => s.status === 'approved'),
      ...VERIFIED_SEGMENTS.filter((s) => s.status === 'approved'),
    ],
    transfers: DEMO_TRANSFERS.filter((t) => t.status === 'approved'),
    carHailing: DEMO_CAR_HAILING,
  };
}

export function isPeakPeriod(period: DeparturePeriod, referenceHour?: number): boolean {
  if (period === 'morning' || period === 'evening') return true;
  if (period === 'afternoon') return false;
  const hour = referenceHour ?? new Date().getHours();
  return (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 19);
}

interface GraphEdge {
  kind: 'transit' | 'transfer_walk';
  fromStopId: string;
  toStopId: string;
  segment?: RouteSegment;
  transfer?: TransferConnection;
}

const CONFIDENCE_RANK: Record<ConfidenceLevel, number> = {
  demo: 1,
  low: 2,
  medium: 3,
  high: 4,
};

const STALE_DAYS_THRESHOLD = 90;

function isDateStale(isoDate: string, now = new Date()): boolean {
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return true;
  const diffDays = (now.getTime() - parsed) / (1000 * 60 * 60 * 24);
  return diffDays > STALE_DAYS_THRESHOLD;
}

function buildLegFromEdge(edge: GraphEdge, peak: boolean): JourneyLeg | null {
  const fromStop = STOP_BY_ID.get(edge.fromStopId);
  const toStop = STOP_BY_ID.get(edge.toStopId);
  if (!fromStop || !toStop) return null;

  if (edge.kind === 'transfer_walk' && edge.transfer) {
    const t = edge.transfer;
    return {
      id: t.id,
      type: 'transfer_walk',
      mode: 'walking',
      serviceLabel: 'Walk to transfer point',
      fromStop,
      toStop,
      boardingLandmark: t.landmarkCue,
      alightingLandmark: toStop.name,
      alightingInstruction: t.instruction,
      fareMinNgn: 0,
      fareMaxNgn: 0,
      pricingBasis: 'per_person',
      waitMin: 0,
      waitMax: 0,
      rideMin: 0,
      rideMax: 0,
      walkMin: t.walkMin,
      walkMax: t.walkMax,
      walkDistanceMeters: t.distanceMeters,
      lastVerifiedDate: '2026-11-08',
      observationCount: 1,
      confidence: t.dataset === 'demo' ? 'demo' : 'medium',
    };
  }

  if (edge.kind === 'transit' && edge.segment) {
    const s = edge.segment;
    const fareRange = peak ? s.fare.peak : s.fare.offPeak;
    const extraMin = peak ? (s.time.peakExtraMin ?? 0) : 0;
    const extraMax = peak ? (s.time.peakExtraMax ?? 0) : 0;

    return {
      id: s.id,
      type: 'transit',
      mode: s.mode,
      serviceLabel: s.serviceLabel,
      fromStop,
      toStop,
      boardingLandmark: s.boardingLandmark,
      roadSide: s.roadSide,
      destinationCall: s.destinationCall,
      handGestureNote: s.handGestureNote,
      alightingLandmark: s.alightingLandmark,
      alightingInstruction: s.alightingInstruction,
      fareMinNgn: fareRange.minNgn,
      fareMaxNgn: fareRange.maxNgn,
      offPeakFareMinNgn: s.fare.offPeak.minNgn,
      offPeakFareMaxNgn: s.fare.offPeak.maxNgn,
      peakFareMinNgn: s.fare.peak.minNgn,
      peakFareMaxNgn: s.fare.peak.maxNgn,
      quotedMinNgn: fareRange.quotedMinNgn,
      quotedMaxNgn: fareRange.quotedMaxNgn,
      paidMinNgn: fareRange.paidMinNgn,
      paidMaxNgn: fareRange.paidMaxNgn,
      pricingBasis: s.fare.pricingBasis,
      waitMin: s.time.waitMin,
      waitMax: s.time.waitMax,
      rideMin: s.time.rideMin + extraMin,
      rideMax: s.time.rideMax + extraMax,
      walkMin: 0,
      walkMax: 0,
      walkDistanceMeters: s.walkDistanceMeters,
      lastVerifiedDate: s.lastVerifiedDate,
      observationCount: s.fare.observationCount,
      confidence: s.fare.confidence,
      bargainingTip: s.fare.bargainingTip,
      restrictionsNote: s.restrictionsNote,
      evidenceSummary: s.evidenceSummary,
    };
  }

  return null;
}

export interface PlanJourneyParams {
  originId: string;
  destinationId: string;
  period: DeparturePeriod;
  dataMode: DataMode;
  filters?: Partial<RouteFilterOptions>;
  customDataset?: NetworkDataset;
  extraVerifiedSegments?: RouteSegment[];
  referenceHour?: number;
  now?: Date;
}

export const DEFAULT_FILTERS: RouteFilterOptions = {
  maxBudgetNgn: null,
  allowedModes: ['bus', 'shuttle', 'keke'],
  maxTransfers: null,
  maxWalkMinutes: null,
};

/**
 * Directed graph multi-objective router for Abuja public transport.
 *
 * - Strictly respects edge directionality (A -> B never implies B -> A).
 * - Prevents circular paths and duplicate journey signatures.
 * - Evaluates Cheapest, Fastest, Easiest, and Balanced independently.
 * - Never invents routes, fares, or durations.
 */
export function planJourneys(params: PlanJourneyParams): RouteQueryResult {
  const {
    originId,
    destinationId,
    period,
    dataMode,
    customDataset,
    extraVerifiedSegments,
    referenceHour,
    now,
  } = params;

  const filters: RouteFilterOptions = {
    ...DEFAULT_FILTERS,
    ...(params.filters ?? {}),
  };

  const origin = LOCATION_BY_ID.get(originId) ?? null;
  const destination = LOCATION_BY_ID.get(destinationId) ?? null;

  if (!origin || !destination) {
    return {
      origin,
      destination,
      period,
      dataset: dataMode,
      journeys: [],
      allUnfilteredCount: 0,
      carHailing: null,
      emptyReason: 'missing_input',
      emptyMessage: 'Select both a starting point and a destination in Abuja.',
    };
  }

  if (origin.id === destination.id) {
    return {
      origin,
      destination,
      period,
      dataset: dataMode,
      journeys: [],
      allUnfilteredCount: 0,
      carHailing: null,
      emptyReason: 'same_location',
      emptyMessage: `You selected ${origin.name} for both origin and destination. Pick two different places to plan a route.`,
    };
  }

  const dataset = customDataset ?? getNetworkDataset(dataMode, extraVerifiedSegments);

  const carHailing =
    dataset.carHailing.find(
      (c) => c.fromLocationId === origin.id && c.toLocationId === destination.id
    ) ?? null;

  if (dataset.segments.length === 0) {
    return {
      origin,
      destination,
      period,
      dataset: dataMode,
      journeys: [],
      allUnfilteredCount: 0,
      carHailing,
      emptyReason: 'no_verified_data',
      emptyMessage:
        'Verified Mode has no field-approved routes yet. Switch to Demo Mode to test the planner with sample Abuja pilot corridors, or contribute fieldwork in Community.',
    };
  }

  const originStopIds = new Set(origin.stopIds);
  const destStopIds = new Set(destination.stopIds);

  if (originStopIds.size === 0 || destStopIds.size === 0) {
    const missingNames = [
      originStopIds.size === 0 ? origin.name : null,
      destStopIds.size === 0 ? destination.name : null,
    ].filter(Boolean);
    return {
      origin,
      destination,
      period,
      dataset: dataMode,
      journeys: [],
      allUnfilteredCount: 0,
      carHailing,
      emptyReason: 'no_coverage',
      emptyMessage: `Waka does not have mapped boarding stops for ${missingNames.join(' or ')} yet. We never invent routes — you can submit local knowledge for this corridor in Community.`,
    };
  }

  // Build adjacency list from approved edges only
  const adj = new Map<string, GraphEdge[]>();
  const addEdge = (edge: GraphEdge) => {
    const list = adj.get(edge.fromStopId) ?? [];
    list.push(edge);
    adj.set(edge.fromStopId, list);
  };

  for (const seg of dataset.segments) {
    if (dataMode === 'verified' && seg.status !== 'approved') continue;
    addEdge({
      kind: 'transit',
      fromStopId: seg.fromStopId,
      toStopId: seg.toStopId,
      segment: seg,
    });
  }

  for (const tx of dataset.transfers) {
    if (dataMode === 'verified' && tx.status !== 'approved') continue;
    addEdge({
      kind: 'transfer_walk',
      fromStopId: tx.fromStopId,
      toStopId: tx.toStopId,
      transfer: tx,
    });
  }

  // Bounded DFS for simple paths (max 3 transit legs = max 2 transfers)
  const MAX_TRANSIT_LEGS = 3;
  const MAX_RAW_PATHS = 40;
  const rawPaths: GraphEdge[][] = [];

  const dfs = (
    currentStopId: string,
    visitedStops: Set<string>,
    visitedLocations: Set<string>,
    path: GraphEdge[],
    transitCount: number,
    lastWasWalk: boolean
  ) => {
    if (rawPaths.length >= MAX_RAW_PATHS) return;

    if (destStopIds.has(currentStopId) && transitCount > 0) {
      // Do not end a journey on a transfer walk if we already reached the destination location
      if (!lastWasWalk) {
        rawPaths.push([...path]);
      }
      return;
    }

    if (transitCount >= MAX_TRANSIT_LEGS) return;

    const edges = adj.get(currentStopId) ?? [];
    for (const edge of edges) {
      if (visitedStops.has(edge.toStopId)) continue;
      if (edge.kind === 'transfer_walk') {
        // Only walk between stops after at least one transit leg, and never twice in a row
        if (transitCount === 0 || lastWasWalk) continue;
      }

      const nextStop = STOP_BY_ID.get(edge.toStopId);
      if (!nextStop) continue;

      // Prevent looping back to a previously left location
      const curStop = STOP_BY_ID.get(currentStopId);
      const leavingLocation = curStop && curStop.locationId !== nextStop.locationId;
      if (leavingLocation && visitedLocations.has(nextStop.locationId)) {
        continue;
      }

      visitedStops.add(edge.toStopId);
      const addedLoc = !visitedLocations.has(nextStop.locationId);
      if (addedLoc) visitedLocations.add(nextStop.locationId);

      path.push(edge);
      dfs(
        edge.toStopId,
        visitedStops,
        visitedLocations,
        path,
        transitCount + (edge.kind === 'transit' ? 1 : 0),
        edge.kind === 'transfer_walk'
      );
      path.pop();

      visitedStops.delete(edge.toStopId);
      if (addedLoc) visitedLocations.delete(nextStop.locationId);
    }
  };

  for (const startStopId of originStopIds) {
    const visitedStops = new Set<string>([startStopId]);
    const visitedLocations = new Set<string>([origin.id]);
    dfs(startStopId, visitedStops, visitedLocations, [], 0, false);
  }

  const peak = isPeakPeriod(period, referenceHour);
  const bySignature = new Map<string, JourneyOption>();

  for (const edgePath of rawPaths) {
    const legs: JourneyLeg[] = [];
    let valid = true;
    for (const edge of edgePath) {
      const leg = buildLegFromEdge(edge, peak);
      if (!leg) {
        valid = false;
        break;
      }
      legs.push(leg);
    }
    if (!valid || legs.length === 0) continue;

    const transitLegs = legs.filter((l) => l.type === 'transit');
    if (transitLegs.length === 0) continue;

    const signature = transitLegs
      .map((l) => `${l.fromStop.id}>${l.toStop.id}:${l.mode}`)
      .join('__');

    if (bySignature.has(signature)) continue;

    const totalFareMinNgn = legs.reduce((acc, l) => acc + l.fareMinNgn, 0);
    const totalFareMaxNgn = legs.reduce((acc, l) => acc + l.fareMaxNgn, 0);
    const totalWaitMin = legs.reduce((acc, l) => acc + l.waitMin, 0);
    const totalWaitMax = legs.reduce((acc, l) => acc + l.waitMax, 0);
    const totalWalkMin = legs.reduce((acc, l) => acc + l.walkMin, 0);
    const totalWalkMax = legs.reduce((acc, l) => acc + l.walkMax, 0);
    const totalRideMin = legs.reduce((acc, l) => acc + l.rideMin, 0);
    const totalRideMax = legs.reduce((acc, l) => acc + l.rideMax, 0);

    const totalTimeMin = totalWaitMin + totalWalkMin + totalRideMin;
    const totalTimeMax = totalWaitMax + totalWalkMax + totalRideMax;

    const walkMetersParts = legs
      .map((l) => l.walkDistanceMeters)
      .filter((v): v is number => typeof v === 'number');
    const totalWalkMeters =
      walkMetersParts.length > 0
        ? walkMetersParts.reduce((a, b) => a + b, 0)
        : undefined;

    const transfers = Math.max(0, transitLegs.length - 1);
    const modes = Array.from(new Set<TransportMode>(legs.map((l) => l.mode)));

    // Lowest confidence across transit legs determines overall confidence
    let confidence: ConfidenceLevel = transitLegs[0].confidence;
    for (const l of transitLegs) {
      if (CONFIDENCE_RANK[l.confidence] < CONFIDENCE_RANK[confidence]) {
        confidence = l.confidence;
      }
    }

    const dates = transitLegs.map((l) => l.lastVerifiedDate).sort();
    const oldestDate = dates[0] ?? '2026-11-01';
    const totalObservations = transitLegs.reduce((a, l) => a + l.observationCount, 0);

    const option: JourneyOption = {
      id: `j-${signature.replace(/[^a-z0-9_-]/gi, '')}`,
      signature,
      origin,
      destination,
      period,
      dataset: dataMode,
      categories: [],
      primaryCategory: 'balanced',
      recommendationReason: '',
      legs,
      modes,
      transfers,
      totalFareMinNgn,
      totalFareMaxNgn,
      totalTimeMin,
      totalTimeMax,
      totalWalkMin,
      totalWalkMax,
      totalWalkMeters,
      totalWaitMin,
      totalWaitMax,
      confidence,
      lastVerifiedDate: oldestDate,
      totalObservations,
      isStale: isDateStale(oldestDate, now),
    };

    bySignature.set(signature, option);
  }

  const allUnfiltered = Array.from(bySignature.values());

  if (allUnfiltered.length === 0) {
    return {
      origin,
      destination,
      period,
      dataset: dataMode,
      journeys: [],
      allUnfilteredCount: 0,
      carHailing,
      emptyReason: 'no_directed_path',
      emptyMessage: `No recorded directional route connects ${origin.name} to ${destination.name} yet. Direction matters in Abuja — we never assume a reverse route works the same way.`,
    };
  }

  if (filters.allowedModes.length === 0) {
    return {
      origin,
      destination,
      period,
      dataset: dataMode,
      journeys: [],
      allUnfilteredCount: allUnfiltered.length,
      carHailing,
      emptyReason: 'no_modes_selected',
      emptyMessage:
        'All transport modes are turned off. Enable at least one mode (Bus, Shuttle, or Keke) to view journeys.',
    };
  }

  const allowedSet = new Set<PublicTransportMode>(filters.allowedModes);
  const filtered = allUnfiltered.filter((j) => {
    const transitModesOk = j.legs
      .filter((l) => l.type === 'transit')
      .every((l) => allowedSet.has(l.mode as PublicTransportMode));
    if (!transitModesOk) return false;
    if (filters.maxBudgetNgn !== null && j.totalFareMinNgn > filters.maxBudgetNgn) {
      return false;
    }
    if (filters.maxTransfers !== null && j.transfers > filters.maxTransfers) {
      return false;
    }
    if (filters.maxWalkMinutes !== null && j.totalWalkMax > filters.maxWalkMinutes) {
      return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return {
      origin,
      destination,
      period,
      dataset: dataMode,
      journeys: [],
      allUnfilteredCount: allUnfiltered.length,
      carHailing,
      emptyReason: 'filtered_out',
      emptyMessage: `${allUnfiltered.length} recorded route${allUnfiltered.length === 1 ? '' : 's'} exist, but none match your active budget, transfer, walking, or mode filters.`,
    };
  }

  // Score and classify Cheapest, Fastest, Easiest, Balanced independently
  const midFare = (j: JourneyOption) => (j.totalFareMinNgn + j.totalFareMaxNgn) / 2;
  const midTime = (j: JourneyOption) => (j.totalTimeMin + j.totalTimeMax) / 2;

  const cheapest = [...filtered].sort(
    (a, b) =>
      a.totalFareMinNgn - b.totalFareMinNgn ||
      midFare(a) - midFare(b) ||
      midTime(a) - midTime(b)
  )[0];

  const fastest = [...filtered].sort(
    (a, b) =>
      midTime(a) - midTime(b) ||
      a.totalTimeMin - b.totalTimeMin ||
      a.transfers - b.transfers
  )[0];

  const boardingComplexity = (j: JourneyOption) => {
    const restrictionsPenalty = j.legs.filter((l) => Boolean(l.restrictionsNote)).length * 2;
    const waitSpreadPenalty = (j.totalWaitMax - j.totalWaitMin) * 0.25;
    return j.transfers * 10 + j.totalWalkMax + restrictionsPenalty + waitSpreadPenalty;
  };

  const easiest = [...filtered].sort(
    (a, b) =>
      a.transfers - b.transfers ||
      boardingComplexity(a) - boardingComplexity(b) ||
      a.totalWalkMax - b.totalWalkMax ||
      midTime(a) - midTime(b)
  )[0];

  const minFareVal = Math.min(...filtered.map(midFare));
  const maxFareVal = Math.max(...filtered.map(midFare));
  const minTimeVal = Math.min(...filtered.map(midTime));
  const maxTimeVal = Math.max(...filtered.map(midTime));

  const balancedScore = (j: JourneyOption) => {
    const fNorm =
      maxFareVal === minFareVal ? 0 : (midFare(j) - minFareVal) / (maxFareVal - minFareVal);
    const tNorm =
      maxTimeVal === minTimeVal ? 0 : (midTime(j) - minTimeVal) / (maxTimeVal - minTimeVal);
    const txPenalty = j.transfers * 0.25;
    const walkPenalty = j.totalWalkMax * 0.02;
    return fNorm * 0.45 + tNorm * 0.4 + txPenalty + walkPenalty;
  };

  const balanced = [...filtered].sort((a, b) => balancedScore(a) - balancedScore(b))[0];

  // Assign categories cleanly
  const tagged = filtered.map((j) => {
    const cats: JourneyCategory[] = [];
    if (j.id === cheapest.id) cats.push('cheapest');
    if (j.id === fastest.id) cats.push('fastest');
    if (j.id === easiest.id) cats.push('easiest');
    if (j.id === balanced.id) cats.push('balanced');

    const primaryCategory: JourneyCategory = cats[0] ?? 'balanced';
    let recommendationReason = '';

    if (primaryCategory === 'cheapest') {
      recommendationReason =
        j.transfers === 0
          ? 'Lowest estimated fare on this corridor with direct boarding.'
          : `Lowest estimated total fare across ${j.transfers + 1} legs.`;
    } else if (primaryCategory === 'fastest') {
      recommendationReason =
        j.transfers === 0
          ? 'Shortest estimated door-to-stop travel time with fewer stops.'
          : 'Fastest end-to-end connection including transfer time.';
    } else if (primaryCategory === 'easiest') {
      recommendationReason =
        j.transfers === 0
          ? 'Single vehicle, no transfer walk, straightforward boarding.'
          : `Simplest multi-leg option with ${j.transfers} transfer and minimal walking.`;
    } else {
      recommendationReason = 'Practical balance of fare range, travel time, and boarding simplicity.';
    }

    return {
      ...j,
      categories: cats,
      primaryCategory,
      recommendationReason,
    };
  });

  // Order results so featured recommendations appear first, max 6 distinct options
  const categoryOrder: Record<JourneyCategory, number> = {
    balanced: 0,
    cheapest: 1,
    fastest: 2,
    easiest: 3,
  };

  const sorted = tagged
    .sort((a, b) => {
      const aFeatured = a.categories.length > 0 ? 0 : 1;
      const bFeatured = b.categories.length > 0 ? 0 : 1;
      if (aFeatured !== bFeatured) return aFeatured - bFeatured;
      return (
        categoryOrder[a.primaryCategory] - categoryOrder[b.primaryCategory] ||
        balancedScore(a) - balancedScore(b)
      );
    })
    .slice(0, 6);

  return {
    origin,
    destination,
    period,
    dataset: dataMode,
    journeys: sorted,
    allUnfilteredCount: allUnfiltered.length,
    carHailing,
    emptyReason: null,
  };
}
