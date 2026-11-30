import { DIFFICULTY_CONFIGS, PUZZLE_STAGES } from './modes';
import {
  BOARD_COLS,
  BOARD_ROWS,
  type ActiveCapsule,
  type BoardGrid,
  type CapsuleSegment,
  type ConnectDir,
  type Difficulty,
  type GameEngineState,
  type GameMode,
  type GridCell,
  type PopBurst,
  type VirusColor,
} from './types';

export { BOARD_COLS, BOARD_ROWS };
export const VIRUS_COLORS: VirusColor[] = ['red', 'yellow', 'blue'];
export const SPAWN_X = Math.floor(BOARD_COLS / 2) - 1;
export const SPRINT_ESCALATION_MS = 30_000;

const TOTAL_CELLS = BOARD_ROWS * BOARD_COLS;
const matchScratch = new Uint8Array(TOTAL_CELLS);
const gravityScratch = new Uint8Array(TOTAL_CELLS);
const clearSetScratch = new Uint8Array(TOTAL_CELLS);

export function clearEngineScratch(): void {
  matchScratch.fill(0);
  gravityScratch.fill(0);
  clearSetScratch.fill(0);
}

export function createEmptyGrid(): BoardGrid {
  return Array.from({ length: BOARD_ROWS }, () => Array<GridCell | null>(BOARD_COLS).fill(null));
}

export function cloneGrid(grid: BoardGrid): BoardGrid {
  const copy: BoardGrid = new Array(BOARD_ROWS);
  for (let y = 0; y < BOARD_ROWS; y++) {
    const srcRow = grid[y];
    const dstRow = new Array<GridCell | null>(BOARD_COLS);
    for (let x = 0; x < BOARD_COLS; x++) {
      // GridCell objects are immutable on the grid; mutations create a new cell object
      dstRow[x] = srcRow[x];
    }
    copy[y] = dstRow;
  }
  return copy;
}

export function createSeededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function pickRandomPair(rng: () => number): [VirusColor, VirusColor] {
  const c1 = VIRUS_COLORS[Math.floor(rng() * VIRUS_COLORS.length)];
  const c2 = VIRUS_COLORS[Math.floor(rng() * VIRUS_COLORS.length)];
  return [c1, c2];
}

export function countViruses(grid: BoardGrid): number {
  let count = 0;
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      if (grid[y][x]?.kind === 'virus') count++;
    }
  }
  return count;
}

export function getColorCounts(grid: BoardGrid): Record<VirusColor, number> {
  const counts: Record<VirusColor, number> = { red: 0, yellow: 0, blue: 0 };
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      const cell = grid[y][x];
      if (cell?.kind === 'virus') {
        counts[cell.color]++;
      }
    }
  }
  return counts;
}

function wouldCreateThreeInRow(grid: BoardGrid, x: number, y: number, color: VirusColor): boolean {
  // Check horizontal neighbors
  let hCount = 1;
  for (let lx = x - 1; lx >= 0 && grid[y][lx]?.color === color; lx--) hCount++;
  for (let rx = x + 1; rx < BOARD_COLS && grid[y][rx]?.color === color; rx++) hCount++;
  if (hCount >= 3) return true;

  // Check vertical neighbors
  let vCount = 1;
  for (let uy = y - 1; uy >= 0 && grid[uy][x]?.color === color; uy--) vCount++;
  for (let dy = y + 1; dy < BOARD_ROWS && grid[dy][x]?.color === color; dy++) vCount++;
  return vCount >= 3;
}

export function populateRandomViruses(
  grid: BoardGrid,
  targetCount: number,
  minRow: number,
  rng: () => number,
  seqStart = 1
): { grid: BoardGrid; nextSeq: number } {
  const next = cloneGrid(grid);
  let seq = seqStart;
  let placed = 0;
  let attempts = 0;
  const maxAttempts = targetCount * 40;

  while (placed < targetCount && attempts < maxAttempts) {
    attempts++;
    const x = Math.floor(rng() * BOARD_COLS);
    const y = minRow + Math.floor(rng() * (BOARD_ROWS - minRow));
    if (next[y][x] !== null) continue;

    // Shuffle colors so placement doesn't bias red
    const offset = Math.floor(rng() * VIRUS_COLORS.length);
    for (let i = 0; i < VIRUS_COLORS.length; i++) {
      const color = VIRUS_COLORS[(offset + i) % VIRUS_COLORS.length];
      if (!wouldCreateThreeInRow(next, x, y, color)) {
        next[y][x] = {
          id: `v-${seq++}`,
          kind: 'virus',
          color,
          connect: 'none',
          variant: Math.floor(rng() * 3),
        };
        placed++;
        break;
      }
    }
  }
  return { grid: next, nextSeq: seq };
}

