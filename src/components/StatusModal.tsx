import React, { useEffect, useMemo, useRef } from 'react';
import { BookOpen, Home, Play, RotateCcw, Stethoscope, Trophy } from 'lucide-react';
import type { MusicTrack } from '../api/storage';
import drMascot from '../assets/images/dr_oomi_mascot_1795603304464.jpg';
import { SWIPE_SENSITIVITY_PRESETS } from '../game/gestures';
import type { Difficulty, GameEngineState } from '../game/types';
import { FallSpeedControl } from './FallSpeedControl';

interface StatusModalProps {
  kind: 'paused' | 'won' | 'lost';
  state: GameEngineState;
  scoreSaved: boolean;
  unlockedBadges?: string[];
  covered: boolean;
  musicMuted: boolean;
  sfxMuted: boolean;
  musicTrack?: MusicTrack;
  swipeThresholdPx?: number;
  onChangeSwipeThreshold?: (thresholdPx: number) => void;
  onChangeDifficulty: (difficulty: Difficulty) => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
  onToggleMusicTrack?: () => void;
  onResume?: () => void;
  onNextStage?: () => void;
  onOpenHowTo?: () => void;
  onOpenProfile?: () => void;
  onOpenRecords?: () => void;
  onRestart: () => void;
  onRestartStage: () => void;
  onGoTitle: () => void;
}

const WIN_CHEERS = [
  {
    badge: 'Sparkling!',
    message: 'Dr. Oomi is doing a happy bear dance—every germ is gone!',
  },
  {
    badge: 'Superstar Cure!',
    message: 'Pure clinic magic! Your vitamin capsule aim was spot-on!',
  },
  {
    badge: 'Tip-Top Tonic!',
    message: 'Shiny clean beaker! Ready to tackle the next checkup?',
  },
  {
    badge: 'Radiant!',
    message: 'Way to go, Doc! Those bouncy viruses didn’t stand a chance!',
  },
  {
    badge: 'Marvelous!',
    message: 'Brilliant prescription! Every single color popped in style!',
  },
  {
    badge: 'Zesty & Bright!',
    message: 'What a dazzling sweep! The whole lab is cheering for you!',
  },
  {
    badge: 'Splendid!',
    message: 'Golden-star bedside manner—cleanest bottle in the clinic!',
  },
  {
    badge: 'Unstoppable!',
    message: 'High-fives from Dr. Oomi! Your puzzle instincts are glowing!',
  },
];

