/**
 * Wait-scene state. The scene knows unfinished or finished, never a percentage.
 * finish() may arrive at any moment. Nothing here delays a completed result.
 */

export const WAIT_SCENE_KINDS = [
  'self-free',
  'self-premium',
  'pair-free',
  'pair-premium',
  'additional-reading',
] as const;

export type WaitSceneKind = (typeof WAIT_SCENE_KINDS)[number];

export type WaitScenePhase = 'before' | 'gather' | 'hold' | 'paused' | 'pay' | 'done';

export const WAIT_SCENE_LIGHT_PASS_CAP = 20;
export const WAIT_SCENE_BEAT_MS = 2500;
export const WAIT_SCENE_SLOW_BEAT_MS = 5000;

export const WAIT_SCENE_KIND_INDEX: Record<WaitSceneKind, number> = {
  'self-free': 0,
  'self-premium': 1,
  'pair-free': 2,
  'pair-premium': 3,
  'additional-reading': 4,
};

export function waitSceneKindIndex(kind: WaitSceneKind): number {
  return WAIT_SCENE_KIND_INDEX[kind];
}

/** Completed work never keeps a waiting pose. */
export function resolveWaitScenePhase(input: {
  finished: boolean;
  paused?: boolean;
  pay?: boolean;
  started?: boolean;
}): WaitScenePhase {
  if (input.finished) return 'done';
  if (input.pay) return 'pay';
  if (input.paused) return 'paused';
  if (input.started) return 'hold';
  return 'before';
}

export function canShowFinishedLook(phase: WaitScenePhase): boolean {
  return phase === 'done';
}

export function nextLightPassCount(current: number): number {
  if (current >= WAIT_SCENE_LIGHT_PASS_CAP) return WAIT_SCENE_LIGHT_PASS_CAP;
  return current + 1;
}

export function shouldScheduleAnotherLightPass(count: number): boolean {
  return count < WAIT_SCENE_LIGHT_PASS_CAP;
}

/** Face contour used by the self-free scene. Copied from the approved motion source. */
export const WAIT_SCENE_FACE_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0.4547, 0.0875],
  [0.4482, 0.1004],
  [0.4406, 0.1132],
  [0.4375, 0.1267],
  [0.4289, 0.1388],
  [0.425, 0.1523],
  [0.4189, 0.1649],
  [0.4141, 0.1781],
  [0.4075, 0.1906],
  [0.3998, 0.2028],
  [0.3984, 0.2167],
  [0.3937, 0.23],
  [0.3922, 0.2439],
  [0.3937, 0.2578],
  [0.3927, 0.2717],
  [0.3922, 0.2858],
  [0.3953, 0.2994],
  [0.3987, 0.3129],
  [0.4016, 0.3265],
  [0.4, 0.3404],
  [0.3953, 0.3537],
  [0.3895, 0.3667],
  [0.3816, 0.3794],
  [0.374, 0.3917],
  [0.3649, 0.4037],
  [0.357, 0.4164],
  [0.3489, 0.4284],
  [0.3391, 0.44],
  [0.3312, 0.4526],
  [0.3266, 0.4659],
  [0.3315, 0.4789],
  [0.3448, 0.4881],
  [0.3606, 0.4944],
  [0.3755, 0.5016],
  [0.3835, 0.5137],
  [0.3829, 0.5274],
  [0.3792, 0.5408],
  [0.3808, 0.5543],
  [0.3927, 0.5645],
  [0.3984, 0.5762],
  [0.3937, 0.5894],
  [0.3995, 0.6021],
  [0.4121, 0.6119],
  [0.4188, 0.6248],
  [0.418, 0.6388],
  [0.4156, 0.6525],
];