export function createInitialGameState(params: {
  sessionId: string;
  mode: GameMode;
  difficulty: Difficulty;
  stage?: number;
  bestScore?: number;
  seed?: number;
  rng?: () => number;
}): GameEngineState {
  const { sessionId, mode, difficulty } = params;
  const stage = params.stage ?? 1;
  const rng = params.rng ?? (params.seed !== undefined ? createSeededRng(params.seed) : Math.random);
  const diffConfig = DIFFICULTY_CONFIGS[difficulty];

  let grid = createEmptyGrid();
  let seq = 1;
  let capsuleBudget: number | null = null;
  let nextPair: [VirusColor, VirusColor] = pickRandomPair(rng);
  let firstPair: [VirusColor, VirusColor] = pickRandomPair(rng);

  if (mode === 'puzzle') {
    const puzzle = PUZZLE_STAGES[(stage - 1) % PUZZLE_STAGES.length];
    capsuleBudget = puzzle.capsuleBudget;
    for (const v of puzzle.viruses) {
      grid[v.y][v.x] = {
        id: `v-${seq++}`,
        kind: 'virus',
        color: v.color,
        connect: 'none',
        variant: seq % 3,
      };
    }
    if (puzzle.capsules) {
      for (const c of puzzle.capsules) {
        grid[c.y][c.x] = {
          id: `c-${seq++}`,
          kind: 'capsule',
          color: c.color,
          connect: c.connect,
          variant: 0,
        };
      }
    }
    firstPair = puzzle.sequence[0] ?? firstPair;
    nextPair = puzzle.sequence[1] ?? nextPair;
  } else {
    const virusCount = Math.min(
      70,
      diffConfig.baseViruses + (stage - 1) * (mode === 'classic' ? 4 : 2)
    );
    const difficultyDepth = difficulty === 'fast' ? 2 : difficulty === 'normal' ? 1 : 0;
    const spawnDepth = 5 + Math.min(5, Math.floor((stage - 1) / 2) + difficultyDepth);
    const populated = populateRandomViruses(grid, virusCount, BOARD_ROWS - spawnDepth, rng, seq);
    grid = populated.grid;
    seq = populated.nextSeq;
  }

  const activeCapsule: ActiveCapsule = {
    id: `cap-${seq++}`,
    x: SPAWN_X,
    y: 1,
    rotation: 0,
    colors: firstPair,
  };

  const virusTotal = countViruses(grid);
  const baseDropIntervalMs = Math.max(170, diffConfig.dropIntervalMs - (stage - 1) * 28);
  const baseSurgeIntervalMs =
    mode === 'sprint'
      ? difficulty === 'easy'
        ? 16_000
        : difficulty === 'normal'
          ? 12_000
          : 9_000
      : diffConfig.surgeIntervalMs;

  return {
    sessionId,
    mode,
    difficulty,
    stage,
    wave: 1,
    grid,
    activeCapsule,
    nextCapsule: nextPair,
    phase: 'falling',
    score: 0,
    bestScore: params.bestScore ?? 0,
    virusesRemaining: virusTotal,
    initialViruses: virusTotal,
    virusesCleared: 0,
    turnVirusesCleared: 0,
    comboChain: 0,
    maxCombo: 0,
    capsulesUsed: 0,
    capsuleBudget,
    timeRemainingMs: mode === 'timed' ? diffConfig.timedDurationMs : null,
    elapsedMs: 0,
    sprintLevel: 1,
    sprintEscalationProgressMs: 0,
    baseDropIntervalMs,
    baseSurgeIntervalMs,
    surgeProgressMs: 0,
    surgeIntervalMs: baseSurgeIntervalMs,
    dropIntervalMs: baseDropIntervalMs,
    lastPopBursts: [],
    lastClearPopup: null,
    scoreHistory: [0],
    nextEntitySeq: seq,
  };
}

