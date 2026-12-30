import type { PublicTransportMode, UserPreferences } from '../types/transport';

const PREFS_KEY = 'waka_v3_preferences';

export const DEFAULT_PREFERENCES: UserPreferences = {
  displayName: '',
  dataMode: 'demo',
  preferredModes: ['bus', 'shuttle', 'keke'],
  maxWalkMinutes: 15,
  favoriteLocationIds: ['garki-area-1', 'wuse-market'],
  reducedMotionOverride: false,
  theme: 'light',
};

const VALID_MODES: PublicTransportMode[] = ['bus', 'shuttle', 'keke'];

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const preferredModes = Array.isArray(parsed.preferredModes)
      ? parsed.preferredModes.filter((m): m is PublicTransportMode =>
          VALID_MODES.includes(m as PublicTransportMode)
        )
      : DEFAULT_PREFERENCES.preferredModes;

    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName.slice(0, 60) : '',
      dataMode: parsed.dataMode === 'verified' ? 'verified' : 'demo',
      preferredModes: preferredModes.length > 0 ? preferredModes : DEFAULT_PREFERENCES.preferredModes,
      maxWalkMinutes:
        typeof parsed.maxWalkMinutes === 'number' && parsed.maxWalkMinutes >= 5 && parsed.maxWalkMinutes <= 30
          ? parsed.maxWalkMinutes
          : DEFAULT_PREFERENCES.maxWalkMinutes,
      favoriteLocationIds: Array.isArray(parsed.favoriteLocationIds)
        ? parsed.favoriteLocationIds.filter((id): id is string => typeof id === 'string')
        : DEFAULT_PREFERENCES.favoriteLocationIds,
      reducedMotionOverride: Boolean(parsed.reducedMotionOverride),
      theme:
        parsed.theme === 'dark' || parsed.theme === 'system' || parsed.theme === 'light'
          ? parsed.theme
          : 'light',
      homeLocationId:
        typeof parsed.homeLocationId === 'string' && parsed.homeLocationId.trim()
          ? parsed.homeLocationId.trim().slice(0, 60)
          : undefined,
      workLocationId:
        typeof parsed.workLocationId === 'string' && parsed.workLocationId.trim()
          ? parsed.workLocationId.trim().slice(0, 60)
          : undefined,
      trustedContactName:
        typeof parsed.trustedContactName === 'string'
          ? parsed.trustedContactName.trim().slice(0, 60)
          : '',
      trustedContactPhone:
        typeof parsed.trustedContactPhone === 'string'
          ? parsed.trustedContactPhone.replace(/[^\d+]/g, '').slice(0, 20)
          : '',
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: UserPreferences): boolean {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

export function clearPreferences(): void {
  try {
    localStorage.removeItem(PREFS_KEY);
  } catch {
    // Ignore storage errors on clear
  }
}
