import type {
  ActiveGuidedTrip,
  CommunityObservation,
  IssueReport,
  PilotEvent,
  RecentSearchRecord,
  SavedJourneyRecord,
  TripFeedback,
  VerificationStatus,
} from '../types/transport';
import type { WakaRepository } from './repository';

const DB_NAME = 'waka_abuja_v3';
const DB_VERSION = 2;

const STORES = {
  SAVED_JOURNEYS: 'saved_journeys',
  RECENT_SEARCHES: 'recent_searches',
  OBSERVATIONS: 'observations',
  ISSUES: 'issues',
  PILOT_EVENTS: 'pilot_events',
  TRIP_FEEDBACK: 'trip_feedback',
  META: 'meta',
} as const;

const ACTIVE_TRIP_KEY = 'active_guided_trip';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.SAVED_JOURNEYS)) {
        db.createObjectStore(STORES.SAVED_JOURNEYS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.RECENT_SEARCHES)) {
        db.createObjectStore(STORES.RECENT_SEARCHES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.OBSERVATIONS)) {
        db.createObjectStore(STORES.OBSERVATIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.ISSUES)) {
        db.createObjectStore(STORES.ISSUES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PILOT_EVENTS)) {
        db.createObjectStore(STORES.PILOT_EVENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.TRIP_FEEDBACK)) {
        db.createObjectStore(STORES.TRIP_FEEDBACK, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open local IndexedDB database.'));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = operation(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB operation failed.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB transaction error.'));
        };
      })
  );
}

export class IndexedDbWakaRepository implements WakaRepository {
  async listSavedJourneys(): Promise<SavedJourneyRecord[]> {
    const rows = await runTx<SavedJourneyRecord[]>(
      STORES.SAVED_JOURNEYS,
      'readonly',
      (s) => s.getAll()
    );
    return rows.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  async saveJourney(record: SavedJourneyRecord): Promise<void> {
    await runTx(STORES.SAVED_JOURNEYS, 'readwrite', (s) => s.put(record));
  }

  async deleteSavedJourney(id: string): Promise<void> {
    await runTx(STORES.SAVED_JOURNEYS, 'readwrite', (s) => s.delete(id));
  }

  async listRecentSearches(): Promise<RecentSearchRecord[]> {
    const rows = await runTx<RecentSearchRecord[]>(
      STORES.RECENT_SEARCHES,
      'readonly',
      (s) => s.getAll()
    );
    return rows.sort((a, b) => b.searchedAt.localeCompare(a.searchedAt)).slice(0, 8);
  }

  async addRecentSearch(record: RecentSearchRecord): Promise<void> {
    const existing = await this.listRecentSearches();
    const dup = existing.find(
      (r) => r.originId === record.originId && r.destinationId === record.destinationId
    );
    if (dup) {
      await runTx(STORES.RECENT_SEARCHES, 'readwrite', (s) => s.delete(dup.id));
    }
    await runTx(STORES.RECENT_SEARCHES, 'readwrite', (s) => s.put(record));
  }

  async clearRecentSearches(): Promise<void> {
    await runTx(STORES.RECENT_SEARCHES, 'readwrite', (s) => s.clear());
  }

  async listObservations(): Promise<CommunityObservation[]> {
    const rows = await runTx<CommunityObservation[]>(
      STORES.OBSERVATIONS,
      'readonly',
      (s) => s.getAll()
    );
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async upsertObservation(obs: CommunityObservation): Promise<void> {
    await runTx(STORES.OBSERVATIONS, 'readwrite', (s) => s.put(obs));
  }

  async updateObservationStatus(
    id: string,
    status: VerificationStatus,
    reviewerNote?: string
  ): Promise<void> {
    const existing = await runTx<CommunityObservation | undefined>(
      STORES.OBSERVATIONS,
      'readonly',
      (s) => s.get(id)
    );
    if (!existing) return;
    await this.upsertObservation({
      ...existing,
      status,
      reviewerNote: reviewerNote !== undefined ? reviewerNote : existing.reviewerNote,
      updatedAt: new Date().toISOString(),
    });
  }

  async deleteObservation(id: string): Promise<void> {
    await runTx(STORES.OBSERVATIONS, 'readwrite', (s) => s.delete(id));
  }

  async listIssueReports(): Promise<IssueReport[]> {
    const rows = await runTx<IssueReport[]>(STORES.ISSUES, 'readonly', (s) => s.getAll());
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async addIssueReport(report: IssueReport): Promise<void> {
    await runTx(STORES.ISSUES, 'readwrite', (s) => s.put(report));
  }

  async updateIssueStatus(id: string, status: VerificationStatus): Promise<void> {
    const existing = await runTx<IssueReport | undefined>(
      STORES.ISSUES,
      'readonly',
      (s) => s.get(id)
    );
    if (!existing) return;
    await runTx(STORES.ISSUES, 'readwrite', (s) => s.put({ ...existing, status }));
  }

  async listPilotEvents(): Promise<PilotEvent[]> {
    const rows = await runTx<PilotEvent[]>(STORES.PILOT_EVENTS, 'readonly', (s) => s.getAll());
    return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 200);
  }

  async addPilotEvent(event: PilotEvent): Promise<void> {
    await runTx(STORES.PILOT_EVENTS, 'readwrite', (s) => s.put(event));
  }

  async listTripFeedback(): Promise<TripFeedback[]> {
    const rows = await runTx<TripFeedback[]>(STORES.TRIP_FEEDBACK, 'readonly', (s) => s.getAll());
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async addTripFeedback(feedback: TripFeedback): Promise<void> {
    await runTx(STORES.TRIP_FEEDBACK, 'readwrite', (s) => s.put(feedback));
  }

  async getActiveGuidedTrip(): Promise<ActiveGuidedTrip | null> {
    const row = await runTx<{ key: string; value: ActiveGuidedTrip } | undefined>(
      STORES.META,
      'readonly',
      (s) => s.get(ACTIVE_TRIP_KEY)
    );
    return row?.value ?? null;
  }

  async setActiveGuidedTrip(trip: ActiveGuidedTrip | null): Promise<void> {
    if (!trip) {
      await runTx(STORES.META, 'readwrite', (s) => s.delete(ACTIVE_TRIP_KEY));
      return;
    }
    await runTx(STORES.META, 'readwrite', (s) =>
      s.put({ key: ACTIVE_TRIP_KEY, value: trip })
    );
  }

  async clearAllData(): Promise<void> {
    await Promise.all([
      runTx(STORES.SAVED_JOURNEYS, 'readwrite', (s) => s.clear()),
      runTx(STORES.RECENT_SEARCHES, 'readwrite', (s) => s.clear()),
      runTx(STORES.OBSERVATIONS, 'readwrite', (s) => s.clear()),
      runTx(STORES.ISSUES, 'readwrite', (s) => s.clear()),
      runTx(STORES.PILOT_EVENTS, 'readwrite', (s) => s.clear()),
      runTx(STORES.TRIP_FEEDBACK, 'readwrite', (s) => s.clear()),
      runTx(STORES.META, 'readwrite', (s) => s.clear()),
    ]);
  }
}

export const localRepository = new IndexedDbWakaRepository();