export function fillCapsuleSegments(
  x: number,
  y: number,
  rotation: 0 | 1 | 2 | 3,
  c0: VirusColor,
  c1: VirusColor,
  out0: CapsuleSegment,
  out1: CapsuleSegment
): void {
  switch (rotation) {
    case 0:
      out0.x = x;
      out0.y = y;
      out0.color = c0;
      out0.connect = 'right';
      out1.x = x + 1;
      out1.y = y;
      out1.color = c1;
      out1.connect = 'left';
      break;
    case 1:
      out0.x = x;
      out0.y = y;
      out0.color = c0;
      out0.connect = 'up';
      out1.x = x;
      out1.y = y - 1;
      out1.color = c1;
      out1.connect = 'down';
      break;
    case 2:
      out0.x = x + 1;
      out0.y = y;
      out0.color = c0;
      out0.connect = 'left';
      out1.x = x;
      out1.y = y;
      out1.color = c1;
      out1.connect = 'right';
      break;
    case 3:
      out0.x = x;
      out0.y = y - 1;
      out0.color = c0;
      out0.connect = 'down';
      out1.x = x;
      out1.y = y;
      out1.color = c1;
      out1.connect = 'up';
      break;
  }
}

export function getCapsuleSegments(capsule: ActiveCapsule): [CapsuleSegment, CapsuleSegment] {
  const { x, y, rotation, colors } = capsule;
  const out0: CapsuleSegment = { x: 0, y: 0, color: colors[0], connect: 'none' };
  const out1: CapsuleSegment = { x: 0, y: 0, color: colors[1], connect: 'none' };
  fillCapsuleSegments(x, y, rotation, colors[0], colors[1], out0, out1);
  return [out0, out1];
}

export function canPlaceCapsuleAt(
  grid: BoardGrid,
  x: number,
  y: number,
  rotation: 0 | 1 | 2 | 3
): boolean {
  let x2 = x;
  let y2 = y;
  if (rotation === 0 || rotation === 2) {
    x2 = x + 1;
  } else {
    y2 = y - 1;
  }
  if (x < 0 || x >= BOARD_COLS || y < 0 || y >= BOARD_ROWS) return false;
  if (x2 < 0 || x2 >= BOARD_COLS || y2 < 0 || y2 >= BOARD_ROWS) return false;
  return grid[y][x] === null && grid[y2][x2] === null;
}

export function canPlaceSegments(grid: BoardGrid, segments: CapsuleSegment[]): boolean {
  for (const seg of segments) {
    if (seg.x < 0 || seg.x >= BOARD_COLS || seg.y < 0 || seg.y >= BOARD_ROWS) {
      return false;
    }
    if (grid[seg.y][seg.x] !== null) {
      return false;
    }
  }
  return true;
}

export function moveCapsule(state: GameEngineState, dx: number, dy: number): { state: GameEngineState; moved: boolean } {
  if (state.phase !== 'falling' || !state.activeCapsule) {
    return { state, moved: false };
  }
  const nx = state.activeCapsule.x + dx;
  const ny = state.activeCapsule.y + dy;
  if (canPlaceCapsuleAt(state.grid, nx, ny, state.activeCapsule.rotation)) {
    return {
      state: {
        ...state,
        activeCapsule: { ...state.activeCapsule, x: nx, y: ny },
      },
      moved: true,
    };
  }
  return { state, moved: false };
}

export function rotateCapsule(state: GameEngineState, dir: 1 | -1 = 1): { state: GameEngineState; rotated: boolean } {
  if (state.phase !== 'falling' || !state.activeCapsule) {
    return { state, rotated: false };
  }
  const nextRot = (((state.activeCapsule.rotation + dir) % 4 + 4) % 4) as 0 | 1 | 2 | 3;
  // Wall kick offsets: direct, left 1, down 1, right 1
  const kicks: Array<[number, number]> = [
    [0, 0],
    [-1, 0],
    [0, 1],
    [1, 0],
  ];

  for (let i = 0; i < kicks.length; i++) {
    const nx = state.activeCapsule.x + kicks[i][0];
    const ny = state.activeCapsule.y + kicks[i][1];
    if (canPlaceCapsuleAt(state.grid, nx, ny, nextRot)) {
      return {
        state: {
          ...state,
          activeCapsule: {
            ...state.activeCapsule,
            x: nx,
            y: ny,
            rotation: nextRot,
          },
        },
        rotated: true,
      };
    }
  }
  return { state, rotated: false };
}

export function getGhostCapsuleY(grid: BoardGrid, capsule: ActiveCapsule): number {
  let y = capsule.y;
  while (canPlaceCapsuleAt(grid, capsule.x, y + 1, capsule.rotation)) {
    y++;
  }
  return y;
}

export function getGhostCapsule(grid: BoardGrid, capsule: ActiveCapsule): ActiveCapsule {
  const y = getGhostCapsuleY(grid, capsule);
  return y === capsule.y ? capsule : { ...capsule, y };
}

