export type GestureAction = 'left' | 'right' | 'softDrop' | 'hardDrop';

export interface GestureConfig {
  tapSlopPx: number;
  tapMaxMs: number;
  horizontalStepPx: number;
  verticalActivatePx: number;
  softDropStepPx: number;
  hardDropMinDy: number;
  hardDropMaxMs: number;
  hardDropMinVelocity: number;
}

export const MIN_SWIPE_THRESHOLD_PX = 10;
export const MAX_SWIPE_THRESHOLD_PX = 34;
export const DEFAULT_SWIPE_THRESHOLD_PX = 18;

export const SWIPE_SENSITIVITY_PRESETS = [
  { id: 'high', label: 'High', thresholdPx: 12 },
  { id: 'balanced', label: 'Balanced', thresholdPx: 18 },
  { id: 'steady', label: 'Steady', thresholdPx: 26 },
] as const;

export function clampSwipeThresholdPx(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SWIPE_THRESHOLD_PX;
  return Math.round(
    Math.min(MAX_SWIPE_THRESHOLD_PX, Math.max(MIN_SWIPE_THRESHOLD_PX, value))
  );
}

export function createGestureConfig(
  swipeThresholdPx: number = DEFAULT_SWIPE_THRESHOLD_PX
): GestureConfig {
  const stepPx = clampSwipeThresholdPx(swipeThresholdPx);
  return {
    tapSlopPx: Math.min(14, Math.max(8, Math.round(stepPx * 0.55))),
    tapMaxMs: 280,
    horizontalStepPx: stepPx,
    verticalActivatePx: Math.max(10, Math.round(stepPx * (15 / 18))),
    softDropStepPx: stepPx,
    hardDropMinDy: Math.max(36, Math.round(stepPx * (50 / 18))),
    hardDropMaxMs: 220,
    hardDropMinVelocity: 0.4,
  };
}

export const DEFAULT_GESTURE_CONFIG: GestureConfig = createGestureConfig(
  DEFAULT_SWIPE_THRESHOLD_PX
);

export interface GestureSession {
  id: number;
  source: 'pointer' | 'touch';
  startX: number;
  startY: number;
  lastStepX: number;
  lastStepY: number;
  startTime: number;
  maxDist: number;
  horizontalSteps: number;
  verticalActivated: boolean;
  didHardDrop: boolean;
}

export function createGestureSession(
  id: number,
  source: 'pointer' | 'touch',
  x: number,
  y: number,
  nowMs: number
): GestureSession {
  return {
    id,
    source,
    startX: x,
    startY: y,
    lastStepX: x,
    lastStepY: y,
    startTime: nowMs,
    maxDist: 0,
    horizontalSteps: 0,
    verticalActivated: false,
    didHardDrop: false,
  };
}

export function updateGestureSession(
  session: GestureSession,
  x: number,
  y: number,
  nowMs: number,
  config: GestureConfig = DEFAULT_GESTURE_CONFIG
): { session: GestureSession; actions: GestureAction[] } {
  if (session.didHardDrop) {
    return { session, actions: [] };
  }

  const actions: GestureAction[] = [];
  const totalDx = x - session.startX;
  const totalDy = y - session.startY;
  const maxDist = Math.max(session.maxDist, Math.hypot(totalDx, totalDy));

  let { lastStepX, lastStepY, horizontalSteps } = session;
  let verticalActivated: boolean = session.verticalActivated;
  let didHardDrop: boolean = false;
  let steppedHorizontallyThisFrame = false;

  while (x - lastStepX >= config.horizontalStepPx) {
    actions.push('right');
    lastStepX += config.horizontalStepPx;
    horizontalSteps++;
    steppedHorizontallyThisFrame = true;
  }

  while (lastStepX - x >= config.horizontalStepPx) {
    actions.push('left');
    lastStepX -= config.horizontalStepPx;
    horizontalSteps++;
    steppedHorizontallyThisFrame = true;
  }

  // Prevent slight vertical drift during horizontal sliding from triggering accidental drops
  if (steppedHorizontallyThisFrame && !verticalActivated) {
    lastStepY = y;
  }

  const elapsed = Math.max(1, nowMs - session.startTime);
  const velocityY = totalDy / elapsed;

  if (
    !verticalActivated &&
    horizontalSteps <= 1 &&
    totalDy >= config.hardDropMinDy &&
    elapsed <= config.hardDropMaxMs &&
    velocityY >= config.hardDropMinVelocity &&
    totalDy > Math.abs(totalDx) * 1.35
  ) {
    actions.push('hardDrop');
    didHardDrop = true;
    return {
      session: {
        ...session,
        lastStepX,
        lastStepY,
        maxDist,
        horizontalSteps,
        verticalActivated,
        didHardDrop,
      },
      actions,
    };
  }

  if (!verticalActivated) {
    const dySinceAnchor = y - lastStepY;
    if (
      dySinceAnchor >= config.verticalActivatePx &&
      dySinceAnchor > Math.abs(x - lastStepX) * 0.8
    ) {
      verticalActivated = true;
      actions.push('softDrop');
      lastStepY = y;
    }
  } else {
    while (y - lastStepY >= config.softDropStepPx) {
      actions.push('softDrop');
      lastStepY += config.softDropStepPx;
    }
  }

  return {
    session: {
      ...session,
      lastStepX,
      lastStepY,
      maxDist,
      horizontalSteps,
      verticalActivated,
      didHardDrop,
    },
    actions,
  };
}

export function finishGestureSession(
  session: GestureSession,
  nowMs: number,
  config: GestureConfig = DEFAULT_GESTURE_CONFIG
): 'rotate' | 'none' {
  const elapsed = nowMs - session.startTime;
  if (
    !session.didHardDrop &&
    session.horizontalSteps === 0 &&
    !session.verticalActivated &&
    session.maxDist <= config.tapSlopPx &&
    elapsed <= config.tapMaxMs
  ) {
    return 'rotate';
  }
  return 'none';
}
