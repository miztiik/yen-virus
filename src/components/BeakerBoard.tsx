import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { BOARD_ROWS, type GameEngineState, type PlayPhase, type PopBurst } from '../game/types';
import {
  BOARD_H,
  BOARD_W,
  CELL,
  clearBoardFxState,
  clearBoardRenderCache,
  clearSpriteBankCache,
  createBoardFxState,
  createBoardRenderCache,
  encodeGridToPacked,
  getBoardDpr,
  GRID_H,
  GRID_W,
  GRID_X,
  GRID_Y,
  LIP_INSET,
  NECK_INSET,
  resetBoardFxState,
  spawnPopBurstsIntoFx,
  stepAndDrawBoardSnapshot,
  TOTAL_BOARD_CELLS,
  type BoardFxState,
  type BoardRenderCache,
} from './boardSprites';
import type { BoardWorkerInboundMessage } from './boardRenderWorker';

export interface BeakerBoardHandle {
  renderFrame: (state: GameEngineState, dtMs?: number, nowMs?: number, force?: boolean) => void;
  triggerBursts: (
    bursts: PopBurst[],
    popup: GameEngineState['lastClearPopup'],
    fxScale?: number
  ) => void;
  resetFx: () => void;
  clearCaches: (clearSprites?: boolean) => void;
}

interface BeakerBoardProps {
  state: GameEngineState;
  paused?: boolean;
}

interface ComboOverlayState {
  id: string;
  comboChain: number;
  chainMultiplier: number;
  points: number;
}

const BOTTLE_OUTLINE_PATH = `M ${GRID_X + NECK_INSET} 18
  H ${GRID_X + GRID_W - NECK_INSET}
  V 54
  Q ${GRID_X + GRID_W + 14} 58 ${GRID_X + GRID_W + 14} 84
  V ${GRID_Y + GRID_H - 6}
  Q ${GRID_X + GRID_W + 14} ${GRID_Y + GRID_H + 16} ${GRID_X + GRID_W - 8} ${GRID_Y + GRID_H + 16}
  H ${GRID_X + 8}
  Q ${GRID_X - 14} ${GRID_Y + GRID_H + 16} ${GRID_X - 14} ${GRID_Y + GRID_H - 6}
  V 84
  Q ${GRID_X - 14} 58 ${GRID_X + NECK_INSET} 54 Z`;

const WELL_LEFT_PCT = `${(GRID_X / BOARD_W) * 100}%`;
const WELL_TOP_PCT = `${(GRID_Y / BOARD_H) * 100}%`;
const WELL_WIDTH_PCT = `${(GRID_W / BOARD_W) * 100}%`;
const WELL_HEIGHT_PCT = `${(GRID_H / BOARD_H) * 100}%`;
const BEAKER_SIZE: React.CSSProperties & { '--beaker-ratio': number } = {
  aspectRatio: `${BOARD_W} / ${BOARD_H}`,
  '--beaker-ratio': BOARD_W / BOARD_H,
};
const TICK_ROWS = Array.from({ length: Math.floor((BOARD_ROWS - 1) / 4) }, (_, index) => (index + 1) * 4);

