import { describe, expect, it } from 'vitest';
import { calculateCommuteBudget } from '../engine/commuteCalculator';
import { buildGuidedSteps } from '../engine/guidedSteps';
import { planJourneys } from '../engine/router';
import { searchLocations } from '../engine/search';

describe('Location autocomplete search', () => {
  it('matches alternate spellings, abbreviations, and landmarks', () => {
    expect(searchLocations('Gwarimpa', 'demo')[0]?.location.id).toBe('gwarinpa');
    expect(searchLocations('CBD', 'demo')[0]?.location.id).toBe('central-area');
    expect(searchLocations('Area 1', 'demo')[0]?.location.id).toBe('garki-area-1');
    expect(searchLocations('PW', 'demo')[0]?.location.id).toBe('kubwa');
  });

  it('distinguishes covered vs unmapped directory entries honestly', () => {
    const mpape = searchLocations('Mpape', 'demo')[0];
    expect(mpape?.location.id).toBe('mpape');
    expect(mpape?.hasActiveCoverage).toBe(false);

    const lugbeVerified = searchLocations('Lugbe', 'verified')[0];
    expect(lugbeVerified?.hasActiveCoverage).toBe(false);
  });
});

describe('Directional graph routing engine', () => {
  it('rejects identical origin and destination', () => {
    const res = planJourneys({
      originId: 'lugbe',
      destinationId: 'lugbe',
      period: 'afternoon',
      dataMode: 'demo',
    });
    expect(res.emptyReason).toBe('same_location');
    expect(res.journeys).toHaveLength(0);
  });

  it('returns honest empty state in Verified Mode for unverified corridors like Lugbe -> Area 1', () => {
    const res = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'morning',
      dataMode: 'verified',
    });
    expect(res.emptyReason).toBe('no_directed_path');
    expect(res.journeys).toHaveLength(0);
  });

  it('serves the 4 directional Kuje Verified Mode routes with exact reported fares and does not invent reverse routes', () => {
    const cases: Array<[string, number]> = [
      ['lugbe', 800],
      ['garki-area-1', 1300],
      ['berger-junction', 1500],
      ['banex', 1500],
    ];
    for (const [destId, expectedFare] of cases) {
      const res = planJourneys({
        originId: 'kuje',
        destinationId: destId,
        period: 'afternoon',
        dataMode: 'verified',
      });
      expect(res.journeys.length).toBeGreaterThanOrEqual(1);
      expect(res.journeys[0].totalFareMinNgn).toBe(expectedFare);
      expect(res.journeys[0].totalFareMaxNgn).toBe(expectedFare);
    }

    // Directional honesty: reverse Lugbe -> Kuje is not invented
    const rev = planJourneys({
      originId: 'lugbe',
      destinationId: 'kuje',
      period: 'afternoon',
      dataMode: 'verified',
    });
    expect(rev.journeys).toHaveLength(0);
    expect(rev.emptyReason).toBe('no_directed_path');
  });

  it('returns honest no_coverage state for unmapped areas like Mpape', () => {
    const res = planJourneys({
      originId: 'lugbe',
      destinationId: 'mpape',
      period: 'afternoon',
      dataMode: 'demo',
    });
    expect(res.emptyReason).toBe('no_coverage');
    expect(res.journeys).toHaveLength(0);
  });

  it('computes distinct direct options and preserves car-hailing comparison for Lugbe -> Garki Area 1', () => {
    const res = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'afternoon',
      dataMode: 'demo',
    });
    expect(res.emptyReason).toBeNull();
    expect(res.journeys.length).toBeGreaterThanOrEqual(2);

    const cheapest = res.journeys.find((j) => j.categories.includes('cheapest'));
    const fastest = res.journeys.find((j) => j.categories.includes('fastest'));
    expect(cheapest).toBeDefined();
    expect(fastest).toBeDefined();
    expect(cheapest!.totalFareMinNgn).toBeLessThan(fastest!.totalFareMinNgn);
    expect(fastest!.totalTimeMin).toBeLessThan(cheapest!.totalTimeMin);

    expect(res.carHailing).not.toBeNull();
    expect(res.carHailing?.pricingBasis).toBe('per_vehicle');
  });

  it('reflects peak vs off-peak fare and duration ranges accurately', () => {
    const offPeak = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'afternoon',
      dataMode: 'demo',
    });
    const peak = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'morning',
      dataMode: 'demo',
    });

    const offCheapest = offPeak.journeys.find((j) => j.categories.includes('cheapest'))!;
    const peakCheapest = peak.journeys.find((j) => j.categories.includes('cheapest'))!;
    expect(peakCheapest.totalFareMaxNgn).toBeGreaterThan(offCheapest.totalFareMaxNgn);
    expect(peakCheapest.totalTimeMax).toBeGreaterThan(offCheapest.totalTimeMax);
  });

  it('finds multi-transfer journeys with explicit walking transfer legs (Lugbe -> Wuse Market)', () => {
    const res = planJourneys({
      originId: 'lugbe',
      destinationId: 'wuse-market',
      period: 'afternoon',
      dataMode: 'demo',
    });
    expect(res.emptyReason).toBeNull();
    expect(res.journeys.length).toBeGreaterThan(0);
    const first = res.journeys[0];
    expect(first.transfers).toBeGreaterThanOrEqual(1);
    expect(first.legs.some((l) => l.type === 'transfer_walk')).toBe(true);

    const steps = buildGuidedSteps(first);
    expect(steps.some((s) => s.phase === 'transfer_walk')).toBe(true);
    expect(steps[steps.length - 1].phase).toBe('arrive');
  });

  it('respects strict directionality (Gwarinpa -> Berger direct bus does not imply Berger -> Gwarinpa direct bus)', () => {
    const gwarinpaToBerger = planJourneys({
      originId: 'gwarinpa',
      destinationId: 'berger-junction',
      period: 'afternoon',
      dataMode: 'demo',
      filters: { maxTransfers: 0 },
    });
    expect(gwarinpaToBerger.journeys.length).toBeGreaterThan(0);

    const bergerToGwarinpaDirect = planJourneys({
      originId: 'berger-junction',
      destinationId: 'gwarinpa',
      period: 'afternoon',
      dataMode: 'demo',
      filters: { maxTransfers: 0 },
    });
    expect(bergerToGwarinpaDirect.journeys).toHaveLength(0);
  });

  it('handles all modes disabled and restrictive budget filters cleanly', () => {
    const noModes = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'afternoon',
      dataMode: 'demo',
      filters: { allowedModes: [] },
    });
    expect(noModes.emptyReason).toBe('no_modes_selected');

    const tooLowBudget = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'morning',
      dataMode: 'demo',
      filters: { maxBudgetNgn: 100 },
    });
    expect(tooLowBudget.emptyReason).toBe('filtered_out');
    expect(tooLowBudget.allUnfilteredCount).toBeGreaterThan(0);
  });

  it('flags stale data when reference date is > 90 days after lastVerifiedDate', () => {
    const res = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'afternoon',
      dataMode: 'demo',
      now: new Date('2027-06-01T12:00:00Z'),
    });
    expect(res.journeys[0].isStale).toBe(true);
  });
});

