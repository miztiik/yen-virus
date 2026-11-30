import { fillCapsuleSegments } from '../game/engine';
import {
  createCapsuleSegmentPool,
  createPopParticlePool,
  createPopRingPool,
  createScorePopupPool,
  createVirusSpritePool,
  type ObjectPool,
  type PooledCapsuleSegment,
  type PooledPopParticle,
  type PooledPopRing,
  type PooledScorePopup,
  type PooledVirusSpriteEntry,
} from '../game/pool';
import {
  BOARD_COLS,
  BOARD_ROWS,
  type ActiveCapsule,
  type BoardGrid,
  type ConnectDir,
  type GameEngineState,
  type PlayPhase,
  type PopBurst,
  type VirusColor,
} from '../game/types';
import { VIRUS_THEME } from './d3Palette';

export type AnyCanvasSurface = HTMLCanvasElement | OffscreenCanvas;
export type AnyCanvas2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const TOTAL_BOARD_CELLS = BOARD_ROWS * BOARD_COLS;
export const CELL = 36;
export const HALF = CELL / 2;
export const GRID_X = 36;
export const GRID_Y = 72;
export const GRID_W = BOARD_COLS * CELL;
export const GRID_H = BOARD_ROWS * CELL;
export const NECK_W = 144;
export const NECK_INSET = Math.round((GRID_W - NECK_W) / 2);
export const LIP_INSET = NECK_INSET - 12;
export const BOARD_W = GRID_X * 2 + GRID_W;
export const BOARD_H = GRID_Y + GRID_H + 20;

const OUTLINE = '#163042';
const SPRITE_PAD = 3;
const VIRUS_SPRITE_SIZE = CELL + SPRITE_PAD * 2; // 42x42 logical
const MAX_ACTIVE_RINGS = 32;
const MAX_ACTIVE_PARTICLES = 80;
const MAX_ACTIVE_POPUPS = 12;

export type PopParticle = PooledPopParticle;
export type PopRing = PooledPopRing;
export type ScorePopupAnim = PooledScorePopup;
export type CachedVirusEntry = PooledVirusSpriteEntry;

export interface BoardFxState {
  ringPool: ObjectPool<PooledPopRing>;
  particlePool: ObjectPool<PooledPopParticle>;
  popupPool: ObjectPool<PooledScorePopup>;
}

export function createBoardFxState(): BoardFxState {
  return {
    ringPool: createPopRingPool(MAX_ACTIVE_RINGS, 64),
    particlePool: createPopParticlePool(MAX_ACTIVE_PARTICLES, 160),
    popupPool: createScorePopupPool(MAX_ACTIVE_POPUPS, 24),
  };
}

export function resetBoardFxState(fx: BoardFxState): void {
  fx.ringPool.releaseAll();
  fx.particlePool.releaseAll();
  fx.popupPool.releaseAll();
}

export function clearBoardFxState(fx: BoardFxState): void {
  fx.ringPool.clear();
  fx.particlePool.clear();
  fx.popupPool.clear();
}

export function hasActiveFx(fx: BoardFxState): boolean {
  return (
    fx.ringPool.getActiveCount() > 0 ||
    fx.particlePool.getActiveCount() > 0 ||
    fx.popupPool.getActiveCount() > 0
  );
}

export interface BoardRenderSnapshot {
  sessionId: string;
  phase: PlayPhase;
  gridVersion: number;
  packedGrid: Uint8Array;
  activeCapsule: ActiveCapsule | null;
}

export interface BoardRenderCache {
  settledCanvas: AnyCanvasSurface | null;
  virusPool: ObjectPool<PooledVirusSpriteEntry>;
  capsuleRenderPool: ObjectPool<PooledCapsuleSegment>;
  settledGridVersion: number;
  settledSessionId: string;
  initialized: boolean;
  lastSessionId: string;
  lastPhase: string;
  lastAnimFrame: number;
  lastCapId: string;
  lastCapX: number;
  lastCapY: number;
  lastCapRot: number;
  ghostGridVersion: number;
  ghostCapId: string;
  ghostCapX: number;
  ghostCapY: number;
  ghostCapRot: number;
  ghostY: number;
  fallbackGridRef: BoardGrid | null;
  fallbackGridVersion: number;
  fallbackPackedGrid: Uint8Array | null;
}

export function createBoardRenderCache(): BoardRenderCache {
  return {
    settledCanvas: null,
    virusPool: createVirusSpritePool(48, 256),
    capsuleRenderPool: createCapsuleSegmentPool(8, 32),
    settledGridVersion: -1,
    settledSessionId: '',
    initialized: false,
    lastSessionId: '',
    lastPhase: '',
    lastAnimFrame: -1,
    lastCapId: '',
    lastCapX: -999,
    lastCapY: -999,
    lastCapRot: -1,
    ghostGridVersion: -1,
    ghostCapId: '',
    ghostCapX: -999,
    ghostCapY: -999,
    ghostCapRot: -1,
    ghostY: 0,
    fallbackGridRef: null,
    fallbackGridVersion: 0,
    fallbackPackedGrid: null,
  };
}

function releaseCanvas(canvas: AnyCanvasSurface | null): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

