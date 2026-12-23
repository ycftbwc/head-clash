import {
  ARENA_SEGMENTS,
  BALL_AIR_DRAG,
  BALL_GRAVITY,
  BALL_GROUND_FRICTION,
  BALL_MAGNUS,
  BALL_MAX_SPEED,
  BALL_MAX_SPIN,
  BALL_RADIUS,
  BALL_RESTITUTION_GROUND,
  BALL_RESTITUTION_POST,
  BALL_RESTITUTION_WALL,
  BALL_SPIN_DRAG,
  CEILING_Y,
  FOOT_LENGTH,
  FOOT_OFFSET_Y,
  FOOT_PIVOT_X,
  FOOT_RADIUS,
  GOAL_CELEBRATION_DURATION,
  GOAL_TOP_Y,
  GROUND_Y,
  HEAD_BOUNCE_RESTITUTION,
  HEAD_HIT_EXTRA_IMPULSE,
  HIGH_KICK_ANGLE,
  HIGH_KICK_SPEED,
  KICK_ACTIVE_DURATION,
  KICK_COOLDOWN_DURATION,
  KICKOFF_DURATION,
  LEFT_GOAL_LINE_X,
  LEFT_WALL_X,
  LOW_KICK_ANGLE,
  LOW_KICK_SPEED,
  MATCH_DURATION,
  PLAYER_ACCEL_AIR,
  PLAYER_ACCEL_GROUND,
  PLAYER_COYOTE_TIME,
  PLAYER_FRICTION_GROUND,
  PLAYER_GRAVITY,
  PLAYER_JUMP_BUFFER,
  PLAYER_JUMP_SPEED,
  PLAYER_MAX_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPAWN_OFFSET,
  POST_RADIUS,
  RIGHT_GOAL_LINE_X,
  RIGHT_WALL_X,
  WORLD_WIDTH,
} from './constants';
import type { BallState, GameState, PlayerInput, PlayerState, Vec2 } from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function clampBallSpeed(ball: BallState): void {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) {
    const scale = BALL_MAX_SPEED / speed;
    ball.vx *= scale;
    ball.vy *= scale;
  }
}

export function getPlayerGroundY(): number {
  // Giant head sits directly on top of chunky boot sole on GROUND_Y (exact KT2 silhouette)
  return GROUND_Y - PLAYER_RADIUS - 16;
}

export function getFootPosition(player: PlayerState): Vec2 {
  const pivotX = player.x + player.facing * FOOT_PIVOT_X;
  const pivotY = player.y + FOOT_OFFSET_Y;
  // Tighter swing arc keeps the boot firmly attached right beneath the head even on high kicks
  const reachX = Math.sin(player.kickAngle - 0.12) * (FOOT_LENGTH * 0.72);
  const reachY = Math.cos(player.kickAngle - 0.12) * 12;
  return {
    x: pivotX + player.facing * reachX,
    y: pivotY + reachY,
  };
}

function createPlayer(id: 0 | 1): PlayerState {
  const isLeft = id === 0;
  return {
    id,
    side: isLeft ? 'left' : 'right',
    x: WORLD_WIDTH / 2 + (isLeft ? -PLAYER_SPAWN_OFFSET : PLAYER_SPAWN_OFFSET),
    y: getPlayerGroundY(),
    vx: 0,
    vy: 0,
    radius: PLAYER_RADIUS,
    grounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    kickType: 'none',
    kickTimer: 0,
    kickCooldown: 0,
    kickAngle: 0.12,
    kickHitBall: false,
    expression: 'neutral',
    expressionTimer: 0,
    squash: 0,
    facing: isLeft ? 1 : -1,
  };
}

function createBall(): BallState {
  return {
    x: WORLD_WIDTH / 2,
    y: 250,
    vx: 0,
    vy: 0,
    radius: BALL_RADIUS,
    angle: 0,
    omega: 0,
    lastTouch: -1,
    heat: 0,
  };
}

export function createInitialState(): GameState {
  return {
    phase: 'menu',
    tick: 0,
    timeRemaining: MATCH_DURATION,
    goldenGoal: false,
    kickoffTimer: 0,
    goalTimer: 0,
    lastScorer: -1,
    winner: -1,
    hitstopTimer: 0,
    scores: [0, 0],
    players: [createPlayer(0), createPlayer(1)],
    ball: createBall(),
    netRipples: [
      { side: 'left', strength: 0, yNorm: 0.5, timer: 0 },
      { side: 'right', strength: 0, yNorm: 0.5, timer: 0 },
    ],
    events: [],
  };
}

