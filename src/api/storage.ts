import {
  createDefaultProfileStats,
  type DoctorProfileStats,
} from '../game/achievements';
import {
  clampSwipeThresholdPx,
  DEFAULT_SWIPE_THRESHOLD_PX,
} from '../game/gestures';
import type { ApiLogEntry, LeaderboardEntry, SessionRecord } from './contracts';

const memoryStore = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Fallback to memory store in restricted contexts
  }
  return memoryStore.get(key) ?? null;
}

function writeRaw(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch {
    // Fallback to memory store
  }
  memoryStore.set(key, value);
}

const KEYS = {
  SCORES: 'pillpop_clinic_scores_v1',
  LOGS: 'pillpop_clinic_api_logs_v1',
  SESSIONS: 'pillpop_clinic_sessions_v1',
  PREFS: 'pillpop_clinic_prefs_v1',
  PROFILE: 'pillpop_clinic_profile_v1',
};

const SEED_SCORES: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    sessionId: 'clinic-seed-1',
    playerName: 'Dr. Oomi',
    mode: 'classic',
    difficulty: 'normal',
    score: 2450,
    virusesCleared: 18,
    stageReached: 2,
    maxCombo: 3,
    won: true,
    recordedAt: '2026-10-15T10:30:00.000Z',
  },
  {
    id: 'seed-2',
    sessionId: 'clinic-seed-2',
    playerName: 'Nurse Pip',
    mode: 'timed',
    difficulty: 'fast',
    score: 3120,
    virusesCleared: 22,
    stageReached: 1,
    maxCombo: 4,
    won: true,
    recordedAt: '2026-10-16T14:20:00.000Z',
  },
  {
    id: 'seed-3',
    sessionId: 'clinic-seed-3',
    playerName: 'Sunny Bear',
    mode: 'infinite',
    difficulty: 'easy',
    score: 1840,
    virusesCleared: 14,
    stageReached: 1,
    maxCombo: 2,
    won: false,
    recordedAt: '2026-10-17T09:15:00.000Z',
  },
];

let scoresCache: LeaderboardEntry[] | null = null;
let logsCache: ApiLogEntry[] | null = null;
let sessionsCache: Record<string, SessionRecord> | null = null;
let profileStatsCache: DoctorProfileStats | null = null;
let pendingLogsFlush: number | null = null;
let pendingSessionsFlush: number | null = null;
let pendingProfileFlush: number | null = null;

function scheduleDeferredWrite(
  timerId: number | null,
  setTimer: (id: number | null) => void,
  key: string,
  getValue: () => unknown
) {
  if (typeof window === 'undefined') {
    writeRaw(key, JSON.stringify(getValue()));
    return;
  }
  if (timerId !== null) return;
  const id = window.setTimeout(() => {
    setTimer(null);
    writeRaw(key, JSON.stringify(getValue()));
  }, 400);
  setTimer(id);
}

export function loadScores(): LeaderboardEntry[] {
  if (scoresCache) return [...scoresCache];
  const raw = readRaw(KEYS.SCORES);
  if (!raw) {
    scoresCache = [...SEED_SCORES];
    writeRaw(KEYS.SCORES, JSON.stringify(scoresCache));
    return [...scoresCache];
  }
  try {
    const parsed = JSON.parse(raw);
    scoresCache = Array.isArray(parsed) ? parsed : [...SEED_SCORES];
    return [...scoresCache];
  } catch {
    scoresCache = [...SEED_SCORES];
    return [...scoresCache];
  }
}

export function saveScoreEntry(entry: LeaderboardEntry): LeaderboardEntry[] {
  const current = loadScores();
  const updated = [entry, ...current]
    .sort((a, b) => b.score - a.score)
    .slice(0, 40);
  scoresCache = updated;
  writeRaw(KEYS.SCORES, JSON.stringify(updated));
  return [...updated];
}

export function loadLogs(): ApiLogEntry[] {
  if (logsCache) return [...logsCache];
  const raw = readRaw(KEYS.LOGS);
  if (!raw) {
    logsCache = [];
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    logsCache = Array.isArray(parsed) ? parsed : [];
    return [...logsCache];
  } catch {
    logsCache = [];
    return [];
  }
}

export function appendLogEntry(entry: ApiLogEntry): ApiLogEntry[] {
  const current = loadLogs();
  const updated = [entry, ...current].slice(0, 80);
  logsCache = updated;
  scheduleDeferredWrite(
    pendingLogsFlush,
    (id) => {
      pendingLogsFlush = id;
    },
    KEYS.LOGS,
    () => logsCache ?? []
  );
  return [...updated];
}

export function clearLogEntries(): void {
  logsCache = [];
  if (pendingLogsFlush !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingLogsFlush);
    pendingLogsFlush = null;
  }
  writeRaw(KEYS.LOGS, JSON.stringify([]));
}

export function loadSessions(): Record<string, SessionRecord> {
  if (sessionsCache) return { ...sessionsCache };
  const raw = readRaw(KEYS.SESSIONS);
  if (!raw) {
    sessionsCache = {};
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    sessionsCache = parsed && typeof parsed === 'object' ? parsed : {};
    return { ...sessionsCache };
  } catch {
    sessionsCache = {};
    return {};
  }
}