export function isCapsuleResting(grid: BoardGrid, capsule: ActiveCapsule): boolean {
  return !canPlaceCapsuleAt(grid, capsule.x, capsule.y + 1, capsule.rotation);
}

export function hasFourInARowMatch(grid: BoardGrid): boolean {
  for (let y = 0; y < BOARD_ROWS; y++) {
    const row = grid[y];
    let runStart = 0;
    while (runStart < BOARD_COLS) {
      const cell = row[runStart];
      if (!cell) {
        runStart++;
        continue;
      }
      let runEnd = runStart + 1;
      while (runEnd < BOARD_COLS && row[runEnd]?.color === cell.color) {
        runEnd++;
      }
      if (runEnd - runStart >= 4) return true;
      runStart = runEnd;
    }
  }

  for (let x = 0; x < BOARD_COLS; x++) {
    let runStart = 0;
    while (runStart < BOARD_ROWS) {
      const cell = grid[runStart][x];
      if (!cell) {
        runStart++;
        continue;
      }
      let runEnd = runStart + 1;
      while (runEnd < BOARD_ROWS && grid[runEnd][x]?.color === cell.color) {
        runEnd++;
      }
      if (runEnd - runStart >= 4) return true;
      runStart = runEnd;
    }
  }

  return false;
}

export function findFourInARowMatches(grid: BoardGrid): Array<{ x: number; y: number }> {
  matchScratch.fill(0);
  let hasAny = false;

  // Horizontal runs
  for (let y = 0; y < BOARD_ROWS; y++) {
    const row = grid[y];
    const rowBase = y * BOARD_COLS;
    let runStart = 0;
    while (runStart < BOARD_COLS) {
      const cell = row[runStart];
      if (!cell) {
        runStart++;
        continue;
      }
      let runEnd = runStart + 1;
      while (runEnd < BOARD_COLS && row[runEnd]?.color === cell.color) {
        runEnd++;
      }
      if (runEnd - runStart >= 4) {
        hasAny = true;
        for (let x = runStart; x < runEnd; x++) {
          matchScratch[rowBase + x] = 1;
        }
      }
      runStart = runEnd;
    }
  }

  // Vertical runs
  for (let x = 0; x < BOARD_COLS; x++) {
    let runStart = 0;
    while (runStart < BOARD_ROWS) {
      const cell = grid[runStart][x];
      if (!cell) {
        runStart++;
        continue;
      }
      let runEnd = runStart + 1;
      while (runEnd < BOARD_ROWS && grid[runEnd][x]?.color === cell.color) {
        runEnd++;
      }
      if (runEnd - runStart >= 4) {
        hasAny = true;
        for (let y = runStart; y < runEnd; y++) {
          matchScratch[y * BOARD_COLS + x] = 1;
        }
      }
      runStart = runEnd;
    }
  }

  if (!hasAny) return [];

  const result: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < BOARD_ROWS; y++) {
    const rowBase = y * BOARD_COLS;
    for (let x = 0; x < BOARD_COLS; x++) {
      if (matchScratch[rowBase + x] === 1) {
        result.push({ x, y });
      }
    }
  }
  return result;
}

function getPartnerOffset(connect: ConnectDir): [number, number] | null {
  switch (connect) {
    case 'left':
      return [-1, 0];
    case 'right':
      return [1, 0];
    case 'up':
      return [0, -1];
    case 'down':
      return [0, 1];
    default:
      return null;
  }
}

export function clearMatchesAndBreakLinks(
  grid: BoardGrid,
  matches: Array<{ x: number; y: number }>,
  seqStart: number
): {
  grid: BoardGrid;
  virusesCleared: number;
  capsulesCleared: number;
  bursts: PopBurst[];
  nextSeq: number;
} {
  const next = cloneGrid(grid);
  clearSetScratch.fill(0);
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    clearSetScratch[m.y * BOARD_COLS + m.x] = 1;
  }
  const bursts: PopBurst[] = [];
  let seq = seqStart;
  let virusesCleared = 0;
  let capsulesCleared = 0;

  // First break links on surviving partners
  for (let i = 0; i < matches.length; i++) {
    const { x, y } = matches[i];
    const cell = next[y][x];
    if (!cell) continue;
    const offset = getPartnerOffset(cell.connect);
    if (offset) {
      const px = x + offset[0];
      const py = y + offset[1];
      if (
        px >= 0 &&
        px < BOARD_COLS &&
        py >= 0 &&
        py < BOARD_ROWS &&
        clearSetScratch[py * BOARD_COLS + px] === 0
      ) {
        const partner = next[py][px];
        if (partner) {
          next[py][px] = { ...partner, connect: 'none' };
        }
      }
    }
  }

  // Remove matched cells
  for (const { x, y } of matches) {
    const cell = next[y][x];
    if (!cell) continue;
    if (cell.kind === 'virus') virusesCleared++;
    else capsulesCleared++;
    bursts.push({
      id: `pop-${seq++}`,
      x,
      y,
      color: cell.color,
      kind: cell.kind,
    });
    next[y][x] = null;
  }

  return { grid: next, virusesCleared, capsulesCleared, bursts, nextSeq: seq };
}