const LOSS_CHEERS = [
  {
    badge: 'Plucky Effort!',
    message: 'Those bouncy germs got tricky—grab a fresh capsule and try again!',
  },
  {
    badge: 'Awesome Hustle!',
    message: 'Dr. Oomi believes in you—every shift makes your combos sharper!',
  },
  {
    badge: 'Brave & Bright!',
    message: 'So close, Doc! Ready for a sparkling comeback round?',
  },
  {
    badge: 'Sunny Spirit!',
    message: 'Warming up the beaker! One more go and you’ll clear the bottle!',
  },
  {
    badge: 'Spirited Try!',
    message: 'Great reflexes out there! Shake off the fizz and jump right back in!',
  },
  {
    badge: 'Cheerful Grit!',
    message: 'Even Dr. Oomi spills a tonic sometimes—next round is yours!',
  },
  {
    badge: 'Valiant Shift!',
    message: 'Lovely capsule drops! Line up one big cascade and watch them pop!',
  },
  {
    badge: 'Upbeat & Ready!',
    message: 'Fresh vitamins are chilled and waiting—you’ve got this!',
  },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  kind,
  state,
  scoreSaved,
  unlockedBadges = [],
  covered,
  musicMuted,
  sfxMuted,
  musicTrack,
  swipeThresholdPx,
  onChangeSwipeThreshold,
  onChangeDifficulty,
  onToggleMusic,
  onToggleSfx,
  onToggleMusicTrack,
  onResume,
  onNextStage,
  onOpenHowTo,
  onOpenProfile,
  onOpenRecords,
  onRestart,
  onRestartStage,
  onGoTitle,
}) => {
  const isPaused = kind === 'paused';
  const isWon = kind === 'won';
  const hasStages = state.mode === 'classic' || state.mode === 'puzzle';
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!covered) dialogRef.current?.focus({ preventScroll: true });
  }, [covered, kind]);

  // Pick one static cheerful adjective & message per completed game (does NOT auto-rotate mid-screen)
  const activeCheer = useMemo(() => {
    const cheers = isWon ? WIN_CHEERS : LOSS_CHEERS;
    const idx =
      hashSeed(`${state.sessionId}-${kind}-${Math.round(state.score)}-${state.virusesCleared}`) %
      cheers.length;
    return cheers[idx];
  }, [isWon, kind, state.sessionId, state.score, state.virusesCleared]);

  let heading = 'Clinic Menu';
  let subtext = 'Take a breather! Your capsule is waiting safely.';
  if (isWon) {
    heading = state.mode === 'timed' ? 'Time Up — Great Run!' : 'All Germs Cured!';
    subtext =
      hasStages
        ? `Stage ${state.stage} cleared cleanly.`
        : 'Fantastic clinic reflex run!';
  } else if (kind === 'lost') {
    heading = state.mode === 'timed' ? 'Time Up!' : state.mode === 'sprint' ? 'Sprint Finished!' : 'Beaker Overflow!';
    if (state.mode === 'sprint') {
      const totalSec = Math.max(0, Math.floor(state.elapsedMs / 1000));
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      subtext = `Survived ${m}:${s.toString().padStart(2, '0')} up to Speed Lv ${state.sprintLevel}!`;
    } else {
      subtext =
        state.mode === 'puzzle' && state.capsuleBudget !== null && state.capsulesUsed >= state.capsuleBudget
          ? 'Out of capsules for this puzzle stage.'
          : 'The beaker reached the top neck. Try another prescription!';
    }
  }

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      inert={covered}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#163042]/55 p-4 outline-none"
    >
      <div className="relative max-h-full w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl border-2 border-[#163042] bg-[#FFFDF7] p-4 shadow-[0_10px_0_#163042] lg:p-6">
        <div className="flex items-start gap-3.5">
          {!isPaused && (
            <img
              src={drMascot}
              alt="Dr. Oomi cheering"
              className="h-12 w-12 shrink-0 rounded-2xl border-2 border-[#163042] object-cover"
            />
          )}
          <div className="min-w-0">
            <h2 id="status-modal-title" className="font-display text-2xl leading-tight font-bold text-[#163042]">
              {isPaused ? (
                <>
                  <span className="lg:hidden">Game Settings</span>
                  <span className="hidden lg:inline">{heading}</span>
                </>
              ) : heading}
            </h2>
            <p className={`mt-0.5 text-sm font-semibold text-[#355368] ${isPaused ? 'hidden lg:block' : ''}`}>{subtext}</p>
            {isPaused && (
              <p className="mt-0.5 text-sm font-semibold text-[#355368] lg:hidden">
                Paused · {hasStages ? `Stage ${state.stage}` : `Wave ${state.wave}`} · Viruses left: {state.virusesRemaining}
              </p>
            )}
            {!isPaused && (
              <p
                data-testid="end-cheer-banner"
                className="cheer-fade mt-1.5 text-xs font-bold leading-snug text-[#0F766E]"
              >
                <span className="font-extrabold text-[#163042]">{activeCheer.badge}</span>{' '}
                {activeCheer.message}
              </p>
            )}
          </div>
        </div>

        {/* Clean Unified Stats Strip */}
        <div className={`mt-5 grid-cols-3 divide-x divide-[#D6EAEF] rounded-2xl border border-[#D6EAEF] bg-[#F4FBFD] py-3 text-center ${isPaused ? 'hidden lg:grid' : 'grid'}`}>
          <div className="px-2">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6B82]">
              Score
            </div>
            <div className="font-mono-num mt-0.5 text-lg font-bold text-[#163042]">
              {Math.round(state.score).toLocaleString()}
            </div>
          </div>

          <div className="px-2">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6B82]">
              Cured
            </div>
            <div className="font-mono-num mt-0.5 text-lg font-bold text-[#163042]">
              {state.virusesCleared}
            </div>
          </div>

          <div className="px-2">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A6B82]">
              Max Combo
            </div>
            <div className="font-mono-num mt-0.5 text-lg font-bold text-[#163042]">
              x{Math.max(1, state.maxCombo)}
            </div>
          </div>
        </div>

        {unlockedBadges.length > 0 && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#E5C148] bg-[#FFF8D6] px-3 py-2 text-xs font-bold text-[#163042]">
            <span className="truncate">Unlocked: {unlockedBadges.join(', ')}</span>
            {onOpenProfile && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={onOpenProfile}
                className="shrink-0 font-extrabold text-[#0E66C4] underline cursor-pointer"
              >
                Profile
              </button>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          {isPaused && (
            <>
              <div className="space-y-2.5 lg:hidden">
                <FallSpeedControl
                  difficulty={state.difficulty}
                  intervalMs={state.dropIntervalMs}
                  onChange={onChangeDifficulty}
                />
                <div role="group" aria-label="Audio" className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Music', muted: musicMuted, onToggle: onToggleMusic },
                    { label: 'Sound Effects', muted: sfxMuted, onToggle: onToggleSfx },
                  ].map(({ label, muted, onToggle }) => (
                    <button
                      key={label}
                      type="button"
                      aria-label={label}
                      aria-pressed={!muted}
                      onClick={onToggle}
                      className="flex min-h-11 items-center justify-between gap-1.5 rounded-xl border border-[#D6EAEF] bg-[#F4FBFD] px-2.5 text-left text-sm font-bold text-[#163042] cursor-pointer"
                    >
                      {label}
                      <span className={`rounded-md px-1.5 py-0.5 text-xs font-extrabold ${muted ? 'bg-[#E2EDF1] text-[#355368]' : 'bg-[#FFE885] text-[#163042]'}`}>
                        {muted ? 'Off' : 'On'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {onOpenHowTo && (
                  <button
                    type="button"
                    onClick={onOpenHowTo}
                    className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-[#D6EAEF] bg-[#F4FBFD] px-2 py-2 text-xs font-bold text-[#163042] hover:border-[#163042] cursor-pointer"
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    <span>How to Play</span>
                  </button>
                )}
                {onOpenProfile && (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={onOpenProfile}
                    className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-[#D6EAEF] bg-[#F4FBFD] px-2 py-2 text-xs font-bold text-[#163042] hover:border-[#163042] cursor-pointer"
                  >
                    <Stethoscope className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                    <span>Profile</span>
                  </button>
                )}
                {onOpenRecords && (
                  <button
                    type="button"
                    onClick={onOpenRecords}
                    className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-[#D6EAEF] bg-[#F4FBFD] px-2 py-2 text-xs font-bold text-[#163042] hover:border-[#163042] cursor-pointer"
                  >
                    <Trophy className="h-4 w-4 text-[#805000]" aria-hidden="true" />
                    <span>High Scores</span>
                  </button>
                )}
              </div>

              {musicTrack && onToggleMusicTrack && (
                <button
                  type="button"
                  onClick={onToggleMusicTrack}
                  className="inline-flex w-full items-center justify-between rounded-xl border border-[#D6EAEF] bg-[#F4FBFD] px-3.5 py-2 text-xs font-bold text-[#163042] cursor-pointer max-lg:min-h-11"
                >
                  <span>Clinic Music</span>
                  <span className="rounded-md bg-[#FFE885] px-2 py-0.5 text-[11px] font-extrabold text-[#163042]">
                    {musicTrack === 'soft' ? 'Soft Playful' : 'Playful Clinic'}
                  </span>
                </button>
              )}

              {swipeThresholdPx !== undefined && onChangeSwipeThreshold && (
                <div
                  data-testid="pause-swipe-sensitivity"
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#D6EAEF] bg-[#F4FBFD] px-3.5 py-2 text-xs font-bold text-[#163042] lg:flex-row lg:items-center"
                >
                  <div className="min-w-0">
                    <span>Touch Swipe</span>
                    <span className="ml-1.5 font-mono-num text-[11px] font-extrabold text-[#4A6B82]">
                      {swipeThresholdPx}px
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Touch swipe sensitivity"
                    className="grid grid-cols-3 gap-1 lg:flex lg:items-center"
                  >
                    {SWIPE_SENSITIVITY_PRESETS.map((preset) => {
                      const active = swipeThresholdPx === preset.thresholdPx;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeSwipeThreshold(preset.thresholdPx)}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold cursor-pointer max-lg:min-h-11 ${
                            active
                              ? 'border-[#163042] bg-[#0E66C4] text-white lg:bg-[#2B95FF]'
                              : 'border-[#C5DCE3] bg-white text-[#355368] hover:border-[#163042]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {isPaused && onResume && (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#163042] bg-[#0E66C4] px-5 py-3 font-display text-lg font-bold text-white shadow-[0_4px_0_#163042] cursor-pointer lg:bg-[#2B95FF]"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              Resume Game
            </button>
          )}

          {isWon && onNextStage && hasStages ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onNextStage}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#163042] bg-[#2B95FF] px-5 py-3 font-display text-lg font-bold text-white shadow-[0_4px_0_#163042] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                Next Stage ({state.stage + 1})
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C6DCE6] bg-white px-3 py-2.5 text-sm font-bold text-[#163042] hover:border-[#163042] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Play Again</span>
                </button>
                <button
                  type="button"
                  onClick={onGoTitle}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C6DCE6] bg-white px-3 py-2.5 text-sm font-bold text-[#355368] hover:border-[#163042] hover:text-[#163042] cursor-pointer"
                >
                  <Home className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <span>Home</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {!isPaused && (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="play-again-cta inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#163042] bg-[#FF4D5A] px-5 py-3 font-display text-lg font-bold text-white shadow-[0_4px_0_#163042] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer"
                >
                  <RotateCcw className="play-again-icon h-5 w-5" aria-hidden="true" />
                  <span>Play Again</span>
                </button>
              )}

              <div className={isPaused ? 'grid grid-cols-2 gap-2.5' : ''}>
                {isPaused && (
                  <>
                    <button
                      type="button"
                      onClick={onRestartStage}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#C6DCE6] bg-white px-3 py-2.5 text-sm font-bold text-[#163042] cursor-pointer lg:hidden"
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Restart Stage</span>
                    </button>
                    <button
                      type="button"
                      onClick={onRestart}
                      className="hidden items-center justify-center gap-1.5 rounded-xl border border-[#C6DCE6] bg-white px-3 py-2.5 text-sm font-bold text-[#163042] hover:border-[#163042] cursor-pointer lg:inline-flex"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Restart</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onGoTitle}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#C6DCE6] bg-white px-3 py-2.5 text-sm font-bold text-[#355368] hover:border-[#163042] hover:text-[#163042] cursor-pointer"
                >
                  <Home className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
                  <span>Pop Back Home</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