export function saveSessionRecord(record: SessionRecord): void {
  const all = sessionsCache ?? loadSessions();
  all[record.sessionId] = record;
  // Cap persisted sessions to the 25 most recent so storage never bloats
  const entries = Object.entries(all);
  const trimmed =
    entries.length > 25
      ? Object.fromEntries(entries.slice(entries.length - 25))
      : all;
  sessionsCache = trimmed;
  scheduleDeferredWrite(
    pendingSessionsFlush,
    (id) => {
      pendingSessionsFlush = id;
    },
    KEYS.SESSIONS,
    () => sessionsCache ?? {}
  );
}

export function bumpSessionEventCount(sessionId: string): number {
  const all = sessionsCache ?? loadSessions();
  const existing = all[sessionId];
  const nextCount = (existing?.eventsCount ?? 0) + 1;
  if (existing) {
    all[sessionId] = { ...existing, eventsCount: nextCount };
    sessionsCache = all;
    scheduleDeferredWrite(
      pendingSessionsFlush,
      (id) => {
        pendingSessionsFlush = id;
      },
      KEYS.SESSIONS,
      () => sessionsCache ?? {}
    );
  }
  return nextCount;
}

export type MusicTrack = 'soft' | 'playful';

export interface UserPrefs {
  musicMuted: boolean;
  sfxMuted: boolean;
  musicTrack: MusicTrack;
  playerName: string;
  swipeThresholdPx?: number;
}

export function loadPrefs(): Required<UserPrefs> {
  const raw = readRaw(KEYS.PREFS);
  if (!raw) {
    return {
      musicMuted: false,
      sfxMuted: false,
      musicTrack: 'soft',
      playerName: 'Player 1',
      swipeThresholdPx: DEFAULT_SWIPE_THRESHOLD_PX,
    };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      musicMuted: Boolean(parsed.musicMuted),
      sfxMuted: Boolean(parsed.sfxMuted),
      musicTrack: parsed.musicTrack === 'playful' ? 'playful' : 'soft',
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName
          : 'Player 1',
      swipeThresholdPx:
        typeof parsed.swipeThresholdPx === 'number'
          ? clampSwipeThresholdPx(parsed.swipeThresholdPx)
          : DEFAULT_SWIPE_THRESHOLD_PX,
    };
  } catch {
    return {
      musicMuted: false,
      sfxMuted: false,
      musicTrack: 'soft',
      playerName: 'Player 1',
      swipeThresholdPx: DEFAULT_SWIPE_THRESHOLD_PX,
    };
  }
}

export function savePrefs(prefs: UserPrefs): void {
  writeRaw(
    KEYS.PREFS,
    JSON.stringify({
      ...prefs,
      swipeThresholdPx: clampSwipeThresholdPx(
        prefs.swipeThresholdPx ?? DEFAULT_SWIPE_THRESHOLD_PX
      ),
    })
  );
}

export function loadProfileStats(): DoctorProfileStats {
  if (profileStatsCache) {
    return {
      ...profileStatsCache,
      modesPlayed: [...profileStatsCache.modesPlayed],
      unlockedAchievements: { ...profileStatsCache.unlockedAchievements },
    };
  }
  const prefs = loadPrefs();
  const raw = readRaw(KEYS.PROFILE);
  if (!raw) {
    const fresh = createDefaultProfileStats(prefs.playerName);
    profileStatsCache = fresh;
    writeRaw(KEYS.PROFILE, JSON.stringify(fresh));
    return fresh;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DoctorProfileStats>;
    const defaults = createDefaultProfileStats(prefs.playerName);
    const hydrated: DoctorProfileStats = {
      ...defaults,
      ...parsed,
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 20)
          : prefs.playerName,
      modesPlayed: Array.isArray(parsed.modesPlayed) ? parsed.modesPlayed : [],
      unlockedAchievements:
        parsed.unlockedAchievements && typeof parsed.unlockedAchievements === 'object'
          ? parsed.unlockedAchievements
          : {},
    };
    profileStatsCache = hydrated;
    return hydrated;
  } catch {
    const fresh = createDefaultProfileStats(prefs.playerName);
    profileStatsCache = fresh;
    return fresh;
  }
}

export function saveProfileStats(stats: DoctorProfileStats, immediate = false): void {
  profileStatsCache = stats;
  if (immediate || typeof window === 'undefined') {
    if (pendingProfileFlush !== null && typeof window !== 'undefined') {
      window.clearTimeout(pendingProfileFlush);
      pendingProfileFlush = null;
    }
    writeRaw(KEYS.PROFILE, JSON.stringify(stats));
    return;
  }
  scheduleDeferredWrite(
    pendingProfileFlush,
    (id) => {
      pendingProfileFlush = id;
    },
    KEYS.PROFILE,
    () => profileStatsCache ?? stats
  );
}

export function resetProfileStats(playerName?: string): DoctorProfileStats {
  const name = playerName ?? loadPrefs().playerName;
  const fresh = createDefaultProfileStats(name);
  saveProfileStats(fresh, true);
  return fresh;
}