export function resetPositions(state: GameState, dropBall = true): void {
  const p0 = createPlayer(0);
  const p1 = createPlayer(1);
  state.players[0] = p0;
  state.players[1] = p1;
  state.ball = createBall();
  if (dropBall) {
    // Tiny alternating drift keeps kickoff fair yet lively
    state.ball.y = 260;
    state.ball.vx = 0;
    state.ball.vy = 0;
  }
}

export function startNewMatch(state: GameState): void {
  state.scores = [0, 0];
  state.timeRemaining = MATCH_DURATION;
  state.goldenGoal = false;
  state.lastScorer = -1;
  state.winner = -1;
  state.hitstopTimer = 0;
  state.goalTimer = 0;
  state.kickoffTimer = KICKOFF_DURATION;
  state.phase = 'kickoff';
  state.events = [{ type: 'kickoff' }];
  resetPositions(state, true);
}

function setExpression(player: PlayerState, expr: PlayerState['expression'], duration: number): void {
  player.expression = expr;
  player.expressionTimer = duration;
}

function updatePlayer(player: PlayerState, input: PlayerInput, dt: number, events: GameState['events']): void {
  // Timers
  if (player.expressionTimer > 0) {
    player.expressionTimer -= dt;
    if (player.expressionTimer <= 0) {
      player.expression = 'neutral';
    }
  }
  player.squash *= Math.max(0, 1 - dt * 14);

  if (player.kickCooldown > 0) {
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
  }

  // Horizontal movement
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const accel = player.grounded ? PLAYER_ACCEL_GROUND : PLAYER_ACCEL_AIR;

  if (moveDir !== 0) {
    player.vx += moveDir * accel * dt;
    player.vx = clamp(player.vx, -PLAYER_MAX_SPEED, PLAYER_MAX_SPEED);
  } else if (player.grounded) {
    const decel = PLAYER_FRICTION_GROUND * dt;
    if (Math.abs(player.vx) <= decel) {
      player.vx = 0;
    } else {
      player.vx -= Math.sign(player.vx) * decel;
    }
  } else {
    player.vx *= Math.max(0, 1 - dt * 1.1);
  }

  // Coyote time + jump buffering
  if (player.grounded) {
    player.coyoteTimer = PLAYER_COYOTE_TIME;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.jump) {
    player.jumpBufferTimer = PLAYER_JUMP_BUFFER;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = -PLAYER_JUMP_SPEED;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.squash = -0.26;
    events.push({ type: 'jump', x: player.x, y: player.y + player.radius, playerId: player.id });
  }

  // Kick triggers (Low Kick / High Kick)
  if (player.kickType === 'none' && player.kickCooldown <= 0) {
    if (input.highKick) {
      player.kickType = 'high';
      player.kickTimer = 0;
      player.kickHitBall = false;
      setExpression(player, 'kick', KICK_ACTIVE_DURATION + 0.08);
    } else if (input.lowKick) {
      player.kickType = 'low';
      player.kickTimer = 0;
      player.kickHitBall = false;
      setExpression(player, 'kick', KICK_ACTIVE_DURATION + 0.08);
    }
  }

  // Update kick swing animation angle
  if (player.kickType !== 'none') {
    player.kickTimer += dt;
    const t = clamp(player.kickTimer / KICK_ACTIVE_DURATION, 0, 1);
    const peakAngle = player.kickType === 'high' ? 1.72 : 1.18;
    // Fast snap out, smooth snap back
    const wave = t < 0.45 ? t / 0.45 : 1 - (t - 0.45) / 0.55;
    const eased = Math.sin(wave * Math.PI * 0.5);
    player.kickAngle = 0.12 + eased * peakAngle;

    if (player.kickTimer >= KICK_ACTIVE_DURATION) {
      player.kickType = 'none';
      player.kickCooldown = KICK_COOLDOWN_DURATION;
      player.kickAngle = 0.12;
    }
  } else {
    player.kickAngle += (0.12 - player.kickAngle) * Math.min(1, dt * 16);
  }

  // Gravity & integration
  player.vy += PLAYER_GRAVITY * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Ground collision
  const groundAnchor = getPlayerGroundY();
  if (player.y >= groundAnchor) {
    if (!player.grounded && player.vy > 220) {
      player.squash = Math.min(0.28, player.vy / 2600);
      events.push({ type: 'land', x: player.x, y: GROUND_Y, playerId: player.id });
    }
    player.y = groundAnchor;
    player.vy = 0;
    player.grounded = true;
  }

  // Ceiling clamp
  if (player.y - player.radius < CEILING_Y) {
    player.y = CEILING_Y + player.radius;
    if (player.vy < 0) player.vy = 0;
  }

  // Side walls (players stay inside the pitch between the goal back walls)
  const minX = LEFT_WALL_X + player.radius + 6;
  const maxX = RIGHT_WALL_X - player.radius - 6;
  if (player.x < minX) {
    player.x = minX;
    if (player.vx < 0) player.vx = 0;
  } else if (player.x > maxX) {
    player.x = maxX;
    if (player.vx > 0) player.vx = 0;
  }

  // Keep player head from clipping up through the goal roof inside goal mouth
  if (player.x < LEFT_GOAL_LINE_X - 4 || player.x > RIGHT_GOAL_LINE_X + 4) {
    if (player.y - player.radius < GOAL_TOP_Y + 8) {
      player.y = GOAL_TOP_Y + 8 + player.radius;
      if (player.vy < 0) player.vy = 0;
    }
  }
}