export function applyGravityStep(grid: BoardGrid): { grid: BoardGrid; moved: boolean } {
  const next = cloneGrid(grid);
  gravityScratch.fill(0);
  let moved = false;

  for (let y = BOARD_ROWS - 2; y >= 0; y--) {
    const rowBase = y * BOARD_COLS;
    for (let x = 0; x < BOARD_COLS; x++) {
      const idx = rowBase + x;
      if (gravityScratch[idx] === 1) continue;
      const cell = next[y][x];
      if (!cell || cell.kind === 'virus') continue;

      if (cell.connect === 'none') {
        if (next[y + 1][x] === null) {
          next[y + 1][x] = cell;
          next[y][x] = null;
          moved = true;
        }
        gravityScratch[idx] = 1;
      } else if (cell.connect === 'right') {
        const partnerX = x + 1;
        const partner = partnerX < BOARD_COLS ? next[y][partnerX] : null;
        if (partner && next[y + 1][x] === null && next[y + 1][partnerX] === null) {
          next[y + 1][x] = cell;
          next[y + 1][partnerX] = partner;
          next[y][x] = null;
          next[y][partnerX] = null;
          moved = true;
        }
        gravityScratch[idx] = 1;
        if (partnerX < BOARD_COLS) gravityScratch[rowBase + partnerX] = 1;
      } else if (cell.connect === 'left') {
        const partnerX = x - 1;
        const partner = partnerX >= 0 ? next[y][partnerX] : null;
        if (partner && next[y + 1][x] === null && next[y + 1][partnerX] === null) {
          next[y + 1][x] = cell;
          next[y + 1][partnerX] = partner;
          next[y][x] = null;
          next[y][partnerX] = null;
          moved = true;
        }
        gravityScratch[idx] = 1;
        if (partnerX >= 0) gravityScratch[rowBase + partnerX] = 1;
      } else if (cell.connect === 'up') {
        const topY = y - 1;
        const topPartner = topY >= 0 ? next[topY][x] : null;
        if (topPartner && next[y + 1][x] === null) {
          next[y + 1][x] = cell;
          next[y][x] = topPartner;
          next[topY][x] = null;
          moved = true;
        }
        gravityScratch[idx] = 1;
        if (topY >= 0) gravityScratch[topY * BOARD_COLS + x] = 1;
      } else if (cell.connect === 'down') {
        // Bottom partner at y+1 is processed first in bottom-up scan unless orphaned
        const botY = y + 1;
        if (botY >= BOARD_ROWS) {
          next[y][x] = { ...cell, connect: 'none' };
        } else if (next[botY][x] === null) {
          next[botY][x] = { ...cell, connect: 'none' };
          next[y][x] = null;
          moved = true;
        }
        gravityScratch[idx] = 1;
      }
    }
  }

  return { grid: next, moved };
}

export function lockActiveCapsule(
  state: GameEngineState,
  dropBonus = 0
): GameEngineState {
  if (!state.activeCapsule) return state;
  const next = cloneGrid(state.grid);
  const segments = getCapsuleSegments(state.activeCapsule);
  let seq = state.nextEntitySeq;

  for (const seg of segments) {
    next[seg.y][seg.x] = {
      id: `c-${seq++}`,
      kind: 'capsule',
      color: seg.color,
      connect: seg.connect,
      variant: 0,
    };
  }

  const newScore = state.score + dropBonus;
  return {
    ...state,
    grid: next,
    activeCapsule: null,
    phase: 'resolving',
    comboChain: 0,
    turnVirusesCleared: 0,
    capsulesUsed: state.capsulesUsed + 1,
    score: newScore,
    bestScore: Math.max(state.bestScore, newScore),
    nextEntitySeq: seq,
  };
}

