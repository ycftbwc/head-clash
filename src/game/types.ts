export type GameMode = '1p' | '2p';
export type AIDifficulty = 'easy' | 'medium' | 'hard';
export type GraphicsStyle = 'cartoon' | 'realistic';
export type MatchPhase = 'menu' | 'kickoff' | 'playing' | 'goal' | 'ended';
export type KickType = 'none' | 'low' | 'high';
export type PlayerSide = 'left' | 'right';
export type Expression = 'neutral' | 'focus' | 'kick' | 'happy' | 'shock' | 'sad';

export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  lowKick: boolean;
  highKick: boolean;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerState {
  id: 0 | 1;
  side: PlayerSide;
  x: number;
  y: number; // center of head/body anchor
  vx: number;
  vy: number;
  radius: number; // big-head radius
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  // Kick state
  kickType: KickType;
  kickTimer: number; // active swing elapsed
  kickCooldown: number;
  kickAngle: number; // radians from resting down
  kickHitBall: boolean; // prevent double-impulse in one swing
  // Visual expression
  expression: Expression;
  expressionTimer: number;
  squash: number; // 0 = normal, >0 squash on land, <0 stretch on jump
  facing: 1 | -1;
}

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  omega: number; // spin (rad/s) for Magnus curve
  lastTouch: 0 | 1 | -1;
  heat: number; // 0..1 intensity for trail / glow on hard shots
}

export type SimEvent =
  | { type: 'kick'; x: number; y: number; power: number; playerId: 0 | 1; kind: 'low' | 'high' | 'head' }
  | { type: 'bounce'; x: number; y: number; speed: number; surface: 'ground' | 'wall' | 'crossbar' }
  | { type: 'goal'; scorer: 0 | 1; x: number; y: number }
  | { type: 'jump'; x: number; y: number; playerId: 0 | 1 }
  | { type: 'land'; x: number; y: number; playerId: 0 | 1 }
  | { type: 'kickoff' }
  | { type: 'golden_goal' }
  | { type: 'match_end'; winner: 0 | 1 };

export interface NetRipple {
  side: PlayerSide;
  strength: number;
  yNorm: number; // 0 = top, 1 = bottom
  timer: number;
}

export interface GameState {
  phase: MatchPhase;
  tick: number;
  timeRemaining: number; // seconds, counts down from 90
  goldenGoal: boolean;
  kickoffTimer: number;
  goalTimer: number;
  lastScorer: 0 | 1 | -1;
  winner: 0 | 1 | -1;
  hitstopTimer: number;
  scores: [number, number];
  players: [PlayerState, PlayerState];
  ball: BallState;
  netRipples: [NetRipple, NetRipple];
  events: SimEvent[];
}

export interface JerseyPreset {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  shorts: string;
}

export interface MatchConfig {
  mode: GameMode;
  difficulty: AIDifficulty;
  graphics: GraphicsStyle;
  p1JerseyIndex: number;
  p2JerseyIndex: number;
}
