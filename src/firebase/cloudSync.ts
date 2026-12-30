import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  CommunityObservation,
  IssueReport,
  JourneyOption,
  SavedJourneyRecord,
  TripFeedback,
  UserPreferences,
  VerificationStatus,
} from '../types/transport';
import {
  db,
  handleFirestoreError,
  isPilotAdminUser,
  OperationType,
} from './firebase';

/* ---------- User Profile & Preferences (/users/{uid}) ---------- */

export async function saveCloudUserProfile(
  user: User,
  prefs: UserPreferences
): Promise<void> {
  if (!db) return;
  const path = `users/${user.uid}`;
  const payload: Record<string, unknown> = {
    uid: user.uid,
    displayName: (prefs.displayName || user.displayName || '').slice(0, 80),
    dataMode: prefs.dataMode,
    preferredModes: prefs.preferredModes.slice(0, 3),
    maxWalkMinutes: Math.min(30, Math.max(5, prefs.maxWalkMinutes)),
    favoriteLocationIds: prefs.favoriteLocationIds.slice(0, 30),
    reducedMotionOverride: Boolean(prefs.reducedMotionOverride),
    theme: prefs.theme ?? 'light',
    updatedAt: new Date().toISOString(),
  };
  if (user.email) payload.email = user.email.slice(0, 320);
  if (user.photoURL && /^https?:\/\//.test(user.photoURL)) {
    payload.photoURL = user.photoURL.slice(0, 2048);
  }
  try {
    await setDoc(doc(db, 'users', user.uid), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeCloudUserProfile(
  user: User,
  onProfile: (prefs: Partial<UserPreferences>) => void,
  onError: (msg: string) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = `users/${user.uid}`;
  return onSnapshot(
    doc(db, 'users', user.uid),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onProfile({
        displayName: typeof d.displayName === 'string' ? d.displayName : undefined,
        dataMode: d.dataMode === 'verified' ? 'verified' : 'demo',
        preferredModes: Array.isArray(d.preferredModes) ? d.preferredModes : undefined,
        maxWalkMinutes: typeof d.maxWalkMinutes === 'number' ? d.maxWalkMinutes : undefined,
        favoriteLocationIds: Array.isArray(d.favoriteLocationIds)
          ? d.favoriteLocationIds
          : undefined,
        reducedMotionOverride:
          typeof d.reducedMotionOverride === 'boolean' ? d.reducedMotionOverride : undefined,
        theme:
          d.theme === 'dark' || d.theme === 'light' || d.theme === 'system'
            ? d.theme
            : undefined,
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}

/* ---------- Saved Journeys (/savedJourneys/{docId}) ---------- */

export async function saveCloudJourney(
  user: User,
  record: SavedJourneyRecord
): Promise<void> {
  if (!db) return;
  const path = `savedJourneys/${record.id}`;
  const journeyJson = JSON.stringify(record.journey);
  if (journeyJson.length > 49500) return;
  const payload: Record<string, unknown> = {
    id: record.id.slice(0, 120),
    ownerId: user.uid,
    savedAt: record.savedAt.slice(0, 40),
    originId: record.journey.origin.id.slice(0, 80),
    destinationId: record.journey.destination.id.slice(0, 80),
    journeyJson,
  };
  if (record.label) payload.label = record.label.slice(0, 120);
  try {
    await setDoc(doc(db, 'savedJourneys', record.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudJourney(id: string): Promise<void> {
  if (!db) return;
  const path = `savedJourneys/${id}`;
  try {
    await deleteDoc(doc(db, 'savedJourneys', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeCloudSavedJourneys(
  user: User,
  onData: (records: SavedJourneyRecord[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  if (!db) return () => {};
  const q = query(collection(db, 'savedJourneys'), where('ownerId', '==', user.uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: SavedJourneyRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        try {
          const journey = JSON.parse(String(d.journeyJson)) as JourneyOption;
          list.push({
            id: String(d.id ?? docSnap.id),
            savedAt: String(d.savedAt ?? new Date().toISOString()),
            label: typeof d.label === 'string' ? d.label : undefined,
            offlineSnapshot: true,
            journey,
          });
        } catch {
          // Skip malformed snapshots
        }
      });
      list.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'savedJourneys');
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}

/* ---------- Community Observations (/observations/{obsId}) ---------- */

export async function saveCloudObservation(
  user: User,
  obs: CommunityObservation
): Promise<void> {
  if (!db) return;
  const path = `observations/${obs.id}`;
  const isAdmin = isPilotAdminUser(user);
  const safeStatus: VerificationStatus = isAdmin
    ? obs.status
    : obs.status === 'submitted_for_review'
      ? 'submitted_for_review'
      : 'draft';

  const payload: Record<string, unknown> = {
    id: obs.id.slice(0, 120),
    ownerId: user.uid,
    createdAt: obs.createdAt.slice(0, 40),
    updatedAt: obs.updatedAt.slice(0, 40),
    originName: obs.originName.slice(0, 100),
    destinationName: obs.destinationName.slice(0, 100),
    mode: obs.mode,
    boardingLandmark: obs.boardingLandmark.slice(0, 200),
    alightingLandmark: obs.alightingLandmark.slice(0, 200),
    roadSide: obs.roadSide.slice(0, 200),
    transferInstructions: obs.transferInstructions.slice(0, 300),
    destinationCall: obs.destinationCall.slice(0, 120),
    handGestureDescription: obs.handGestureDescription.slice(0, 200),
    fareQuotedNgn: obs.fareQuotedNgn,
    farePaidNgn: obs.farePaidNgn,
    waitMinutes: obs.waitMinutes,
    rideMinutes: obs.rideMinutes,
    walkMinutes: obs.walkMinutes,
    observedDate: obs.observedDate.slice(0, 20),
    timePeriod: obs.timePeriod,
    evidenceType: obs.evidenceType,
    accessibilityNotes: obs.accessibilityNotes.slice(0, 300),
    additionalNotes: obs.additionalNotes.slice(0, 500),
    status: safeStatus,
  };
  if (obs.originLocationId) payload.originLocationId = obs.originLocationId.slice(0, 80);
  if (obs.destinationLocationId) payload.destinationLocationId = obs.destinationLocationId.slice(0, 80);
  if (obs.fromStopId) payload.fromStopId = obs.fromStopId.slice(0, 80);
  if (obs.toStopId) payload.toStopId = obs.toStopId.slice(0, 80);
  if (isAdmin && obs.reviewerNote) payload.reviewerNote = obs.reviewerNote.slice(0, 300);

  try {
    await setDoc(doc(db, 'observations', obs.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudObservation(id: string): Promise<void> {
  if (!db) return;
  const path = `observations/${id}`;
  try {
    await deleteDoc(doc(db, 'observations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeCloudObservations(
  user: User,
  onData: (obs: CommunityObservation[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  if (!db) return () => {};
  const isAdmin = isPilotAdminUser(user);

  const mapDoc = (d: Record<string, unknown>, id: string): CommunityObservation => ({
    id: String(d.id ?? id),
    createdAt: String(d.createdAt ?? ''),
    updatedAt: String(d.updatedAt ?? ''),
    originName: String(d.originName ?? ''),
    destinationName: String(d.destinationName ?? ''),
    originLocationId: typeof d.originLocationId === 'string' ? d.originLocationId : undefined,
    destinationLocationId:
      typeof d.destinationLocationId === 'string' ? d.destinationLocationId : undefined,
    fromStopId: typeof d.fromStopId === 'string' ? d.fromStopId : undefined,
    toStopId: typeof d.toStopId === 'string' ? d.toStopId : undefined,
    mode: (d.mode as CommunityObservation['mode']) ?? 'bus',
    boardingLandmark: String(d.boardingLandmark ?? ''),
    alightingLandmark: String(d.alightingLandmark ?? ''),
    roadSide: String(d.roadSide ?? ''),
    transferInstructions: String(d.transferInstructions ?? ''),
    destinationCall: String(d.destinationCall ?? ''),
    handGestureDescription: String(d.handGestureDescription ?? ''),
    fareQuotedNgn: typeof d.fareQuotedNgn === 'number' ? d.fareQuotedNgn : null,
    farePaidNgn: typeof d.farePaidNgn === 'number' ? d.farePaidNgn : null,
    waitMinutes: typeof d.waitMinutes === 'number' ? d.waitMinutes : null,
    rideMinutes: typeof d.rideMinutes === 'number' ? d.rideMinutes : null,
    walkMinutes: typeof d.walkMinutes === 'number' ? d.walkMinutes : null,
    observedDate: String(d.observedDate ?? ''),
    timePeriod: (d.timePeriod as CommunityObservation['timePeriod']) ?? 'morning',
    evidenceType: (d.evidenceType as CommunityObservation['evidenceType']) ?? 'observed',
    accessibilityNotes: String(d.accessibilityNotes ?? ''),
    additionalNotes: String(d.additionalNotes ?? ''),
    status: (d.status as VerificationStatus) ?? 'draft',
    reviewerNote: typeof d.reviewerNote === 'string' ? d.reviewerNote : undefined,
  });

  if (isAdmin) {
    return onSnapshot(
      collection(db, 'observations'),
      (snap) => {
        const list = snap.docs
          .map((ds) => mapDoc(ds.data(), ds.id))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        onData(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'observations');
        } catch (e) {
          onError(e instanceof Error ? e.message : String(e));
        }
      }
    );
  }

  // Non-admin: align queries strictly with firestore.rules (own docs + approved docs)
  let ownDocs: CommunityObservation[] = [];
  let approvedDocs: CommunityObservation[] = [];
  const emit = () => {
    const byId = new Map<string, CommunityObservation>();
    for (const o of approvedDocs) byId.set(o.id, o);
    for (const o of ownDocs) byId.set(o.id, o);
    onData(Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  };

  const unsubOwn = onSnapshot(
    query(collection(db, 'observations'), where('ownerId', '==', user.uid)),
    (snap) => {
      ownDocs = snap.docs.map((ds) => mapDoc(ds.data(), ds.id));
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'observations');
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  const unsubApproved = onSnapshot(
    query(collection(db, 'observations'), where('status', '==', 'approved')),
    (snap) => {
      approvedDocs = snap.docs.map((ds) => mapDoc(ds.data(), ds.id));
      emit();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'observations');
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    }
  );

  return () => {
    unsubOwn();
    unsubApproved();
  };
}

/* ---------- Issue Reports & Trip Feedback ---------- */

export async function saveCloudIssue(user: User, report: IssueReport): Promise<void> {
  if (!db) return;
  const path = `issues/${report.id}`;
  const payload: Record<string, unknown> = {
    id: report.id.slice(0, 120),
    ownerId: user.uid,
    createdAt: report.createdAt.slice(0, 40),
    category: report.category,
    corridorOrStop: report.corridorOrStop.slice(0, 120),
    details: report.details.slice(0, 600),
    status: isPilotAdminUser(user) ? report.status : 'submitted_for_review',
  };
  if (report.journeyId) payload.journeyId = report.journeyId.slice(0, 120);
  try {
    await setDoc(doc(db, 'issues', report.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudTripFeedback(
  user: User,
  fb: TripFeedback
): Promise<void> {
  if (!db) return;
  const path = `tripFeedback/${fb.id}`;
  const payload: Record<string, unknown> = {
    id: fb.id.slice(0, 120),
    ownerId: user.uid,
    createdAt: fb.createdAt.slice(0, 40),
    corridor: fb.corridor.slice(0, 160),
    journeySignature: fb.journeySignature.slice(0, 200),
    dataMode: fb.dataMode,
    reachedDestination: fb.reachedDestination,
    stepClarity: fb.stepClarity,
    fareAccuracy: fb.fareAccuracy,
    actualFarePaidNgn: fb.actualFarePaidNgn,
    comment: fb.comment.slice(0, 400),
  };
  try {
    await setDoc(doc(db, 'tripFeedback', fb.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/* ---------- Live Commuter Pulse (/corridorAlerts/{alertId}) ---------- */

export async function postCloudCorridorAlert(
  user: User,
  alert: import('../types/transport').CorridorAlert
): Promise<void> {
  if (!db) return;
  const path = `corridorAlerts/${alert.id}`;
  const payload = {
    id: alert.id.slice(0, 120),
    ownerId: user.uid,
    corridorKey: alert.corridorKey.slice(0, 160),
    originId: alert.originId.slice(0, 80),
    destinationId: alert.destinationId.slice(0, 80),
    corridorLabel: alert.corridorLabel.slice(0, 160),
    category: alert.category,
    note: alert.note.slice(0, 180),
    reporterLabel: alert.reporterLabel.slice(0, 40),
    createdAt: alert.createdAt.slice(0, 40),
    expiresAtMs: alert.expiresAtMs,
  };
  try {
    await setDoc(doc(db, 'corridorAlerts', alert.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudCorridorAlert(id: string): Promise<void> {
  if (!db) return;
  const path = `corridorAlerts/${id}`;
  try {
    await deleteDoc(doc(db, 'corridorAlerts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeCloudCorridorAlerts(
  onData: (alerts: import('../types/transport').CorridorAlert[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, 'corridorAlerts'),
    (snap) => {
      const now = Date.now();
      const active: import('../types/transport').CorridorAlert[] = [];
      snap.forEach((ds) => {
        const d = ds.data();
        const expiresAtMs = typeof d.expiresAtMs === 'number' ? d.expiresAtMs : 0;
        if (expiresAtMs <= now) return; // Automatically drop expired >2h alerts
        active.push({
          id: String(d.id ?? ds.id),
          ownerId: String(d.ownerId ?? ''),
          corridorKey: String(d.corridorKey ?? ''),
          originId: String(d.originId ?? ''),
          destinationId: String(d.destinationId ?? ''),
          corridorLabel: String(d.corridorLabel ?? ''),
          category: d.category as import('../types/transport').CorridorAlertCategory,
          note: String(d.note ?? ''),
          reporterLabel: String(d.reporterLabel ?? 'Commuter'),
          createdAt: String(d.createdAt ?? ''),
          expiresAtMs,
        });
      });
      active.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(active);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'corridorAlerts');
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}

/* ---------- Anonymous Guest Pilot Intake (/guestSubmissions/{subId}) ---------- */

export async function submitGuestCloudObservation(obs: CommunityObservation): Promise<boolean> {
  if (!db) return false;
  const subId = (obs.id.startsWith('guest-') ? obs.id : `guest-${obs.id}`).slice(0, 120);
  const createdIso = obs.createdAt.slice(0, 40);
  const payload: Record<string, unknown> = {
    id: subId,
    source: 'guest_pilot',
    createdAt: createdIso,
    updatedAt: createdIso,
    serverCreatedAt: serverTimestamp(),
    originName: obs.originName.slice(0, 100),
    destinationName: obs.destinationName.slice(0, 100),
    mode: obs.mode,
    boardingLandmark: obs.boardingLandmark.slice(0, 200),
    alightingLandmark: obs.alightingLandmark.slice(0, 200),
    roadSide: obs.roadSide.slice(0, 200),
    transferInstructions: obs.transferInstructions.slice(0, 300),
    destinationCall: obs.destinationCall.slice(0, 120),
    handGestureDescription: obs.handGestureDescription.slice(0, 200),
    fareQuotedNgn: obs.fareQuotedNgn,
    farePaidNgn: obs.farePaidNgn,
    waitMinutes: obs.waitMinutes,
    rideMinutes: obs.rideMinutes,
    walkMinutes: obs.walkMinutes,
    observedDate: obs.observedDate.slice(0, 20),
    timePeriod: obs.timePeriod,
    evidenceType: obs.evidenceType,
    accessibilityNotes: obs.accessibilityNotes.slice(0, 300),
    additionalNotes: obs.additionalNotes.slice(0, 500),
    status: 'submitted_for_review',
  };
  if (obs.originLocationId) payload.originLocationId = obs.originLocationId.slice(0, 80);
  if (obs.destinationLocationId) payload.destinationLocationId = obs.destinationLocationId.slice(0, 80);
  if (obs.fromStopId) payload.fromStopId = obs.fromStopId.slice(0, 80);
  if (obs.toStopId) payload.toStopId = obs.toStopId.slice(0, 80);

  try {
    await setDoc(doc(db, 'guestSubmissions', subId), payload);
    return true;
  } catch {
    // Offline or blocked — local IndexedDB draft is already safely saved
    return false;
  }
}

export function subscribeGuestSubmissions(
  user: User,
  onData: (obs: CommunityObservation[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  if (!db || !isPilotAdminUser(user)) return () => {};
  return onSnapshot(
    collection(db, 'guestSubmissions'),
    (snap) => {
      const list: CommunityObservation[] = snap.docs.map((ds) => {
        const d = ds.data();
        return {
          id: String(d.id ?? ds.id),
          createdAt: String(d.createdAt ?? ''),
          updatedAt: String(d.updatedAt ?? ''),
          originName: String(d.originName ?? ''),
          destinationName: String(d.destinationName ?? ''),
          originLocationId: typeof d.originLocationId === 'string' ? d.originLocationId : undefined,
          destinationLocationId:
            typeof d.destinationLocationId === 'string' ? d.destinationLocationId : undefined,
          fromStopId: typeof d.fromStopId === 'string' ? d.fromStopId : undefined,
          toStopId: typeof d.toStopId === 'string' ? d.toStopId : undefined,
          mode: (d.mode as CommunityObservation['mode']) ?? 'bus',
          boardingLandmark: String(d.boardingLandmark ?? ''),
          alightingLandmark: String(d.alightingLandmark ?? ''),
          roadSide: String(d.roadSide ?? ''),
          transferInstructions: String(d.transferInstructions ?? ''),
          destinationCall: String(d.destinationCall ?? ''),
          handGestureDescription: String(d.handGestureDescription ?? ''),
          fareQuotedNgn: typeof d.fareQuotedNgn === 'number' ? d.fareQuotedNgn : null,
          farePaidNgn: typeof d.farePaidNgn === 'number' ? d.farePaidNgn : null,
          waitMinutes: typeof d.waitMinutes === 'number' ? d.waitMinutes : null,
          rideMinutes: typeof d.rideMinutes === 'number' ? d.rideMinutes : null,
          walkMinutes: typeof d.walkMinutes === 'number' ? d.walkMinutes : null,
          observedDate: String(d.observedDate ?? ''),
          timePeriod: (d.timePeriod as CommunityObservation['timePeriod']) ?? 'morning',
          evidenceType: (d.evidenceType as CommunityObservation['evidenceType']) ?? 'observed',
          accessibilityNotes: String(d.accessibilityNotes ?? ''),
          additionalNotes: String(d.additionalNotes ?? ''),
          status: 'submitted_for_review',
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'guestSubmissions');
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    }
  );
}

export async function deleteGuestSubmission(id: string): Promise<void> {
  if (!db) return;
  const path = `guestSubmissions/${id}`;
  try {
    await deleteDoc(doc(db, 'guestSubmissions', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

