import type {
  CommunityObservation,
  EvidenceType,
  IssueReport,
  PublicTransportMode,
  SavedJourneyRecord,
  UserPreferences,
  VerificationStatus,
} from '../types/transport';

const VALID_MODES: PublicTransportMode[] = ['bus', 'shuttle', 'keke'];
const VALID_EVIDENCE: EvidenceType[] = ['personally_travelled', 'observed', 'reported'];
const VALID_PERIODS = ['morning', 'afternoon', 'evening'] as const;
const VALID_STATUSES: VerificationStatus[] = [
  'draft',
  'submitted_for_review',
  'needs_verification',
  'reviewed',
  'approved',
  'stale',
];

export interface ImportValidationResult {
  validObservations: CommunityObservation[];
  skippedDuplicates: number;
  rejectedCount: number;
  errors: string[];
}

function observationFingerprint(obs: Pick<
  CommunityObservation,
  'originName' | 'destinationName' | 'mode' | 'boardingLandmark' | 'observedDate' | 'timePeriod'
>): string {
  return [
    obs.originName.trim().toLowerCase(),
    obs.destinationName.trim().toLowerCase(),
    obs.mode,
    obs.boardingLandmark.trim().toLowerCase(),
    obs.observedDate,
    obs.timePeriod,
  ].join('|');
}

