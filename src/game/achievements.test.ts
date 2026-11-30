import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyProfileProgress,
  createDefaultProfileStats,
  getDoctorRankTitle,
} from './achievements';

test('unlocks First Prescription, Chain Reaction, and Ten-Germ Sweep milestones from combo progress', () => {
  let stats = createDefaultProfileStats('Dr. Ada', '2026-11-24T12:00:00.000Z');

  // Clear 4 viruses on initial chain
  const step1 = applyProfileProgress(
    stats,
    {
      gameStarted: true,
      mode: 'classic',
      difficulty: 'normal',
      virusesClearedDelta: 4,
      comboChain: 1,
      turnVirusesCleared: 4,
      score: 500,
    },
    '2026-11-24T12:01:00.000Z'
  );
  stats = step1.stats;
  assert.deepEqual(
    step1.newlyUnlocked.map((a) => a.id),
    ['first_cure']
  );

  // Continue combo cascade clearing 6 more viruses (10 viruses in one combo!)
  const step2 = applyProfileProgress(
    stats,
    {
      virusesClearedDelta: 6,
      comboChain: 3,
      turnVirusesCleared: 10,
      score: 2100,
    },
    '2026-11-24T12:02:00.000Z'
  );
  stats = step2.stats;
  assert.deepEqual(
    step2.newlyUnlocked.map((a) => a.id),
    ['combo_spark', 'combo_10_viruses']
  );

  const sweep = step2.achievements.find((a) => a.id === 'combo_10_viruses');
  assert.equal(sweep?.unlocked, true);
  assert.equal(sweep?.progress, 10);
  assert.equal(stats.bestComboViruses, 10);
});

test('unlocks Complete level 5, All-Around Intern, and Rapid Response milestones', () => {
  let stats = createDefaultProfileStats('Dr. Pip', '2026-11-24T12:00:00.000Z');

  // Play all 4 modes
  for (const mode of ['classic', 'timed', 'infinite', 'puzzle'] as const) {
    stats = applyProfileProgress(stats, { gameStarted: true, mode, difficulty: 'normal' }).stats;
  }
  // Complete stage 5 on Fast speed
  const winRes = applyProfileProgress(stats, {
    mode: 'classic',
    difficulty: 'fast',
    stageCompleted: 5,
    score: 4800,
    won: true,
  });

  const unlockedIds = winRes.achievements.filter((a) => a.unlocked).map((a) => a.id);
  assert.ok(unlockedIds.includes('stage_5_complete'));
  assert.ok(unlockedIds.includes('mode_explorer'));
  assert.ok(unlockedIds.includes('speed_specialist'));
  assert.equal(getDoctorRankTitle(3), 'Resident Doctor');
  assert.equal(getDoctorRankTitle(8), 'Grand Clinic Director');
});
