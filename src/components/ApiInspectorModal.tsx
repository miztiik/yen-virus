import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Trash2, X, AlertTriangle } from 'lucide-react';
import type { ApiLogEntry, LeaderboardEntry } from '../api/contracts';
import { apiClient } from '../api/router';
import { APP_SLUG } from '../config/app';
import type { GameMode } from '../game/types';

interface ApiInspectorModalProps {
  initialTab: 'scores' | 'logs';
  onClose: () => void;
}

export const ApiInspectorModal: React.FC<ApiInspectorModalProps> = ({ initialTab, onClose }) => {
  const [tab, setTab] = useState<'scores' | 'logs'>(initialTab);
  const [modeFilter, setModeFilter] = useState<GameMode | 'all'>('all');
  const [scores, setScores] = useState<LeaderboardEntry[]>([]);
  const [logs, setLogs] = useState<ApiLogEntry[]>([]);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const loadData = async (filter: GameMode | 'all') => {
    const [scoreRes, logRes] = await Promise.all([
      apiClient.getScores(filter),
      apiClient.getLogs(),
    ]);
    if (scoreRes.ok && scoreRes.data) setScores(scoreRes.data.entries);
    if (logRes.ok && logRes.data) setLogs(logRes.data.logs);
  };

  useEffect(() => {
    void loadData(modeFilter);
  }, [modeFilter]);

  const handleClearLogs = async () => {
    await apiClient.clearLogs();
    const refreshed = await apiClient.getLogs();
    if (refreshed.ok && refreshed.data) {
      setLogs(refreshed.data.logs);
    }
  };

  const handleExportLogs = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${APP_SLUG}-clinic-log-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspector-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#163042]/60 p-4"
    >
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col rounded-3xl border-2 border-[#163042] bg-[#FFFDF7] shadow-[0_10px_0_#163042]">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#D6EAEF] px-6 py-4">
          <div>
            <h2 id="inspector-modal-title" className="font-display text-2xl font-bold text-[#163042]">
              Clinic Records &amp; Activity Log
            </h2>
            <p className="text-xs font-semibold text-[#4A6B82]">
              High scores and play history saved on this device
            </p>
          </div>

          <button
            type="button"
            aria-label="Close records modal"
            onClick={onClose}
            className="rounded-xl border-2 border-[#163042] bg-white p-2 text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#D6EAEF] bg-[#F4FBFD] px-6 py-2.5">
          <div className="inline-flex rounded-xl border-2 border-[#163042] bg-white p-1">
            <button
              type="button"
              onClick={() => setTab('scores')}
              className={`rounded-lg px-4 py-1.5 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'scores' ? 'bg-[#FFE885] text-[#163042]' : 'text-[#355368]'
              }`}
            >
              High Scores ({scores.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`rounded-lg px-4 py-1.5 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'logs' ? 'bg-[#2B95FF] text-white' : 'text-[#355368]'
              }`}
            >
              Activity Log ({logs.length})
            </button>
          </div>

          {tab === 'scores' ? (
            <div className="flex flex-wrap items-center gap-1">
              {(['all', 'classic', 'timed', 'infinite', 'sprint', 'puzzle'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeFilter(m)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize cursor-pointer ${
                    modeFilter === m
                      ? 'bg-[#163042] text-white'
                      : 'bg-white text-[#355368] hover:bg-[#E6F7F4]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportLogs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#163042] bg-white px-3 py-1.5 text-xs font-bold text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CC2336] bg-[#FFF0F1] px-3 py-1.5 text-xs font-bold text-[#CC2336] hover:bg-[#FFE0E3] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {tab === 'scores' ? (
            scores.length === 0 ? (
              <div className="py-12 text-center text-sm font-bold text-[#4A6B82]">
                No scores recorded for this mode yet. Play a round to set the record!
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-[#D6EAEF] text-xs font-extrabold uppercase text-[#4A6B82]">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Doctor</th>
                    <th className="py-2 pr-3">Mode</th>
                    <th className="py-2 pr-3">Speed</th>
                    <th className="py-2 pr-3 text-right">Viruses</th>
                    <th className="py-2 text-right">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {scores.map((entry, idx) => (
                    <tr key={entry.id} className="border-b border-[#EAF4F7]">
                      <td className="font-mono-num py-2.5 pr-3 font-bold text-[#4A6B82]">{idx + 1}</td>
                      <td className="py-2.5 pr-3 font-bold text-[#163042]">{entry.playerName}</td>
                      <td className="py-2.5 pr-3 capitalize text-[#355368]">{entry.mode}</td>
                      <td className="py-2.5 pr-3 capitalize text-[#355368]">{entry.difficulty}</td>
                      <td className="font-mono-num py-2.5 pr-3 text-right text-[#355368]">
                        {entry.virusesCleared}
                      </td>
                      <td className="font-mono-num py-2.5 text-right font-bold text-[#163042]">
                        {entry.score.toLocaleString()}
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
                    className="rounded-xl border border-[#D6EAEF] bg-white p-3"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(isOpen ? null : log.requestId)}
                      className="flex w-full items-center justify-between gap-3 text-left cursor-pointer"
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
                        <span className="truncate text-xs font-bold text-[#163042]">
                          {log.summary}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5 text-xs">
                        {log.schemaValid ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#0F766E]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Recorded
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-[#CC2336]">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Notice
                          </span>
                        )}
                        <span className="font-mono-num text-[#4A6B82]">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="mt-2.5 space-y-2 border-t border-[#EAF4F7] pt-2.5 text-xs">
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
    </div>
  );
};
