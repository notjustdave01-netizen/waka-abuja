import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App';
import { planJourneys } from '../engine/router';
import { promoteApprovedObservations } from '../engine/verifiedPromotion';
import type { WakaRepository } from '../storage/repository';
import { WakaProvider } from '../storage/WakaContext';
import type { CommunityObservation } from '../types/transport';

function makeObs(overrides: Partial<CommunityObservation> = {}): CommunityObservation {
  return {
    id: 'obs-1',
    createdAt: '2026-12-20T08:00:00Z',
    updatedAt: '2026-12-20T08:00:00Z',
    originName: 'Lugbe',
    destinationName: 'Garki Area 1',
    originLocationId: 'lugbe',
    destinationLocationId: 'garki-area-1',
    fromStopId: 'stop-lugbe-fha-inbound',
    toStopId: 'stop-area1-airport-side',
    mode: 'bus',
    boardingLandmark: 'Under Lugbe FHA pedestrian bridge',
    alightingLandmark: 'Area 1 Roundabout lay-by',
    roadSide: 'City-bound service lane',
    transferInstructions: '',
    destinationCall: 'Area One straight!',
    handGestureDescription: '',
    fareQuotedNgn: 600,
    farePaidNgn: 500,
    waitMinutes: 7,
    rideMinutes: 25,
    walkMinutes: 3,
    observedDate: '2026-12-20',
    timePeriod: 'morning',
    evidenceType: 'personally_travelled',
    accessibilityNotes: '',
    additionalNotes: '',
    status: 'draft',
    ...overrides,
  };
}

describe('Community → Verified promotion pipeline', () => {
  it('never promotes unapproved observations into Verified Mode', () => {
    const result = promoteApprovedObservations([
      makeObs({ id: 'a', status: 'draft' }),
      makeObs({ id: 'b', status: 'needs_verification' }),
      makeObs({ id: 'c', status: 'reviewed' }),
      makeObs({ id: 'd', status: 'stale' }),
    ]);
    expect(result.segments).toHaveLength(0);
    expect(result.promotedObservationIds).toHaveLength(0);
  });

  it('reports explicit blockers when an approved observation lacks stops, paid fare, or ride time', () => {
    const result = promoteApprovedObservations([
      makeObs({ id: 'missing-fields', status: 'approved', fromStopId: undefined, farePaidNgn: null }),
    ]);
    expect(result.segments).toHaveLength(0);
    expect(result.blockers).toHaveLength(1);
    expect(result.blockers[0].reasons.length).toBeGreaterThanOrEqual(2);
  });

  it('promotes approved stop-linked observations into directional Verified Mode routes', () => {
    const result = promoteApprovedObservations([
      makeObs({ id: 'm1', status: 'approved', timePeriod: 'morning', farePaidNgn: 500, rideMinutes: 25 }),
      makeObs({ id: 'a1', status: 'approved', timePeriod: 'afternoon', farePaidNgn: 400, rideMinutes: 20 }),
    ]);
    expect(result.segments).toHaveLength(1);
    const seg = result.segments[0];
    expect(seg.fare.peak.minNgn).toBe(500);
    expect(seg.fare.offPeak.minNgn).toBe(400);
    expect(seg.fare.confidence).toBe('medium');

    // Forward direction works in Verified Mode
    const forward = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'morning',
      dataMode: 'verified',
      extraVerifiedSegments: result.segments,
    });
    expect(forward.journeys).toHaveLength(1);
    expect(forward.journeys[0].totalFareMinNgn).toBe(500);

    // Reverse direction is NEVER invented
    const reverse = planJourneys({
      originId: 'garki-area-1',
      destinationId: 'lugbe',
      period: 'morning',
      dataMode: 'verified',
      extraVerifiedSegments: result.segments,
    });
    expect(reverse.journeys).toHaveLength(0);
    expect(reverse.emptyReason).toBe('no_directed_path');
  });
});

describe('Storage failure resilience', () => {
  it('shows a clear alert banner if local IndexedDB fails to load', async () => {
    const failingRepo: WakaRepository = {
      listSavedJourneys: () => Promise.reject(new Error('QuotaExceededError')),
      saveJourney: () => Promise.reject(new Error('QuotaExceededError')),
      deleteSavedJourney: () => Promise.reject(new Error('QuotaExceededError')),
      listRecentSearches: () => Promise.reject(new Error('QuotaExceededError')),
      addRecentSearch: () => Promise.reject(new Error('QuotaExceededError')),
      clearRecentSearches: () => Promise.reject(new Error('QuotaExceededError')),
      listObservations: () => Promise.reject(new Error('QuotaExceededError')),
      upsertObservation: () => Promise.reject(new Error('QuotaExceededError')),
      updateObservationStatus: () => Promise.reject(new Error('QuotaExceededError')),
      deleteObservation: () => Promise.reject(new Error('QuotaExceededError')),
      listIssueReports: () => Promise.reject(new Error('QuotaExceededError')),
      addIssueReport: () => Promise.reject(new Error('QuotaExceededError')),
      updateIssueStatus: () => Promise.reject(new Error('QuotaExceededError')),
      listPilotEvents: () => Promise.reject(new Error('QuotaExceededError')),
      addPilotEvent: () => Promise.reject(new Error('QuotaExceededError')),
      listTripFeedback: () => Promise.reject(new Error('QuotaExceededError')),
      addTripFeedback: () => Promise.reject(new Error('QuotaExceededError')),
      getActiveGuidedTrip: () => Promise.reject(new Error('QuotaExceededError')),
      setActiveGuidedTrip: () => Promise.reject(new Error('QuotaExceededError')),
      clearAllData: () => Promise.reject(new Error('QuotaExceededError')),
    };

    render(
      <MemoryRouter initialEntries={['/']}>
        <WakaProvider repository={failingRepo}>
          <AppRoutes />
        </WakaProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/local storage could not be loaded/i);
    });
  });
});

describe('Carry Change Naira breakdown helper', () => {
  it('suggests practical smaller notes for Abuja fare ranges', async () => {
    const { suggestChangeBreakdown } = await import('../engine/format');
    expect(suggestChangeBreakdown(150, 200)).toMatch(/₦100|₦200/);
    expect(suggestChangeBreakdown(400, 500)).toMatch(/₦500/);
    expect(suggestChangeBreakdown(600, 1000)).toMatch(/₦500 \+ 2×₦200 \+ ₦100/);
    expect(suggestChangeBreakdown(1000, 1200)).toMatch(/1×₦1,000/);
  });
});

describe('Multi-Stop Abuja Run day budget planner', () => {
  it('chains mapped hops and honestly flags uncovered hops without inventing fares', async () => {
    const { planMultiStopRun } = await import('../engine/multiStopPlanner');
    const res = planMultiStopRun({
      stopLocationIds: ['lugbe', 'garki-area-1', 'wuse-market', 'mpape'],
      period: 'morning',
      dataMode: 'demo',
      priority: 'cheapest',
    });
    expect(res.hops).toHaveLength(3);
    expect(res.coveredHopsCount).toBe(2);
    expect(res.missingHopsCount).toBe(1);
    expect(res.totalFareMinNgn).toBeGreaterThan(0);
    expect(res.hops[2].selectedJourney).toBeNull();
    expect(res.changeTip.length).toBeGreaterThan(0);
  });
});
