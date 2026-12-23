import {
  GOAL_HEIGHT,
  GROUND_Y,
  JERSEY_PRESETS,
  LEFT_GOAL_LINE_X,
  PITCH_BOTTOM_Y,
  PITCH_TOP_Y,
  RIGHT_GOAL_LINE_X,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import type {
  BallState,
  GameState,
  GraphicsStyle,
  JerseyPreset,
  MatchConfig,
  PlayerState,
  SimEvent,
} from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  shape: 'circle' | 'rect' | 'spark';
  angle: number;
  spin: number;
}

interface TrailPoint {
  x: number;
  y: number;
  heat: number;
}

interface SpriteBank {
  stadium: HTMLImageElement;
  p1: HTMLImageElement;
  p2: HTMLImageElement;
  ball: HTMLImageElement;
  boot: HTMLImageElement;
  goalLeft: HTMLImageElement;
}

function loadImage(src: string): HTMLImageElement {
  const img = new Image();
  img.src = src;
  return img;
}

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private banks: Record<GraphicsStyle, SpriteBank>;
  private particles: Particle[] = [];
  private trail: TrailPoint[] = [];
  private shakeTime = 0;
  private shakeIntensity = 0;
  private goalCheerTimer = 0;
  private animTime = 0;
  private cssW = WORLD_WIDTH;
  private cssH = WORLD_HEIGHT;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;

    this.banks = {
      cartoon: {
        stadium: loadImage('./assets/stadium_bg.jpg'),
        p1: loadImage('./assets/player_p1.png'),
        p2: loadImage('./assets/player_p2.png'),
        ball: loadImage('./assets/ball.png'),
        boot: loadImage('./assets/boot.png'),
        goalLeft: loadImage('./assets/goal_left.png'),
      },
      realistic: {
        stadium: loadImage('./assets/realistic/stadium_bg.jpg'),
        p1: loadImage('./assets/realistic/player_p1.png'),
        p2: loadImage('./assets/realistic/player_p2.png'),
        ball: loadImage('./assets/realistic/ball.png'),
        boot: loadImage('./assets/realistic/boot.png'),
        goalLeft: loadImage('./assets/realistic/goal_left.png'),
      },
    };
  }

  private syncCanvasSize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (this.cssW !== w || this.cssH !== h || this.canvas.width !== Math.round(w * dpr)) {
      this.cssW = w;
      this.cssH = h;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public resetEffects(): void {
    this.particles = [];
    this.trail = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.goalCheerTimer = 0;
  }

  public consumeEvents(events: SimEvent[], config: MatchConfig): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'kick': {
          const isHard = ev.kind !== 'head';
          this.addShake(isHard ? 7.5 : 4, isHard ? 0.14 : 0.08);
          const color =
            ev.kind === 'high' ? '#fbbf24' : ev.kind === 'low' ? '#38bdf8' : '#ffffff';
          this.spawnBurst(ev.x, ev.y, isHard ? 16 : 8, color, 290, 0.34, 'spark');
          break;
        }
        case 'bounce': {
          if (ev.surface === 'crossbar') {
            this.addShake(6, 0.12);
            this.spawnBurst(ev.x, ev.y, 14, '#fef08a', 260, 0.32, 'spark');
          } else if (ev.surface === 'ground' && ev.speed > 160) {
            this.spawnBurst(ev.x, GROUND_Y - 2, 7, '#86efac', 120, 0.36, 'circle', 320);
          } else if (ev.surface === 'wall' && ev.speed > 180) {
            this.spawnBurst(ev.x, ev.y, 6, '#e2e8f0', 130, 0.25, 'circle', 180);
          }
          break;
        }
        case 'jump': {
          this.spawnBurst(ev.x, GROUND_Y - 3, 7, 'rgba(255,255,255,0.82)', 110, 0.3, 'circle', -40);
          break;
        }
        case 'land': {
          this.spawnBurst(ev.x, GROUND_Y - 2, 10, '#bbf7d0', 135, 0.32, 'circle', 260);
          break;
        }
        case 'goal': {
          this.addShake(15, 0.38);
          this.goalCheerTimer = 2.0;
          const jersey =
            ev.scorer === 0
              ? JERSEY_PRESETS[config.p1JerseyIndex]
              : JERSEY_PRESETS[config.p2JerseyIndex];
          const colors = [jersey.primary, jersey.accent, '#ffffff', '#fbbf24'];
          for (let i = 0; i < 72; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 180 + Math.random() * 540;
            this.particles.push({
              x: ev.x,
              y: ev.y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 220,
              life: 0,
              maxLife: 0.9 + Math.random() * 0.95,
              size: 5 + Math.random() * 6,
              color: colors[i % colors.length],
              gravity: 540,
              shape: 'rect',
              angle: Math.random() * Math.PI * 2,
              spin: (Math.random() - 0.5) * 14,
            });
          }
          break;
        }
      }
    }
  }

  private addShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    maxSpeed: number,
    maxLife: number,
    shape: Particle['shape'],
    gravity = 180
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0,
        maxLife: maxLife * (0.65 + Math.random() * 0.5),
        size: shape === 'spark' ? 4.5 + Math.random() * 4.5 : 3.5 + Math.random() * 3.5,
        color,
        gravity,
        shape,
        angle,
        spin: 0,
      });
    }
  }

  public updateEffects(state: GameState, dt: number): void {
    this.animTime += dt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime <= 0) this.shakeIntensity = 0;
    }

    if (this.goalCheerTimer > 0) {
      this.goalCheerTimer = Math.max(0, this.goalCheerTimer - dt);
    }

    if (state.phase === 'playing' || state.phase === 'goal') {
      this.trail.unshift({
        x: state.ball.x,
        y: state.ball.y,
        heat: state.ball.heat,
      });
      if (this.trail.length > 16) this.trail.pop();
    } else if (this.trail.length > 0) {
      this.trail.pop();
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      if (p.y > GROUND_Y && p.shape === 'rect') {
        p.y = GROUND_Y;
        p.vy *= -0.35;
        p.vx *= 0.72;
      }
    }
  }

  public render(state: GameState, config: MatchConfig): void {
    this.syncCanvasSize();
    const ctx = this.ctx;
    const vw = this.cssW;
    const vh = this.cssH;
    const bank = this.banks[config.graphics];
    const isReal = config.graphics === 'realistic';

    // 1. Full-bleed edge-to-edge stadium background (cover scaling, zero black bars!)
    this.drawBackgroundCover(ctx, bank, vw, vh);

    // 2. Tighter framing so big goals, big players, and soaring balls dominate the monitor (no wasted top sky!)
    const isMenu = state.phase === 'menu';
    const focusH = isMenu ? WORLD_HEIGHT : 510;
    const scale = Math.min(vw / WORLD_WIDTH, vh / focusH);
    const offsetX = (vw - WORLD_WIDTH * scale) * 0.5;
    const offsetY = isMenu
      ? vh - WORLD_HEIGHT * scale
      : vh - (GROUND_Y + 62) * scale;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    if (this.shakeTime > 0 && this.shakeIntensity > 0) {
      const decay = Math.min(1, this.shakeTime * 6);
      const ox = (Math.random() * 2 - 1) * this.shakeIntensity * decay;
      const oy = (Math.random() * 2 - 1) * this.shakeIntensity * decay;
      ctx.translate(ox, oy);
    }

    const extraX = Math.max(0, offsetX / scale) + 40;
    const extraBottom = Math.max(0, (vh - (offsetY + WORLD_HEIGHT * scale)) / scale) + 20;
    this.drawPitchLines(ctx, extraX, extraBottom, isReal);

    const p1Jersey = JERSEY_PRESETS[config.p1JerseyIndex];
    const p2Jersey = JERSEY_PRESETS[config.p2JerseyIndex];

    if (state.phase === 'menu') {
      this.drawGoalSprite(ctx, bank, state, 'left', isReal);
      this.drawGoalSprite(ctx, bank, state, 'right', isReal);
      this.drawMenuShowcase(ctx, bank, p1Jersey, p2Jersey, state, isReal);
    } else {
      // Proper Kafa Topu 2 3-layer goal depth order:
      // 1. Back goal cage & net BEHIND players & ball (so entering the goal looks natural!)
      this.drawGoalSprite(ctx, bank, state, 'left', isReal);
      this.drawGoalSprite(ctx, bank, state, 'right', isReal);

      // 2. Shadows + Players + Ball + Trail
      this.drawPlayerShadow(ctx, state.players[0]);
      this.drawPlayerShadow(ctx, state.players[1]);
      this.drawBallShadow(ctx, state.ball);

      this.drawPlayer(ctx, bank, state.players[0], p1Jersey);
      this.drawPlayer(ctx, bank, state.players[1], p2Jersey);

      this.drawBallTrail(ctx, state.ball);
      this.drawBall(ctx, bank, state.ball);
    }

    this.drawParticles(ctx);

    if (state.phase === 'kickoff') {
      this.drawKickoffRing(ctx, state);
    }

    ctx.restore();

    if (this.goalCheerTimer > 1.55) {
      const flashAlpha = ((this.goalCheerTimer - 1.55) / 0.45) * 0.22;
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  private drawBackgroundCover(
    ctx: CanvasRenderingContext2D,
    bank: SpriteBank,
    vw: number,
    vh: number
  ): void {
    const img = bank.stadium;
    if (img.complete && img.naturalWidth > 0) {
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const viewAspect = vw / vh;
      let drawW = vw;
      let drawH = vh;
      let dx = 0;
      let dy = 0;
      if (viewAspect > imgAspect) {
        drawW = vw;
        drawH = vw / imgAspect;
        dy = (vh - drawH) * 0.52;
      } else {
        drawH = vh;
        drawW = vh * imgAspect;
        dx = (vw - drawW) * 0.5;
      }
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, vh);
      sky.addColorStop(0, '#0c4a6e');
      sky.addColorStop(1, '#38bdf8');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, vw, vh);
    }

    if (this.goalCheerTimer > 0) {
      const pulse = 0.08 + 0.06 * Math.sin(this.animTime * 18);
      ctx.fillStyle = `rgba(253, 224, 71, ${pulse * Math.min(1, this.goalCheerTimer)})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  private drawPitchLines(
    ctx: CanvasRenderingContext2D,
    extraX: number,
    extraBottom: number,
    isReal: boolean
  ): void {
    const startX = -extraX;
    const totalW = WORLD_WIDTH + extraX * 2;
    const stripeW = WORLD_WIDTH / 12;
    const firstStripe = Math.floor(startX / stripeW);
    const lastStripe = Math.ceil((WORLD_WIDTH + extraX) / stripeW);

    for (let i = firstStripe; i <= lastStripe; i++) {
      if (isReal) {
        ctx.fillStyle = Math.abs(i) % 2 === 0 ? 'rgba(34, 118, 48, 0.78)' : 'rgba(26, 98, 40, 0.78)';
      } else {
        ctx.fillStyle = Math.abs(i) % 2 === 0 ? '#27a84f' : '#1f9342';
      }
      ctx.fillRect(i * stripeW, PITCH_TOP_Y, stripeW + 1, PITCH_BOTTOM_Y - PITCH_TOP_Y);
    }

    // Smooth ambient occlusion band joining perimeter boards into turf
    const topShade = ctx.createLinearGradient(0, PITCH_TOP_Y - 8, 0, PITCH_TOP_Y + 22);
    topShade.addColorStop(0, 'rgba(15, 23, 42, 0.76)');
    topShade.addColorStop(0.32, 'rgba(15, 23, 42, 0.42)');
    topShade.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(startX, PITCH_TOP_Y - 8, totalW, 30);

    // Lower front dark stage apron stretching cleanly to viewport bottom
    ctx.fillStyle = isReal ? '#0c1f13' : '#153220';
    ctx.fillRect(startX, PITCH_BOTTOM_Y, totalW, 7);
    const apronGrad = ctx.createLinearGradient(0, PITCH_BOTTOM_Y + 7, 0, WORLD_HEIGHT + extraBottom);
    apronGrad.addColorStop(0, isReal ? '#171c22' : '#2a221d');
    apronGrad.addColorStop(1, isReal ? '#0b0e12' : '#16110f');
    ctx.fillStyle = apronGrad;
    ctx.fillRect(startX, PITCH_BOTTOM_Y + 7, totalW, WORLD_HEIGHT - PITCH_BOTTOM_Y + extraBottom);

    // Crisp perspective chalk pitch markings aligned directly to goal uprights
    ctx.save();
    ctx.strokeStyle = isReal ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.84)';
    ctx.lineWidth = isReal ? 3.0 : 3.2;

    const padXTop = LEFT_GOAL_LINE_X;
    const padXBot = LEFT_GOAL_LINE_X;
    const lineTop = PITCH_TOP_Y + 14;
    const lineBot = PITCH_BOTTOM_Y - 12;
    const cx = WORLD_WIDTH / 2;
    const cy = (lineTop + lineBot) / 2;

    ctx.beginPath();
    ctx.moveTo(padXTop, lineTop);
    ctx.lineTo(WORLD_WIDTH - padXTop, lineTop);
    ctx.lineTo(WORLD_WIDTH - (padXBot - 36), lineBot);
    ctx.lineTo(padXBot - 36, lineBot);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, lineTop);
    ctx.lineTo(cx, lineBot);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(cx, cy, 88, 27, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 6, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Penalty boxes
    ctx.beginPath();
    ctx.moveTo(padXTop - 2, lineTop + 14);
    ctx.lineTo(padXTop + 114, lineTop + 14);
    ctx.lineTo(padXBot + 114, lineBot - 14);
    ctx.lineTo(padXBot - 22, lineBot - 14);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(WORLD_WIDTH - padXTop + 2, lineTop + 14);
    ctx.lineTo(WORLD_WIDTH - padXTop - 114, lineTop + 14);
    ctx.lineTo(WORLD_WIDTH - padXBot - 114, lineBot - 14);
    ctx.lineTo(WORLD_WIDTH - padXBot + 22, lineBot - 14);
    ctx.stroke();

    ctx.restore();
  }

  private drawGoalSprite(
    ctx: CanvasRenderingContext2D,
    bank: SpriteBank,
    state: GameState,
    side: 'left' | 'right',
    isReal: boolean
  ): void {
    const isLeft = side === 'left';
    const ripple = state.netRipples[isLeft ? 0 : 1];
    const wobble =
      ripple.timer > 0 ? Math.sin(this.animTime * 34) * ripple.strength * 0.045 : 0;

    const img = bank.goalLeft;
    const goalLineX = isLeft ? LEFT_GOAL_LINE_X : RIGHT_GOAL_LINE_X;

    // Ground contact shadow directly beneath the 3D goal cage
    ctx.save();
    ctx.fillStyle = 'rgba(6, 24, 12, 0.36)';
    ctx.beginPath();
    ctx.ellipse(
      isLeft ? goalLineX - 68 : goalLineX + 68,
      GROUND_Y + 16,
      82,
      11,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      // Match sprite tightly to tall edge-hugging GOAL_HEIGHT (exact kt2_clip.mp4 framing)
      const targetH = GOAL_HEIGHT + 22;
      const aspect = img.naturalWidth / img.naturalHeight;
      const targetW = targetH * aspect;

      const anchorX = isLeft ? goalLineX + 12 : goalLineX - 12;
      const anchorY = GROUND_Y + 20;

      ctx.translate(anchorX, anchorY);
      if (!isLeft) ctx.scale(-1, 1);
      ctx.scale(1 + wobble, 1 - wobble * 0.3);

      const offsetShift = isReal ? 0.89 : 0.84;
      ctx.drawImage(img, -targetW * offsetShift, -targetH, targetW, targetH);
      ctx.restore();
    }
  }

  private drawMenuShowcase(
    ctx: CanvasRenderingContext2D,
    bank: SpriteBank,
    p1Jersey: JerseyPreset,
    p2Jersey: JerseyPreset,
    state: GameState,
    isReal: boolean
  ): void {
    const scrim = ctx.createRadialGradient(WORLD_WIDTH / 2, 370, 90, WORLD_WIDTH / 2, 370, 620);
    scrim.addColorStop(0, 'rgba(15, 23, 42, 0.04)');
    scrim.addColorStop(1, isReal ? 'rgba(2, 6, 18, 0.45)' : 'rgba(7, 20, 43, 0.32)');
    ctx.fillStyle = scrim;
    ctx.fillRect(-100, 0, WORLD_WIDTH + 200, WORLD_HEIGHT);

    const leftX = WORLD_WIDTH * 0.32;
    const rightX = WORLD_WIDTH * 0.68;
    const podiumY = 408;

    const drawPodium = (cx: number, color: string): void => {
      ctx.save();
      const glow = ctx.createRadialGradient(cx, podiumY - 26, 8, cx, podiumY - 26, 130);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, podiumY - 26, 130, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, podiumY + 14, 92, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.ellipse(cx, podiumY, 88, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, podiumY, 76, 15, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.ellipse(cx, podiumY, 54, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawPodium(leftX, p1Jersey.primary);
    drawPodium(rightX, p2Jersey.primary);

    const bob0 = Math.sin(this.animTime * 3.1) * 4;
    const bob1 = Math.sin(this.animTime * 3.1 + 1.5) * 4;

    // Slightly smaller showcase scale multiplier now that base PLAYER_RADIUS is 50
    this.drawPlayer(
      ctx,
      bank,
      {
        ...state.players[0],
        x: leftX,
        y: podiumY - 94 + bob0,
        radius: state.players[0].radius * 1.25,
        kickType: 'none',
        kickAngle: 0.12,
        squash: 0,
        vx: 0,
      },
      p1Jersey
    );
    this.drawPlayer(
      ctx,
      bank,
      {
        ...state.players[1],
        x: rightX,
        y: podiumY - 94 + bob1,
        radius: state.players[1].radius * 1.25,
        kickType: 'none',
        kickAngle: 0.12,
        squash: 0,
        vx: 0,
      },
      p2Jersey
    );

    const ballY = 326 + Math.sin(this.animTime * 2.6) * 10;
    this.drawBall(ctx, bank, {
      ...state.ball,
      x: WORLD_WIDTH / 2,
      y: ballY,
      radius: 34,
      angle: this.animTime * 0.9,
      heat: 0.3,
    });
  }

  private drawPlayerShadow(ctx: CanvasRenderingContext2D, p: PlayerState): void {
    const groundDist = Math.max(0, GROUND_Y - (p.y + p.radius + 22));
    const scale = Math.max(0.32, 1 - groundDist / 420);
    ctx.fillStyle = `rgba(8, 24, 14, ${0.46 * scale})`;
    ctx.beginPath();
    ctx.ellipse(p.x, GROUND_Y + 3, p.radius * 0.9 * scale, 8.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBallShadow(ctx: CanvasRenderingContext2D, ball: BallState): void {
    const groundDist = Math.max(0, GROUND_Y - (ball.y + ball.radius));
    const scale = Math.max(0.26, 1 - groundDist / 480);
    ctx.fillStyle = `rgba(10, 28, 16, ${0.36 * scale})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, GROUND_Y + 4, ball.radius * 0.96 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    bank: SpriteBank,
    p: PlayerState,
    jersey: JerseyPreset
  ): void {
    const dir = p.facing;
    const scaleRatio = p.radius / 54;

    // Solid neck-to-ankle bridge matching KT2 zero-gap layering:
    // Boot centered cleanly beneath the neck/collar opening (zero air gap under back collar!)
    const swingAmount = p.kickType === 'none' ? 0 : Math.min(1, p.kickAngle / 1.45);
    const bootVisualX = p.x + dir * (2 + swingAmount * 14) * scaleRatio;
    const bootVisualY = p.y + (56 - swingAmount * 6) * scaleRatio;

    // 1. Crisp golden/cyan impact smear right in front of the boot toe when kicking
    if (p.kickType !== 'none') {
      ctx.save();
      ctx.strokeStyle =
        p.kickType === 'high' ? 'rgba(251, 191, 36, 0.72)' : 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 10 * scaleRatio;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const startA = dir === 1 ? 0.45 : Math.PI - 0.45;
      const endA = dir === 1 ? -0.85 : Math.PI + 0.85;
      ctx.arc(p.x + dir * 10 * scaleRatio, p.y + 44 * scaleRatio, 46 * scaleRatio, startA, endA, dir === 1);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Solid jersey-colored collar/ankle fill BEHIND the seam so no empty background peeks under the collar!
    ctx.save();
    ctx.translate(p.x, p.y + 40 * scaleRatio);
    ctx.fillStyle = jersey.primary;
    ctx.beginPath();
    ctx.ellipse(-dir * 4 * scaleRatio, 2 * scaleRatio, 30 * scaleRatio, 17 * scaleRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    const neckShade = ctx.createLinearGradient(0, -8 * scaleRatio, 0, 18 * scaleRatio);
    neckShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    neckShade.addColorStop(1, 'rgba(15, 23, 42, 0.58)');
    ctx.fillStyle = neckShade;
    ctx.fill();
    ctx.restore();

    // 3. Oversized chunky boot centered firmly underneath the collar
    ctx.save();
    ctx.translate(bootVisualX, bootVisualY);
    const bootRot = dir === 1 ? -swingAmount * 0.62 : swingAmount * 0.62;
    ctx.rotate(bootRot);
    if (dir === -1) ctx.scale(-1, 1);

    const bootImg = bank.boot;
    const bootW = 92 * scaleRatio;
    const bootH = 60 * scaleRatio;
    if (bootImg.complete && bootImg.naturalWidth > 0) {
      if (p.kickType !== 'none') {
        ctx.shadowColor = p.kickType === 'high' ? '#fbbf24' : '#38bdf8';
        ctx.shadowBlur = 16;
      }
      ctx.drawImage(bootImg, -bootW * 0.45, -bootH * 0.56, bootW, bootH);
    } else {
      ctx.fillStyle = p.kickType !== 'none' ? '#fbbf24' : '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-28, -16, 56, 32, 8);
      ctx.fill();
    }
    ctx.restore();

    // 3. Unclipped head + native painted jersey collar sitting slightly lower OVER the top of the boot
    // (Exact KT2 texture layering — zero gap standing, running, jumping, OR kicking!)
    ctx.save();
    const sx = 1 + p.squash * 0.24;
    const sy = 1 - p.squash * 0.24;
    const lean = (p.vx / 545) * 0.08 + (p.kickType !== 'none' ? -dir * 0.06 : 0);
    ctx.translate(p.x, p.y + 4 * scaleRatio);
    ctx.rotate(lean);
    ctx.scale(sx, sy);

    const headImg = p.id === 0 ? bank.p1 : bank.p2;
    if (headImg.complete && headImg.naturalWidth > 0) {
      const aspect = headImg.naturalWidth / headImg.naturalHeight;
      const drawH = p.radius * 2.52;
      const drawW = drawH * aspect;
      ctx.drawImage(headImg, -drawW * 0.5, -drawH * 0.56, drawW, drawH);
    } else {
      ctx.fillStyle = jersey.primary;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBallTrail(ctx: CanvasRenderingContext2D, ball: BallState): void {
    if (this.trail.length < 2) return;
    for (let i = 1; i < this.trail.length; i++) {
      const pt = this.trail[i];
      if (pt.heat <= 0.14) continue;
      const frac = 1 - i / this.trail.length;
      const alpha = frac * pt.heat * 0.45;
      const r = ball.radius * frac * 0.9;
      ctx.fillStyle =
        pt.heat > 0.65 ? `rgba(251, 191, 36, ${alpha})` : `rgba(56, 189, 248, ${alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawBall(ctx: CanvasRenderingContext2D, bank: SpriteBank, ball: BallState): void {
    ctx.save();
    ctx.translate(ball.x, ball.y);

    if (ball.heat > 0.25) {
      const glow = ctx.createRadialGradient(0, 0, ball.radius * 0.6, 0, 0, ball.radius * 1.68);
      glow.addColorStop(0, `rgba(251, 191, 36, ${ball.heat * 0.52})`);
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius * 1.68, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(ball.angle);

    const img = bank.ball;
    if (img.complete && img.naturalWidth > 0) {
      const d = ball.radius * 2.12;
      ctx.drawImage(img, -d * 0.5, -d * 0.5, d, d);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      const alpha = 1 - t;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;

      if (p.shape === 'rect') {
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else if (p.shape === 'spark') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.45, p.size * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 - t * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawKickoffRing(ctx: CanvasRenderingContext2D, state: GameState): void {
    const label = state.kickoffTimer > 1.0 ? '3' : state.kickoffTimer > 0.5 ? '2' : '1';
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.beginPath();
    ctx.arc(WORLD_WIDTH / 2, 168, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(WORLD_WIDTH / 2, 168, 44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, WORLD_WIDTH / 2, 170);
    ctx.restore();
  }
}
