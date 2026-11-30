import type { GameMode } from './types';

export type AchievementIcon =
  | 'sparkles'
  | 'zap'
  | 'flame'
  | 'award'
  | 'heart'
  | 'star'
  | 'trophy'
  | 'compass';

export type AchievementAccent = 'red' | 'yellow' | 'blue' | 'teal';

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
  icon: AchievementIcon;
  accent: AchievementAccent;
}

export interface DoctorProfileStats {
  playerName: string;
  gamesPlayed: number;
  stagesCompleted: number;
  highestStageCompleted: number;
  totalVirusesCleared: number;
  bestScore: number;
  bestCombo: number;
  bestComboViruses: number;
  modesPlayed: GameMode[];
  fastMilestones: number;
  unlockedAchievements: Record<string, string>;
  updatedAt: string;
}

export interface AchievementProgress extends AchievementDefinition {
  progress: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface ProfileProgressInput {
  playerName?: string;
  gameStarted?: boolean;
  mode?: GameMode;
  difficulty?: 'easy' | 'normal' | 'fast';
  score?: number;
  virusesClearedDelta?: number;
  comboChain?: number;
  turnVirusesCleared?: number;
  stageCompleted?: number;
  won?: boolean;
}

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  {
    id: 'first_cure',
    title: 'First Prescription',
    description: 'Clear your very first virus in any game mode.',
    target: 1,
    icon: 'heart',
    accent: 'red',
  },
  {
    id: 'combo_spark',
    title: 'Chain Reaction',
    description: 'Trigger a 2x combo cascade from falling capsule halves.',
    target: 2,
    icon: 'zap',
    accent: 'yellow',
  },
  {
    id: 'combo_10_viruses',
    title: 'Ten-Germ Sweep',
    description: 'Clear 10 viruses in one combo.',
    target: 10,
    icon: 'flame',
    accent: 'red',
  },
  {
    id: 'stage_5_complete',
    title: 'Chief Specialist',
    description: 'Complete level 5.',
    target: 5,
    icon: 'award',
    accent: 'yellow',
  },
  {
    id: 'virus_hunter_50',
    title: 'Clinic Hero',
    description: 'Cure 50 viruses across all clinic shifts.',
    target: 50,
    icon: 'sparkles',
    accent: 'teal',
  },
  {
    id: 'virus_legend_200',
    title: 'Master Virologist',
    description: 'Cure 200 viruses across all clinic shifts.',
    target: 200,
    icon: 'trophy',
    accent: 'blue',
  },
  {
    id: 'speed_specialist',
    title: 'Rapid Response',
    description: 'Win a stage or score 1,500+ points on Fast speed.',
    target: 1,
    icon: 'star',
    accent: 'blue',
  },
  {
    id: 'mode_explorer',
    title: 'All-Around Intern',
    description: 'Play 4 clinic game modes (Classic, Time Attack, Endless, Sprint, or Puzzle).',
    target: 4,
    icon: 'compass',
    accent: 'teal',
  },
];

export function createDefaultProfileStats(playerName = 'Player 1', nowIso = new Date().toISOString()): DoctorProfileStats {
  return {
    playerName: playerName.trim() || 'Player 1',
    gamesPlayed: 0,
    stagesCompleted: 0,
    highestStageCompleted: 0,
    totalVirusesCleared: 0,
    bestScore: 0,
    bestCombo: 0,
    bestComboViruses: 0,
    modesPlayed: [],
    fastMilestones: 0,
    unlockedAchievements: {},
    updatedAt: nowIso,
  };
}

function getAchievementCurrentValue(id: string, stats: DoctorProfileStats): number {
  switch (id) {
    case 'first_cure':
    case 'virus_hunter_50':
    case 'virus_legend_200':
      return stats.totalVirusesCleared;
    case 'combo_spark':
      return stats.bestCombo;
    case 'combo_10_viruses':
      return stats.bestComboViruses;
    case 'stage_5_complete':
      return stats.highestStageCompleted;
    case 'speed_specialist':
      return stats.fastMilestones;
    case 'mode_explorer':
      return stats.modesPlayed.length;
    default:
      return 0;
  }
}