function resolvePlayerVsPlayer(p0: PlayerState, p1: PlayerState): void {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const distSq = dx * dx + dy * dy;
  const minDist = p0.radius + p1.radius - 4;
  if (distSq >= minDist * minDist || distSq < 0.0001) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  p0.x -= nx * overlap * 0.5;
  p0.y -= ny * overlap * 0.5;
  p1.x += nx * overlap * 0.5;
  p1.y += ny * overlap * 0.5;

  // Separate relative velocity softly so players can push and leap over each other
  const rvx = p1.vx - p0.vx;
  const rvy = p1.vy - p0.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal < 0) {
    const j = -0.62 * velAlongNormal;
    p0.vx -= j * nx;
    p0.vy -= j * ny * 0.45;
    p1.vx += j * nx;
    p1.vy += j * ny * 0.45;
  }

  // Clamp back to ground if pushed down
  const groundAnchor = getPlayerGroundY();
  if (p0.y > groundAnchor) {
    p0.y = groundAnchor;
    p0.grounded = true;
    p0.vy = Math.min(0, p0.vy);
  }
  if (p1.y > groundAnchor) {
    p1.y = groundAnchor;
    p1.grounded = true;
    p1.vy = Math.min(0, p1.vy);
  }
}

function resolveBallVsSegment(
  ball: BallState,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  restitution: number,
  events: GameState['events']
): void {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq < 0.0001) return;

  const t = clamp(((ball.x - ax) * abx + (ball.y - ay) * aby) / abLenSq, 0, 1);
  const cx = ax + t * abx;
  const cy = ay + t * aby;

  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const distSq = dx * dx + dy * dy;
  const minDist = ball.radius + POST_RADIUS * 0.7;

  if (distSq >= minDist * minDist || distSq < 0.00001) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  ball.x += nx * overlap;
  ball.y += ny * overlap;

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    const impactSpeed = Math.abs(vn);
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
    // Slight spin kick from angled crossbar deflection
    const vt = -ball.vx * ny + ball.vy * nx;
    ball.omega = clamp(ball.omega + vt * 0.008, -BALL_MAX_SPIN, BALL_MAX_SPIN);

    if (impactSpeed > 120) {
      events.push({ type: 'bounce', x: cx, y: cy, speed: impactSpeed, surface: 'crossbar' });
    }
  }
}

function resolveBallVsPost(ball: BallState, px: number, py: number, events: GameState['events']): void {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const distSq = dx * dx + dy * dy;
  const minDist = ball.radius + POST_RADIUS;
  if (distSq >= minDist * minDist || distSq < 0.00001) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  ball.x += nx * overlap;
  ball.y += ny * overlap;

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + BALL_RESTITUTION_POST) * vn * nx;
    ball.vy -= (1 + BALL_RESTITUTION_POST) * vn * ny;
    ball.omega = clamp(-ny * ball.vx * 0.012, -BALL_MAX_SPIN, BALL_MAX_SPIN);
    if (Math.abs(vn) > 100) {
      events.push({ type: 'bounce', x: px, y: py, speed: Math.abs(vn), surface: 'crossbar' });
    }
  }
}

