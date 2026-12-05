import { ArenaConfig, SimEvent, SimulationState, StrikerState, Vector2 } from './types';

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
  active: boolean;
}

export interface ViewportTransform {
  cssWidth: number;
  cssHeight: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

const MAX_PARTICLES = 128;
const TRAIL_LENGTH = 12;

export class ArenaRenderer {
  private particles: PooledParticle[];
  private particleCursor = 0;
  private trail: TrailPoint[];
  private trailCursor = 0;
  private trailAccum = 0;
  private trauma = 0;
  private goalFlashTimer = 0;
  private goalFlashSide: 1 | 2 | null = null;
  private idleClock = 0;

  private transform: ViewportTransform = {
    cssWidth: 1200,
    cssHeight: 800,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  };
  private staticTableCanvas: HTMLCanvasElement | null = null;
  private staticTableKey = '';

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.3,
      size: 3,
      color: '#FAF7F0',
    }));

    this.trail = Array.from({ length: TRAIL_LENGTH }, () => ({
      x: 0,
      y: 0,
      active: false,
    }));
  }

  public resetEffects(): void {
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      this.particles[i].active = false;
    }
    for (let i = 0; i < TRAIL_LENGTH; i += 1) {
      this.trail[i].active = false;
    }
    this.trauma = 0;
    this.goalFlashTimer = 0;
    this.goalFlashSide = null;
  }

  public computeTransform(
    cssWidth: number,
    cssHeight: number,
    arena: ArenaConfig,
  ): ViewportTransform {
    const isCompact = cssWidth < 680;
    const topReserve = isCompact ? 68 : 88;
    const bottomReserve = isCompact ? 34 : 42;
    const sidePad = isCompact ? 14 : 36;
    const bezelAndPocketX = 32;
    const bezelY = 28;

    const availW = Math.max(200, cssWidth - sidePad * 2);
    const availH = Math.max(160, cssHeight - topReserve - bottomReserve);

    const totalWorldW = arena.width + bezelAndPocketX * 2;
    const totalWorldH = arena.height + bezelY * 2;

    const scale = Math.min(availW / totalWorldW, availH / totalWorldH);
    const drawnArenaW = arena.width * scale;
    const drawnArenaH = arena.height * scale;

    this.transform = {
      cssWidth,
      cssHeight,
      scale,
      offsetX: (cssWidth - drawnArenaW) / 2,
      offsetY: topReserve + (availH - drawnArenaH) / 2,
    };
    return this.transform;
  }

  public screenToWorld(
    clientX: number,
    clientY: number,
    canvasRect: DOMRect,
  ): Vector2 {
    const localX = clientX - canvasRect.left;
    const localY = clientY - canvasRect.top;
    return {
      x: (localX - this.transform.offsetX) / this.transform.scale,
      y: (localY - this.transform.offsetY) / this.transform.scale,
    };
  }

  public ingestEvents(events: SimEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'puck_hit') {
        const count = Math.round(5 + ev.intensity * 10);
        const color = ev.playerId === 1 ? '#60A5FA' : '#F87171';
        this.spawnBurst(ev.x, ev.y, count, 140 + ev.intensity * 320, color, 0.24);
        this.trauma = Math.min(1, this.trauma + ev.intensity * 0.28);
      } else if (ev.type === 'rail_hit') {
        const count = Math.round(3 + ev.intensity * 5);
        this.spawnBurst(ev.x, ev.y, count, 110 + ev.intensity * 180, '#E8E3D9', 0.18);
        this.trauma = Math.min(1, this.trauma + ev.intensity * 0.12);
      } else if (ev.type === 'dash') {
        const color = ev.playerId === 1 ? '#3B82F6' : '#EF4444';
        this.spawnBurst(ev.x, ev.y, 10, 200, color, 0.22);
      } else if (ev.type === 'goal') {
        const color = ev.playerId === 1 ? '#3B82F6' : '#EF4444';
        this.spawnBurst(ev.x, ev.y, 26, 420, color, 0.5);
        this.spawnBurst(ev.x, ev.y, 14, 300, '#F59E0B', 0.45);
        this.trauma = Math.min(1, this.trauma + 0.65);
        this.goalFlashTimer = 0.65;
        this.goalFlashSide = ev.playerId ?? 1;
      } else if (ev.type === 'victory') {
        const color = ev.playerId === 1 ? '#60A5FA' : '#F87171';
        this.spawnBurst(ev.x, ev.y, 32, 480, color, 0.75);
      } else if (ev.type === 'powerup_spawn') {
        const color = ev.powerUpType === 'speed' ? '#34D399' : '#FBBF24';
        this.spawnBurst(ev.x, ev.y, 8, 130, color, 0.28);
      } else if (ev.type === 'powerup_collect') {
        const color = ev.powerUpType === 'speed' ? '#34D399' : '#FBBF24';
        this.spawnBurst(ev.x, ev.y, 18, 280, color, 0.36);
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    maxSpeed: number,
    color: string,
    maxLife: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
      const speed = maxSpeed * (0.35 + Math.random() * 0.65);

      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.maxLife = maxLife * (0.7 + Math.random() * 0.5);
      p.life = p.maxLife;
      p.size = 2.5 + Math.random() * 3.5;
      p.color = color;
    }
  }

  public updateEffects(state: SimulationState, realDt: number): void {
    const dt = Math.min(Math.max(realDt, 0), 0.05);
    this.idleClock += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.goalFlashTimer = Math.max(0, this.goalFlashTimer - dt);

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }

    // Record puck trail at fixed ~60Hz spacing when moving
    const puckSpeed = Math.hypot(state.puck.vx, state.puck.vy);
    if (state.phase === 'playing' && state.goalPauseTimer === 0 && puckSpeed > 90) {
      this.trailAccum += dt;
      if (this.trailAccum >= 0.014) {
        this.trailAccum = 0;
        const tp = this.trail[this.trailCursor];
        tp.active = true;
        tp.x = state.puck.x;
        tp.y = state.puck.y;
        this.trailCursor = (this.trailCursor + 1) % TRAIL_LENGTH;
      }
    } else if (state.goalPauseTimer > 0 || puckSpeed <= 40) {
      for (let i = 0; i < TRAIL_LENGTH; i += 1) {
        this.trail[i].active = false;
      }
    }
  }

  private ensureStaticTable(arena: ArenaConfig): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = `${arena.width}x${arena.height}x${arena.cornerRadius}x${arena.goalHeight}`;
    if (this.staticTableCanvas && this.staticTableKey === key) {
      return this.staticTableCanvas;
    }

    const pad = 40;
    const canvas = document.createElement('canvas');
    canvas.width = arena.width + pad * 2;
    canvas.height = arena.height + pad * 2;
    const offCtx = canvas.getContext('2d');
    if (!offCtx) return null;

    offCtx.translate(pad, pad);
    this.drawTableCabinet(offCtx, arena);
    this.drawStaticPlayfield(offCtx, arena);

    this.staticTableCanvas = canvas;
    this.staticTableKey = key;
    return canvas;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    state: SimulationState,
    cssWidth: number,
    cssHeight: number,
  ): void {
    const { arena } = state;
    const tf = this.computeTransform(cssWidth, cssHeight, arena);

    ctx.save();
    ctx.fillStyle = '#111418';
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    // Screen shake offset using quadratic trauma
    const shakeMag = this.trauma * this.trauma * 12;
    const shakeX = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.translate(tf.offsetX + shakeX, tf.offsetY + shakeY);
    ctx.scale(tf.scale, tf.scale);

    const cachedTable = this.ensureStaticTable(arena);
    if (cachedTable) {
      ctx.drawImage(cachedTable, -40, -40);
    }

    this.drawPlayfieldOverlays(ctx, arena, state);

    // Clip dynamic entities slightly outside goal mouths so puck slips cleanly into pockets
    ctx.save();
    this.traceGoalAwareClipPath(ctx, arena);
    ctx.clip();

    this.drawPuckTrail(ctx, state);
    this.drawPowerUpOrbs(ctx, state);
    this.drawParticles(ctx);

    if (state.goalPauseTimer <= 0 || Math.floor(state.goalPauseTimer * 16) % 2 === 0) {
      this.drawPuck(ctx, state);
    }

    this.drawStriker(ctx, state.p1, state.phase === 'title');
    this.drawStriker(ctx, state.p2, state.phase === 'title');

    ctx.restore();

    // Draw goal posts & top rail lip over entities
    this.drawGoalPosts(ctx, arena);

    ctx.restore();
  }

  private traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private traceGoalAwareClipPath(
    ctx: CanvasRenderingContext2D,
    arena: ArenaConfig,
  ): void {
    const r = arena.cornerRadius;
    const goalTop = (arena.height - arena.goalHeight) / 2;
    const goalBottom = (arena.height + arena.goalHeight) / 2;
    const pocketDepth = 38;

    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(arena.width - r, 0);
    ctx.quadraticCurveTo(arena.width, 0, arena.width, r);
    ctx.lineTo(arena.width, goalTop);
    ctx.lineTo(arena.width + pocketDepth, goalTop);
    ctx.lineTo(arena.width + pocketDepth, goalBottom);
    ctx.lineTo(arena.width, goalBottom);
    ctx.lineTo(arena.width, arena.height - r);
    ctx.quadraticCurveTo(arena.width, arena.height, arena.width - r, arena.height);
    ctx.lineTo(r, arena.height);
    ctx.quadraticCurveTo(0, arena.height, 0, arena.height - r);
    ctx.lineTo(0, goalBottom);
    ctx.lineTo(-pocketDepth, goalBottom);
    ctx.lineTo(-pocketDepth, goalTop);
    ctx.lineTo(0, goalTop);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
  }

  private drawTableCabinet(ctx: CanvasRenderingContext2D, arena: ArenaConfig): void {
    const bezel = 26;
    const outerRadius = arena.cornerRadius + bezel;

    // Drop shadow under tabletop cabinet
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    this.traceRoundedRect(
      ctx,
      -bezel + 2,
      -bezel + 14,
      arena.width + bezel * 2,
      arena.height + bezel * 2,
      outerRadius,
    );
    ctx.fill();
    ctx.restore();

    // Warm oiled walnut outer rail
    const railGrad = ctx.createLinearGradient(0, -bezel, 0, arena.height + bezel);
    railGrad.addColorStop(0, '#3D3129');
    railGrad.addColorStop(0.5, '#2C231D');
    railGrad.addColorStop(1, '#201915');
    ctx.fillStyle = railGrad;
    this.traceRoundedRect(
      ctx,
      -bezel,
      -bezel,
      arena.width + bezel * 2,
      arena.height + bezel * 2,
      outerRadius,
    );
    ctx.fill();

    // Subtle brushed inner metallic trim
    ctx.strokeStyle = 'rgba(232, 227, 217, 0.16)';
    ctx.lineWidth = 2;
    this.traceRoundedRect(
      ctx,
      -bezel + 4,
      -bezel + 4,
      arena.width + (bezel - 4) * 2,
      arena.height + (bezel - 4) * 2,
      outerRadius - 4,
    );
    ctx.stroke();

    // Recessed goal pockets on Left (P1 defended) and Right (P2 defended)
    const goalTop = (arena.height - arena.goalHeight) / 2;
    const pocketW = 28;

    // Left pocket (Cobalt tint)
    ctx.fillStyle = '#0D131D';
    ctx.fillRect(-pocketW, goalTop, pocketW + 2, arena.goalHeight);
    ctx.fillStyle = 'rgba(59, 130, 246, 0.18)';
    ctx.fillRect(-pocketW, goalTop, 8, arena.goalHeight);

    // Right pocket (Vermilion tint)
    ctx.fillStyle = '#180E10';
    ctx.fillRect(arena.width - 2, goalTop, pocketW + 2, arena.goalHeight);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.fillRect(arena.width + pocketW - 8, goalTop, 8, arena.goalHeight);
  }

  private drawStaticPlayfield(
    ctx: CanvasRenderingContext2D,
    arena: ArenaConfig,
  ): void {
    // Matte slate playfield surface
    const surfaceGrad = ctx.createLinearGradient(0, 0, 0, arena.height);
    surfaceGrad.addColorStop(0, '#1B222B');
    surfaceGrad.addColorStop(0.5, '#171D25');
    surfaceGrad.addColorStop(1, '#141A21');
    ctx.fillStyle = surfaceGrad;
    this.traceRoundedRect(ctx, 0, 0, arena.width, arena.height, arena.cornerRadius);
    ctx.fill();

    // Inner rail shadow rim
    ctx.save();
    this.traceRoundedRect(ctx, 0, 0, arena.width, arena.height, arena.cornerRadius);
    ctx.clip();

    // Subtle air-cushion micro-perforation dot matrix
    ctx.fillStyle = 'rgba(232, 227, 217, 0.05)';
    const step = 48;
    for (let x = step; x < arena.width; x += step) {
      for (let y = step; y < arena.height; y += step) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Center dividing line
    const midX = arena.width / 2;
    const midY = arena.height / 2;
    ctx.strokeStyle = 'rgba(232, 227, 217, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(midX, 0);
    ctx.lineTo(midX, arena.height);
    ctx.stroke();

    // Center faceoff circle & inner ring
    ctx.beginPath();
    ctx.arc(midX, midY, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(midX, midY, 28, 0, Math.PI * 2);
    ctx.stroke();

    // Goal creases (Left = Cobalt, Right = Vermilion)
    const goalRadius = arena.goalHeight * 0.62;
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, midY, goalRadius, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.beginPath();
    ctx.arc(arena.width, midY, goalRadius, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();

    ctx.restore();

    // Crisp rink boundary outline
    ctx.strokeStyle = 'rgba(232, 227, 217, 0.2)';
    ctx.lineWidth = 3;
    this.traceRoundedRect(ctx, 0, 0, arena.width, arena.height, arena.cornerRadius);
    ctx.stroke();
  }

  private drawPlayfieldOverlays(
    ctx: CanvasRenderingContext2D,
    arena: ArenaConfig,
    state: SimulationState,
  ): void {
    const midX = arena.width / 2;
    const midY = arena.height / 2;

    if (this.goalFlashTimer > 0 && this.goalFlashSide) {
      ctx.save();
      this.traceRoundedRect(ctx, 0, 0, arena.width, arena.height, arena.cornerRadius);
      ctx.clip();
      const alpha = (this.goalFlashTimer / 0.65) * 0.26;
      const isP1Score = this.goalFlashSide === 1;
      const flashX = isP1Score ? arena.width : 0;
      const grad = ctx.createRadialGradient(flashX, midY, 20, flashX, midY, 360);
      grad.addColorStop(
        0,
        isP1Score ? `rgba(59, 130, 246, ${alpha})` : `rgba(239, 68, 68, ${alpha})`,
      );
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, arena.width, arena.height);
      ctx.restore();
    }

    if (state.phase === 'title') {
      const pulse = 0.5 + 0.5 * Math.sin(this.idleClock * 2.5);
      ctx.strokeStyle = `rgba(245, 158, 11, ${0.1 + pulse * 0.14})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(midX, midY, 36 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawGoalPosts(ctx: CanvasRenderingContext2D, arena: ArenaConfig): void {
    const goalTop = (arena.height - arena.goalHeight) / 2;
    const goalBottom = (arena.height + arena.goalHeight) / 2;

    const posts = [
      { x: 0, y: goalTop, color: '#60A5FA' },
      { x: 0, y: goalBottom, color: '#60A5FA' },
      { x: arena.width, y: goalTop, color: '#F87171' },
      { x: arena.width, y: goalBottom, color: '#F87171' },
    ];

    for (const post of posts) {
      ctx.fillStyle = '#0F1318';
      ctx.beginPath();
      ctx.arc(post.x, post.y, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#E8E3D9';
      ctx.beginPath();
      ctx.arc(post.x, post.y, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = post.color;
      ctx.beginPath();
      ctx.arc(post.x, post.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPuckTrail(ctx: CanvasRenderingContext2D, state: SimulationState): void {
    const speed = Math.hypot(state.puck.vx, state.puck.vy);
    const speedRatio = Math.min(1, speed / 1200);
    if (speedRatio < 0.08) return;

    for (let i = 0; i < TRAIL_LENGTH; i += 1) {
      const idx = (this.trailCursor + i) % TRAIL_LENGTH;
      const tp = this.trail[idx];
      if (!tp.active) continue;
      const ageNorm = (i + 1) / TRAIL_LENGTH;
      ctx.fillStyle = `rgba(245, 158, 11, ${ageNorm * 0.24 * speedRatio})`;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, state.puck.radius * (0.45 + ageNorm * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPuck(ctx: CanvasRenderingContext2D, state: SimulationState): void {
    const { puck } = state;
    const speed = Math.hypot(puck.vx, puck.vy);
    const hotness = Math.min(1, speed / 1300);

    // Table shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.arc(puck.x + 2, puck.y + 4, puck.radius, 0, Math.PI * 2);
    ctx.fill();

    // Outer puck body
    ctx.fillStyle = puck.hitFlash > 0 ? '#FFFFFF' : '#FAF7F0';
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, puck.radius, 0, Math.PI * 2);
    ctx.fill();

    // Machined amber/brass inner groove
    ctx.strokeStyle = hotness > 0.45 ? '#F59E0B' : '#D97706';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, puck.radius - 6, 0, Math.PI * 2);
    ctx.stroke();

    // Center dimple
    ctx.fillStyle = '#1E242D';
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawStriker(
    ctx: CanvasRenderingContext2D,
    striker: StrikerState,
    isTitle: boolean,
  ): void {
    const isP1 = striker.id === 1;
    const baseColor = isP1 ? '#2563EB' : '#DC2626';
    const lightColor = isP1 ? '#60A5FA' : '#F87171';
    const darkColor = isP1 ? '#1E3A8A' : '#7F1D1D';

    ctx.save();
    ctx.translate(striker.x, striker.y);

    // Dash cooldown / ready ring directly around striker (gaze routing)
    if (!isTitle) {
      const cooldownProgress = 1 - Math.min(1, striker.dashCooldown / 0.9);
      ctx.strokeStyle =
        cooldownProgress >= 0.99
          ? isP1
            ? 'rgba(96, 165, 250, 0.38)'
            : 'rgba(248, 113, 113, 0.38)'
          : 'rgba(232, 227, 217, 0.2)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        striker.radius + 7,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * cooldownProgress,
      );
      ctx.stroke();

      // Active power-up arcs around striker
      if (striker.speedBoostTimer > 0) {
        const ratio = Math.min(1, striker.speedBoostTimer / 6.5);
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(
          0,
          0,
          striker.radius + 12,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ratio,
        );
        ctx.stroke();
      }
      if (striker.sizeBoostTimer > 0) {
        const ratio = Math.min(1, striker.sizeBoostTimer / 7.5);
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(
          0,
          0,
          striker.radius + (striker.speedBoostTimer > 0 ? 17 : 12),
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ratio,
        );
        ctx.stroke();
      }
    }

    // Squash & stretch aligned along velocity
    const speed = Math.hypot(striker.vx, striker.vy);
    const angle = speed > 20 ? Math.atan2(striker.vy, striker.vx) : 0;
    ctx.rotate(angle);
    ctx.scale(striker.squashX, striker.squashY);
    ctx.rotate(-angle);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.arc(2, 5, striker.radius, 0, Math.PI * 2);
    ctx.fill();

    // Base chassis
    ctx.fillStyle = striker.hitFlash > 0 ? '#FFFFFF' : baseColor;
    ctx.beginPath();
    ctx.arc(0, 0, striker.radius, 0, Math.PI * 2);
    ctx.fill();

    // Outer bumper ring
    ctx.strokeStyle = striker.dashTimer > 0 ? '#FAF7F0' : lightColor;
    ctx.lineWidth = striker.dashTimer > 0 ? 4 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, striker.radius - 2, 0, Math.PI * 2);
    ctx.stroke();

    // Recessed mallet well
    ctx.fillStyle = darkColor;
    ctx.beginPath();
    ctx.arc(0, 0, striker.radius * 0.56, 0, Math.PI * 2);
    ctx.fill();

    // Tactile top knob
    ctx.fillStyle = striker.hitFlash > 0 ? '#FAF7F0' : lightColor;
    ctx.beginPath();
    ctx.arc(0, -1, striker.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Crisp player tag on cap
    ctx.fillStyle = '#0F1318';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isP1 ? 'P1' : 'P2', 0, -0.5);

    ctx.restore();
  }

  private drawPowerUpOrbs(
    ctx: CanvasRenderingContext2D,
    state: SimulationState,
  ): void {
    for (const orb of state.orbs) {
      const isSpeed = orb.type === 'speed';
      const primary = isSpeed ? '#10B981' : '#F59E0B';
      const highlight = isSpeed ? '#6EE7B7' : '#FDE68A';
      const pulse = 0.5 + 0.5 * Math.sin(orb.age * 5.2);
      const blinkAlpha = orb.ttl < 2.5 ? 0.45 + 0.55 * Math.abs(Math.sin(orb.age * 10)) : 1;

      ctx.save();
      ctx.globalAlpha = blinkAlpha;
      ctx.translate(orb.x, orb.y);

      // Soft pulsing outer ring
      ctx.strokeStyle = isSpeed
        ? `rgba(16, 185, 129, ${0.28 + pulse * 0.28})`
        : `rgba(245, 158, 11, ${0.28 + pulse * 0.28})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, orb.radius + 5 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();

      // Orb shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.arc(1.5, 3.5, orb.radius, 0, Math.PI * 2);
      ctx.fill();

      // Orb body
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = highlight;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, orb.radius - 2, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp geometric emblem inside orb (non-hue-only affordance)
      ctx.strokeStyle = '#0F1318';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (isSpeed) {
        // Double forward speed chevrons
        ctx.beginPath();
        ctx.moveTo(-6, -5);
        ctx.lineTo(-1, 0);
        ctx.lineTo(-6, 5);
        ctx.moveTo(1, -5);
        ctx.lineTo(6, 0);
        ctx.lineTo(1, 5);
        ctx.stroke();
      } else {
        // Expand / size-up plus & outward ticks
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(7, 0);
        ctx.moveTo(0, -7);
        ctx.lineTo(0, 7);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