export function evaluateAchievements(
  stats: DoctorProfileStats,
  nowIso = new Date().toISOString()
): {
  stats: DoctorProfileStats;
  achievements: AchievementProgress[];
  newlyUnlocked: AchievementProgress[];
} {
  const nextUnlocked: Record<string, string> = { ...stats.unlockedAchievements };
  const newlyUnlocked: AchievementProgress[] = [];

  const achievements: AchievementProgress[] = ACHIEVEMENT_DEFINITIONS.map((def) => {
    const rawValue = getAchievementCurrentValue(def.id, stats);
    const existingUnlock = nextUnlocked[def.id] ?? null;
    const isMet = rawValue >= def.target;
    let unlockedAt = existingUnlock;

    if (isMet && !unlockedAt) {
      unlockedAt = nowIso;
      nextUnlocked[def.id] = unlockedAt;
    }

    const item: AchievementProgress = {
      ...def,
      progress: unlockedAt ? def.target : Math.min(def.target, Math.max(0, rawValue)),
      unlocked: unlockedAt !== null,
      unlockedAt,
    };

    if (isMet && !existingUnlock) {
      newlyUnlocked.push(item);
    }

    return item;
  });

  return {
    stats: {
      ...stats,
      unlockedAchievements: nextUnlocked,
      updatedAt: nowIso,
    },
    achievements,
    newlyUnlocked,
  };
}

export function applyProfileProgress(
  current: DoctorProfileStats,
  input: ProfileProgressInput,
  nowIso = new Date().toISOString()
): {
  stats: DoctorProfileStats;
  achievements: AchievementProgress[];
  newlyUnlocked: AchievementProgress[];
} {
  const modesSet = new Set<GameMode>(current.modesPlayed);
  if (input.mode && input.gameStarted) {
    modesSet.add(input.mode);
  }

  const nextBestScore = Math.max(current.bestScore, Math.round(input.score ?? 0));
  const nextBestCombo = Math.max(current.bestCombo, input.comboChain ?? 0);
  const nextBestComboViruses = Math.max(current.bestComboViruses, input.turnVirusesCleared ?? 0);
  const nextTotalViruses = current.totalVirusesCleared + Math.max(0, input.virusesClearedDelta ?? 0);
  const nextHighestStage = Math.max(current.highestStageCompleted, input.stageCompleted ?? 0);
  const nextStagesCompleted = current.stagesCompleted + (input.stageCompleted ? 1 : 0);

  let fastBump = 0;
  if (input.difficulty === 'fast' && (input.won || (input.score ?? 0) >= 1500)) {
    fastBump = 1;
  }

  const updated: DoctorProfileStats = {
    playerName:
      input.playerName && input.playerName.trim() ? input.playerName.trim().slice(0, 20) : current.playerName,
    gamesPlayed: current.gamesPlayed + (input.gameStarted ? 1 : 0),
    stagesCompleted: nextStagesCompleted,
    highestStageCompleted: nextHighestStage,
    totalVirusesCleared: nextTotalViruses,
    bestScore: nextBestScore,
    bestCombo: nextBestCombo,
    bestComboViruses: nextBestComboViruses,
    modesPlayed: Array.from(modesSet),
    fastMilestones: current.fastMilestones + fastBump,
    unlockedAchievements: current.unlockedAchievements,
    updatedAt: nowIso,
  };

  return evaluateAchievements(updated, nowIso);
}

export function getDoctorRankTitle(unlockedCount: number): string {
  if (unlockedCount >= 8) return 'Grand Clinic Director';
  if (unlockedCount >= 6) return 'Chief Virologist';
  if (unlockedCount >= 4) return 'Senior Vitamin Specialist';
  if (unlockedCount >= 2) return 'Resident Doctor';
  if (unlockedCount >= 1) return 'Junior Intern';
  return 'New Clinic Recruit';
}
