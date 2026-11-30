import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize,
  Minimize,
  Music,
  Pause,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MusicTrack } from '../api/storage';
import playBackdrop from '../assets/images/play_backdrop_1795558021909.jpg';
import drMascot from '../assets/images/dr_oomi_mascot_1795603304464.jpg';
import { getColorCounts } from '../game/engine';
import type { Difficulty, GameEngineState, VirusColor } from '../game/types';
import { BeakerBoard, type BeakerBoardHandle } from './BeakerBoard';
import { FallSpeedControl, getFallSpeedLabel } from './FallSpeedControl';
import { NextCapsulePreview } from './NextCapsulePreview';
import { ScoreSparkline } from './ScoreSparkline';

interface GameHudProps {
  state: GameEngineState;
  paused?: boolean;
  boardRef?: React.RefObject<BeakerBoardHandle | null>;
  colorCounts?: Record<VirusColor, number>;
  neckDanger?: boolean;
  musicMuted: boolean;
  sfxMuted: boolean;
  musicTrack: MusicTrack;
  isFullscreen: boolean;
  onToggleFullscreen?: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleMusic: () => void;
  onToggleMusicTrack: () => void;
  onToggleSfx: () => void;
  onChangeDifficulty: (diff: Difficulty) => void;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatElapsedClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = React.memo(({
  state,
  paused = false,
  boardRef,
  colorCounts: workerColorCounts,
  neckDanger = false,
  musicMuted,
  sfxMuted,
  musicTrack,
  isFullscreen,
  onToggleFullscreen,
  onTogglePause,
  onRestart,
  onToggleMusic,
  onToggleMusicTrack,
  onToggleSfx,
  onChangeDifficulty,
}) => {
  const [bgFailed, setBgFailed] = useState(false);
  const [mascotFailed, setMascotFailed] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const audioMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const restoreSettingsFocus = useRef(false);
  const initialBestRef = useRef<{ sessionId: string; baseline: number }>({
    sessionId: state.sessionId,
    baseline: state.bestScore,
  });

  if (initialBestRef.current.sessionId !== state.sessionId) {
    initialBestRef.current = {
      sessionId: state.sessionId,
      baseline: state.bestScore,
    };
  }

  useEffect(() => {
    if (!audioMenuOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (audioMenuRef.current && !audioMenuRef.current.contains(e.target as Node)) {
        setAudioMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [audioMenuOpen]);

  useEffect(() => {
    if (!paused && restoreSettingsFocus.current) {
      settingsButtonRef.current?.focus({ preventScroll: true });
      restoreSettingsFocus.current = false;
    }
  }, [paused]);

  const fallbackCounts = useMemo(
    () => (workerColorCounts ? workerColorCounts : getColorCounts(state.grid)),
    [workerColorCounts, state.grid]
  );
  const colorCounts = workerColorCounts ?? fallbackCounts;

  const capsulesRemaining =
    state.capsuleBudget !== null ? Math.max(0, state.capsuleBudget - state.capsulesUsed) : null;
  const secondsToSurge = Math.max(1, Math.ceil((state.surgeIntervalMs - state.surgeProgressMs) / 1000));
  const speedLabel = getFallSpeedLabel(state.difficulty);

  let mobileObjective: string | null = null;
  if (state.timeRemainingMs !== null) {
    mobileObjective = `Time ${formatClock(state.timeRemainingMs)}`;
  } else if (state.mode === 'sprint') {
    mobileObjective = `${formatElapsedClock(state.elapsedMs)} · Lv ${state.sprintLevel}`;
  } else if (capsulesRemaining !== null) {
    mobileObjective = `Capsules left ${capsulesRemaining}`;
  } else if (state.mode === 'infinite') {
    mobileObjective = `Surge in ${secondsToSurge}s`;
  }

  const isNewBest =
    state.score > 0 &&
    state.score >= state.bestScore &&
    state.score > initialBestRef.current.baseline;

  let doctorTip = 'Line up 4 same colors!';
  if (state.comboChain >= 2) {
    doctorTip = `Combo x${state.comboChain}! Great cascade!`;
  } else if (neckDanger) {
    doctorTip = 'Stack is near the neck—clear high!';
  } else if (state.virusesRemaining <= 3 && state.virusesRemaining > 0) {
    doctorTip = 'Almost cured! Just a few left!';
  } else if (state.mode === 'sprint') {
    doctorTip = `Sprint Lv ${state.sprintLevel} — speed ramps every 30s!`;
  } else if (state.mode === 'infinite') {
    doctorTip = 'Watch out for rising germs!';
  }

  const clearPct =
    state.initialViruses > 0
      ? Math.round(((state.initialViruses - state.virusesRemaining) / state.initialViruses) * 100)
      : 100;
  const fullscreenLabel = isFullscreen ? 'Exit full screen' : 'Full screen';
  const FullscreenIcon = isFullscreen ? Minimize : Maximize;
  const fullscreenButton = onToggleFullscreen && (
    <button
      type="button"
      aria-label={fullscreenLabel}
      title={fullscreenLabel}
      onClick={(event) => {
        if (event.detail > 0) event.currentTarget.blur();
        onToggleFullscreen();
      }}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-[#163042] bg-[#FFFDF7] px-2 text-xs font-extrabold text-[#163042] shadow-[0_3px_0_#163042] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163042] lg:min-h-10 lg:px-3"
    >
      <FullscreenIcon className="h-4 w-4" aria-hidden="true" />
      <span className="hidden min-[380px]:inline">{fullscreenLabel}</span>
    </button>
  );

  return (
    <div
      inert={paused}
      className="relative flex h-svh w-full flex-col overflow-x-hidden bg-[#E6F7F4] max-lg:touch-none max-lg:overflow-hidden lg:h-auto lg:min-h-screen"
    >
      {!bgFailed && (
        <img
          src={playBackdrop}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
        />
      )}

      {/* Desktop Controls */}
      <div className="relative z-20 hidden items-center justify-end gap-2 px-6 pt-3 lg:flex">
        {fullscreenButton}
        <div ref={audioMenuRef} data-audio-menu="true" className="relative">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Sound and music controls"
            aria-expanded={audioMenuOpen}
            onClick={(e) => {
              e.currentTarget.blur();
              setAudioMenuOpen((open) => !open);
            }}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-[#163042] px-3 text-xs font-extrabold shadow-[0_3px_0_#163042] cursor-pointer touch-manipulation ${
              musicMuted && sfxMuted ? 'bg-[#E2EDF1] text-[#5B7587]' : 'bg-[#FFFDF7] text-[#163042]'
            }`}
          >
            {musicMuted && sfxMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Sound</span>
          </button>

          {audioMenuOpen && (
            <div className="absolute right-0 mt-2 w-52 rounded-2xl border-2 border-[#163042] bg-[#FFFDF7] p-2.5 shadow-[0_6px_0_#163042] space-y-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMusic();
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Music className="h-3.5 w-3.5" aria-hidden="true" />
                  Music
                </span>
                <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${musicMuted ? 'bg-[#E2EDF1] text-[#5B7587]' : 'bg-[#FFE885] text-[#163042]'}`}>
                  {musicMuted ? 'Off' : 'On'}
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleSfx();
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  {sfxMuted ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#5B7587]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Sound Effects
                </span>
                <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${sfxMuted ? 'bg-[#FFE4E7] text-[#B91C1C]' : 'bg-[#E6F7F4] text-[#0F766E]'}`}>
                  {sfxMuted ? 'Off' : 'On'}
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMusicTrack();
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
              >
                <span>Track</span>
                <span className="rounded-md bg-[#EDF6FF] px-2 py-0.5 text-[11px] font-extrabold text-[#0E66C4]">
                  {musicTrack === 'soft' ? 'Soft' : 'Playful'}
                </span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Restart stage (R)"
          title="Restart [R]"
          onClick={(e) => {
            e.currentTarget.blur();
            setAudioMenuOpen(false);
            onRestart();
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-[#163042] bg-[#FFFDF7] px-3 text-xs font-extrabold text-[#163042] shadow-[0_3px_0_#163042] cursor-pointer touch-manipulation"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Restart</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause and clinic menu (P)"
          title="Menu & Pause [P]"
          onClick={(e) => {
            e.currentTarget.blur();
            setAudioMenuOpen(false);
            onTogglePause();
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border-2 border-[#163042] bg-[#FFE885] px-3 text-xs font-extrabold text-[#163042] shadow-[0_3px_0_#163042] cursor-pointer touch-manipulation"
        >
          <Pause className="h-4 w-4" aria-hidden="true" />
          <span>Menu</span>
        </button>
      </div>

      <header className="relative z-20 mx-auto flex w-full max-w-xl shrink-0 items-center gap-2 px-3 pt-2 pb-1 text-[#163042] sm:gap-3 sm:px-4 lg:hidden">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-sm font-extrabold">Score</span>
            <span className="font-mono-num min-w-0 text-lg leading-tight font-bold [overflow-wrap:anywhere]">
              {Math.round(state.score).toLocaleString()}
            </span>
            {isNewBest && (
              <span className="new-best-pop self-center text-[#805000]">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">New best score</span>
              </span>
            )}
          </div>
          {mobileObjective && (
            <p className="text-xs leading-tight font-extrabold tabular-nums text-[#355368]">{mobileObjective}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 border-l border-[#163042]/25 pl-2">
          <span aria-hidden="true" className="text-xs font-extrabold text-[#355368]">
            Next
          </span>
          <NextCapsulePreview colors={state.nextCapsule} compact />
        </div>

        {fullscreenButton}

        <button
          ref={settingsButtonRef}
          type="button"
          aria-label={`Game settings, ${speedLabel} fall speed`}
          aria-haspopup="dialog"
          onClick={(event) => {
            restoreSettingsFocus.current = event.detail === 0;
            onTogglePause();
          }}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#163042] bg-[#FFE885] px-2.5 text-sm font-extrabold shadow-[0_3px_0_#163042] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163042]"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span>{speedLabel}</span>
        </button>
      </header>

      <div
        data-testid="playfield-gesture-area"
        className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col items-center px-1 pt-1 pb-2 touch-none max-lg:[container-type:size] lg:flex-row lg:justify-center lg:gap-5 lg:px-4 lg:py-3 xl:gap-8"
      >
        {/* Left Dock: Doctor Tip, Next Capsule, Remaining Viruses by Shape */}
        <aside className="order-1 hidden w-56 flex-col gap-3 lg:flex xl:w-64">
          <div
            data-testid="gesture-guide-card"
            className="order-4 flex items-center justify-center rounded-2xl border-2 border-[#163042] bg-[#FFFDF7]/95 px-3 py-2 text-center shadow-[0_4px_0_#163042]"
          >
            <p className="text-[11px] font-bold text-[#355368]">
              ← → Move · ↑ Rotate · ↓ Soft Drop · Space Slam
            </p>
          </div>

          {/* Mascot & Tip */}
          <div className="order-1 flex items-center gap-3 rounded-2xl border-2 border-[#163042] bg-[#FFFDF7]/95 p-3 shadow-[0_4px_0_#163042]">
            {!mascotFailed ? (
              <img
                src={drMascot}
                alt="Dr. Oomi"
                referrerPolicy="no-referrer"
                onError={() => setMascotFailed(true)}
                className="h-12 w-12 shrink-0 rounded-xl border-2 border-[#163042] object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#163042] bg-[#FFE885] font-display font-bold text-[#163042]">
                Dr
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Clinic Note
              </div>
              <p className="text-sm font-bold leading-snug text-[#163042]">{doctorTip}</p>
            </div>
          </div>

          {/* Next Capsule Preview */}
          <div className="order-2 flex items-center justify-between rounded-2xl border-2 border-[#163042] bg-[#FFFDF7]/95 px-4 py-3 shadow-[0_4px_0_#163042]">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Next Capsule
              </div>
              <div className="mt-0.5 text-xs font-bold text-[#355368]">Ready in tray</div>
            </div>
            <NextCapsulePreview colors={state.nextCapsule} />
          </div>

          {/* Viruses by Color & Shape */}
          <div className="order-3 rounded-2xl border-2 border-[#163042] bg-[#FFFDF7]/95 p-3.5 shadow-[0_4px_0_#163042]">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Viruses Left
              </span>
              <span className="font-mono-num text-xl font-bold text-[#163042]" data-testid="viruses-count">
                {state.virusesRemaining}
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#FFF0F1] px-2 py-1.5">
                <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" aria-hidden="true">
                  <path
                    d="M 4.5 3.5 L 9.5 6.5 L 12 4 L 14.5 6.5 L 19.5 3.5 L 18.5 10.5 L 21 14 L 18 19.5 L 14.5 17.5 L 12 20.5 L 9.5 17.5 L 6 19.5 L 3 14 L 5.5 10.5 Z"
                    fill="#FF4D5A"
                    stroke="#163042"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  />
                  <path d="M 7 9.5 L 10.5 11 M 17 9.5 L 13.5 11" stroke="#163042" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M 8 15 L 10 16.8 L 12 15 L 14 16.8 L 16 15" fill="none" stroke="#163042" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div className="mt-0.5 text-[11px] font-bold text-[#163042]">
                  Red <span className="font-mono-num">{colorCounts.red}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[#FFF9E6] px-2 py-1.5">
                <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" aria-hidden="true">
                  <path
                    d="M 4 4.5 L 9 7.5 L 12 3.5 L 15 7.5 L 20 4.5 L 18.5 11 L 21 15.5 L 16.5 19.5 L 12 21 L 7.5 19.5 L 3 15.5 L 5.5 11 Z"
                    fill="#FFC82C"
                    stroke="#163042"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  />
                  <circle cx="9.2" cy="11.8" r="1.5" fill="#163042" />
                  <circle cx="14.8" cy="11.8" r="1.5" fill="#163042" />
                  <path d="M 8 16 Q 12 18.5 16 16" fill="none" stroke="#163042" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <div className="mt-0.5 text-[11px] font-bold text-[#163042]">
                  Gold <span className="font-mono-num">{colorCounts.yellow}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[#EDF6FF] px-2 py-1.5">
                <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" aria-hidden="true">
                  <path d="M 9 7 Q 7 3.5 5 3 M 15 7 Q 17 3.5 19 3" stroke="#163042" strokeWidth="1.75" strokeLinecap="round" fill="none" />
                  <circle cx="5" cy="3" r="1.5" fill="#2B95FF" stroke="#163042" strokeWidth="1.3" />
                  <circle cx="19" cy="3" r="1.5" fill="#2B95FF" stroke="#163042" strokeWidth="1.3" />
                  <path
                    d="M 12 6.5 C 18 6.5 20 11 19 16 L 20.5 19 L 15.5 19.5 L 12 21.5 L 8.5 19.5 L 3.5 19 L 5 16 C 4 11 6 6.5 12 6.5 Z"
                    fill="#2B95FF"
                    stroke="#163042"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  />
                  <circle cx="9.2" cy="12.5" r="1.5" fill="#163042" />
                  <circle cx="14.8" cy="12.5" r="1.5" fill="#163042" />
                </svg>
                <div className="mt-0.5 text-[11px] font-bold text-[#163042]">
                  Blue <span className="font-mono-num">{colorCounts.blue}</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Center Focal Anchor: OffscreenCanvas Web Worker Glass Beaker */}
        <main className="order-2 flex items-center justify-center">
          <BeakerBoard ref={boardRef} state={state} paused={paused} />
        </main>

        {/* Right Dock: Score, Dynamic Speed Badges, Mode Telemetry & Progress */}
        <aside className="order-3 hidden w-56 flex-col gap-3 lg:flex xl:w-64">
          {/* Score & Animated High Score */}
          <div className="rounded-2xl border-2 border-[#163042] bg-[#FFFDF7]/95 p-4 shadow-[0_4px_0_#163042]">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Score
              </div>
              {isNewBest && (
                <span
                  data-testid="new-best-badge"
                  className="new-best-pop inline-flex items-center gap-1 rounded-lg border border-[#163042] bg-[#FFE885] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#163042] shadow-[0_2px_0_#163042]"
                >
                  <Sparkles className="h-3 w-3 text-[#D99B00]" aria-hidden="true" />
                  New Best!
                </span>
              )}
            </div>
            <div
              className="font-mono-num mt-0.5 text-3xl font-bold text-[#163042]"
              data-testid="hud-score"
            >
              {Math.round(state.score).toLocaleString()}
            </div>

            <div
              className={`mt-3 flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors duration-200 ${
                isNewBest
                  ? 'best-score-glow border-[#FFC82C] bg-[#FFF8D6] text-[#163042]'
                  : 'border-transparent border-t-[#D6EAEF] bg-transparent px-0 pt-2.5 pb-0 rounded-none text-[#355368]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {isNewBest && <Trophy className="h-3.5 w-3.5 text-[#D99B00]" aria-hidden="true" />}
                <span>Best Score</span>
              </span>
              <span
                key={isNewBest ? Math.round(state.bestScore) : 'static-best'}
                data-testid="hud-best-score"
                className={`font-mono-num text-sm font-extrabold text-[#163042] ${
                  isNewBest ? 'best-score-tick text-[#9A5B00]' : ''
                }`}
              >
                {Math.round(state.bestScore).toLocaleString()}
              </span>
            </div>

            <div className="mt-2">
              <ScoreSparkline history={state.scoreHistory} />
            </div>
          </div>

          {/* Mode-Specific Live Counter + Interactive Mid-Stage Difficulty Speed Badges */}
          <div className="rounded-2xl border-2 border-[#163042] bg-[#FFFDF7]/95 p-4 shadow-[0_4px_0_#163042] space-y-3">
            <FallSpeedControl
              difficulty={state.difficulty}
              intervalMs={state.dropIntervalMs}
              onChange={onChangeDifficulty}
              duringPlay
            />

            {state.timeRemainingMs !== null && (
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                  Time Left
                </div>
                <div
                  className={`font-mono-num text-2xl font-bold ${
                    state.timeRemainingMs <= 15_000 ? 'text-[#CC2336]' : 'text-[#163042]'
                  }`}
                >
                  {formatClock(state.timeRemainingMs)}
                </div>
              </div>
            )}

            {capsulesRemaining !== null && (
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                  Capsules Left
                </div>
                <div
                  className={`font-mono-num text-2xl font-bold ${
                    capsulesRemaining <= 3 ? 'text-[#CC2336]' : 'text-[#163042]'
                  }`}
                >
                  {capsulesRemaining} / {state.capsuleBudget}
                </div>
              </div>
            )}

            {state.mode === 'sprint' && (
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                      Survived
                    </div>
                    <div
                      className="font-mono-num text-2xl font-bold text-[#163042]"
                      data-testid="sprint-clock"
                    >
                      {formatElapsedClock(state.elapsedMs)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                      Speed Tier
                    </div>
                    <div
                      className="font-mono-num text-xl font-bold text-[#0F766E]"
                      data-testid="sprint-level"
                    >
                      Lv {state.sprintLevel}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                    <span>30s Speed Ramp</span>
                    <span className="font-mono-num text-[#163042]">
                      {Math.max(1, Math.ceil((30_000 - state.sprintEscalationProgressMs) / 1000))}s
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full border border-[#163042] bg-[#E8F6FA]">
                    <div
                      className="h-full bg-[#FFC82C] transition-all duration-150"
                      style={{
                        width: `${Math.min(100, Math.round((state.sprintEscalationProgressMs / 30_000) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {(state.mode === 'infinite' || state.mode === 'sprint') && (
              <div>
                <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                  <span>{state.mode === 'sprint' ? 'Next Virus Spawn' : 'Next Virus Surge'}</span>
                  <span className="font-mono-num text-[#163042]">
                    {secondsToSurge}s
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full border border-[#163042] bg-[#E8F6FA]">
                  <div
                    className="h-full bg-[#FF4D5A] transition-all duration-150"
                    style={{
                      width: `${Math.min(100, Math.round((state.surgeProgressMs / state.surgeIntervalMs) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                  {state.mode === 'timed' || state.mode === 'infinite' || state.mode === 'sprint' ? 'Wave' : 'Stage'}
                </div>
                <div className="font-mono-num text-xl font-bold text-[#163042]">
                  {state.mode === 'timed' || state.mode === 'infinite' || state.mode === 'sprint' ? state.wave : state.stage}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                  Best Combo
                </div>
                <div className="font-mono-num text-xl font-bold text-[#163042]">
                  x{Math.max(1, state.maxCombo)}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                <span>Cure Progress</span>
                <span className="font-mono-num text-[#163042]">{clearPct}%</span>
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full border border-[#163042] bg-[#E8F6FA]">
                <div
                  className="h-full bg-[#2B95FF] transition-all duration-200"
                  style={{ width: `${clearPct}%` }}
                />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
});
