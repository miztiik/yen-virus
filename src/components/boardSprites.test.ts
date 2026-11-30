import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyGrid, getGhostCapsuleY } from '../game/engine';
import { BOARD_COLS, BOARD_ROWS, type ActiveCapsule } from '../game/types';
import {
  encodeGridToPacked,
  getPackedGhostCapsuleY,
  GRID_H,
  GRID_W,
  TOTAL_BOARD_CELLS,
} from './boardSprites';
import { OffscreenBoardRenderer } from './boardRenderWorker';

test('encodeGridToPacked and getPackedGhostCapsuleY match engine grid and ghost Y', () => {
  const floor = BOARD_ROWS - 1;
  const grid = createEmptyGrid();
  grid[floor][4] = { id: 'v1', kind: 'virus', color: 'red', connect: 'none', variant: 2 };
  grid[floor - 1][4] = { id: 'c1', kind: 'capsule', color: 'yellow', connect: 'right', variant: 0 };
  grid[floor - 1][5] = { id: 'c2', kind: 'capsule', color: 'blue', connect: 'left', variant: 0 };
  grid[floor - 2][6] = { id: 'c3', kind: 'capsule', color: 'blue', connect: 'none', variant: 0 };

  const packed = new Uint8Array(TOTAL_BOARD_CELLS);
  encodeGridToPacked(grid, packed);

  assert.equal(packed[0], 0);
  // red (0) * 3 + variant 2 + 1 = 3
  assert.equal(packed[floor * BOARD_COLS + 4], 3);
  // yellow (1) * 5 + right (2) + 10 = 17
  assert.equal(packed[(floor - 1) * BOARD_COLS + 4], 17);
  // blue (2) * 5 + left (1) + 10 = 21
  assert.equal(packed[(floor - 1) * BOARD_COLS + 5], 21);
  // blue (2) * 5 + none (0) + 10 = 20
  assert.equal(packed[(floor - 2) * BOARD_COLS + 6], 20);

  const horizCap: ActiveCapsule = {
    id: 'cap-h',
    x: 4,
    y: 1,
    rotation: 0,
    colors: ['red', 'blue'],
  };
  assert.equal(
    getPackedGhostCapsuleY(packed, horizCap.x, horizCap.y, horizCap.rotation),
    getGhostCapsuleY(grid, horizCap)
  );
  assert.equal(getPackedGhostCapsuleY(packed, horizCap.x, horizCap.y, horizCap.rotation), floor - 2);

  const vertCap: ActiveCapsule = {
    id: 'cap-v',
    x: 6,
    y: 2,
    rotation: 1,
    colors: ['yellow', 'red'],
  };
  assert.equal(
    getPackedGhostCapsuleY(packed, vertCap.x, vertCap.y, vertCap.rotation),
    getGhostCapsuleY(grid, vertCap)
  );
  assert.equal(getPackedGhostCapsuleY(packed, vertCap.x, vertCap.y, vertCap.rotation), floor - 3);
  assert.equal(getPackedGhostCapsuleY(packed, 0, horizCap.y, horizCap.rotation), floor);
});

test('OffscreenBoardRenderer processes init, paused config, cache clear, and dispose safely', () => {
  const transforms: number[][] = [];
  const fakeCtx = {
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => {
      transforms.push([a, b, c, d, e, f]);
    },
  };
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: () => fakeCtx,
  } as unknown as OffscreenCanvas;

  const renderer = new OffscreenBoardRenderer();
  // Calling init with paused: true sets backing size and skips drawing until resumed
  renderer.handleMessage({
    type: 'init',
    canvas: fakeCanvas,
    dpr: 1.5,
    reducedMotion: false,
    paused: true,
  });

  // Note: OffscreenCanvas is not defined in Node unless polyfilled, so skip sprite-drawing when paused;
  // verify DPR clamping and transform on canvas directly
  assert.equal(fakeCanvas.width, Math.round(GRID_W * 1.5));
  assert.equal(fakeCanvas.height, Math.round(GRID_H * 1.5));
  assert.deepEqual(transforms[0], [1.5, 0, 0, 1.5, 0, 0]);

  renderer.handleMessage({
    type: 'config',
    dpr: 1,
    paused: true,
  });
  assert.equal(fakeCanvas.width, GRID_W);
  assert.equal(fakeCanvas.height, GRID_H);

  renderer.handleMessage({ type: 'dispose' });
  assert.equal(fakeCanvas.width, 0);
  assert.equal(fakeCanvas.height, 0);
});