function resolveBallVsPlayer(state: GameState, player: PlayerState): void {
  const ball = state.ball;
  const events = state.events;

  // 1. Foot / Kick hitbox (check first during active kick for crisp shots)
  const footPos = getFootPosition(player);
  const fdx = ball.x - footPos.x;
  const fdy = ball.y - footPos.y;
  const fDistSq = fdx * fdx + fdy * fdy;
  const fMinDist = ball.radius + FOOT_RADIUS + (player.kickType !== 'none' ? 10 : 0);

  if (fDistSq < fMinDist * fMinDist && fDistSq > 0.0001) {
    const fDist = Math.sqrt(fDistSq);
    const nx = fdx / fDist;
    const ny = fdy / fDist;
    const overlap = fMinDist - fDist;
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    if (player.kickType !== 'none' && !player.kickHitBall) {
      player.kickHitBall = true;
      const isHigh = player.kickType === 'high';
      const baseSpeed = isHigh ? HIGH_KICK_SPEED : LOW_KICK_SPEED;
      const shotAngle = isHigh ? HIGH_KICK_ANGLE : LOW_KICK_ANGLE;

      // Blend player's forward momentum into the kick
      const forwardBoost = Math.max(0, player.vx * player.facing) * 0.42;
      const speed = baseSpeed + forwardBoost;

      ball.vx = player.facing * Math.cos(shotAngle) * speed;
      ball.vy = Math.sin(shotAngle) * speed + player.vy * 0.16;

      // Apply authentic spin: low kick adds slight topspin, high kick adds backspin
      ball.omega = clamp(
        player.facing * (isHigh ? -9.5 : 6.8) + (ball.vy * 0.004 * player.facing),
        -BALL_MAX_SPIN,
        BALL_MAX_SPIN
      );
      ball.lastTouch = player.id;
      ball.heat = 1;

      // Crisp micro-hitstop for powerful shots
      state.hitstopTimer = Math.max(state.hitstopTimer, isHigh ? 0.028 : 0.032);
      setExpression(state.players[player.id === 0 ? 1 : 0], 'shock', 0.35);

      events.push({
        type: 'kick',
        x: footPos.x,
        y: footPos.y,
        power: speed,
        playerId: player.id,
        kind: isHigh ? 'high' : 'low',
      });
      return;
    } else if (player.kickType === 'none') {
      // Passive boot dribble / bump
      const rvx = ball.vx - player.vx;
      const rvy = ball.vy - player.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        ball.vx -= 1.48 * vn * nx;
        ball.vy -= 1.48 * vn * ny;
        ball.vx += player.vx * 0.25;
        ball.lastTouch = player.id;
      }
    }
  }

  // 2. Big-head circle collision — predictable arcade header pop (classic KT2 feel)
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const distSq = dx * dx + dy * dy;
  const minDist = ball.radius + player.radius;

  if (distSq >= minDist * minDist || distSq < 0.0001) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;

  ball.x += nx * overlap;
  ball.y += ny * overlap;

  const rvx = ball.vx - player.vx;
  const rvy = ball.vy - player.vy;
  const vn = rvx * nx + rvy * ny;

  if (vn < 0) {
    const impact = Math.abs(vn);
    ball.vx -= (1 + HEAD_BOUNCE_RESTITUTION) * vn * nx;
    ball.vy -= (1 + HEAD_BOUNCE_RESTITUTION) * vn * ny;

    // Directional lob pop when hitting with the upper half of the head or while jumping
    const headerPower = (player.grounded ? 0.65 : 1.08) * HEAD_HIT_EXTRA_IMPULSE;
    const upwardLift = ny < -0.2 ? -65 : 0;
    ball.vx += nx * headerPower * 0.48 + player.vx * 0.34;
    ball.vy += ny * headerPower * 0.58 + player.vy * 0.28 + upwardLift;

    // Mild spin from grazing contact
    const tangent = -rvx * ny + rvy * nx;
    ball.omega = clamp(ball.omega + tangent * 0.006, -BALL_MAX_SPIN, BALL_MAX_SPIN);

    ball.lastTouch = player.id;
    const isStrongHeader = impact > 260 || !player.grounded;
    if (isStrongHeader) {
      ball.heat = Math.max(ball.heat, Math.min(0.9, impact / 600));
      setExpression(player, 'focus', 0.24);
      events.push({
        type: 'kick',
        x: player.x + nx * player.radius,
        y: player.y + ny * player.radius,
        power: impact + headerPower,
        playerId: player.id,
        kind: 'head',
      });
    }
  }
}

