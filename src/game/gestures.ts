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

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  tapSlopPx: 10,
  tapMaxMs: 280,
  horizontalStepPx: 18,
  verticalActivatePx: 15,
  softDropStepPx: 18,
  hardDropMinDy: 50,
  hardDropMaxMs: 220,
  hardDropMinVelocity: 0.4,
};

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
