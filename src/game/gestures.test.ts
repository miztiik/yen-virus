import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGestureSession,
  finishGestureSession,
  updateGestureSession,
} from './gestures';

test('quick tap within slop rotates capsule', () => {
  let g = createGestureSession(1, 'touch', 150, 300, 1000);
  const move = updateGestureSession(g, 154, 303, 1060);
  assert.deepEqual(move.actions, []);
  g = move.session;
  assert.equal(finishGestureSession(g, 1110), 'rotate');
});

test('continuous horizontal swipe steps columns smoothly without accidental drop', () => {
  let g = createGestureSession(1, 'pointer', 200, 300, 1000);
  // Slide 45px right with slight 10px downward drift
  const step1 = updateGestureSession(g, 245, 310, 1080);
  assert.deepEqual(step1.actions, ['right', 'right']);
  g = step1.session;

  // Slide back left 45px
  const step2 = updateGestureSession(g, 200, 312, 1160);
  assert.deepEqual(step2.actions, ['left', 'left']);
  g = step2.session;

  // Lift should not rotate after swiping
  assert.equal(finishGestureSession(g, 1200), 'none');
});

test('slow downward drag soft-drops row by row and fast downward flick hard-drops', () => {
  // Slow drag -> softDrop steps
  let slow = createGestureSession(2, 'touch', 120, 200, 2000);
  const d1 = updateGestureSession(slow, 122, 218, 2260);
  assert.deepEqual(d1.actions, ['softDrop']);
  slow = d1.session;
  const d2 = updateGestureSession(slow, 123, 242, 2360);
  assert.deepEqual(d2.actions, ['softDrop']);
  assert.equal(finishGestureSession(d2.session, 2400), 'none');

  // Fast downward flick -> single hardDrop
  const fast = createGestureSession(3, 'touch', 120, 200, 3000);
  const flick = updateGestureSession(fast, 125, 270, 3100);
  assert.deepEqual(flick.actions, ['hardDrop']);
  // Subsequent moves in the same flick are ignored
  const afterFlick = updateGestureSession(flick.session, 126, 330, 3150);
  assert.deepEqual(afterFlick.actions, []);
  assert.equal(finishGestureSession(afterFlick.session, 3170), 'none');
});
