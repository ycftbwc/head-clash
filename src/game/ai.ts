import {
  BALL_AIR_DRAG,
  BALL_GRAVITY,
  BALL_RESTITUTION_GROUND,
  BALL_RESTITUTION_WALL,
  CEILING_Y,
  GOAL_TOP_Y,
  GROUND_Y,
  LEFT_GOAL_LINE_X,
  LEFT_WALL_X,
  RIGHT_GOAL_LINE_X,
  RIGHT_WALL_X,
  WORLD_WIDTH,
} from './constants';
import type { AIDifficulty, GameState, PlayerInput } from './types';

interface AIParams {
  reactionInterval: number;
  simHorizon: number; // seconds ahead to simulate bounces
  deadzone: number;
  defensiveLineOffset: number;
  jumpTimingSkill: number; // 0..1
  kickSkill: number; // 0..1
  lowShotPunishChance: number; // chance to punish an airborne opponent with low shot
  lobChance: number; // chance to lob a grounded defender
  positionNoise: number;
}

const AI_PRESETS: Record<AIDifficulty, AIParams> = {
  easy: {
    reactionInterval: 0.14,
    simHorizon: 0.35,
    deadzone: 30,
    defensiveLineOffset: 55,
    jumpTimingSkill: 0.48,
    kickSkill: 0.56,
    lowShotPunishChance: 0.25,
    lobChance: 0.35,
    positionNoise: 32,
  },
  medium: {
    reactionInterval: 0.045,
    simHorizon: 0.64,
    deadzone: 14,
    defensiveLineOffset: 44,
    jumpTimingSkill: 0.84,
    kickSkill: 0.88,
    lowShotPunishChance: 0.68,
    lobChance: 0.68,
    positionNoise: 10,
  },
  hard: {
    reactionInterval: 0.018,
    simHorizon: 0.9,
    deadzone: 6,
    defensiveLineOffset: 36,
    jumpTimingSkill: 0.97,
    kickSkill: 0.98,
    lowShotPunishChance: 0.92,
    lobChance: 0.88,
    positionNoise: 2,
  },
};

interface PredictedBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  willEnterRightGoal: boolean;
  entryY: number;
  timeToGoalLine: number;
}

/**
 * Forward-simulates the ball with ground, ceiling, and wall bounces
 * so the AI reads ricochets and high arcs like a real skilled player.
 */
function predictBall(state: GameState, horizon: number): PredictedBall {
  const b = state.ball;
  let x = b.x;
  let y = b.y;
  let vx = b.vx;
  let vy = b.vy;
  const r = b.radius;

  const stepDt = 1 / 60;
  const steps = Math.max(1, Math.round(horizon / stepDt));
  const drag = Math.max(0, 1 - BALL_AIR_DRAG * stepDt);

  let willEnterRightGoal = false;
  let entryY = y;
  let timeToGoalLine = horizon;

  for (let i = 1; i <= steps; i++) {
    vy += BALL_GRAVITY * stepDt;
    vx *= drag;
    vy *= drag;
    x += vx * stepDt;
    y += vy * stepDt;

    if (y + r > GROUND_Y) {
      y = GROUND_Y - r;
      if (vy > 0) vy = -vy * BALL_RESTITUTION_GROUND;
    }
    if (y - r < CEILING_Y) {
      y = CEILING_Y + r;
      if (vy < 0) vy = -vy * BALL_RESTITUTION_WALL;
    }
    if (x - r < LEFT_WALL_X) {
      x = LEFT_WALL_X + r;
      if (vx < 0) vx = -vx * BALL_RESTITUTION_WALL;
    }
    if (x + r > RIGHT_WALL_X) {
      x = RIGHT_WALL_X - r;
      if (vx > 0) vx = -vx * BALL_RESTITUTION_WALL;
    }

    if (!willEnterRightGoal && x + r * 0.4 >= RIGHT_GOAL_LINE_X && vx > 0 && y > GOAL_TOP_Y - 10) {
      willEnterRightGoal = true;
      entryY = y;
      timeToGoalLine = i * stepDt;
      break;
    }
  }

  return { x, y, vx, vy, willEnterRightGoal, entryY, timeToGoalLine };
}

export class AIController {
  private decisionTimer = 0;
  private cachedInput: PlayerInput = {
    left: false,
    right: false,
    jump: false,
    lowKick: false,
    highKick: false,
  };
  private fakeoutTimer = 0;

  public reset(): void {
    this.decisionTimer = 0;
    this.fakeoutTimer = 0;
    this.cachedInput = {
      left: false,
      right: false,
      jump: false,
      lowKick: false,
      highKick: false,
    };
  }

