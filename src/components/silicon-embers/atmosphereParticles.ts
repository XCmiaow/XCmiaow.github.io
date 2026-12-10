// Shared atmospheric particle pool. This is an artistic flow field, not a gravity simulation.
type Band = 'far' | 'mid' | 'near';
type Field = { x: number; y: number; innerRadius: number; outerRadius: number };
type Flake = {
  x: number;
  y: number;
  band: Band;
  size: number;
  fall: number;
  phase: number;
  spin: number;
  age: number;
  life: number;
  alpha: number;
  variant: number;
};
const TAU = Math.PI * 2;
const LIMIT = 180;
const SIDE = 64;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// Bake irregular crystalline and incandescent sprites once, including the soft-focus halo.
// No per-frame gradients, filters, layout reads or image downloads.
function material(band: Band, variant: number, fire: boolean, heat: number) {
  const sprite = document.createElement('canvas');
  sprite.width = SIDE;
  sprite.height = SIDE;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;
  const center = SIDE / 2;
  const gradient = ctx.createRadialGradient(center - 2, center - 3, 0, center, center, center);
  if (fire) {
    gradient.addColorStop(0, heat > 1 ? '#fff1c4' : heat === 1 ? '#f9a454' : '#b95435');
    gradient.addColorStop(0.16, heat > 1 ? '#f8bf69' : '#c36432');
    gradient.addColorStop(0.43, heat > 0 ? 'rgba(225, 108, 38, 0.24)' : 'rgba(148, 55, 31, 0.15)');
    gradient.addColorStop(1, 'rgba(192, 73, 27, 0)');
  } else {
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    gradient.addColorStop(0.25, 'rgba(246, 251, 255, 0.87)');
    gradient.addColorStop(0.52, 'rgba(181, 203, 221, 0.62)');
    gradient.addColorStop(0.72, 'rgba(93, 128, 153, 0.18)');
    gradient.addColorStop(1, 'rgba(93, 128, 153, 0)');
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SIDE, SIDE);
  const points = fire ? 5 : 7;
  const radius = band === 'near' ? 8 : 12;
  ctx.beginPath();
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * TAU + variant;
    const edge = radius * (0.68 + 0.32 * Math.sin(i * 2.7 + variant * 1.9));
    const x = center + Math.cos(angle) * edge;
    const y = center + Math.sin(angle) * edge;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fire ? (heat > 1 ? '#ffe4a1' : '#c97543') : 'rgba(248, 252, 255, 0.9)';
  ctx.fill();
  if (!fire && band !== 'near') {
    ctx.strokeStyle = 'rgba(100, 136, 163, 0.52)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(center - 5, center + 3);
    ctx.lineTo(center + 4, center - 6);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.stroke();
  }
  return sprite;
}

