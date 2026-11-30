import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Compass,
  Flame,
  Heart,
  Lock,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { ProfileResponse } from '../api/contracts';
import drMascot from '../assets/images/dr_oomi_mascot_1795603304464.jpg';
import type { AchievementAccent, AchievementIcon } from '../game/achievements';

interface ProfileModalProps {
  profile: ProfileResponse;
  onChangePlayerName: (name: string) => void;
  onResetProfile: () => void;
  onClose: () => void;
}

function renderBadgeIcon(icon: AchievementIcon, unlocked: boolean) {
  const cls = `h-5 w-5 ${unlocked ? 'text-[#163042]' : 'text-[#6A8699]'}`;
  switch (icon) {
    case 'sparkles':
      return <Sparkles className={cls} aria-hidden="true" />;
    case 'zap':
      return <Zap className={cls} aria-hidden="true" />;
    case 'flame':
      return <Flame className={cls} aria-hidden="true" />;
    case 'award':
      return <Award className={cls} aria-hidden="true" />;
    case 'heart':
      return <Heart className={cls} aria-hidden="true" />;
    case 'star':
      return <Star className={cls} aria-hidden="true" />;
    case 'trophy':
      return <Trophy className={cls} aria-hidden="true" />;
    case 'compass':
      return <Compass className={cls} aria-hidden="true" />;
  }
}

function accentBgClass(accent: AchievementAccent, unlocked: boolean): string {
  if (!unlocked) return 'bg-[#E8F1F5]';
  switch (accent) {
    case 'red':
      return 'bg-[#FFD6DA]';
    case 'yellow':
      return 'bg-[#FFE885]';
    case 'blue':
      return 'bg-[#CDE6FF]';
    case 'teal':
      return 'bg-[#C9F0E8]';
  }
}

