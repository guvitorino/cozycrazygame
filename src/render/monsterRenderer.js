import { getMonsterPartPath } from '../config/contract.js';
import { getImage } from '../engine/assets.js';

const COLOR_HEX_MAP = Object.freeze({
  blue: '#3b82f6',
  dark: '#4b5563',
  green: '#22c55e',
  red: '#ef4444',
  white: '#e2e8f0',
  yellow: '#eab308',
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
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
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
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, -w * 0.5, -2 * unitScale, w, h, w * 0.45);
    ctx.fill();
    ctx.stroke();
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
  if (ghostAlpha < 1) {
    ctx.globalAlpha *= ghostAlpha;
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
    ctx.strokeStyle = entity.isBoss ? '#facc15' : entity.tierIndex === 2 ? '#ef4444' : '#f59e0b';
    ctx.lineWidth = (entity.isBoss ? 3.2 : 2.2) * unitScale;
    ctx.beginPath();
    ctx.ellipse(0, bodyY, bodyW * 0.53, bodyH * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (bodyImg) {
    ctx.drawImage(bodyImg, -bodyW * 0.5, bodyY - bodyH * 0.5, bodyW, bodyH);
  } else {
    // Fallback geométrico Canvas 2D
    const bodyGrad = ctx.createRadialGradient(-bodyW * 0.14, bodyY - bodyH * 0.18, bodyW * 0.08, 0, bodyY, bodyW * 0.56);
    bodyGrad.addColorStop(0, mainColor);
    bodyGrad.addColorStop(1, darkColor);
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.5, 2 * unitScale);
    drawRoundedRectPath(ctx, -bodyW * 0.48, bodyY - bodyH * 0.48, bodyW * 0.96, bodyH * 0.96, bodyW * 0.34);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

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
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;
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
      ctx.beginPath();
      ctx.arc(ex, eyeY, 4.5 * unitScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex + lookX * 1.4 * unitScale, eyeY + lookY * 1.4 * unitScale, 2.2 * unitScale, 0, Math.PI * 2);
      ctx.fill();
    }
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

function drawStatusEffects(ctx, x, y, unitScale, entity) {
  const burnTimer = entity.burnTimer || 0;
  const slowTimer = entity.slowTimer || 0;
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

  // 1. Anel telegrafado do Chefe antes do slam
  if (entity.bossState) {
    drawBossTelegraph(ctx, x, y, entity.bossState);
  }

  // 2. Auras de Tier / Chefe no solo
  drawTierOrBossAura(ctx, x, y, unitScale, entity.tierIndex, Boolean(entity.isBoss), entity.walkCycle);

  // 3. Sombra projetada no chão
  ctx.save();
  ctx.fillStyle = 'rgba(5, 4, 14, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + 20 * unitScale, 20 * unitScale, 8.5 * unitScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. Rastro translúcido ciano durante o dash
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
  }

  // 5. Monstro principal (com piscada de invulnerabilidade)
  ctx.save();
  if ((entity.invulnTimer || 0) > 0 && !entity.isDashing) {
    const blink = Math.sin(entity.invulnTimer * 38) > 0 ? 0.45 : 0.92;
    ctx.globalAlpha = blink;
  } else if (entity.isDashing) {
    ctx.globalAlpha = 0.88;
  }
  ctx.translate(x, y);
  drawMonsterFigure(ctx, entity, unitScale, 1);
  ctx.restore();

  // 6. Efeitos de queimadura e lentidão glacial
  if ((entity.burnTimer || 0) > 0 || (entity.slowTimer || 0) > 0) {
    drawStatusEffects(ctx, x, y, unitScale, entity);
  }

  // 7. Barra de HP acima dos inimigos
  if (options.showHpBar) {
    drawEntityHpBar(ctx, x, y, unitScale, entity);
  }
}
