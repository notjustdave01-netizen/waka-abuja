import { beforeEach, describe, expect, it } from 'vitest';
import { planJourneys } from '../engine/router';
import { observationsToCsv, validateObservationImport } from '../storage/exportImport';
import { IndexedDbWakaRepository } from '../storage/indexedDbRepository';
import type { CommunityObservation } from '../types/transport';

describe('IndexedDB repository & export/import validation', () => {
  const repo = new IndexedDbWakaRepository();

  beforeEach(async () => {
    await repo.clearAllData();
  });

  it('persists and deletes saved journeys and active guided trip state', async () => {
    const res = planJourneys({
      originId: 'lugbe',
      destinationId: 'garki-area-1',
      period: 'afternoon',
      dataMode: 'demo',
    });
    const journey = res.journeys[0];

    await repo.saveJourney({
      id: 'saved-1',
      savedAt: '2026-12-29T12:00:00Z',
      journey,
      offlineSnapshot: true,
    });

    const list = await repo.listSavedJourneys();
    expect(list).toHaveLength(1);
    expect(list[0].journey.origin.id).toBe('lugbe');

    await repo.setActiveGuidedTrip({
      journey,
      currentStepIndex: 2,
      completedStepIndices: [0, 1],
      startedAt: '2026-12-29T12:00:00Z',
      updatedAt: '2026-12-29T12:05:00Z',
    });

    const active = await repo.getActiveGuidedTrip();
    expect(active?.currentStepIndex).toBe(2);
    expect(active?.completedStepIndices).toEqual([0, 1]);

    await repo.deleteSavedJourney('saved-1');
    expect(await repo.listSavedJourneys()).toHaveLength(0);
  });

  it('validates imported JSON observations, rejects malformed rows, deduplicates, and never auto-approves', () => {
    const existing: CommunityObservation[] = [
      {
        id: 'obs-existing',
        createdAt: '2026-12-01T08:00:00Z',
        updatedAt: '2026-12-01T08:00:00Z',
        originName: 'Lugbe',
        destinationName: 'Garki Area 1',
        mode: 'bus',
        boardingLandmark: 'Lugbe FHA Bridge',
        alightingLandmark: 'Area 1 Roundabout',
        roadSide: 'City-bound',
        transferInstructions: '',
        destinationCall: 'Area One',
        handGestureDescription: '',
        fareQuotedNgn: 500,
        farePaidNgn: 500,
        waitMinutes: 6,
        rideMinutes: 25,
        walkMinutes: 3,
        observedDate: '2026-12-01',
        timePeriod: 'morning',
        evidenceType: 'personally_travelled',
        accessibilityNotes: '',
        additionalNotes: '',
        status: 'draft',
      },
    ];

    const payload = JSON.stringify([
      // Duplicate by fingerprint
      {
        id: 'obs-dup',
        originName: 'Lugbe',
        destinationName: 'Garki Area 1',
        mode: 'bus',
        boardingLandmark: 'Lugbe FHA Bridge',
        alightingLandmark: 'Area 1 Roundabout',
        observedDate: '2026-12-01',
        timePeriod: 'morning',
      },
      // Invalid mode (Okada removed)
      {
        id: 'obs-bad-mode',
        originName: 'Berger',
        destinationName: 'Jabi',
        mode: 'okada',
        boardingLandmark: 'Under bridge',
        alightingLandmark: 'Jabi Park',
      },
      // Valid new record attempting to self-approve -> must be downgraded to needs_verification
      {
        id: 'obs-valid',
        originName: 'Berger Junction',
        destinationName: 'Jabi',
        mode: 'shuttle',
        boardingLandmark: 'Berger Under-Bridge',
        alightingLandmark: 'Jabi Park Gate',
        farePaidNgn: 350,
        observedDate: '2026-12-10',
        timePeriod: 'afternoon',
        status: 'approved',
      },
    ]);

    const result = validateObservationImport(payload, existing);
    expect(result.validObservations).toHaveLength(1);
    expect(result.validObservations[0].status).toBe('needs_verification');
    expect(result.skippedDuplicates).toBe(1);
    expect(result.rejectedCount).toBe(1);

    const malformed = validateObservationImport('{not json', existing);
    expect(malformed.validObservations).toHaveLength(0);
    expect(malformed.rejectedCount).toBe(1);
  });

  it('escapes CSV fields properly on export', () => {
    const csv = observationsToCsv([
      {
        id: 'obs-1',
        createdAt: '2026-12-01T08:00:00Z',
        updatedAt: '2026-12-01T08:00:00Z',
        originName: 'Wuse Market',
        destinationName: 'Garki Area 1',
        mode: 'shuttle',
        boardingLandmark: 'Main Gate, "South Side"',
        alightingLandmark: 'Area 1 Shopping Centre',
        roadSide: 'South-bound',
        transferInstructions: '',
        destinationCall: 'Area One!',
        handGestureDescription: '',
        fareQuotedNgn: 500,
        farePaidNgn: 400,
        waitMinutes: 3,
        rideMinutes: 12,
        walkMinutes: 2,
        observedDate: '2026-12-01',
        timePeriod: 'afternoon',
        evidenceType: 'observed',
        accessibilityNotes: '',
        additionalNotes: '',
        status: 'draft',
      },
    ]);
    expect(csv).toContain('"Main Gate, ""South Side"""');
  });
});
