import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Trash2, X, AlertTriangle } from 'lucide-react';
import type { ApiLogEntry, LeaderboardEntry } from '../api/contracts';
import { apiClient } from '../api/router';
import { APP_SLUG } from '../config/app';
import { GAME_MODES } from '../game/modes';
import type { GameMode } from '../game/types';

interface ApiInspectorModalProps {
  view: 'scores' | 'logs';
  onClose: () => void;
}

export const ApiInspectorModal: React.FC<ApiInspectorModalProps> = ({ view, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [modeFilter, setModeFilter] = useState<GameMode | 'all'>('all');
  const [scores, setScores] = useState<LeaderboardEntry[]>([]);
  const [logs, setLogs] = useState<ApiLogEntry[]>([]);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const showScores = view === 'scores';
  const title = showScores ? 'High Scores' : 'Clinic Log';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      if (showScores) {
        const res = await apiClient.getScores(modeFilter);
        if (!active) return;
        if (res.ok && res.data) setScores(res.data.entries);
        else setLoadError('Could not load high scores.');
      } else {
        const res = await apiClient.getLogs();
        if (!active) return;
        if (res.ok && res.data) setLogs(res.data.logs);
        else setLoadError('Could not load the clinic log.');
      }
      setLoading(false);
    };
    void loadData();
    return () => { active = false; };
  }, [modeFilter, showScores]);

  const handleClearLogs = async () => {
    setLoading(true);
    setLoadError(null);
    const res = await apiClient.clearLogs();
    if (res.ok) {
      const refreshed = await apiClient.getLogs();
      if (refreshed.ok && refreshed.data) setLogs(refreshed.data.logs);
      else setLoadError('Log cleared, but it could not be reloaded.');
    } else {
      setLoadError('Could not clear the clinic log.');
    }
    setExpandedLogId(null);
    setLoading(false);
  };

  const handleExportLogs = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${APP_SLUG}-clinic-log-${new Date().toISOString().slice(0, 10)}.json`;
    dialogRef.current?.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleClose = () => {
    dialogRef.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="inspector-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      className="fixed inset-0 m-auto max-h-none w-[calc(100%-1.5rem)] max-w-3xl overflow-visible bg-transparent backdrop:bg-[#163042]/60"
    >
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-3xl border-2 border-[#163042] bg-[#FFFDF7] shadow-[0_8px_0_#163042]">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-[#D6EAEF] px-3.5 py-3 sm:px-6">
          <div>
            <h2 id="inspector-modal-title" className="font-display text-2xl font-bold text-[#163042]">
              {title}
            </h2>
            <p className="text-xs font-semibold text-[#4A6B82]">
              {showScores ? 'Best runs saved on this device.' : 'Play history saved on this device.'}
            </p>
          </div>
          <button
            type="button"
            aria-label={`Close ${title.toLowerCase()}`}
            onClick={handleClose}
            className="grid size-11 shrink-0 place-items-center rounded-xl border-2 border-[#163042] bg-white text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="shrink-0 border-b border-[#D6EAEF] bg-[#F4FBFD] px-3.5 py-2 sm:px-6">
          {showScores ? (
            <label className="flex items-center gap-3 text-sm font-bold text-[#355368]">
              <span className="shrink-0">Game mode</span>
              <select
                value={modeFilter}
                onChange={(event) => {
                  const filter = GAME_MODES.find(({ id }) => id === event.target.value)?.id ?? 'all';
                  if (filter === modeFilter) return;
                  setLoadError(null);
                  setLoading(true);
                  setModeFilter(filter);
                }}
                className="min-h-11 w-full min-w-0 max-w-48 rounded-lg border border-[#163042] bg-white px-2.5 text-base font-bold text-[#163042] cursor-pointer"
              >
                <option value="all">All modes</option>
                {GAME_MODES.map(({ id, title }) => (
                  <option key={id} value={id}>{title}</option>
                ))}
              </select>
            </label>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportLogs}
                disabled={loading || loadError !== null || logs.length === 0}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#163042] bg-white px-3 text-sm font-bold text-[#163042] hover:bg-[#E6F7F4] cursor-pointer disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                disabled={loading || logs.length === 0}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CC2336] bg-[#FFF0F1] px-3 text-sm font-bold text-[#CC2336] hover:bg-[#FFE0E3] cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
          )}
        </div>

        <div
          role="region"
          aria-label={showScores ? 'Score list' : 'Log entries'}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-2 sm:px-6"
        >
          {loading || loadError ? (
            <p role="status" className="py-8 text-center text-sm font-bold text-[#4A6B82]">
              {loading ? 'Loading...' : loadError}
            </p>
          ) : showScores ? (
            scores.length === 0 ? (
              <p className="py-8 text-center text-sm font-bold text-[#4A6B82]">
                No scores for this mode yet. Play a round to set the record!
              </p>
            ) : (
              <table className="w-full table-fixed text-left text-sm">
                <thead className="sticky top-0 bg-[#FFFDF7]">
                  <tr className="border-b-2 border-[#D6EAEF] text-xs font-extrabold uppercase text-[#4A6B82]">
                    <th scope="col" className="w-8 py-2 sm:w-10">#</th>
                    <th scope="col" className="py-2">Run</th>
                    <th scope="col" className="w-[36%] py-2 text-right">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {scores.map((entry, idx) => (
                    <tr key={entry.id} className="border-b border-[#EAF4F7] last:border-0">
                      <td className="font-mono-num py-2.5 font-bold text-[#4A6B82]">{idx + 1}</td>
                      <td className="py-2.5 pr-2 text-[#163042] [overflow-wrap:anywhere]">
                        <span className="block font-bold">{entry.playerName}</span>
                        <span className="text-xs font-semibold capitalize text-[#355368]">
                          {entry.mode} &middot; {entry.difficulty}
                        </span>
                      </td>
                      <td className="py-2.5 text-right [overflow-wrap:anywhere]">
                        <span className="font-mono-num block text-base font-bold text-[#163042]">
                          {entry.score.toLocaleString()}
                        </span>
                        <span className="text-xs font-semibold text-[#355368]">{entry.virusesCleared} cured</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-sm font-bold text-[#4A6B82]">
              No clinic activity recorded yet.
            </div>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => {
                const isOpen = expandedLogId === log.requestId;
                return (
                  <div
                    key={log.requestId}
                    className="rounded-xl border border-[#D6EAEF] bg-white px-2.5 py-1 sm:px-3"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedLogId(isOpen ? null : log.requestId)}
                      className="flex min-h-11 w-full items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                            log.method === 'POST'
                              ? 'bg-[#E6F7F4] text-[#0F766E]'
                              : log.method === 'DELETE'
                                ? 'bg-[#FFF0F1] text-[#CC2336]'
                                : 'bg-[#EDF6FF] text-[#0E66C4]'
                          }`}
                        >
                          {log.method === 'POST' ? 'Saved' : log.method === 'DELETE' ? 'Cleared' : 'Checked'}
                        </span>
                        <span className="text-xs font-bold text-[#163042] [overflow-wrap:anywhere]">
                          {log.summary}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 text-xs">
                        {log.schemaValid ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#0F766E]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only">Recorded</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-[#CC2336]">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only">Notice</span>
                          </span>
                        )}
                        <span className="font-mono-num text-[#4A6B82]">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="space-y-2 border-t border-[#EAF4F7] py-2.5 text-xs">
                        <div className="font-semibold text-[#355368]">
                          Event: <span className="font-bold text-[#163042]">{log.summary}</span>
                        </div>
                        {log.requestPayload !== undefined && (
                          <pre className="font-mono-num overflow-x-auto rounded-lg bg-[#F4FBFD] p-2 text-[11px] text-[#163042]">
                            Details: {JSON.stringify(log.requestPayload, null, 2)}
                          </pre>
                        )}
                        <pre className="font-mono-num overflow-x-auto rounded-lg bg-[#F4FBFD] p-2 text-[11px] text-[#163042]">
                          Result: {JSON.stringify(log.responsePayload, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
};
