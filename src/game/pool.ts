import type { ConnectDir, VirusColor } from './types';

export interface PoolStats {
  active: number;
  free: number;
  capacity: number;
  totalAllocations: number;
  reuseCount: number;
}

/**
 * Fixed-stride O(1) object pool with swap-remove release to eliminate
 * mid-stage heap churn and GC pauses during 60FPS rendering and simulation.
 */
export class ObjectPool<T> {
  private readonly factory: () => T;
  private readonly resetItem?: (item: T) => void;
  private readonly maxCapacity: number;
  private readonly active: T[] = [];
  private readonly free: T[] = [];
  private totalAllocations = 0;
  private reuseCount = 0;

  constructor(
    factory: () => T,
    resetItem?: (item: T) => void,
    initialCapacity = 0,
    maxCapacity = 256
  ) {
    this.factory = factory;
    this.resetItem = resetItem;
    this.maxCapacity = Math.max(initialCapacity, maxCapacity);

    if (initialCapacity > 0) {
      this.prewarm(initialCapacity);
    }
  }

  prewarm(targetFreeCount: number): void {
    const capped = Math.min(targetFreeCount, this.maxCapacity);
    while (this.active.length + this.free.length < capped) {
      this.free.push(this.factory());
      this.totalAllocations++;
    }
  }

  acquire(): T {
    let item: T;
    if (this.free.length > 0) {
      item = this.free.pop()!;
      this.reuseCount++;
    } else {
      item = this.factory();
      this.totalAllocations++;
    }
    this.active.push(item);
    return item;
  }

  releaseAt(index: number): void {
    const lastIdx = this.active.length - 1;
    if (index < 0 || index > lastIdx) return;

    const item = this.active[index];
    if (index !== lastIdx) {
      this.active[index] = this.active[lastIdx];
    }
    this.active.pop();

    if (this.resetItem) {
      this.resetItem(item);
    }
    if (this.active.length + this.free.length < this.maxCapacity) {
      this.free.push(item);
    }
  }

  release(item: T): boolean {
    const idx = this.active.indexOf(item);
    if (idx === -1) return false;
    this.releaseAt(idx);
    return true;
  }

  releaseAll(): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      if (this.resetItem) {
        this.resetItem(item);
      }
      if (this.free.length + i < this.maxCapacity) {
        this.free.push(item);
      }
    }
    this.active.length = 0;
  }

  clear(): void {
    this.active.length = 0;
    this.free.length = 0;
  }

  getActive(): T[] {
    return this.active;
  }

  getActiveCount(): number {
    return this.active.length;
  }

  getStats(): PoolStats {
    return {
      active: this.active.length,
      free: this.free.length,
      capacity: this.active.length + this.free.length,
      totalAllocations: this.totalAllocations,
      reuseCount: this.reuseCount,
    };
  }
}

export interface PooledCapsuleSegment {
  x: number;
  y: number;
  color: VirusColor;
  connect: ConnectDir;
  isGhost: boolean;
}

export interface PooledVirusSpriteEntry {
  x: number;
  y: number;
  color: VirusColor;
  variant: number;
}

export interface PooledPopParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface PooledPopRing {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  innerColor: string;
  isVirus: boolean;
  life: number;
  maxLife: number;
}

export interface PooledScorePopup {
  x: number;
  y: number;
  topLabel: string;
  bottomLabel: string;
  accentColor: string;
  isCombo: boolean;
  life: number;
  maxLife: number;
}

export function createCapsuleSegmentPool(
  initialCapacity = 8,
  maxCapacity = 32
): ObjectPool<PooledCapsuleSegment> {
  return new ObjectPool<PooledCapsuleSegment>(
    () => ({
      x: 0,
      y: 0,
      color: 'red',
      connect: 'none',
      isGhost: false,
    }),
    (item) => {
      item.x = 0;
      item.y = 0;
      item.isGhost = false;
    },
    initialCapacity,
    maxCapacity
  );
}

export function createVirusSpritePool(
  initialCapacity = 48,
  maxCapacity = 256
): ObjectPool<PooledVirusSpriteEntry> {
  return new ObjectPool<PooledVirusSpriteEntry>(
    () => ({
      x: 0,
      y: 0,
      color: 'red',
      variant: 0,
    }),
    undefined,
    initialCapacity,
    maxCapacity
  );
}

export function createPopParticlePool(
  initialCapacity = 80,
  maxCapacity = 160
): ObjectPool<PooledPopParticle> {
  return new ObjectPool<PooledPopParticle>(
    () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 3,
      color: '#FFFFFF',
      alpha: 1,
      life: 0,
      maxLife: 240,
    }),
    (item) => {
      item.life = 0;
      item.alpha = 1;
    },
    initialCapacity,
    maxCapacity
  );
}

export function createPopRingPool(
  initialCapacity = 32,
  maxCapacity = 64
): ObjectPool<PooledPopRing> {
  return new ObjectPool<PooledPopRing>(
    () => ({
      x: 0,
      y: 0,
      maxRadius: 28,
      color: '#FFFFFF',
      innerColor: '#FFFFFF',
      isVirus: false,
      life: 0,
      maxLife: 240,
    }),
    (item) => {
      item.life = 0;
      item.isVirus = false;
    },
    initialCapacity,
    maxCapacity
  );
}

export function createScorePopupPool(
  initialCapacity = 12,
  maxCapacity = 24
): ObjectPool<PooledScorePopup> {
  return new ObjectPool<PooledScorePopup>(
    () => ({
      x: 0,
      y: 0,
      topLabel: '',
      bottomLabel: '',
      accentColor: '#FFFFFF',
      isCombo: false,
      life: 0,
      maxLife: 600,
    }),
    (item) => {
      item.life = 0;
      item.topLabel = '';
      item.bottomLabel = '';
      item.isCombo = false;
    },
    initialCapacity,
    maxCapacity
  );
}
