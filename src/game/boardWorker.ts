import {
  BOARD_COLS,
  BOARD_ROWS,
  type BoardGrid,
  type VirusColor,
} from './types';

export interface BoardAnalytics {
  colorCounts: Record<VirusColor, number>;
  virusesRemaining: number;
  highestOccupiedRow: number;
  neckDanger: boolean;
}

export interface BoardWorkerRequest {
  requestId: number;
  grid: BoardGrid;
}

export interface BoardWorkerResponse {
  requestId: number;
  analytics: BoardAnalytics;
}

export function computeBoardAnalytics(grid: BoardGrid): BoardAnalytics {
  const colorCounts: Record<VirusColor, number> = { red: 0, yellow: 0, blue: 0 };
  let virusesRemaining = 0;
  let highestOccupiedRow = BOARD_ROWS;

  for (let y = 0; y < BOARD_ROWS; y++) {
    const row = grid[y];
    for (let x = 0; x < BOARD_COLS; x++) {
      const cell = row[x];
      if (!cell) continue;
      if (y < highestOccupiedRow) {
        highestOccupiedRow = y;
      }
      if (cell.kind === 'virus') {
        virusesRemaining++;
        colorCounts[cell.color]++;
      }
    }
  }

  return {
    colorCounts,
    virusesRemaining,
    highestOccupiedRow,
    neckDanger: highestOccupiedRow <= 4,
  };
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function') {
  self.addEventListener('message', (event: MessageEvent<BoardWorkerRequest>) => {
    const { requestId, grid } = event.data;
    const analytics = computeBoardAnalytics(grid);
    const response: BoardWorkerResponse = { requestId, analytics };
    self.postMessage(response);
  });
}
