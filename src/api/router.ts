import {
  applyProfileProgress,
  evaluateAchievements,
  getDoctorRankTitle,
} from '../game/achievements';
import { GAME_MODES } from '../game/modes';
import {
  ClearLogsResponseSchema,
  CreateSessionRequestSchema,
  GameEventRequestSchema,
  GameEventResponseSchema,
  HealthResponseSchema,
  LeaderboardEntrySchema,
  LeaderboardResponseSchema,
  LogsResponseSchema,
  ModesResponseSchema,
  ProfileProgressRequestSchema,
  ProfileResponseSchema,
  SessionRecordSchema,
  SubmitScoreRequestSchema,
  type CreateSessionRequest,
  type GameEventRequest,
  type ProfileProgressRequest,
  type SubmitScoreRequest,
} from './contracts';
import { apiLogger } from './logger';
import {
  bumpSessionEventCount,
  loadProfileStats,
  loadScores,
  resetProfileStats,
  saveProfileStats,
  saveScoreEntry,
  saveSessionRecord,
} from './storage';
import type { GameMode } from '../game/types';

export interface RestResponse<T> {
  status: number;
  ok: boolean;
  requestId: string;
  durationMs: number;
  data?: T;
  error?: string;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function dispatch<TRes>(params: {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  contractName: string;
  requestPayload?: unknown;
  handler: () => { status: number; summary: string; body: TRes; schemaValid?: boolean };
}): Promise<RestResponse<TRes>> {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const requestId = makeId('req');

  try {
    const result = params.handler();
    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const durationMs = Math.max(0.1, end - start);

    apiLogger.record({
      requestId,
      timestamp: new Date().toISOString(),
      method: params.method,
      path: params.path,
      status: result.status,
      durationMs,
      schemaValid: result.schemaValid ?? true,
      contractName: params.contractName,
      summary: result.summary,
      requestPayload: params.requestPayload,
      responsePayload: result.body,
    });

    return {
      status: result.status,
      ok: result.status >= 200 && result.status < 300,
      requestId,
      durationMs,
      data: result.body,
    };
  } catch (err) {
    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const durationMs = Math.max(0.1, end - start);
    const message = err instanceof Error ? err.message : 'Contract validation error';

    apiLogger.record({
      requestId,
      timestamp: new Date().toISOString(),
      method: params.method,
      path: params.path,
      status: 400,
      durationMs,
      schemaValid: false,
      contractName: params.contractName,
      summary: message,
      requestPayload: params.requestPayload,
      responsePayload: { error: message },
    });

    return {
      status: 400,
      ok: false,
      requestId,
      durationMs,
      error: message,
    };
  }
}

export const apiClient = {
  getHealth() {
    return dispatch({
      method: 'GET',
      path: '/api/v1/health',
      contractName: 'HealthResponseSchema',
      handler: () => {
        const body = HealthResponseSchema.parse({
          status: 'healthy',
          runtime: 'browser-serverless',
          offlineReady: typeof navigator !== 'undefined' ? 'serviceWorker' in navigator : true,
          timestamp: new Date().toISOString(),
        });
        return { status: 200, summary: 'Clinic ready', body };
      },
    });
  },

  getModes() {
    return dispatch({
      method: 'GET',
      path: '/api/v1/modes',
      contractName: 'ModesResponseSchema',
      handler: () => {
        const body = ModesResponseSchema.parse({
          modes: GAME_MODES,
          version: '1.0.0',
        });
        return { status: 200, summary: `Loaded ${body.modes.length} game modes`, body };
      },
    });
  },

  createSession(payload: CreateSessionRequest) {
    return dispatch({
      method: 'POST',
      path: '/api/v1/sessions',
      contractName: 'CreateSessionRequestSchema -> SessionRecordSchema',
      requestPayload: payload,
      handler: () => {
        const parsedReq = CreateSessionRequestSchema.parse(payload);
        const record = SessionRecordSchema.parse({
          sessionId: makeId('sess'),
          mode: parsedReq.mode,
          difficulty: parsedReq.difficulty,
          stage: parsedReq.stage,
          createdAt: new Date().toISOString(),
          eventsCount: 0,
        });
        saveSessionRecord(record);
        return {
          status: 201,
          summary: `Started ${record.mode} (${record.difficulty}) stage ${record.stage}`,
          body: record,
        };
      },
    });
  },

  recordEvent(sessionId: string, payload: GameEventRequest) {
    return dispatch({
      method: 'POST',
      path: `/api/v1/sessions/${sessionId}/events`,
      contractName: 'GameEventRequestSchema -> GameEventResponseSchema',
      requestPayload: payload,
      handler: () => {
        const parsedReq = GameEventRequestSchema.parse(payload);
        const nextCount = bumpSessionEventCount(sessionId);
        const body = GameEventResponseSchema.parse({
          accepted: true,
          sessionId,
          eventsCount: nextCount,
          recordedAt: new Date().toISOString(),
        });
        return {
          status: 201,
          summary: `${parsedReq.type} · score ${parsedReq.score} · ${parsedReq.virusesRemaining} left`,
          body,
        };
      },
    });
  },

  getScores(modeFilter?: GameMode | 'all') {
    const query = modeFilter && modeFilter !== 'all' ? `?mode=${modeFilter}` : '';
    return dispatch({
      method: 'GET',
      path: `/api/v1/scores${query}`,
      contractName: 'LeaderboardResponseSchema',
      handler: () => {
        const all = loadScores();
        const filtered =
          modeFilter && modeFilter !== 'all' ? all.filter((s) => s.mode === modeFilter) : all;
        const body = LeaderboardResponseSchema.parse({
          entries: filtered,
          total: filtered.length,
        });
        return { status: 200, summary: `Fetched ${body.total} high scores`, body };
      },
    });
  },

  submitScore(payload: SubmitScoreRequest) {
    return dispatch({
      method: 'POST',
      path: '/api/v1/scores',
      contractName: 'SubmitScoreRequestSchema -> LeaderboardEntrySchema',
      requestPayload: payload,
      handler: () => {
        const parsedReq = SubmitScoreRequestSchema.parse(payload);
        const entry = LeaderboardEntrySchema.parse({
          id: makeId('score'),
          ...parsedReq,
          recordedAt: new Date().toISOString(),
        });
        saveScoreEntry(entry);
        return {
          status: 201,
          summary: `Saved ${entry.playerName}: ${entry.score} pts (${entry.mode})`,
          body: entry,
        };
      },
    });
  },

  getLogs() {
    return dispatch({
      method: 'GET',
      path: '/api/v1/logs',
      contractName: 'LogsResponseSchema',
      handler: () => {
        const logs = apiLogger.getAll();
        const body = LogsResponseSchema.parse({
          logs,
          total: logs.length,
        });
        return { status: 200, summary: `Loaded ${body.total} clinic log entries`, body };
      },
    });
  },

  clearLogs() {
    apiLogger.clear();
    return dispatch({
      method: 'DELETE',
      path: '/api/v1/logs',
      contractName: 'ClearLogsResponseSchema',
      handler: () => {
        const body = ClearLogsResponseSchema.parse({ cleared: true, remaining: 0 });
        return { status: 200, summary: 'Cleared clinic activity log', body };
      },
    });
  },

  getProfile() {
    return dispatch({
      method: 'GET',
      path: '/api/v1/profile',
      contractName: 'ProfileResponseSchema',
      handler: () => {
        const current = loadProfileStats();
        const evaluated = evaluateAchievements(current);
        saveProfileStats(evaluated.stats);
        const unlockedCount = evaluated.achievements.filter((a) => a.unlocked).length;
        const body = ProfileResponseSchema.parse({
          stats: evaluated.stats,
          achievements: evaluated.achievements,
          unlockedCount,
          totalCount: evaluated.achievements.length,
          rankTitle: getDoctorRankTitle(unlockedCount),
          newlyUnlocked: evaluated.newlyUnlocked,
        });
        return {
          status: 200,
          summary: `Loaded profile ${body.stats.playerName} (${unlockedCount}/${body.totalCount} badges)`,
          body,
        };
      },
    });
  },

  recordProfileProgress(payload: ProfileProgressRequest) {
    return dispatch({
      method: 'POST',
      path: '/api/v1/profile/progress',
      contractName: 'ProfileProgressRequestSchema -> ProfileResponseSchema',
      requestPayload: payload,
      handler: () => {
        const parsedReq = ProfileProgressRequestSchema.parse(payload);
        const current = loadProfileStats();
        const result = applyProfileProgress(current, parsedReq);
        saveProfileStats(result.stats);
        const unlockedCount = result.achievements.filter((a) => a.unlocked).length;
        const body = ProfileResponseSchema.parse({
          stats: result.stats,
          achievements: result.achievements,
          unlockedCount,
          totalCount: result.achievements.length,
          rankTitle: getDoctorRankTitle(unlockedCount),
          newlyUnlocked: result.newlyUnlocked,
        });
        const unlockNote =
          result.newlyUnlocked.length > 0
            ? ` · unlocked ${result.newlyUnlocked.map((a) => a.title).join(', ')}`
            : '';
        return {
          status: 200,
          summary: `Profile updated (${unlockedCount}/${body.totalCount} badges${unlockNote})`,
          body,
        };
      },
    });
  },

  resetProfile() {
    return dispatch({
      method: 'DELETE',
      path: '/api/v1/profile',
      contractName: 'ProfileResponseSchema',
      handler: () => {
        const fresh = resetProfileStats();
        const evaluated = evaluateAchievements(fresh);
        const body = ProfileResponseSchema.parse({
          stats: evaluated.stats,
          achievements: evaluated.achievements,
          unlockedCount: 0,
          totalCount: evaluated.achievements.length,
          rankTitle: getDoctorRankTitle(0),
          newlyUnlocked: [],
        });
        return {
          status: 200,
          summary: 'Reset clinic profile & badges',
          body,
        };
      },
    });
  },
};
