import type {
  DataMode,
  DeparturePeriod,
  JourneyOption,
  PublicTransportMode,
} from '../types/transport';
import { planJourneys } from './router';

export interface CommuteCalcInput {
  originId: string;
  destinationId: string;
  daysPerWeek: number;
  outwardPeriod: DeparturePeriod;
  returnPeriod: DeparturePeriod;
  preferredModes: PublicTransportMode[];
  dataMode: DataMode;
}

export interface CommuteCalcResult {
  outwardJourney: JourneyOption | null;
  returnJourney: JourneyOption | null;
  outwardMissingReason?: string;
  returnMissingReason?: string;
  dailyMinNgn: number | null;
  dailyMaxNgn: number | null;
  weeklyMinNgn: number | null;
  weeklyMaxNgn: number | null;
  monthlyMinNgn: number | null;
  monthlyMaxNgn: number | null;
  weeksPerMonth: number;
}

/**
 * Weekly & monthly Abuja commuting cost calculator.
 * Evaluates outward (A -> B) and return (B -> A) directions independently —
 * never assumes the return fare equals the outward fare.
 */
export function calculateCommuteBudget(input: CommuteCalcInput): CommuteCalcResult {
  const weeksPerMonth = 4.33;
  const days = Math.max(1, Math.min(7, Math.round(input.daysPerWeek)));

  const outwardRes = planJourneys({
    originId: input.originId,
    destinationId: input.destinationId,
    period: input.outwardPeriod,
    dataMode: input.dataMode,
    filters: { allowedModes: input.preferredModes },
  });

  const returnRes = planJourneys({
    originId: input.destinationId,
    destinationId: input.originId,
    period: input.returnPeriod,
    dataMode: input.dataMode,
    filters: { allowedModes: input.preferredModes },
  });

  const outwardJourney =
    outwardRes.journeys.find((j) => j.categories.includes('cheapest')) ??
    outwardRes.journeys[0] ??
    null;

  const returnJourney =
    returnRes.journeys.find((j) => j.categories.includes('cheapest')) ??
    returnRes.journeys[0] ??
    null;

  if (!outwardJourney || !returnJourney) {
    return {
      outwardJourney,
      returnJourney,
      outwardMissingReason: outwardJourney ? undefined : outwardRes.emptyMessage,
      returnMissingReason: returnJourney ? undefined : returnRes.emptyMessage,
      dailyMinNgn: null,
      dailyMaxNgn: null,
      weeklyMinNgn: null,
      weeklyMaxNgn: null,
      monthlyMinNgn: null,
      monthlyMaxNgn: null,
      weeksPerMonth,
    };
  }

  const dailyMinNgn = outwardJourney.totalFareMinNgn + returnJourney.totalFareMinNgn;
  const dailyMaxNgn = outwardJourney.totalFareMaxNgn + returnJourney.totalFareMaxNgn;
  const weeklyMinNgn = dailyMinNgn * days;
  const weeklyMaxNgn = dailyMaxNgn * days;
  const monthlyMinNgn = Math.round((weeklyMinNgn * weeksPerMonth) / 100) * 100;
  const monthlyMaxNgn = Math.round((weeklyMaxNgn * weeksPerMonth) / 100) * 100;

  return {
    outwardJourney,
    returnJourney,
    dailyMinNgn,
    dailyMaxNgn,
    weeklyMinNgn,
    weeklyMaxNgn,
    monthlyMinNgn,
    monthlyMaxNgn,
    weeksPerMonth,
  };
}