export function clearBoardRenderCache(cache: BoardRenderCache, clearPools = false): void {
  releaseCanvas(cache.settledCanvas);
  cache.settledCanvas = null;
  if (clearPools) {
    cache.virusPool.clear();
    cache.capsuleRenderPool.clear();
    cache.fallbackPackedGrid = null;
  } else {
    cache.virusPool.releaseAll();
    cache.capsuleRenderPool.releaseAll();
  }
  cache.settledGridVersion = -1;
  cache.settledSessionId = '';
  cache.initialized = false;
  cache.lastSessionId = '';
  cache.lastPhase = '';
  cache.lastAnimFrame = -1;
  cache.lastCapId = '';
  cache.lastCapX = -999;
  cache.lastCapY = -999;
  cache.lastCapRot = -1;
  cache.ghostGridVersion = -1;
  cache.ghostCapId = '';
  cache.ghostCapX = -999;
  cache.ghostCapY = -999;
  cache.ghostCapRot = -1;
  cache.ghostY = 0;
  cache.fallbackGridRef = null;
  cache.fallbackGridVersion = 0;
}

function colorToIdx(color: VirusColor): number {
  return color === 'red' ? 0 : color === 'yellow' ? 1 : 2;
}

function idxToColor(idx: number): VirusColor {
  return idx === 0 ? 'red' : idx === 1 ? 'yellow' : 'blue';
}

function connectToIdx(connect: ConnectDir): number {
  switch (connect) {
    case 'none':
      return 0;
    case 'left':
      return 1;
    case 'right':
      return 2;
    case 'up':
      return 3;
    case 'down':
      return 4;
  }
}

export function encodeGridToPacked(grid: BoardGrid, out: Uint8Array): void {
  for (let y = 0; y < BOARD_ROWS; y++) {
    const row = grid[y];
    const rowBase = y * BOARD_COLS;
    for (let x = 0; x < BOARD_COLS; x++) {
      const cell = row[x];
      if (!cell) {
        out[rowBase + x] = 0;
      } else if (cell.kind === 'virus') {
        out[rowBase + x] = 1 + colorToIdx(cell.color) * 3 + (Math.abs(cell.variant) % 3);
      } else {
        out[rowBase + x] = 10 + colorToIdx(cell.color) * 5 + connectToIdx(cell.connect);
      }
    }
  }
}

function canPlacePackedCapsuleAt(
  packed: Uint8Array,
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
  return packed[y * BOARD_COLS + x] === 0 && packed[y2 * BOARD_COLS + x2] === 0;
}

export function getPackedGhostCapsuleY(
  packed: Uint8Array,
  x: number,
  y: number,
  rotation: 0 | 1 | 2 | 3
): number {
  let cy = y;
  while (canPlacePackedCapsuleAt(packed, x, cy + 1, rotation)) {
    cy++;
  }
  return cy;
}

interface SpriteBank {
  dpr: number;
  // Flat arrays indexed by numeric color/variant/pose/connect for zero-string lookup
  viruses: AnyCanvasSurface[]; // 3 colors * 3 variants * 2 poses = 18
  capsules: AnyCanvasSurface[]; // 3 colors * 5 connects = 15
  ghosts: AnyCanvasSurface[]; // 3 colors * 5 connects = 15
  backdrop: AnyCanvasSurface;
}

let cachedBank: SpriteBank | null = null;

export function clearSpriteBankCache(): void {
  if (!cachedBank) return;
  for (let i = 0; i < cachedBank.viruses.length; i++) releaseCanvas(cachedBank.viruses[i]);
  for (let i = 0; i < cachedBank.capsules.length; i++) releaseCanvas(cachedBank.capsules[i]);
  for (let i = 0; i < cachedBank.ghosts.length; i++) releaseCanvas(cachedBank.ghosts[i]);
  releaseCanvas(cachedBank.backdrop);
  cachedBank.viruses.length = 0;
  cachedBank.capsules.length = 0;
  cachedBank.ghosts.length = 0;
  cachedBank = null;
}

function makeOffscreen(w: number, h: number, dpr: number): [AnyCanvasSurface, AnyCanvas2DContext] {
  const pxW = Math.round(w * dpr);
  const pxH = Math.round(h * dpr);
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(pxW, pxH);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    return [canvas, ctx];
  }
  const canvas = document.createElement('canvas');
  canvas.width = pxW;
  canvas.height = pxH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return [canvas, ctx];
}

function roundRectPath(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number
) {
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  if (tr > 0) ctx.arcTo(x + w, y, x + w, y + tr, tr);
  else ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - br);
  if (br > 0) ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  else ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + bl, y + h);
  if (bl > 0) ctx.arcTo(x, y + h, x, y + h - bl, bl);
  else ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + tl);
  if (tl > 0) ctx.arcTo(x, y, x + tl, y, tl);
  else ctx.lineTo(x, y);
  ctx.closePath();
}

