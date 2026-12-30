/**
 * Waka 3.0 — GTFS-inspired transport data model adapted for Abuja's informal transit network.
 *
 * Design principles:
 * - Strictly directional edges: A -> B never implies B -> A.
 * - Explicit boarding landmarks, road sides, destination calls, and alighting landmarks.
 * - Observed fare ranges (quoted vs paid, peak vs off-peak, per-person vs per-vehicle).
 * - Complete separation between 'demo' (fictional pilot fixtures) and 'verified' (field-approved) data.
 * - No Okada mode; uses 'shuttle' (not Shared Taxi).
 */

export type TransportMode = 'bus' | 'shuttle' | 'keke' | 'walking' | 'car_hailing';
export type PublicTransportMode = 'bus' | 'shuttle' | 'keke';
export type DeparturePeriod = 'now' | 'morning' | 'afternoon' | 'evening';
export type DataMode = 'demo' | 'verified';
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'demo';

export type VerificationStatus =
  | 'draft'
  | 'submitted_for_review'
  | 'needs_verification'
  | 'reviewed'
  | 'approved'
  | 'stale';

export type PricingBasis = 'per_person' | 'per_vehicle';

export interface SchematicPoint {
  /** Normalized schematic X coordinate (0..1000) for the honest schematic network map */
  x: number;
  /** Normalized schematic Y coordinate (0..700) for the honest schematic network map */
  y: number;
}

export interface LocationEntry {
  id: string;
  name: string;
  district: string;
  category: 'district' | 'market' | 'junction' | 'terminal' | 'landmark';
  aliases: string[];
  publicLandmarks: string[];
  stopIds: string[];
  schematic: SchematicPoint;
  /** True if at least one demo route segment starts or ends here */
  hasDemoCoverage: boolean;
  /** True if at least one approved verified route segment starts or ends here */
  hasVerifiedCoverage: boolean;
  coverageNote?: string;
}

export interface BoardingStop {
  id: string;
  locationId: string;
  name: string;
  publicLandmark: string;
  roadSide?: string;
  district: string;
  schematic: SchematicPoint;
  isHub?: boolean;
  accessibilityNote?: string;
}

export interface FarePeriodRange {
  minNgn: number;
  maxNgn: number;
  quotedMinNgn?: number;
  quotedMaxNgn?: number;
  paidMinNgn?: number;
  paidMaxNgn?: number;
  note?: string;
}

export interface FareObservationSummary {
  pricingBasis: PricingBasis;
  offPeak: FarePeriodRange;
  peak: FarePeriodRange;
  lastCheckedDate: string; // ISO YYYY-MM-DD
  observationCount: number;
  confidence: ConfidenceLevel;
  bargainingTip?: string;
}

export interface TimeObservationSummary {
  waitMin: number;
  waitMax: number;
  rideMin: number;
  rideMax: number;
  peakExtraMin?: number;
  peakExtraMax?: number;
  lastCheckedDate: string;
}

export interface RouteSegment {
  id: string;
  dataset: DataMode;
  status: VerificationStatus;
  fromStopId: string;
  toStopId: string;
  mode: PublicTransportMode;
  serviceLabel: string;
  /** Exact boarding landmark description */
  boardingLandmark: string;
  /** Which side of the road to stand on */
  roadSide: string;
  /** What destination to call out to the driver/conductor */
  destinationCall: string;
  /** Documented driver hand gesture, ONLY when actually verified or labelled demo */
  handGestureNote?: string;
  /** Exact alighting landmark & instruction */
  alightingLandmark: string;
  alightingInstruction: string;
  fare: FareObservationSummary;
  time: TimeObservationSummary;
  /** Walking distance to/from boarding point if known */
  walkDistanceMeters?: number;
  restrictionsNote?: string;
  evidenceSummary: string;
  lastVerifiedDate: string;
}

export interface TransferConnection {
  id: string;
  dataset: DataMode;
  status: VerificationStatus;
  fromStopId: string;
  toStopId: string;
  walkMin: number;
  walkMax: number;
  distanceMeters?: number;
  instruction: string;
  landmarkCue: string;
}

export interface CarHailingComparison {
  id: string;
  dataset: DataMode;
  fromLocationId: string;
  toLocationId: string;
  minNgn: number;
  maxNgn: number;
  peakMinNgn: number;
  peakMaxNgn: number;
  etaMin: number;
  etaMax: number;
  pricingBasis: 'per_vehicle';
  lastCheckedDate: string;
  observationCount: number;
  confidence: ConfidenceLevel;
  note: string;
  providerDisclaimer: string;
}

export interface JourneyLeg {
  id: string;
  type: 'transit' | 'transfer_walk';
  mode: TransportMode;
  serviceLabel: string;
  fromStop: BoardingStop;
  toStop: BoardingStop;
  boardingLandmark: string;
  roadSide?: string;
  destinationCall?: string;
  handGestureNote?: string;
  alightingLandmark: string;
  alightingInstruction: string;
  fareMinNgn: number;
  fareMaxNgn: number;
  offPeakFareMinNgn?: number;
  offPeakFareMaxNgn?: number;
  peakFareMinNgn?: number;
  peakFareMaxNgn?: number;
  quotedMinNgn?: number;
  quotedMaxNgn?: number;
  paidMinNgn?: number;
  paidMaxNgn?: number;
  pricingBasis: PricingBasis;
  waitMin: number;
  waitMax: number;
  rideMin: number;
  rideMax: number;
  walkMin: number;
  walkMax: number;
  walkDistanceMeters?: number;
  lastVerifiedDate: string;
  observationCount: number;
  confidence: ConfidenceLevel;
  bargainingTip?: string;
  restrictionsNote?: string;
  evidenceSummary?: string;
}