export function hardDropCapsule(state: GameEngineState): { state: GameEngineState; rowsDropped: number } {
  if (state.phase !== 'falling' || !state.activeCapsule) {
    return { state, rowsDropped: 0 };
  }
  const ghost = getGhostCapsule(state.grid, state.activeCapsule);
  const rowsDropped = Math.max(0, ghost.y - state.activeCapsule.y);
  const droppedState: GameEngineState = {
    ...state,
    activeCapsule: ghost,
  };
  return {
    state: lockActiveCapsule(droppedState, rowsDropped * 2),
    rowsDropped,
  };
}

export function spawnNextCapsule(
  state: GameEngineState,
  rng: () => number = Math.random
): GameEngineState {
  // Resume an already-falling capsule if a surge match interrupted falling to resolve
  if (state.activeCapsule) {
    let resumed = state.activeCapsule;
    if (!canPlaceCapsuleAt(state.grid, resumed.x, resumed.y, resumed.rotation)) {
      const nudgedY = Math.max(0, resumed.y - 1);
      if (!canPlaceCapsuleAt(state.grid, resumed.x, nudgedY, resumed.rotation)) {
        return {
          ...state,
          activeCapsule: null,
          phase: 'lost',
        };
      }
      resumed = { ...resumed, y: nudgedY };
    }
    return {
      ...state,
      activeCapsule: resumed,
      phase: 'falling',
    };
  }

  // Check puzzle capsule budget exhaustion
  if (state.mode === 'puzzle' && state.capsuleBudget !== null && state.capsulesUsed >= state.capsuleBudget) {
    if (state.virusesRemaining > 0) {
      return { ...state, activeCapsule: null, phase: 'lost' };
    }
  }

  let seq = state.nextEntitySeq;
  let upcomingPair = pickRandomPair(rng);

  if (state.mode === 'puzzle') {
    const puzzle = PUZZLE_STAGES[(state.stage - 1) % PUZZLE_STAGES.length];
    const nextIdx = state.capsulesUsed + 1;
    if (nextIdx < puzzle.sequence.length) {
      upcomingPair = puzzle.sequence[nextIdx];
    }
  }

  const candidate: ActiveCapsule = {
    id: `cap-${seq++}`,
    x: SPAWN_X,
    y: 1,
    rotation: 0,
    colors: state.nextCapsule,
  };

  if (!canPlaceCapsuleAt(state.grid, candidate.x, candidate.y, candidate.rotation)) {
    return {
      ...state,
      activeCapsule: null,
      phase: 'lost',
      nextEntitySeq: seq,
    };
  }

  return {
    ...state,
    activeCapsule: candidate,
    nextCapsule: upcomingPair,
    phase: 'falling',
    nextEntitySeq: seq,
  };
}