export function createAtmosphere(context: CanvasRenderingContext2D) {
  const bands: Band[] = ['far', 'mid', 'near'];
  const sprites = bands.map((band) =>
    Array.from({ length: 4 }, (_, variant) => ({
      snow: material(band, variant, false, 0),
      ember: Array.from({ length: 3 }, (_, heat) => material(band, variant, true, heat)),
    })),
  );
  const pool: Flake[] = [];
  let width = 1;
  let height = 1;
  let blend = document.documentElement.dataset.theme === 'dark' ? 1 : 0;
  let elapsed = 0;
  let visibleCount = 0;

  const spawn = (particle: Flake, scattered: boolean) => {
    particle.x = random(0, width);
    particle.y = scattered ? random(0, height) : -random(8, 60);
    particle.age = scattered ? random(0, particle.life * 0.75) : 0;
  };

  const resize = (w: number, h: number) => {
    const sx = w / width;
    const sy = h / height;
    width = w;
    height = h;
    for (const particle of pool) {
      particle.x *= sx;
      particle.y *= sy;
    }
    if (pool.length) return;
    // Interleave bands so reduced budgets preserve depth rather than selecting only distant flakes.
    for (let i = 0; i < LIMIT; i += 1) {
      const z = (i * 37) % 100;
      const band: Band = z < 55 ? 'far' : z < 90 ? 'mid' : 'near';
      const particle: Flake = {
        x: 0,
        y: 0,
        band,
        size: band === 'far' ? random(0.35, 0.8) : band === 'mid' ? random(0.8, 1.6) : random(1.6, 3.5),
        fall: band === 'far' ? random(6, 15) : band === 'mid' ? random(15, 30) : random(30, 55),
        phase: random(0, TAU),
        spin: random(-0.45, 0.45),
        age: 0,
        life: random(6, 20),
        alpha: band === 'far' ? random(0.15, 0.28) : band === 'mid' ? random(0.28, 0.58) : random(0.2, 0.46),
        variant: i % 4,
      };
      spawn(particle, true);
      pool.push(particle);
    }
  };

  const draw = (deltaMs: number, field: Field, dark: boolean, simple: boolean, home: boolean) => {
    const dt = clamp(deltaMs / 1000, 0, 0.04);
    elapsed += dt;
    const target = dark ? 1 : 0;
    blend += clamp(target - blend, -dt / 0.3, dt / 0.3);
    const device = width <= 600 ? 0.55 : width <= 1024 ? 0.75 : 1;
    const desired = Math.min(LIMIT, Math.round(LIMIT * 0.65 * device * (home ? 1 : 0.8) * (simple ? 0.25 : 1)));
    visibleCount = desired;
    context.globalCompositeOperation = 'source-over';
    for (let i = 0; i < desired; i += 1) {
      const p = pool[i];
      if (!p) continue;
      const dx = p.x - field.x;
      const dy = p.y - field.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      // Tangential velocity dominates locally, while the outer field continues to fall.
      const orbit = Math.exp(-Math.pow((distance - field.innerRadius * 1.65) / (field.innerRadius * 0.85), 2));
      const circulation = distance > field.innerRadius * 0.9 ? orbit * 92 : 0;
      const vx = 5.2 + Math.sin(elapsed * 0.58 + p.phase) * 4.5 - (dy / distance) * circulation;
      const vy = p.fall * (1 + blend * 0.35) + (dx / distance) * circulation;
      p.x += vx * dt;
      p.y += vy * dt;
      p.age += dt;
      if (p.y > height + 12 || p.y < -80) spawn(p, false);
      else if (dark && p.age > p.life) {
        spawn(p, true);
        p.age = 0;
      }
      if (p.x < -12) p.x = width + 12;
      else if (p.x > width + 12) p.x = -12;
      // The shared canvas also clips the event horizon to preserve its clean silhouette.
      if (distance < field.innerRadius && p.band !== 'near') continue;
      const edgeFade = Math.min(1, p.age * 2);
      const light = 0.88 + 0.12 * Math.sin(elapsed * 0.7 + p.phase);
      const size = p.size * (p.band === 'near' ? 7 : 4.8);
      const bandIndex = p.band === 'far' ? 0 : p.band === 'mid' ? 1 : 2;
      const sprite = sprites[bandIndex]?.[p.variant];
      if (!sprite) continue;
      const alpha = p.alpha * edgeFade * light * (distance < field.innerRadius ? 0.55 : 1);
      if (blend < 0.999) {
        context.globalAlpha = alpha * (1 - blend);
        // Slowly changing aspect ratio suggests tumbling without a costly transform per flake.
        const stretch = 0.78 + 0.22 * Math.sin(elapsed * p.spin + p.phase);
        context.drawImage(sprite.snow, p.x - size / 2, p.y - size / 2, size * stretch, size);
      }
      if (blend > 0.001) {
        const heat = p.age / p.life < 0.35 ? 2 : p.age / p.life < 0.75 ? 1 : 0;
        const ember = sprite.ember[heat];
        if (!ember) continue;
        const progress = clamp(p.age / p.life, 0, 1);
        context.globalAlpha = alpha * blend * (0.95 - 0.45 * progress) * Math.min(1, (1 - progress) * 5);
        if (p.band === 'mid' && i % 7 === 0) {
          context.strokeStyle = 'rgba(231, 137, 66, 0.38)';
          context.lineWidth = 0.65;
          context.beginPath();
          context.moveTo(p.x - vx * 0.055, p.y - vy * 0.055);
          context.lineTo(p.x, p.y);
          context.stroke();
        }
        context.drawImage(ember, p.x - size * 0.42, p.y - size * 0.48, size * 0.84, size * 0.96);
      }
    }
    context.globalAlpha = 1;
  };

  return { resize, draw, count: () => visibleCount };
}
