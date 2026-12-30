import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  promoteApprovedObservations,
  type PromotionBlocker,
} from '../engine/verifiedPromotion';
import {
  deleteCloudCorridorAlert,
  deleteCloudJourney,
  deleteCloudObservation,
  deleteGuestSubmission,
  postCloudCorridorAlert,
  saveCloudIssue,
  saveCloudJourney,
  saveCloudObservation,
  saveCloudTripFeedback,
  saveCloudUserProfile,
  submitGuestCloudObservation,
  subscribeCloudCorridorAlerts,
  subscribeCloudObservations,
  subscribeCloudSavedJourneys,
  subscribeCloudUserProfile,
  subscribeGuestSubmissions,
} from '../firebase/cloudSync';
import {
  auth,
  isEmbeddedWebview,
  isPilotAdminUser,
  signInWithGooglePopup,
  signOutFirebase,
} from '../firebase/firebase';
import type {
  ActiveGuidedTrip,
  CommunityObservation,
  CorridorAlert,
  CorridorAlertCategory,
  DataMode,
  DeparturePeriod,
  IssueReport,
  JourneyOption,
  PilotEvent,
  PilotEventType,
  RecentSearchRecord,
  RouteSegment,
  SavedJourneyRecord,
  TripFeedback,
  UserPreferences,
  VerificationStatus,
} from '../types/transport';
import { localRepository } from './indexedDbRepository';
import {
  clearPreferences,
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from './preferences';
import type { WakaRepository } from './repository';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface WakaContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  needsStandaloneBrowser: boolean;
  isPilotAdmin: boolean;
  cloudSyncStatus: CloudSyncStatus;
  signInWithGoogle: () => Promise<boolean>;
  signOut: () => Promise<void>;
  dismissAuthError: () => void;

  corridorAlerts: CorridorAlert[];
  postCorridorAlert: (input: {
    originId: string;
    destinationId: string;
    corridorLabel: string;
    category: CorridorAlertCategory;
    note: string;
  }) => Promise<boolean>;
  deleteCorridorAlert: (id: string) => Promise<void>;

  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  setDataMode: (mode: DataMode) => void;
  toggleFavoriteLocation: (locationId: string) => void;

  savedJourneys: SavedJourneyRecord[];
  saveJourneyOffline: (journey: JourneyOption, label?: string) => Promise<boolean>;
  removeSavedJourney: (id: string) => Promise<void>;
  isJourneySaved: (signature: string) => SavedJourneyRecord | undefined;

  recentSearches: RecentSearchRecord[];
  recordSearch: (originId: string, destinationId: string, period: DeparturePeriod) => Promise<void>;
  clearRecents: () => Promise<void>;

  observations: CommunityObservation[];
  guestSubmissions: CommunityObservation[];
  saveObservation: (obs: CommunityObservation) => Promise<boolean>;
  promoteGuestSubmission: (obs: CommunityObservation) => Promise<void>;
  dismissGuestSubmission: (id: string) => Promise<void>;
  setObservationStatus: (
    id: string,
    status: VerificationStatus,
    reviewerNote?: string
  ) => Promise<void>;
  deleteObservation: (id: string) => Promise<void>;

  /** Segments promoted from locally approved, stop-linked field observations */
  promotedVerifiedSegments: RouteSegment[];
  promotionBlockers: PromotionBlocker[];

  issues: IssueReport[];
  submitIssueReport: (report: Omit<IssueReport, 'id' | 'createdAt' | 'status'>) => Promise<boolean>;
  setIssueStatus: (id: string, status: VerificationStatus) => Promise<void>;

  pilotEvents: PilotEvent[];
  logPilotEvent: (
    type: PilotEventType,
    data?: Omit<PilotEvent, 'id' | 'type' | 'timestamp'>
  ) => Promise<void>;
  tripFeedback: TripFeedback[];
  submitTripFeedback: (
    fb: Omit<TripFeedback, 'id' | 'createdAt'>
  ) => Promise<boolean>;

  activeGuidedTrip: ActiveGuidedTrip | null;
  startGuidedTrip: (journey: JourneyOption) => Promise<void>;
  updateGuidedTripStep: (stepIndex: number, markCompleted?: number) => Promise<void>;
  exitGuidedTrip: (clearPersisted?: boolean) => Promise<void>;

  clearAllLocalData: () => Promise<void>;

  isOnline: boolean;
  storageError: string | null;
  dismissStorageError: () => void;
  hydrated: boolean;
}

