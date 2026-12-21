import {
  ELEMENT_METADATA,
  ENEMY_HIT_RECOIL_DURATION,
  ENEMY_SPAWN_ANIM_DURATION,
  FLANKER_AI_CONFIG,
  SSJ_TIERS,
  getMonsterPartPath,
} from '../config/contract.js';
import { getImage } from '../engine/assets.js';

const COLOR_HEX_MAP = Object.freeze({
  blue: '#3b82f6',
  dark: '#4b5563',
  green: '#22c55e',
  red: '#dc2626',
  white: '#e2e8f0',
  yellow: '#eab308',
});

const ELEMENT_RENDER_PALETTE = Object.freeze({
  fire: Object.freeze({
    fillSafe: '#fb923c',
    coreSafe: '#fde047',
    ringRgba: 'rgba(251, 146, 60, 0.88)',
    glowInner: 'rgba(251, 146, 60, 0.34)',
    glowOuter: 'rgba(234, 88, 12, 0)',
    pillBg: 'rgba(67, 20, 7, 0.90)',
    pillBorder: 'rgba(251, 146, 60, 0.92)',
  }),
  ice: Object.freeze({
    fillSafe: '#38bdf8',
    coreSafe: '#e0f2fe',
    ringRgba: 'rgba(125, 211, 252, 0.88)',
    glowInner: 'rgba(56, 189, 248, 0.32)',
    glowOuter: 'rgba(14, 165, 233, 0)',
    pillBg: 'rgba(8, 47, 73, 0.90)',
    pillBorder: 'rgba(125, 211, 252, 0.92)',
  }),
  lightning: Object.freeze({
    fillSafe: '#facc15',
    coreSafe: '#fef9c3',
    ringRgba: 'rgba(253, 224, 71, 0.90)',
    glowInner: 'rgba(250, 204, 21, 0.34)',
    glowOuter: 'rgba(234, 179, 8, 0)',
    pillBg: 'rgba(66, 32, 6, 0.90)',
    pillBorder: 'rgba(253, 224, 71, 0.92)',
  }),
  poison: Object.freeze({
    fillSafe: '#22c55e',
    coreSafe: '#bbf7d0',
    ringRgba: 'rgba(74, 222, 128, 0.88)',
    glowInner: 'rgba(34, 197, 94, 0.32)',
    glowOuter: 'rgba(22, 163, 74, 0)',
    pillBg: 'rgba(5, 46, 22, 0.90)',
    pillBorder: 'rgba(74, 222, 128, 0.92)',
  }),
});

const COLOR_DARK_MAP = Object.freeze({
  blue: '#1d4ed8',
  dark: '#1f2937',
  green: '#15803d',
  red: '#b91c1c',
  white: '#94a3b8',
  yellow: '#a16207',
});

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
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

