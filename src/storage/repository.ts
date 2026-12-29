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

/**
 * Abstract repository interface so a future backend API can replace local IndexedDB
 * storage without rewriting React UI components.
 */
export interface WakaRepository {
  // Saved journeys (including offline snapshots)
  listSavedJourneys(): Promise<SavedJourneyRecord[]>;
  saveJourney(record: SavedJourneyRecord): Promise<void>;
  deleteSavedJourney(id: string): Promise<void>;

  // Recent searches
  listRecentSearches(): Promise<RecentSearchRecord[]>;
  addRecentSearch(record: RecentSearchRecord): Promise<void>;
  clearRecentSearches(): Promise<void>;

  // Community fieldwork observations (local drafts & review workflow)
  listObservations(): Promise<CommunityObservation[]>;
  upsertObservation(obs: CommunityObservation): Promise<void>;
  updateObservationStatus(
    id: string,
    status: VerificationStatus,
    reviewerNote?: string
  ): Promise<void>;
  deleteObservation(id: string): Promise<void>;

  // Issue reports
  listIssueReports(): Promise<IssueReport[]>;
  addIssueReport(report: IssueReport): Promise<void>;
  updateIssueStatus(id: string, status: VerificationStatus): Promise<void>;

  // Pilot telemetry & post-trip feedback (device-local, exportable)
  listPilotEvents(): Promise<PilotEvent[]>;
  addPilotEvent(event: PilotEvent): Promise<void>;
  listTripFeedback(): Promise<TripFeedback[]>;
  addTripFeedback(feedback: TripFeedback): Promise<void>;

  // Active resumable guided trip
  getActiveGuidedTrip(): Promise<ActiveGuidedTrip | null>;
  setActiveGuidedTrip(trip: ActiveGuidedTrip | null): Promise<void>;

  // Full clear
  clearAllData(): Promise<void>;
}
