import test from 'node:test';
import assert from 'node:assert/strict';
import { getComboLevelUpNotes, soundEngine } from './synth';
import { loadPrefs, savePrefs } from '../api/storage';

test('soundEngine toggles sfxMuted immediately and updates track cleanly', () => {
  soundEngine.setMuteState(false, false);
  assert.equal(soundEngine.isSfxMuted(), false);
  assert.equal(soundEngine.isMusicMuted(), false);

  soundEngine.setSfxMuted(true);
  assert.equal(soundEngine.isSfxMuted(), true);
  assert.equal(soundEngine.isMusicMuted(), false);

  // Calling SFX methods while muted is a safe no-op
  soundEngine.playMove();
  soundEngine.playRotate();
  soundEngine.playLock();
  soundEngine.playVirusClear(['red', 'yellow', 'blue'], 2);
  soundEngine.playComboLevelUp(3, 4);

  soundEngine.setSfxMuted(false);
  assert.equal(soundEngine.isSfxMuted(), false);
});

test('getComboLevelUpNotes shifts pitch upward as combo multiplier increases', () => {
  const tier2 = getComboLevelUpNotes(2, 2);
  const tier3 = getComboLevelUpNotes(3, 4);
  const tier4 = getComboLevelUpNotes(4, 8);

  assert.equal(tier2.length, 3);
  assert.equal(tier3.length, 4);
  assert.ok(tier3[0] > tier2[0]);
  assert.ok(tier4[0] > tier3[0]);
  assert.ok(tier4[tier4.length - 1] > tier3[tier3.length - 1]);
});

test('storage preferences default to soft track and persist swipeThresholdPx', () => {
  const initial = loadPrefs();
  assert.equal(initial.musicTrack, 'soft');
  assert.equal(initial.swipeThresholdPx, 18);

  savePrefs({
    musicMuted: false,
    sfxMuted: true,
    musicTrack: 'playful',
    playerName: 'Dr. Oomi',
    swipeThresholdPx: 12,
  });

  const reloaded = loadPrefs();
  assert.equal(reloaded.sfxMuted, true);
  assert.equal(reloaded.musicTrack, 'playful');
  assert.equal(reloaded.swipeThresholdPx, 12);

  savePrefs({
    musicMuted: false,
    sfxMuted: false,
    musicTrack: 'soft',
    playerName: 'Dr. Oomi',
    swipeThresholdPx: 99,
  });
  assert.equal(loadPrefs().swipeThresholdPx, 34);
});
