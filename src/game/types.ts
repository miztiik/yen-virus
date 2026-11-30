export const BOARD_COLS = 14;
export const BOARD_ROWS = 28;

export type VirusColor = 'red' | 'yellow' | 'blue';
export type GameMode = 'classic' | 'timed' | 'infinite' | 'sprint' | 'puzzle';
export type Difficulty = 'easy' | 'normal' | 'fast';
export type CellKind = 'virus' | 'capsule';
export type ConnectDir = 'none' | 'left' | 'right' | 'up' | 'down';
export type PlayPhase = 'falling' | 'resolving' | 'won' | 'lost';

export interface GridCell {
  id: string;
  kind: CellKind;
  color: VirusColor;
  connect: ConnectDir;
  variant: number;
}

export type BoardGrid = (GridCell | null)[][];

export interface ActiveCapsule {
  id: string;
  x: number;
  y: number;
  rotation: 0 | 1 | 2 | 3;
  colors: [VirusColor, VirusColor];
}

export interface CapsuleSegment {
  x: number;
  y: number;
  color: VirusColor;
  connect: ConnectDir;
}

export interface PopBurst {
  id: string;
  x: number;
  y: number;
  color: VirusColor;
  kind: CellKind;
}

export interface ClearPopup {
  id: string;
  x: number;
  y: number;
  points: number;
  comboChain: number;
  chainMultiplier: number;
  virusesCleared: number;
  color: VirusColor;
}

export interface GameEngineState {
  sessionId: string;
  mode: GameMode;
  difficulty: Difficulty;
  stage: number;
  wave: number;
  grid: BoardGrid;
  activeCapsule: ActiveCapsule | null;
  nextCapsule: [VirusColor, VirusColor];
  phase: PlayPhase;
  score: number;
  bestScore: number;
  virusesRemaining: number;
  initialViruses: number;
  virusesCleared: number;
  turnVirusesCleared: number;
  comboChain: number;
  maxCombo: number;
  capsulesUsed: number;
  capsuleBudget: number | null;
  timeRemainingMs: number | null;
  elapsedMs: number;
  sprintLevel: number;
  sprintEscalationProgressMs: number;
  baseDropIntervalMs: number;
  baseSurgeIntervalMs: number;
  surgeProgressMs: number;
  surgeIntervalMs: number;
  dropIntervalMs: number;
  lastPopBursts: PopBurst[];
  lastClearPopup: ClearPopup | null;
  scoreHistory: number[];
  nextEntitySeq: number;
}

export interface ModeMetadata {
  id: GameMode;
  title: string;
  subtitle: string;
  description: string;
  goalLabel: string;
}

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  dropIntervalMs: number;
  baseViruses: number;
  scoreMultiplier: number;
  timedDurationMs: number;
  surgeIntervalMs: number;
}

export interface PuzzleDefinition {
  stage: number;
  title: string;
  capsuleBudget: number;
  viruses: Array<{ x: number; y: number; color: VirusColor }>;
  capsules?: Array<{ x: number; y: number; color: VirusColor; connect: ConnectDir }>;
  sequence: Array<[VirusColor, VirusColor]>;
}
