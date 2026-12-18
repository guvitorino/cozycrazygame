const MAX_SLASHES = 24;
const MAX_SHOCKWAVES = 24;
const MAX_VOLT_CHAINS = 40;
const MAX_PARTICLES = 260;
const MAX_FLOATING_TEXTS = 80;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function buildBoltPoints(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy) || 1;
  const segments = Math.max(4, Math.min(10, Math.round(dist / 24)));
  const nx = -dy / dist;
  const ny = dx / dist;

  const points = [{ x: fromX, y: fromY }];
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    const jitter = (Math.random() - 0.5) * Math.min(26, dist * 0.16);
    points.push({
      x: fromX + dx * t + nx * jitter,
      y: fromY + dy * t + ny * jitter,
    });
  }
  points.push({ x: toX, y: toY });
  return points;
}

/**
 * Gerenciador de efeitos visuais da arena (arcos de golpe, ondas de choque,
 * arcos elétricos, partículas de impacto e textos flutuantes).
 */
export function createEffectsManager() {
  const slashes = [];
  const shockwaves = [];
  const voltChains = [];
  const particles = [];
  const floatingTexts = [];

  function addSlashArc({ x, y, angle = 0, arcRad = Math.PI * 0.6, range = 74, color = '#fde047' } = {}) {
    if (slashes.length >= MAX_SLASHES) slashes.shift();
    slashes.push({
      x,
      y,
      angle,
      arcRad,
      range,
      color,
      age: 0,
      duration: 0.2,
    });
  }

  function addShockwave({ x, y, maxRadius = 115, color = '#fb923c' } = {}) {
    if (shockwaves.length >= MAX_SHOCKWAVES) shockwaves.shift();
    shockwaves.push({
      x,
      y,
      maxRadius,
      color,
      age: 0,
      duration: 0.36,
    });
  }

  function addVoltChain(voltArcs) {
    if (!Array.isArray(voltArcs) || voltArcs.length === 0) return;
    for (const arc of voltArcs) {
      if (!arc) continue;
      if (voltChains.length >= MAX_VOLT_CHAINS) voltChains.shift();
      voltChains.push({
        points: buildBoltPoints(arc.fromX, arc.fromY, arc.toX, arc.toY),
        toX: arc.toX,
        toY: arc.toY,
        age: 0,
        duration: 0.22,
      });
    }
  }

  function addHitParticles({ x, y, color = '#f87171', count = 8 } = {}) {
    const safeCount = Math.max(1, Math.min(24, Math.round(count)));
    for (let i = 0; i < safeCount; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const angle = (Math.PI * 2 * i) / safeCount + (Math.random() - 0.5) * 0.55;
      const speed = 75 + Math.random() * 165;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2.2 + Math.random() * 2.8,
        color,
        age: 0,
        duration: 0.24 + Math.random() * 0.18,
      });
    }
  }

  function addFloatingText({ x, y, text, color = '#ffffff', scale = 1 } = {}) {
    if (text === undefined || text === null || text === '') return;
    if (floatingTexts.length >= MAX_FLOATING_TEXTS) floatingTexts.shift();
    floatingTexts.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y - 14,
      vx: (Math.random() - 0.5) * 24,
      vy: -52,
      text: String(text),
      color,
      scale,
      age: 0,
      duration: 0.68,
    });
  }

  function advanceList(list, dt, onStep) {
    let writeIdx = 0;
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      item.age += dt;
      if (item.age < item.duration) {
        if (onStep) onStep(item, dt);
        list[writeIdx] = item;
        writeIdx += 1;
      }
    }
    list.length = writeIdx;
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    advanceList(slashes, dt);
    advanceList(shockwaves, dt);
    advanceList(voltChains, dt);
    advanceList(particles, dt, (p, stepDt) => {
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      const drag = Math.pow(0.08, stepDt);
      p.vx *= drag;
      p.vy *= drag;
    });
    advanceList(floatingTexts, dt, (t, stepDt) => {
      t.x += t.vx * stepDt;
      t.y += t.vy * stepDt;
      t.vy *= Math.pow(0.45, stepDt);
    });
  }

  function renderShockwaves(ctx) {
    for (const sw of shockwaves) {
      const t = clamp01(sw.age / sw.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const radius = Math.max(8, sw.maxRadius * eased);
      const alpha = 1 - t;

      ctx.save();
      ctx.translate(sw.x, sw.y);

      const grad = ctx.createRadialGradient(0, 0, radius * 0.55, 0, 0, radius);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.14)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(2, 7 * (1 - t));
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.7;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 2.5 * (1 - t));
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  function renderSlashes(ctx) {
    for (const s of slashes) {
      const t = clamp01(s.age / s.duration);
      const alpha = 1 - t * t;
      const start = s.angle - s.arcRad * 0.5;
      const end = s.angle + s.arcRad * 0.5;
      const outerR = s.range * (0.88 + 0.16 * Math.sin(t * Math.PI));
      const innerR = Math.max(14, outerR * (0.48 + 0.24 * t));

      ctx.save();
      ctx.translate(s.x, s.y);

      // Preenchimento translúcido do leque do golpe
      ctx.globalAlpha = alpha * 0.32;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, start, end, false);
      ctx.arc(0, 0, innerR, end, start, true);
      ctx.closePath();
      ctx.fill();

      // Arco externo vibrante
      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = s.color;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(3, 12 * (1 - t * 0.65));
      ctx.beginPath();
      ctx.arc(0, 0, outerR * 0.96, start, end);
      ctx.stroke();

      // Fio branco cortante central
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, 4.5 * (1 - t));
      ctx.beginPath();
      ctx.arc(0, 0, outerR * 0.97, start + s.arcRad * 0.08, end - s.arcRad * 0.08);
      ctx.stroke();

      ctx.restore();
    }
  }

  function renderVoltChains(ctx) {
    for (const vc of voltChains) {
      const t = clamp01(vc.age / vc.duration);
      const alpha = 1 - t;
      const pts = vc.points;
      if (pts.length < 2) continue;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Aura elétrica azul-ciano
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6.5 * (1 - t * 0.4);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();

      // Núcleo branco-elétrico
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();

      // Centelha no alvo atingido
      ctx.fillStyle = '#7dd3fc';
      ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath();
      ctx.arc(vc.toX, vc.toY, 7 * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function renderParticles(ctx) {
    for (const p of particles) {
      const t = clamp01(p.age / p.duration);
      const alpha = 1 - t;
      const r = Math.max(0.8, p.radius * (1 - t * 0.55));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderFloatingTexts(ctx) {
    for (const ft of floatingTexts) {
      const t = clamp01(ft.age / ft.duration);
      const pop = t < 0.16 ? 0.75 + (t / 0.16) * 0.42 : 1.17 - (t - 0.16) * 0.2;
      const alpha = t > 0.65 ? clamp01(1 - (t - 0.65) / 0.35) : 1;
      const fontSize = Math.round(16 * (ft.scale || 1) * pop);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px 'Trebuchet MS', 'Segoe UI', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(10, 8, 20, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function render(ctx) {
    if (!ctx) return;
    renderShockwaves(ctx);
    renderSlashes(ctx);
    renderVoltChains(ctx);
    renderParticles(ctx);
    renderFloatingTexts(ctx);
  }

  function clear() {
    slashes.length = 0;
    shockwaves.length = 0;
    voltChains.length = 0;
    particles.length = 0;
    floatingTexts.length = 0;
  }

  return {
    addSlashArc,
    addShockwave,
    addVoltChain,
    addHitParticles,
    addFloatingText,
    update,
    render,
    clear,
  };
}