export function stepResolution(
  state: GameEngineState,
  rng: () => number = Math.random
): {
  state: GameEngineState;
  event: 'cleared' | 'gravity' | 'spawned' | 'won' | 'lost' | 'wave_cleared';
  clearedCount: number;
} {
  if (state.phase !== 'resolving') {
    return { state, event: 'spawned', clearedCount: 0 };
  }

  // 1. Check for 4-in-a-row matches
  const matches = findFourInARowMatches(state.grid);
  if (matches.length > 0) {
    const chain = state.comboChain + 1;
    const diffConfig = DIFFICULTY_CONFIGS[state.difficulty];
    const {
      grid,
      virusesCleared,
      capsulesCleared,
      bursts,
      nextSeq,
    } = clearMatchesAndBreakLinks(state.grid, matches, state.nextEntitySeq);

    const chainMult = Math.pow(2, chain - 1);
    const pointsEarned = Math.round(
      (virusesCleared * 100 + capsulesCleared * 25) * chainMult * diffConfig.scoreMultiplier
    );
    const nextScore = state.score + pointsEarned;
    const remaining = countViruses(grid);

    const avgX = matches.reduce((sum, m) => sum + m.x, 0) / matches.length;
    const avgY = matches.reduce((sum, m) => sum + m.y, 0) / matches.length;
    const dominantBurst = bursts.find((b) => b.kind === 'virus') ?? bursts[0];
    const popupSeq = nextSeq + 1;

    const updated: GameEngineState = {
      ...state,
      grid,
      score: nextScore,
      bestScore: Math.max(state.bestScore, nextScore),
      virusesRemaining: remaining,
      virusesCleared: state.virusesCleared + virusesCleared,
      turnVirusesCleared: state.turnVirusesCleared + virusesCleared,
      comboChain: chain,
      maxCombo: Math.max(state.maxCombo, chain),
      lastPopBursts: bursts,
      lastClearPopup: {
        id: `popup-${nextSeq}`,
        x: avgX,
        y: avgY,
        points: pointsEarned,
        comboChain: chain,
        chainMultiplier: chainMult,
        virusesCleared,
        color: dominantBurst?.color ?? 'yellow',
      },
      scoreHistory: [...state.scoreHistory.slice(-29), nextScore],
      nextEntitySeq: popupSeq,
    };

    return {
      state: updated,
      event: 'cleared',
      clearedCount: matches.length,
    };
  }

  // 2. Apply one gravity step for floating capsules
  const grav = applyGravityStep(state.grid);
  if (grav.moved) {
    return {
      state: { ...state, grid: grav.grid, lastPopBursts: [], lastClearPopup: null },
      event: 'gravity',
      clearedCount: 0,
    };
  }

  // 3. No more matches and nothing falling -> check win / wave clear
  if (state.virusesRemaining === 0) {
    if (state.mode === 'classic' || state.mode === 'puzzle') {
      const clearBonus = 500;
      const finalScore = state.score + clearBonus;
      return {
        state: {
          ...state,
          score: finalScore,
          bestScore: Math.max(state.bestScore, finalScore),
          scoreHistory: [...state.scoreHistory.slice(-29), finalScore],
          phase: 'won',
          lastPopBursts: [],
          lastClearPopup: null,
        },
        event: 'won',
        clearedCount: 0,
      };
    } else {
      // Timed, Infinite, or Sprint: spawn a fresh wave with a wave clear bonus!
      const nextWave = state.wave + 1;
      const bonus = 300 * state.wave;
      const nextScore = state.score + bonus;
      const diffConfig = DIFFICULTY_CONFIGS[state.difficulty];
      const virusTarget = Math.min(44, diffConfig.baseViruses + nextWave * 2);
      const populated = populateRandomViruses(state.grid, virusTarget, BOARD_ROWS - 9, rng, state.nextEntitySeq);
      const withWave: GameEngineState = {
        ...state,
        grid: populated.grid,
        wave: nextWave,
        score: nextScore,
        bestScore: Math.max(state.bestScore, nextScore),
        virusesRemaining: countViruses(populated.grid),
        initialViruses: countViruses(populated.grid),
        scoreHistory: [...state.scoreHistory.slice(-29), nextScore],
        nextEntitySeq: populated.nextSeq,
        lastPopBursts: [],
        lastClearPopup: null,
      };
      const spawned = spawnNextCapsule(withWave, rng);
      return {
        state: spawned,
        event: spawned.phase === 'lost' ? 'lost' : 'wave_cleared',
        clearedCount: 0,
      };
    }
  }

  // 4. Spawn next capsule
  const spawned = spawnNextCapsule(state, rng);
  return {
    state: { ...spawned, lastPopBursts: [], lastClearPopup: null },
    event: spawned.phase === 'lost' ? 'lost' : 'spawned',
    clearedCount: 0,
  };
}

export function advanceSprintEscalation(
  state: GameEngineState,
  dtMs: number
): { state: GameEngineState; escalated: boolean } {
  if (state.mode !== 'sprint' || state.phase === 'won' || state.phase === 'lost' || dtMs <= 0) {
    return { state, escalated: false };
  }

  const nextElapsed = state.elapsedMs + dtMs;
  let progress = state.sprintEscalationProgressMs + dtMs;
  let nextLevel = state.sprintLevel;
  let escalated = false;

  while (progress >= SPRINT_ESCALATION_MS) {
    progress -= SPRINT_ESCALATION_MS;
    nextLevel++;
    escalated = true;
  }

  if (!escalated) {
    return {
      state: {
        ...state,
        elapsedMs: nextElapsed,
        sprintEscalationProgressMs: progress,
      },
      escalated: false,
    };
  }

  const factor = Math.pow(0.82, nextLevel - 1);
  const nextDropInterval = Math.max(110, Math.round(state.baseDropIntervalMs * factor));
  const nextSurgeInterval = Math.max(3500, Math.round(state.baseSurgeIntervalMs * factor));

  return {
    state: {
      ...state,
      elapsedMs: nextElapsed,
      sprintLevel: nextLevel,
      sprintEscalationProgressMs: progress,
      dropIntervalMs: nextDropInterval,
      surgeIntervalMs: nextSurgeInterval,
    },
    escalated: true,
  };
}

