import {
  computeBoardAnalytics,
  type BoardAnalytics,
  type BoardWorkerRequest,
  type BoardWorkerResponse,
} from './boardWorker';
import type { BoardGrid } from './types';

export class BoardWorkerClient {
  private worker: Worker | null = null;
  private nextRequestId = 1;
  private latestRequestId = 0;
  private onAnalytics: ((analytics: BoardAnalytics) => void) | null = null;

  constructor(onAnalytics?: (analytics: BoardAnalytics) => void) {
    this.onAnalytics = onAnalytics ?? null;
    if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./boardWorker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (event: MessageEvent<BoardWorkerResponse>) => {
          if (event.data.requestId < this.latestRequestId) return;
          this.onAnalytics?.(event.data.analytics);
        };
        this.worker.onerror = () => {
          this.worker?.terminate();
          this.worker = null;
        };
      } catch {
        this.worker = null;
      }
    }
  }

  analyze(grid: BoardGrid): void {
    const requestId = this.nextRequestId++;
    this.latestRequestId = requestId;
    if (this.worker) {
      const payload: BoardWorkerRequest = { requestId, grid };
      this.worker.postMessage(payload);
    } else {
      const analytics = computeBoardAnalytics(grid);
      this.onAnalytics?.(analytics);
    }
  }

  dispose(): void {
    this.onAnalytics = null;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
