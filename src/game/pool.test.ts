import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCapsuleSegmentPool,
  createPopParticlePool,
  createPopRingPool,
  createScorePopupPool,
  createVirusSpritePool,
  ObjectPool,
} from './pool';
import {
  createEmptyGrid,
  fillCapsuleSegments,
  getCapsuleSegments,
  getGhostCapsule,
  getGhostCapsuleY,
  hasFourInARowMatch,
} from './engine';
import type { ActiveCapsule } from './types';

test('ObjectPool prewarms, acquires, swap-removes on releaseAt, and reuses with zero new allocations', () => {
  let idCounter = 0;
  const pool = new ObjectPool<{ id: number; value: number }>(
    () => ({ id: ++idCounter, value: 0 }),
    (item) => {
      item.value = 0;
    },
    4,
    8
  );

  assert.equal(pool.getStats().capacity, 4);
  assert.equal(pool.getStats().totalAllocations, 4);

  const a = pool.acquire();
  const b = pool.acquire();
  const c = pool.acquire();
  a.value = 10;
  b.value = 20;
  c.value = 30;
  assert.equal(pool.getActiveCount(), 3);
  assert.equal(pool.getStats().totalAllocations, 4);

  // Swap-remove middle element (b at index 1)
  pool.releaseAt(1);
  assert.equal(pool.getActiveCount(), 2);
  assert.equal(pool.getActive()[0].value, 10);
  assert.equal(pool.getActive()[1].value, 30);
  assert.equal(b.value, 0);

  // Acquiring again reuses b without allocating a new object
  const reused = pool.acquire();
  assert.equal(reused, b);
  assert.equal(pool.getStats().totalAllocations, 4);
  assert.equal(pool.getStats().reuseCount, 4);

  pool.releaseAll();
  assert.equal(pool.getActiveCount(), 0);
  assert.equal(pool.getStats().free, 4);
});

test('capsule segment pool and fillCapsuleSegments render frames with zero extra allocations', () => {
  const pool = createCapsuleSegmentPool(8, 16);
  const initialAllocs = pool.getStats().totalAllocations;
  assert.equal(initialAllocs, 8);

  const rotations: Array<0 | 1 | 2 | 3> = [0, 1, 2, 3];
  for (let frame = 0; frame < 120; frame++) {
    const rot = rotations[frame % 4];
    const capsule: ActiveCapsule = {
      id: 'cap-test',
      x: 5,
      y: 6,
      rotation: rot,
      colors: ['red', 'blue'],
    };

    const g0 = pool.acquire();
    const g1 = pool.acquire();
    g0.isGhost = true;
    g1.isGhost = true;
    fillCapsuleSegments(capsule.x, 14, capsule.rotation, capsule.colors[0], capsule.colors[1], g0, g1);

    const a0 = pool.acquire();
    const a1 = pool.acquire();
    a0.isGhost = false;
    a1.isGhost = false;
    fillCapsuleSegments(capsule.x, capsule.y, capsule.rotation, capsule.colors[0], capsule.colors[1], a0, a1);

    const expected = getCapsuleSegments(capsule);
    assert.deepEqual(
      { x: a0.x, y: a0.y, color: a0.color, connect: a0.connect },
      expected[0]
    );
    assert.deepEqual(
      { x: a1.x, y: a1.y, color: a1.color, connect: a1.connect },
      expected[1]
    );

    pool.releaseAll();
  }

  assert.equal(pool.getStats().totalAllocations, initialAllocs);
  assert.equal(pool.getStats().reuseCount, 120 * 4);
});

test('particle, ring, popup, and virus pools recycle cleanly across multiple waves', () => {
  const particlePool = createPopParticlePool(80, 160);
  const ringPool = createPopRingPool(32, 64);
  const popupPool = createScorePopupPool(12, 24);
  const virusPool = createVirusSpritePool(48, 256);

  const baseP = particlePool.getStats().totalAllocations;
  const baseR = ringPool.getStats().totalAllocations;
  const basePop = popupPool.getStats().totalAllocations;
  const baseV = virusPool.getStats().totalAllocations;

  for (let wave = 0; wave < 25; wave++) {
    for (let i = 0; i < 20; i++) {
      const p = particlePool.acquire();
      p.x = i * 4;
      p.life = 0;
    }
    for (let i = 0; i < 8; i++) {
      const r = ringPool.acquire();
      r.isVirus = i % 2 === 0;
    }
    const pop = popupPool.acquire();
    pop.topLabel = `CHAIN x${wave + 1}!`;
    for (let i = 0; i < 16; i++) {
      const v = virusPool.acquire();
      v.x = i % 14;
      v.y = 10;
    }

    particlePool.releaseAll();
    ringPool.releaseAll();
    popupPool.releaseAll();
    virusPool.releaseAll();
  }

  assert.equal(particlePool.getStats().totalAllocations, baseP);
  assert.equal(ringPool.getStats().totalAllocations, baseR);
  assert.equal(popupPool.getStats().totalAllocations, basePop);
  assert.equal(virusPool.getStats().totalAllocations, baseV);
});

test('getGhostCapsuleY and hasFourInARowMatch match engine state accurately', () => {
  const grid = createEmptyGrid();
  grid[14][3] = { id: 'v1', kind: 'virus', color: 'yellow', connect: 'none', variant: 0 };
  grid[15][3] = { id: 'v2', kind: 'virus', color: 'yellow', connect: 'none', variant: 0 };
  grid[15][4] = { id: 'v3', kind: 'virus', color: 'yellow', connect: 'none', variant: 0 };
  grid[15][5] = { id: 'v4', kind: 'virus', color: 'yellow', connect: 'none', variant: 0 };

  assert.equal(hasFourInARowMatch(grid), false);

  grid[15][6] = { id: 'v5', kind: 'virus', color: 'yellow', connect: 'none', variant: 0 };
  assert.equal(hasFourInARowMatch(grid), true);

  const cap: ActiveCapsule = {
    id: 'cap-g',
    x: 3,
    y: 1,
    rotation: 0,
    colors: ['red', 'blue'],
  };
  assert.equal(getGhostCapsuleY(grid, cap), getGhostCapsule(grid, cap).y);
  assert.equal(getGhostCapsuleY(grid, cap), 13);
});
