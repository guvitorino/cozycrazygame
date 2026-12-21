import { ARENA_DEBUG, ARENA_HEIGHT, ARENA_PADDING, ARENA_WIDTH } from '../config/contract.js';
import { getImage } from '../engine/assets.js';
import { drawArenaParticles, getStageFloorCanvas } from './arenaThemes.js';

const propInkCache = new Map();
let scratchSilCanvas = null;
let scratchTintCanvas = null;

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

function hexToRgb(hex) {
  if (typeof hex !== 'string') return { r: 7, g: 5, b: 8 };
  const cleaned = hex.trim().replace('#', '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return { r, g, b };
    }
  } else if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return { r, g, b };
    }
  }
  return { r: 7, g: 5, b: 8 };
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

function getTintedInkPropCanvas(propPath, img, propTint, inkBorder, targetWidth) {
  if (typeof document === 'undefined' || !img || !img.width || !img.height) return null;

  const tint = propTint || 'rgba(0, 0, 0, 0)';
  const ink = inkBorder || '#070508';
  const cacheKey = `${propPath}|${tint}|${ink}`;
  const existing = propInkCache.get(cacheKey);
  if (existing) return existing;

  const scale = Math.max(0.12, targetWidth / Math.max(1, img.width));
  const outlineOffset = Math.max(2, Math.min(9, 2.0 / scale));
  const pad = Math.ceil(outlineOffset) + 2;
  const w = img.width + pad * 2;
  const h = img.height + pad * 2;

  if (!scratchSilCanvas) scratchSilCanvas = document.createElement('canvas');
  scratchSilCanvas.width = w;
  scratchSilCanvas.height = h;
  const sCtx = scratchSilCanvas.getContext('2d');
  if (!sCtx) return null;
  sCtx.clearRect(0, 0, w, h);
  sCtx.globalCompositeOperation = 'source-over';
  sCtx.drawImage(img, pad, pad);
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.fillStyle = ink;
  sCtx.fillRect(0, 0, w, h);

  if (!scratchTintCanvas) scratchTintCanvas = document.createElement('canvas');
  scratchTintCanvas.width = w;
  scratchTintCanvas.height = h;
  const tCtx = scratchTintCanvas.getContext('2d');
  if (!tCtx) return null;
  tCtx.clearRect(0, 0, w, h);
  tCtx.globalCompositeOperation = 'source-over';
  tCtx.drawImage(img, pad, pad);
  tCtx.globalCompositeOperation = 'source-atop';
  tCtx.fillStyle = tint;
  tCtx.fillRect(0, 0, w, h);
  tCtx.fillStyle = 'rgba(7, 5, 8, 0.14)';
  tCtx.fillRect(0, 0, w, h);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) return null;

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-0.707, -0.707],
    [0.707, -0.707],
    [-0.707, 0.707],
    [0.707, 0.707],
  ];
  for (let i = 0; i < dirs.length; i += 1) {
    oCtx.drawImage(scratchSilCanvas, dirs[i][0] * outlineOffset, dirs[i][1] * outlineOffset);
  }
  oCtx.drawImage(scratchTintCanvas, 0, 0);

  propInkCache.set(cacheKey, outCanvas);
  return outCanvas;
}

