import React from 'react';
import type { VirusColor } from '../game/types';
import { capsulePath, capsuleShadePath, VIRUS_THEME } from './d3Palette';

interface NextCapsulePreviewProps {
  colors: [VirusColor, VirusColor];
  compact?: boolean;
}

const SIZE = 34;
const START_X = 26;
const START_Y = 14;

export const NextCapsulePreview: React.FC<NextCapsulePreviewProps> = React.memo(({ colors, compact = false }) => {
  const c0 = colors[0];
  const c1 = colors[1];
  const leftPath = capsulePath(SIZE, 'right');
  const leftShade = capsuleShadePath(SIZE, 'right');
  const rightPath = capsulePath(SIZE, 'left');
  const rightShade = capsuleShadePath(SIZE, 'left');

  return (
    <svg
      viewBox={compact ? '22 10 76 42' : '0 0 120 62'}
      className={compact ? 'h-7 w-12 shrink-0' : 'h-14 w-28'}
      role="img"
      aria-label={`Next capsule: ${VIRUS_THEME[c0].label} and ${VIRUS_THEME[c1].label}`}
    >
      <g transform={`translate(${START_X}, ${START_Y})`}>
        <path
          d={leftPath}
          fill={VIRUS_THEME[c0].fill}
          stroke="#163042"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        <path d={leftShade} fill={VIRUS_THEME[c0].shade} opacity={0.42} />
        <rect x={7.5} y={6} width={13.5} height={5} rx={2.5} fill="#FFFFFF" opacity={0.48} />
        <circle cx={10.5} cy={8.5} r={1.7} fill="#FFFFFF" opacity={0.88} />
        <line
          x1={SIZE - 1.5}
          y1={4.5}
          x2={SIZE - 1.5}
          y2={SIZE - 4.5}
          stroke="#FFFFFF"
          strokeWidth={1.4}
          opacity={0.55}
        />
      </g>

      <g transform={`translate(${START_X + SIZE}, ${START_Y})`}>
        <path
          d={rightPath}
          fill={VIRUS_THEME[c1].fill}
          stroke="#163042"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        <path d={rightShade} fill={VIRUS_THEME[c1].shade} opacity={0.42} />
        <rect x={4.5} y={6} width={13.5} height={5} rx={2.5} fill="#FFFFFF" opacity={0.48} />
        <circle cx={7.5} cy={8.5} r={1.7} fill="#FFFFFF" opacity={0.88} />
        <line
          x1={1.5}
          y1={4.5}
          x2={1.5}
          y2={SIZE - 4.5}
          stroke="#FFFFFF"
          strokeWidth={1.4}
          opacity={0.35}
        />
      </g>
    </svg>
  );
});
