import React from 'react';
import { BookOpen, Clock, Flame, Gauge, Layers, Puzzle, Sparkles, X } from 'lucide-react';
import { APP_NAME } from '../config/app';
import { DIFFICULTY_CONFIGS, GAME_MODES } from '../game/modes';
import { BOARD_COLS, BOARD_ROWS } from '../game/types';

interface HowToPlayModalProps {
  onClose: () => void;
}

const MODE_DETAILS: Record<
  string,
  {
    icon: React.ReactNode;
    howItWorks: string;
    tip: string;
  }
> = {
  classic: {
    icon: <Sparkles className="h-5 w-5 text-[#FF4D5A]" aria-hidden="true" />,
    howItWorks:
      'Each stage starts with colorful viruses tucked inside the beaker. Drop two-tone vitamin capsules and line up 4 or more matching colors horizontally or vertically to cure every virus and advance to the next stage.',
    tip: 'Break half of a capsule to make the other half drop down and trigger bonus chain combos!',
  },
  timed: {
    icon: <Clock className="h-5 w-5 text-[#0E66C4]" aria-hidden="true" />,
    howItWorks:
      'Race against the clinic countdown clock! Clear viruses quickly and stack chain combos for double and quadruple points. Clearing all viruses in a beaker immediately spawns a fresh bonus wave with extra points.',
    tip: 'Use Space (or flick downward on touchscreens) to hard-drop capsules quickly and save precious seconds.',
  },
  infinite: {
    icon: <Flame className="h-5 w-5 text-[#D99B00]" aria-hidden="true" />,
    howItWorks:
      'Survive an endless arcade shift! Every few seconds a new row of viruses bubbles up from the bottom of the beaker, pushing the whole stack higher. Keep clearing viruses to stay below the dashed neck line.',
    tip: 'Keep the middle columns clear near the bottle neck so new capsules always have room to enter.',
  },
  sprint: {
    icon: <Gauge className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />,
    howItWorks:
      'Endurance test! Your survival clock ticks upward while every 30 seconds gravity speeds up and new virus rows spawn more frequently. Outlast each speed tier for as long as you can.',
    tip: 'Use the extra-wide 14-column beaker to build low, flat stacks before each 30-second ramp-up hits.',
  },
  puzzle: {
    icon: <Puzzle className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />,
    howItWorks:
      'Solve handcrafted brain-teaser bottles using a limited supply of capsules! Every capsule is precious—plan how remaining halves will fall after a match so one capsule cures multiple groups.',
    tip: 'Look at the Next Capsule tray before dropping so you set up cascading 2-step clears.',
  },
};

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="howto-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#163042]/60 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-3xl border-2 border-[#163042] bg-[#FFFDF7] shadow-[0_10px_0_#163042]">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#D6EAEF] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#163042] bg-[#FFE885]">
              <BookOpen className="h-5 w-5 text-[#163042]" aria-hidden="true" />
            </div>
            <div>
              <h2 id="howto-modal-title" className="font-display text-2xl font-bold text-[#163042]">
                How to Play {APP_NAME}
              </h2>
              <p className="text-xs font-semibold text-[#4A6B82]">
                Rules, controls, and guide for every game mode
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close how to play guide"
            onClick={onClose}
            className="rounded-xl border-2 border-[#163042] bg-white p-2 text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Core Rules & Controls */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border-2 border-[#D6EAEF] bg-[#F4FBFD] p-4">
              <h3 className="font-display text-lg font-bold text-[#163042]">Core Clinic Rules</h3>
              <ul className="mt-2 space-y-1.5 text-sm font-medium text-[#355368]">
                <li>1. In the {BOARD_COLS}-column, {BOARD_ROWS}-row beaker, line up <strong>4 or more</strong> matching colors horizontally or vertically to pop them.</li>
                <li>2. Viruses stay floating in place, while unsupported capsule halves fall down automatically to create chain combos.</li>
                <li>3. Keep stacks below the dashed red line at the bottle neck—if a new capsule cannot enter, the run ends!</li>
              </ul>
            </div>

            <div className="rounded-2xl border-2 border-[#D6EAEF] bg-[#F4FBFD] p-4">
              <h3 className="font-display text-lg font-bold text-[#163042]">Controls</h3>
              <ul className="mt-2 space-y-1.5 text-sm font-medium text-[#355368]">
                <li><strong>Move Left / Right:</strong> ← / → or A / D (or swipe sideways on touchscreens)</li>
                <li><strong>Rotate Capsule:</strong> ↑ or W (or tap anywhere on touchscreens)</li>
                <li><strong>Soft Drop / Lock:</strong> ↓ or S (or drag downward smoothly)</li>
                <li><strong>Hard Drop (Slam):</strong> Spacebar (or quick downward flick)</li>
                <li><strong>Pause / Restart / Music:</strong> P (or Esc), R, and M</li>
              </ul>
              <p className="mt-2 text-sm font-medium text-[#355368]">
                On the title screen, <strong>Sounds</strong> turns game effects on or off without changing Clinic Music.
                On mobile, open the settings gear to pause, change fall speed, or mute audio.
                Use <strong>Full screen</strong> if available. On iPhone, add the game to your Home Screen to play without the address bar.
              </p>
            </div>
          </section>

          {/* Game Modes Guide */}
          <section>
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#163042]" aria-hidden="true" />
              <h3 className="font-display text-xl font-bold text-[#163042]">Game Modes</h3>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {GAME_MODES.map((mode) => {
                const detail = MODE_DETAILS[mode.id];
                return (
                  <article
                    key={mode.id}
                    className="rounded-2xl border-2 border-[#163042] bg-white p-4 shadow-[0_3px_0_#163042]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {detail.icon}
                        <h4 className="font-display text-base font-bold text-[#163042]">
                          {mode.title}
                        </h4>
                      </div>
                      <span className="text-xs font-extrabold text-[#4A6B82]">{mode.goalLabel}</span>
                    </div>
                    <p className="mt-2 text-sm font-medium leading-relaxed text-[#355368]">
                      {detail.howItWorks}
                    </p>
                    <p className="mt-2 border-t border-[#EAF4F7] pt-2 text-xs font-bold text-[#0F766E]">
                      Tip: {detail.tip}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Difficulty Levels */}
          <section className="rounded-2xl border-2 border-[#D6EAEF] bg-[#FFFDF7] p-4">
            <h3 className="font-display text-base font-bold text-[#163042]">Difficulty Speeds</h3>
            <p className="mt-1 text-sm font-medium text-[#355368]">
              <strong>{DIFFICULTY_CONFIGS.easy.label}:</strong> Gentle falling speed and fewer starting viruses ({DIFFICULTY_CONFIGS.easy.baseViruses} base).{' '}
              <strong>{DIFFICULTY_CONFIGS.normal.label}:</strong> Classic pace with 1.25× score bonus ({DIFFICULTY_CONFIGS.normal.baseViruses} base).{' '}
              <strong>{DIFFICULTY_CONFIGS.fast.label}:</strong> Speedy capsules, denser bottles, and 1.5× score multiplier!
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="border-t-2 border-[#D6EAEF] px-6 py-3 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border-2 border-[#163042] bg-[#2B95FF] px-5 py-2 font-display text-sm font-bold text-white shadow-[0_3px_0_#163042] cursor-pointer"
          >
            Got It — Ready to Play
          </button>
        </div>
      </div>
    </div>
  );
};