export type JourneyCategory = 'cheapest' | 'fastest' | 'easiest' | 'balanced';

export interface JourneyOption {
  id: string;
  signature: string;
  origin: LocationEntry;
  destination: LocationEntry;
  period: DeparturePeriod;
  dataset: DataMode;
  categories: JourneyCategory[];
  primaryCategory: JourneyCategory;
  recommendationReason: string;
  legs: JourneyLeg[];
  modes: TransportMode[];
  transfers: number;
  totalFareMinNgn: number;
  totalFareMaxNgn: number;
  totalTimeMin: number;
  totalTimeMax: number;
  totalWalkMin: number;
  totalWalkMax: number;
  totalWalkMeters?: number;
  totalWaitMin: number;
  totalWaitMax: number;
  confidence: ConfidenceLevel;
  lastVerifiedDate: string;
  totalObservations: number;
  isStale: boolean;
}

export interface RouteFilterOptions {
  maxBudgetNgn: number | null;
  allowedModes: PublicTransportMode[];
  maxTransfers: number | null;
  maxWalkMinutes: number | null;
}

export interface RouteQueryResult {
  origin: LocationEntry | null;
  destination: LocationEntry | null;
  period: DeparturePeriod;
  dataset: DataMode;
  journeys: JourneyOption[];
  allUnfilteredCount: number;
  carHailing: CarHailingComparison | null;
  emptyReason:
    | null
    | 'same_location'
    | 'missing_input'
    | 'no_verified_data'
    | 'no_coverage'
    | 'no_directed_path'
    | 'filtered_out'
    | 'no_modes_selected';
  emptyMessage?: string;
}

export interface GuidedStep {
  id: string;
  index: number;
  phase: 'board_landmark' | 'road_side' | 'call_and_fare' | 'ride' | 'transfer_walk' | 'arrive';
  title: string;
  instruction: string;
  subDetail?: string;
  ctaLabel: string;
  mode?: TransportMode;
  legIndex: number;
}

export interface ActiveGuidedTrip {
  journey: JourneyOption;
  currentStepIndex: number;
  completedStepIndices: number[];
  startedAt: string;
  updatedAt: string;
}

export interface SavedJourneyRecord {
  id: string;
  savedAt: string;
  journey: JourneyOption;
  offlineSnapshot: boolean;
  label?: string;
}

export interface RecentSearchRecord {
  id: string;
  originId: string;
  destinationId: string;
  period: DeparturePeriod;
  searchedAt: string;
}

export type EvidenceType = 'personally_travelled' | 'observed' | 'reported';

export interface CommunityObservation {
  id: string;
  createdAt: string;
  updatedAt: string;
  originName: string;
  destinationName: string;
  originLocationId?: string;
  destinationLocationId?: string;
  fromStopId?: string;
  toStopId?: string;
  mode: PublicTransportMode;
  boardingLandmark: string;
  alightingLandmark: string;
  roadSide: string;
  transferInstructions: string;
  destinationCall: string;
  handGestureDescription: string;
  fareQuotedNgn: number | null;
  farePaidNgn: number | null;
  waitMinutes: number | null;
  rideMinutes: number | null;
  walkMinutes: number | null;
  observedDate: string;
  timePeriod: Exclude<DeparturePeriod, 'now'>;
  evidenceType: EvidenceType;
  accessibilityNotes: string;
  additionalNotes: string;
  status: VerificationStatus;
  reviewerNote?: string;
}

export type IssueReportCategory =
  | 'wrong_price'
  | 'moved_stop'
  | 'unavailable_service'
  | 'confusing_directions'
  | 'missing_route';

export interface IssueReport {
  id: string;
  createdAt: string;
  category: IssueReportCategory;
  corridorOrStop: string;
  details: string;
  status: VerificationStatus;
  journeyId?: string;
}

export type PilotEventType =
  | 'route_found'
  | 'guided_started'
  | 'guided_completed'
  | 'guided_exited'
  | 'fare_checked';

export interface PilotEvent {
  id: string;
  type: PilotEventType;
  timestamp: string;
  durationMs?: number;
  corridor?: string;
  dataMode?: DataMode;
  meta?: Record<string, string | number | boolean>;
}

export interface TripFeedback {
  id: string;
  createdAt: string;
  corridor: string;
  journeySignature: string;
  dataMode: DataMode;
  reachedDestination: boolean;
  stepClarity: 1 | 2 | 3 | 4 | 5;
  fareAccuracy: 'lower' | 'in_range' | 'higher' | 'not_sure';
  actualFarePaidNgn: number | null;
  comment: string;
}

export interface UserPreferences {
  displayName: string;
  dataMode: DataMode;
  preferredModes: PublicTransportMode[];
  maxWalkMinutes: number;
  favoriteLocationIds: string[];
  reducedMotionOverride: boolean;
  theme?: 'light' | 'dark' | 'system';
  homeLocationId?: string;
  workLocationId?: string;
  trustedContactName?: string;
  trustedContactPhone?: string;
}

export type CorridorAlertCategory =
  | 'rain_surge'
  | 'traffic_holdup'
  | 'long_queue'
  | 'roadblock'
  | 'fare_spike';

export interface CorridorAlert {
  id: string;
  ownerId: string;
  corridorKey: string;
  originId: string;
  destinationId: string;
  corridorLabel: string;
  category: CorridorAlertCategory;
  note: string;
  reporterLabel: string;
  createdAt: string;
  expiresAtMs: number;
}