export const BeakerBoard = React.memo(
  React.forwardRef<BeakerBoardHandle, BeakerBoardProps>(({ state, paused = false }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasHostRef = useRef<HTMLDivElement | null>(null);
    const canvasElRef = useRef<HTMLCanvasElement | null>(null);
    const workerRef = useRef<Worker | null>(null);

    // Main-thread fallback state (used only if OffscreenCanvas / Worker is unavailable)
    const fallbackCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const fallbackFxRef = useRef<BoardFxState | null>(null);
    const fallbackCacheRef = useRef<BoardRenderCache | null>(null);
    const fallbackBackingDprRef = useRef<number>(0);

    // Shared compact packed-grid & dirty tracking state
    const packedGridRef = useRef<Uint8Array | null>(null);
    if (!packedGridRef.current) packedGridRef.current = new Uint8Array(TOTAL_BOARD_CELLS);
    const gridVersionRef = useRef<number>(0);
    const lastSentGridRef = useRef<GameEngineState['grid'] | null>(null);
    const lastSentSessionRef = useRef<string>('');
    const lastSentPhaseRef = useRef<PlayPhase | ''>('');
    const lastSentCapIdRef = useRef<string>('');
    const lastSentCapXRef = useRef<number>(-999);
    const lastSentCapYRef = useRef<number>(-999);
    const lastSentCapRotRef = useRef<number>(-1);

    const lastSessionIdRef = useRef<string>('');
    const lastBurstFirstIdRef = useRef<string>('');
    const lastBurstCountRef = useRef<number>(0);
    const lastDomVirusesRef = useRef<number>(-1);
    const lastDomScoreRef = useRef<number>(-1);
    const lastDomPhaseRef = useRef<string>('');
    const comboTimerRef = useRef<number | null>(null);
    const reducedMotionRef = useRef<boolean>(false);
    const pausedRef = useRef<boolean>(paused);
    pausedRef.current = paused;

    const [comboOverlay, setComboOverlay] = useState<ComboOverlayState | null>(null);

    const ensureFallbackBacking = useCallback((checkSize = false) => {
      const canvas = canvasElRef.current;
      if (!canvas) return null;
      if (!checkSize && fallbackCtxRef.current && fallbackBackingDprRef.current > 0) {
        return fallbackCtxRef.current;
      }
      const dpr = getBoardDpr();
      const targetW = Math.round(GRID_W * dpr);
      const targetH = Math.round(GRID_H * dpr);
      let needsTransform = false;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        fallbackCtxRef.current = canvas.getContext('2d', { alpha: false });
        if (fallbackCacheRef.current) {
          fallbackCacheRef.current.initialized = false;
        }
        needsTransform = true;
      } else if (!fallbackCtxRef.current) {
        fallbackCtxRef.current = canvas.getContext('2d', { alpha: false });
        needsTransform = true;
      }
      fallbackBackingDprRef.current = dpr;
      const ctx = fallbackCtxRef.current;
      if (!ctx) return null;
      if (needsTransform) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return ctx;
    }, []);

    // Create <canvas>, transfer control to OffscreenCanvas Web Worker, and tear down cleanly
    useEffect(() => {
      const host = canvasHostRef.current;
      if (!host) return;

      if (typeof window !== 'undefined' && window.matchMedia) {
        reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }

      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute(
        'aria-label',
        `Clinic beaker board with ${lastDomVirusesRef.current >= 0 ? lastDomVirusesRef.current : 0} viruses remaining`
      );
      canvas.className = 'block h-full w-full rounded-[10px] border-[3px] border-[#163042]';
      host.appendChild(canvas);
      canvasElRef.current = canvas;

      let worker: Worker | null = null;
      const canUseOffscreenWorker =
        typeof canvas.transferControlToOffscreen === 'function' && typeof Worker !== 'undefined';

      if (canUseOffscreenWorker) {
        try {
          const offscreen = canvas.transferControlToOffscreen();
          worker = new Worker(new URL('./boardRenderWorker.ts', import.meta.url), {
            type: 'module',
          });
          workerRef.current = worker;
          const initMsg: BoardWorkerInboundMessage = {
            type: 'init',
            canvas: offscreen,
            dpr: getBoardDpr(),
            reducedMotion: reducedMotionRef.current,
            paused: pausedRef.current,
          };
          worker.postMessage(initMsg, [offscreen]);
        } catch {
          worker = null;
          workerRef.current = null;
        }
      }

      if (!worker) {
        fallbackFxRef.current = createBoardFxState();
        fallbackCacheRef.current = createBoardRenderCache();
      }

      // Reset sent tracking so the active state renders onto the fresh worker/canvas immediately
      lastSentGridRef.current = null;
      lastSentSessionRef.current = '';
      lastSentPhaseRef.current = '';

      const onVisibility = () => {
        if (workerRef.current) {
          const msg: BoardWorkerInboundMessage = {
            type: 'config',
            paused: document.hidden || pausedRef.current,
          };
          workerRef.current.postMessage(msg);
        }
      };
      document.addEventListener('visibilitychange', onVisibility);

      let mq: MediaQueryList | null = null;
      const onMotionChange = (e: MediaQueryListEvent) => {
        reducedMotionRef.current = e.matches;
        if (workerRef.current) {
          const msg: BoardWorkerInboundMessage = {
            type: 'config',
            reducedMotion: e.matches,
          };
          workerRef.current.postMessage(msg);
        } else if (fallbackCacheRef.current) {
          fallbackCacheRef.current.initialized = false;
        }
      };
      if (typeof window !== 'undefined' && window.matchMedia) {
        mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        mq.addEventListener?.('change', onMotionChange);
      }

      return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        mq?.removeEventListener?.('change', onMotionChange);
        if (comboTimerRef.current !== null) {
          window.clearTimeout(comboTimerRef.current);
          comboTimerRef.current = null;
        }
        if (workerRef.current) {
          const disposeMsg: BoardWorkerInboundMessage = { type: 'dispose' };
          workerRef.current.postMessage(disposeMsg);
          workerRef.current.terminate();
          workerRef.current = null;
        }
        if (fallbackFxRef.current) {
          clearBoardFxState(fallbackFxRef.current);
          fallbackFxRef.current = null;
        }
        if (fallbackCacheRef.current) {
          clearBoardRenderCache(fallbackCacheRef.current, true);
          fallbackCacheRef.current = null;
        }
        fallbackCtxRef.current = null;
        fallbackBackingDprRef.current = 0;
        if (canvasElRef.current) {
          canvasElRef.current.remove();
          canvasElRef.current = null;
        }
      };
    }, []);

    // Forward paused prop transitions to the render worker
    useEffect(() => {
      if (workerRef.current) {
        const msg: BoardWorkerInboundMessage = {
          type: 'config',
          paused: paused || (typeof document !== 'undefined' && document.hidden),
        };
        workerRef.current.postMessage(msg);
      }
    }, [paused]);

    const showComboOverlay = useCallback((popup: GameEngineState['lastClearPopup']) => {
      if (!popup || popup.comboChain < 2) return;
      setComboOverlay({
        id: popup.id,
        comboChain: popup.comboChain,
        chainMultiplier: popup.chainMultiplier,
        points: popup.points,
      });
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
      }
      comboTimerRef.current = window.setTimeout(() => {
        setComboOverlay(null);
        comboTimerRef.current = null;
      }, 1150);
    }, []);

    const renderFrame = useCallback(
      (nextState: GameEngineState, dtMs = 0, nowMs = performance.now(), force = false) => {
        if (lastSessionIdRef.current !== nextState.sessionId) {
          lastSessionIdRef.current = nextState.sessionId;
          lastBurstFirstIdRef.current = '';
          lastBurstCountRef.current = 0;
          setComboOverlay(null);
          if (fallbackFxRef.current) resetBoardFxState(fallbackFxRef.current);
          if (fallbackCacheRef.current) fallbackCacheRef.current.initialized = false;
        }

        if (containerRef.current) {
          const ds = containerRef.current.dataset;
          const roundedScore = Math.round(nextState.score);
          if (lastDomVirusesRef.current !== nextState.virusesRemaining) {
            lastDomVirusesRef.current = nextState.virusesRemaining;
            ds.viruses = String(nextState.virusesRemaining);
            canvasElRef.current?.setAttribute(
              'aria-label',
              `Clinic beaker board with ${nextState.virusesRemaining} viruses remaining`
            );
          }
          if (lastDomScoreRef.current !== roundedScore) {
            lastDomScoreRef.current = roundedScore;
            ds.score = String(roundedScore);
          }
          if (lastDomPhaseRef.current !== nextState.phase) {
            lastDomPhaseRef.current = nextState.phase;
            ds.phase = nextState.phase;
          }
        }

        const cap = nextState.activeCapsule;
        const capId = cap ? cap.id : '';
        const capX = cap ? cap.x : -999;
        const capY = cap ? cap.y : -999;
        const capRot = cap ? cap.rotation : -1;
        const gridChanged =
          lastSentGridRef.current !== nextState.grid ||
          lastSentSessionRef.current !== nextState.sessionId;

        if (workerRef.current) {
          const stateChanged =
            gridChanged ||
            lastSentPhaseRef.current !== nextState.phase ||
            lastSentCapIdRef.current !== capId ||
            lastSentCapXRef.current !== capX ||
            lastSentCapYRef.current !== capY ||
            lastSentCapRotRef.current !== capRot;

          if (!force && !stateChanged) {
            return;
          }

          let packedToSend: Uint8Array | undefined;
          if (gridChanged) {
            gridVersionRef.current++;
            encodeGridToPacked(nextState.grid, packedGridRef.current!);
            packedToSend = packedGridRef.current!;
            lastSentGridRef.current = nextState.grid;
          }

          lastSentSessionRef.current = nextState.sessionId;
          lastSentPhaseRef.current = nextState.phase;
          lastSentCapIdRef.current = capId;
          lastSentCapXRef.current = capX;
          lastSentCapYRef.current = capY;
          lastSentCapRotRef.current = capRot;

          const msg: BoardWorkerInboundMessage = {
            type: 'state',
            sessionId: nextState.sessionId,
            phase: nextState.phase,
            gridVersion: gridVersionRef.current,
            packedGrid: packedToSend,
            activeCapsule: cap,
            force,
          };
          workerRef.current.postMessage(msg);
          return;
        }

        // Main-thread fallback when OffscreenCanvas/Worker isn't supported
        const ctx = ensureFallbackBacking(force);
        if (!ctx || !fallbackFxRef.current || !fallbackCacheRef.current) return;
        if (gridChanged) {
          gridVersionRef.current++;
          encodeGridToPacked(nextState.grid, packedGridRef.current!);
          lastSentGridRef.current = nextState.grid;
          lastSentSessionRef.current = nextState.sessionId;
        }
        stepAndDrawBoardSnapshot(
          ctx,
          {
            sessionId: nextState.sessionId,
            phase: nextState.phase,
            gridVersion: gridVersionRef.current,
            packedGrid: packedGridRef.current!,
            activeCapsule: cap,
          },
          fallbackFxRef.current,
          fallbackCacheRef.current,
          dtMs,
          nowMs,
          reducedMotionRef.current,
          force
        );
      },
      [ensureFallbackBacking]
    );

    const triggerBursts = useCallback(
      (bursts: PopBurst[], popup: GameEngineState['lastClearPopup'], fxScale = 1) => {
        if (bursts.length === 0) return;
        const firstId = bursts[0].id;
        const count = bursts.length;
        if (firstId === lastBurstFirstIdRef.current && count === lastBurstCountRef.current) return;
        lastBurstFirstIdRef.current = firstId;
        lastBurstCountRef.current = count;

        if (workerRef.current) {
          const msg: BoardWorkerInboundMessage = {
            type: 'bursts',
            bursts,
            popup,
            fxScale,
          };
          workerRef.current.postMessage(msg);
        } else if (fallbackFxRef.current) {
          spawnPopBurstsIntoFx(
            fallbackFxRef.current,
            bursts,
            popup,
            reducedMotionRef.current,
            fxScale
          );
        }
        showComboOverlay(popup);
      },
      [showComboOverlay]
    );

    const resetFx = useCallback(() => {
      lastBurstFirstIdRef.current = '';
      lastBurstCountRef.current = 0;
      if (workerRef.current) {
        const msg: BoardWorkerInboundMessage = { type: 'resetFx' };
        workerRef.current.postMessage(msg);
      } else {
        if (fallbackFxRef.current) resetBoardFxState(fallbackFxRef.current);
        if (fallbackCacheRef.current) fallbackCacheRef.current.initialized = false;
      }
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
        comboTimerRef.current = null;
      }
      setComboOverlay(null);
    }, []);

    const clearCaches = useCallback((clearSprites = false) => {
      lastBurstFirstIdRef.current = '';
      lastBurstCountRef.current = 0;
      lastSentGridRef.current = null;
      lastSentSessionRef.current = '';
      if (workerRef.current) {
        const msg: BoardWorkerInboundMessage = { type: 'clearCaches', clearSprites };
        workerRef.current.postMessage(msg);
      } else {
        if (fallbackFxRef.current) {
          if (clearSprites) {
            clearBoardFxState(fallbackFxRef.current);
          } else {
            resetBoardFxState(fallbackFxRef.current);
          }
        }
        if (fallbackCacheRef.current) {
          clearBoardRenderCache(fallbackCacheRef.current, clearSprites);
        }
        if (clearSprites) {
          clearSpriteBankCache();
        }
      }
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
        comboTimerRef.current = null;
      }
      setComboOverlay(null);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        renderFrame,
        triggerBursts,
        resetFx,
        clearCaches,
      }),
      [renderFrame, triggerBursts, resetFx, clearCaches]
    );

    useEffect(() => {
      if (state.lastPopBursts.length > 0) {
        triggerBursts(state.lastPopBursts, state.lastClearPopup);
      }
      renderFrame(state, 0, performance.now(), false);
    }, [state, renderFrame, triggerBursts]);

    return (
      <div
        ref={containerRef}
        data-testid="beaker-board"
        data-viruses={state.virusesRemaining}
        data-score={Math.round(state.score)}
        data-phase={state.phase}
        className="relative flex items-center justify-center select-none touch-none"
      >
        <div
          className="relative w-[min(100cqw,calc(100cqh*var(--beaker-ratio)),36rem)] max-w-full lg:h-[min(82vh,640px)] lg:w-auto"
          style={BEAKER_SIZE}
        >
          {/* Static Glass Beaker Frame */}
          <svg
            viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
            className="pointer-events-none block h-full w-full"
            aria-hidden="true"
          >
            <path
              d={BOTTLE_OUTLINE_PATH}
              transform="translate(0, 7)"
              fill="#163042"
              opacity={0.14}
            />
            <path
              d={BOTTLE_OUTLINE_PATH}
              fill="#D8F1F8"
              stroke="#163042"
              strokeWidth={4}
            />
            <rect
              x={GRID_X + LIP_INSET}
              y={10}
              width={GRID_W - LIP_INSET * 2}
              height={16}
              rx={8}
              fill="#F0FAFD"
              stroke="#163042"
              strokeWidth={3.5}
            />
            {TICK_ROWS.map((r) => (
              <line
                key={r}
                x1={GRID_X - 10}
                y1={GRID_Y + r * CELL}
                x2={GRID_X - 2}
                y2={GRID_Y + r * CELL}
                stroke="#163042"
                strokeWidth={2}
                strokeLinecap="round"
                opacity={0.45}
              />
            ))}
          </svg>

          {/* OffscreenCanvas Playfield Container (transferred to Web Worker) */}
          <div
            ref={canvasHostRef}
            data-testid="beaker-canvas-host"
            className="absolute"
            style={{
              left: WELL_LEFT_PCT,
              top: WELL_TOP_PCT,
              width: WELL_WIDTH_PCT,
              height: WELL_HEIGHT_PCT,
            }}
          />

          {/* Over-the-Jar Combo Chain Multiplier Visual Indicator */}
          {comboOverlay && (
            <div
              key={comboOverlay.id}
              data-testid="combo-chain-indicator"
              aria-live="polite"
              className="combo-banner-pop pointer-events-none absolute top-[18%] left-1/2 z-20 -translate-x-1/2"
            >
              <div className="relative flex flex-col items-center rounded-2xl border-2 border-[#163042] bg-gradient-to-b from-[#FFE885] via-[#FFC82C] to-[#FF9F1C] px-4 py-1.5 text-center shadow-[0_5px_0_#163042]">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#163042]">
                  Combo Chain
                </span>
                <div className="font-display flex items-baseline gap-1.5 leading-none text-[#163042]">
                  <span className="text-3xl font-bold drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]">
                    x{comboOverlay.comboChain}
                  </span>
                  <span className="rounded-lg bg-[#163042] px-1.5 py-0.5 font-mono-num text-[11px] font-extrabold text-[#FFE885]">
                    +{comboOverlay.points}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  })
);
