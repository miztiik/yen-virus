import { ApiLogEntrySchema, type ApiLogEntry } from './contracts';
import { appendLogEntry, clearLogEntries, loadLogs } from './storage';

type LogListener = (logs: ApiLogEntry[]) => void;

class BrowserApiLogger {
  private listeners = new Set<LogListener>();

  subscribe(listener: LogListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  record(entry: ApiLogEntry): ApiLogEntry {
    const validated = ApiLogEntrySchema.parse(entry);
    const updated = appendLogEntry(validated);

    if (typeof console !== 'undefined' && typeof window !== 'undefined') {
      const badge = validated.schemaValid ? 'ZOD OK' : 'ZOD ERR';
      console.info(
        `%c[REST ${validated.method}] ${validated.path} -> ${validated.status} (${validated.durationMs.toFixed(1)}ms) [${badge}] ${validated.summary}`,
        validated.status < 400 ? 'color:#0f766e;font-weight:600' : 'color:#dc2626;font-weight:600'
      );
    }

    for (const listener of this.listeners) {
      listener(updated);
    }
    return validated;
  }

  getAll(): ApiLogEntry[] {
    return loadLogs();
  }

  clear(): void {
    clearLogEntries();
    for (const listener of this.listeners) {
      listener([]);
    }
  }
}

export const apiLogger = new BrowserApiLogger();