export function triggerInfiniteSurge(
  state: GameEngineState,
  rng: () => number = Math.random
): { state: GameEngineState; overflowed: boolean } {
  if ((state.mode !== 'infinite' && state.mode !== 'sprint') || state.phase === 'won' || state.phase === 'lost') {
    return { state, overflowed: false };
  }

  // Check if row 1 already has any cells -> pushing up would overflow neck
  for (let x = 0; x < BOARD_COLS; x++) {
    if (state.grid[0][x] !== null || state.grid[1][x] !== null) {
      return {
        state: { ...state, activeCapsule: null, phase: 'lost' },
        overflowed: true,
      };
    }
  }

  const next = createEmptyGrid();
  for (let y = 1; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      next[y - 1][x] = state.grid[y][x];
    }
  }

  // Add viruses on the floor, leaving half the columns open.
  let seq = state.nextEntitySeq;
  const allCols = Array.from({ length: BOARD_COLS }, (_, i) => i);
  for (let i = allCols.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [allCols[i], allCols[j]] = [allCols[j], allCols[i]];
  }
  const spawnCount = Math.max(4, Math.floor(BOARD_COLS / 2));
  const cols = allCols.slice(0, spawnCount);
  for (const x of cols) {
    const offset = Math.floor(rng() * VIRUS_COLORS.length);
    let chosenColor = VIRUS_COLORS[offset];
    for (let i = 0; i < VIRUS_COLORS.length; i++) {
      const candidateColor = VIRUS_COLORS[(offset + i) % VIRUS_COLORS.length];
      if (!wouldCreateThreeInRow(next, x, BOARD_ROWS - 1, candidateColor)) {
        chosenColor = candidateColor;
        break;
      }
    }
    next[BOARD_ROWS - 1][x] = {
      id: `v-${seq++}`,
      kind: 'virus',
      color: chosenColor,
      connect: 'none',
      variant: Math.floor(rng() * 3),
    };
  }

  // If active capsule collides after surge, nudge it up 1 if possible
  let active = state.activeCapsule;
  if (active && !canPlaceCapsuleAt(next, active.x, active.y, active.rotation)) {
    const nudgedY = active.y - 1;
    if (canPlaceCapsuleAt(next, active.x, nudgedY, active.rotation)) {
      active = { ...active, y: nudgedY };
    } else {
      return {
        state: {
          ...state,
          grid: next,
          activeCapsule: null,
          phase: 'lost',
          virusesRemaining: countViruses(next),
          nextEntitySeq: seq,
        },
        overflowed: true,
      };
    }
  }

  // Invariant: never remain in 'falling' if the shifted/spawned row created a 4-in-a-row match
  const hasSurgeMatch = hasFourInARowMatch(next);

  return {
    state: {
      ...state,
      grid: next,
      activeCapsule: active,
      phase: hasSurgeMatch ? 'resolving' : state.phase,
      comboChain: hasSurgeMatch ? 0 : state.comboChain,
      turnVirusesCleared: hasSurgeMatch ? 0 : state.turnVirusesCleared,
      virusesRemaining: countViruses(next),
      surgeProgressMs: 0,
      nextEntitySeq: seq,
    },
    overflowed: false,
  };
}

export function changeDifficultyMidStage(
  state: GameEngineState,
  nextDifficulty: Difficulty
): GameEngineState {
  if (state.difficulty === nextDifficulty) return state;

  const diffConfig = DIFFICULTY_CONFIGS[nextDifficulty];
  const baseDropIntervalMs = Math.max(170, diffConfig.dropIntervalMs - (state.stage - 1) * 28);
  const baseSurgeIntervalMs =
    state.mode === 'sprint'
      ? nextDifficulty === 'easy'
        ? 16_000
        : nextDifficulty === 'normal'
          ? 12_000
          : 9_000
      : diffConfig.surgeIntervalMs;

  const sprintFactor = state.mode === 'sprint' ? Math.pow(0.82, state.sprintLevel - 1) : 1;
  const dropIntervalMs = Math.max(110, Math.round(baseDropIntervalMs * sprintFactor));
  const surgeIntervalMs = Math.max(3500, Math.round(baseSurgeIntervalMs * sprintFactor));

  return {
    ...state,
    difficulty: nextDifficulty,
    baseDropIntervalMs,
    baseSurgeIntervalMs,
    dropIntervalMs,
    surgeIntervalMs,
    surgeProgressMs: Math.min(state.surgeProgressMs, Math.max(0, surgeIntervalMs - 1)),
  };
}