function drawBossTelegraph(ctx, x, y, bossState) {
  if (!bossState || bossState.phase !== 'windup') return;
  const slamRadius = bossState.slamRadius || 155;
  const duration = bossState.windupDuration || 0.85;
  const remaining = Math.max(0, bossState.windupTimer ?? 0);
  const progress = clamp01(1 - remaining / duration);

  ctx.save();
  ctx.translate(x, y);

  // Área alvo translúcida
  const fillGrad = ctx.createRadialGradient(0, 0, slamRadius * 0.1, 0, 0, slamRadius);
  fillGrad.addColorStop(0, 'rgba(239, 68, 68, 0.08)');
  fillGrad.addColorStop(0.75, 'rgba(220, 38, 38, 0.18)');
  fillGrad.addColorStop(1, 'rgba(245, 158, 11, 0.34)');
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.arc(0, 0, slamRadius, 0, Math.PI * 2);
  ctx.fill();

  // Anel externo tracejado de alerta
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, slamRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Anel interno crescente até o raio máximo
  const pulseRadius = Math.max(10, slamRadius * progress);
  ctx.strokeStyle = progress > 0.78 ? '#fde047' : '#fb923c';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, pulseRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawTierOrBossAura(ctx, x, y, unitScale, tierIndex, isBoss, walkCycle) {
  if (!isBoss && tierIndex !== 1 && tierIndex !== 2) return;

  const pulse = 0.5 + 0.5 * Math.sin((walkCycle || 0) * 1.4 + (isBoss ? 1 : 0));
  const baseR = 26 * unitScale;

  ctx.save();
  ctx.translate(x, y + 6 * unitScale);

  if (isBoss) {
    const grad = ctx.createRadialGradient(0, 0, baseR * 0.35, 0, 0, baseR * 1.55);
    grad.addColorStop(0, 'rgba(250, 204, 21, 0.36)');
    grad.addColorStop(0.55, 'rgba(220, 38, 38, 0.28)');
    grad.addColorStop(1, 'rgba(192, 38, 211, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, baseR * 1.55, baseR * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 + pulse * 0.3})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, baseR * (1.28 + pulse * 0.06), baseR * (0.85 + pulse * 0.04), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tierIndex === 2) {
    // Tier 3: aura e contorno rubro
    ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, baseR * 1.25, baseR * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(248, 113, 113, ${0.65 + pulse * 0.25})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, baseR * 1.15, baseR * 0.74, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tierIndex === 1) {
    // Tier 2: aura e contorno âmbar
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 0, baseR * 1.18, baseR * 0.76, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.22})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, baseR * 1.08, baseR * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCrownBadge(ctx, cx, topY, unitScale, isBoss) {
  ctx.save();
  ctx.translate(cx, topY);
  const w = (isBoss ? 28 : 16) * unitScale;
  const h = (isBoss ? 18 : 10) * unitScale;

  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0);
  ctx.lineTo(-w * 0.55, -h * 0.85);
  ctx.lineTo(-w * 0.22, -h * 0.42);
  ctx.lineTo(0, -h);
  ctx.lineTo(w * 0.22, -h * 0.42);
  ctx.lineTo(w * 0.55, -h * 0.85);
  ctx.lineTo(w * 0.5, 0);
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, -h, 0, 0);
  if (isBoss) {
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.55, '#facc15');
    grad.addColorStop(1, '#d97706');
  } else {
    grad.addColorStop(0, '#fca5a5');
    grad.addColorStop(1, '#dc2626');
  }
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = isBoss ? '#7c2d12' : '#450a0a';
  ctx.lineWidth = Math.max(1.2, 1.6 * unitScale);
  ctx.stroke();

  if (isBoss) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, -h * 0.34, 2.8 * unitScale, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawLegPart(ctx, legImg, shoulderX, shoulderY, limbScale, unitScale, mirrorX, angle, colorHex) {
  ctx.save();
  ctx.translate(shoulderX, shoulderY);
  ctx.rotate(angle);
  if (mirrorX) ctx.scale(-1, 1);

  if (legImg) {
    const w = legImg.width * limbScale;
    const h = legImg.height * limbScale;
    ctx.drawImage(legImg, -w * 0.45, -h * 0.12, w, h);
  } else {
    const w = 11 * unitScale;
    const h = 21 * unitScale;
    ctx.fillStyle = colorHex;
    ctx.strokeStyle = '#070508';
    ctx.lineWidth = Math.max(1.8, 2 * unitScale);
    drawRoundedRectPath(ctx, -w * 0.5, -2 * unitScale, w, h, w * 0.45);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawArmPart(ctx, armImg, shoulderX, shoulderY, limbScale, unitScale, mirrorX, angle, extendDist, colorHex) {
  ctx.save();
  ctx.translate(shoulderX, shoulderY);
  ctx.rotate(angle);
  if (extendDist > 0) {
    ctx.translate(0, extendDist);
  }
  if (mirrorX) ctx.scale(-1, 1);

  if (armImg) {
    const w = armImg.width * limbScale;
    const h = armImg.height * limbScale;
    ctx.drawImage(armImg, -w * 0.45, -h * 0.12, w, h);
  } else {
    const w = 10 * unitScale;
    const h = 22 * unitScale;
    ctx.fillStyle = colorHex;
    ctx.strokeStyle = '#070508';
    ctx.lineWidth = Math.max(1.8, 2 * unitScale);
    drawRoundedRectPath(ctx, -w * 0.5, -2 * unitScale, w, h, w * 0.45);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawSsjBackVisuals(ctx, unitScale, bodyY, bodyW, bodyH, ssjLevel, walkCycle, nowSec, isGhost) {
  if (ssjLevel <= 0) return;

  const tier = SSJ_TIERS[ssjLevel];
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 7.5 + walkCycle * 0.6);
  const baseR = Math.max(bodyW, bodyH) * (0.68 + ssjLevel * 0.06);

  let innerGlow = 'rgba(250, 204, 21, 0.44)';
  let midGlow = 'rgba(253, 224, 71, 0.24)';
  let outerGlow = 'rgba(250, 204, 21, 0)';
  let flameColor = '#facc15';
  let flameCore = '#fef08a';
  let sparkColor = '#fef9c3';

  if (ssjLevel === 2) {
    innerGlow = 'rgba(253, 224, 71, 0.52)';
    midGlow = 'rgba(250, 204, 21, 0.28)';
    flameColor = '#fde047';
    flameCore = '#fef9c3';
    sparkColor = '#bae6fd';
  } else if (ssjLevel === 3) {
    innerGlow = 'rgba(251, 191, 36, 0.60)';
    midGlow = 'rgba(253, 224, 71, 0.32)';
    flameColor = '#fbbf24';
    flameCore = '#fde047';
    sparkColor = '#fef9c3';
  } else if (ssjLevel === 4) {
    innerGlow = 'rgba(244, 63, 94, 0.56)';
    midGlow = 'rgba(225, 29, 72, 0.28)';
    outerGlow = 'rgba(225, 29, 72, 0)';
    flameColor = '#f43f5e';
    flameCore = '#fda4af';
    sparkColor = '#fecdd3';
  } else if (ssjLevel >= 5) {
    innerGlow = 'rgba(56, 189, 248, 0.58)';
    midGlow = 'rgba(186, 230, 253, 0.30)';
    outerGlow = 'rgba(56, 189, 248, 0)';
    flameColor = '#38bdf8';
    flameCore = '#e0f2fe';
    sparkColor = '#bae6fd';
  }

  // Aura de Ki em 4 camadas atrás do corpo (preservando baseAlpha em todos os passos)
  ctx.save();
  const baseAlpha = ctx.globalAlpha;

  // Camada 1: Anel duplo pulsante de impacto/pressão no chão sob os pés
  if (!isGhost) {
    const feetY = 20 * unitScale;
    const waveSpeed = 1.6 + ssjLevel * 0.24;
    const wavePhase = (nowSec * waveSpeed) % 1;
    const innerRx = baseR * (0.86 + ssjLevel * 0.04 + pulse * 0.07);
    const innerRy = innerRx * 0.40;
    const outerRx = baseR * (0.84 + wavePhase * (0.48 + ssjLevel * 0.06));
    const outerRy = outerRx * 0.41;

    ctx.strokeStyle = tier?.borderColor || flameColor;
    ctx.lineWidth = (1.6 + ssjLevel * 0.28) * unitScale;
    ctx.globalAlpha = baseAlpha * (0.42 + pulse * 0.24);
    ctx.beginPath();
    ctx.ellipse(0, feetY, innerRx, innerRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = flameCore;
    ctx.lineWidth = Math.max(1.1, (2.2 - wavePhase * 1.1) * unitScale);
    ctx.globalAlpha = baseAlpha * (1 - wavePhase) * (0.36 + ssjLevel * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, feetY, outerRx, outerRy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = baseAlpha;
  }

  ctx.translate(0, bodyY);

  // Camada 2: Núcleo radial luminoso vibrante atrás do corpo
  const coreRadius = baseR * (1.28 + ssjLevel * 0.05 + pulse * 0.14);
  const auraGrad = ctx.createRadialGradient(0, 0, baseR * 0.18, 0, 0, coreRadius);
  auraGrad.addColorStop(0, innerGlow);
  auraGrad.addColorStop(0.52, midGlow);
  auraGrad.addColorStop(1, outerGlow);
  ctx.fillStyle = auraGrad;
  ctx.globalAlpha = baseAlpha * (0.86 + pulse * 0.14);
  ctx.beginPath();
  ctx.ellipse(0, 2 * unitScale, coreRadius * 0.94, coreRadius * 1.04, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = baseAlpha;

  if (!isGhost) {
    // Camada 3: Chamas de Ki curvas orgânicas subindo ao redor do corpo (curvas Bézier fluidas)
    const outerFlameCount = 7 + ssjLevel * 2;
    for (let i = 0; i < outerFlameCount; i += 1) {
      const tNorm = i / Math.max(1, outerFlameCount - 1);
      const spreadAngle = -Math.PI * 0.92 + tNorm * Math.PI * 0.84;
      const sway = Math.sin(nowSec * (6.2 + (i % 3) * 1.3) + i * 1.7) * (4.5 + ssjLevel * 1.1) * unitScale;
      const wave = 0.82 + 0.24 * Math.sin(nowSec * 9.5 + i * 2.1);

      const bx = Math.cos(spreadAngle) * baseR * 0.54;
      const by = Math.sin(spreadAngle) * baseR * 0.36 + bodyH * 0.36;
      const halfBaseW = (6.5 + ssjLevel * 1.1) * unitScale;
      const flameH = (bodyH * (0.78 + ssjLevel * 0.12) + 12 * unitScale) * wave;
      const tipX = bx * 1.24 + sway;
      const tipY = by - flameH;

      ctx.fillStyle = i % 2 === 0 ? flameColor : flameCore;
      ctx.globalAlpha = baseAlpha * (i % 2 === 0 ? 0.34 : 0.24) * (0.82 + pulse * 0.18);
      ctx.beginPath();
      ctx.moveTo(bx - halfBaseW, by);
      ctx.bezierCurveTo(
        bx - halfBaseW * 1.35 + sway * 0.25,
        by - flameH * 0.34,
        tipX - halfBaseW * 0.45,
        by - flameH * 0.72,
        tipX,
        tipY
      );
      ctx.bezierCurveTo(
        tipX + halfBaseW * 0.45,
        by - flameH * 0.72,
        bx + halfBaseW * 1.35 + sway * 0.25,
        by - flameH * 0.34,
        bx + halfBaseW,
        by
      );
      ctx.quadraticCurveTo(bx, by + 4 * unitScale, bx - halfBaseW, by);
      ctx.closePath();
      ctx.fill();
    }

    // Línguas internas de Ki mais brilhantes
    const innerFlameCount = 4 + ssjLevel;
    for (let i = 0; i < innerFlameCount; i += 1) {
      const ratio = (i + 0.5) / innerFlameCount;
      const bx = (ratio - 0.5) * bodyW * 0.88;
      const by = bodyH * 0.38;
      const sway = Math.cos(nowSec * 8.4 + i * 2.3) * 4.2 * unitScale;
      const flameH = bodyH * (0.68 + ssjLevel * 0.09) * (0.85 + 0.2 * Math.sin(nowSec * 11 + i));
      const halfBaseW = (4.5 + ssjLevel * 0.65) * unitScale;

      ctx.fillStyle = flameCore;
      ctx.globalAlpha = baseAlpha * (0.26 + pulse * 0.12);
      ctx.beginPath();
      ctx.moveTo(bx - halfBaseW, by);
      ctx.quadraticCurveTo(bx - halfBaseW * 1.1 + sway * 0.3, by - flameH * 0.48, bx + sway, by - flameH);
      ctx.quadraticCurveTo(bx + halfBaseW * 1.1 + sway * 0.3, by - flameH * 0.48, bx + halfBaseW, by);
      ctx.closePath();
      ctx.fill();
    }

    // Camada 4 (traseira): Faíscas contínuas subindo pela aura
    const backSparkCount = 3 + ssjLevel * 2;
    for (let i = 0; i < backSparkCount; i += 1) {
      const phase = (nowSec * (1.15 + (i % 3) * 0.28 + ssjLevel * 0.08) + i * 0.31) % 1;
      const sx = Math.sin(i * 2.37 + nowSec * 2.9) * baseR * 0.82;
      const sy = bodyH * 0.48 - phase * (bodyH * 1.55 + ssjLevel * 7 * unitScale);
      const sparkR = (1.6 + (1 - phase) * (1.1 + ssjLevel * 0.22)) * unitScale;
      ctx.fillStyle = i % 2 === 0 ? sparkColor : flameColor;
      ctx.globalAlpha = baseAlpha * Math.sin(phase * Math.PI) * 0.78;
      ctx.beginPath();
      ctx.ellipse(sx, sy, sparkR * 0.75, sparkR * 1.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = baseAlpha;
  }
  ctx.restore();

  // SSJ 3: Cabelão dourado longo e volumoso esvoaçando para trás e para baixo (SEM coroa e SEM auréola/halo)
  if (ssjLevel === 3) {
    const sway = Math.sin(nowSec * 6.5 + walkCycle) * 4.5 * unitScale;
    const hairTopY = bodyY - bodyH * 0.44;
    const hairBottomY = bodyY + bodyH * 0.76;
    ctx.save();
    const hairAlpha = ctx.globalAlpha;
    ctx.globalAlpha = hairAlpha;
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = Math.max(1.4, 1.8 * unitScale);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-bodyW * 0.36, hairTopY);
    ctx.bezierCurveTo(
      -bodyW * 0.78,
      bodyY - bodyH * 0.14,
      -bodyW * 0.84 + sway * 0.4,
      bodyY + bodyH * 0.24,
      -bodyW * 0.62 + sway,
      hairBottomY
    );
    ctx.lineTo(-bodyW * 0.36 + sway * 0.85, hairBottomY - 10 * unitScale);
    ctx.lineTo(-bodyW * 0.20 + sway * 0.70, hairBottomY + 8 * unitScale);
    ctx.lineTo(0 + sway * 0.55, hairBottomY - 8 * unitScale);
    ctx.lineTo(bodyW * 0.20 + sway * 0.70, hairBottomY + 8 * unitScale);
    ctx.lineTo(bodyW * 0.36 + sway * 0.85, hairBottomY - 10 * unitScale);
    ctx.lineTo(bodyW * 0.62 + sway, hairBottomY);
    ctx.bezierCurveTo(
      bodyW * 0.84 + sway * 0.4,
      bodyY + bodyH * 0.24,
      bodyW * 0.78,
      bodyY - bodyH * 0.14,
      bodyW * 0.36,
      hairTopY
    );
    ctx.quadraticCurveTo(0, hairTopY - 3 * unitScale, -bodyW * 0.36, hairTopY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Camada interna de mechas luminosas da juba SSJ 3
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-bodyW * 0.25, hairTopY + 3 * unitScale);
    ctx.quadraticCurveTo(-bodyW * 0.58, bodyY + bodyH * 0.14, -bodyW * 0.38 + sway * 0.75, hairBottomY - 12 * unitScale);
    ctx.lineTo(-bodyW * 0.12 + sway * 0.6, hairBottomY - 2 * unitScale);
    ctx.lineTo(0 + sway * 0.5, hairBottomY - 16 * unitScale);
    ctx.lineTo(bodyW * 0.12 + sway * 0.6, hairBottomY - 2 * unitScale);
    ctx.lineTo(bodyW * 0.38 + sway * 0.75, hairBottomY - 12 * unitScale);
    ctx.quadraticCurveTo(bodyW * 0.58, bodyY + bodyH * 0.14, bodyW * 0.25, hairTopY + 3 * unitScale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // SSJ 4: Cauda avermelhada balançando atrás + juba preta selvagem atrás da cabeça
  if (ssjLevel === 4) {
    const tailWag = Math.sin(nowSec * 5.2 + walkCycle * 0.8) * 10 * unitScale;
    ctx.save();
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = Math.max(4, 6.5 * unitScale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, bodyY + bodyH * 0.24);
    ctx.bezierCurveTo(
      -bodyW * 0.62,
      bodyY + bodyH * 0.45,
      -bodyW * 0.96,
      bodyY - bodyH * 0.05 + tailWag,
      -bodyW * 0.78,
      bodyY - bodyH * 0.36 + tailWag
    );
    ctx.stroke();

    // Brilho carmesim na ponta da cauda
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(-bodyW * 0.78, bodyY - bodyH * 0.36 + tailWag, 4.2 * unitScale, 0, Math.PI * 2);
    ctx.fill();

    // Juba preta atrás dos ombros/cabeça
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.4, 1.8 * unitScale);
    ctx.beginPath();
    ctx.moveTo(-bodyW * 0.38, bodyY - bodyH * 0.45);
    ctx.lineTo(-bodyW * 0.68, bodyY - bodyH * 0.08);
    ctx.lineTo(-bodyW * 0.48, bodyY + bodyH * 0.22);
    ctx.lineTo(bodyW * 0.48, bodyY + bodyH * 0.22);
    ctx.lineTo(bodyW * 0.68, bodyY - bodyH * 0.08);
    ctx.lineTo(bodyW * 0.38, bodyY - bodyH * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawSsj4FurAccents(ctx, unitScale, bodyY, bodyW, bodyH) {
  ctx.save();
  ctx.fillStyle = '#e11d48';
  ctx.strokeStyle = '#881337';
  ctx.lineWidth = Math.max(1.1, 1.4 * unitScale);

  // Pelagem avermelhada nos ombros e laterais do torso (deixa centro do rosto/olhos limpo)
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * bodyW * 0.18, bodyY - bodyH * 0.26);
    ctx.quadraticCurveTo(dir * bodyW * 0.56, bodyY - bodyH * 0.14, dir * bodyW * 0.48, bodyY + bodyH * 0.22);
    ctx.lineTo(dir * bodyW * 0.28, bodyY + bodyH * 0.26);
    ctx.lineTo(dir * bodyW * 0.34, bodyY + bodyH * 0.12);
    ctx.lineTo(dir * bodyW * 0.22, bodyY + bodyH * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tufos internos mais vivos
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(dir * bodyW * 0.36, bodyY + bodyH * 0.02, bodyW * 0.09, bodyH * 0.14, dir * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e11d48';
  }
  ctx.restore();
}

function drawSsj3Hair(ctx, unitScale, bodyY, bodyW, bodyH, lookX, nowSec) {
  const browY = bodyY - bodyH * 0.36;
  const sway = Math.sin(nowSec * 6.5) * 1.6 * unitScale;
  const lockX = (Number.isFinite(lookX) ? lookX : 0) * 2.2 * unitScale;

  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.globalAlpha = baseAlpha;
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = Math.max(1.3, 1.7 * unitScale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Franja/sobrancelha pesada inclinada para trás + mechas laterais fluindo para trás e para baixo (ZERO pontas verticais de coroa e ZERO halo)
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.56 + sway * 0.4, browY + 12 * unitScale);
  ctx.quadraticCurveTo(-bodyW * 0.64, browY + 2 * unitScale, -bodyW * 0.44, browY - 4 * unitScale);
  ctx.quadraticCurveTo(0, browY - 8 * unitScale, bodyW * 0.44, browY - 4 * unitScale);
  ctx.quadraticCurveTo(bodyW * 0.64, browY + 2 * unitScale, bodyW * 0.56 + sway * 0.4, browY + 12 * unitScale);
  // Recorte lateral direito fluindo para baixo
  ctx.lineTo(bodyW * 0.40 + sway * 0.2, browY + 5 * unitScale);
  ctx.quadraticCurveTo(bodyW * 0.22, browY + 2 * unitScale, lockX + 4.5 * unitScale, browY + 3 * unitScale);
  // 1 mecha distinta caída na testa
  ctx.quadraticCurveTo(lockX + 2.6 * unitScale, browY + 10 * unitScale, lockX, browY + 15.5 * unitScale);
  ctx.quadraticCurveTo(lockX - 2.6 * unitScale, browY + 10 * unitScale, lockX - 4.5 * unitScale, browY + 3 * unitScale);
  // Recorte lateral esquerdo fluindo para baixo
  ctx.quadraticCurveTo(-bodyW * 0.22, browY + 2 * unitScale, -bodyW * 0.40 + sway * 0.2, browY + 5 * unitScale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Mechas douradas claras na franja e na mecha frontal
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(-bodyW * 0.42, browY + 1 * unitScale);
  ctx.quadraticCurveTo(0, browY - 5.5 * unitScale, bodyW * 0.42, browY + 1 * unitScale);
  ctx.quadraticCurveTo(bodyW * 0.20, browY - 0.5 * unitScale, lockX + 2.4 * unitScale, browY + 1.5 * unitScale);
  ctx.lineTo(lockX, browY + 12 * unitScale);
  ctx.lineTo(lockX - 2.4 * unitScale, browY + 1.5 * unitScale);
  ctx.quadraticCurveTo(-bodyW * 0.20, browY - 0.5 * unitScale, -bodyW * 0.42, browY + 1 * unitScale);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawSsjSpikyHair(ctx, unitScale, bodyY, bodyW, bodyH, ssjLevel, nowSec) {
  if (ssjLevel <= 0) return;

  const crownY = bodyY - bodyH * 0.42;
  const flicker = Math.sin(nowSec * 10) * 1.2 * unitScale;

  let mainFill = '#facc15';
  let highlightFill = '#fef08a';
  let strokeColor = '#a16207';
  let heightMult = 1.0;

  if (ssjLevel === 2) {
    mainFill = '#fde047';
    highlightFill = '#fef9c3';
    strokeColor = '#b45309';
    heightMult = 1.28;
  } else if (ssjLevel === 4) {
    mainFill = '#111827';
    highlightFill = '#334155';
    strokeColor = '#0f172a';
    heightMult = 1.24;
  } else if (ssjLevel >= 5) {
    mainFill = '#38bdf8';
    highlightFill = '#bae6fd';
    strokeColor = '#0369a1';
    heightMult = 1.12;
  }

  const h = 21 * unitScale * heightMult;
  const w = bodyW * 0.46;

  ctx.save();
  ctx.fillStyle = mainFill;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.3, 1.7 * unitScale);
  ctx.lineJoin = 'round';

  // Coroa de mechas espetadas acima da cabeça
  ctx.beginPath();
  ctx.moveTo(-w * 1.05, crownY + 6 * unitScale);
  ctx.lineTo(-w * 1.22, crownY - h * 0.56);
  ctx.lineTo(-w * 0.68, crownY - h * 0.34);
  ctx.lineTo(-w * 0.82, crownY - h * 0.96 + flicker * 0.4);
  ctx.lineTo(-w * 0.28, crownY - h * 0.54);
  ctx.lineTo(0, crownY - h * 1.22 - flicker * 0.5);
  ctx.lineTo(w * 0.28, crownY - h * 0.54);
  ctx.lineTo(w * 0.82, crownY - h * 0.96 + flicker * 0.4);
  ctx.lineTo(w * 0.68, crownY - h * 0.34);
  ctx.lineTo(w * 1.22, crownY - h * 0.56);
  ctx.lineTo(w * 1.05, crownY + 6 * unitScale);
  ctx.quadraticCurveTo(0, crownY - 2 * unitScale, -w * 1.05, crownY + 6 * unitScale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Mechas de brilho interno
  ctx.fillStyle = highlightFill;
  ctx.beginPath();
  ctx.moveTo(-w * 0.45, crownY - h * 0.16);
  ctx.lineTo(-w * 0.56, crownY - h * 0.72);
  ctx.lineTo(-w * 0.16, crownY - h * 0.38);
  ctx.lineTo(0, crownY - h * 0.96 - flicker * 0.4);
  ctx.lineTo(w * 0.16, crownY - h * 0.38);
  ctx.lineTo(w * 0.56, crownY - h * 0.72);
  ctx.lineTo(w * 0.45, crownY - h * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSsjForegroundEffects(ctx, unitScale, bodyY, bodyW, bodyH, ssjLevel, nowSec) {
  if (ssjLevel <= 0) return;

  // Camada 4 (frontal): faíscas contínuas subindo ao redor do corpo em todos os níveis SSJ
  const rBase = Math.max(bodyW, bodyH) * 0.72;
  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.translate(0, bodyY);

  const frontSparkColor =
    ssjLevel === 4 ? '#fda4af' : ssjLevel >= 5 ? '#e0f2fe' : '#fef9c3';
  const frontSparkAlt =
    ssjLevel === 4 ? '#f43f5e' : ssjLevel >= 5 ? '#38bdf8' : '#fde047';
  const frontSparkCount = 2 + ssjLevel * 2;
  for (let i = 0; i < frontSparkCount; i += 1) {
    const phase = (nowSec * (1.35 + (i % 4) * 0.22 + ssjLevel * 0.1) + i * 0.43) % 1;
    const sx = Math.cos(i * 1.93 + nowSec * 3.1) * rBase * 0.88;
    const sy = bodyH * 0.46 - phase * (bodyH * 1.48 + ssjLevel * 6 * unitScale);
    const r = (1.5 + (1 - phase) * (1.0 + ssjLevel * 0.2)) * unitScale;
    ctx.fillStyle = i % 2 === 0 ? frontSparkColor : frontSparkAlt;
    ctx.globalAlpha = baseAlpha * Math.sin(phase * Math.PI) * 0.74;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = baseAlpha;

  if (ssjLevel === 2) {
    // SSJ 2: Raios elétricos azuis/amarelos estalando ao redor
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const step = Math.floor(nowSec * 14);
    for (let i = 0; i < 5; i += 1) {
      const a0 = step * 1.7 + i * ((Math.PI * 2) / 5);
      const r0 = rBase * 0.68;
      const r1 = rBase * 1.02;
      const r2 = rBase * 1.24;
      ctx.strokeStyle = i % 2 === 0 ? '#38bdf8' : '#fef08a';
      ctx.lineWidth = (i % 2 === 0 ? 2.4 : 1.9) * unitScale;
      ctx.globalAlpha = baseAlpha * 0.86;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
      ctx.lineTo(Math.cos(a0 + 0.24) * r1, Math.sin(a0 + 0.24) * r1);
      ctx.lineTo(Math.cos(a0 - 0.14) * r2, Math.sin(a0 - 0.14) * r2);
      ctx.stroke();
    }
  } else if (ssjLevel >= 5) {
    // SSJ Deus: 5 pedrinhas/rochas levitando suavemente ao redor do monstro
    const orbitRx = Math.max(bodyW, bodyH) * 0.86;
    const orbitRy = Math.max(bodyW, bodyH) * 0.56;
    for (let i = 0; i < 5; i += 1) {
      const angle = nowSec * 1.75 + (i * Math.PI * 2) / 5;
      const hover = Math.sin(nowSec * 4.2 + i * 1.4) * 5.5 * unitScale;
      const rx = Math.cos(angle) * orbitRx;
      const ry = Math.sin(angle) * orbitRy + hover;
      const size = (3.4 + (i % 2) * 1.1) * unitScale;

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(angle * 0.7 + i);
      ctx.globalAlpha = baseAlpha * 0.94;
      ctx.fillStyle = i % 2 === 0 ? '#64748b' : '#475569';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.2 * unitScale;
      ctx.beginPath();
      ctx.moveTo(-size, -size * 0.3);
      ctx.lineTo(-size * 0.2, -size * 0.95);
      ctx.lineTo(size * 0.85, -size * 0.55);
      ctx.lineTo(size, size * 0.45);
      ctx.lineTo(-size * 0.35, size * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawMonsterFigure(ctx, entity, unitScale, ghostAlpha = 1) {
  const appearance = entity.appearance || {};
  const colorKey = appearance.color && COLOR_HEX_MAP[appearance.color] ? appearance.color : 'red';
  const mainColor = COLOR_HEX_MAP[colorKey];
  const darkColor = COLOR_DARK_MAP[colorKey];

  const facingAngle = Number.isFinite(entity.facingAngle) ? entity.facingAngle : 0;
  const lookX = Math.cos(facingAngle);
  const lookY = Math.sin(facingAngle);
  const facingLeft = lookX < -0.1;

  const walkCycle = entity.walkCycle || 0;
  const stride = Math.sin(walkCycle);
  const bodyBob = Math.abs(stride) * 2.4 * unitScale;
  const ssjLevel = Math.max(0, Math.min(5, Math.round(entity.ssjLevel || 0)));
  const nowSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  const isGhost = ghostAlpha < 1;

  const bodyImg = getImage(getMonsterPartPath(appearance.body));
  const armImg = getImage(getMonsterPartPath(appearance.arm));
  const legImg = getImage(getMonsterPartPath(appearance.leg));
  const eyeImg = getImage(getMonsterPartPath(appearance.eye));
  const mouthImg = getImage(getMonsterPartPath(appearance.mouth));
  const detailImg = appearance.detail ? getImage(getMonsterPartPath(appearance.detail)) : null;

  const bodySpriteScale = 0.245 * unitScale;
  const limbSpriteScale = 0.20 * unitScale;
  const faceSpriteScale = 0.23 * unitScale;

  const bodyW = bodyImg ? bodyImg.width * bodySpriteScale : 44 * unitScale;
  const bodyH = bodyImg ? bodyImg.height * bodySpriteScale : 44 * unitScale;
  const bodyY = -4 * unitScale - bodyBob;

  ctx.save();
  if (isGhost) {
    ctx.globalAlpha *= ghostAlpha;
  }

  // 0. Aura e camadas traseiras Super Saiyajin (rotacionam/encolhem junto com o monstro)
  if (ssjLevel > 0) {
    drawSsjBackVisuals(ctx, unitScale, bodyY, bodyW, bodyH, ssjLevel, walkCycle, nowSec, isGhost);
  }

  // 1. Pernas animadas (walkCycle)
  const legHipY = bodyY + bodyH * 0.34;
  const legHipOffset = bodyW * 0.24;
  const leftLegAngle = stride * 0.42;
  const rightLegAngle = -stride * 0.42;

  drawLegPart(ctx, legImg, -legHipOffset, legHipY, limbSpriteScale, unitScale, true, leftLegAngle, darkColor);
  drawLegPart(ctx, legImg, legHipOffset, legHipY, limbSpriteScale, unitScale, false, rightLegAngle, darkColor);

  // Cálculo do balanço dos braços (golpe físico em arco ou marcha)
  const isSwinging = Boolean(entity.isSwinging);
  const swingProgress = clamp01(entity.swingProgress || 0);
  // Braço no PNG aponta para baixo (+Y = +PI/2). Para apontar na direção `a`, rotaciona `a - PI/2`.
  const swingEase = Math.sin(swingProgress * Math.PI);
  const swingSweepAngle = facingAngle + (swingProgress - 0.5) * 2.1;

  const backShoulderX = (facingLeft ? 1 : -1) * bodyW * 0.44;
  const frontShoulderX = (facingLeft ? -1 : 1) * bodyW * 0.44;
  const shoulderY = bodyY - bodyH * 0.04;

  const backIdleAngle = (facingLeft ? -0.35 : 0.35) + stride * 0.28;
  const frontIdleAngle = (facingLeft ? 0.35 : -0.35) - stride * 0.28;

  // Braço de trás (atrás do corpo)
  const backAngle = isSwinging ? backIdleAngle + (facingLeft ? 0.35 : -0.35) * swingEase : backIdleAngle;
  drawArmPart(ctx, armImg, backShoulderX, shoulderY, limbSpriteScale, unitScale, !facingLeft, backAngle, 0, darkColor);

  // 2. Corpo principal
  ctx.save();
  if (entity.tierIndex === 1 || entity.tierIndex === 2 || entity.isBoss) {
    ctx.strokeStyle = '#070508';
    ctx.lineWidth = (entity.isBoss ? 5.4 : 4.2) * unitScale;
    ctx.beginPath();
    ctx.ellipse(0, bodyY, bodyW * 0.53, bodyH * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = entity.isBoss ? '#facc15' : entity.tierIndex === 2 ? '#ef4444' : '#f59e0b';
    ctx.lineWidth = (entity.isBoss ? 3.2 : 2.2) * unitScale;
    ctx.beginPath();
    ctx.ellipse(0, bodyY, bodyW * 0.53, bodyH * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (bodyImg) {
    ctx.drawImage(bodyImg, -bodyW * 0.5, bodyY - bodyH * 0.5, bodyW, bodyH);
  } else {
    // Fallback geométrico Canvas 2D com contorno de tinta dark-cute
    const bodyGrad = ctx.createRadialGradient(-bodyW * 0.14, bodyY - bodyH * 0.18, bodyW * 0.08, 0, bodyY, bodyW * 0.56);
    bodyGrad.addColorStop(0, mainColor);
    bodyGrad.addColorStop(1, darkColor);
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#070508';
    ctx.lineWidth = Math.max(2, 2.4 * unitScale);
    drawRoundedRectPath(ctx, -bodyW * 0.48, bodyY - bodyH * 0.48, bodyW * 0.96, bodyH * 0.96, bodyW * 0.34);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 2b. Pelagem avermelhada nos ombros/torso para SSJ 4
  if (ssjLevel === 4) {
    drawSsj4FurAccents(ctx, unitScale, bodyY, bodyW, bodyH);
  }

  // 3. Detalhes (chifres, orelhas, antenas ou 3º olho)
  const detailName = appearance.detail || '';
  if (detailName) {
    const isSingleEyeDetail = detailName.includes('_eye');
    if (isSingleEyeDetail) {
      const dx = lookX * 2.5 * unitScale;
      const dy = bodyY - bodyH * 0.32 + lookY * 1.5 * unitScale;
      if (detailImg) {
        const dw = detailImg.width * faceSpriteScale * 0.85;
        const dh = detailImg.height * faceSpriteScale * 0.85;
        ctx.drawImage(detailImg, dx - dw * 0.5, dy - dh * 0.5, dw, dh);
      } else {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(dx, dy, 5 * unitScale, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const sideOffset = bodyW * 0.34;
      const topOffset = bodyY - bodyH * 0.44;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * sideOffset, topOffset);
        if (dir < 0) ctx.scale(-1, 1);
        if (detailImg) {
          const dw = detailImg.width * faceSpriteScale;
          const dh = detailImg.height * faceSpriteScale;
          ctx.drawImage(detailImg, -dw * 0.3, -dh * 0.78, dw, dh);
        } else {
          ctx.fillStyle = '#fde68a';
          ctx.strokeStyle = '#070508';
          ctx.lineWidth = Math.max(1.4, 1.6 * unitScale);
          ctx.beginPath();
          ctx.moveTo(-3 * unitScale, 0);
          ctx.lineTo(6 * unitScale, -12 * unitScale);
          ctx.lineTo(6 * unitScale, 2 * unitScale);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // 4. Olhos e Boca com leve deslocamento para a direção olhada
  const faceShiftX = lookX * 4.0 * unitScale;
  const faceShiftY = lookY * 2.5 * unitScale;

  // Olhos
  const eyeY = bodyY - bodyH * 0.10 + faceShiftY;
  const eyeSpread = bodyW * 0.18;
  if (eyeImg) {
    const ew = eyeImg.width * faceSpriteScale * 0.92;
    const eh = eyeImg.height * faceSpriteScale * 0.92;
    ctx.drawImage(eyeImg, faceShiftX - eyeSpread - ew * 0.5, eyeY - eh * 0.5, ew, eh);
    ctx.save();
    ctx.translate(faceShiftX + eyeSpread, eyeY);
    ctx.scale(-1, 1);
    ctx.drawImage(eyeImg, -ew * 0.5, -eh * 0.5, ew, eh);
    ctx.restore();
  } else {
    for (const dir of [-1, 1]) {
      const ex = faceShiftX + dir * eyeSpread;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#070508';
      ctx.lineWidth = Math.max(1, 1.2 * unitScale);
      ctx.beginPath();
      ctx.arc(ex, eyeY, 4.5 * unitScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#070508';
      ctx.beginPath();
      ctx.arc(ex + lookX * 1.4 * unitScale, eyeY + lookY * 1.4 * unitScale, 2.2 * unitScale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4b. Brilho afiado nos olhos do Flanqueador durante telegrafia de emboscada
  if (!isGhost && entity.ambushState?.phase === 'windup') {
    const as = entity.ambushState;
    const wDur = as.windupDuration || FLANKER_AI_CONFIG.ambushWindup || 0.35;
    const wProg = clamp01(1 - (as.windupTimer ?? 0) / wDur);
    const glintPulse = 0.72 + 0.28 * Math.sin(nowSec * 28);
    const glintSize = (5.2 + wProg * 4.2) * unitScale;

    ctx.save();
    const baseAlpha = ctx.globalAlpha;
    for (const dir of [-1, 1]) {
      const ex = faceShiftX + dir * eyeSpread;
      ctx.globalAlpha = baseAlpha * (0.78 + wProg * 0.22) * glintPulse;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(ex, eyeY - glintSize * 0.85);
      ctx.lineTo(ex + glintSize * 0.28, eyeY - glintSize * 0.22);
      ctx.lineTo(ex + glintSize * 1.15, eyeY);
      ctx.lineTo(ex + glintSize * 0.28, eyeY + glintSize * 0.22);
      ctx.lineTo(ex, eyeY + glintSize * 0.85);
      ctx.lineTo(ex - glintSize * 0.28, eyeY + glintSize * 0.22);
      ctx.lineTo(ex - glintSize * 1.15, eyeY);
      ctx.lineTo(ex - glintSize * 0.28, eyeY - glintSize * 0.22);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = baseAlpha * 0.95;
      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 2.0 * unitScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Boca
  const mouthY = bodyY + bodyH * 0.16 + faceShiftY;
  if (mouthImg) {
    const mw = mouthImg.width * faceSpriteScale * 1.05;
    const mh = mouthImg.height * faceSpriteScale * 1.05;
    ctx.drawImage(mouthImg, faceShiftX - mw * 0.5, mouthY - mh * 0.5, mw, mh);
  } else {
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.ellipse(faceShiftX, mouthY, 8 * unitScale, 4 * unitScale, 0, 0, Math.PI);
    ctx.fill();
  }

  // 5. Braço da frente (animação de golpe físico em arco!)
  if (isSwinging) {
    const attackArmAngle = swingSweepAngle - Math.PI * 0.5;
    const lungeDist = swingEase * 9 * unitScale;
    const attackShoulderX = lookX * bodyW * 0.25;
    const attackShoulderY = bodyY + lookY * bodyH * 0.12;
    drawArmPart(
      ctx,
      armImg,
      attackShoulderX,
      attackShoulderY,
      limbSpriteScale * 1.08,
      unitScale,
      facingLeft,
      attackArmAngle,
      lungeDist,
      mainColor
    );
  } else {
    drawArmPart(ctx, armImg, frontShoulderX, shoulderY, limbSpriteScale, unitScale, facingLeft, frontIdleAngle, 0, mainColor);
  }

  // 6. Coroa para Tier 3 e Chefe Final
  if (entity.isBoss || entity.tierIndex === 2) {
    drawCrownBadge(ctx, 0, bodyY - bodyH * 0.54, unitScale, Boolean(entity.isBoss));
  }

  // 6b. Cabelo espetado SSJ e efeitos frontais (cabelo dedicado no SSJ 3; raios SSJ2 / pedrinhas SSJ Deus)
  if (ssjLevel > 0) {
    if (ssjLevel === 3) {
      drawSsj3Hair(ctx, unitScale, bodyY, bodyW, bodyH, lookX, nowSec);
    } else {
      drawSsjSpikyHair(ctx, unitScale, bodyY, bodyW, bodyH, ssjLevel, nowSec);
    }
    if (!isGhost) {
      drawSsjForegroundEffects(ctx, unitScale, bodyY, bodyW, bodyH, ssjLevel, nowSec);
    }
  }

  // 7. Flash de dano (hitFlashTimer)
  if ((entity.hitFlashTimer || 0) > 0) {
    const flashAlpha = clamp01(entity.hitFlashTimer * 6.5) * 0.72;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 250, 220, ${flashAlpha})`;
    ctx.beginPath();
    ctx.ellipse(0, bodyY, bodyW * 0.56, bodyH * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawElementalAura(ctx, x, y, unitScale, element, walkCycle) {
  const palette = element ? ELEMENT_RENDER_PALETTE[element] : null;
  if (!palette) return;

  const nowSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  const pulse = 0.5 + 0.5 * Math.sin((walkCycle || 0) * 1.6 + nowSec * 5);
  const baseR = 27 * unitScale;

  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.translate(x, y + 6 * unitScale);

  const grad = ctx.createRadialGradient(0, 0, baseR * 0.25, 0, 0, baseR * 1.42);
  grad.addColorStop(0, palette.glowInner);
  grad.addColorStop(1, palette.glowOuter);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, baseR * 1.42, baseR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette.ringRgba;
  ctx.lineWidth = (1.8 + pulse * 0.7) * Math.min(1.3, unitScale);
  ctx.beginPath();
  ctx.ellipse(0, 0, baseR * (1.12 + pulse * 0.08), baseR * (0.72 + pulse * 0.05), 0, 0, Math.PI * 2);
  ctx.stroke();

  // Partículas animadas leves por elemento
  if (element === 'fire') {
    for (let i = 0; i < 4; i += 1) {
      const phase = (nowSec * 1.55 + i * 0.25) % 1;
      const ex = Math.sin(nowSec * 4.2 + i * 2.1) * baseR * 0.78;
      const ey = baseR * 0.22 - phase * baseR * 1.75;
      const er = (2.1 + (1 - phase) * 1.5) * Math.min(1.35, unitScale);
      ctx.globalAlpha = baseAlpha * (1 - phase) * 0.88;
      ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (element === 'ice') {
    for (let i = 0; i < 4; i += 1) {
      const a = nowSec * 1.9 + (i * Math.PI) / 2;
      const cx = Math.cos(a) * baseR * 1.12;
      const cy = Math.sin(a) * baseR * 0.68 - 6 * unitScale;
      const s = 3.2 * Math.min(1.35, unitScale);
      ctx.globalAlpha = baseAlpha * 0.86;
      ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.72, cy);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s * 0.72, cy);
      ctx.closePath();
      ctx.fill();
    }
  } else if (element === 'lightning') {
    const step = Math.floor(nowSec * 14);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 3; i += 1) {
      const a = step * 2.1 + (i * Math.PI * 2) / 3;
      const r0 = baseR * 0.82;
      const r1 = baseR * 1.14;
      const r2 = baseR * 1.32;
      ctx.globalAlpha = baseAlpha * 0.85;
      ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#facc15';
      ctx.lineWidth = 1.7 * Math.min(1.3, unitScale);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.72 - 6 * unitScale);
      ctx.lineTo(Math.cos(a + 0.22) * r1, Math.sin(a + 0.22) * r1 * 0.72 - 12 * unitScale);
      ctx.lineTo(Math.cos(a - 0.12) * r2, Math.sin(a - 0.12) * r2 * 0.72 - 8 * unitScale);
      ctx.stroke();
    }
  } else if (element === 'poison') {
    for (let i = 0; i < 4; i += 1) {
      const phase = (nowSec * 1.25 + i * 0.26) % 1;
      const bx = Math.cos(i * 1.9 + nowSec * 2.4) * baseR * 0.76;
      const by = baseR * 0.26 - phase * baseR * 1.55;
      const br = (2.0 + Math.sin(phase * Math.PI) * 1.4) * Math.min(1.35, unitScale);
      ctx.globalAlpha = baseAlpha * (1 - phase) * 0.84;
      ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#bbf7d0';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawBossFuryAura(ctx, x, y, unitScale, entity) {
  if (!entity.isBoss || !entity.bossState?.isEnraged) return;

  const nowSec = typeof performance !== 'undefined' ? performance.now() * 0.001 : 0;
  const t = nowSec * 4.2 + (entity.walkCycle || 0);
  const pulseA = 0.5 + 0.5 * Math.sin(t * 2.2);
  const pulseB = 0.5 + 0.5 * Math.cos(t * 3.1);
  const baseR = 32 * unitScale;

  ctx.save();
  ctx.translate(x, y + 4 * unitScale);

  const furyGrad = ctx.createRadialGradient(0, 0, baseR * 0.3, 0, 0, baseR * 1.75);
  furyGrad.addColorStop(0, 'rgba(225, 29, 72, 0.34)');
  furyGrad.addColorStop(0.55, 'rgba(192, 38, 211, 0.24)');
  furyGrad.addColorStop(1, 'rgba(192, 38, 211, 0)');
  ctx.fillStyle = furyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, baseR * 1.75, baseR * 1.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Anéis pulsantes carmesim e magenta
  ctx.strokeStyle = `rgba(244, 63, 94, ${0.55 + pulseA * 0.38})`;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, baseR * (1.32 + pulseA * 0.16), baseR * (0.9 + pulseA * 0.11), 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(232, 121, 249, ${0.48 + pulseB * 0.42})`;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.ellipse(0, 0, baseR * (1.52 + pulseB * 0.14), baseR * (1.04 + pulseB * 0.1), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Centelhas ascendentes de fúria
  for (let i = 0; i < 6; i += 1) {
    const phase = (nowSec * 1.65 + i * 0.17) % 1;
    const sx = Math.sin(i * 1.9 + nowSec * 4.5) * baseR * 0.95;
    const sy = baseR * 0.25 - phase * baseR * 1.9;
    ctx.globalAlpha = 1 - phase;
    ctx.fillStyle = i % 2 === 0 ? '#fda4af' : '#f0abfc';
    ctx.beginPath();
    ctx.arc(sx, sy, (2.2 + (1 - phase) * 1.8) * Math.min(1.4, unitScale * 0.8), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawTier3ChargeTelegraph(ctx, x, y, unitScale, entity) {
  const cs = entity.chargeState;
  if (!cs || cs.phase !== 'windup') return;

  const dirX = Number.isFinite(cs.dirX) ? cs.dirX : Math.cos(entity.facingAngle || 0);
  const dirY = Number.isFinite(cs.dirY) ? cs.dirY : Math.sin(entity.facingAngle || 0);
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const angle = Math.atan2(ny, nx);

  const duration = cs.windupDuration || 0.55;
  const remaining = Math.max(0, cs.windupTimer ?? 0);
  const progress = clamp01(1 - remaining / duration);
  const corridorLen = 220;
  const halfW = 19 * unitScale;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Corredor de alerta vermelho/âmbar no chão
  const laneGrad = ctx.createLinearGradient(0, 0, corridorLen, 0);
  laneGrad.addColorStop(0, `rgba(220, 38, 38, ${0.16 + progress * 0.16})`);
  laneGrad.addColorStop(0.75, `rgba(245, 158, 11, ${0.22 + progress * 0.18})`);
  laneGrad.addColorStop(1, 'rgba(251, 146, 60, 0.05)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, -halfW, corridorLen, halfW * 2);

  // Preenchimento de progresso avançando pelo corredor
  ctx.fillStyle = `rgba(248, 113, 113, ${0.18 + progress * 0.18})`;
  ctx.fillRect(0, -halfW * 0.72, corridorLen * progress, halfW * 1.44);

  // Bordas tracejadas do corredor
  ctx.strokeStyle = progress > 0.75 ? 'rgba(253, 224, 71, 0.92)' : 'rgba(248, 113, 113, 0.88)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(0, -halfW);
  ctx.lineTo(corridorLen, -halfW);
  ctx.moveTo(0, halfW);
  ctx.lineTo(corridorLen, halfW);
  ctx.stroke();

  // Seta central tracejada
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(corridorLen - 12, 0);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ponta da seta
  ctx.fillStyle = progress > 0.72 ? '#fde047' : '#fb923c';
  ctx.beginPath();
  ctx.moveTo(corridorLen, 0);
  ctx.lineTo(corridorLen - 18, -10);
  ctx.lineTo(corridorLen - 14, 0);
  ctx.lineTo(corridorLen - 18, 10);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawTier3ChargeStreak(ctx, x, y, unitScale, entity) {
  const cs = entity.chargeState;
  if (!cs || cs.phase !== 'charging') return;

  const dirX = Number.isFinite(cs.dirX) ? cs.dirX : Math.cos(entity.facingAngle || 0);
  const dirY = Number.isFinite(cs.dirY) ? cs.dirY : Math.sin(entity.facingAngle || 0);
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const px = -ny;
  const py = nx;

  for (let i = 3; i >= 1; i -= 1) {
    const dist = i * 16 * unitScale;
    const alpha = 0.28 - i * 0.06;
    ctx.save();
    ctx.translate(x - nx * dist, y - ny * dist);
    ctx.fillStyle = `rgba(248, 113, 113, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22 * unitScale, 16 * unitScale, Math.atan2(ny, nx), 0, Math.PI * 2);
    ctx.fill();
    drawMonsterFigure(ctx, entity, unitScale, 0.34 - i * 0.08);
    ctx.restore();
  }

  // Riscos de velocidade
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (const side of [-1, 0, 1]) {
    const ox = px * side * 12 * unitScale;
    const oy = py * side * 12 * unitScale;
    ctx.beginPath();
    ctx.moveTo(x + ox - nx * 14 * unitScale, y + oy - ny * 14 * unitScale);
    ctx.lineTo(x + ox - nx * 56 * unitScale, y + oy - ny * 56 * unitScale);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRangedAimLine(ctx, x, y, unitScale, entity) {
  const rs = entity.rangedState;
  if (entity.archetype !== 'ranged' || !rs || rs.phase !== 'windup') return;

  const aimAngle = Number.isFinite(rs.aimAngle) ? rs.aimAngle : entity.facingAngle || 0;
  const duration = rs.windupDuration || 0.55;
  const remaining = Math.max(0, rs.windupTimer ?? 0);
  const progress = clamp01(1 - remaining / duration);
  const palette = entity.element ? ELEMENT_RENDER_PALETTE[entity.element] : null;
  const lineColor = palette ? palette.ringRgba : `rgba(251, 113, 133, ${0.5 + progress * 0.4})`;

  const startDist = 22 * unitScale;
  const aimLen = 285;
  const sx = x + Math.cos(aimAngle) * startDist;
  const sy = y + Math.sin(aimAngle) * startDist;
  const ex = x + Math.cos(aimAngle) * aimLen;
  const ey = y + Math.sin(aimAngle) * aimLen;

  ctx.save();
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.8 + progress * 1.4;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawRangedChargeOrb(ctx, x, y, unitScale, entity) {
  const rs = entity.rangedState;
  if (entity.archetype !== 'ranged' || !rs || rs.phase !== 'windup') return;

  const aimAngle = Number.isFinite(rs.aimAngle) ? rs.aimAngle : entity.facingAngle || 0;
  const duration = rs.windupDuration || 0.55;
  const remaining = Math.max(0, rs.windupTimer ?? 0);
  const progress = clamp01(1 - remaining / duration);
  const palette = entity.element ? ELEMENT_RENDER_PALETTE[entity.element] : null;

  const orbX = x + Math.cos(aimAngle) * 23 * unitScale;
  const orbY = y - 4 * unitScale + Math.sin(aimAngle) * 23 * unitScale;
  const orbR = (4 + 7.5 * progress) * unitScale;

  ctx.save();
  ctx.translate(orbX, orbY);

  const glowGrad = ctx.createRadialGradient(0, 0, orbR * 0.2, 0, 0, orbR * 2.1);
  glowGrad.addColorStop(0, palette ? palette.coreSafe : '#ffe4e6');
  glowGrad.addColorStop(0.5, palette ? palette.ringRgba : 'rgba(251, 113, 133, 0.72)');
  glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(0, 0, orbR * 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette ? palette.fillSafe : '#fb7185';
  ctx.beginPath();
  ctx.arc(0, 0, orbR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, orbR * 0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawElementalVectorIcon(ctx, elemKey, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (elemKey === 'fire') {
    // Chama estilizada
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(0, -5.2);
    ctx.bezierCurveTo(3.6, -2.5, 4.4, 0.8, 3.2, 3.3);
    ctx.quadraticCurveTo(1.8, 5.2, 0, 5.2);
    ctx.quadraticCurveTo(-1.8, 5.2, -3.2, 3.3);
    ctx.bezierCurveTo(-4.4, 0.8, -3.0, -2.0, -0.8, -3.6);
    ctx.lineTo(-0.4, -2.0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(0, -1.6);
    ctx.quadraticCurveTo(1.9, 0.8, 1.3, 3.2);
    ctx.quadraticCurveTo(0, 4.2, -1.3, 3.2);
    ctx.quadraticCurveTo(-1.9, 0.8, 0, -1.6);
    ctx.closePath();
    ctx.fill();
  } else if (elemKey === 'ice') {
    // Cristal / floco de 3 eixos
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI) / 3;
      const dx = Math.cos(a) * 4.5;
      const dy = Math.sin(a) * 4.5;
      ctx.beginPath();
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
      ctx.stroke();
    }
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(0, -2.2);
    ctx.lineTo(2.2, 0);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-2.2, 0);
    ctx.closePath();
    ctx.fill();
  } else if (elemKey === 'lightning') {
    // Raio em zigue-zague
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(1.2, -5.2);
    ctx.lineTo(-3.2, 0.4);
    ctx.lineTo(-0.2, 0.4);
    ctx.lineTo(-1.6, 5.2);
    ctx.lineTo(3.4, -0.6);
    ctx.lineTo(0.4, -0.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.moveTo(0.8, -3.5);
    ctx.lineTo(-1.6, -0.2);
    ctx.lineTo(0.2, -0.2);
    ctx.lineTo(-0.6, 2.8);
    ctx.lineTo(1.8, -0.2);
    ctx.lineTo(0.1, -0.2);
    ctx.closePath();
    ctx.fill();
  } else if (elemKey === 'poison') {
    // Gota tóxica estilizada
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(0, -5.0);
    ctx.bezierCurveTo(3.2, -1.2, 3.8, 1.8, 2.4, 3.6);
    ctx.quadraticCurveTo(0, 5.4, -2.4, 3.6);
    ctx.bezierCurveTo(-3.8, 1.8, -3.2, -1.2, 0, -5.0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#bbf7d0';
    ctx.beginPath();
    ctx.arc(-1.1, 1.4, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawElementalBadge(ctx, x, y, unitScale, entity, showHpBar) {
  const elemKey = entity.element;
  const meta = elemKey ? ELEMENT_METADATA[elemKey] : null;
  const palette = elemKey ? ELEMENT_RENDER_PALETTE[elemKey] : null;
  if (!meta || !palette) return;

  const hasBar = Boolean(showHpBar && (entity.maxHp || 0) > 0);
  const barW = (entity.isBoss ? 76 : 38) * Math.min(1.4, Math.max(0.95, unitScale * 0.88));
  const barH = entity.isBoss ? 7 : 5;
  const barY = y - 38 * unitScale;

  const pillW = 19;
  const pillH = 15;
  const pillX = hasBar ? x - barW * 0.5 - pillW - 4 : x - pillW * 0.5;
  const pillY = hasBar ? barY + barH * 0.5 - pillH * 0.5 : y - 46 * unitScale;

  ctx.save();
  ctx.fillStyle = palette.pillBg;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 5);
  ctx.fill();

  // Contorno externo de tinta dark-cute (#070508)
  ctx.strokeStyle = '#070508';
  ctx.lineWidth = 2.4;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 5);
  ctx.stroke();

  // Filete interno colorido do elemento
  ctx.strokeStyle = palette.pillBorder;
  ctx.lineWidth = 1.1;
  drawRoundedRectPath(ctx, pillX + 0.6, pillY + 0.6, pillW - 1.2, pillH - 1.2, 4);
  ctx.stroke();

  drawElementalVectorIcon(ctx, elemKey, pillX + pillW * 0.5, pillY + pillH * 0.5);
  ctx.restore();
}

function drawStatusEffects(ctx, x, y, unitScale, entity) {
  const burnTimer = entity.burnTimer || 0;
  const slowTimer = entity.slowTimer || 0;
  const poisonTimer = entity.poisonTimer || 0;
  const lightningFlashTimer = entity.lightningFlashTimer || 0;
  const r = 26 * unitScale;

  if (burnTimer > 0) {
    ctx.save();
    ctx.translate(x, y);
    const flicker = 0.5 + 0.5 * Math.sin(burnTimer * 22);
    const grad = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.25);
    grad.addColorStop(0, 'rgba(251, 146, 60, 0)');
    grad.addColorStop(0.65, `rgba(249, 115, 22, ${0.26 + flicker * 0.16})`);
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Brasas subindo
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 3; i += 1) {
      const phase = (burnTimer * 3.5 + i * 2.1) % 1;
      const ex = Math.sin(i * 2.4 + burnTimer * 6) * r * 0.55;
      const ey = r * 0.3 - phase * r * 1.35;
      ctx.globalAlpha = 1 - phase;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.3 * unitScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (slowTimer > 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 2.2 * unitScale;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pequenos cristais glaciais
    ctx.fillStyle = '#bae6fd';
    for (let i = 0; i < 4; i += 1) {
      const a = slowTimer * 1.4 + (i * Math.PI) / 2;
      const gx = Math.cos(a) * r * 0.96;
      const gy = Math.sin(a) * r * 0.96;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 3.5 * unitScale);
      ctx.lineTo(gx + 2.5 * unitScale, gy);
      ctx.lineTo(gx, gy + 3.5 * unitScale);
      ctx.lineTo(gx - 2.5 * unitScale, gy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  if (poisonTimer > 0) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 0.5 + 0.5 * Math.sin(poisonTimer * 8);
    const poisonGrad = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.2);
    poisonGrad.addColorStop(0, 'rgba(34, 197, 94, 0)');
    poisonGrad.addColorStop(0.7, `rgba(34, 197, 94, ${0.2 + pulse * 0.12})`);
    poisonGrad.addColorStop(1, 'rgba(21, 128, 61, 0)');
    ctx.fillStyle = poisonGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(74, 222, 128, ${0.65 + pulse * 0.25})`;
    ctx.lineWidth = 2 * unitScale;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
    ctx.stroke();

    // Bolhas tóxicas subindo
    for (let i = 0; i < 4; i += 1) {
      const phase = (poisonTimer * 2.2 + i * 0.27) % 1;
      const bx = Math.cos(i * 1.8 + poisonTimer * 3.5) * r * 0.62;
      const by = r * 0.4 - phase * r * 1.4;
      const br = (2.1 + Math.sin(phase * Math.PI) * 1.5) * unitScale;
      ctx.globalAlpha = (1 - phase) * 0.9;
      ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#bbf7d0';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (lightningFlashTimer > 0) {
    ctx.save();
    ctx.translate(x, y);
    const intensity = clamp01(lightningFlashTimer * 5);
    const shockGrad = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.35);
    shockGrad.addColorStop(0, `rgba(254, 249, 195, ${0.35 * intensity})`);
    shockGrad.addColorStop(0.6, `rgba(250, 204, 21, ${0.26 * intensity})`);
    shockGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = shockGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
    ctx.fill();

    // Arcos elétricos crepitantes
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 4; i += 1) {
      const baseAngle = lightningFlashTimer * 36 + (i * Math.PI) / 2;
      const r0 = r * 0.62;
      const r1 = r * 0.96;
      const r2 = r * 1.24;
      ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#facc15';
      ctx.lineWidth = (2.4 - (i % 2) * 0.7) * unitScale;
      ctx.globalAlpha = 0.75 + 0.25 * intensity;
      ctx.beginPath();
      ctx.moveTo(Math.cos(baseAngle) * r0, Math.sin(baseAngle) * r0);
      ctx.lineTo(Math.cos(baseAngle + 0.28) * r1, Math.sin(baseAngle + 0.28) * r1);
      ctx.lineTo(Math.cos(baseAngle - 0.14) * r2, Math.sin(baseAngle - 0.14) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawEntityHpBar(ctx, x, y, unitScale, entity) {
  const maxHp = entity.maxHp || 0;
  if (maxHp <= 0) return;
  const hp = Math.max(0, entity.hp ?? maxHp);
  const ratio = clamp01(hp / maxHp);

  const barW = (entity.isBoss ? 76 : 38) * Math.min(1.4, Math.max(0.95, unitScale * 0.88));
  const barH = entity.isBoss ? 7 : 5;
  const barX = x - barW * 0.5;
  const barY = y - 38 * unitScale;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 20, 0.84)';
  drawRoundedRectPath(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 3);
  ctx.fill();

  ctx.fillStyle = entity.isBoss ? '#d946ef' : entity.tierIndex === 2 ? '#ef4444' : '#f97316';
  if (ratio > 0) {
    drawRoundedRectPath(ctx, barX, barY, Math.max(2, barW * ratio), barH, 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 3);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renderiza o jogador, inimigos ou chefe utilizando peças modulares Kenney
 * com fallback geométrico limpo em Canvas 2D quando necessário.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} entity
 * @param {Object} [options]
 */
function drawSpawnRift(ctx, x, y, unitScale, entity) {
  const remaining = Math.max(0, entity.spawnAnimTimer || 0);
  if (remaining <= 0) return;

  const progress = clamp01(1 - remaining / ENEMY_SPAWN_ANIM_DURATION);
  const open = Math.sin(progress * Math.PI);
  const w = (18 + open * 16) * unitScale;
  const h = (5 + open * 7) * unitScale;

  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.translate(x, y + 18 * unitScale);

  // Fenda sombria irregular no chão (NUNCA usa rgba(5, 4, 14, ...) com razão 20/8.5)
  ctx.globalAlpha = baseAlpha * (0.75 * open);
  ctx.fillStyle = 'rgba(7, 5, 8, 0.88)';
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.quadraticCurveTo(-w * 0.45, -h, 0, -h * 0.7);
  ctx.quadraticCurveTo(w * 0.45, -h, w, 0);
  ctx.quadraticCurveTo(w * 0.45, h, 0, h * 0.7);
  ctx.quadraticCurveTo(-w * 0.45, h, -w, 0);
  ctx.closePath();
  ctx.fill();

  // Contorno místico da fenda
  const elemColor = entity.element && ELEMENT_RENDER_PALETTE[entity.element]
    ? ELEMENT_RENDER_PALETTE[entity.element].ringRgba
    : 'rgba(192, 132, 252, 0.75)';
  ctx.strokeStyle = elemColor;
  ctx.lineWidth = 1.8 * unitScale;
  ctx.stroke();

  // Poeira sombria expandindo
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI * 2 * i) / 6 + 0.35;
    const dist = (6 + progress * 24) * unitScale;
    const px = Math.cos(a) * dist;
    const py = Math.sin(a) * dist * 0.45 - progress * 8 * unitScale;
    const pr = (3.4 * (1 - progress * 0.65)) * unitScale;
    ctx.globalAlpha = baseAlpha * (1 - progress) * 0.72;
    ctx.fillStyle = i % 2 === 0 ? '#1c1320' : '#070508';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.8, pr), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAmbushWindupTelegraph(ctx, x, y, unitScale, entity) {
  const as = entity.ambushState;
  if (!as || as.phase !== 'windup') return;

  const dirX = Number.isFinite(as.dirX) ? as.dirX : Math.cos(entity.facingAngle || 0);
  const dirY = Number.isFinite(as.dirY) ? as.dirY : Math.sin(entity.facingAngle || 0);
  const len = Math.hypot(dirX, dirY) || 1;
  const angle = Math.atan2(dirY / len, dirX / len);

  const duration = as.windupDuration || FLANKER_AI_CONFIG.ambushWindup || 0.35;
  const remaining = Math.max(0, as.windupTimer ?? 0);
  const progress = clamp01(1 - remaining / duration);
  const wedgeLen = 82 * unitScale;
  const halfW = 14 * unitScale;

  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.translate(x, y + 6 * unitScale);
  ctx.rotate(angle);

  // Cunha carmesim curta no chão
  const grad = ctx.createLinearGradient(8 * unitScale, 0, wedgeLen, 0);
  grad.addColorStop(0, `rgba(225, 29, 72, ${0.26 + progress * 0.24})`);
  grad.addColorStop(0.75, `rgba(244, 63, 94, ${0.34 + progress * 0.26})`);
  grad.addColorStop(1, 'rgba(244, 63, 94, 0.06)');
  ctx.globalAlpha = baseAlpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(8 * unitScale, -halfW * 0.45);
  ctx.lineTo(wedgeLen - 12 * unitScale, -halfW);
  ctx.lineTo(wedgeLen, 0);
  ctx.lineTo(wedgeLen - 12 * unitScale, halfW);
  ctx.lineTo(8 * unitScale, halfW * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = progress > 0.68 ? '#fda4af' : '#f43f5e';
  ctx.lineWidth = 2.0 * unitScale;
  ctx.stroke();

  // Seta indicadora avançando na cunha
  const tipX = 18 * unitScale + (wedgeLen - 20 * unitScale) * progress;
  ctx.fillStyle = '#fff1f2';
  ctx.beginPath();
  ctx.moveTo(tipX, 0);
  ctx.lineTo(tipX - 11 * unitScale, -6.5 * unitScale);
  ctx.lineTo(tipX - 7.5 * unitScale, 0);
  ctx.lineTo(tipX - 11 * unitScale, 6.5 * unitScale);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawAmbushLungeTrail(ctx, x, y, unitScale, entity) {
  const as = entity.ambushState;
  if (!as || as.phase !== 'lunging') return;

  const dirX = Number.isFinite(as.dirX) ? as.dirX : Math.cos(entity.facingAngle || 0);
  const dirY = Number.isFinite(as.dirY) ? as.dirY : Math.sin(entity.facingAngle || 0);
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const px = -ny;
  const py = nx;

  for (let i = 2; i >= 1; i -= 1) {
    const dist = i * 14 * unitScale;
    ctx.save();
    ctx.translate(x - nx * dist, y - ny * dist);
    ctx.fillStyle = i === 1 ? 'rgba(225, 29, 72, 0.28)' : 'rgba(7, 5, 8, 0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20 * unitScale, 14 * unitScale, Math.atan2(ny, nx), 0, Math.PI * 2);
    ctx.fill();
    drawMonsterFigure(ctx, entity, unitScale, 0.36 - i * 0.10);
    ctx.restore();
  }

  // Traços curtos de estocada carmesim
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
  ctx.lineWidth = 2.2 * unitScale;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const ox = px * side * 11 * unitScale;
    const oy = py * side * 11 * unitScale;
    ctx.beginPath();
    ctx.moveTo(x + ox - nx * 10 * unitScale, y + oy - ny * 10 * unitScale);
    ctx.lineTo(x + ox - nx * 40 * unitScale, y + oy - ny * 40 * unitScale);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawMonster(ctx, entity, options = {}) {
  if (!ctx || !entity) return;

  const x = entity.x ?? 0;
  const y = entity.y ?? 0;
  const radius = entity.radius || 26;
  const explicitScale = options.scale;

  let tierFallbackScale = 1;
  if (explicitScale === undefined && !entity.isBoss && radius <= 27) {
    if (entity.tierIndex === 1) tierFallbackScale = 1.12;
    else if (entity.tierIndex === 2) tierFallbackScale = 1.25;
  }

  const unitScale = (radius / 26) * (explicitScale ?? 1) * tierFallbackScale;
  const facingAngle = Number.isFinite(entity.facingAngle) ? entity.facingAngle : 0;
  const deathProgress = clamp01(entity.deathAnimProgress || 0);
  const isDying = deathProgress > 0;

  // 1. Telegrafos de solo (slam do chefe, investida Tier 3, emboscada e linha de mira ranged)
  if (!isDying) {
    if (entity.bossState) {
      drawBossTelegraph(ctx, x, y, entity.bossState);
    }
    if (entity.chargeState?.phase === 'windup') {
      drawTier3ChargeTelegraph(ctx, x, y, unitScale, entity);
    }
    if (entity.ambushState?.phase === 'windup') {
      drawAmbushWindupTelegraph(ctx, x, y, unitScale, entity);
    }
    if (entity.archetype === 'ranged' && entity.rangedState?.phase === 'windup') {
      drawRangedAimLine(ctx, x, y, unitScale, entity);
    }
  }

  // 2. Auras de Tier / Chefe / Fúria / Elemental no solo + fenda de surgimento
  drawTierOrBossAura(ctx, x, y, unitScale, entity.tierIndex, Boolean(entity.isBoss), entity.walkCycle);
  if (entity.isBoss && entity.bossState?.isEnraged) {
    drawBossFuryAura(ctx, x, y, unitScale, entity);
  }
  if (entity.element && ELEMENT_METADATA[entity.element]) {
    drawElementalAura(ctx, x, y, unitScale, entity.element, entity.walkCycle);
  }
  if (!isDying && (entity.spawnAnimTimer || 0) > 0) {
    drawSpawnRift(ctx, x, y, unitScale, entity);
  }

  // 3. Sombra oval de contato no chão (elipse primária preservada para rastreamento CDP quando deathAnimProgress === 0)
  if (!isDying) {
    ctx.save();
    // Halo externo suave dark-cute (#070508, razão 25/10 != 20/8.5 para não interferir no hook CDP)
    ctx.fillStyle = 'rgba(7, 5, 8, 0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 20 * unitScale, 25 * unitScale, 10 * unitScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sombra primária exigida pelo contrato CDP (rgba(5, 4, 14, ...) e razão 20 / 8.5)
    ctx.fillStyle = 'rgba(5, 4, 14, 0.44)';
    ctx.beginPath();
    ctx.ellipse(x, y + 20 * unitScale, 20 * unitScale, 8.5 * unitScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (deathProgress < 0.98) {
    const deathScale = 1 - deathProgress * 0.6;
    ctx.save();
    ctx.fillStyle = `rgba(7, 5, 8, ${(0.22 * (1 - deathProgress)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 20 * unitScale, 25 * unitScale * deathScale, 10 * unitScale * deathScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(5, 4, 14, ${(0.44 * (1 - deathProgress)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 20 * unitScale, 20 * unitScale * deathScale, 8.5 * unitScale * deathScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Rastro translúcido durante o dash, investida Tier 3 ou estocada de emboscada
  if (!isDying) {
    if (entity.isDashing) {
      const dx = Math.cos(facingAngle);
      const dy = Math.sin(facingAngle);
      for (let i = 2; i >= 1; i -= 1) {
        const dist = i * 14 * unitScale;
        ctx.save();
        ctx.translate(x - dx * dist, y - dy * dist);
        ctx.fillStyle = `rgba(56, 189, 248, ${0.26 - i * 0.08})`;
        ctx.beginPath();
        ctx.arc(0, -2 * unitScale, 22 * unitScale, 0, Math.PI * 2);
        ctx.fill();
        drawMonsterFigure(ctx, entity, unitScale, 0.32 - i * 0.09);
        ctx.restore();
      }
    } else if (entity.chargeState?.phase === 'charging') {
      drawTier3ChargeStreak(ctx, x, y, unitScale, entity);
    } else if (entity.ambushState?.phase === 'lunging') {
      drawAmbushLungeTrail(ctx, x, y, unitScale, entity);
    }
  }

  // 5. Monstro principal (ctx.translate(x, y) antes de spawn/recoil/morte para preservar runMonsterAlphaRegression)
  ctx.save();
  if (!isDying) {
    if ((entity.invulnTimer || 0) > 0 && !entity.isDashing) {
      const blink = Math.sin(entity.invulnTimer * 38) > 0 ? 0.45 : 0.92;
      ctx.globalAlpha = blink;
    } else if (entity.isDashing) {
      ctx.globalAlpha = 0.88;
    }
  }
  ctx.translate(x, y);
  if (isDying) {
    ctx.rotate(deathProgress * Math.PI * 6);
    const shrink = Math.max(0.05, 1 - Math.pow(deathProgress, 0.85) * 0.92);
    ctx.scale(shrink, shrink);
    ctx.globalAlpha *= Math.max(0, 1 - Math.pow(deathProgress, 1.35));
  } else {
    // Escala elástica e fade-in no surgimento (0.28 -> 1.0)
    if ((entity.spawnAnimTimer || 0) > 0) {
      const spawnProgress = clamp01(1 - entity.spawnAnimTimer / ENEMY_SPAWN_ANIM_DURATION);
      const elastic = 1 + Math.sin(spawnProgress * Math.PI * 1.45) * (1 - spawnProgress) * 0.22;
      const baseScale = 0.28 + 0.72 * (1 - Math.pow(1 - spawnProgress, 2.2)) * elastic;
      const sx = baseScale * (1 - (1 - spawnProgress) * 0.12 * Math.cos(spawnProgress * Math.PI * 2));
      const sy = baseScale * (1 + (1 - spawnProgress) * 0.14 * Math.cos(spawnProgress * Math.PI * 2));
      ctx.scale(sx, sy);
      ctx.globalAlpha *= clamp01(0.18 + spawnProgress * 0.82);
    }
    // Recuo direcional e squash-and-stretch elástico no impacto
    if ((entity.hitRecoilTimer || 0) > 0) {
      const recoilProgress = clamp01(1 - entity.hitRecoilTimer / ENEMY_HIT_RECOIL_DURATION);
      const impulse = Math.sin(recoilProgress * Math.PI);
      const dirX = Number.isFinite(entity.hitRecoilDirX) ? entity.hitRecoilDirX : 0;
      const dirY = Number.isFinite(entity.hitRecoilDirY) ? entity.hitRecoilDirY : 0;
      const mag = Math.hypot(dirX, dirY);
      if (mag > 0.001) {
        const offsetDist = 7.5 * unitScale * impulse * (1 - recoilProgress * 0.35);
        ctx.translate((dirX / mag) * offsetDist, (dirY / mag) * offsetDist);
      }
      const squash = impulse * 0.24;
      ctx.scale(1 + squash, 1 - squash * 0.82);
    }
  }
  drawMonsterFigure(ctx, entity, unitScale, 1);
  ctx.restore();

  // 6. Orbe carregando para disparo ranged
  if (!isDying && entity.archetype === 'ranged' && entity.rangedState?.phase === 'windup') {
    drawRangedChargeOrb(ctx, x, y, unitScale, entity);
  }

  // 7. Efeitos de status (queimadura, lentidão, veneno, choque elétrico)
  if (
    !isDying &&
    ((entity.burnTimer || 0) > 0 ||
      (entity.slowTimer || 0) > 0 ||
      (entity.poisonTimer || 0) > 0 ||
      (entity.lightningFlashTimer || 0) > 0)
  ) {
    drawStatusEffects(ctx, x, y, unitScale, entity);
  }

  // 8. Barra de HP acima dos inimigos
  if (options.showHpBar) {
    drawEntityHpBar(ctx, x, y, unitScale, entity);
  }

  // 9. Ícone elemental ao lado da barra de HP (ou acima da cabeça)
  if (entity.element && ELEMENT_METADATA[entity.element]) {
    drawElementalBadge(ctx, x, y, unitScale, entity, options.showHpBar);
  }
}
