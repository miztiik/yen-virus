import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceSprintEscalation,
  applyGravityStep,
  changeDifficultyMidStage,
  clearMatchesAndBreakLinks,
  createEmptyGrid,
  createInitialGameState,
  findFourInARowMatches,
  hardDropCapsule,
  moveCapsule,
  rotateCapsule,
  stepResolution,
  triggerInfiniteSurge,
  SPAWN_X,
} from './engine';
import { computeBoardAnalytics } from './boardWorker';
import { BOARD_COLS, BOARD_ROWS } from './types';

const FLOOR = BOARD_ROWS - 1;

test('initial board creates valid viruses without pre-existing 4-in-a-row matches', () => {
  const state = createInitialGameState({
    sessionId: 'test-1',
    mode: 'classic',
    difficulty: 'normal',
    stage: 1,
    seed: 42,
  });
  assert.equal(BOARD_COLS, 14);
  assert.equal(SPAWN_X, 6);
  assert.equal(state.grid[0].length, 14);
  assert.equal(state.grid.length, 28);
  assert.ok(state.virusesRemaining > 0);
  assert.ok(state.grid.slice(0, BOARD_ROWS - 6).every((row) => row.every((cell) => cell === null)));
  assert.equal(findFourInARowMatches(state.grid).length, 0);
  assert.equal(state.activeCapsule?.x, 6);
});

test('Puzzle Lab keeps its authored viruses and capsules next to the floor', () => {
  for (const stage of [1, 2, 3, 4]) {
    const state = createInitialGameState({
      sessionId: `puzzle-floor-${stage}`,
      mode: 'puzzle',
      difficulty: 'normal',
      stage,
      seed: 1,
    });
    assert.ok(state.grid[FLOOR].some((cell) => cell?.kind === 'virus'));
    assert.ok(state.grid.slice(0, FLOOR - 2).every((row) => row.every((cell) => cell === null)));
    if (stage === 2) {
      assert.equal(state.grid[FLOOR - 2][6]?.kind, 'capsule');
      assert.equal(state.grid[FLOOR - 1][5]?.kind, 'capsule');
    }
  }
});

test('capsule movement respects walls and obstacles', () => {
  let state = createInitialGameState({
    sessionId: 'test-2',
    mode: 'classic',
    difficulty: 'easy',
    seed: 7,
  });
  for (let i = 0; i < 10; i++) {
    state = moveCapsule(state, -1, 0).state;
  }
  assert.equal(state.activeCapsule?.x, 0);

  for (let i = 0; i < 15; i++) {
    state = moveCapsule(state, 1, 0).state;
  }
  // Horizontal width is 2, so max x is BOARD_COLS - 2 (10 for 12-col beaker)
  assert.equal(state.activeCapsule?.x, BOARD_COLS - 2);
});

test('capsule rotation performs wall kick at right edge', () => {
  let state = createInitialGameState({
    sessionId: 'test-3',
    mode: 'classic',
    difficulty: 'easy',
    seed: 99,
  });
  // Rotate to vertical, move to right wall (BOARD_COLS - 1), then rotate back to horizontal (requires left kick)
  state = rotateCapsule(state, 1).state;
  assert.equal(state.activeCapsule?.rotation, 1);

  for (let i = 0; i < 10; i++) {
    state = moveCapsule(state, 1, 0).state;
  }
  assert.equal(state.activeCapsule?.x, BOARD_COLS - 1);

  const rotatedBack = rotateCapsule(state, 1);
  assert.equal(rotatedBack.rotated, true);
  assert.equal(rotatedBack.state.activeCapsule?.x, BOARD_COLS - 2);
});

test('4-in-a-row horizontal match clears virus and breaks capsule link so remaining half falls', () => {
  const grid = createEmptyGrid();
  grid[FLOOR][0] = { id: 'v1', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR][1] = { id: 'v2', kind: 'virus', color: 'red', connect: 'none', variant: 1 };
  grid[FLOOR][2] = { id: 'c1', kind: 'capsule', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR][3] = { id: 'c2', kind: 'capsule', color: 'red', connect: 'up', variant: 0 };
  grid[FLOOR - 1][3] = { id: 'c3', kind: 'capsule', color: 'blue', connect: 'down', variant: 0 };

  const matches = findFourInARowMatches(grid);
  assert.equal(matches.length, 4);

  const cleared = clearMatchesAndBreakLinks(grid, matches, 10);
  assert.equal(cleared.virusesCleared, 2);
  assert.equal(cleared.capsulesCleared, 2);
  assert.equal(cleared.grid[FLOOR - 1][3]?.connect, 'none');

  const grav = applyGravityStep(cleared.grid);
  assert.equal(grav.moved, true);
  assert.equal(grav.grid[FLOOR][3]?.id, 'c3');
});