const WakaContext = createContext<WakaContextValue | null>(null);

export const WakaProvider: React.FC<{
  children: React.ReactNode;
  repository?: WakaRepository;
}> = ({ children, repository = localRepository }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(auth));
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsStandaloneBrowser, setNeedsStandaloneBrowser] = useState<boolean>(() =>
    isEmbeddedWebview()
  );
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('local');
  const [corridorAlerts, setCorridorAlerts] = useState<CorridorAlert[]>([]);

  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [savedJourneys, setSavedJourneys] = useState<SavedJourneyRecord[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearchRecord[]>([]);
  const [observations, setObservations] = useState<CommunityObservation[]>([]);
  const [guestSubmissions, setGuestSubmissions] = useState<CommunityObservation[]>([]);
  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [pilotEvents, setPilotEvents] = useState<PilotEvent[]>([]);
  const [tripFeedback, setTripFeedback] = useState<TripFeedback[]>([]);
  const [activeGuidedTrip, setActiveGuidedTrip] = useState<ActiveGuidedTrip | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [storageError, setStorageError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const isPilotAdmin = useMemo(() => isPilotAdminUser(user), [user]);

  const promotion = useMemo(() => promoteApprovedObservations(observations), [observations]);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.reducedMotionOverride) {
      root.setAttribute('data-reduced-motion', 'true');
    } else {
      root.removeAttribute('data-reduced-motion');
    }
    const theme = preferences.theme ?? 'light';
    const resolvedTheme =
      theme === 'system'
        ? typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : theme;
    root.setAttribute('data-theme', resolvedTheme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#0A0F0D' : '#082A23');
    }
  }, [preferences.reducedMotionOverride, preferences.theme]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [saved, recents, obs, iss, events, feedback, guided] = await Promise.all([
          repository.listSavedJourneys(),
          repository.listRecentSearches(),
          repository.listObservations(),
          repository.listIssueReports(),
          repository.listPilotEvents(),
          repository.listTripFeedback(),
          repository.getActiveGuidedTrip(),
        ]);
        if (!active) return;
        setSavedJourneys(saved);
        setRecentSearches(recents);
        setObservations(obs);
        setIssues(iss);
        setPilotEvents(events);
        setTripFeedback(feedback);
        setActiveGuidedTrip(guided);
      } catch {
        if (!active) return;
        setStorageError(
          'Local storage could not be loaded on this device. You can still plan routes, but saved trips may not persist.'
        );
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [repository]);

  // Firebase Auth state + scoped Firestore real-time subscriptions
  useEffect(() => {
    if (!auth) {
      setAuthLoading(false);
      return;
    }
    let unsubProfile: (() => void) | null = null;
    let unsubSaved: (() => void) | null = null;
    let unsubObs: (() => void) | null = null;
    let unsubAlerts: (() => void) | null = null;
    let unsubGuestSubs: (() => void) | null = null;

    const cleanupSubs = () => {
      unsubProfile?.();
      unsubSaved?.();
      unsubObs?.();
      unsubAlerts?.();
      unsubGuestSubs?.();
      unsubProfile = null;
      unsubSaved = null;
      unsubObs = null;
      unsubAlerts = null;
      unsubGuestSubs = null;
    };

    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      cleanupSubs();
      setUser(nextUser);
      setAuthLoading(false);

      if (!nextUser) {
        setCloudSyncStatus('local');
        setCorridorAlerts([]);
        setGuestSubmissions([]);
        return;
      }

      setCloudSyncStatus('syncing');
      const onErr = (msg: string) => {
        setCloudSyncStatus('error');
        setStorageError(`Cloud sync error: ${msg}`);
      };

      // Seed profile displayName from Google if unset locally
      if (nextUser.displayName) {
        setPreferences((prev) => {
          if (prev.displayName) return prev;
          const next = { ...prev, displayName: nextUser.displayName!.slice(0, 60) };
          savePreferences(next);
          void saveCloudUserProfile(nextUser, next).catch(() => {});
          return next;
        });
      }

      unsubProfile = subscribeCloudUserProfile(
        nextUser,
        (cloudPrefs) => {
          setPreferences((prev) => {
            const merged: UserPreferences = {
              ...prev,
              ...(cloudPrefs.displayName !== undefined ? { displayName: cloudPrefs.displayName } : {}),
              ...(cloudPrefs.dataMode !== undefined ? { dataMode: cloudPrefs.dataMode } : {}),
              ...(cloudPrefs.preferredModes !== undefined
                ? { preferredModes: cloudPrefs.preferredModes }
                : {}),
              ...(cloudPrefs.maxWalkMinutes !== undefined
                ? { maxWalkMinutes: cloudPrefs.maxWalkMinutes }
                : {}),
              ...(cloudPrefs.favoriteLocationIds !== undefined
                ? { favoriteLocationIds: cloudPrefs.favoriteLocationIds }
                : {}),
              ...(cloudPrefs.reducedMotionOverride !== undefined
                ? { reducedMotionOverride: cloudPrefs.reducedMotionOverride }
                : {}),
              ...(cloudPrefs.theme !== undefined ? { theme: cloudPrefs.theme } : {}),
            };
            savePreferences(merged);
            return merged;
          });
          setCloudSyncStatus('synced');
        },
        onErr
      );

      unsubSaved = subscribeCloudSavedJourneys(
        nextUser,
        (cloudSaved) => {
          setSavedJourneys((local) => {
            const byId = new Map<string, SavedJourneyRecord>();
            for (const item of local) byId.set(item.id, item);
            for (const item of cloudSaved) {
              byId.set(item.id, item);
              void repository.saveJourney(item).catch(() => {});
            }
            return Array.from(byId.values()).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
          });
          setCloudSyncStatus('synced');
        },
        onErr
      );

      unsubObs = subscribeCloudObservations(
        nextUser,
        (cloudObs) => {
          setObservations((local) => {
            const byId = new Map<string, CommunityObservation>();
            for (const o of local) byId.set(o.id, o);
            for (const o of cloudObs) {
              byId.set(o.id, o);
              void repository.upsertObservation(o).catch(() => {});
            }
            return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          });
          setCloudSyncStatus('synced');
        },
        onErr
      );

      unsubAlerts = subscribeCloudCorridorAlerts(
        (alerts) => {
          setCorridorAlerts(alerts);
        },
        onErr
      );

      if (isPilotAdminUser(nextUser)) {
        unsubGuestSubs = subscribeGuestSubmissions(
          nextUser,
          (subs) => setGuestSubmissions(subs),
          onErr
        );
      }
    });

    return () => {
      cleanupSubs();
      unsubAuth();
    };
  }, [repository]);

  const postCorridorAlert = useCallback(
    async (input: {
      originId: string;
      destinationId: string;
      corridorLabel: string;
      category: CorridorAlertCategory;
      note: string;
    }): Promise<boolean> => {
      if (!user) return false;
      const now = Date.now();
      const firstName =
        (preferences.displayName || user.displayName || 'Commuter').trim().split(/\s+/)[0] ||
        'Commuter';
      const alert: CorridorAlert = {
        id: `alert-${now}-${Math.random().toString(36).slice(2, 6)}`,
        ownerId: user.uid,
        corridorKey: `${input.originId}->${input.destinationId}`,
        originId: input.originId,
        destinationId: input.destinationId,
        corridorLabel: input.corridorLabel,
        category: input.category,
        note: input.note.slice(0, 180),
        reporterLabel: firstName.slice(0, 40),
        createdAt: new Date(now).toISOString(),
        expiresAtMs: now + 2 * 60 * 60 * 1000,
      };
      try {
        await postCloudCorridorAlert(user, alert);
        return true;
      } catch {
        setStorageError('Could not post Live Commuter Pulse alert.');
        return false;
      }
    },
    [user, preferences.displayName]
  );

  const deleteCorridorAlert = useCallback(async (id: string) => {
    try {
      await deleteCloudCorridorAlert(id);
      setCorridorAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch {
      setStorageError('Could not remove corridor alert.');
    }
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    const result = await signInWithGooglePopup();
    if (result.needsStandaloneBrowser) {
      setNeedsStandaloneBrowser(true);
    }
    if (result.error) {
      setAuthError(result.error);
      return false;
    }
    if (result.user) {
      void saveCloudUserProfile(result.user, preferences).catch(() => {});
      return true;
    }
    return false;
  }, [preferences]);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await signOutFirebase();
    setCloudSyncStatus('local');
  }, []);

  const dismissAuthError = useCallback(() => setAuthError(null), []);

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        const ok = savePreferences(next);
        if (!ok) {
          setStorageError('Preferences could not be saved in browser storage.');
        }
        if (user) {
          void saveCloudUserProfile(user, next).catch(() => {});
        }
        return next;
      });
    },
    [user]
  );

  const setDataMode = useCallback(
    (mode: DataMode) => updatePreferences({ dataMode: mode }),
    [updatePreferences]
  );

  const toggleFavoriteLocation = useCallback(
    (locationId: string) => {
      setPreferences((prev) => {
        const exists = prev.favoriteLocationIds.includes(locationId);
        const favoriteLocationIds = exists
          ? prev.favoriteLocationIds.filter((id) => id !== locationId)
          : [...prev.favoriteLocationIds, locationId];
        const next = { ...prev, favoriteLocationIds };
        savePreferences(next);
        if (user) {
          void saveCloudUserProfile(user, next).catch(() => {});
        }
        return next;
      });
    },
    [user]
  );

  const saveJourneyOffline = useCallback(
    async (journey: JourneyOption, label?: string): Promise<boolean> => {
      const existing = savedJourneys.find((s) => s.journey.signature === journey.signature);
      const record: SavedJourneyRecord = {
        id: existing?.id ?? `saved-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        savedAt: new Date().toISOString(),
        journey,
        offlineSnapshot: true,
        label,
      };
      try {
        await repository.saveJourney(record);
        const updated = await repository.listSavedJourneys();
        setSavedJourneys(updated);
        if (user) {
          void saveCloudJourney(user, record).catch(() => {});
        }
        return true;
      } catch {
        setStorageError('Could not save this journey to device storage. Check available space.');
        return false;
      }
    },
    [repository, savedJourneys, user]
  );

  const removeSavedJourney = useCallback(
    async (id: string) => {
      try {
        await repository.deleteSavedJourney(id);
        setSavedJourneys((prev) => prev.filter((s) => s.id !== id));
        if (user) {
          void deleteCloudJourney(id).catch(() => {});
        }
      } catch {
        setStorageError('Could not remove saved journey from device storage.');
      }
    },
    [repository, user]
  );

  const isJourneySaved = useCallback(
    (signature: string) => savedJourneys.find((s) => s.journey.signature === signature),
    [savedJourneys]
  );

  const recordSearch = useCallback(
    async (originId: string, destinationId: string, period: DeparturePeriod) => {
      if (!originId || !destinationId || originId === destinationId) return;
      const rec: RecentSearchRecord = {
        id: `recent-${Date.now()}`,
        originId,
        destinationId,
        period,
        searchedAt: new Date().toISOString(),
      };
      try {
        await repository.addRecentSearch(rec);
        const updated = await repository.listRecentSearches();
        setRecentSearches(updated);
      } catch {
        // Non-critical if recent search history fails
      }
    },
    [repository]
  );

  const clearRecents = useCallback(async () => {
    try {
      await repository.clearRecentSearches();
      setRecentSearches([]);
    } catch {
      setStorageError('Could not clear recent searches.');
    }
  }, [repository]);

  const saveObservation = useCallback(
    async (obs: CommunityObservation): Promise<boolean> => {
      try {
        await repository.upsertObservation(obs);
        const updated = await repository.listObservations();
        setObservations(updated);
        if (user) {
          void saveCloudObservation(user, obs).catch(() => {});
        } else if (isOnline) {
          void submitGuestCloudObservation(obs).catch(() => {});
        }
        return true;
      } catch {
        setStorageError('Could not store your field observation locally.');
        return false;
      }
    },
    [repository, user, isOnline]
  );

  const promoteGuestSubmission = useCallback(
    async (sub: CommunityObservation) => {
      if (!user || !isPilotAdmin) return;
      const now = new Date().toISOString();
      const approvedObs: CommunityObservation = {
        ...sub,
        id: `obs-approved-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: now,
        status: 'approved',
      };
      try {
        await repository.upsertObservation(approvedObs);
        const updated = await repository.listObservations();
        setObservations(updated);
        await saveCloudObservation(user, approvedObs);
        await deleteGuestSubmission(sub.id);
        setGuestSubmissions((prev) => prev.filter((g) => g.id !== sub.id));
      } catch {
        setStorageError('Could not promote guest submission.');
      }
    },
    [repository, user, isPilotAdmin]
  );

  const dismissGuestSubmission = useCallback(
    async (id: string) => {
      if (!user || !isPilotAdmin) return;
      try {
        await deleteGuestSubmission(id);
        setGuestSubmissions((prev) => prev.filter((g) => g.id !== id));
      } catch {
        setStorageError('Could not dismiss guest submission.');
      }
    },
    [user, isPilotAdmin]
  );

  const setObservationStatus = useCallback(
    async (id: string, status: VerificationStatus, reviewerNote?: string) => {
      try {
        await repository.updateObservationStatus(id, status, reviewerNote);
        const updated = await repository.listObservations();
        setObservations(updated);
        if (user) {
          const target = updated.find((o) => o.id === id);
          if (target) {
            void saveCloudObservation(user, target).catch(() => {});
          }
        }
      } catch {
        setStorageError('Could not update observation review status.');
      }
    },
    [repository, user]
  );

  const deleteObservation = useCallback(
    async (id: string) => {
      try {
        await repository.deleteObservation(id);
        setObservations((prev) => prev.filter((o) => o.id !== id));
        if (user) {
          void deleteCloudObservation(id).catch(() => {});
        }
      } catch {
        setStorageError('Could not delete observation.');
      }
    },
    [repository, user]
  );

  const submitIssueReport = useCallback(
    async (report: Omit<IssueReport, 'id' | 'createdAt' | 'status'>): Promise<boolean> => {
      const full: IssueReport = {
        ...report,
        id: `issue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        status: 'draft',
      };
      try {
        await repository.addIssueReport(full);
        const updated = await repository.listIssueReports();
        setIssues(updated);
        if (user) {
          void saveCloudIssue(user, full).catch(() => {});
        }
        return true;
      } catch {
        setStorageError('Could not save issue report on this device.');
        return false;
      }
    },
    [repository, user]
  );

  const setIssueStatus = useCallback(
    async (id: string, status: VerificationStatus) => {
      try {
        await repository.updateIssueStatus(id, status);
        const updated = await repository.listIssueReports();
        setIssues(updated);
      } catch {
        setStorageError('Could not update issue report status.');
      }
    },
    [repository]
  );

  const logPilotEvent = useCallback(
    async (
      type: PilotEventType,
      data?: Omit<PilotEvent, 'id' | 'type' | 'timestamp'>
    ) => {
      const event: PilotEvent = {
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        timestamp: new Date().toISOString(),
        ...data,
      };
      setPilotEvents((prev) => [event, ...prev].slice(0, 200));
      try {
        await repository.addPilotEvent(event);
      } catch {
        // Non-critical if telemetry write fails
      }
    },
    [repository]
  );

  const submitTripFeedback = useCallback(
    async (fb: Omit<TripFeedback, 'id' | 'createdAt'>): Promise<boolean> => {
      const full: TripFeedback = {
        ...fb,
        id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      try {
        await repository.addTripFeedback(full);
        const updated = await repository.listTripFeedback();
        setTripFeedback(updated);
        if (user) {
          void saveCloudTripFeedback(user, full).catch(() => {});
        }
        return true;
      } catch {
        setStorageError('Could not save trip feedback locally.');
        return false;
      }
    },
    [repository, user]
  );

  const startGuidedTrip = useCallback(
    async (journey: JourneyOption) => {
      const now = new Date().toISOString();
      const trip: ActiveGuidedTrip = {
        journey,
        currentStepIndex: 0,
        completedStepIndices: [],
        startedAt: now,
        updatedAt: now,
      };
      setActiveGuidedTrip(trip);
      void logPilotEvent('guided_started', {
        corridor: `${journey.origin.name} → ${journey.destination.name}`,
        dataMode: journey.dataset,
      });
      try {
        await repository.setActiveGuidedTrip(trip);
      } catch {
        setStorageError('Active journey could not be persisted for resume.');
      }
    },
    [repository, logPilotEvent]
  );

  const updateGuidedTripStep = useCallback(
    async (stepIndex: number, markCompleted?: number) => {
      setActiveGuidedTrip((prev) => {
        if (!prev) return null;
        const completed = new Set(prev.completedStepIndices);
        if (typeof markCompleted === 'number') {
          completed.add(markCompleted);
        }
        const next: ActiveGuidedTrip = {
          ...prev,
          currentStepIndex: Math.max(0, stepIndex),
          completedStepIndices: Array.from(completed).sort((a, b) => a - b),
          updatedAt: new Date().toISOString(),
        };
        void repository.setActiveGuidedTrip(next).catch(() => {
          setStorageError('Could not persist journey step progress.');
        });
        return next;
      });
    },
    [repository]
  );

  const exitGuidedTrip = useCallback(
    async (clearPersisted = false) => {
      if (clearPersisted) {
        setActiveGuidedTrip(null);
        try {
          await repository.setActiveGuidedTrip(null);
        } catch {
          // ignore
        }
      }
    },
    [repository]
  );

  const clearAllLocalData = useCallback(async () => {
    try {
      await repository.clearAllData();
      clearPreferences();
      setPreferences({ ...DEFAULT_PREFERENCES });
      setSavedJourneys([]);
      setRecentSearches([]);
      setObservations([]);
      setIssues([]);
      setPilotEvents([]);
      setTripFeedback([]);
      setActiveGuidedTrip(null);
    } catch {
      setStorageError('Failed to clear all local data.');
    }
  }, [repository]);

  const dismissStorageError = useCallback(() => setStorageError(null), []);

  const value = useMemo<WakaContextValue>(
    () => ({
      user,
      authLoading,
      authError,
      needsStandaloneBrowser,
      isPilotAdmin,
      cloudSyncStatus,
      signInWithGoogle,
      signOut,
      dismissAuthError,
      corridorAlerts,
      postCorridorAlert,
      deleteCorridorAlert,
      preferences,
      updatePreferences,
      setDataMode,
      toggleFavoriteLocation,
      savedJourneys,
      saveJourneyOffline,
      removeSavedJourney,
      isJourneySaved,
      recentSearches,
      recordSearch,
      clearRecents,
      observations,
      guestSubmissions,
      saveObservation,
      promoteGuestSubmission,
      dismissGuestSubmission,
      setObservationStatus,
      deleteObservation,
      promotedVerifiedSegments: promotion.segments,
      promotionBlockers: promotion.blockers,
      issues,
      submitIssueReport,
      setIssueStatus,
      pilotEvents,
      logPilotEvent,
      tripFeedback,
      submitTripFeedback,
      activeGuidedTrip,
      startGuidedTrip,
      updateGuidedTripStep,
      exitGuidedTrip,
      clearAllLocalData,
      isOnline,
      storageError,
      dismissStorageError,
      hydrated,
    }),
    [
      user,
      authLoading,
      authError,
      needsStandaloneBrowser,
      isPilotAdmin,
      cloudSyncStatus,
      signInWithGoogle,
      signOut,
      dismissAuthError,
      corridorAlerts,
      postCorridorAlert,
      deleteCorridorAlert,
      preferences,
      updatePreferences,
      setDataMode,
      toggleFavoriteLocation,
      savedJourneys,
      saveJourneyOffline,
      removeSavedJourney,
      isJourneySaved,
      recentSearches,
      recordSearch,
      clearRecents,
      observations,
      guestSubmissions,
      saveObservation,
      promoteGuestSubmission,
      dismissGuestSubmission,
      setObservationStatus,
      deleteObservation,
      promotion,
      issues,
      submitIssueReport,
      setIssueStatus,
      pilotEvents,
      logPilotEvent,
      tripFeedback,
      submitTripFeedback,
      activeGuidedTrip,
      startGuidedTrip,
      updateGuidedTripStep,
      exitGuidedTrip,
      clearAllLocalData,
      isOnline,
      storageError,
      dismissStorageError,
      hydrated,
    ]
  );

  return <WakaContext.Provider value={value}>{children}</WakaContext.Provider>;
};

export function useWaka(): WakaContextValue {
  const ctx = useContext(WakaContext);
  if (!ctx) throw new Error('useWaka must be used within WakaProvider');
  return ctx;
}
