import React, { useMemo } from 'react';
import * as d3 from 'd3';

interface ScoreSparklineProps {
  history: number[];
}

const WIDTH = 180;
const HEIGHT = 46;
const PAD = 4;

export const ScoreSparkline: React.FC<ScoreSparklineProps> = React.memo(({ history }) => {
  const { areaPath, linePath, lastX, lastY } = useMemo(() => {
    const pts = history.length > 1 ? history : [0, history[0] ?? 0];
    const maxVal = Math.max(100, d3.max(pts) ?? 100);

    const x = d3.scaleLinear().domain([0, pts.length - 1]).range([PAD, WIDTH - PAD]);
    const y = d3.scaleLinear().domain([0, maxVal]).range([HEIGHT - PAD, PAD]);

    const areaGen = d3
      .area<number>()
      .x((_, i) => x(i))
      .y0(HEIGHT - PAD)
      .y1((d) => y(d))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<number>()
      .x((_, i) => x(i))
      .y((d) => y(d))
      .curve(d3.curveMonotoneX);

    const lastIdx = pts.length - 1;
    return {
      areaPath: areaGen(pts) ?? '',
      linePath: lineGen(pts) ?? '',
      lastX: x(lastIdx),
      lastY: y(pts[lastIdx]),
    };
  }, [history]);

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-11 w-full"
      role="img"
      aria-label="Score progression chart"
    >
      {areaPath && <path d={areaPath} fill="#2B95FF" opacity={0.18} />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="#0E66C4"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      )}
      <circle
        cx={lastX}
        cy={lastY}
        r={3.5}
        fill="#FFC82C"
        stroke="#163042"
        strokeWidth={1.5}
      />
    </svg>
  );
});