export function validateObservationImport(
  rawJson: string,
  existing: CommunityObservation[]
): ImportValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      validObservations: [],
      skippedDuplicates: 0,
      rejectedCount: 1,
      errors: ['Invalid JSON file. Check syntax and try again.'],
    };
  }

  const candidateList: unknown[] = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' &&
        parsed !== null &&
        Array.isArray((parsed as { observations?: unknown[] }).observations)
      ? (parsed as { observations: unknown[] }).observations
      : [];

  if (candidateList.length === 0) {
    return {
      validObservations: [],
      skippedDuplicates: 0,
      rejectedCount: 1,
      errors: ['No observation array found in the imported JSON.'],
    };
  }

  const existingIds = new Set(existing.map((o) => o.id));
  const existingFingerprints = new Set(existing.map(observationFingerprint));

  const validObservations: CommunityObservation[] = [];
  const errors: string[] = [];
  let skippedDuplicates = 0;
  let rejectedCount = 0;

  candidateList.forEach((item, idx) => {
    if (typeof item !== 'object' || item === null) {
      rejectedCount++;
      errors.push(`Row ${idx + 1}: expected an object.`);
      return;
    }

    const r = item as Record<string, unknown>;
    const originName = typeof r.originName === 'string' ? r.originName.trim() : '';
    const destinationName = typeof r.destinationName === 'string' ? r.destinationName.trim() : '';
    const boardingLandmark = typeof r.boardingLandmark === 'string' ? r.boardingLandmark.trim() : '';
    const alightingLandmark = typeof r.alightingLandmark === 'string' ? r.alightingLandmark.trim() : '';
    const mode = r.mode as PublicTransportMode;

    if (!originName || !destinationName || !boardingLandmark || !alightingLandmark) {
      rejectedCount++;
      errors.push(`Row ${idx + 1}: missing required origin, destination, or landmark fields.`);
      return;
    }

    if (!VALID_MODES.includes(mode)) {
      rejectedCount++;
      errors.push(`Row ${idx + 1}: unsupported transport mode "${String(r.mode)}".`);
      return;
    }

    const id =
      typeof r.id === 'string' && r.id.trim().length > 0
        ? r.id.trim()
        : `imp-${Date.now()}-${idx}`;
    const observedDate =
      typeof r.observedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.observedDate)
        ? r.observedDate
        : new Date().toISOString().slice(0, 10);
    const timePeriod = VALID_PERIODS.includes(r.timePeriod as (typeof VALID_PERIODS)[number])
      ? (r.timePeriod as 'morning' | 'afternoon' | 'evening')
      : 'morning';
    const evidenceType = VALID_EVIDENCE.includes(r.evidenceType as EvidenceType)
      ? (r.evidenceType as EvidenceType)
      : 'observed';

    // Imported records NEVER enter as 'approved' automatically — keep under review
    const rawStatus = r.status as VerificationStatus;
    const status: VerificationStatus =
      VALID_STATUSES.includes(rawStatus) && rawStatus !== 'approved'
        ? rawStatus
        : 'needs_verification';

    const sanitized: CommunityObservation = {
      id,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      originName: originName.slice(0, 100),
      destinationName: destinationName.slice(0, 100),
      originLocationId:
        typeof r.originLocationId === 'string' && r.originLocationId.trim()
          ? r.originLocationId.trim().slice(0, 80)
          : undefined,
      destinationLocationId:
        typeof r.destinationLocationId === 'string' && r.destinationLocationId.trim()
          ? r.destinationLocationId.trim().slice(0, 80)
          : undefined,
      fromStopId:
        typeof r.fromStopId === 'string' && r.fromStopId.trim()
          ? r.fromStopId.trim().slice(0, 80)
          : undefined,
      toStopId:
        typeof r.toStopId === 'string' && r.toStopId.trim()
          ? r.toStopId.trim().slice(0, 80)
          : undefined,
      mode,
      boardingLandmark: boardingLandmark.slice(0, 200),
      alightingLandmark: alightingLandmark.slice(0, 200),
      roadSide: typeof r.roadSide === 'string' ? r.roadSide.trim().slice(0, 200) : '',
      transferInstructions:
        typeof r.transferInstructions === 'string'
          ? r.transferInstructions.trim().slice(0, 300)
          : '',
      destinationCall:
        typeof r.destinationCall === 'string' ? r.destinationCall.trim().slice(0, 120) : '',
      handGestureDescription:
        typeof r.handGestureDescription === 'string'
          ? r.handGestureDescription.trim().slice(0, 200)
          : '',
      fareQuotedNgn:
        typeof r.fareQuotedNgn === 'number' && r.fareQuotedNgn >= 0 ? r.fareQuotedNgn : null,
      farePaidNgn:
        typeof r.farePaidNgn === 'number' && r.farePaidNgn >= 0 ? r.farePaidNgn : null,
      waitMinutes:
        typeof r.waitMinutes === 'number' && r.waitMinutes >= 0 ? r.waitMinutes : null,
      rideMinutes:
        typeof r.rideMinutes === 'number' && r.rideMinutes >= 0 ? r.rideMinutes : null,
      walkMinutes:
        typeof r.walkMinutes === 'number' && r.walkMinutes >= 0 ? r.walkMinutes : null,
      observedDate,
      timePeriod,
      evidenceType,
      accessibilityNotes:
        typeof r.accessibilityNotes === 'string' ? r.accessibilityNotes.trim().slice(0, 200) : '',
      additionalNotes:
        typeof r.additionalNotes === 'string' ? r.additionalNotes.trim().slice(0, 300) : '',
      status,
    };

    const fp = observationFingerprint(sanitized);
    if (existingIds.has(sanitized.id) || existingFingerprints.has(fp)) {
      skippedDuplicates++;
      return;
    }

    existingIds.add(sanitized.id);
    existingFingerprints.add(fp);
    validObservations.push(sanitized);
  });

  return {
    validObservations,
    skippedDuplicates,
    rejectedCount,
    errors,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function observationsToCsv(observations: CommunityObservation[]): string {
  const headers = [
    'id',
    'status',
    'originName',
    'destinationName',
    'mode',
    'boardingLandmark',
    'roadSide',
    'alightingLandmark',
    'destinationCall',
    'handGestureDescription',
    'transferInstructions',
    'fareQuotedNgn',
    'farePaidNgn',
    'waitMinutes',
    'rideMinutes',
    'walkMinutes',
    'observedDate',
    'timePeriod',
    'evidenceType',
    'accessibilityNotes',
    'additionalNotes',
    'reviewerNote',
  ];

  const lines = [headers.join(',')];
  for (const obs of observations) {
    lines.push(
      [
        obs.id,
        obs.status,
        obs.originName,
        obs.destinationName,
        obs.mode,
        obs.boardingLandmark,
        obs.roadSide,
        obs.alightingLandmark,
        obs.destinationCall,
        obs.handGestureDescription,
        obs.transferInstructions,
        obs.fareQuotedNgn,
        obs.farePaidNgn,
        obs.waitMinutes,
        obs.rideMinutes,
        obs.walkMinutes,
        obs.observedDate,
        obs.timePeriod,
        obs.evidenceType,
        obs.accessibilityNotes,
        obs.additionalNotes,
        obs.reviewerNote ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportFullLocalBackup(payload: {
  preferences: UserPreferences;
  savedJourneys: SavedJourneyRecord[];
  observations: CommunityObservation[];
  issues: IssueReport[];
}): string {
  return JSON.stringify(
    {
      schemaVersion: 'waka-3.0-local-backup',
      exportedAt: new Date().toISOString(),
      ...payload,
    },
    null,
    2
  );
}