function updateBall(state: GameState, dt: number): void {
  const ball = state.ball;
  const events = state.events;

  // Mild Magnus curve (perpendicular to velocity)
  const magnusAccelX = -ball.omega * ball.vy * BALL_MAGNUS;
  const magnusAccelY = ball.omega * ball.vx * BALL_MAGNUS;

  ball.vx += magnusAccelX * dt;
  ball.vy += (BALL_GRAVITY + magnusAccelY) * dt;

  // Air drag & spin decay
  const dragFactor = Math.max(0, 1 - BALL_AIR_DRAG * dt);
  ball.vx *= dragFactor;
  ball.vy *= dragFactor;
  ball.omega *= Math.max(0, 1 - BALL_SPIN_DRAG * dt);

  // Speed cap
  clampBallSpeed(ball);
  const speed = Math.hypot(ball.vx, ball.vy);

  // Heat fade for trail effect
  ball.heat = Math.max(0, ball.heat - dt * 1.65);
  if (speed > 760) {
    ball.heat = Math.max(ball.heat, Math.min(1, (speed - 680) / 500));
  }

  // Integrate
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.angle += ball.omega * dt;

  // Ground collision
  if (ball.y + ball.radius > GROUND_Y) {
    ball.y = GROUND_Y - ball.radius;
    if (ball.vy > 0) {
      const impact = ball.vy;
      ball.vy = -ball.vy * BALL_RESTITUTION_GROUND;
      if (Math.abs(ball.vy) < 42) ball.vy = 0;

      // Rolling spin coupling
      ball.omega = clamp(ball.vx / ball.radius, -BALL_MAX_SPIN, BALL_MAX_SPIN);
      ball.vx *= BALL_GROUND_FRICTION;

      if (impact > 110) {
        events.push({ type: 'bounce', x: ball.x, y: GROUND_Y, speed: impact, surface: 'ground' });
      }
    }
  }

  // Ceiling collision
  if (ball.y - ball.radius < CEILING_Y) {
    ball.y = CEILING_Y + ball.radius;
    if (ball.vy < 0) {
      const impact = Math.abs(ball.vy);
      ball.vy = -ball.vy * BALL_RESTITUTION_WALL;
      if (impact > 100) {
        events.push({ type: 'bounce', x: ball.x, y: CEILING_Y, speed: impact, surface: 'wall' });
      }
    }
  }

  // Side walls (bouncy closed arena above goal mouth, net back wall inside goal)
  if (ball.x - ball.radius < LEFT_WALL_X) {
    ball.x = LEFT_WALL_X + ball.radius;
    if (ball.vx < 0) {
      const impact = Math.abs(ball.vx);
      const inGoal = ball.y > GOAL_TOP_Y;
      ball.vx = -ball.vx * (inGoal ? 0.42 : BALL_RESTITUTION_WALL);
      if (inGoal) {
        state.netRipples[0] = {
          side: 'left',
          strength: Math.min(1, impact / 650),
          yNorm: clamp((ball.y - GOAL_TOP_Y) / (GROUND_Y - GOAL_TOP_Y), 0, 1),
          timer: 0.6,
        };
      }
      if (impact > 90) {
        events.push({ type: 'bounce', x: LEFT_WALL_X, y: ball.y, speed: impact, surface: 'wall' });
      }
    }
  } else if (ball.x + ball.radius > RIGHT_WALL_X) {
    ball.x = RIGHT_WALL_X - ball.radius;
    if (ball.vx > 0) {
      const impact = Math.abs(ball.vx);
      const inGoal = ball.y > GOAL_TOP_Y;
      ball.vx = -ball.vx * (inGoal ? 0.42 : BALL_RESTITUTION_WALL);
      if (inGoal) {
        state.netRipples[1] = {
          side: 'right',
          strength: Math.min(1, impact / 650),
          yNorm: clamp((ball.y - GOAL_TOP_Y) / (GROUND_Y - GOAL_TOP_Y), 0, 1),
          timer: 0.6,
        };
      }
      if (impact > 90) {
        events.push({ type: 'bounce', x: RIGHT_WALL_X, y: ball.y, speed: impact, surface: 'wall' });
      }
    }
  }

  // Slanted goal roofs
  for (const seg of ARENA_SEGMENTS) {
    resolveBallVsSegment(ball, seg.ax, seg.ay, seg.bx, seg.by, BALL_RESTITUTION_POST, events);
  }

  // Front crossbar rounded lips
  resolveBallVsPost(ball, LEFT_GOAL_LINE_X, GOAL_TOP_Y, events);
  resolveBallVsPost(ball, RIGHT_GOAL_LINE_X, GOAL_TOP_Y, events);
}

