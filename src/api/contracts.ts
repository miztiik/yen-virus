import { z } from 'zod';

export const GameModeSchema = z.enum(['classic', 'timed', 'infinite', 'sprint', 'puzzle']);
export const DifficultySchema = z.enum(['easy', 'normal', 'fast']);
export const HttpMethodSchema = z.enum(['GET', 'POST', 'DELETE']);

export const ModeContractSchema = z.object({
  id: GameModeSchema,
  title: z.string().min(1),
  subtitle: z.string().min(1),
  description: z.string().min(1),
  goalLabel: z.string().min(1),
});

export const ModesResponseSchema = z.object({
  modes: z.array(ModeContractSchema).min(1),
  version: z.literal('1.0.0'),
});

export const CreateSessionRequestSchema = z.object({
  mode: GameModeSchema,
  difficulty: DifficultySchema,
  stage: z.number().int().min(1).max(99).default(1),
});

export const SessionRecordSchema = z.object({
  sessionId: z.string().min(4),
  mode: GameModeSchema,
  difficulty: DifficultySchema,
  stage: z.number().int().min(1),
  createdAt: z.string().datetime(),
  eventsCount: z.number().int().min(0),
});

export const GameEventTypeSchema = z.enum([
  'SESSION_STARTED',
  'CAPSULE_LOCKED',
  'VIRUS_MATCH_CLEARED',
  'SURGE_TRIGGERED',
  'SPRINT_ESCALATED',
  'STAGE_WON',
  'GAME_OVER',
]);

export const GameEventRequestSchema = z.object({
  type: GameEventTypeSchema,
  score: z.number().int().min(0),
  virusesRemaining: z.number().int().min(0),
  comboChain: z.number().int().min(0),
  stage: z.number().int().min(1),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const GameEventResponseSchema = z.object({
  accepted: z.literal(true),
  sessionId: z.string(),
  eventsCount: z.number().int().min(1),
  recordedAt: z.string().datetime(),
});

export const SubmitScoreRequestSchema = z.object({
  sessionId: z.string().min(4),
  playerName: z.string().trim().min(1).max(20),
  mode: GameModeSchema,
  difficulty: DifficultySchema,
  score: z.number().int().min(0),
  virusesCleared: z.number().int().min(0),
  stageReached: z.number().int().min(1),
  maxCombo: z.number().int().min(0),
  won: z.boolean(),
});

export const LeaderboardEntrySchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  playerName: z.string(),
  mode: GameModeSchema,
  difficulty: DifficultySchema,
  score: z.number().int().min(0),
  virusesCleared: z.number().int().min(0),
  stageReached: z.number().int().min(1),
  maxCombo: z.number().int().min(0),
  won: z.boolean(),
  recordedAt: z.string().datetime(),
});

export const LeaderboardResponseSchema = z.object({
  entries: z.array(LeaderboardEntrySchema),
  total: z.number().int().min(0),
});

export const ApiLogEntrySchema = z.object({
  requestId: z.string(),
  timestamp: z.string().datetime(),
  method: HttpMethodSchema,
  path: z.string(),
  status: z.number().int().min(200).max(599),
  durationMs: z.number().nonnegative(),
  schemaValid: z.boolean(),
  contractName: z.string(),
  summary: z.string(),
  requestPayload: z.unknown().optional(),
  responsePayload: z.unknown().optional(),
});

export const LogsResponseSchema = z.object({
  logs: z.array(ApiLogEntrySchema),
  total: z.number().int().min(0),
});

export const ClearLogsResponseSchema = z.object({
  cleared: z.literal(true),
  remaining: z.literal(0),
});

export const HealthResponseSchema = z.object({
  status: z.literal('healthy'),
  runtime: z.literal('browser-serverless'),
  offlineReady: z.boolean(),
  timestamp: z.string().datetime(),
});

export const AchievementProgressSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  target: z.number().int().min(1),
  icon: z.enum(['sparkles', 'zap', 'flame', 'award', 'heart', 'star', 'trophy', 'compass']),
  accent: z.enum(['red', 'yellow', 'blue', 'teal']),
  progress: z.number().int().min(0),
  unlocked: z.boolean(),
  unlockedAt: z.string().datetime().nullable(),
});

export const DoctorProfileStatsSchema = z.object({
  playerName: z.string().trim().min(1).max(20),
  gamesPlayed: z.number().int().min(0),
  stagesCompleted: z.number().int().min(0),
  highestStageCompleted: z.number().int().min(0),
  totalVirusesCleared: z.number().int().min(0),
  bestScore: z.number().int().min(0),
  bestCombo: z.number().int().min(0),
  bestComboViruses: z.number().int().min(0),
  modesPlayed: z.array(GameModeSchema),
  fastMilestones: z.number().int().min(0),
  unlockedAchievements: z.record(z.string(), z.string()),
  updatedAt: z.string().datetime(),
});

export const ProfileResponseSchema = z.object({
  stats: DoctorProfileStatsSchema,
  achievements: z.array(AchievementProgressSchema),
  unlockedCount: z.number().int().min(0),
  totalCount: z.number().int().min(1),
  rankTitle: z.string(),
  newlyUnlocked: z.array(AchievementProgressSchema).default([]),
});

export const ProfileProgressRequestSchema = z.object({
  playerName: z.string().trim().min(1).max(20).optional(),
  gameStarted: z.boolean().optional(),
  mode: GameModeSchema.optional(),
  difficulty: DifficultySchema.optional(),
  score: z.number().int().min(0).optional(),
  virusesClearedDelta: z.number().int().min(0).optional(),
  comboChain: z.number().int().min(0).optional(),
  turnVirusesCleared: z.number().int().min(0).optional(),
  stageCompleted: z.number().int().min(1).optional(),
  won: z.boolean().optional(),
});

export type ApiLogEntry = z.infer<typeof ApiLogEntrySchema>;
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;
export type SessionRecord = z.infer<typeof SessionRecordSchema>;
export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;
export type GameEventRequest = z.infer<typeof GameEventRequestSchema>;
export type SubmitScoreRequest = z.infer<typeof SubmitScoreRequestSchema>;
export type ProfileProgressRequest = z.infer<typeof ProfileProgressRequestSchema>;
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;