function drawPropFallback(ctx, path, x, y, rimColor, inkBorder) {
  const lower = (path || '').toLowerCase();
  const ink = inkBorder || '#070508';
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = rimColor || '#64748b';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.85;

  if (lower.includes('tree')) {
    ctx.fillStyle = '#3f2e21';
    ctx.fillRect(-3.5, -6, 7, 14);
    ctx.strokeRect(-3.5, -6, 7, 14);
    ctx.fillStyle = rimColor || '#22c55e';
    ctx.beginPath();
    ctx.arc(0, -14, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (lower.includes('piramid') || lower.includes('mountain')) {
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.lineTo(0, -16);
    ctx.lineTo(18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (lower.includes('castle') || lower.includes('tower')) {
    ctx.fillRect(-14, -14, 28, 26);
    ctx.strokeRect(-14, -14, 28, 26);
    for (const bx of [-16, -4, 8]) {
      ctx.fillRect(bx, -20, 8, 6);
      ctx.strokeRect(bx, -20, 8, 6);
    }
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 2, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawPeripheralProps(ctx, stageConfig, timeSec, bounds) {
  const propPaths = Array.isArray(stageConfig?.propPaths) ? stageConfig.propPaths : [];
  if (propPaths.length === 0) return;

  const { left, top, right, bottom } = bounds;
  const stageSeed = (stageConfig.index || 0) * 1.37;
  const theme = stageConfig.theme || {};
  const propTint = theme.propTint || stageConfig.tintColor || 'rgba(0, 0, 0, 0)';
  const inkBorder = theme.inkBorder || '#070508';
  const rimColor = theme.rimColor || stageConfig.borderColor || '#64748b';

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

    // Sombra oval de contato no pé do prop (nunca usar 'rgba(5, 4, 14,' por causa do hook CDP)
    ctx.fillStyle = 'rgba(7, 5, 8, 0.42)';
    ctx.beginPath();
    ctx.ellipse(
      slot.x,
      slot.y + size.h * 0.42,
      Math.max(12, size.w * 0.42),
      Math.max(4.5, size.h * 0.14),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.save();
    ctx.translate(slot.x, slot.y);
    if (swayOffset !== 0) {
      ctx.rotate(swayOffset * 0.025);
    }
    ctx.globalAlpha = 0.92;

    if (img) {
      const tintedInkCanvas = getTintedInkPropCanvas(propPath, img, propTint, inkBorder, size.w);
      if (tintedInkCanvas) {
        const drawW = tintedInkCanvas.width * (size.w / Math.max(1, img.width));
        const drawH = tintedInkCanvas.height * (size.h / Math.max(1, img.height));
        ctx.drawImage(tintedInkCanvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      } else {
        ctx.drawImage(img, -size.w * 0.5, -size.h * 0.5, size.w, size.h);
      }
    } else {
      drawPropFallback(ctx, propPath, 0, 0, rimColor, inkBorder);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawProceduralFloorFallback(ctx, stageConfig, bounds) {
  const { left, top, right, bottom } = bounds;
  const arenaW = right - left;
  const arenaH = bottom - top;
  const theme = stageConfig.theme || {};
  const floorBase = theme.floorBase || stageConfig.groundColor || '#1e1b2e';
  const inkBorder = theme.inkBorder || '#070508';
  const rimColor = theme.rimColor || stageConfig.borderColor || '#a78bfa';
  const centerMotif = theme.centerMotif || rimColor;

  ctx.save();
  drawRoundedRectPath(ctx, left, top, arenaW, arenaH, 16);
  ctx.clip();

  ctx.fillStyle = floorBase;
  ctx.fillRect(left, top, arenaW, arenaH);

  const centerX = ARENA_WIDTH * 0.5;
  const centerY = (top + bottom) * 0.5;
  const floorGlow = ctx.createRadialGradient(centerX, centerY, 40, centerX, centerY, arenaW * 0.55);
  floorGlow.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
  floorGlow.addColorStop(1, 'rgba(7, 5, 8, 0.34)');
  ctx.fillStyle = floorGlow;
  ctx.fillRect(left, top, arenaW, arenaH);

  ctx.strokeStyle = centerMotif;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(centerX, centerY, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centerX, centerY, 128, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = inkBorder;
  ctx.lineWidth = 7;
  drawRoundedRectPath(ctx, left, top, arenaW, arenaH, 16);
  ctx.stroke();

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2.5;
  drawRoundedRectPath(ctx, left, top, arenaW, arenaH, 16);
  ctx.stroke();
  ctx.restore();
}

function drawTacticalGridOverlay(ctx, bounds) {
  const { left, top, right, bottom } = bounds;
  const arenaW = right - left;
  const arenaH = bottom - top;
  const step = 64;

  ctx.save();
  drawRoundedRectPath(ctx, left, top, arenaW, arenaH, 16);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = left + step; gx < right; gx += step) {
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, bottom);
  }
  for (let gy = top + step; gy < bottom; gy += step) {
    ctx.moveTo(left, gy);
    ctx.lineTo(right, gy);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Renderiza o ambiente da fase atual em camadas:
 * Camada 1 (fundo periférico), Camada 2 (chão procedural cacheado), Camada 5 (props periféricos).
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} stageConfig
 * @param {number} [timeSec=0]
 */
export function drawArena(ctx, stageConfig, timeSec = 0) {
  if (!ctx || !stageConfig) return;

  const theme = stageConfig.theme || {};
  const outerBg = theme.outerBg || '#0b0912';
  const floorBase = theme.floorBase || stageConfig.groundColor || '#1e1b2e';

  const arenaLeft = ARENA_PADDING;
  const arenaTop = ARENA_PADDING + 12;
  const arenaRight = ARENA_WIDTH - ARENA_PADDING;
  const arenaBottom = ARENA_HEIGHT - ARENA_PADDING;
  const bounds = { left: arenaLeft, top: arenaTop, right: arenaRight, bottom: arenaBottom };

  // Camada 1: Fundo periférico escuro + composição suavizada do background Kenney ao redor da arena
  ctx.save();
  ctx.fillStyle = outerBg;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  const bgImg = getImage(stageConfig.backgroundPath);
  if (bgImg) {
    const scale = Math.max(ARENA_WIDTH / bgImg.width, ARENA_HEIGHT / bgImg.height);
    const drawW = bgImg.width * scale;
    const drawH = bgImg.height * scale;
    const drawX = (ARENA_WIDTH - drawW) * 0.5;
    const drawY = (ARENA_HEIGHT - drawH) * 0.5;
    ctx.globalAlpha = 0.4;
    ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
    ctx.globalAlpha = 1;
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
    bgGrad.addColorStop(0, outerBg);
    bgGrad.addColorStop(0.5, floorBase);
    bgGrad.addColorStop(1, outerBg);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    ctx.globalAlpha = 1;
  }

  // Lavagem escura e tintura temática para emoldurar a arena sem poluir
  if (theme.propTint) {
    ctx.fillStyle = theme.propTint;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  }
  ctx.fillStyle = 'rgba(7, 5, 8, 0.52)';
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Suavização periférica das bordas extremas (0..ARENA_PADDING) para theme.outerBg
  const outerRgb = hexToRgb(outerBg);
  const outerSolid = `rgba(${outerRgb.r}, ${outerRgb.g}, ${outerRgb.b}, 1)`;
  const outerMid = `rgba(${outerRgb.r}, ${outerRgb.g}, ${outerRgb.b}, 0.68)`;
  const outerClear = `rgba(${outerRgb.r}, ${outerRgb.g}, ${outerRgb.b}, 0)`;
  const fadeX = ARENA_PADDING;
  const fadeTop = arenaTop;
  const fadeBottom = ARENA_PADDING;

  const leftGrad = ctx.createLinearGradient(0, 0, fadeX, 0);
  leftGrad.addColorStop(0, outerSolid);
  leftGrad.addColorStop(0.42, outerMid);
  leftGrad.addColorStop(1, outerClear);
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, fadeX, ARENA_HEIGHT);

  const rightGrad = ctx.createLinearGradient(ARENA_WIDTH, 0, ARENA_WIDTH - fadeX, 0);
  rightGrad.addColorStop(0, outerSolid);
  rightGrad.addColorStop(0.42, outerMid);
  rightGrad.addColorStop(1, outerClear);
  ctx.fillStyle = rightGrad;
  ctx.fillRect(ARENA_WIDTH - fadeX, 0, fadeX, ARENA_HEIGHT);

  const topGrad = ctx.createLinearGradient(0, 0, 0, fadeTop);
  topGrad.addColorStop(0, outerSolid);
  topGrad.addColorStop(0.42, outerMid);
  topGrad.addColorStop(1, outerClear);
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, ARENA_WIDTH, fadeTop);

  const bottomGrad = ctx.createLinearGradient(0, ARENA_HEIGHT, 0, ARENA_HEIGHT - fadeBottom);
  bottomGrad.addColorStop(0, outerSolid);
  bottomGrad.addColorStop(0.42, outerMid);
  bottomGrad.addColorStop(1, outerClear);
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, ARENA_HEIGHT - fadeBottom, ARENA_WIDTH, fadeBottom);

  ctx.restore();

  // Camada 2: Chão jogável procedural cacheado em offscreen canvas (1280x720)
  const floorCanvas = getStageFloorCanvas(stageConfig);
  if (floorCanvas) {
    ctx.drawImage(floorCanvas, 0, 0);
  } else {
    drawProceduralFloorFallback(ctx, stageConfig, bounds);
  }

  // Grid tático DESLIGADO por padrão; ativo somente quando ARENA_DEBUG.showGrid === true
  if (ARENA_DEBUG?.showGrid === true) {
    drawTacticalGridOverlay(ctx, bounds);
  }

  // Camada 5: Props periféricos harmonizados fora dos limites jogáveis com sombra oval de contato
  drawPeripheralProps(ctx, stageConfig, timeSec, bounds);
}

/**
 * Renderiza as camadas atmosféricas superiores sobre entidades e efeitos:
 * Camada 7 (partículas ambientais do bioma) e Camada 8 (vinheta radial e foco central).
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} stageConfig
 * @param {number} [timeSec=0]
 */
export function drawArenaAtmosphere(ctx, stageConfig, timeSec = 0) {
  if (!ctx || !stageConfig) return;

  // Camada 7: Partículas ambientais leves do bioma (sem alocações por frame)
  drawArenaParticles(ctx, stageConfig, timeSec);

  // Camada 8: Vinheta atmosférica radial + leve foco central de legibilidade
  const theme = stageConfig.theme || {};
  const vignette = theme.vignette || {};
  const vigRgb = hexToRgb(vignette.color || '#070508');
  const strength = Number.isFinite(vignette.strength)
    ? Math.max(0.25, Math.min(0.75, vignette.strength))
    : 0.42;

  const cx = ARENA_WIDTH * 0.5;
  const cy = (ARENA_PADDING + 12 + ARENA_HEIGHT - ARENA_PADDING) * 0.5;

  ctx.save();
  const vigGrad = ctx.createRadialGradient(
    cx,
    cy,
    ARENA_HEIGHT * 0.34,
    cx,
    cy,
    ARENA_WIDTH * 0.68
  );
  vigGrad.addColorStop(0, `rgba(${vigRgb.r}, ${vigRgb.g}, ${vigRgb.b}, 0)`);
  vigGrad.addColorStop(0.58, `rgba(${vigRgb.r}, ${vigRgb.g}, ${vigRgb.b}, ${(strength * 0.24).toFixed(3)})`);
  vigGrad.addColorStop(1, `rgba(${vigRgb.r}, ${vigRgb.g}, ${vigRgb.b}, ${strength.toFixed(3)})`);
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Luz focal sutil no centro para contraste máximo de monstros, projéteis e telegraphs
  const focusGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, ARENA_HEIGHT * 0.46);
  focusGrad.addColorStop(0, 'rgba(244, 234, 213, 0.045)');
  focusGrad.addColorStop(1, 'rgba(244, 234, 213, 0)');
  ctx.fillStyle = focusGrad;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Feather fino na borda extrema (0..10px) para garantir emenda invisível com #canvas-stage / body
  const outerRgb = hexToRgb(theme.outerBg || '#0b0912');
  const edgeSolid = `rgba(${outerRgb.r}, ${outerRgb.g}, ${outerRgb.b}, 1)`;
  const edgeClear = `rgba(${outerRgb.r}, ${outerRgb.g}, ${outerRgb.b}, 0)`;
  const feather = 10;

  const edgeL = ctx.createLinearGradient(0, 0, feather, 0);
  edgeL.addColorStop(0, edgeSolid);
  edgeL.addColorStop(1, edgeClear);
  ctx.fillStyle = edgeL;
  ctx.fillRect(0, 0, feather, ARENA_HEIGHT);

  const edgeR = ctx.createLinearGradient(ARENA_WIDTH, 0, ARENA_WIDTH - feather, 0);
  edgeR.addColorStop(0, edgeSolid);
  edgeR.addColorStop(1, edgeClear);
  ctx.fillStyle = edgeR;
  ctx.fillRect(ARENA_WIDTH - feather, 0, feather, ARENA_HEIGHT);

  const edgeT = ctx.createLinearGradient(0, 0, 0, feather);
  edgeT.addColorStop(0, edgeSolid);
  edgeT.addColorStop(1, edgeClear);
  ctx.fillStyle = edgeT;
  ctx.fillRect(0, 0, ARENA_WIDTH, feather);

  const edgeB = ctx.createLinearGradient(0, ARENA_HEIGHT, 0, ARENA_HEIGHT - feather);
  edgeB.addColorStop(0, edgeSolid);
  edgeB.addColorStop(1, edgeClear);
  ctx.fillStyle = edgeB;
  ctx.fillRect(0, ARENA_HEIGHT - feather, ARENA_WIDTH, feather);

  ctx.restore();
}