function checkGoal(state: GameState): void {
  const ball = state.ball;
  // Whole ball must cross the goal line below the crossbar
  if (ball.y > GOAL_TOP_Y + POST_RADIUS * 0.4) {
    if (ball.x + ball.radius * 0.65 < LEFT_GOAL_LINE_X) {
      triggerGoal(state, 1);
    } else if (ball.x - ball.radius * 0.65 > RIGHT_GOAL_LINE_X) {
      triggerGoal(state, 0);
    }
  }
}

function triggerGoal(state: GameState, scorer: 0 | 1): void {
  state.scores[scorer] += 1;
  state.lastScorer = scorer;
  state.phase = 'goal';
  state.goalTimer = GOAL_CELEBRATION_DURATION;
  state.hitstopTimer = 0.065;

  setExpression(state.players[scorer], 'happy', GOAL_CELEBRATION_DURATION);
  setExpression(state.players[scorer === 0 ? 1 : 0], 'sad', GOAL_CELEBRATION_DURATION);

  state.netRipples[scorer === 0 ? 1 : 0] = {
    side: scorer === 0 ? 'right' : 'left',
    strength: 1,
    yNorm: clamp((state.ball.y - GOAL_TOP_Y) / (GROUND_Y - GOAL_TOP_Y), 0.1, 0.9),
    timer: 1.0,
  };

  state.events.push({ type: 'goal', scorer, x: state.ball.x, y: state.ball.y });
}

export function stepSimulation(
  state: GameState,
  inputs: [PlayerInput, PlayerInput],
  dt: number
): void {
  state.tick += 1;
  state.events = [];

  // Decay net ripples
  for (const ripple of state.netRipples) {
    if (ripple.timer > 0) {
      ripple.timer = Math.max(0, ripple.timer - dt);
      ripple.strength *= Math.max(0, 1 - dt * 3.8);
    }
  }

  // Micro hitstop for juicy impact feel
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  if (state.phase === 'menu' || state.phase === 'ended') {
    return;
  }

  if (state.phase === 'kickoff') {
    state.kickoffTimer -= dt;
    // Allow players to bounce/shuffle slightly on kickoff? Classic KT2 lets them move right on GO!
    if (state.kickoffTimer <= 0) {
      state.phase = 'playing';
      state.kickoffTimer = 0;
    } else {
      // Gently let the ball bob slightly in the air during countdown
      state.ball.y = 250 + Math.sin(state.tick * 0.08) * 10;
      state.ball.angle += dt * 1.4;
      return;
    }
  }

  if (state.phase === 'goal') {
    state.goalTimer -= dt;
    // Keep ball rolling softly inside the net during celebration
    updateBall(state, dt);
    state.players[0].vx *= Math.max(0, 1 - dt * 5);
    state.players[1].vx *= Math.max(0, 1 - dt * 5);

    if (state.goalTimer <= 0) {
      if (state.goldenGoal) {
        const winner: 0 | 1 = state.lastScorer === 1 ? 1 : 0;
        state.phase = 'ended';
        state.winner = winner;
        state.events.push({ type: 'match_end', winner });
      } else {
        resetPositions(state, true);
        state.phase = 'kickoff';
        state.kickoffTimer = KICKOFF_DURATION;
        state.events.push({ type: 'kickoff' });
      }
    }
    return;
  }

  // Active 'playing' phase
  if (!state.goldenGoal) {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.timeRemaining <= 0) {
      if (state.scores[0] !== state.scores[1]) {
        state.phase = 'ended';
        state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
        state.events.push({ type: 'match_end', winner: state.winner });
        return;
      } else {
        state.goldenGoal = true;
        state.events.push({ type: 'golden_goal' });
      }
    }
  }

  // Update players
  updatePlayer(state.players[0], inputs[0], dt, state.events);
  updatePlayer(state.players[1], inputs[1], dt, state.events);
  resolvePlayerVsPlayer(state.players[0], state.players[1]);

  // Sub-step ball for rock-solid collision against fast kicks & slanted roofs
  const subSteps = 2;
  const subDt = dt / subSteps;
  for (let i = 0; i < subSteps; i++) {
    updateBall(state, subDt);
    resolveBallVsPlayer(state, state.players[0]);
    resolveBallVsPlayer(state, state.players[1]);
    clampBallSpeed(state.ball);
    checkGoal(state);
    if (state.phase !== 'playing') break;
  }
}
