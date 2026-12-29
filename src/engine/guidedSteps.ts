import type { GuidedStep, JourneyOption } from '../types/transport';
import { formatNairaRange, formatTimeRange, modeLabel } from './format';

/**
 * Generates the manual, landmark-based step-by-step sequence for Guided Trip Mode.
 * No fake GPS tracking — every progression step is manually confirmed by the commuter.
 */
export function buildGuidedSteps(journey: JourneyOption): GuidedStep[] {
  const steps: GuidedStep[] = [];
  let idx = 0;

  journey.legs.forEach((leg, legIndex) => {
    if (leg.type === 'transfer_walk') {
      steps.push({
        id: `${leg.id}-walk`,
        index: idx++,
        phase: 'transfer_walk',
        title: `Walk to ${leg.toStop.name}`,
        instruction: leg.alightingInstruction,
        subDetail: `Landmark cue: ${leg.boardingLandmark} · Approx. ${formatTimeRange(
          leg.walkMin,
          leg.walkMax
        )}${leg.walkDistanceMeters ? ` (~${leg.walkDistanceMeters} m)` : ''}`,
        ctaLabel: "I've reached the transfer point",
        mode: 'walking',
        legIndex,
      });
      return;
    }

    const modeName = modeLabel(leg.mode);

    // 1. Get to the boarding landmark
    steps.push({
      id: `${leg.id}-landmark`,
      index: idx++,
      phase: 'board_landmark',
      title: `Go to ${leg.fromStop.name}`,
      instruction: leg.boardingLandmark,
      subDetail: leg.fromStop.accessibilityNote
        ? `Access note: ${leg.fromStop.accessibilityNote}`
        : `District: ${leg.fromStop.district}`,
      ctaLabel: "I'm at this landmark",
      mode: leg.mode,
      legIndex,
    });

    // 2. Identify the correct side of the road
    steps.push({
      id: `${leg.id}-roadside`,
      index: idx++,
      phase: 'road_side',
      title: 'Check the side of the road',
      instruction: leg.roadSide || 'Stand on the lane facing your destination direction.',
      subDetail: `Typical wait: ${formatTimeRange(leg.waitMin, leg.waitMax)} for a ${modeName}.`,
      ctaLabel: "I'm on the right side",
      mode: leg.mode,
      legIndex,
    });

    // 3. Confirm destination call and fare before boarding
    steps.push({
      id: `${leg.id}-board`,
      index: idx++,
      phase: 'call_and_fare',
      title: `Board ${modeName} · Confirm fare`,
      instruction: `Listen for or call out ${leg.destinationCall || leg.toStop.name}. Confirm the fare before stepping in — observed range is ${formatNairaRange(
        leg.fareMinNgn,
        leg.fareMaxNgn
      )} (${leg.pricingBasis === 'per_vehicle' ? 'per vehicle' : 'per person'}).`,
      subDetail: [leg.bargainingTip, leg.handGestureNote].filter(Boolean).join(' ') || undefined,
      ctaLabel: "I've boarded",
      mode: leg.mode,
      legIndex,
    });

    // 4. Ride & alight at the specified landmark
    const isFinalLeg = legIndex === journey.legs.length - 1;
    steps.push({
      id: `${leg.id}-ride`,
      index: idx++,
      phase: isFinalLeg ? 'arrive' : 'ride',
      title: isFinalLeg
        ? `Ride & alight at ${leg.alightingLandmark}`
        : `Ride to ${leg.alightingLandmark}`,
      instruction: leg.alightingInstruction,
      subDetail: `Estimated ride: ${formatTimeRange(leg.rideMin, leg.rideMax)}. Tell the driver/conductor before reaching ${leg.alightingLandmark}.`,
      ctaLabel: isFinalLeg ? "I've arrived at my destination" : "I've arrived at this stop",
      mode: leg.mode,
      legIndex,
    });
  });

  return steps;
}
