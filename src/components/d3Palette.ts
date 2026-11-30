import type { ConnectDir, VirusColor } from '../game/types';

export interface ColorTheme {
  fill: string;
  shade: string;
  highlight: string;
  label: string;
}

export const VIRUS_THEME: Record<VirusColor, ColorTheme> = {
  red: {
    fill: '#FF4D5A',
    shade: '#CC2336',
    highlight: '#FFA6AD',
    label: 'Coral Red',
  },
  yellow: {
    fill: '#FFC82C',
    shade: '#D99B00',
    highlight: '#FFF099',
    label: 'Sunny Yellow',
  },
  blue: {
    fill: '#2B95FF',
    shade: '#0E66C4',
    highlight: '#96CCFF',
    label: 'Ocean Blue',
  },
};

export function capsulePath(size: number, connect: ConnectDir): string {
  const pad = 2.5;
  const x0 = pad;
  const y0 = pad;
  const w = size - pad * 2;
  const h = size - pad * 2;
  const r = w / 2;

  switch (connect) {
    case 'none':
      return `M ${x0 + r} ${y0}
              H ${x0 + w - r}
              A ${r} ${r} 0 0 1 ${x0 + w} ${y0 + r}
              V ${y0 + h - r}
              A ${r} ${r} 0 0 1 ${x0 + w - r} ${y0 + h}
              H ${x0 + r}
              A ${r} ${r} 0 0 1 ${x0} ${y0 + h - r}
              V ${y0 + r}
              A ${r} ${r} 0 0 1 ${x0 + r} ${y0} Z`;
    case 'right':
      // Rounded on left, flat on right edge (extends slightly to meet partner)
      return `M ${x0 + r} ${y0}
              H ${size}
              V ${y0 + h}
              H ${x0 + r}
              A ${r} ${r} 0 0 1 ${x0} ${y0 + h - r}
              V ${y0 + r}
              A ${r} ${r} 0 0 1 ${x0 + r} ${y0} Z`;
    case 'left':
      return `M 0 ${y0}
              H ${x0 + w - r}
              A ${r} ${r} 0 0 1 ${x0 + w} ${y0 + r}
              V ${y0 + h - r}
              A ${r} ${r} 0 0 1 ${x0 + w - r} ${y0 + h}
              H 0 Z`;
    case 'down':
      // Rounded on top, flat on bottom
      return `M ${x0 + r} ${y0}
              H ${x0 + w - r}
              A ${r} ${r} 0 0 1 ${x0 + w} ${y0 + r}
              V ${size}
              H ${x0}
              V ${y0 + r}
              A ${r} ${r} 0 0 1 ${x0 + r} ${y0} Z`;
    case 'up':
      // Flat on top, rounded on bottom
      return `M ${x0} 0
              H ${x0 + w}
              V ${y0 + h - r}
              A ${r} ${r} 0 0 1 ${x0 + w - r} ${y0 + h}
              H ${x0 + r}
              A ${r} ${r} 0 0 1 ${x0} ${y0 + h - r}
              V 0 Z`;
  }
}

export function capsuleShadePath(size: number, connect: ConnectDir): string {
  const pad = 3.5;
  const x0 = pad;
  const y0 = size * 0.56;
  const w = size - pad * 2;
  const b = size - pad;
  const r = w / 2 - 2;

  switch (connect) {
    case 'none':
      return `M ${x0} ${y0}
              Q ${size / 2} ${size * 0.72} ${x0 + w} ${y0}
              V ${b - r}
              A ${r} ${r} 0 0 1 ${x0 + w - r} ${b}
              H ${x0 + r}
              A ${r} ${r} 0 0 1 ${x0} ${b - r} Z`;
    case 'right':
      return `M ${x0} ${y0}
              Q ${size * 0.55} ${size * 0.72} ${size - 1} ${y0 + 1}
              V ${b}
              H ${x0 + r}
              A ${r} ${r} 0 0 1 ${x0} ${b - r} Z`;
    case 'left':
      return `M 1 ${y0 + 1}
              Q ${size * 0.45} ${size * 0.72} ${x0 + w} ${y0}
              V ${b - r}
              A ${r} ${r} 0 0 1 ${x0 + w - r} ${b}
              H 1 Z`;
    case 'down':
      return `M ${size * 0.64} ${pad + 4}
              H ${x0 + w}
              V ${size - 1}
              H ${size * 0.52}
              Q ${size * 0.66} ${size * 0.55} ${size * 0.64} ${pad + 4} Z`;
    case 'up':
      return `M ${size * 0.54} 1
              H ${x0 + w}
              V ${b - r}
              A ${r} ${r} 0 0 1 ${x0 + w - r} ${b}
              H ${x0 + r}
              Q ${size * 0.58} ${size * 0.7} ${size * 0.54} 1 Z`;
  }
}