function barFillClass(accent: AchievementAccent, unlocked: boolean): string {
  if (!unlocked) return 'bg-[#7DA3BA]';
  switch (accent) {
    case 'red':
      return 'bg-[#FF4D5A]';
    case 'yellow':
      return 'bg-[#E5A400]';
    case 'blue':
      return 'bg-[#2B95FF]';
    case 'teal':
      return 'bg-[#0F9D8A]';
  }
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  onChangePlayerName,
  onResetProfile,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [mascotFailed, setMascotFailed] = useState(false);
  const { stats, achievements, unlockedCount, totalCount, rankTitle } = profile;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      data-testid="profile-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#163042]/60 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-3xl border-2 border-[#163042] bg-[#FFFDF7] shadow-[0_10px_0_#163042]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#D6EAEF] px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {!mascotFailed ? (
              <img
                src={drMascot}
                alt="Doctor avatar"
                referrerPolicy="no-referrer"
                onError={() => setMascotFailed(true)}
                className="h-12 w-12 shrink-0 rounded-2xl border-2 border-[#163042] object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#163042] bg-[#FFE885]">
                <Award className="h-6 w-6 text-[#163042]" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="profile-modal-title" className="font-display text-2xl font-bold text-[#163042]">
                  Doctor Profile
                </h2>
                <span className="rounded-lg border border-[#163042] bg-[#FFE885] px-2 py-0.5 text-xs font-extrabold text-[#163042]">
                  {rankTitle}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#4A6B82]">
                Saved locally on this device · Clearing site data resets progress
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close doctor profile"
            onClick={onClose}
            className="rounded-xl border-2 border-[#163042] bg-white p-2 text-[#163042] hover:bg-[#E6F7F4] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Doctor Name & Browser Reset Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#D6EAEF] bg-[#F4FBFD] p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="sm:w-64">
              <label
                htmlFor="profile-doctor-name"
                className="block text-xs font-extrabold uppercase tracking-wide text-[#4A6B82]"
              >
                Doctor Name
              </label>
              <input
                id="profile-doctor-name"
                type="text"
                maxLength={20}
                value={stats.playerName}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Player 1"
                className="mt-1.5 w-full rounded-xl border-2 border-[#B8D4DD] bg-white px-3 py-1.5 text-sm font-bold text-[#163042] focus:border-[#163042] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#CC2336]/40 bg-white px-3 py-2 text-xs font-bold text-[#CC2336] hover:border-[#CC2336] hover:bg-[#FFF0F1] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Progress
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#CC2336]">Reset all badges?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProfile();
                      setConfirmReset(false);
                    }}
                    className="rounded-lg border-2 border-[#163042] bg-[#FF4D5A] px-2.5 py-1 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Yes, Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-[#B8D4DD] bg-white px-2.5 py-1 text-xs font-bold text-[#355368] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 4 Tabular Career Stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border-2 border-[#D6EAEF] bg-white p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Viruses Cured
              </div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#163042]">
                {stats.totalVirusesCleared.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-[#4A6B82]">
                {stats.gamesPlayed} {stats.gamesPlayed === 1 ? 'run' : 'runs'} played
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#D6EAEF] bg-white p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Best Combo
              </div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#163042]">
                x{Math.max(1, stats.bestCombo)}
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-[#4A6B82]">
                {stats.bestComboViruses} viruses in 1 combo
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#D6EAEF] bg-white p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Highest Level
              </div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#163042]">
                {stats.highestStageCompleted > 0 ? `Lv ${stats.highestStageCompleted}` : '—'}
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-[#4A6B82]">
                {stats.stagesCompleted} {stats.stagesCompleted === 1 ? 'stage' : 'stages'} cleared
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#D6EAEF] bg-white p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
                Best Score
              </div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#163042]">
                {stats.bestScore.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] font-semibold text-[#4A6B82]">
                {stats.modesPlayed.length}/5 modes tried
              </div>
            </div>
          </div>

          {/* Milestones & Achievements */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#163042]">
                Clinic Milestones &amp; Badges
              </h3>
              <span className="font-mono-num text-xs font-extrabold text-[#355368]">
                {unlockedCount} / {totalCount} Unlocked
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {achievements.map((item) => {
                const pct = Math.min(100, Math.round((item.progress / item.target) * 100));
                return (
                  <article
                    key={item.id}
                    data-testid={`achievement-card-${item.id}`}
                    data-unlocked={item.unlocked ? 'true' : 'false'}
                    className={`rounded-2xl border-2 p-3.5 transition-colors ${
                      item.unlocked
                        ? 'border-[#163042] bg-[#FFFDF7] shadow-[0_3px_0_#163042]'
                        : 'border-[#D6EAEF] bg-[#F8FCFD]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 ${
                          item.unlocked ? 'border-[#163042]' : 'border-[#C5DCE3]'
                        } ${accentBgClass(item.accent, item.unlocked)}`}
                      >
                        {renderBadgeIcon(item.icon, item.unlocked)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-display text-sm font-bold text-[#163042] truncate">
                            {item.title}
                          </h4>
                          {item.unlocked ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold text-[#0F766E]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Unlocked
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#6A8699]">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              Locked
                            </span>
                          )}
                        </div>

                        <p className="mt-0.5 text-xs font-medium text-[#355368]">
                          {item.description}
                        </p>

                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#163042]/30 bg-[#E8F6FA]">
                            <div
                              className={`h-full transition-all duration-300 ${barFillClass(
                                item.accent,
                                item.unlocked
                              )}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-[11px] font-bold text-[#355368]">
                            {item.progress}/{item.target}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t-2 border-[#D6EAEF] bg-[#F4FBFD] px-6 py-3.5 rounded-b-3xl">
          <span className="text-xs font-semibold text-[#4A6B82]">
            All clinic badges and stats are saved locally on this device.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border-2 border-[#163042] bg-[#2B95FF] px-5 py-2 font-display text-sm font-bold text-white shadow-[0_3px_0_#163042] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
