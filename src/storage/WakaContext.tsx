import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  promoteApprovedObservations,
  type PromotionBlocker,
} from '../engine/verifiedPromotion';
import type {
  ActiveGuidedTrip,
  CommunityObservation,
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

interface WakaContextValue {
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
  saveObservation: (obs: CommunityObservation) => Promise<boolean>;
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
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [savedJourneys, setSavedJourneys] = useState<SavedJourneyRecord[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearchRecord[]>([]);
  const [observations, setObservations] = useState<CommunityObservation[]>([]);
  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [pilotEvents, setPilotEvents] = useState<PilotEvent[]>([]);
  const [tripFeedback, setTripFeedback] = useState<TripFeedback[]>([]);
  const [activeGuidedTrip, setActiveGuidedTrip] = useState<ActiveGuidedTrip | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [storageError, setStorageError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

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

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      const ok = savePreferences(next);
      if (!ok) {
        setStorageError('Preferences could not be saved in browser storage.');
      }
      return next;
    });
  }, []);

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
        return next;
      });
    },
    []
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
        return true;
      } catch {
        setStorageError('Could not save this journey to device storage. Check available space.');
        return false;
      }
    },
    [repository, savedJourneys]
  );

  const removeSavedJourney = useCallback(
    async (id: string) => {
      try {
        await repository.deleteSavedJourney(id);
        setSavedJourneys((prev) => prev.filter((s) => s.id !== id));
      } catch {
        setStorageError('Could not remove saved journey from device storage.');
      }
    },
    [repository]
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
        return true;
      } catch {
        setStorageError('Could not store your field observation locally.');
        return false;
      }
    },
    [repository]
  );

  const setObservationStatus = useCallback(
    async (id: string, status: VerificationStatus, reviewerNote?: string) => {
      try {
        await repository.updateObservationStatus(id, status, reviewerNote);
        const updated = await repository.listObservations();
        setObservations(updated);
      } catch {
        setStorageError('Could not update observation review status.');
      }
    },
    [repository]
  );

  const deleteObservation = useCallback(
    async (id: string) => {
      try {
        await repository.deleteObservation(id);
        setObservations((prev) => prev.filter((o) => o.id !== id));
      } catch {
        setStorageError('Could not delete observation.');
      }
    },
    [repository]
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
        return true;
      } catch {
        setStorageError('Could not save issue report on this device.');
        return false;
      }
    },
    [repository]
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
        return true;
      } catch {
        setStorageError('Could not save trip feedback locally.');
        return false;
      }
    },
    [repository]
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
      saveObservation,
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
      saveObservation,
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
