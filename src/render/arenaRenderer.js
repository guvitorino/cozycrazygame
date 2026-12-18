import { ARENA_HEIGHT, ARENA_PADDING, ARENA_WIDTH } from '../config/contract.js';
import { getImage } from '../engine/assets.js';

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

function getPropTargetSize(path, img) {
  const lower = (path || '').toLowerCase();
  const aspect = img ? img.width / Math.max(1, img.height) : 1;

  if (lower.includes('/flat/hills') || lower.includes('/flat/mountain') || lower.includes('pointy_mountains')) {
    const h = 44;
    return { w: h * aspect, h, sway: 0 };
  }
  if (lower.includes('moon') || lower.includes('sun')) {
    return { w: 46, h: 46, sway: 0.4 };
  }
  if (lower.includes('castle') || lower.includes('tower') || lower.includes('piramid') || lower.includes('temple')) {
    const maxDim = 66;
    return img && img.width >= img.height
      ? { w: maxDim, h: maxDim / aspect, sway: 0 }
      : { w: maxDim * aspect, h: maxDim, sway: 0 };
  }
  if (lower.includes('tree')) {
    const h = 64;
    return { w: h * aspect, h, sway: 1.5 };
  }
  if (lower.includes('fence')) {
    const w = 52;
    return { w, h: w / aspect, sway: 0 };
  }
  // Grass e pequenos detalhes
  return { w: 26, h: 26 / Math.max(0.5, aspect), sway: 2.2 };
}