test('horizontal paired capsule does not fall if one side is supported by a virus', () => {
  const grid = createEmptyGrid();
  grid[FLOOR - 1][2] = { id: 'c1', kind: 'capsule', color: 'yellow', connect: 'right', variant: 0 };
  grid[FLOOR - 1][3] = { id: 'c2', kind: 'capsule', color: 'blue', connect: 'left', variant: 0 };
  grid[FLOOR][2] = { id: 'v1', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  const grav = applyGravityStep(grid);
  assert.equal(grav.moved, false);
  assert.equal(grav.grid[FLOOR - 1][2]?.id, 'c1');
});

test('hard drop locks capsule and resolution detects puzzle victory when last virus clears', () => {
  const grid = createEmptyGrid();
  grid[FLOOR][3] = { id: 'v1', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR - 1][3] = { id: 'v2', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR - 2][3] = { id: 'v3', kind: 'virus', color: 'red', connect: 'none', variant: 0 };

  let state = createInitialGameState({
    sessionId: 'test-win',
    mode: 'classic',
    difficulty: 'easy',
    seed: 1,
  });
  state = {
    ...state,
    grid,
    virusesRemaining: 3,
    initialViruses: 3,
    activeCapsule: {
      id: 'cap-win',
      x: 3,
      y: 1,
      rotation: 1,
      colors: ['red', 'blue'],
    },
  };

  state = hardDropCapsule(state).state;
  assert.equal(state.phase, 'resolving');

  const step1 = stepResolution(state);
  assert.equal(step1.event, 'cleared');
  assert.equal(step1.state.virusesRemaining, 0);

  // The remaining blue half falls to the floor before victory.
  let res = stepResolution(step1.state);
  let steps = 0;
  while (res.event === 'gravity' && steps < 10) {
    res = stepResolution(res.state);
    steps++;
  }
  assert.equal(res.event, 'won');
  assert.equal(res.state.phase, 'won');
  assert.equal(res.state.grid[FLOOR][3]?.color, 'blue');
});

test('infinite surge shifts rows up and triggers loss if neck is full', () => {
  let state = createInitialGameState({
    sessionId: 'test-surge',
    mode: 'infinite',
    difficulty: 'normal',
    seed: 5,
  });
  const surged = triggerInfiniteSurge(state, () => 0.25);
  assert.equal(surged.overflowed, false);
  assert.equal(surged.state.grid[FLOOR].filter((cell) => cell?.kind === 'virus').length, 7);
  assert.deepEqual(surged.state.grid[FLOOR - 1], state.grid[FLOOR]);

  // Block row 1 to simulate full bottle
  const fullGrid = createEmptyGrid();
  fullGrid[1][4] = { id: 'block', kind: 'capsule', color: 'blue', connect: 'none', variant: 0 };
  const overflow = triggerInfiniteSurge({ ...state, grid: fullGrid }, () => 0.5);
  assert.equal(overflow.overflowed, true);
  assert.equal(overflow.state.phase, 'lost');
});

test('bottom-row 4-in-a-row match with two red capsule halves and two red viruses clears immediately on lock', () => {
  const grid = createEmptyGrid();
  grid[FLOOR - 1][2] = { id: 'v-r14', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR - 1][3] = { id: 'c-b1', kind: 'capsule', color: 'blue', connect: 'right', variant: 0 };
  grid[FLOOR - 1][4] = { id: 'c-b2', kind: 'capsule', color: 'blue', connect: 'left', variant: 0 };
  grid[FLOOR - 1][5] = { id: 'v-b14', kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
  grid[FLOOR][2] = { id: 'v-r15a', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR][3] = { id: 'v-r15b', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR][4] = { id: 'v-b15', kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
  grid[FLOOR][5] = { id: 'v-r15c', kind: 'virus', color: 'red', connect: 'none', variant: 0 };

  let state = createInitialGameState({
    sessionId: 'test-screenshot-case',
    mode: 'classic',
    difficulty: 'easy',
    seed: 1,
  });
  state = {
    ...state,
    grid,
    virusesRemaining: 6,
    initialViruses: 6,
    activeCapsule: {
      id: 'cap-red',
      x: 0,
      y: FLOOR - 5,
      rotation: 0,
      colors: ['red', 'red'],
    },
  };

  const dropped = hardDropCapsule(state).state;
  assert.equal(dropped.grid[FLOOR][0]?.kind, 'capsule');
  const resolved = stepResolution(dropped);
  assert.equal(resolved.event, 'cleared');
  assert.equal(resolved.clearedCount, 4);
  assert.ok(resolved.state.grid[FLOOR].slice(0, 4).every((cell) => cell === null));
  assert.equal(resolved.state.virusesRemaining, 4);
});

test('vertical 4-yellow stack clears immediately on lock and infinite surge matches resolve while preserving active capsule', () => {
  // Case A: Dropping vertical [yellow/yellow] onto [yellow|red] + [yellow virus] in column 1
  const grid = createEmptyGrid();
  grid[FLOOR][1] = { id: 'v-y15', kind: 'virus', color: 'yellow', connect: 'none', variant: 0 };
  grid[FLOOR - 1][1] = { id: 'c-y14', kind: 'capsule', color: 'yellow', connect: 'right', variant: 0 };
  grid[FLOOR - 1][2] = { id: 'c-r14', kind: 'capsule', color: 'red', connect: 'left', variant: 0 };

  let state = createInitialGameState({
    sessionId: 'test-vertical-yellow',
    mode: 'classic',
    difficulty: 'normal',
    seed: 1,
  });
  state = {
    ...state,
    grid,
    virusesRemaining: 1,
    initialViruses: 1,
    activeCapsule: {
      id: 'cap-yy',
      x: 1,
      y: 2,
      rotation: 1,
      colors: ['yellow', 'yellow'],
    },
  };

  const dropped = hardDropCapsule(state).state;
  assert.ok(dropped.grid.slice(FLOOR - 3).every((row) => row[1]?.color === 'yellow'));

  const resolved = stepResolution(dropped);
  assert.equal(resolved.event, 'cleared');
  assert.equal(resolved.clearedCount, 4);
  assert.ok(resolved.state.grid.slice(FLOOR - 3).every((row) => row[1] === null));
  assert.equal(resolved.state.grid[FLOOR - 1][2]?.connect, 'none');

  // Case B: A surge pushes the yellow stack up; any new matches must resolve.
  const surgeGrid = createEmptyGrid();
  surgeGrid[FLOOR][1] = { id: 'c-bot-y', kind: 'capsule', color: 'yellow', connect: 'right', variant: 0 };
  surgeGrid[FLOOR][2] = { id: 'c-bot-r', kind: 'capsule', color: 'red', connect: 'left', variant: 0 };
  surgeGrid[FLOOR - 1][1] = { id: 'c-mid-y', kind: 'capsule', color: 'yellow', connect: 'up', variant: 0 };
  surgeGrid[FLOOR - 2][1] = { id: 'c-top-y', kind: 'capsule', color: 'yellow', connect: 'down', variant: 0 };
  surgeGrid[FLOOR][0] = { id: 'v-b0', kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
  surgeGrid[FLOOR - 1][0] = { id: 'v-b0b', kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
  surgeGrid[FLOOR - 2][0] = { id: 'v-r0', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  const activeFalling = {
    id: 'cap-active-falling',
    x: 4,
    y: 3,
    rotation: 0 as const,
    colors: ['red', 'blue'] as ['red', 'blue'],
  };
  let infState = createInitialGameState({
    sessionId: 'test-surge-match',
    mode: 'infinite',
    difficulty: 'normal',
    seed: 2,
  });
  infState = {
    ...infState,
    grid: surgeGrid,
    activeCapsule: activeFalling,
    phase: 'falling',
  };

  // Run surge across multiple seeds; no surged state in 'falling' may ever contain an uncleared 4-in-a-row!
  for (let s = 0; s < 30; s++) {
    let seedVal = s + 1;
    const rng = () => {
      seedVal = (seedVal * 1664525 + 1013904223) >>> 0;
      return seedVal / 4294967296;
    };
    const surged = triggerInfiniteSurge(infState, rng);
    assert.equal(surged.overflowed, false);
    if (surged.state.phase === 'falling') {
      assert.equal(findFourInARowMatches(surged.state.grid).length, 0);
    } else if (surged.state.phase === 'resolving') {
      assert.ok(findFourInARowMatches(surged.state.grid).length >= 4);
      const stepClear = stepResolution(surged.state, rng);
      assert.equal(stepClear.event, 'cleared');
      // After resolving settles, activeFalling resumes cleanly
      let nextStep = stepResolution(stepClear.state, rng);
      let guard = 0;
      while (nextStep.event === 'gravity' && guard < 10) {
        nextStep = stepResolution(nextStep.state, rng);
        guard++;
      }
      assert.equal(nextStep.state.phase, 'falling');
      assert.equal(nextStep.state.activeCapsule?.id, 'cap-active-falling');
    }
  }
});

test('stepResolution emits lastClearPopup with floating multiplier and resets it after gravity/spawn', () => {
  // Set up a 2x combo: clearing horizontal reds lets floating blue capsule half drop onto 3 blues
  const comboGrid = createEmptyGrid();
  comboGrid[FLOOR - 3][0] = { id: 'v-r1', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  comboGrid[FLOOR - 3][1] = { id: 'v-r2', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  comboGrid[FLOOR - 3][2] = { id: 'v-r3', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  comboGrid[FLOOR - 4][3] = { id: 'c-b-top', kind: 'capsule', color: 'blue', connect: 'down', variant: 0 };
  comboGrid[FLOOR - 3][3] = { id: 'c-r-bot', kind: 'capsule', color: 'red', connect: 'up', variant: 0 };
  comboGrid[FLOOR - 2][3] = { id: 'v-b1', kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
  comboGrid[FLOOR - 1][3] = { id: 'v-b2', kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
  comboGrid[FLOOR][3] = { id: 'v-b3', kind: 'virus', color: 'blue', connect: 'none', variant: 0 };

  let state = createInitialGameState({
    sessionId: 'test-popup-combo',
    mode: 'classic',
    difficulty: 'easy',
    seed: 1,
  });
  state = {
    ...state,
    grid: comboGrid,
    virusesRemaining: 6,
    initialViruses: 6,
    phase: 'resolving',
    activeCapsule: null,
  };

  // Step 1: Red clear (x1 multiplier)
  const step1 = stepResolution(state);
  assert.equal(step1.event, 'cleared');
  assert.equal(step1.state.lastClearPopup?.comboChain, 1);
  assert.equal(step1.state.lastClearPopup?.chainMultiplier, 1);
  assert.equal(step1.state.lastClearPopup?.points, 325);
  assert.equal(step1.state.lastPopBursts.length, 4);

  // Step 2: The blue half drops one row, clearing the popup.
  const step2 = stepResolution(step1.state);
  assert.equal(step2.event, 'gravity');
  assert.equal(step2.state.lastClearPopup, null);

  // Step 3: Blue combo clear (x2 multiplier!)
  const step3 = stepResolution(step2.state);
  assert.equal(step3.event, 'cleared');
  assert.equal(step3.state.lastClearPopup?.comboChain, 2);
  assert.equal(step3.state.lastClearPopup?.chainMultiplier, 2);
  assert.equal(step3.state.lastClearPopup?.points, 650);
  assert.equal(step3.state.lastClearPopup?.color, 'blue');
});

test('horizontal Yellow-Blue dropped onto vertical Yellow-Yellow + Yellow virus clears all 4 yellow cells and drops Blue half', () => {
  const grid = createEmptyGrid();
  grid[FLOOR][4] = { id: 'v-r15', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR - 1][4] = { id: 'v-r14', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR - 2][4] = { id: 'v-y13', kind: 'virus', color: 'yellow', connect: 'none', variant: 0 };
  grid[FLOOR - 3][4] = { id: 'c-y12', kind: 'capsule', color: 'yellow', connect: 'up', variant: 0 };
  grid[FLOOR - 4][4] = { id: 'c-y11', kind: 'capsule', color: 'yellow', connect: 'down', variant: 0 };

  let state = createInitialGameState({
    sessionId: 'test-4-yellow-vertical',
    mode: 'classic',
    difficulty: 'normal',
    seed: 12,
  });
  state = {
    ...state,
    grid,
    virusesRemaining: 3,
    initialViruses: 3,
    activeCapsule: {
      id: 'cap-yb',
      x: 4,
      y: 2,
      rotation: 0,
      colors: ['yellow', 'blue'],
    },
  };

  const dropped = hardDropCapsule(state).state;
  assert.equal(dropped.grid[FLOOR - 5][4]?.color, 'yellow');
  assert.equal(dropped.grid[FLOOR - 5][5]?.color, 'blue');

  const cleared = stepResolution(dropped);
  assert.equal(cleared.event, 'cleared');
  assert.equal(cleared.clearedCount, 4);
  assert.ok(cleared.state.grid.slice(FLOOR - 5, FLOOR - 1).every((row) => row[4] === null));
  assert.equal(cleared.state.grid[FLOOR - 5][5]?.connect, 'none');

  // The remaining blue half falls to the floor.
  let res = stepResolution(cleared.state);
  let guard = 0;
  while (res.event === 'gravity' && guard < 10) {
    res = stepResolution(res.state);
    guard++;
  }
  assert.equal(res.state.grid[FLOOR][5]?.color, 'blue');
  assert.equal(res.state.phase, 'falling');
});

test('Sprint mode increases gravity and virus spawn rate every 30 seconds and supports surges', () => {
  const initial = createInitialGameState({
    sessionId: 'test-sprint',
    mode: 'sprint',
    difficulty: 'normal',
    seed: 55,
  });
  assert.equal(initial.sprintLevel, 1);
  assert.equal(initial.elapsedMs, 0);
  const startDrop = initial.dropIntervalMs;
  const startSurge = initial.surgeIntervalMs;

  // Advance 20s -> still Lv 1
  const t20 = advanceSprintEscalation(initial, 20_000);
  assert.equal(t20.escalated, false);
  assert.equal(t20.state.sprintLevel, 1);
  assert.equal(t20.state.dropIntervalMs, startDrop);

  // Advance another 10s (total 30s) -> ramps to Lv 2 with faster gravity and spawn rate
  const t30 = advanceSprintEscalation(t20.state, 10_000);
  assert.equal(t30.escalated, true);
  assert.equal(t30.state.sprintLevel, 2);
  assert.ok(t30.state.dropIntervalMs < startDrop);
  assert.ok(t30.state.surgeIntervalMs < startSurge);

  // Advance 30s more -> ramps to Lv 3 even faster
  const t60 = advanceSprintEscalation(t30.state, 30_000);
  assert.equal(t60.escalated, true);
  assert.equal(t60.state.sprintLevel, 3);
  assert.ok(t60.state.dropIntervalMs < t30.state.dropIntervalMs);
  assert.ok(t60.state.surgeIntervalMs < t30.state.surgeIntervalMs);

  const surged = triggerInfiniteSurge(t60.state, () => 0.3);
  assert.equal(surged.overflowed, false);
  assert.ok(surged.state.virusesRemaining > t60.state.virusesRemaining);
});

test('4-in-a-row clearing works reliably across all 5 modes including Puzzle final capsule', () => {
  const modes = ['classic', 'timed', 'infinite', 'sprint', 'puzzle'] as const;

  for (const mode of modes) {
    const grid = createEmptyGrid();
    grid[FLOOR][4] = { id: `v-${mode}-1`, kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
    grid[FLOOR - 1][4] = { id: `v-${mode}-2`, kind: 'virus', color: 'blue', connect: 'none', variant: 0 };
    grid[FLOOR - 2][4] = { id: `v-${mode}-3`, kind: 'virus', color: 'blue', connect: 'none', variant: 0 };

    let state = createInitialGameState({
      sessionId: `test-all-modes-${mode}`,
      mode,
      difficulty: 'normal',
      stage: 1,
      seed: 10,
    });

    state = {
      ...state,
      grid,
      virusesRemaining: 3,
      initialViruses: 3,
      // Even on the final capsule in Puzzle mode, clearing the last virus must win instead of losing
      capsulesUsed: mode === 'puzzle' && state.capsuleBudget ? state.capsuleBudget - 1 : 0,
      activeCapsule: {
        id: `cap-${mode}`,
        x: 4,
        y: 2,
        rotation: 1,
        colors: ['blue', 'red'],
      },
    };

    const dropped = hardDropCapsule(state).state;
    assert.equal(dropped.phase, 'resolving', `${mode} should enter resolving after lock`);

    const cleared = stepResolution(dropped);
    assert.equal(cleared.event, 'cleared', `${mode} should clear 4-in-a-row blue stack`);
    assert.equal(cleared.clearedCount, 4);
    assert.equal(cleared.state.virusesRemaining, 0);
    assert.ok(cleared.state.grid.slice(FLOOR - 3).every((row) => row[4] === null));

    // Let the remaining red half fall to the floor before the mode settles.
    let res = stepResolution(cleared.state);
    let guard = 0;
    while (res.event === 'gravity' && guard < 10) {
      res = stepResolution(res.state);
      guard++;
    }
    if (mode === 'classic' || mode === 'puzzle') {
      assert.equal(res.event, 'won', `${mode} should win after clearing all viruses`);
      assert.equal(res.state.phase, 'won');
    } else {
      assert.equal(res.event, 'wave_cleared', `${mode} should spawn next wave after clearing all viruses`);
      assert.equal(res.state.phase, 'falling');
      assert.ok(res.state.grid.slice(0, BOARD_ROWS - 9).every((row) => row.every((cell) => cell === null)));
    }
  }
});

test('3 stacked same-color capsules + 1 diagonal adjacent-column virus do not clear, while 4 aligned + T-junction clear completely', () => {
  const grid = createEmptyGrid();
  // Col 8 has 3 red capsule halves; Col 9 has 1 red virus (diagonal below, NOT in col 8)
  grid[7][8] = { id: 'c-r1', kind: 'capsule', color: 'red', connect: 'left', variant: 0 };
  grid[8][8] = { id: 'c-r2', kind: 'capsule', color: 'red', connect: 'right', variant: 0 };
  grid[9][8] = { id: 'c-r3', kind: 'capsule', color: 'red', connect: 'left', variant: 0 };
  grid[10][9] = { id: 'v-r-diag', kind: 'virus', color: 'red', connect: 'none', variant: 2 };

  assert.equal(findFourInARowMatches(grid).length, 0);

  // Adding a 4th red directly in col 8 AND 3 more horizontally in row 7 (T-junction) clears all 7 aligned cells, leaving col 9 untouched
  grid[10][8] = { id: 'v-r4', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[7][9] = { id: 'c-r4', kind: 'capsule', color: 'red', connect: 'none', variant: 0 };
  grid[7][10] = { id: 'c-r5', kind: 'capsule', color: 'red', connect: 'none', variant: 0 };
  grid[7][11] = { id: 'c-r6', kind: 'capsule', color: 'red', connect: 'none', variant: 0 };

  const matches = findFourInARowMatches(grid);
  assert.equal(matches.length, 7);
  const cleared = clearMatchesAndBreakLinks(grid, matches, 20);
  assert.equal(cleared.virusesCleared, 1);
  assert.equal(cleared.capsulesCleared, 6);
  assert.equal(cleared.grid[10][8], null);
  assert.equal(cleared.grid[10][9]?.id, 'v-r-diag');
});

test('changeDifficultyMidStage updates drop and surge speed without resetting board or score', () => {
  const start = createInitialGameState({
    sessionId: 'test-mid-diff',
    mode: 'sprint',
    difficulty: 'easy',
    stage: 1,
    seed: 77,
  });
  const withScore = { ...start, score: 450, sprintLevel: 2 };
  const switched = changeDifficultyMidStage(withScore, 'fast');
  assert.equal(switched.difficulty, 'fast');
  assert.equal(switched.score, 450);
  assert.equal(switched.virusesRemaining, withScore.virusesRemaining);
  assert.equal(switched.grid, withScore.grid);
  assert.ok(switched.dropIntervalMs < withScore.dropIntervalMs);
  assert.ok(switched.surgeIntervalMs < withScore.surgeIntervalMs);
});

test('computeBoardAnalytics accurately counts colors and neck danger', () => {
  const grid = createEmptyGrid();
  grid[FLOOR][0] = { id: 'v1', kind: 'virus', color: 'red', connect: 'none', variant: 0 };
  grid[FLOOR - 1][1] = { id: 'v2', kind: 'virus', color: 'yellow', connect: 'none', variant: 1 };
  grid[FLOOR - 5][2] = { id: 'c1', kind: 'capsule', color: 'blue', connect: 'none', variant: 0 };
  const safe = computeBoardAnalytics(grid);
  assert.deepEqual(safe.colorCounts, { red: 1, yellow: 1, blue: 0 });
  assert.equal(safe.virusesRemaining, 2);
  assert.equal(safe.neckDanger, false);

  grid[3][6] = { id: 'c2', kind: 'capsule', color: 'red', connect: 'none', variant: 0 };
  const danger = computeBoardAnalytics(grid);
  assert.equal(danger.neckDanger, true);
  assert.equal(danger.highestOccupiedRow, 3);
});