describe('Directional commute cost calculator', () => {
  it('calculates outward and return directions independently', () => {
    const result = calculateCommuteBudget({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      daysPerWeek: 5,
      outwardPeriod: 'morning',
      returnPeriod: 'evening',
      preferredModes: ['bus'],
      dataMode: 'demo',
    });

    expect(result.outwardJourney).not.toBeNull();
    expect(result.returnJourney).not.toBeNull();
    // Evening return (600-800) differs from morning outward (500-700)
    expect(result.returnJourney!.totalFareMaxNgn).not.toBe(
      result.outwardJourney!.totalFareMaxNgn
    );
    expect(result.dailyMinNgn).toBe(
      result.outwardJourney!.totalFareMinNgn + result.returnJourney!.totalFareMinNgn
    );
    expect(result.weeklyMinNgn).toBe(result.dailyMinNgn! * 5);
  });

  it('returns empty state when a direction lacks data', () => {
    const result = calculateCommuteBudget({
      originId: 'lugbe',
      destinationId: 'mpape',
      daysPerWeek: 5,
      outwardPeriod: 'morning',
      returnPeriod: 'evening',
      preferredModes: ['bus', 'shuttle', 'keke'],
      dataMode: 'demo',
    });
    expect(result.dailyMinNgn).toBeNull();
    expect(result.outwardMissingReason).toBeTruthy();
  });
});
