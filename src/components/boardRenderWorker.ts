import type { ActiveCapsule, ClearPopup, PlayPhase, PopBurst } from '../game/types';
import {
  clearBoardFxState,
  clearBoardRenderCache,
  clearSpriteBankCache,
  createBoardFxState,
  createBoardRenderCache,
  getBoardDpr,
  getSpriteBank,
  GRID_H,
  GRID_W,
  hasActiveFx,
  resetBoardFxState,
  spawnPopBurstsIntoFx,
  stepAndDrawBoardSnapshot,
  TOTAL_BOARD_CELLS,
  type AnyCanvas2DContext,
  type BoardFxState,
  type BoardRenderCache,
  type BoardRenderSnapshot,
} from './boardSprites';

export type BoardWorkerInboundMessage =
  | {
      type: 'init';
      canvas: OffscreenCanvas;
      dpr: number;
      reducedMotion: boolean;
      paused?: boolean;
    }
  | {
      type: 'state';
      sessionId: string;
      phase: PlayPhase;
      gridVersion: number;
      packedGrid?: Uint8Array;
      activeCapsule: ActiveCapsule | null;
      force?: boolean;
    }
  | {
      type: 'bursts';
      bursts: PopBurst[];
      popup: ClearPopup | null;
      fxScale: number;
    }
  | {
      type: 'config';
      dpr?: number;
      reducedMotion?: boolean;
      paused?: boolean;
    }
  | { type: 'resetFx' }
  | { type: 'clearCaches'; clearSprites: boolean }
  | { type: 'dispose' };

export class OffscreenBoardRenderer {
  private canvas: OffscreenCanvas | null = null;
  private ctx: AnyCanvas2DContext | null = null;
  private fx: BoardFxState = createBoardFxState();
  private cache: BoardRenderCache = createBoardRenderCache();
  private snapshot: BoardRenderSnapshot = {
    sessionId: '',
    phase: 'falling',
    gridVersion: -1,
    packedGrid: new Uint8Array(TOTAL_BOARD_CELLS),
    activeCapsule: null,
  };
  private hasState = false;
  private dpr = 1.5;
  private reducedMotion = false;
  private paused = false;
  private disposed = false;
  private rafHandle: number | null = null;
  private lastTickMs = 0;

  handleMessage(msg: BoardWorkerInboundMessage): void {
    if (this.disposed) return;

    switch (msg.type) {
      case 'init': {
        this.canvas = msg.canvas;
        this.dpr = getBoardDpr(msg.dpr);
        this.reducedMotion = msg.reducedMotion;
        this.paused = Boolean(msg.paused);
        this.applyBackingSize();
        // Prewarm sprites completely off the main thread
        if (typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined') {
          getSpriteBank(this.dpr);
        }
        if (this.hasState && !this.paused) {
          this.drawImmediate(true);
          this.ensureLoop();
        }
        break;
      }

      case 'state': {
        if (this.snapshot.sessionId !== msg.sessionId) {
          resetBoardFxState(this.fx);
          this.cache.initialized = false;
        }
        this.snapshot.sessionId = msg.sessionId;
        this.snapshot.phase = msg.phase;
        this.snapshot.gridVersion = msg.gridVersion;
        if (msg.packedGrid) {
          this.snapshot.packedGrid.set(msg.packedGrid);
        }
        this.snapshot.activeCapsule = msg.activeCapsule;
        this.hasState = true;

        if (!this.paused) {
          this.drawImmediate(Boolean(msg.force));
          this.ensureLoop();
        }
        break;
      }

      case 'bursts': {
        spawnPopBurstsIntoFx(this.fx, msg.bursts, msg.popup, this.reducedMotion, msg.fxScale);
        if (!this.paused && this.hasState) {
          this.drawImmediate(false);
          this.ensureLoop();
        }
        break;
      }

      case 'config': {
        let needsRedraw = false;
        if (msg.dpr !== undefined) {
          const nextDpr = getBoardDpr(msg.dpr);
          if (nextDpr !== this.dpr) {
            this.dpr = nextDpr;
            this.applyBackingSize();
            this.cache.initialized = false;
            needsRedraw = true;
          }
        }
        if (msg.reducedMotion !== undefined && msg.reducedMotion !== this.reducedMotion) {
          this.reducedMotion = msg.reducedMotion;
          this.cache.initialized = false;
          needsRedraw = true;
        }
        if (msg.paused !== undefined) {
          this.paused = msg.paused;
        }
        if (this.paused) {
          this.stopLoop();
        } else if (this.hasState) {
          if (needsRedraw) this.drawImmediate(true);
          this.ensureLoop();
        }
        break;
      }

      case 'resetFx': {
        resetBoardFxState(this.fx);
        this.cache.initialized = false;
        if (this.hasState && !this.paused) {
          this.drawImmediate(true);
        }
        break;
      }

      case 'clearCaches': {
        if (msg.clearSprites) {
          clearBoardFxState(this.fx);
          clearBoardRenderCache(this.cache, true);
          clearSpriteBankCache();
        } else {
          resetBoardFxState(this.fx);
          clearBoardRenderCache(this.cache, false);
        }
        break;
      }

      case 'dispose': {
        this.disposed = true;
        this.stopLoop();
        clearBoardFxState(this.fx);
        clearBoardRenderCache(this.cache, true);
        clearSpriteBankCache();
        if (this.canvas) {
          this.canvas.width = 0;
          this.canvas.height = 0;
        }
        this.canvas = null;
        this.ctx = null;
        this.hasState = false;
        break;
      }
    }
  }

