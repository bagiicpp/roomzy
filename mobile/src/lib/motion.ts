// The app's springs. Reanimated skips them when the phone asks for reduced motion.
/** Things that land: boards, markers. A small overshoot. */
export const LAND = { duration: 520, dampingRatio: 0.72 };
/** Things that change place or size. No overshoot. */
export const MOVE = { duration: 420, dampingRatio: 1 };
/** Under the finger. */
export const PRESS = { duration: 180, dampingRatio: 1 };
