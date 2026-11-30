import type { Difficulty } from '../game/types';

const FALL_SPEED_CHOICES = {
  easy: { label: 'Easy', activeClass: 'bg-[#7CE8D8] text-[#163042]' },
  normal: { label: 'Medium', activeClass: 'bg-[#FFE885] text-[#163042]' },
  fast: { label: 'Hard', activeClass: 'bg-[#FF6B78] text-[#163042]' },
};

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'fast'];

export function getFallSpeedLabel(difficulty: Difficulty): string {
  return FALL_SPEED_CHOICES[difficulty].label;
}

interface FallSpeedControlProps {
  difficulty: Difficulty;
  intervalMs: number;
  onChange: (difficulty: Difficulty) => void;
  duringPlay?: boolean;
}

export function FallSpeedControl({
  difficulty,
  intervalMs,
  onChange,
  duringPlay = false,
}: FallSpeedControlProps) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-[#4A6B82]">
        <span>Fall Speed</span>
        <span className="font-mono-num text-[#163042]">{Math.round(intervalMs)}ms</span>
      </div>
      <div
        data-testid={duringPlay ? 'hud-difficulty-badges' : undefined}
        role="group"
        aria-label="Adjust fall speed mid-stage"
        className="mt-1.5 grid grid-cols-3 gap-1.5"
      >
        {DIFFICULTIES.map((id) => {
          const { label, activeClass } = FALL_SPEED_CHOICES[id];
          const active = difficulty === id;
          return (
            <button
              key={id}
              type="button"
              tabIndex={duringPlay ? -1 : undefined}
              aria-pressed={active}
              aria-label={`Set speed to ${label}`}
              onClick={(event) => {
                if (duringPlay) event.currentTarget.blur();
                onChange(id);
              }}
              className={`rounded-lg border-2 font-extrabold transition-transform active:translate-y-0.5 cursor-pointer touch-manipulation ${
                duringPlay ? 'px-1.5 py-1 text-[11px]' : 'min-h-11 px-2 text-sm'
              } ${
                active
                  ? `border-[#163042] shadow-[0_2px_0_#163042] ${activeClass}`
                  : 'border-[#D6EAEF] bg-[#F4FBFD] text-[#4A6B82] hover:border-[#163042]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