  private applyBackingSize(): void {
    if (!this.canvas) return;
    const targetW = Math.round(GRID_W * this.dpr);
    const targetH = Math.round(GRID_H * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      this.cache.initialized = false;
    } else if (!this.ctx) {
      this.ctx = this.canvas.getContext('2d', { alpha: false });
    }
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  private drawImmediate(force: boolean): void {
    if (!this.ctx || !this.hasState) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastTickMs = now;
    stepAndDrawBoardSnapshot(
      this.ctx,
      this.snapshot,
      this.fx,
      this.cache,
      0,
      now,
      this.reducedMotion,
      force,
      this.dpr
    );
  }

  private shouldAnimate(): boolean {
    if (this.disposed || this.paused || !this.hasState || !this.ctx) return false;
    return (
      this.snapshot.phase === 'falling' ||
      this.snapshot.phase === 'resolving' ||
      hasActiveFx(this.fx)
    );
  }

  private scheduleNextFrame(cb: (now: number) => void): number {
    if (typeof self !== 'undefined' && typeof self.requestAnimationFrame === 'function') {
      return self.requestAnimationFrame(cb);
    }
    return setTimeout(() => cb(typeof performance !== 'undefined' ? performance.now() : Date.now()), 16) as unknown as number;
  }

  private cancelScheduledFrame(handle: number): void {
    if (typeof self !== 'undefined' && typeof self.cancelAnimationFrame === 'function') {
      self.cancelAnimationFrame(handle);
    } else {
      clearTimeout(handle);
    }
  }

  private ensureLoop(): void {
    if (this.rafHandle !== null || !this.shouldAnimate()) return;
    this.lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = (now: number) => {
      this.rafHandle = null;
      if (this.disposed || this.paused || !this.ctx || !this.hasState) return;
      const dtMs = Math.min(Math.max(now - this.lastTickMs, 0), 50);
      this.lastTickMs = now;
      stepAndDrawBoardSnapshot(
        this.ctx,
        this.snapshot,
        this.fx,
        this.cache,
        dtMs,
        now,
        this.reducedMotion,
        false,
        this.dpr
      );
      if (this.shouldAnimate()) {
        this.rafHandle = this.scheduleNextFrame(tick);
      }
    };
    this.rafHandle = this.scheduleNextFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafHandle !== null) {
      this.cancelScheduledFrame(this.rafHandle);
      this.rafHandle = null;
    }
  }
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function' && typeof window === 'undefined') {
  const renderer = new OffscreenBoardRenderer();
  self.addEventListener('message', (event: MessageEvent<BoardWorkerInboundMessage>) => {
    renderer.handleMessage(event.data);
  });
}
