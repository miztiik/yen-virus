import React, { useState } from 'react';
import { Award, BookOpen, ClipboardList, Music, Play, Trophy } from 'lucide-react';
import type { MusicTrack } from '../api/storage';
import titleBg from '../assets/images/title_bg_1795558022135.jpg';
import drMascot from '../assets/images/dr_oomi_mascot_1795603304464.jpg';
import { APP_NAME } from '../config/app';
import { DIFFICULTY_CONFIGS, GAME_MODES } from '../game/modes';
import type { Difficulty, GameMode } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  selectedMode: GameMode;
  selectedDifficulty: Difficulty;
  musicTrack: MusicTrack;
  playerName: string;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  onSelectMode: (mode: GameMode) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onSelectMusicTrack: (track: MusicTrack) => void;
  onChangePlayerName: (name: string) => void;
  onStartGame: () => void;
  onOpenHowTo: () => void;
  onOpenProfile: () => void;
  onOpenInspector: (tab: 'scores' | 'logs') => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedMode,
  selectedDifficulty,
  musicTrack,
  playerName,
  unlockedBadgesCount,
  totalBadgesCount,
  onSelectMode,
  onSelectDifficulty,
  onSelectMusicTrack,
  onChangePlayerName,
  onStartGame,
  onOpenHowTo,
  onOpenProfile,
  onOpenInspector,
}) => {
  const [mascotFailed, setMascotFailed] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  const activeMode = GAME_MODES.find((m) => m.id === selectedMode) ?? GAME_MODES[0];

  return (
    <main className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-[#DDF4F0]">
      {/* Storybook Background Artwork */}
      {!bgFailed && (
        <img
          src={titleBg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
        />
      )}

      {/* Soft Pastel Scrim over Left Negative Space so Title & Controls Stay 4.5:1 Readable */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#EFFAF7]/97 via-[#EFFAF7]/88 to-[#EFFAF7]/45"
      />

      {/* Main Content Stage */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-5 sm:px-6 sm:py-8 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left Column: Title Lockup, Mode & Difficulty Picker, Primary Start CTA */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-5">
            {/* Custom Inline SVG Title Emblem + Profile Button */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <svg
                  viewBox="0 0 72 72"
                  className="h-16 w-16 shrink-0 drop-shadow-[0_4px_0_#163042]"
                  aria-hidden="true"
                >
                  <rect x="4" y="4" width="64" height="64" rx="20" fill="#FFFDF7" stroke="#163042" strokeWidth="3.5" />
                  <g transform="translate(36 36) rotate(-30)">
                    <rect x="-11" y="-22" width="22" height="22" rx="11" fill="#FF4D5A" stroke="#163042" strokeWidth="3" />
                    <rect x="-11" y="0" width="22" height="22" rx="11" fill="#FFC82C" stroke="#163042" strokeWidth="3" />
                    <rect x="-11" y="-4" width="22" height="8" fill="#FFC82C" />
                    <line x1="-11" y1="0" x2="11" y2="0" stroke="#163042" strokeWidth="2.5" />
                  </g>
                </svg>
                <div>
                  <h1
                    className="font-display text-4xl font-bold tracking-tight text-[#163042] sm:text-5xl"
                    style={{ textWrap: 'balance' }}
                  >
                    {APP_NAME}
                  </h1>
                  <p className="mt-1 text-base font-bold text-[#355368]">
                    Match 4 vitamin capsules in a row to cure every playful germ
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="open-profile-btn"
                onClick={onOpenProfile}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#163042] bg-[#FFFDF7] px-3.5 py-2.5 text-sm font-bold text-[#163042] shadow-[0_4px_0_#163042] transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Award className="h-4 w-4 text-[#0F9D8A]" aria-hidden="true" />
                <span>Profile</span>
                <span className="font-mono-num rounded-lg bg-[#E6F7F4] px-1.5 py-0.5 text-xs font-extrabold text-[#0F766E]">
                  {unlockedBadgesCount}/{totalBadgesCount}
                </span>
              </button>
            </div>

            {/* Game Setup Panel */}
            <section
              aria-label="Game Setup"
              className="rounded-3xl border-2 border-[#163042] bg-[#FFFDF7]/95 p-4 sm:p-5 shadow-[0_6px_0_#163042]"
            >
              {/* Mode Selector */}
              <div>
                <div className="flex flex-col gap-0.5 sm:min-h-[1.75rem] sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <h2 className="font-display text-lg font-bold text-[#163042] whitespace-nowrap">Choose Game Mode</h2>
                  <span className="text-xs font-bold text-[#4A6B82] sm:text-right whitespace-nowrap">
                    {activeMode.goalLabel}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {GAME_MODES.map((mode) => {
                    const active = mode.id === selectedMode;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onSelectMode(mode.id)}
                        className={`min-h-[56px] rounded-2xl border-2 px-3 py-2.5 text-left transition-colors cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163042] ${
                          active
                            ? 'border-[#163042] bg-[#FFE885] shadow-[0_3px_0_#163042]'
                            : 'border-[#B8D4DD] bg-[#F4FBFD] hover:border-[#163042]'
                        }`}
                      >
                        <div className="font-display text-sm font-bold text-[#163042] whitespace-nowrap">
                          {mode.title}
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-[#355368] whitespace-nowrap">
                          {mode.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-2.5 min-h-[3.75rem] sm:min-h-[2.75rem] text-sm font-medium leading-snug text-[#355368]">
                  {activeMode.description}
                </p>
              </div>

              {/* Difficulty & Player Name Row */}
              <div className="mt-4 flex flex-col gap-4 border-t border-[#D6EAEF] pt-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <span className="block text-xs font-extrabold uppercase tracking-wide text-[#4A6B82]">
                    Difficulty Speed
                  </span>
                  <div className="mt-1.5 inline-flex rounded-xl border-2 border-[#163042] bg-[#E8F6FA] p-1">
                    {(['easy', 'normal', 'fast'] as Difficulty[]).map((diff) => {
                      const active = selectedDifficulty === diff;
                      return (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => onSelectDifficulty(diff)}
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#2B95FF] text-white shadow-sm'
                              : 'text-[#163042] hover:bg-white/70'
                          }`}
                        >
                          {DIFFICULTY_CONFIGS[diff].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-extrabold uppercase tracking-wide text-[#4A6B82]">
                    Clinic Music
                  </span>
                  <div className="mt-1.5 inline-flex rounded-xl border-2 border-[#163042] bg-[#E8F6FA] p-1">
                    {([
                      { id: 'soft', label: 'Soft' },
                      { id: 'playful', label: 'Playful' },
                    ] as const).map((t) => {
                      const active = musicTrack === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onSelectMusicTrack(t.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#FFE885] text-[#163042] shadow-sm'
                              : 'text-[#163042] hover:bg-white/70'
                          }`}
                        >
                          <Music className="h-3 w-3" aria-hidden="true" />
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:w-40">
                  <label
                    htmlFor="clinic-player-name"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#4A6B82]"
                  >
                    Doctor Name
                  </label>
                  <input
                    id="clinic-player-name"
                    type="text"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => onChangePlayerName(e.target.value)}
                    placeholder="Player 1"
                    className="mt-1.5 w-full rounded-xl border-2 border-[#B8D4DD] bg-white px-3 py-1.5 text-sm font-bold text-[#163042] focus:border-[#163042] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Primary Start Action & Secondary Tools */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onStartGame}
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#163042] bg-[#FF4D5A] px-5 py-3.5 font-display text-lg font-bold text-white shadow-[0_5px_0_#163042] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                Start Game
              </button>

              <button
                type="button"
                onClick={onOpenHowTo}
                className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#163042] bg-[#FFE885] px-3.5 py-3 text-sm font-bold text-[#163042] shadow-[0_4px_0_#163042] transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-4 w-4 text-[#163042]" aria-hidden="true" />
                How to Play
              </button>

              <button
                type="button"
                onClick={() => onOpenInspector('scores')}
                className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#163042] bg-[#FFFDF7] px-3.5 py-3 text-sm font-bold text-[#163042] shadow-[0_4px_0_#163042] transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trophy className="h-4 w-4 text-[#D99B00]" aria-hidden="true" />
                High Scores
              </button>

              <button
                type="button"
                onClick={() => onOpenInspector('logs')}
                className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-[#163042] bg-[#FFFDF7] px-3.5 py-3 text-sm font-bold text-[#163042] shadow-[0_4px_0_#163042] transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardList className="h-4 w-4 text-[#0E66C4]" aria-hidden="true" />
                Clinic Log
              </button>

              <PWAInstallButton />
            </div>
          </div>

          {/* Right Column: Mascot & Virus Roster Showcase */}
          <div className="hidden lg:col-span-5 lg:flex lg:flex-col lg:items-end">
            <div className="relative w-72 overflow-hidden rounded-3xl border-2 border-[#163042] bg-[#FFFDF7] p-3.5 shadow-[0_8px_0_#163042]">
              {!mascotFailed ? (
                <img
                  src={drMascot}
                  alt="Dr. Oomi Bear holding a vitamin capsule"
                  referrerPolicy="no-referrer"
                  onError={() => setMascotFailed(true)}
                  className="aspect-square w-full rounded-2xl object-cover"
                />
              ) : (
                <div className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl bg-[#FFF4D6] text-center p-4">
                  <span className="font-display text-xl font-bold text-[#163042]">Dr. Oomi</span>
                  <span className="mt-1 text-sm text-[#355368]">Chief Vitamin Specialist</span>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between px-1">
                <span className="font-display text-base font-bold text-[#163042]">Dr. Oomi&apos;s Lab</span>
                <div className="flex items-center gap-1.5" aria-label="Red, Gold, and Blue viruses">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                    <path
                      d="M 4.5 3.5 L 9.5 6.5 L 12 4 L 14.5 6.5 L 19.5 3.5 L 18.5 10.5 L 21 14 L 18 19.5 L 14.5 17.5 L 12 20.5 L 9.5 17.5 L 6 19.5 L 3 14 L 5.5 10.5 Z"
                      fill="#FF4D5A"
                      stroke="#163042"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                    <path
                      d="M 4 4.5 L 9 7.5 L 12 3.5 L 15 7.5 L 20 4.5 L 18.5 11 L 21 15.5 L 16.5 19.5 L 12 21 L 7.5 19.5 L 3 15.5 L 5.5 11 Z"
                      fill="#FFC82C"
                      stroke="#163042"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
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
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Safe-Margin Control Hint (Flat, Borderless) */}
      <footer className="relative z-10 px-6 pb-4 text-center text-xs font-bold text-[#355368]">
        ← → Move · ↑ Rotate · ↓ Soft Drop · Space Hard Drop · P Pause · Enter to Start
      </footer>
    </main>
  );
};
