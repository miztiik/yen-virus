import { useCallback, useEffect, useRef, useState } from 'react';
import { Award } from 'lucide-react';
import type { ProfileProgressRequest, ProfileResponse } from './api/contracts';
import { apiClient } from './api/router';
import { loadPrefs, savePrefs, type MusicTrack } from './api/storage';
import { soundEngine } from './audio/synth';
import { ApiInspectorModal } from './components/ApiInspectorModal';
import type { BeakerBoardHandle } from './components/BeakerBoard';
import { GameHud } from './components/GameHud';
import { HowToPlayModal } from './components/HowToPlayModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileModal } from './components/ProfileModal';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import {
  advanceSprintEscalation,
  changeDifficultyMidStage,
  clearEngineScratch,
  createInitialGameState,
  hardDropCapsule,
  isCapsuleResting,
  lockActiveCapsule,
  moveCapsule,
  rotateCapsule,
  stepResolution,
  triggerInfiniteSurge,
} from './game/engine';
import { computeBoardAnalytics, type BoardAnalytics } from './game/boardWorker';
import { clearSpriteBankCache } from './components/boardSprites';
import {
  clampSwipeThresholdPx,
  createGestureConfig,
  createGestureSession,
  finishGestureSession,
  updateGestureSession,
  type GestureConfig,
  type GestureSession,
} from './game/gestures';
import type { Difficulty, GameEngineState, GameMode } from './game/types';

function scheduleBackgroundWork(fn: () => void): void {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
      fn,
      { timeout: 250 }
    );
  } else {
    setTimeout(fn, 0);
  }
}

type ScreenState = 'title' | 'playing' | 'paused' | 'won' | 'lost';

