import test from 'node:test';
import assert from 'node:assert/strict';
import { apiClient } from './router';
import { apiLogger } from './logger';

test('REST API creates Zod-validated session and logs request', async () => {
  apiLogger.clear();
  const res = await apiClient.createSession({
    mode: 'classic',
    difficulty: 'normal',
    stage: 1,
  });

  assert.equal(res.ok, true);
  assert.equal(res.status, 201);
  assert.ok(res.data?.sessionId.startsWith('sess-'));

  const logs = apiLogger.getAll();
  assert.equal(logs.length, 1);
  assert.equal(logs[0].path, '/api/v1/sessions');
  assert.equal(logs[0].schemaValid, true);
});

test('REST API rejects invalid score submission with 400 Zod validation failure', async () => {
  const res = await apiClient.submitScore({
    sessionId: 'abc', // too short (min 4)
    playerName: '',
    mode: 'classic',
    difficulty: 'easy',
    score: -10,
    virusesCleared: 0,
    stageReached: 1,
    maxCombo: 0,
    won: false,
  });

  assert.equal(res.ok, false);
  assert.equal(res.status, 400);
  assert.ok(res.error);
});

test('REST API persists and filters leaderboard scores', async () => {
  const initial = await apiClient.getScores('all');
  assert.ok(initial.data?.entries.length);
  const initialScores = initial.data.entries.map(({ score }) => score);
  assert.deepEqual(initialScores, [...initialScores].sort((a, b) => b - a));

  const sess = await apiClient.createSession({ mode: 'timed', difficulty: 'fast', stage: 1 });
  assert.ok(sess.data);

  const saved = await apiClient.submitScore({
    sessionId: sess.data.sessionId,
    playerName: 'Tester',
    mode: 'timed',
    difficulty: 'fast',
    score: 9999,
    virusesCleared: 32,
    stageReached: 1,
    maxCombo: 5,
    won: true,
  });
  assert.equal(saved.ok, true);

  const board = await apiClient.getScores('timed');
  assert.equal(board.ok, true);
  assert.equal(board.data?.entries[0].playerName, 'Tester');
  assert.equal(board.data?.entries[0].score, 9999);
});

test('REST API manages browser-cached Doctor Profile and achievements with Zod contracts', async () => {
  const resetRes = await apiClient.resetProfile();
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.data?.unlockedCount, 0);

  const progRes = await apiClient.recordProfileProgress({
    playerName: 'Dr. Maple',
    gameStarted: true,
    mode: 'classic',
    difficulty: 'fast',
    virusesClearedDelta: 10,
    comboChain: 2,
    turnVirusesCleared: 10,
    stageCompleted: 5,
    score: 2500,
    won: true,
  });
  assert.equal(progRes.ok, true);
  assert.equal(progRes.data?.stats.playerName, 'Dr. Maple');
  assert.ok((progRes.data?.unlockedCount ?? 0) >= 5);
  assert.ok(progRes.data?.achievements.some((a) => a.id === 'combo_10_viruses' && a.unlocked));
  assert.ok(progRes.data?.achievements.some((a) => a.id === 'stage_5_complete' && a.unlocked));

  const getRes = await apiClient.getProfile();
  assert.equal(getRes.ok, true);
  assert.equal(getRes.data?.stats.highestStageCompleted, 5);

  const clearedRes = await apiClient.resetProfile();
  assert.equal(clearedRes.ok, true);
  assert.equal(clearedRes.data?.unlockedCount, 0);
  assert.equal(clearedRes.data?.stats.totalVirusesCleared, 0);
});

test('REST API validates Sprint mode sessions and SPRINT_ESCALATED events', async () => {
  const sess = await apiClient.createSession({ mode: 'sprint', difficulty: 'fast', stage: 1 });
  assert.equal(sess.ok, true);
  assert.equal(sess.data?.mode, 'sprint');

  const ev = await apiClient.recordEvent(sess.data!.sessionId, {
    type: 'SPRINT_ESCALATED',
    score: 640,
    virusesRemaining: 12,
    comboChain: 2,
    stage: 2,
    meta: { dropIntervalMs: 279, surgeIntervalMs: 7380 },
  });
  assert.equal(ev.ok, true);
  assert.equal(ev.data?.accepted, true);
});