  public compute(state: GameState, difficulty: AIDifficulty, dt: number): PlayerInput {
    const params = AI_PRESETS[difficulty];
    this.decisionTimer -= dt;
    this.fakeoutTimer = Math.max(0, this.fakeoutTimer - dt);

    if (this.decisionTimer > 0) {
      return this.cachedInput;
    }
    this.decisionTimer = params.reactionInterval;

    const ai = state.players[1]; // AI plays on the right, facing left (-1)
    const opp = state.players[0];
    const ball = state.ball;

    const pred = predictBall(state, params.simHorizon);
    const shortPred = predictBall(state, Math.min(0.22, params.simHorizon * 0.42));

    const input: PlayerInput = {
      left: false,
      right: false,
      jump: false,
      lowKick: false,
      highKick: false,
    };

    const ownGoalX = RIGHT_GOAL_LINE_X;
    const minPlayX = LEFT_GOAL_LINE_X + 75;
    const maxPlayX = ownGoalX - params.defensiveLineOffset;

    // Gentle human-like wobble (small on Hard so it feels crisp, larger on Easy)
    const noise = Math.sin(state.tick * 0.085) * params.positionNoise;

    const ballDx = ball.x - ai.x; // negative = ball is in front of AI (to the left)
    const ballDy = ball.y - ai.y;
    const ballOnOurSide = ball.x > WORLD_WIDTH * 0.48;
    const behindBall = ai.x >= ball.x + 8; // AI is properly on the right side of the ball
    const oppAirborne = !opp.grounded && opp.y < GROUND_Y - 125;
    const oppCloseInFront = opp.x < ai.x && ai.x - opp.x < 210;

    // --- 1. POSITIONING STATE MACHINE ---
    let targetX = shortPred.x + 36;

    if (pred.willEnterRightGoal) {
      // High-priority shot defense! Position to intercept cleanly on goal line or meet mid-air
      const interceptX =
        pred.timeToGoalLine < 0.34
          ? maxPlayX
          : Math.min(maxPlayX, Math.max(shortPred.x + 24, ownGoalX - 115));
      targetX = interceptX;
    } else if (!behindBall && ballOnOurSide) {
      // Caught on the wrong side of the ball — quickly recover behind it to prevent own goals!
      targetX = Math.min(maxPlayX, ball.x + 115);
    } else if (ball.x < WORLD_WIDTH * 0.36 && ball.vx < 40) {
      // Ball is deep in opponent's half — hold smart aggressive midfield stance to punish clears
      targetX = Math.min(maxPlayX, Math.max(WORLD_WIDTH * 0.56, pred.x + 185));
    } else if (ballOnOurSide) {
      // Active duel on our side: drive right up behind the ball
      targetX = shortPred.x + 26;
    } else {
      // Loose midfield ball: contest proactively when we can win the race
      const aiDist = Math.abs(ai.x - pred.x);
      const oppDist = Math.abs(opp.x - pred.x);
      if (aiDist <= oppDist + 65) {
        targetX = shortPred.x + 28;
      } else {
        targetX = Math.min(maxPlayX, Math.max(WORLD_WIDTH * 0.58, pred.x + 150));
      }
    }

    targetX = Math.max(minPlayX, Math.min(maxPlayX, targetX + noise));

    const moveDx = targetX - ai.x;
    if (moveDx < -params.deadzone) {
      input.left = true;
    } else if (moveDx > params.deadzone) {
      input.right = true;
    }

    // --- 2. SMART JUMPING (no blind early jumps that get beaten by low shots!) ---
    const pseudoJump = Math.abs(Math.sin(state.tick * 1.13 + ball.x * 0.04));

    // Block incoming high lob heading into our goal
    const lobThreat =
      pred.willEnterRightGoal &&
      pred.entryY < GROUND_Y - 108 &&
      pred.timeToGoalLine < 0.42 &&
      Math.abs(ai.x - pred.x) < 165;

    // Jump to win aerial headers when ball is right above/in front
    const headerOpportunity =
      behindBall &&
      ball.y < ai.y - 34 &&
      ball.y > GOAL_TOP_Y - 130 &&
      Math.abs(ballDx) < 118 &&
      ball.vy > -260; // wait until apex or falling so jump timing feels crisp

    // Leap OVER the ball if trapped right behind opponent's own side to recover faster
    const trappedBehindBall = !behindBall && ballOnOurSide && Math.abs(ballDx) < 76 && ball.y > GROUND_Y - 95;

    if (ai.grounded && (lobThreat || headerOpportunity || trappedBehindBall)) {
      // Avoid jumping if opponent is lining up a low ground skim right in front of us!
      const lowShotDanger = oppCloseInFront && ball.y > GROUND_Y - 82 && ball.vx > 180;
      if (!lowShotDanger && pseudoJump < params.jumpTimingSkill) {
        input.jump = true;
      }
    }

    // --- 3. SMART KICK SELECTION (Low bullet vs High rainbow lob!) ---
    const inKickRange =
      ballDx <= 22 &&
      ballDx >= -104 &&
      Math.abs(ballDy) < 92;

    if (inKickRange && ai.kickCooldown <= 0) {
      const pseudoKick = Math.abs(Math.cos(state.tick * 0.87 + ball.y * 0.05));
      if (pseudoKick < params.kickSkill) {
        const decisionRoll = Math.abs(Math.sin(state.tick * 0.61 + opp.x * 0.02));

        // 1) If opponent jumped early -> punish underneath with a blazing Low Kick!
        if (oppAirborne && decisionRoll < params.lowShotPunishChance) {
          input.lowKick = true;
        }
        // 2) If opponent is grounded right in front of us -> lob over their head with High Kick!
        else if (oppCloseInFront && opp.grounded && decisionRoll < params.lobChance) {
          input.highKick = true;
        }
        // 3) Emergency clear near our own goal line -> High Kick if ball is high, Low Kick bullet if open
        else if (ai.x > ownGoalX - 180 && oppCloseInFront) {
          input.highKick = true;
        }
        // 4) High ball or aerial volley -> High Kick lob toward far top corner
        else if (ball.y < ai.y - 16) {
          input.highKick = true;
        }
        // 5) Default clean strike: fast Low Kick!
        else {
          input.lowKick = true;
        }
      }
    }

    this.cachedInput = input;
    return input;
  }
}