export default function App() {
  const initialPrefs = useRef(loadPrefs());
  const [screen, setScreen] = useState<ScreenState>('title');
  const [selectedMode, setSelectedMode] = useState<GameMode>('classic');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('normal');
  const playerName = initialPrefs.current.playerName.trim();
  const [musicMuted, setMusicMuted] = useState<boolean>(initialPrefs.current.musicMuted);
  const [sfxMuted, setSfxMuted] = useState<boolean>(initialPrefs.current.sfxMuted);
  const [musicTrack, setMusicTrack] = useState<MusicTrack>(initialPrefs.current.musicTrack);
  const [swipeThresholdPx, setSwipeThresholdPx] = useState<number>(
    initialPrefs.current.swipeThresholdPx
  );
  const [inspectorView, setInspectorView] = useState<'scores' | 'logs' | null>(null);
  const [showHowTo, setShowHowTo] = useState<boolean>(false);
  const [showProfile, setShowProfile] = useState<boolean>(false);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [toastBadges, setToastBadges] = useState<string[]>([]);
  const [runUnlockedBadges, setRunUnlockedBadges] = useState<string[]>([]);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const canFullscreen =
    document.fullscreenEnabled &&
    typeof document.documentElement.requestFullscreen === 'function' &&
    typeof document.exitFullscreen === 'function';

  const [gameState, setGameState] = useState<GameEngineState>(() =>
    createInitialGameState({
      sessionId: 'sess-init',
      mode: 'classic',
      difficulty: 'normal',
      stage: 1,
      bestScore: 0,
    })
  );

  const [boardAnalytics, setBoardAnalytics] = useState<BoardAnalytics | null>(null);

  // Refs for 60Hz loop decoupling & zero-React-rerender Canvas2D gameplay
  const boardRef = useRef<BeakerBoardHandle | null>(null);
  const lastAnalyzedGridRef = useRef<GameEngineState['grid'] | null>(null);
  const emaFrameMsRef = useRef<number>(16.7);
  const fxScaleRef = useRef<number>(1);
  const stateRef = useRef<GameEngineState>(gameState);
  const screenRef = useRef<ScreenState>(screen);
  const selectedModeRef = useRef<GameMode>(selectedMode);
  const selectedDifficultyRef = useRef<Difficulty>(selectedDifficulty);
  const didAutostartRef = useRef<boolean>(false);
  const bestScoreRef = useRef<number>(0);
  const dropAccumRef = useRef<number>(0);
  const resolveAccumRef = useRef<number>(0);
  const heldDirRef = useRef<'left' | 'right' | null>(null);
  const dasAccumRef = useRef<number>(0);
  const dasActiveRef = useRef<boolean>(false);
  const softDropHeldRef = useRef<boolean>(false);
  const softDropAccumRef = useRef<number>(0);
  const scoreSubmittedForSessionRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const gestureRef = useRef<GestureSession | null>(null);
  const gestureConfigRef = useRef<GestureConfig>(
    createGestureConfig(initialPrefs.current.swipeThresholdPx)
  );
  const pendingVirusesClearedRef = useRef<number>(0);
  const pendingTurnVirusesRef = useRef<number>(0);
  const pendingComboChainRef = useRef<number>(0);

  useEffect(() => {
    selectedModeRef.current = selectedMode;
  }, [selectedMode]);

  useEffect(() => {
    selectedDifficultyRef.current = selectedDifficulty;
  }, [selectedDifficulty]);

  const syncState = useCallback((next: GameEngineState) => {
    stateRef.current = next;
    bestScoreRef.current = Math.max(bestScoreRef.current, next.bestScore);
    if (lastAnalyzedGridRef.current !== next.grid) {
      lastAnalyzedGridRef.current = next.grid;
      setBoardAnalytics(computeBoardAnalytics(next.grid));
    }
    setGameState(next);
  }, []);

  const renderBoardOnly = useCallback((next: GameEngineState) => {
    stateRef.current = next;
    bestScoreRef.current = Math.max(bestScoreRef.current, next.bestScore);
    boardRef.current?.renderFrame(next, 0, performance.now());
  }, []);

  const syncProfileProgress = useCallback(
    async (payload: ProfileProgressRequest, silentDuringPlay = false) => {
      const res = await apiClient.recordProfileProgress(payload);
      if (res.ok && res.data) {
        if (!silentDuringPlay || res.data.newlyUnlocked.length > 0) {
          setProfile(res.data);
        }
        if (res.data.newlyUnlocked.length > 0) {
          const titles = res.data.newlyUnlocked.map((a) => a.title);
          setRunUnlockedBadges((prev) => Array.from(new Set([...prev, ...titles])));
          setToastBadges(titles);
          if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
          }
          toastTimerRef.current = window.setTimeout(() => {
            setToastBadges([]);
            toastTimerRef.current = null;
          }, 4200);
        }
      }
    },
    []
  );

  const handleOpenProfile = useCallback(async () => {
    const res = await apiClient.getProfile();
    if (res.ok && res.data) {
      setProfile(res.data);
      setShowProfile(true);
    }
  }, []);

  const handleResetProfile = useCallback(async () => {
    const res = await apiClient.resetProfile();
    if (res.ok && res.data) {
      setProfile(res.data);
      setRunUnlockedBadges([]);
      setToastBadges([]);
    }
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(document.fullscreenElement === document.documentElement);
      setFullscreenError(null);
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const exiting = document.fullscreenElement === document.documentElement;
    setFullscreenError(null);
    try {
      if (exiting) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch (error) {
      console.warn('Could not change game fullscreen mode.', error);
      setFullscreenError(exiting ? 'Could not exit full screen.' : 'Full screen is unavailable in this tab.');
    }
  }, []);

  // Sync document.body.dataset.state for shell hygiene & testing
  useEffect(() => {
    screenRef.current = screen;
    const mapped =
      screen === 'won' || screen === 'lost' ? 'gameover' : screen;
    document.body.dataset.state = mapped;
  }, [screen]);

  // Persist audio, name, and touchscreen gesture preferences
  useEffect(() => {
    soundEngine.setMuteState(musicMuted, sfxMuted);
    soundEngine.setTrack(musicTrack);
    savePrefs({ musicMuted, sfxMuted, musicTrack, playerName, swipeThresholdPx });
    if (
      screen === 'playing' &&
      !musicMuted &&
      !showHowTo &&
      !showProfile &&
      inspectorView === null
    ) {
      soundEngine.startMusic();
    } else {
      soundEngine.stopMusic();
    }
  }, [
    musicMuted,
    sfxMuted,
    musicTrack,
    playerName,
    swipeThresholdPx,
    screen,
    showHowTo,
    showProfile,
    inspectorView,
  ]);

  // Bootstrap health check, initial best score, and browser-cached profile
  useEffect(() => {
    void apiClient.getHealth();
    void apiClient.getModes();
    void apiClient.getProfile().then((res) => {
      if (res.ok && res.data) {
        setProfile(res.data);
        bestScoreRef.current = Math.max(bestScoreRef.current, res.data.stats.bestScore);
      }
    });
    void apiClient.getScores('all').then((res) => {
      if (res.ok && res.data && res.data.entries.length > 0) {
        bestScoreRef.current = Math.max(bestScoreRef.current, res.data.entries[0].score);
      }
    });
  }, []);

  const submitEndOfRunScore = useCallback(
    async (finalState: GameEngineState, won: boolean) => {
      if (scoreSubmittedForSessionRef.current === finalState.sessionId) return;
      scoreSubmittedForSessionRef.current = finalState.sessionId;

      await apiClient.recordEvent(finalState.sessionId, {
        type: won ? 'STAGE_WON' : 'GAME_OVER',
        score: Math.round(finalState.score),
        virusesRemaining: finalState.virusesRemaining,
        comboChain: finalState.maxCombo,
        stage: finalState.stage,
      });

      const res = await apiClient.submitScore({
        sessionId: finalState.sessionId,
        playerName,
        mode: finalState.mode,
        difficulty: finalState.difficulty,
        score: Math.round(finalState.score),
        virusesCleared: finalState.virusesCleared,
        stageReached: finalState.mode === 'sprint' ? finalState.sprintLevel : finalState.stage,
        maxCombo: finalState.maxCombo,
        won,
      });
      if (res.ok) {
        setScoreSaved(true);
      }

      const virusesDelta = pendingVirusesClearedRef.current;
      const turnViruses = pendingTurnVirusesRef.current;
      const maxCombo = Math.max(finalState.maxCombo, pendingComboChainRef.current);
      pendingVirusesClearedRef.current = 0;
      pendingTurnVirusesRef.current = 0;
      pendingComboChainRef.current = 0;

      const stageCompleted =
        won && (finalState.mode === 'classic' || finalState.mode === 'puzzle')
          ? finalState.stage
          : undefined;
      void syncProfileProgress({
        playerName,
        mode: finalState.mode,
        difficulty: finalState.difficulty,
        score: Math.round(finalState.score),
        virusesClearedDelta: virusesDelta > 0 ? virusesDelta : undefined,
        turnVirusesCleared: turnViruses > 0 ? turnViruses : undefined,
        comboChain: maxCombo > 0 ? maxCombo : undefined,
        stageCompleted,
        won,
      });
    },
    [playerName, syncProfileProgress]
  );

  const startNewRun = useCallback(
    async (mode: GameMode, difficulty: Difficulty, stage = 1, carryScore = 0) => {
      soundEngine.unlock();
      setScoreSaved(false);
      if (stage === 1 && carryScore === 0) {
        setRunUnlockedBadges([]);
      }
      dropAccumRef.current = 0;
      resolveAccumRef.current = 0;
      heldDirRef.current = null;
      dasAccumRef.current = 0;
      dasActiveRef.current = false;
      softDropHeldRef.current = false;
      softDropAccumRef.current = 0;
      pendingVirusesClearedRef.current = 0;
      pendingTurnVirusesRef.current = 0;
      pendingComboChainRef.current = 0;
      lastAnalyzedGridRef.current = null;
      clearEngineScratch();
      boardRef.current?.clearCaches();
      scoreSubmittedForSessionRef.current = null;

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      const sessRes = await apiClient.createSession({ mode, difficulty, stage });
      const sessionId = sessRes.data?.sessionId ?? `sess-${Date.now()}`;

      const fresh = createInitialGameState({
        sessionId,
        mode,
        difficulty,
        stage,
        bestScore: Math.max(bestScoreRef.current, carryScore),
      });

      if (carryScore > 0) {
        fresh.score = carryScore;
        fresh.bestScore = Math.max(fresh.bestScore, carryScore);
        fresh.scoreHistory = [carryScore];
      }

      syncState(fresh);
      window.scrollTo({ top: 0, behavior: 'auto' });
      setScreen('playing');

      void apiClient.recordEvent(sessionId, {
        type: 'SESSION_STARTED',
        score: fresh.score,
        virusesRemaining: fresh.virusesRemaining,
        comboChain: 0,
        stage: fresh.stage,
      });

      void syncProfileProgress({
        playerName,
        gameStarted: stage === 1 && carryScore === 0,
        mode,
        difficulty,
      });
    },
    [playerName, syncProfileProgress, syncState]
  );

  // ?autostart=1 support for instant launch / verification (runs once)
  useEffect(() => {
    if (didAutostartRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      didAutostartRef.current = true;
      void startNewRun('classic', 'normal', 1, 0);
    }
  }, [startNewRun]);

  // Action handlers (capsule movement & rotation paint directly to Canvas2D with zero React re-renders)
  const handleMove = useCallback(
    (dx: number, dy: number) => {
      if (screenRef.current !== 'playing') return;
      soundEngine.unlock();
      const res = moveCapsule(stateRef.current, dx, dy);
      if (res.moved) {
        if (dx !== 0) soundEngine.playMove();
        if (dy > 0) dropAccumRef.current = 0;
        renderBoardOnly(res.state);
      } else if (dy > 0 && stateRef.current.phase === 'falling') {
        const locked = lockActiveCapsule(stateRef.current, 0);
        resolveAccumRef.current = 55;
        soundEngine.playLock();
        renderBoardOnly(locked);
      }
    },
    [renderBoardOnly]
  );

  const handleRotate = useCallback(() => {
    if (screenRef.current !== 'playing') return;
    soundEngine.unlock();
    const res = rotateCapsule(stateRef.current, 1);
    if (res.rotated) {
      soundEngine.playRotate();
      renderBoardOnly(res.state);
    }
  }, [renderBoardOnly]);

  const handleHardDrop = useCallback(() => {
    if (screenRef.current !== 'playing') return;
    soundEngine.unlock();
    const res = hardDropCapsule(stateRef.current);
    if (res.state !== stateRef.current) {
      resolveAccumRef.current = 55;
      soundEngine.playLock();
      syncState(res.state);
    }
  }, [syncState]);

  // Main requestAnimationFrame simulation & Canvas2D render loop (clamped dt <= 0.05s)
  useEffect(() => {
    if (screen !== 'playing' || inspectorView !== null || showHowTo || showProfile) {
      heldDirRef.current = null;
      dasAccumRef.current = 0;
      dasActiveRef.current = false;
      softDropHeldRef.current = false;
      softDropAccumRef.current = 0;
      return;
    }

    const DAS_DELAY_MS = 95;
    const ARR_INTERVAL_MS = 32;
    const SOFT_DROP_INTERVAL_MS = 28;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const frameDeltaMs = now - lastTime;
      lastTime = now;
      const dtMs = Math.min(frameDeltaMs / 1000, 0.05) * 1000;

      // Rolling rAF frame-time profiler for adaptive mobile FX scaling
      if (frameDeltaMs > 0 && frameDeltaMs < 120) {
        const nextEma = emaFrameMsRef.current * 0.88 + frameDeltaMs * 0.12;
        emaFrameMsRef.current = nextEma;
        fxScaleRef.current = nextEma > 22 ? 0.5 : 1;
      }

      // 0. Snappy held-key DAS/ARR for left/right and fast soft-drop
      if (stateRef.current.phase === 'falling') {
        const heldDir = heldDirRef.current;
        if (heldDir) {
          dasAccumRef.current += dtMs;
          if (!dasActiveRef.current) {
            if (dasAccumRef.current >= DAS_DELAY_MS) {
              dasActiveRef.current = true;
              dasAccumRef.current = 0;
              handleMove(heldDir === 'left' ? -1 : 1, 0);
            }
          } else {
            while (dasAccumRef.current >= ARR_INTERVAL_MS && stateRef.current.phase === 'falling') {
              dasAccumRef.current -= ARR_INTERVAL_MS;
              handleMove(heldDir === 'left' ? -1 : 1, 0);
            }
          }
        }

        if (softDropHeldRef.current && stateRef.current.phase === 'falling') {
          softDropAccumRef.current += dtMs;
          while (softDropAccumRef.current >= SOFT_DROP_INTERVAL_MS && stateRef.current.phase === 'falling') {
            softDropAccumRef.current -= SOFT_DROP_INTERVAL_MS;
            handleMove(0, 1);
          }
        }
      }

      let current = stateRef.current;

      // 1. Timed mode countdown (let any active match resolution finish before ending)
      if (current.timeRemainingMs !== null && current.phase !== 'won' && current.phase !== 'lost') {
        const nextTime = Math.max(0, current.timeRemainingMs - dtMs);
        if (nextTime === 0 && current.phase !== 'resolving') {
          const finished: GameEngineState = { ...current, timeRemainingMs: 0, phase: 'won' };
          syncState(finished);
          soundEngine.playWin();
          setScreen('won');
          void submitEndOfRunScore(finished, true);
          return;
        }
        const prevSec = Math.ceil(current.timeRemainingMs / 1000);
        const nextSec = Math.ceil(nextTime / 1000);
        current = { ...current, timeRemainingMs: nextTime };
        stateRef.current = current;
        if (nextSec !== prevSec) {
          setGameState(current);
        }
      }

      // 1b. Sprint mode elapsed survival clock & 30-second speed + spawn escalation
      if (current.mode === 'sprint' && current.phase !== 'won' && current.phase !== 'lost') {
        const prevSec = Math.floor(current.elapsedMs / 1000);
        const escalated = advanceSprintEscalation(current, dtMs);
        const nextSec = Math.floor(escalated.state.elapsedMs / 1000);
        current = escalated.state;
        stateRef.current = current;
        if (escalated.escalated) {
          soundEngine.playSurge();
          setGameState(current);
          const sprintSnap = current;
          scheduleBackgroundWork(() => {
            void apiClient.recordEvent(sprintSnap.sessionId, {
              type: 'SPRINT_ESCALATED',
              score: Math.round(sprintSnap.score),
              virusesRemaining: sprintSnap.virusesRemaining,
              comboChain: sprintSnap.comboChain,
              stage: sprintSnap.sprintLevel,
              meta: {
                dropIntervalMs: sprintSnap.dropIntervalMs,
                surgeIntervalMs: sprintSnap.surgeIntervalMs,
              },
            });
          });
        } else if (nextSec !== prevSec) {
          setGameState(current);
        }
      }

      // 2. Infinite & Sprint mode periodic virus surge (throttled 1Hz HUD sync)
      if ((current.mode === 'infinite' || current.mode === 'sprint') && current.phase === 'falling') {
        const nextSurgeMs = current.surgeProgressMs + dtMs;
        if (nextSurgeMs >= current.surgeIntervalMs) {
          const surged = triggerInfiniteSurge(current);
          soundEngine.playSurge();
          syncState(surged.state);
          if (surged.overflowed) {
            soundEngine.playGameOver();
            setScreen('lost');
            void submitEndOfRunScore(surged.state, false);
            return;
          }
          if (surged.state.phase === 'resolving') {
            resolveAccumRef.current = 55;
          }
          const surgeSnap = surged.state;
          scheduleBackgroundWork(() => {
            void apiClient.recordEvent(surgeSnap.sessionId, {
              type: 'SURGE_TRIGGERED',
              score: Math.round(surgeSnap.score),
              virusesRemaining: surgeSnap.virusesRemaining,
              comboChain: surgeSnap.comboChain,
              stage: surgeSnap.mode === 'sprint' ? surgeSnap.sprintLevel : surgeSnap.stage,
            });
          });
          current = surged.state;
        } else {
          const prevSecLeft = Math.ceil((current.surgeIntervalMs - current.surgeProgressMs) / 1000);
          const nextSecLeft = Math.ceil((current.surgeIntervalMs - nextSurgeMs) / 1000);
          current = { ...current, surgeProgressMs: nextSurgeMs };
          stateRef.current = current;
          if (nextSecLeft !== prevSecLeft && current.mode !== 'sprint') {
            setGameState(current);
          }
        }
      }

      // 3. Capsule gravity (with snappy 160ms lock delay when resting on floor/stack)
      if (current.phase === 'falling') {
        dropAccumRef.current += dtMs;
        const resting = current.activeCapsule ? isCapsuleResting(current.grid, current.activeCapsule) : false;
        const stepThreshold = resting ? Math.min(current.dropIntervalMs, 160) : current.dropIntervalMs;

        if (dropAccumRef.current >= stepThreshold) {
          dropAccumRef.current = 0;
          const moved = moveCapsule(current, 0, 1);
          if (moved.moved) {
            renderBoardOnly(moved.state);
          } else {
            const locked = lockActiveCapsule(current, 0);
            resolveAccumRef.current = 55;
            soundEngine.playLock();
            renderBoardOnly(locked);
          }
        }
      } else if (current.phase === 'resolving') {
        resolveAccumRef.current += dtMs;
        if (resolveAccumRef.current >= 85) {
          resolveAccumRef.current = 0;
          const step = stepResolution(current);

          if (step.event === 'cleared') {
            boardRef.current?.triggerBursts(
              step.state.lastPopBursts,
              step.state.lastClearPopup,
              fxScaleRef.current
            );
            syncState(step.state);
            const clearedViruses = step.state.lastPopBursts.filter((b) => b.kind === 'virus');
            if (clearedViruses.length > 0) {
              soundEngine.playVirusClear(
                clearedViruses.map((v) => v.color),
                step.state.comboChain
              );
              pendingVirusesClearedRef.current += clearedViruses.length;
              pendingTurnVirusesRef.current = Math.max(
                pendingTurnVirusesRef.current,
                step.state.turnVirusesCleared
              );
              pendingComboChainRef.current = Math.max(
                pendingComboChainRef.current,
                step.state.comboChain
              );
            } else {
              soundEngine.playCapsuleClear(step.state.comboChain);
            }
            if (step.state.comboChain >= 2) {
              soundEngine.playComboLevelUp(
                step.state.comboChain,
                step.state.lastClearPopup?.chainMultiplier ?? 1
              );
            }
          } else if (step.event === 'gravity') {
            renderBoardOnly(step.state);
          } else if (step.event === 'won') {
            clearEngineScratch();
            boardRef.current?.clearCaches();
            syncState(step.state);
            soundEngine.playWin();
            setScreen('won');
            void submitEndOfRunScore(step.state, true);
            return;
          } else if (step.event === 'lost') {
            clearEngineScratch();
            boardRef.current?.clearCaches();
            syncState(step.state);
            soundEngine.playGameOver();
            setScreen('lost');
            void submitEndOfRunScore(step.state, false);
            return;
          } else if (step.event === 'wave_cleared') {
            clearEngineScratch();
            syncState(step.state);
            soundEngine.playWin();
            if (pendingVirusesClearedRef.current > 0) {
              const delta = pendingVirusesClearedRef.current;
              const turnViruses = pendingTurnVirusesRef.current;
              const combo = Math.max(step.state.maxCombo, pendingComboChainRef.current);
              pendingVirusesClearedRef.current = 0;
              pendingTurnVirusesRef.current = 0;
              pendingComboChainRef.current = 0;
              const waveSnap = step.state;
              scheduleBackgroundWork(() => {
                void syncProfileProgress(
                  {
                    mode: waveSnap.mode,
                    difficulty: waveSnap.difficulty,
                    score: Math.round(waveSnap.score),
                    virusesClearedDelta: delta,
                    turnVirusesCleared: turnViruses,
                    comboChain: combo,
                  },
                  true
                );
              });
            }
          } else {
            syncState(step.state);
          }
        }
      }

      // 4. Draw Canvas2D frame directly at 60Hz (zero React reconciliation)
      boardRef.current?.renderFrame(stateRef.current, dtMs, now);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    screen,
    inspectorView,
    showHowTo,
    showProfile,
    handleMove,
    renderBoardOnly,
    syncState,
    submitEndOfRunScore,
    syncProfileProgress,
  ]);

  // Unified keyboard handler with instant response + clean key release (DAS/ARR)
  useEffect(() => {
    const clearHeldInputs = () => {
      heldDirRef.current = null;
      dasAccumRef.current = 0;
      dasActiveRef.current = false;
      softDropHeldRef.current = false;
      softDropAccumRef.current = 0;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (showProfile) {
        if (e.key === 'Escape') {
          setShowProfile(false);
        }
        return;
      }

      if (showHowTo) {
        if (e.key === 'Escape') {
          setShowHowTo(false);
        }
        return;
      }

      if (inspectorView !== null) return;

      if (screenRef.current === 'title') {
        if (e.target instanceof Element && e.target.closest('button, a')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          void startNewRun(selectedModeRef.current, selectedDifficultyRef.current, 1, 0);
        }
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMusicMuted((m) => !m);
        return;
      }

      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault();
        clearHeldInputs();
        if (screenRef.current === 'playing') setScreen('paused');
        else if (screenRef.current === 'paused') setScreen('playing');
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        clearHeldInputs();
        void startNewRun(stateRef.current.mode, stateRef.current.difficulty, stateRef.current.stage, 0);
        return;
      }

      if (screenRef.current !== 'playing') return;

      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          if (!e.repeat) {
            heldDirRef.current = 'left';
            dasAccumRef.current = 0;
            dasActiveRef.current = false;
            handleMove(-1, 0);
          }
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          if (!e.repeat) {
            heldDirRef.current = 'right';
            dasAccumRef.current = 0;
            dasActiveRef.current = false;
            handleMove(1, 0);
          }
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          if (!e.repeat) {
            handleRotate();
          }
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          if (!e.repeat) {
            softDropHeldRef.current = true;
            softDropAccumRef.current = 0;
            handleMove(0, 1);
          }
          break;
        case ' ':
          if (e.target instanceof HTMLButtonElement && e.target.tabIndex >= 0) return;
          e.preventDefault();
          if (!e.repeat) {
            handleHardDrop();
          }
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          if (heldDirRef.current === 'left') {
            heldDirRef.current = null;
            dasAccumRef.current = 0;
            dasActiveRef.current = false;
          }
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          if (heldDirRef.current === 'right') {
            heldDirRef.current = null;
            dasAccumRef.current = 0;
            dasActiveRef.current = false;
          }
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          softDropHeldRef.current = false;
          softDropAccumRef.current = 0;
          break;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearHeldInputs();
        soundEngine.stopMusic();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeldInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeldInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    inspectorView,
    showHowTo,
    showProfile,
    startNewRun,
    handleMove,
    handleRotate,
    handleHardDrop,
  ]);

  // Unified mobile/touch swipe-to-move and tap-to-rotate gesture handler
  useEffect(() => {
    const canHandleGesture = (target: EventTarget | null): boolean => {
      if (screenRef.current !== 'playing') return false;
      if (stateRef.current.phase !== 'falling') return false;
      if (inspectorView !== null || showHowTo || showProfile) return false;
      if (!(target instanceof Element)) return true;
      if (
        target.closest(
          'button, a, input, textarea, select, [role="button"], [role="dialog"], [data-audio-menu="true"]'
        )
      ) {
        return false;
      }
      return true;
    };

    const dispatchGestureActions = (
      actions: ReturnType<typeof updateGestureSession>['actions']
    ) => {
      for (const action of actions) {
        if (action === 'left') handleMove(-1, 0);
        else if (action === 'right') handleMove(1, 0);
        else if (action === 'softDrop') handleMove(0, 1);
        else if (action === 'hardDrop') handleHardDrop();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (!canHandleGesture(e.target)) return;
      soundEngine.unlock();
      gestureRef.current = createGestureSession(
        e.pointerId,
        'pointer',
        e.clientX,
        e.clientY,
        performance.now()
      );
    };

    const onPointerMove = (e: PointerEvent) => {
      const current = gestureRef.current;
      if (!current || current.source !== 'pointer' || current.id !== e.pointerId) return;
      if (screenRef.current !== 'playing' || stateRef.current.phase !== 'falling') {
        gestureRef.current = null;
        return;
      }
      const next = updateGestureSession(
        current,
        e.clientX,
        e.clientY,
        performance.now(),
        gestureConfigRef.current
      );
      gestureRef.current = next.session;
      dispatchGestureActions(next.actions);
    };

    const onPointerEnd = (e: PointerEvent) => {
      const current = gestureRef.current;
      if (!current || current.source !== 'pointer' || current.id !== e.pointerId) return;
      gestureRef.current = null;
      if (screenRef.current === 'playing' && stateRef.current.phase === 'falling') {
        if (finishGestureSession(current, performance.now(), gestureConfigRef.current) === 'rotate') {
          handleRotate();
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      // Skip if PointerEvent already claimed this touch
      if (gestureRef.current?.source === 'pointer') return;
      if (e.touches.length !== 1 || !canHandleGesture(e.target)) return;
      const t = e.touches[0];
      soundEngine.unlock();
      gestureRef.current = createGestureSession(
        t.identifier,
        'touch',
        t.clientX,
        t.clientY,
        performance.now()
      );
    };

    const onTouchMove = (e: TouchEvent) => {
      const current = gestureRef.current;
      if (!current) return;
      if (screenRef.current !== 'playing' || stateRef.current.phase !== 'falling') {
        gestureRef.current = null;
        return;
      }
      // Prevent mobile viewport scroll/bounce while actively swiping during gameplay
      if (e.cancelable) {
        e.preventDefault();
      }
      if (current.source !== 'touch') return;
      const t = Array.from(e.touches).find((item) => item.identifier === current.id);
      if (!t) return;
      const next = updateGestureSession(
        current,
        t.clientX,
        t.clientY,
        performance.now(),
        gestureConfigRef.current
      );
      gestureRef.current = next.session;
      dispatchGestureActions(next.actions);
    };

    const onTouchEnd = (e: TouchEvent) => {
      const current = gestureRef.current;
      if (!current || current.source !== 'touch') return;
      const ended = Array.from(e.changedTouches).find((item) => item.identifier === current.id);
      if (!ended) return;
      gestureRef.current = null;
      if (screenRef.current === 'playing' && stateRef.current.phase === 'falling') {
        if (finishGestureSession(current, performance.now(), gestureConfigRef.current) === 'rotate') {
          handleRotate();
        }
      }
    };

    const onCancel = () => {
      gestureRef.current = null;
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onCancel);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onCancel);
    };
  }, [inspectorView, showHowTo, showProfile, handleMove, handleRotate, handleHardDrop]);

  const handleTogglePause = useCallback(
    () => setScreen((s) => (s === 'playing' ? 'paused' : s === 'paused' ? 'playing' : s)),
    []
  );
  const handleRestartStage = useCallback(
    () => void startNewRun(stateRef.current.mode, stateRef.current.difficulty, stateRef.current.stage, 0),
    [startNewRun]
  );
  const handleToggleMusic = useCallback(
    () =>
      setMusicMuted((m) => {
        const next = !m;
        soundEngine.setMusicMuted(next);
        return next;
      }),
    []
  );
  const handleToggleMusicTrack = useCallback(
    () =>
      setMusicTrack((t) => {
        const next = t === 'soft' ? 'playful' : 'soft';
        soundEngine.setTrack(next);
        return next;
      }),
    []
  );
  const handleToggleSfx = useCallback(
    () =>
      setSfxMuted((m) => {
        const next = !m;
        soundEngine.setSfxMuted(next);
        return next;
      }),
    []
  );
  const handleChangeDifficultyMidStage = useCallback(
    (nextDifficulty: Difficulty) => {
      const updated = changeDifficultyMidStage(stateRef.current, nextDifficulty);
      setSelectedDifficulty(nextDifficulty);
      if (updated !== stateRef.current) {
        syncState(updated);
      }
    },
    [syncState]
  );
  const handleChangeSwipeThreshold = useCallback((nextThresholdPx: number) => {
    const clamped = clampSwipeThresholdPx(nextThresholdPx);
    gestureConfigRef.current = createGestureConfig(clamped);
    setSwipeThresholdPx(clamped);
  }, []);

  const hasOverlay = inspectorView !== null || showHowTo || showProfile;

  return (
    <>
      {screen === 'title' ? (
        <TitleScreen
          selectedMode={selectedMode}
          selectedDifficulty={selectedDifficulty}
          musicTrack={musicTrack}
          sfxMuted={sfxMuted}
          onSelectMode={setSelectedMode}
          onSelectDifficulty={setSelectedDifficulty}
          onSelectMusicTrack={setMusicTrack}
          onToggleSfx={handleToggleSfx}
          onStartGame={() => void startNewRun(selectedMode, selectedDifficulty, 1, 0)}
          onOpenHowTo={() => setShowHowTo(true)}
          onOpenProfile={() => void handleOpenProfile()}
          onOpenInspector={setInspectorView}
        />
      ) : (
        <GameHud
          state={gameState}
          paused={screen !== 'playing' || hasOverlay}
          boardRef={boardRef}
          colorCounts={boardAnalytics?.colorCounts}
          neckDanger={boardAnalytics?.neckDanger}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          musicTrack={musicTrack}
          isFullscreen={isFullscreen}
          onToggleFullscreen={canFullscreen ? handleToggleFullscreen : undefined}
          onTogglePause={handleTogglePause}
          onRestart={handleRestartStage}
          onToggleMusic={handleToggleMusic}
          onToggleMusicTrack={handleToggleMusicTrack}
          onToggleSfx={handleToggleSfx}
          onChangeDifficulty={handleChangeDifficultyMidStage}
        />
      )}

      {(screen === 'paused' || screen === 'won' || screen === 'lost') && (
        <StatusModal
          kind={screen}
          state={gameState}
          scoreSaved={scoreSaved}
          unlockedBadges={runUnlockedBadges}
          covered={hasOverlay}
          musicMuted={musicMuted}
          sfxMuted={sfxMuted}
          musicTrack={musicTrack}
          swipeThresholdPx={swipeThresholdPx}
          onChangeSwipeThreshold={handleChangeSwipeThreshold}
          onChangeDifficulty={handleChangeDifficultyMidStage}
          onToggleMusic={handleToggleMusic}
          onToggleSfx={handleToggleSfx}
          onToggleMusicTrack={handleToggleMusicTrack}
          onResume={() => setScreen('playing')}
          onNextStage={() =>
            void startNewRun(
              gameState.mode,
              gameState.difficulty,
              gameState.stage + 1,
              gameState.score
            )
          }
          onOpenHowTo={() => setShowHowTo(true)}
          onOpenProfile={() => void handleOpenProfile()}
          onOpenRecords={() => setInspectorView('scores')}
          onRestartStage={handleRestartStage}
          onRestart={() =>
            void startNewRun(gameState.mode, gameState.difficulty, 1, 0)
          }
          onGoTitle={() => {
            soundEngine.stopMusic();
            clearEngineScratch();
            boardRef.current?.clearCaches(true);
            clearSpriteBankCache();
            lastAnalyzedGridRef.current = null;
            setBoardAnalytics(null);
            if (document.fullscreenElement === document.documentElement) {
              void handleToggleFullscreen();
            } else {
              setFullscreenError(null);
            }
            window.scrollTo({ top: 0, behavior: 'auto' });
            setScreen('title');
          }}
        />
      )}

      {showHowTo && <HowToPlayModal onClose={() => setShowHowTo(false)} />}

      {showProfile && profile && (
        <ProfileModal
          profile={profile}
          swipeThresholdPx={swipeThresholdPx}
          onChangeSwipeThreshold={handleChangeSwipeThreshold}
          onResetProfile={() => void handleResetProfile()}
          onClose={() => setShowProfile(false)}
        />
      )}

      {inspectorView !== null && (
        <ApiInspectorModal
          view={inspectorView}
          onClose={() => setInspectorView(null)}
        />
      )}

      {fullscreenError && (
        <p
          role="status"
          className="pointer-events-none fixed inset-x-4 bottom-4 z-30 mx-auto w-fit rounded-xl border-2 border-[#163042] bg-[#FFFDF7] px-4 py-2 text-center text-sm font-bold text-[#163042]"
        >
          {fullscreenError}
        </p>
      )}

      {/* Non-blocking Achievement Unlock Toast */}
      {toastBadges.length > 0 && !hasOverlay && (
        <div
          role="status"
          aria-live="polite"
          data-testid="achievement-toast"
          className="pointer-events-none fixed top-14 left-1/2 z-30 -translate-x-1/2"
        >
          <div className="flex items-center gap-2.5 rounded-2xl border-2 border-[#163042] bg-[#FFE885] px-4 py-2.5 shadow-[0_5px_0_#163042]">
            <Award className="h-5 w-5 shrink-0 text-[#163042]" aria-hidden="true" />
            <div className="text-xs font-extrabold text-[#163042] whitespace-nowrap">
              Milestone Unlocked: {toastBadges.join(' · ')}
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </>
  );
}