function drawCapsulePath(ctx: AnyCanvas2DContext, size: number, connect: ConnectDir, pad = 2.5) {
  const w = size - pad * 2;
  const h = size - pad * 2;
  const r = w / 2;

  switch (connect) {
    case 'none':
      roundRectPath(ctx, pad, pad, w, h, r, r, r, r);
      break;
    case 'right':
      roundRectPath(ctx, pad, pad, size - pad + 0.5, h, r, 0, 0, r);
      break;
    case 'left':
      roundRectPath(ctx, -0.5, pad, size - pad + 0.5, h, 0, r, r, 0);
      break;
    case 'down':
      roundRectPath(ctx, pad, pad, w, size - pad + 0.5, r, r, 0, 0);
      break;
    case 'up':
      roundRectPath(ctx, pad, -0.5, w, size - pad + 0.5, 0, 0, r, r);
      break;
  }
}

function drawCapsuleSprite(color: VirusColor, connect: ConnectDir, dpr: number): AnyCanvasSurface {
  const [canvas, ctx] = makeOffscreen(CELL, CELL, dpr);
  const theme = VIRUS_THEME[color];

  ctx.save();
  drawCapsulePath(ctx, CELL, connect, 2.5);
  ctx.fillStyle = theme.fill;
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Smooth 3D enamel shade band
  ctx.fillStyle = theme.shade;
  ctx.globalAlpha = 0.36;
  if (connect === 'up' || connect === 'down') {
    ctx.fillRect(CELL * 0.56, 0, CELL * 0.44, CELL);
  } else {
    ctx.fillRect(0, CELL * 0.58, CELL, CELL * 0.42);
  }

  // Glossy specular highlight + dot
  ctx.globalAlpha = 0.54;
  ctx.fillStyle = '#FFFFFF';
  if (connect === 'up' || connect === 'down') {
    roundRectPath(ctx, 7.2, connect === 'down' ? 6.8 : 4.2, 5.2, 13.5, 2.6, 2.6, 2.6, 2.6);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(9.8, connect === 'down' ? 9.5 : 7, 1.7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    roundRectPath(ctx, connect === 'left' ? 4.5 : 7.2, 6.2, 13.5, 4.8, 2.4, 2.4, 2.4, 2.4);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(connect === 'left' ? 7.8 : 10.2, 8.6, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Collar seam rim
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (connect === 'right') {
    ctx.moveTo(CELL - 1.2, 5);
    ctx.lineTo(CELL - 1.2, CELL - 5);
  } else if (connect === 'left') {
    ctx.globalAlpha = 0.32;
    ctx.moveTo(1.2, 5);
    ctx.lineTo(1.2, CELL - 5);
  } else if (connect === 'down') {
    ctx.moveTo(5, CELL - 1.2);
    ctx.lineTo(CELL - 5, CELL - 1.2);
  } else if (connect === 'up') {
    ctx.globalAlpha = 0.32;
    ctx.moveTo(5, 1.2);
    ctx.lineTo(CELL - 5, 1.2);
  }
  ctx.stroke();

  ctx.restore();

  drawCapsulePath(ctx, CELL, connect, 2.5);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  return canvas;
}

function drawGhostSprite(color: VirusColor, connect: ConnectDir, dpr: number): AnyCanvasSurface {
  const [canvas, ctx] = makeOffscreen(CELL, CELL, dpr);
  const theme = VIRUS_THEME[color];

  ctx.save();
  drawCapsulePath(ctx, CELL, connect, 3);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = theme.fill;
  ctx.fill();

  ctx.globalAlpha = 0.72;
  ctx.strokeStyle = theme.highlight;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.restore();

  return canvas;
}

function drawAngryEyes(
  ctx: AnyCanvas2DContext,
  lx: number,
  rx: number,
  y: number,
  r = 3.1,
  pupilR = 1.35,
  glareTilt = 2.2,
  pupilDx = 0,
  browDrop = 0
) {
  for (const cx of [lx, rx]) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(cx + pupilDx, y + 0.25, pupilR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sharp angry furrowed brows
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx - 3.4, y - r - glareTilt + browDrop * 0.4);
  ctx.lineTo(lx + 2.8, y - r + 1.1 + browDrop);
  ctx.moveTo(rx + 3.4, y - r - glareTilt + browDrop * 0.4);
  ctx.lineTo(rx - 2.8, y - r + 1.1 + browDrop);
  ctx.stroke();
}

function drawFangedScowl(ctx: AnyCanvas2DContext, y: number, wide = false, open = false) {
  ctx.save();
  if (open) {
    // Open menacing monster mouth with sharp white fangs
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.ellipse(0, y + 1.8, wide ? 6.2 : 5.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Top fangs
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-4, y - 0.8);
    ctx.lineTo(-2.4, y + 2.1);
    ctx.lineTo(-0.8, y - 0.9);
    ctx.lineTo(0.8, y - 0.9);
    ctx.lineTo(2.4, y + 2.1);
    ctx.lineTo(4, y - 0.8);
    ctx.closePath();
    ctx.fill();
  } else {
    // Fierce toothy zig-zag grimace
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const w = wide ? 6.2 : 5.2;
    ctx.moveTo(-w, y);
    ctx.quadraticCurveTo(0, y + 5.8, w, y);
    ctx.quadraticCurveTo(0, y + 1.2, -w, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-2.2, y + 1.2);
    ctx.lineTo(-2.2, y + 3.2);
    ctx.moveTo(2.2, y + 1.2);
    ctx.lineTo(2.2, y + 3.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawScaryVirusSprite(
  color: VirusColor,
  variant: number,
  pose: 0 | 1,
  dpr: number
): AnyCanvasSurface {
  const [canvas, ctx] = makeOffscreen(VIRUS_SPRITE_SIZE, VIRUS_SPRITE_SIZE, dpr);
  const theme = VIRUS_THEME[color];
  const center = VIRUS_SPRITE_SIZE / 2;
  const pupilDx = pose === 1 ? 0.6 : -0.6;
  const browDrop = pose === 1 ? 0.45 : 0;

  ctx.save();
  // Bake a visible squash into the second pose, anchored near the sprite's feet.
  const scaleY = pose === 1 ? 0.84 : 1;
  const footY = 14;
  ctx.translate(center, center + footY * (1 - scaleY));
  ctx.scale(1, scaleY);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const fillAndOutline = () => {
    ctx.fillStyle = theme.fill;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.05;
    ctx.stroke();
  };

  if (color === 'red') {
    if (variant === 0) {
      // 1st-gen Red Fever: steady fierce silhouette, subtle pupil glance & fang grin
      ctx.beginPath();
      ctx.moveTo(-11.5, -13.5);
      ctx.lineTo(-4.5, -9.5);
      ctx.lineTo(0, -13.2);
      ctx.lineTo(4.5, -9.5);
      ctx.lineTo(11.5, -13.5);
      ctx.lineTo(10.5, -2.5);
      ctx.lineTo(14.5, 2.5);
      ctx.lineTo(10.8, 7.5);
      ctx.lineTo(11.5, 13);
      ctx.lineTo(5, 10.5);
      ctx.lineTo(0, 13.5);
      ctx.lineTo(-5, 10.5);
      ctx.lineTo(-11.5, 13);
      ctx.lineTo(-10.8, 7.5);
      ctx.lineTo(-14.5, 2.5);
      ctx.lineTo(-10.5, -2.5);
      ctx.closePath();
      fillAndOutline();

      drawAngryEyes(ctx, -4.4, 4.4, -2.2, 2.9, 1.35, 2.4, pupilDx, browDrop);
      drawFangedScowl(ctx, 3.6, true, pose === 1);
    } else if (variant === 1) {
      // Red Clawed Imp: steady jagged horns, subtle glare & fang toggle
      ctx.beginPath();
      ctx.moveTo(-13, -12.5);
      ctx.lineTo(-5, -8.5);
      ctx.lineTo(0, -14);
      ctx.lineTo(5, -8.5);
      ctx.lineTo(13, -12.5);
      ctx.quadraticCurveTo(14, 2, 10.5, 11.5);
      ctx.lineTo(4.5, 9.5);
      ctx.lineTo(0, 14);
      ctx.lineTo(-4.5, 9.5);
      ctx.lineTo(-10.5, 11.5);
      ctx.quadraticCurveTo(-14, 2, -13, -12.5);
      ctx.closePath();
      fillAndOutline();

      drawAngryEyes(ctx, -4.3, 4.3, -1.8, 2.8, 1.3, 2.5, -pupilDx, browDrop);
      drawFangedScowl(ctx, 4.4, false, pose === 0);
    } else {
      // Red Fierce Cyclops: steady spiky silhouette, scanning pupil & subtle fang grin
      ctx.beginPath();
      ctx.moveTo(0, -14.5);
      ctx.lineTo(5.5, -8.5);
      ctx.lineTo(13.5, -10.5);
      ctx.lineTo(10.5, -1.5);
      ctx.lineTo(14, 5.5);
      ctx.lineTo(7, 12.5);
      ctx.lineTo(0, 10.5);
      ctx.lineTo(-7, 12.5);
      ctx.lineTo(-14, 5.5);
      ctx.lineTo(-10.5, -1.5);
      ctx.lineTo(-13.5, -10.5);
      ctx.lineTo(-5.5, -8.5);
      ctx.closePath();
      fillAndOutline();

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -2, 5.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(pose === 1 ? -0.9 : 0.9, -1.8, 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-6.2, -7.2 + browDrop);
      ctx.lineTo(0, -5.2 + browDrop);
      ctx.lineTo(6.2, -7.2 + browDrop);
      ctx.stroke();

      drawFangedScowl(ctx, 5, true, pose === 1);
    }
  } else if (color === 'yellow') {
    // Yellow variants keep their scowls while their pupils shift.
    if (variant === 0) {
      ctx.beginPath();
      ctx.moveTo(-13.5, -12.5);
      ctx.lineTo(-6, -7.5);
      ctx.lineTo(0, -14.5);
      ctx.lineTo(6, -7.5);
      ctx.lineTo(13.5, -12.5);
      ctx.lineTo(11.5, -2);
      ctx.lineTo(14.5, 4);
      ctx.lineTo(9.5, 11.5);
      ctx.lineTo(0, 14);
      ctx.lineTo(-9.5, 11.5);
      ctx.lineTo(-14.5, 4);
      ctx.lineTo(-11.5, -2);
      ctx.closePath();
      fillAndOutline();

      drawAngryEyes(ctx, -4.5, 4.5, -1.8, 3, 1.35, 2.2, pupilDx, browDrop);
      drawFangedScowl(ctx, 4.2, false, false);
    } else if (variant === 1) {
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(6, -7);
      ctx.lineTo(15, -7);
      ctx.lineTo(10.5, 1);
      ctx.lineTo(13.5, 9.5);
      ctx.lineTo(4.5, 12.5);
      ctx.lineTo(0, 10);
      ctx.lineTo(-4.5, 12.5);
      ctx.lineTo(-13.5, 9.5);
      ctx.lineTo(-10.5, 1);
      ctx.lineTo(-15, -7);
      ctx.lineTo(-6, -7);
      ctx.closePath();
      fillAndOutline();

      drawAngryEyes(ctx, -4.3, 4.3, -1.6, 2.8, 1.3, 2.1, -pupilDx, browDrop);
      drawFangedScowl(ctx, 4.3, false, false);
    } else {
      ctx.beginPath();
      ctx.moveTo(-9, -13);
      ctx.lineTo(-3, -9.5);
      ctx.lineTo(3, -13.5);
      ctx.lineTo(10, -11);
      ctx.lineTo(13.5, -2);
      ctx.lineTo(11.5, 10);
      ctx.lineTo(5, 13.5);
      ctx.lineTo(-5, 13.5);
      ctx.lineTo(-11.5, 10);
      ctx.lineTo(-13.5, -2);
      ctx.closePath();
      fillAndOutline();

      drawAngryEyes(ctx, -4.4, 4.4, -2, 3.1, 1.35, 1.8, pupilDx, browDrop);
      drawFangedScowl(ctx, 4.5, true, false);
    }
  } else {
    // Blue 1st-gen scary bugs: steady clean body, gentle antenna tilt & subtle eye/mouth blink
    const antTilt = pose === 1 ? 1.1 : -0.6;
    if (variant === 0) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4.5, -9.5);
      ctx.quadraticCurveTo(-7.5, -14.5 + antTilt, -9.5, -15 + antTilt);
      ctx.moveTo(4.5, -9.5);
      ctx.quadraticCurveTo(7.5, -14.5 + antTilt, 9.5, -15 + antTilt);
      ctx.stroke();

      ctx.fillStyle = theme.fill;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-9.8, -15 + antTilt, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(9.8, -15 + antTilt, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -11.2);
      ctx.bezierCurveTo(10.5, -11.2, 13.8, -3.5, 12.8, 4.8);
      ctx.lineTo(14.5, 9.5);
      ctx.lineTo(8, 11.2);
      ctx.lineTo(4.5, 14);
      ctx.lineTo(0, 11.2);
      ctx.lineTo(-4.5, 14);
      ctx.lineTo(-8, 11.2);
      ctx.lineTo(-14.5, 9.5);
      ctx.lineTo(-12.8, 4.8);
      ctx.bezierCurveTo(-13.8, -3.5, -10.5, -11.2, 0, -11.2);
      ctx.closePath();
      fillAndOutline();

      ctx.save();
      ctx.fillStyle = theme.highlight;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(-4.5, -6.5, 3.2, 1.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawAngryEyes(ctx, -4.4, 4.4, -1.6, 3.05, 1.35, 1.9, pupilDx, browDrop);
      drawFangedScowl(ctx, 4.5, false, pose === 1);
    } else if (variant === 1) {
      ctx.beginPath();
      ctx.moveTo(-10, -14.5);
      ctx.lineTo(-4, -9.5);
      ctx.lineTo(4, -9.5);
      ctx.lineTo(10, -14.5);
      ctx.lineTo(12.5, -2);
      ctx.lineTo(15, 4.5);
      ctx.lineTo(10.5, 12.5);
      ctx.lineTo(4, 10);
      ctx.lineTo(0, 14);
      ctx.lineTo(-4, 10);
      ctx.lineTo(-10.5, 12.5);
      ctx.lineTo(-15, 4.5);
      ctx.lineTo(-12.5, -2);
      ctx.closePath();
      fillAndOutline();

      drawAngryEyes(ctx, -4.3, 4.3, -1.8, 2.9, 1.35, 2.3, -pupilDx, browDrop);
      drawFangedScowl(ctx, 4.2, true, pose === 0);
    } else {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-3.5, -11);
      ctx.lineTo(-8, -15.5 + antTilt);
      ctx.moveTo(3.5, -11);
      ctx.lineTo(8, -15.5 + antTilt);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -12.5);
      ctx.lineTo(9.5, -8.5);
      ctx.lineTo(14.5, 0);
      ctx.lineTo(11.5, 11);
      ctx.lineTo(4, 13.5);
      ctx.lineTo(0, 10.5);
      ctx.lineTo(-4, 13.5);
      ctx.lineTo(-11.5, 11);
      ctx.lineTo(-14.5, 0);
      ctx.lineTo(-9.5, -8.5);
      ctx.closePath();
      fillAndOutline();

      drawAngryEyes(ctx, -4.4, 4.4, -1.4, 2.95, 1.35, 2.1, pupilDx, browDrop);
      drawFangedScowl(ctx, 4.4, true, pose === 1);
    }
  }

  ctx.restore();
  return canvas;
}

// Reverted original clean beaker interior: deep navy gradient + subtle dot grid + danger line (NO vertical lanes)
function drawStaticBackdropCanvas(dpr: number): AnyCanvasSurface {
  const [canvas, ctx] = makeOffscreen(GRID_W, GRID_H, dpr);

  const grad = ctx.createLinearGradient(0, 0, GRID_W, GRID_H);
  grad.addColorStop(0, '#102638');
  grad.addColorStop(1, '#193B54');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, GRID_W, GRID_H);

  // Original subtle dot grid
  ctx.fillStyle = 'rgba(169, 220, 240, 0.16)';
  for (let c = 1; c < BOARD_COLS; c++) {
    for (let r = 1; r < BOARD_ROWS; r++) {
      ctx.beginPath();
      ctx.arc(c * CELL, r * CELL, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Spawn neck danger zone dashed line (row 2)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 123, 133, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(6, CELL * 2);
  ctx.lineTo(GRID_W - 6, CELL * 2);
  ctx.stroke();
  ctx.restore();

  return canvas;
}

export function getBoardDpr(explicitDpr?: number): number {
  if (explicitDpr !== undefined) {
    return Math.min(Math.max(explicitDpr || 1, 1), 1.5);
  }
  return typeof window !== 'undefined' ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.5) : 1.5;
}

export function getSpriteBank(explicitDpr?: number): SpriteBank {
  // Cap DPR at 1.5 to drastically reduce offscreen & board canvas VRAM/fill-rate
  const dpr = getBoardDpr(explicitDpr);
  if (cachedBank && cachedBank.dpr === dpr) {
    return cachedBank;
  }
  clearSpriteBankCache();

  const colors: VirusColor[] = ['red', 'yellow', 'blue'];
  const connects: ConnectDir[] = ['none', 'left', 'right', 'up', 'down'];
  const viruses: AnyCanvasSurface[] = new Array(18);
  const capsules: AnyCanvasSurface[] = new Array(15);
  const ghosts: AnyCanvasSurface[] = new Array(15);

  for (let ci = 0; ci < colors.length; ci++) {
    const color = colors[ci];
    for (let variant = 0; variant < 3; variant++) {
      const base = (ci * 3 + variant) * 2;
      viruses[base] = drawScaryVirusSprite(color, variant, 0, dpr);
      viruses[base + 1] = drawScaryVirusSprite(color, variant, 1, dpr);
    }
    for (let ki = 0; ki < connects.length; ki++) {
      const connect = connects[ki];
      const slot = ci * 5 + ki;
      capsules[slot] = drawCapsuleSprite(color, connect, dpr);
      ghosts[slot] = drawGhostSprite(color, connect, dpr);
    }
  }

  cachedBank = {
    dpr,
    viruses,
    capsules,
    ghosts,
    backdrop: drawStaticBackdropCanvas(dpr),
  };
  return cachedBank;
}

export function spawnPopBurstsIntoFx(
  fx: BoardFxState,
  bursts: PopBurst[],
  popup: GameEngineState['lastClearPopup'],
  reducedMotion: boolean,
  fxScale = 1
) {
  for (let idx = 0; idx < bursts.length; idx++) {
    const b = bursts[idx];
    const cx = b.x * CELL + HALF;
    const cy = b.y * CELL + HALF;
    const theme = VIRUS_THEME[b.color];
    const isVirus = b.kind === 'virus';

    if (fx.ringPool.getActiveCount() >= MAX_ACTIVE_RINGS) {
      fx.ringPool.releaseAt(0);
    }
    const ring = fx.ringPool.acquire();
    ring.x = cx;
    ring.y = cy;
    ring.maxRadius = reducedMotion ? 20 : isVirus ? 36 : 28;
    ring.color = isVirus ? '#FFE885' : theme.highlight;
    ring.innerColor = theme.fill;
    ring.isVirus = isVirus;
    ring.life = 0;
    ring.maxLife = reducedMotion ? 160 : 280;

    if (!reducedMotion) {
      const baseCount = isVirus ? 6 : 4;
      const count = Math.max(2, Math.round(baseCount * fxScale));
      for (let i = 0; i < count; i++) {
        if (fx.particlePool.getActiveCount() >= MAX_ACTIVE_PARTICLES) {
          fx.particlePool.releaseAt(0);
        }
        const angle = (i * Math.PI * 2) / count + (idx % 3) * 0.35;
        const speed = isVirus ? 0.09 + (i % 2) * 0.04 : 0.068 + (i % 2) * 0.03;
        const p = fx.particlePool.acquire();
        p.x = cx + Math.cos(angle) * 5;
        p.y = cy + Math.sin(angle) * 5;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.radius = i % 2 === 0 ? 4 : 3;
        p.color = i % 2 === 0 ? theme.highlight : '#FFE885';
        p.alpha = 1;
        p.life = 0;
        p.maxLife = isVirus ? 310 : 240;
      }
    }
  }

  if (popup) {
    if (fx.popupPool.getActiveCount() >= MAX_ACTIVE_POPUPS) {
      fx.popupPool.releaseAt(0);
    }
    const rawX = popup.x * CELL + HALF;
    const rawY = popup.y * CELL + HALF - 30;
    const px = Math.max(66, Math.min(GRID_W - 66, rawX));
    const py = Math.max(40, Math.min(GRID_H - 36, rawY));
    const isCombo = popup.comboChain >= 2;
    const theme = VIRUS_THEME[popup.color];

    const pop = fx.popupPool.acquire();
    pop.x = px;
    pop.y = py;
    pop.topLabel = isCombo
      ? `CHAIN x${popup.comboChain}!`
      : popup.virusesCleared > 0
        ? `POP! ×${popup.chainMultiplier}`
        : `MATCH ×${popup.chainMultiplier}`;
    pop.bottomLabel = `+${popup.points}`;
    pop.accentColor = isCombo ? '#FFE885' : theme.highlight;
    pop.isCombo = isCombo;
    pop.life = 0;
    pop.maxLife = reducedMotion ? 480 : 660;
  }
}

export function stepAndDrawBoardSnapshot(
  ctx: AnyCanvas2DContext,
  snapshot: BoardRenderSnapshot,
  fx: BoardFxState,
  cache: BoardRenderCache,
  dtMs: number,
  nowMs: number,
  reducedMotion: boolean,
  forceRedraw = false,
  explicitDpr?: number
): boolean {
  const bank = getSpriteBank(explicitDpr);
  const animFrame: 0 | 1 = reducedMotion ? 0 : (Math.floor(nowMs / 750) % 2) as 0 | 1;
  const rings = fx.ringPool.getActive();
  const particles = fx.particlePool.getActive();
  const popups = fx.popupPool.getActive();
  const hasFx = rings.length > 0 || particles.length > 0 || popups.length > 0;
  const cap = snapshot.activeCapsule;
  const capId = cap ? cap.id : '';
  const capX = cap ? cap.x : -999;
  const capY = cap ? cap.y : -999;
  const capRot = cap ? cap.rotation : -1;

  const targetBackingW = Math.round(GRID_W * bank.dpr);
  const gridDirty =
    cache.settledCanvas === null ||
    cache.settledCanvas.width !== targetBackingW ||
    cache.settledGridVersion !== snapshot.gridVersion ||
    cache.settledSessionId !== snapshot.sessionId;

  const unchanged =
    cache.initialized &&
    cache.lastSessionId === snapshot.sessionId &&
    cache.lastPhase === snapshot.phase &&
    cache.lastAnimFrame === animFrame &&
    cache.lastCapId === capId &&
    cache.lastCapX === capX &&
    cache.lastCapY === capY &&
    cache.lastCapRot === capRot;

  // Fast dirty-skip: 0 allocations & 0 canvas draws when idle
  if (!forceRedraw && !gridDirty && !hasFx && unchanged) {
    return false;
  }

  // Rebuild single offscreen static canvas (backdrop + capsules) ONLY when grid or session changes
  if (gridDirty) {
    if (!cache.settledCanvas || cache.settledCanvas.width !== targetBackingW) {
      releaseCanvas(cache.settledCanvas);
      cache.settledCanvas = makeOffscreen(GRID_W, GRID_H, bank.dpr)[0];
    }

    const sCtx = cache.settledCanvas.getContext('2d')!;
    sCtx.setTransform(bank.dpr, 0, 0, bank.dpr, 0, 0);
    sCtx.drawImage(bank.backdrop, 0, 0, GRID_W, GRID_H);

    const packed = snapshot.packedGrid;
    cache.virusPool.releaseAll();
    for (let y = 0; y < BOARD_ROWS; y++) {
      const rowBase = y * BOARD_COLS;
      for (let x = 0; x < BOARD_COLS; x++) {
        const code = packed[rowBase + x];
        if (code === 0) continue;
        if (code <= 9) {
          const v = code - 1;
          const entry = cache.virusPool.acquire();
          entry.x = x;
          entry.y = y;
          entry.color = idxToColor((v / 3) | 0);
          entry.variant = v % 3;
        } else {
          const sprite = bank.capsules[code - 10];
          if (sprite) {
            sCtx.drawImage(sprite, x * CELL, y * CELL, CELL, CELL);
          }
        }
      }
    }

    cache.settledGridVersion = snapshot.gridVersion;
    cache.settledSessionId = snapshot.sessionId;
  }

  cache.initialized = true;
  cache.lastSessionId = snapshot.sessionId;
  cache.lastPhase = snapshot.phase;
  cache.lastAnimFrame = animFrame;
  cache.lastCapId = capId;
  cache.lastCapX = capX;
  cache.lastCapY = capY;
  cache.lastCapRot = capRot;

  // 1. Blit backdrop + settled capsules, then draw pooled virus sprites for current pose
  ctx.drawImage(cache.settledCanvas!, 0, 0, GRID_W, GRID_H);
  const viruses = cache.virusPool.getActive();
  for (let i = 0; i < viruses.length; i++) {
    const v = viruses[i];
    const sprite = bank.viruses[(colorToIdx(v.color) * 3 + v.variant) * 2 + animFrame];
    if (sprite) {
      ctx.drawImage(
        sprite,
        v.x * CELL - SPRITE_PAD,
        v.y * CELL - SPRITE_PAD,
        VIRUS_SPRITE_SIZE,
        VIRUS_SPRITE_SIZE
      );
    }
  }

  // 2. Pooled Ghost preview + Active falling capsule rendering (0 heap allocations)
  if (cap && snapshot.phase === 'falling') {
    let ghostY = cache.ghostY;
    if (
      cache.ghostGridVersion !== snapshot.gridVersion ||
      cache.ghostCapId !== capId ||
      cache.ghostCapX !== capX ||
      cache.ghostCapY !== capY ||
      cache.ghostCapRot !== capRot
    ) {
      ghostY = getPackedGhostCapsuleY(snapshot.packedGrid, cap.x, cap.y, cap.rotation);
      cache.ghostGridVersion = snapshot.gridVersion;
      cache.ghostCapId = capId;
      cache.ghostCapX = capX;
      cache.ghostCapY = capY;
      cache.ghostCapRot = capRot;
      cache.ghostY = ghostY;
    }

    const capPool = cache.capsuleRenderPool;
    capPool.releaseAll();

    const g0 = capPool.acquire();
    const g1 = capPool.acquire();
    g0.isGhost = true;
    g1.isGhost = true;
    fillCapsuleSegments(cap.x, ghostY, cap.rotation, cap.colors[0], cap.colors[1], g0, g1);

    const a0 = capPool.acquire();
    const a1 = capPool.acquire();
    a0.isGhost = false;
    a1.isGhost = false;
    fillCapsuleSegments(cap.x, cap.y, cap.rotation, cap.colors[0], cap.colors[1], a0, a1);

    const segs = capPool.getActive();
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const spriteIdx = colorToIdx(s.color) * 5 + connectToIdx(s.connect);
      const sprite = s.isGhost ? bank.ghosts[spriteIdx] : bank.capsules[spriteIdx];
      if (sprite) {
        ctx.drawImage(sprite, s.x * CELL, s.y * CELL, CELL, CELL);
      }
    }
    capPool.releaseAll();
  }

  // 3. Pooled Pop explosion rings, particles & floating score callouts
  if (hasFx) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.life += dtMs;
      const t = Math.min(1, ring.life / ring.maxLife);
      if (t >= 1) {
        fx.ringPool.releaseAt(i);
        continue;
      }

      const ease = 1 - Math.pow(1 - t, 3);
      const radius = 8 + (ring.maxRadius - 8) * ease;

      ctx.save();
      ctx.globalAlpha = (1 - t) * (ring.isVirus ? 0.75 : 0.52);
      ctx.fillStyle = ring.isVirus ? ring.innerColor : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = (1 - t) * 0.95;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, 3.8 * (1 - t));
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dtMs;
      const t = Math.min(1, p.life / p.maxLife);
      if (t >= 1) {
        fx.particlePool.releaseAt(i);
        continue;
      }

      p.x += p.vx * dtMs;
      p.y += p.vy * dtMs;
      const r = Math.max(0.8, p.radius * (1 - t * 0.7));

      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.life += dtMs;
      const t = Math.min(1, pop.life / pop.maxLife);
      if (t >= 1) {
        fx.popupPool.releaseAt(i);
        continue;
      }

      const rise = reducedMotion ? 0 : t * 28;
      const alpha = t < 0.14 ? t / 0.14 : t > 0.76 ? Math.max(0, (1 - t) / 0.24) : 1;
      const scale = reducedMotion ? 1 : t < 0.15 ? 0.72 + (t / 0.15) * 0.34 : 1.06 - (t - 0.15) * 0.08;

      ctx.save();
      ctx.translate(pop.x, pop.y - rise);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;

      const w = pop.isCombo ? 124 : 104;
      const h = 46;
      roundRectPath(ctx, -w / 2, -h / 2, w, h, 13, 13, 13, 13);
      ctx.fillStyle = 'rgba(16, 38, 56, 0.9)';
      ctx.fill();
      ctx.strokeStyle = pop.accentColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pop.accentColor;
      ctx.font = `700 ${pop.isCombo ? 13 : 11.5}px 'Fredoka', 'Nunito', system-ui, sans-serif`;
      ctx.fillText(pop.topLabel, 0, -9);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${pop.isCombo ? 19 : 17}px 'Fredoka', 'Nunito', system-ui, sans-serif`;
      ctx.fillText(pop.bottomLabel, 0, 10);
      ctx.restore();
    }
  }

  return true;
}

export function stepAndDrawBoardCanvas(
  ctx: AnyCanvas2DContext,
  state: GameEngineState,
  fx: BoardFxState,
  cache: BoardRenderCache,
  dtMs: number,
  nowMs: number,
  reducedMotion: boolean,
  forceRedraw = false,
  explicitDpr?: number
): boolean {
  if (!cache.fallbackPackedGrid) {
    cache.fallbackPackedGrid = new Uint8Array(TOTAL_BOARD_CELLS);
  }
  if (cache.fallbackGridRef !== state.grid || cache.settledSessionId !== state.sessionId) {
    encodeGridToPacked(state.grid, cache.fallbackPackedGrid);
    cache.fallbackGridRef = state.grid;
    cache.fallbackGridVersion++;
  }
  return stepAndDrawBoardSnapshot(
    ctx,
    {
      sessionId: state.sessionId,
      phase: state.phase,
      gridVersion: cache.fallbackGridVersion,
      packedGrid: cache.fallbackPackedGrid,
      activeCapsule: state.activeCapsule,
    },
    fx,
    cache,
    dtMs,
    nowMs,
    reducedMotion,
    forceRedraw,
    explicitDpr
  );
}