function drawPropFallback(ctx, path, x, y, borderColor) {
  const lower = (path || '').toLowerCase();
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = borderColor || '#64748b';
  ctx.globalAlpha = 0.55;

  if (lower.includes('tree')) {
    ctx.fillStyle = '#3f2e21';
    ctx.fillRect(-3, -6, 6, 14);
    ctx.fillStyle = borderColor || '#22c55e';
    ctx.beginPath();
    ctx.arc(0, -14, 13, 0, Math.PI * 2);
    ctx.fill();
  } else if (lower.includes('piramid') || lower.includes('mountain')) {
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.lineTo(0, -16);
    ctx.lineTo(18, 12);
    ctx.closePath();
    ctx.fill();
  } else if (lower.includes('castle') || lower.includes('tower')) {
    ctx.fillRect(-14, -14, 28, 26);
    ctx.fillRect(-16, -20, 8, 6);
    ctx.fillRect(-4, -20, 8, 6);
    ctx.fillRect(8, -20, 8, 6);
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 2, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPeripheralProps(ctx, stageConfig, timeSec, bounds) {
  const propPaths = Array.isArray(stageConfig?.propPaths) ? stageConfig.propPaths : [];
  if (propPaths.length === 0) return;

  const { left, top, right, bottom } = bounds;
  const stageSeed = (stageConfig.index || 0) * 1.37;

  // Âncoras estritamente fora da área jogável [left..right, top..bottom]
  const perimeterSlots = [
    { x: left * 0.45, y: top * 0.54 },
    { x: ARENA_WIDTH - left * 0.45, y: top * 0.54 },
    { x: left * 0.44, y: bottom + (ARENA_HEIGHT - bottom) * 0.52 },
    { x: ARENA_WIDTH - left * 0.44, y: bottom + (ARENA_HEIGHT - bottom) * 0.52 },
    { x: ARENA_WIDTH * 0.19, y: top * 0.48 },
    { x: ARENA_WIDTH * 0.81, y: top * 0.48 },
    { x: ARENA_WIDTH * 0.24, y: bottom + (ARENA_HEIGHT - bottom) * 0.56 },
    { x: ARENA_WIDTH * 0.76, y: bottom + (ARENA_HEIGHT - bottom) * 0.56 },
    { x: left * 0.46, y: ARENA_HEIGHT * 0.32 },
    { x: right + (ARENA_WIDTH - right) * 0.54, y: ARENA_HEIGHT * 0.32 },
    { x: left * 0.46, y: ARENA_HEIGHT * 0.68 },
    { x: right + (ARENA_WIDTH - right) * 0.54, y: ARENA_HEIGHT * 0.68 },
  ];

  ctx.save();
  for (let i = 0; i < perimeterSlots.length; i += 1) {
    const slot = perimeterSlots[i];
    const propPath = propPaths[(i + (stageConfig.index || 0)) % propPaths.length];
    const img = getImage(propPath);
    const size = getPropTargetSize(propPath, img);
    const swayOffset = size.sway > 0 ? Math.sin(timeSec * 1.6 + i * 0.9 + stageSeed) * size.sway : 0;

    ctx.save();
    ctx.translate(slot.x, slot.y);
    if (swayOffset !== 0) {
      ctx.rotate(swayOffset * 0.025);
    }
    ctx.globalAlpha = 0.88;

    if (img) {
      ctx.drawImage(img, -size.w * 0.5, -size.h * 0.5, size.w, size.h);
    } else {
      drawPropFallback(ctx, propPath, 0, 0, stageConfig.borderColor);
    }
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Renderiza o ambiente completo da fase atual na arena lógica 1280x720.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} stageConfig
 * @param {number} [timeSec=0]
 */
export function drawArena(ctx, stageConfig, timeSec = 0) {
  if (!ctx || !stageConfig) return;

  const groundColor = stageConfig.groundColor || '#1e1b2e';
  const borderColor = stageConfig.borderColor || '#a78bfa';
  const tintColor = stageConfig.tintColor || '#6d28d9';
  const tintAlpha = Number.isFinite(stageConfig.tintAlpha) ? stageConfig.tintAlpha : 0.2;

  const arenaLeft = ARENA_PADDING;
  const arenaTop = ARENA_PADDING + 12;
  const arenaRight = ARENA_WIDTH - ARENA_PADDING;
  const arenaBottom = ARENA_HEIGHT - ARENA_PADDING;
  const arenaW = arenaRight - arenaLeft;
  const arenaH = arenaBottom - arenaTop;

  // 1. Fundo base + imagem da fase em cobertura total (1280x720)
  ctx.save();
  ctx.fillStyle = groundColor;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  const bgImg = getImage(stageConfig.backgroundPath);
  if (bgImg) {
    const scale = Math.max(ARENA_WIDTH / bgImg.width, ARENA_HEIGHT / bgImg.height);
    const drawW = bgImg.width * scale;
    const drawH = bgImg.height * scale;
    const drawX = (ARENA_WIDTH - drawW) * 0.5;
    const drawY = (ARENA_HEIGHT - drawH) * 0.5;
    ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
    bgGrad.addColorStop(0, '#0f0c1d');
    bgGrad.addColorStop(0.5, groundColor);
    bgGrad.addColorStop(1, '#0b0914');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  }

  // 2. Camada atmosférica colorida da fase
  if (tintAlpha > 0) {
    ctx.globalAlpha = tintAlpha;
    ctx.fillStyle = tintColor;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    ctx.globalAlpha = 1;
  }

  // Escurecimento suave nas bordas externas para destacar a arena central
  const outerVignette = ctx.createRadialGradient(
    ARENA_WIDTH * 0.5,
    ARENA_HEIGHT * 0.5,
    ARENA_HEIGHT * 0.25,
    ARENA_WIDTH * 0.5,
    ARENA_HEIGHT * 0.5,
    ARENA_WIDTH * 0.65
  );
  outerVignette.addColorStop(0, 'rgba(8, 6, 18, 0.16)');
  outerVignette.addColorStop(1, 'rgba(5, 4, 12, 0.62)');
  ctx.fillStyle = outerVignette;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // 3. Zona jogável da arena + vinheta do piso
  ctx.save();
  drawRoundedRectPath(ctx, arenaLeft, arenaTop, arenaW, arenaH, 16);
  ctx.clip();

  ctx.fillStyle = 'rgba(10, 8, 22, 0.42)';
  ctx.fillRect(arenaLeft, arenaTop, arenaW, arenaH);

  // Luz focal sutil no centro do piso
  const floorGlow = ctx.createRadialGradient(
    ARENA_WIDTH * 0.5,
    (arenaTop + arenaBottom) * 0.5,
    40,
    ARENA_WIDTH * 0.5,
    (arenaTop + arenaBottom) * 0.5,
    arenaW * 0.52
  );
  floorGlow.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  floorGlow.addColorStop(0.65, 'rgba(0, 0, 0, 0.08)');
  floorGlow.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
  ctx.fillStyle = floorGlow;
  ctx.fillRect(arenaLeft, arenaTop, arenaW, arenaH);

  // Grade tática discreta para leitura de distância/movimento
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  const step = 64;
  ctx.beginPath();
  for (let gx = arenaLeft + step; gx < arenaRight; gx += step) {
    ctx.moveTo(gx, arenaTop);
    ctx.lineTo(gx, arenaBottom);
  }
  for (let gy = arenaTop + step; gy < arenaBottom; gy += step) {
    ctx.moveTo(arenaLeft, gy);
    ctx.lineTo(arenaRight, gy);
  }
  ctx.stroke();

  // Símbolo discreto no centro da arena
  ctx.strokeStyle = borderColor;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ARENA_WIDTH * 0.5, (arenaTop + arenaBottom) * 0.5, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ARENA_WIDTH * 0.5, (arenaTop + arenaBottom) * 0.5, 134, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 4. Props decorativos periféricos (fora dos limites jogáveis)
  drawPeripheralProps(ctx, stageConfig, timeSec, {
    left: arenaLeft,
    top: arenaTop,
    right: arenaRight,
    bottom: arenaBottom,
  });

  // 5. Moldura brilhante nítida nos limites exatos [ARENA_PADDING, ARENA_PADDING + 12] -> [ARENA_WIDTH - ARENA_PADDING, ARENA_HEIGHT - ARENA_PADDING]
  const borderPulse = 0.72 + 0.18 * Math.sin(timeSec * 2.2);

  // Brilho externo em camadas (sem shadowBlur custoso)
  ctx.save();
  ctx.strokeStyle = borderColor;
  ctx.globalAlpha = 0.22 * borderPulse;
  ctx.lineWidth = 10;
  drawRoundedRectPath(ctx, arenaLeft, arenaTop, arenaW, arenaH, 16);
  ctx.stroke();

  ctx.globalAlpha = 0.42 * borderPulse;
  ctx.lineWidth = 5;
  drawRoundedRectPath(ctx, arenaLeft, arenaTop, arenaW, arenaH, 16);
  ctx.stroke();

  // Traço nítido principal
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 2.4;
  drawRoundedRectPath(ctx, arenaLeft, arenaTop, arenaW, arenaH, 16);
  ctx.stroke();

  // Cantoneiras decorativas nos 4 cantos
  const bracket = 18;
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.beginPath();
  // Top-Left
  ctx.moveTo(arenaLeft + 8, arenaTop + bracket + 8);
  ctx.lineTo(arenaLeft + 8, arenaTop + 8);
  ctx.lineTo(arenaLeft + bracket + 8, arenaTop + 8);
  // Top-Right
  ctx.moveTo(arenaRight - bracket - 8, arenaTop + 8);
  ctx.lineTo(arenaRight - 8, arenaTop + 8);
  ctx.lineTo(arenaRight - 8, arenaTop + bracket + 8);
  // Bottom-Left
  ctx.moveTo(arenaLeft + 8, arenaBottom - bracket - 8);
  ctx.lineTo(arenaLeft + 8, arenaBottom - 8);
  ctx.lineTo(arenaLeft + bracket + 8, arenaBottom - 8);
  // Bottom-Right
  ctx.moveTo(arenaRight - bracket - 8, arenaBottom - 8);
  ctx.lineTo(arenaRight - 8, arenaBottom - 8);
  ctx.lineTo(arenaRight - 8, arenaBottom - bracket - 8);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}
