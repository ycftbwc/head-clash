import type { JerseyPreset, PlayerInput } from './types';

// Logical coordinate space (16:9 widescreen)
export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

// Pitch / arena boundaries — matched to real Kafa Topu 2 (Head Ball 2) 3/4-perspective pitch
export const GROUND_Y = 624; // mid-pitch line where players, boots, and ball physically stand
export const PITCH_TOP_Y = 562; // back chalk edge of the perspective grass carpet
export const PITCH_BOTTOM_Y = 684; // front chalk edge of the perspective grass carpet
export const CEILING_Y = 36;
export const LEFT_WALL_X = 62;
export const RIGHT_WALL_X = WORLD_WIDTH - 62;

// Goal geometry — aligned cleanly to the pitch touchlines & 3D goal sprites
export const GOAL_DEPTH = 106;
export const GOAL_HEIGHT = 236;
export const GOAL_TOP_Y = GROUND_Y - GOAL_HEIGHT; // 388
export const GOAL_ROOF_SLANT_Y = GOAL_TOP_Y - 22;
export const LEFT_GOAL_LINE_X = LEFT_WALL_X + GOAL_DEPTH; // 168
export const RIGHT_GOAL_LINE_X = RIGHT_WALL_X - GOAL_DEPTH; // 1112
export const POST_RADIUS = 10;

// Fixed timestep simulation
export const FIXED_DT = 1 / 120;
export const MAX_FRAME_DT = 0.05;
export const MATCH_DURATION = 90; // seconds
export const KICKOFF_DURATION = 1.5;
export const GOAL_CELEBRATION_DURATION = 1.75;

// Player physics — max-upgraded high-stat Kafa Topu 2 feel (blistering, snappy, athletic)
export const PLAYER_RADIUS = 44;
export const PLAYER_GRAVITY = 2650; // explosive snappy jump arc, zero sluggish float
export const PLAYER_MAX_SPEED = 640; // fast pro-tier sprint speed
export const PLAYER_ACCEL_GROUND = 10200; // instant direction reversal
export const PLAYER_ACCEL_AIR = 5800; // sharp mid-air control
export const PLAYER_FRICTION_GROUND = 8400; // stops on a dime
export const PLAYER_JUMP_SPEED = 960; // high explosive leap
export const PLAYER_COYOTE_TIME = 0.09;
export const PLAYER_JUMP_BUFFER = 0.11;
export const PLAYER_SPAWN_OFFSET = 325;

// Foot / boot hitbox geometry — snug right underneath the head (true KT2 silhouette)
export const FOOT_OFFSET_Y = 34;
export const FOOT_PIVOT_X = 4;
export const FOOT_LENGTH = 50;
export const FOOT_RADIUS = 23;

// Kick tuning — electric rapid-fire Low Kick (ground rocket) vs High Kick (rainbow lob)
export const KICK_ACTIVE_DURATION = 0.15;
export const KICK_COOLDOWN_DURATION = 0.08;
export const LOW_KICK_SPEED = 1210;
export const LOW_KICK_ANGLE = -0.13; // blazing ankle-height skim (~7.5° up)
export const HIGH_KICK_SPEED = 1040;
export const HIGH_KICK_ANGLE = -1.04; // fast dramatic rainbow lob over opponent
export const HEAD_BOUNCE_RESTITUTION = 0.96;
export const HEAD_HIT_EXTRA_IMPULSE = 215;

// Ball physics — lively high-tempo pro match pace
export const BALL_RADIUS = 25;
export const BALL_GRAVITY = 1080;
export const BALL_AIR_DRAG = 0.05;
export const BALL_SPIN_DRAG = 0.42;
export const BALL_MAGNUS = 0.00028; // mild predictable curve
export const BALL_MAX_SPEED = 1520;
export const BALL_MAX_SPIN = 14;
export const BALL_RESTITUTION_GROUND = 0.84;
export const BALL_RESTITUTION_WALL = 0.88;
export const BALL_RESTITUTION_POST = 0.9;
export const BALL_GROUND_FRICTION = 0.988;

// Jersey presets
export const JERSEY_PRESETS: JerseyPreset[] = [
  { name: 'RED', primary: '#e63946', secondary: '#ffffff', accent: '#ffd166', shorts: '#1d3557' },
  { name: 'BLUE', primary: '#2563eb', secondary: '#ffffff', accent: '#38bdf8', shorts: '#0f172a' },
  { name: 'GOLD', primary: '#f59e0b', secondary: '#1e293b', accent: '#fef08a', shorts: '#1e293b' },
  { name: 'GREEN', primary: '#10b981', secondary: '#ffffff', accent: '#a7f3d0', shorts: '#064e3b' },
  { name: 'PURPLE', primary: '#8b5cf6', secondary: '#ffffff', accent: '#f472b6', shorts: '#2e1065' },
  { name: 'TEAL', primary: '#06b6d4', secondary: '#0f172a', accent: '#cffafe', shorts: '#164e63' },
  { name: 'CRIMSON', primary: '#be123c', secondary: '#fde68a', accent: '#fb7185', shorts: '#111827' },
  { name: 'SLATE', primary: '#475569', secondary: '#f8fafc', accent: '#38bdf8', shorts: '#0f172a' },
];

export const EMPTY_INPUT: PlayerInput = {
  left: false,
  right: false,
  jump: false,
  lowKick: false,
  highKick: false,
};

export interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export const ARENA_SEGMENTS: Segment[] = [
  // Left goal slanted top roof (sloped so balls bounce back onto the pitch)
  { ax: LEFT_WALL_X, ay: GOAL_ROOF_SLANT_Y, bx: LEFT_GOAL_LINE_X, by: GOAL_TOP_Y },
  // Right goal slanted top roof
  { ax: RIGHT_GOAL_LINE_X, ay: GOAL_TOP_Y, bx: RIGHT_WALL_X, by: GOAL_ROOF_SLANT_Y },
];
