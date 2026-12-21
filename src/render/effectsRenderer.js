import { ARENA_HEIGHT, ARENA_WIDTH, ELEMENT_METADATA, SSJ_ORB_CONFIG } from '../config/contract.js';

const MAX_SLASHES = 24;
const MAX_ENEMY_SLASHES = 32;
const MAX_SHOCKWAVES = 24;
const MAX_VOLT_CHAINS = 40;
const MAX_PARTICLES = 320;
const MAX_FLOATING_TEXTS = 80;

const CDP_SAFE_HEX_MAP = Object.freeze({
  '#f97316': '#fb923c',
  '#ef4444': '#f87171',
  '#d946ef': '#e879f9',
});

const EFFECT_ELEMENT_PALETTE = Object.freeze({
  fire: Object.freeze({
    orbFill: '#fb923c',
    coreFill: '#fef08a',
    trailStart: 'rgba(251, 146, 60, 0.72)',
    trailEnd: 'rgba(234, 88, 12, 0)',
    poolInner: 'rgba(251, 146, 60, 0.42)',
    poolMid: 'rgba(234, 88, 12, 0.28)',
    poolOuter: 'rgba(194, 65, 12, 0)',
    stroke: 'rgba(253, 186, 116, 0.85)',
    spark: '#fde047',
  }),
  ice: Object.freeze({
    orbFill: '#38bdf8',
    coreFill: '#f0f9ff',
    trailStart: 'rgba(56, 189, 248, 0.72)',
    trailEnd: 'rgba(14, 165, 233, 0)',
    poolInner: 'rgba(125, 211, 252, 0.38)',
    poolMid: 'rgba(56, 189, 248, 0.26)',
    poolOuter: 'rgba(14, 165, 233, 0)',
    stroke: 'rgba(186, 230, 253, 0.88)',
    spark: '#e0f2fe',
  }),
  lightning: Object.freeze({
    orbFill: '#facc15',
    coreFill: '#fefce8',
    trailStart: 'rgba(250, 204, 21, 0.76)',
    trailEnd: 'rgba(234, 179, 8, 0)',
    poolInner: 'rgba(253, 224, 71, 0.40)',
    poolMid: 'rgba(250, 204, 21, 0.24)',
    poolOuter: 'rgba(202, 138, 4, 0)',
    stroke: 'rgba(254, 240, 138, 0.9)',
    spark: '#fef9c3',
  }),
  poison: Object.freeze({
    orbFill: '#22c55e',
    coreFill: '#dcfce7',
    trailStart: 'rgba(34, 197, 94, 0.72)',
    trailEnd: 'rgba(22, 163, 74, 0)',
    poolInner: 'rgba(74, 222, 128, 0.40)',
    poolMid: 'rgba(34, 197, 94, 0.26)',
    poolOuter: 'rgba(21, 128, 61, 0)',
    stroke: 'rgba(134, 239, 172, 0.85)',
    spark: '#bbf7d0',
  }),
  physical: Object.freeze({
    orbFill: '#fb7185',
    coreFill: '#fff1f2',
    trailStart: 'rgba(251, 113, 133, 0.7)',
    trailEnd: 'rgba(225, 29, 72, 0)',
    poolInner: 'rgba(251, 113, 133, 0.34)',
    poolMid: 'rgba(225, 29, 72, 0.2)',
    poolOuter: 'rgba(190, 18, 60, 0)',
    stroke: 'rgba(253, 164, 175, 0.85)',
    spark: '#ffe4e6',
  }),
});

function sanitizeFillColor(color) {
  if (typeof color !== 'string') return '#f87171';
  const normalized = color.trim().toLowerCase();
  return CDP_SAFE_HEX_MAP[normalized] || color;
}

function drawPillRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawChamferedRectPath(ctx, x, y, w, h, cut = 5) {
  const c = Math.max(0, Math.min(cut, w * 0.35, h * 0.35));
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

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
  const enemySlashes = [];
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

  function addFloatingText({
    x,
    y,
    text,
    color = '#ffffff',
    scale = 1,
    isHighlight = false,
    duration = 0.68,
  } = {}) {
    if (text === undefined || text === null || text === '') return;
    if (floatingTexts.length >= MAX_FLOATING_TEXTS) floatingTexts.shift();
    const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0.68;
    floatingTexts.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y - 14,
      vx: (Math.random() - 0.5) * 24,
      vy: isHighlight ? -62 : -52,
      text: String(text),
      color,
      scale,
      isHighlight: Boolean(isHighlight),
      age: 0,
      duration: safeDuration,
    });
  }

  function spawnEnemySlashEffect({
    x,
    y,
    angle = 0,
    range = 44,
    element = null,
    tierIndex = 0,
    isBoss = false,
    isAmbush = false,
  } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (enemySlashes.length >= MAX_ENEMY_SLASHES) enemySlashes.shift();

    const elemPal = element && EFFECT_ELEMENT_PALETTE[element] ? EFFECT_ELEMENT_PALETTE[element] : null;
    let color = '#fda4af';
    let coreColor = '#fff1f2';

    if (isAmbush) {
      color = '#f43f5e';
      coreColor = '#ffe4e6';
    } else if (elemPal) {
      color = elemPal.orbFill;
      coreColor = elemPal.coreFill;
    } else if (isBoss) {
      color = '#facc15';
      coreColor = '#fef9c3';
    } else if (tierIndex >= 2) {
      color = '#f87171';
      coreColor = '#fecaca';
    } else if (tierIndex === 1) {
      color = '#fbbf24';
      coreColor = '#fef08a';
    }

    const clawCount = isBoss || isAmbush || tierIndex >= 2 ? 3 : 2;
    const arcRad = isBoss ? Math.PI * 0.72 : isAmbush ? Math.PI * 0.56 : Math.PI * 0.52;
    const duration = isBoss || isAmbush ? 0.22 : 0.18;

    enemySlashes.push({
      x,
      y,
      angle: Number.isFinite(angle) ? angle : 0,
      range: Math.max(24, Number(range) || 44),
      arcRad,
      clawCount,
      color: sanitizeFillColor(color),
      coreColor: sanitizeFillColor(coreColor),
      isAmbush: Boolean(isAmbush),
      age: 0,
      duration,
    });
  }

  function spawnEnemyDeathBurst({
    x,
    y,
    element = null,
    tierIndex = 0,
    isBoss = false,
  } = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const inkCount = isBoss ? 14 : tierIndex >= 2 ? 9 : 6;
    for (let i = 0; i < inkCount; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const angle = (Math.PI * 2 * i) / inkCount + (Math.random() - 0.5) * 0.5;
      const speed = (isBoss ? 120 : 80) + Math.random() * 145;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: (isBoss ? 4.4 : 3.2) + Math.random() * 2.4,
        color: i % 2 === 0 ? '#070508' : '#1c1320',
        age: 0,
        duration: 0.28 + Math.random() * 0.16,
      });
    }

    const elemPal = element && EFFECT_ELEMENT_PALETTE[element] ? EFFECT_ELEMENT_PALETTE[element] : null;
    let primaryColor = '#fda4af';
    let secondaryColor = '#f4ead5';
    if (elemPal) {
      primaryColor = elemPal.orbFill;
      secondaryColor = elemPal.spark;
    } else if (isBoss) {
      primaryColor = '#facc15';
      secondaryColor = '#e879f9';
    } else if (tierIndex >= 2) {
      primaryColor = '#f87171';
      secondaryColor = '#fde047';
    } else if (tierIndex === 1) {
      primaryColor = '#fbbf24';
      secondaryColor = '#fef08a';
    }

    const accentCount = isBoss ? 16 : tierIndex >= 2 ? 10 : 7;
    for (let i = 0; i < accentCount; i += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      const angle = (Math.PI * 2 * i) / accentCount + (Math.random() - 0.5) * 0.65;
      const speed = (isBoss ? 140 : 95) + Math.random() * 165;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2.2 + Math.random() * 2.8,
        color: sanitizeFillColor(i % 2 === 0 ? primaryColor : secondaryColor),
        age: 0,
        duration: 0.24 + Math.random() * 0.18,
      });
    }

    if (isBoss || tierIndex >= 2) {
      addShockwave({
        x,
        y,
        maxRadius: isBoss ? 120 : 62,
        color: sanitizeFillColor(primaryColor),
      });
    }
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
    advanceList(enemySlashes, dt);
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
      ctx.fillStyle = sanitizeFillColor(s.color);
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

  function renderEnemySlashes(ctx) {
    for (const es of enemySlashes) {
      const t = clamp01(es.age / es.duration);
      const alpha = 1 - t * t;
      const baseStart = es.angle - es.arcRad * 0.5;
      const baseEnd = es.angle + es.arcRad * 0.5;
      const sweepScale = 0.88 + 0.16 * Math.sin(t * Math.PI);

      ctx.save();
      ctx.translate(es.x, es.y);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const count = es.clawCount || 2;
      for (let i = 0; i < count; i += 1) {
        const offsetFactor = count === 3 ? (i - 1) * 0.14 : (i - 0.5) * 0.16;
        const r = es.range * (0.86 + offsetFactor) * sweepScale;
        const shift = offsetFactor * 0.28;
        const start = baseStart + shift;
        const end = baseEnd + shift;

        // Contorno de tinta dark-cute
        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = '#070508';
        ctx.lineWidth = Math.max(3, (es.isAmbush ? 8.5 : 7.0) * (1 - t * 0.5));
        ctx.beginPath();
        ctx.arc(0, 0, r, start, end);
        ctx.stroke();

        // Risco colorido do golpe/garra
        ctx.globalAlpha = alpha * 0.94;
        ctx.strokeStyle = es.color;
        ctx.lineWidth = Math.max(2, (es.isAmbush ? 5.2 : 4.2) * (1 - t * 0.55));
        ctx.beginPath();
        ctx.arc(0, 0, r, start, end);
        ctx.stroke();

        // Fio interno afiado
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = es.coreColor;
        ctx.lineWidth = Math.max(1, 1.9 * (1 - t * 0.7));
        ctx.beginPath();
        ctx.arc(0, 0, r, start + es.arcRad * 0.10, end - es.arcRad * 0.10);
        ctx.stroke();
      }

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
      ctx.fillStyle = sanitizeFillColor(p.color);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderFloatingTexts(ctx) {
    for (const ft of floatingTexts) {
      const t = clamp01(ft.age / ft.duration);
      const pop = ft.isHighlight
        ? t < 0.18
          ? 0.8 + (t / 0.18) * 0.52
          : 1.32 - (t - 0.18) * 0.22
        : t < 0.16
          ? 0.75 + (t / 0.16) * 0.42
          : 1.17 - (t - 0.16) * 0.2;
      const alpha = t > 0.65 ? clamp01(1 - (t - 0.65) / 0.35) : 1;
      const fontSize = Math.round(16 * (ft.scale || 1) * pop);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px 'Trebuchet MS', 'Segoe UI', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (ft.isHighlight) {
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 14;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 7;
        ctx.strokeStyle = 'rgba(10, 8, 20, 0.96)';
        ctx.strokeText(ft.text, ft.x, ft.y);

        ctx.shadowBlur = 0;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.strokeText(ft.text, ft.x, ft.y);
      } else {
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(10, 8, 20, 0.92)';
        ctx.strokeText(ft.text, ft.x, ft.y);
      }

      ctx.fillStyle = sanitizeFillColor(ft.color);
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function renderPuddles(ctx, puddles) {
    if (!ctx || !Array.isArray(puddles) || puddles.length === 0) return;

    for (const puddle of puddles) {
      if (!puddle) continue;
      const radius = puddle.radius || 46;
      const duration = puddle.duration || 3.5;
      const age = puddle.age || 0;
      const lifeRatio = clamp01(age / duration);
      const introScale = 0.72 + 0.28 * clamp01(age / 0.16);
      const fadeOut = lifeRatio > 0.72 ? clamp01(1 - (lifeRatio - 0.72) / 0.28) : 1;
      const pulse = 0.5 + 0.5 * Math.sin(age * 6.5 + (puddle.x || 0) * 0.04);
      const elemKey = puddle.element && ELEMENT_METADATA[puddle.element] ? puddle.element : 'physical';
      const pal = EFFECT_ELEMENT_PALETTE[elemKey] || EFFECT_ELEMENT_PALETTE.physical;
      const r = radius * introScale * (0.96 + pulse * 0.05);

      ctx.save();
      ctx.translate(puddle.x, puddle.y);
      ctx.globalAlpha = fadeOut;

      // Poça radial no solo
      const grad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
      grad.addColorStop(0, pal.poolInner);
      grad.addColorStop(0.68, pal.poolMid);
      grad.addColorStop(1, pal.poolOuter);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();

      // Contorno pulsante da poça
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.92, r * 0.69, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bolhas / centelhas internas
      for (let i = 0; i < 4; i += 1) {
        const seed = i * 1.7 + (puddle.x || 0) * 0.03 + (puddle.y || 0) * 0.02;
        const phase = (age * 1.45 + i * 0.26) % 1;
        const bx = Math.cos(seed + age * 0.9) * r * 0.52;
        const by = Math.sin(seed * 1.3) * r * 0.32 - phase * 10;
        const br = 2.1 + Math.sin(phase * Math.PI) * 1.6;
        ctx.globalAlpha = fadeOut * (1 - phase) * 0.9;
        ctx.fillStyle = pal.spark;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function renderProjectiles(ctx, projectiles) {
    if (!ctx || !Array.isArray(projectiles) || projectiles.length === 0) return;

    for (const proj of projectiles) {
      if (!proj) continue;
      const radius = proj.radius || 8;
      const vx = proj.vx || 0;
      const vy = proj.vy || 0;
      const speed = Math.hypot(vx, vy);
      const angle = speed > 0.01 ? Math.atan2(vy, vx) : 0;
      const elemKey = proj.element && ELEMENT_METADATA[proj.element] ? proj.element : 'physical';
      const pal = EFFECT_ELEMENT_PALETTE[elemKey] || EFFECT_ELEMENT_PALETTE.physical;
      const trailLen = Math.max(20, radius * (proj.isBossShot ? 3.2 : 2.8));

      ctx.save();
      ctx.translate(proj.x, proj.y);

      // Rastro direcional
      ctx.save();
      ctx.rotate(angle);
      const trailGrad = ctx.createLinearGradient(0, 0, -trailLen, 0);
      trailGrad.addColorStop(0, pal.trailStart);
      trailGrad.addColorStop(1, pal.trailEnd);
      ctx.fillStyle = trailGrad;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.72);
      ctx.lineTo(-trailLen, 0);
      ctx.lineTo(0, radius * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Halo brilhante
      const glowR = radius * (proj.isBossShot ? 2.4 : 2.05);
      const glowGrad = ctx.createRadialGradient(0, 0, radius * 0.25, 0, 0, glowR);
      glowGrad.addColorStop(0, pal.coreFill);
      glowGrad.addColorStop(0.45, pal.trailStart);
      glowGrad.addColorStop(1, pal.trailEnd);
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Orbe principal
      ctx.fillStyle = pal.orbFill;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Anel de destaque
      ctx.strokeStyle = proj.isBossShot ? '#fef08a' : pal.stroke;
      ctx.lineWidth = proj.isBossShot ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 0.5, 0, Math.PI * 2);
      ctx.stroke();

      // Núcleo luminoso
      ctx.fillStyle = pal.coreFill;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function renderSsjOrb(ctx, orb, player, evilEnergy = 0) {
    if (!ctx || !orb) return;

    const x = orb.x ?? ARENA_WIDTH * 0.5;
    const y = orb.y ?? ARENA_HEIGHT * 0.5;
    const duration = Math.max(0.1, orb.duration || SSJ_ORB_CONFIG.duration || 20);
    const remaining = Math.max(0, orb.remaining ?? duration);
    const age = orb.age ?? 0;
    const ratio = clamp01(remaining / duration);
    const orbR = SSJ_ORB_CONFIG.orbRadius || 20;
    const interactRadius = SSJ_ORB_CONFIG.interactRadius || 76;

    const safeColor = sanitizeFillColor(orb.color || '#facc15');
    const pulse = 0.5 + 0.5 * Math.sin(age * 5.2);
    const bobY = Math.sin(age * 3.1) * 4.5;
    const blinkWarn = remaining <= 5 ? 0.55 + 0.45 * Math.sin(age * 16) : 1;

    // Sombra oval de contato ancorada no solo sob o Orbe SSJ (escala inversa ao bobY, nunca 'rgba(5, 4, 14,')
    const shadowScale = Math.max(0.76, 1 - bobY * 0.028);
    ctx.save();
    ctx.globalAlpha = 0.92 * blinkWarn;
    ctx.fillStyle = 'rgba(7, 5, 8, 0.42)';
    ctx.beginPath();
    ctx.ellipse(
      x,
      y + orbR + 8,
      orbR * 0.92 * shadowScale,
      orbR * 0.34 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y + bobY);

    // Aura pulsante externa
    const outerR = orbR * (2.35 + pulse * 0.35);
    const auraGrad = ctx.createRadialGradient(0, 0, orbR * 0.25, 0, 0, outerR);
    auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    auraGrad.addColorStop(0.35, safeColor);
    auraGrad.addColorStop(1, 'rgba(15, 11, 28, 0)');
    ctx.globalAlpha = 0.65 * blinkWarn;
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Partículas orbitando o orbe
    for (let i = 0; i < 4; i += 1) {
      const a = age * 2.8 + (i * Math.PI) / 2;
      const px = Math.cos(a) * (orbR + 10);
      const py = Math.sin(a) * (orbR + 10) * 0.72;
      ctx.globalAlpha = 0.85 * blinkWarn;
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : safeColor;
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Esfera energética principal
    ctx.globalAlpha = 0.95 * blinkWarn;
    ctx.fillStyle = safeColor;
    ctx.beginPath();
    ctx.arc(0, 0, orbR, 0, Math.PI * 2);
    ctx.fill();

    // Núcleo luminoso interno
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.88 * blinkWarn;
    ctx.beginPath();
    ctx.arc(-orbR * 0.18, -orbR * 0.18, orbR * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Anel de contagem regressiva de 20s
    const ringR = orbR + 7;
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.96 * blinkWarn;
    ctx.strokeStyle = remaining <= 5 ? '#fca5a5' : safeColor;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
    ctx.stroke();

    // Rótulo de tempo restante abaixo do orbe (placa dark-cute com contorno de tinta #070508)
    const secsLabel = `${Math.ceil(remaining)}s`;
    ctx.globalAlpha = 0.98;
    ctx.fillStyle = '#070508';
    drawChamferedRectPath(ctx, -21, ringR + 8, 42, 18, 4);
    ctx.fill();

    ctx.fillStyle = '#110b13';
    drawChamferedRectPath(ctx, -21, ringR + 6, 42, 18, 4);
    ctx.fill();
    ctx.strokeStyle = '#070508';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    ctx.strokeStyle = remaining <= 5 ? '#f87171' : safeColor;
    ctx.lineWidth = 1.3;
    drawChamferedRectPath(ctx, -20, ringR + 7, 40, 16, 3.5);
    ctx.stroke();

    ctx.font = '800 11px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = remaining <= 5 ? '#fca5a5' : '#f4ead5';
    ctx.fillText(secsLabel, 0, ringR + 15.5);

    ctx.restore();

    // Prompt flutuante quando o jogador estiver dentro do raio de interação (sem emoji)
    const dist = player ? Math.hypot((player.x ?? 0) - x, (player.y ?? 0) - y) : Infinity;
    if (dist <= interactRadius) {
      const canAfford = (evilEnergy ?? 0) >= (orb.cost ?? 0);
      const mainPrompt = `[E] Virar ${orb.tierName || 'Super Saiyajin'} (${orb.cost ?? 0} EM)`;
      const subPrompt = canAfford ? '' : 'Energia Maligna insuficiente';

      ctx.save();
      ctx.font = '800 13px "Trebuchet MS", "Segoe UI", sans-serif';
      const mainWidth = ctx.measureText(mainPrompt).width;
      ctx.font = '700 11px "Trebuchet MS", "Segoe UI", sans-serif';
      const subWidth = subPrompt ? ctx.measureText(subPrompt).width : 0;

      const boxW = Math.max(mainWidth, subWidth) + 28;
      const boxH = canAfford ? 34 : 50;
      const clampedX = Math.max(boxW * 0.5 + 12, Math.min(ARENA_WIDTH - boxW * 0.5 - 12, x));
      const boxY = Math.max(16, y + bobY - orbR - 22 - boxH);
      const boxLeft = clampedX - boxW * 0.5;

      // Sombra sólida deslocada dark-cute
      ctx.fillStyle = '#070508';
      drawChamferedRectPath(ctx, boxLeft, boxY + 3, boxW, boxH, 6);
      ctx.fill();

      // Placa obsidiana com contorno de tinta #070508 e filete interno temático
      ctx.fillStyle = '#110b13';
      drawChamferedRectPath(ctx, boxLeft, boxY, boxW, boxH, 6);
      ctx.fill();

      ctx.strokeStyle = '#070508';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.strokeStyle = canAfford ? safeColor : '#f87171';
      ctx.lineWidth = 1.4;
      drawChamferedRectPath(ctx, boxLeft + 1.5, boxY + 1.5, boxW - 3, boxH - 3, 5);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 13px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = canAfford ? '#fde047' : '#fca5a5';
      ctx.fillText(mainPrompt, clampedX, boxY + (canAfford ? boxH * 0.5 : 16));

      if (!canAfford) {
        ctx.font = '700 11px "Trebuchet MS", "Segoe UI", sans-serif';
        ctx.fillStyle = '#e8dcc4';
        ctx.fillText(subPrompt, clampedX, boxY + 35);
      }

      ctx.restore();
    }
  }

  function renderStageTransition(ctx, stageTransition) {
    if (!ctx || !stageTransition) return;

    const duration = Math.max(0.1, stageTransition.duration || 3.0);
    const timer = Math.max(0, stageTransition.timer || 0);
    const progress = clamp01(timer / duration);

    if (stageTransition.type === 'death') {
      // Vinheta radial escura + fade escuro progressivo até ~0.86 aos 3.0s
      const cx = ARENA_WIDTH * 0.5;
      const cy = ARENA_HEIGHT * 0.5;
      const vignetteAlpha = clamp01(progress * 1.15) * 0.72;
      const fadeAlpha = Math.pow(progress, 1.35) * 0.86;

      ctx.save();
      const vigGrad = ctx.createRadialGradient(cx, cy, ARENA_HEIGHT * (0.36 - progress * 0.16), cx, cy, ARENA_WIDTH * 0.65);
      vigGrad.addColorStop(0, 'rgba(8, 6, 16, 0)');
      vigGrad.addColorStop(0.6, `rgba(18, 6, 18, ${(vignetteAlpha * 0.55).toFixed(3)})`);
      vigGrad.addColorStop(1, `rgba(6, 4, 12, ${vignetteAlpha.toFixed(3)})`);
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

      if (fadeAlpha > 0.005) {
        ctx.fillStyle = `rgba(6, 4, 12, ${fadeAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      }
      ctx.restore();
      return;
    }

    if (stageTransition.type === 'stage_clear') {
      const cx = ARENA_WIDTH * 0.5;
      const cy = ARENA_HEIGHT * 0.5;

      ctx.save();

      // 1. Onda de luz dourada expansiva
      const waveProgress = clamp01(progress / 0.65);
      const waveR = 70 + waveProgress * 820;
      const waveAlpha = (1 - waveProgress) * 0.45;
      if (waveAlpha > 0.01) {
        const lightGrad = ctx.createRadialGradient(cx, cy, waveR * 0.25, cx, cy, waveR);
        lightGrad.addColorStop(0, 'rgba(254, 249, 195, 0)');
        lightGrad.addColorStop(0.68, `rgba(250, 204, 21, ${waveAlpha.toFixed(3)})`);
        lightGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = lightGrad;
        ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      }

      // 2. Confetes / partículas douradas caindo sobre a arena
      const confettiColors = ['#fde047', '#facc15', '#fef08a', '#38bdf8', '#a78bfa', '#fb923c'];
      const confettiCount = 48;
      for (let i = 0; i < confettiCount; i += 1) {
        const seedX = ((i * 197 + 53) % 1000) / 1000;
        const speedMult = 0.72 + ((i * 37) % 10) * 0.06;
        const sway = Math.sin(timer * 3.4 + i * 1.1) * 28;
        const px = 40 + seedX * (ARENA_WIDTH - 80) + sway;
        const startY = -((i * 73) % 240) - 20;
        const py = startY + timer * (190 * speedMult);
        if (py < -20 || py > ARENA_HEIGHT + 20) continue;

        const rot = timer * (3.2 + (i % 4)) + i;
        const cw = 7 + (i % 4) * 2;
        const ch = 4 + (i % 3) * 1.5;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.globalAlpha = progress > 0.85 ? clamp01((1 - progress) / 0.15) * 0.92 : 0.92;
        ctx.fillStyle = sanitizeFillColor(confettiColors[i % confettiColors.length]);
        ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
        ctx.restore();
      }

      // 3. Banner central "FASE CONCLUÍDA!"
      const enterT = clamp01(progress / 0.14);
      const bannerScale = 0.82 + 0.18 * (1 - Math.pow(1 - enterT, 3));
      const bannerAlpha = clamp01(progress / 0.1);
      const stageId = stageTransition.stageId ?? 1;
      const stageName = stageTransition.stageName || '';
      const subtitle = `Fase ${stageId}/10${stageName ? ` — ${stageName}` : ''}`;

      ctx.save();
      ctx.translate(cx, cy - 16);
      ctx.scale(bannerScale, bannerScale);
      ctx.globalAlpha = bannerAlpha;

      ctx.font = '700 18px "Trebuchet MS", "Segoe UI", sans-serif';
      const subW = ctx.measureText(subtitle).width;
      const bannerW = Math.max(430, subW + 80);
      const bannerH = 108;

      ctx.fillStyle = 'rgba(15, 11, 28, 0.88)';
      drawPillRectPath(ctx, -bannerW * 0.5, -bannerH * 0.5, bannerW, bannerH, 18);
      ctx.fill();

      ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '900 36px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.strokeStyle = 'rgba(15, 11, 28, 0.95)';
      ctx.lineWidth = 6;
      ctx.strokeText('FASE CONCLUÍDA!', 0, -14);
      ctx.fillStyle = '#fde047';
      ctx.fillText('FASE CONCLUÍDA!', 0, -14);

      ctx.font = '700 18px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(subtitle, 0, 24);

      ctx.restore();
      ctx.restore();
    }
  }

  function render(ctx) {
    if (!ctx) return;
    renderShockwaves(ctx);
    renderSlashes(ctx);
    renderEnemySlashes(ctx);
    renderVoltChains(ctx);
    renderParticles(ctx);
    renderFloatingTexts(ctx);
  }

  function clear() {
    slashes.length = 0;
    enemySlashes.length = 0;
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
    spawnEnemySlashEffect,
    spawnEnemyDeathBurst,
    update,
    render,
    renderPuddles,
    renderProjectiles,
    renderSsjOrb,
    renderStageTransition,
    clear,
  };
}
