import { ARENA_HEIGHT, ARENA_PADDING, ARENA_WIDTH } from '../config/contract.js';

const floorCanvasCache = new Map();
const particlePoolCache = new Map();

const INK_DEFAULT = '#070508';
const BONE_ACCENT = '#e8dcc4';

const FALLBACK_THEME = Object.freeze({
  outerBg: '#0d0b14',
  floorBase: '#232030',
  floorAccent: '#2c283d',
  floorDecal: '#171421',
  floorPattern: 'mist_stone',
  inkBorder: INK_DEFAULT,
  rimColor: '#9d7bd8',
  propTint: 'rgba(157, 123, 216, 0.25)',
  centerMotif: '#9d7bd8',
  particles: Object.freeze({ type: 'mist', color: '#ddd6fe', count: 22, speed: 18 }),
  vignette: Object.freeze({ color: '#070508', strength: 0.42 }),
});

/**
 * PRNG determinístico Mulberry32 retornando valores em [0, 1).
 * @param {number} seed
 * @returns {() => number}
 */
export function createBiomePrng(seed) {
  let state = (Math.floor(Number(seed)) || 0) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Cria superfície offscreen de forma segura sem tocar no DOM no nível de módulo.
 * @param {number} w
 * @param {number} h
 * @returns {HTMLCanvasElement | OffscreenCanvas | null}
 */
function createOffscreenSurface(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  return null;
}

function getArenaBounds() {
  const left = ARENA_PADDING;
  const top = ARENA_PADDING + 12;
  const right = ARENA_WIDTH - ARENA_PADDING;
  const bottom = ARENA_HEIGHT - ARENA_PADDING;
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    cx: (left + right) * 0.5,
    cy: (top + bottom) * 0.5,
  };
}

function traceRoundedRect(ctx, x, y, w, h, r) {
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

function drawOrganicBlotches(ctx, bounds, theme, rng) {
  const { left, top, width, height } = bounds;

  // Manchas amplas de textura orgânica em baixo contraste
  ctx.fillStyle = theme.floorAccent;
  for (let i = 0; i < 42; i += 1) {
    const bx = left + rng() * width;
    const by = top + rng() * height;
    const rx = 28 + rng() * 76;
    const ry = 18 + rng() * 48;
    const rot = rng() * Math.PI;
    ctx.globalAlpha = 0.22 + rng() * 0.22;
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pontilhado sutil de solo para quebrar uniformidade
  for (let i = 0; i < 140; i += 1) {
    const sx = left + rng() * width;
    const sy = top + rng() * height;
    const r = 1.2 + rng() * 2.8;
    ctx.fillStyle = i % 3 === 0 ? theme.floorDecal : theme.floorAccent;
    ctx.globalAlpha = 0.18 + rng() * 0.18;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPatternMoss(ctx, bounds, theme, rng) {
  const { left, top, width, height } = bounds;
  // Tufos de musgo e pedrinhas arredondadas
  for (let i = 0; i < 30; i += 1) {
    const mx = left + 20 + rng() * (width - 40);
    const my = top + 20 + rng() * (height - 40);
    const blobs = 3 + Math.floor(rng() * 3);
    ctx.fillStyle = theme.floorDecal;
    ctx.globalAlpha = 0.34;
    for (let b = 0; b < blobs; b += 1) {
      const ox = (rng() - 0.5) * 26;
      const oy = (rng() - 0.5) * 18;
      ctx.beginPath();
      ctx.ellipse(mx + ox, my + oy, 8 + rng() * 14, 6 + rng() * 10, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    if (i % 3 === 0) {
      ctx.fillStyle = theme.rimColor;
      ctx.globalAlpha = 0.11;
      ctx.beginPath();
      ctx.arc(mx, my, 4 + rng() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPatternForestRoots(ctx, bounds, theme, rng) {
  const { left, top, right, bottom, width, height } = bounds;
  ctx.lineCap = 'round';
  // Raízes entrando pelas bordas do bosque
  for (let i = 0; i < 22; i += 1) {
    const edge = i % 4;
    let sx = left;
    let sy = top;
    let angle = 0;
    if (edge === 0) {
      sx = left + rng() * width;
      sy = top;
      angle = Math.PI * 0.5 + (rng() - 0.5) * 0.7;
    } else if (edge === 1) {
      sx = left + rng() * width;
      sy = bottom;
      angle = -Math.PI * 0.5 + (rng() - 0.5) * 0.7;
    } else if (edge === 2) {
      sx = left;
      sy = top + rng() * height;
      angle = (rng() - 0.5) * 0.7;
    } else {
      sx = right;
      sy = top + rng() * height;
      angle = Math.PI + (rng() - 0.5) * 0.7;
    }

    const len = 70 + rng() * 120;
    const mx = sx + Math.cos(angle + (rng() - 0.5) * 0.45) * (len * 0.52);
    const my = sy + Math.sin(angle + (rng() - 0.5) * 0.45) * (len * 0.52);
    const ex = sx + Math.cos(angle) * len;
    const ey = sy + Math.sin(angle) * len;

    ctx.strokeStyle = theme.floorDecal;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 4 + rng() * 5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    // Ramificação curta
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.30;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + Math.cos(angle + 0.65) * 28, my + Math.sin(angle + 0.65) * 28);
    ctx.stroke();
  }

  // Folhas caídas discretas
  for (let i = 0; i < 28; i += 1) {
    const lx = left + 18 + rng() * (width - 36);
    const ly = top + 18 + rng() * (height - 36);
    ctx.fillStyle = theme.floorDecal;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 5 + rng() * 4, 2.5 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPatternMistStone(ctx, bounds, theme, rng) {
  const { left, top, width, height } = bounds;
  // Lajes irregulares e fissuras de pedra desgastada
  ctx.strokeStyle = theme.floorDecal;
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i += 1) {
    const px = left + 24 + rng() * (width - 48);
    const py = top + 24 + rng() * (height - 48);
    const w = 42 + rng() * 56;
    const h = 28 + rng() * 36;
    ctx.globalAlpha = 0.28;
    traceRoundedRect(ctx, px - w * 0.5, py - h * 0.5, w, h, 8);
    ctx.stroke();

    // Rachadura interna
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    ctx.moveTo(px - w * 0.28, py - h * 0.15);
    ctx.lineTo(px + (rng() - 0.5) * 14, py + (rng() - 0.5) * 12);
    ctx.lineTo(px + w * 0.24, py + h * 0.22);
    ctx.stroke();
  }
}

function drawPatternSandDunes(ctx, bounds, theme, rng) {
  const { left, top, width, height } = bounds;
  // Ondulações suaves de areia sopradas pelo vento
  ctx.lineCap = 'round';
  for (let i = 0; i < 20; i += 1) {
    const sx = left - 20 + rng() * (width * 0.7);
    const sy = top + 20 + rng() * (height - 40);
    const span = 140 + rng() * 220;
    const drift = (rng() - 0.5) * 28;

    ctx.strokeStyle = theme.floorDecal;
    ctx.globalAlpha = 0.30;
    ctx.lineWidth = 3 + rng() * 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(
      sx + span * 0.33,
      sy - 14 + drift * 0.3,
      sx + span * 0.66,
      sy + 14 + drift * 0.6,
      sx + span,
      sy + drift
    );
    ctx.stroke();

    ctx.strokeStyle = theme.floorAccent;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx + 6, sy + 5);
    ctx.bezierCurveTo(
      sx + span * 0.33 + 6,
      sy - 9 + drift * 0.3,
      sx + span * 0.66 + 6,
      sy + 19 + drift * 0.6,
      sx + span + 6,
      sy + drift + 5
    );
    ctx.stroke();
  }

  // Pedrinhas / fragmentos claros discretos
  for (let i = 0; i < 18; i += 1) {
    const rx = left + 28 + rng() * (width - 56);
    const ry = top + 28 + rng() * (height - 56);
    ctx.fillStyle = theme.floorDecal;
    ctx.globalAlpha = 0.36;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 3 + rng() * 5, 2 + rng() * 3, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPatternTempleTiles(ctx, bounds, theme, rng) {
  const { left, top, right, bottom, width, height } = bounds;
  const tileW = 84;
  const tileH = 68;
  ctx.strokeStyle = theme.floorDecal;

  for (let y = top + 8; y < bottom - 12; y += tileH) {
    for (let x = left + 8; x < right - 12; x += tileW) {
      const w = Math.min(tileW - 6, right - x - 4);
      const h = Math.min(tileH - 6, bottom - y - 4);
      if (w < 20 || h < 20) continue;

      if (rng() < 0.22) {
        ctx.fillStyle = theme.floorDecal;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(x, y, w, h);
      }

      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(x, y, w, h);

      // Fissura ocasional na lajota
      if (rng() < 0.28) {
        ctx.globalAlpha = 0.36;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.2, y + 2);
        ctx.lineTo(x + w * 0.45, y + h * 0.45);
        ctx.lineTo(x + w * 0.72, y + h * 0.65);
        ctx.stroke();
      }
    }
  }

  // Glifos geométricos quebrados sutis
  ctx.strokeStyle = theme.rimColor;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i += 1) {
    const gx = left + 80 + rng() * (width - 160);
    const gy = top + 60 + rng() * (height - 120);
    ctx.strokeRect(gx - 10, gy - 10, 20, 20);
  }
}

function drawPatternAshCracks(ctx, bounds, theme, rng) {
  const { left, top, width, height } = bounds;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < 20; i += 1) {
    let x = left + 40 + rng() * (width - 80);
    let y = top + 36 + rng() * (height - 72);
    let angle = rng() * Math.PI * 2;
    const segments = 4 + Math.floor(rng() * 4);

    // Fissura carbonizada escura
    ctx.strokeStyle = theme.floorDecal;
    ctx.globalAlpha = 0.56;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x, y);

    const pts = [[x, y]];
    for (let s = 0; s < segments; s += 1) {
      angle += (rng() - 0.5) * 1.1;
      const step = 18 + rng() * 26;
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
      pts.push([x, y]);
      ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Filamento discreto de brasa interna (baixa intensidade)
    ctx.strokeStyle = theme.rimColor;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let s = 1; s < pts.length; s += 1) {
      ctx.lineTo(pts[s][0], pts[s][1]);
    }
    ctx.stroke();
  }
}

function drawPatternIcePlates(ctx, bounds, theme, rng) {
  const { left, top, width, height } = bounds;
  // Placas poligonais de gelo + fraturas cristalinas
  for (let i = 0; i < 22; i += 1) {
    const cx = left + 34 + rng() * (width - 68);
    const cy = top + 30 + rng() * (height - 60);
    const sides = 5 + Math.floor(rng() * 2);
    const radius = 26 + rng() * 38;
    const baseAng = rng() * Math.PI * 2;

    ctx.beginPath();
    for (let s = 0; s < sides; s += 1) {
      const a = baseAng + (s / sides) * Math.PI * 2;
      const r = radius * (0.72 + rng() * 0.36);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.72;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    ctx.fillStyle = i % 2 === 0 ? theme.floorAccent : theme.floorDecal;
    ctx.globalAlpha = 0.24;
    ctx.fill();

    ctx.strokeStyle = theme.floorDecal;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Brilho cristalino muito sutil numa aresta
    if (i % 3 === 0) {
      ctx.strokeStyle = theme.rimColor;
      ctx.globalAlpha = 0.12;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - radius * 0.35, cy - radius * 0.15);
      ctx.lineTo(cx + radius * 0.25, cy + radius * 0.12);
      ctx.stroke();
    }
  }
}

function drawPatternDarkBark(ctx, bounds, theme, rng) {
  const { left, top, width, height } = bounds;
  ctx.lineCap = 'round';
  // Estrias escuras de casca / nós sinuosos sombrios
  for (let i = 0; i < 24; i += 1) {
    const sx = left + rng() * width;
    const sy = top + rng() * height;
    const len = 90 + rng() * 140;
    const dir = (rng() - 0.5) * 0.5;

    ctx.strokeStyle = theme.floorDecal;
    ctx.globalAlpha = 0.44;
    ctx.lineWidth = 2.4 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(
      sx + len * 0.5,
      sy + Math.sin(dir) * 28 + (rng() - 0.5) * 24,
      sx + len,
      sy + dir * 40
    );
    ctx.stroke();
  }

  // Anéis sutis de madeira/raízes
  for (let i = 0; i < 8; i += 1) {
    const kx = left + 70 + rng() * (width - 140);
    const ky = top + 60 + rng() * (height - 120);
    ctx.strokeStyle = theme.floorDecal;
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 18 + rng() * 18, 9 + rng() * 8, rng() * Math.PI, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPatternCitadelBrick(ctx, bounds, theme, rng) {
  const { left, top, right, bottom, width, height } = bounds;
  const brickW = 76;
  const brickH = 42;
  ctx.strokeStyle = theme.floorDecal;

  let row = 0;
  for (let y = top; y < bottom; y += brickH) {
    const offset = (row % 2) * (brickW * 0.5);
    for (let x = left - offset; x < right; x += brickW) {
      if (rng() < 0.18) {
        ctx.fillStyle = theme.floorDecal;
        ctx.globalAlpha = 0.24;
        ctx.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
      }
      ctx.globalAlpha = 0.36;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, brickW - 2, brickH - 2);
    }
    row += 1;
  }

  // Marcas discretas de batalha / lascas
  ctx.strokeStyle = theme.floorDecal;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i += 1) {
    const sx = left + 40 + rng() * (width - 80);
    const sy = top + 40 + rng() * (height - 80);
    const a = rng() * Math.PI;
    ctx.globalAlpha = 0.40;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(a) * 14, sy - Math.sin(a) * 14);
    ctx.lineTo(sx + Math.cos(a) * 14, sy + Math.sin(a) * 14);
    ctx.stroke();
  }
}

function drawPatternObsidianThrone(ctx, bounds, theme, rng) {
  const { left, top, right, bottom, cx, cy } = bounds;
  // Lajes hexagonais/losangos de obsidiana polida
  const stepX = 88;
  const stepY = 56;
  ctx.strokeStyle = theme.floorDecal;
  ctx.lineWidth = 1.8;

  for (let y = top - stepY; y < bottom + stepY; y += stepY) {
    for (let x = left - stepX; x < right + stepX; x += stepX) {
      const ox = x + ((Math.round(y / stepY) % 2) * stepX * 0.5);
      ctx.globalAlpha = 0.32;
      ctx.beginPath();
      ctx.moveTo(ox, y - stepY * 0.5);
      ctx.lineTo(ox + stepX * 0.5, y);
      ctx.lineTo(ox, y + stepY * 0.5);
      ctx.lineTo(ox - stepX * 0.5, y);
      ctx.closePath();
      if (rng() < 0.16) {
        ctx.fillStyle = theme.floorDecal;
        ctx.fill();
      }
      ctx.stroke();
    }
  }

  // Passadeira real discreta rumo ao trono central
  const runnerW = 132;
  ctx.fillStyle = theme.floorDecal;
  ctx.globalAlpha = 0.36;
  ctx.fillRect(cx - runnerW * 0.5, top, runnerW, bottom - top);

  ctx.strokeStyle = theme.rimColor;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - runnerW * 0.5 + 8, top + 6, runnerW - 16, bottom - top - 12);

  // Fraturas sutis na obsidiana
  ctx.strokeStyle = theme.rimColor;
  ctx.globalAlpha = 0.10;
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 8; i += 1) {
    const fx = cx + (rng() - 0.5) * 760;
    const fy = cy + (rng() - 0.5) * 420;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + (rng() - 0.5) * 34, fy + (rng() - 0.5) * 26);
    ctx.stroke();
  }
}

function drawFloorPattern(ctx, bounds, theme, rng) {
  switch (theme.floorPattern) {
    case 'moss':
      drawPatternMoss(ctx, bounds, theme, rng);
      break;
    case 'forest_roots':
      drawPatternForestRoots(ctx, bounds, theme, rng);
      break;
    case 'mist_stone':
      drawPatternMistStone(ctx, bounds, theme, rng);
      break;
    case 'sand_dunes':
      drawPatternSandDunes(ctx, bounds, theme, rng);
      break;
    case 'temple_tiles':
      drawPatternTempleTiles(ctx, bounds, theme, rng);
      break;
    case 'ash_cracks':
      drawPatternAshCracks(ctx, bounds, theme, rng);
      break;
    case 'ice_plates':
      drawPatternIcePlates(ctx, bounds, theme, rng);
      break;
    case 'dark_bark':
      drawPatternDarkBark(ctx, bounds, theme, rng);
      break;
    case 'citadel_brick':
      drawPatternCitadelBrick(ctx, bounds, theme, rng);
      break;
    case 'obsidian_throne':
      drawPatternObsidianThrone(ctx, bounds, theme, rng);
      break;
    default:
      drawPatternMistStone(ctx, bounds, theme, rng);
      break;
  }
}

function drawCenterRitualMotif(ctx, bounds, theme) {
  const { cx, cy } = bounds;
  const motifColor = theme.centerMotif || theme.rimColor || '#9d7bd8';

  ctx.save();
  // Sombra de tinta sutil sob o selo
  ctx.strokeStyle = theme.inkBorder || INK_DEFAULT;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Anéis rituais concêntricos em alfa discreto (0.16..0.22)
  ctx.strokeStyle = motifColor;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Octograma / marcações cardeais geométricas (zero texto/emoji)
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const rInner = i % 2 === 0 ? 52 : 70;
    const rOuter = i % 2 === 0 ? 128 : 104;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  // Losango central sutil
  ctx.globalAlpha = 0.17;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 38);
  ctx.lineTo(cx + 38, cy);
  ctx.lineTo(cx, cy + 38);
  ctx.lineTo(cx - 38, cy);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawArenaFrame(ctx, bounds, theme) {
  const { left, top, right, bottom, width, height } = bounds;
  const ink = theme.inkBorder || INK_DEFAULT;
  const rim = theme.rimColor || '#9d7bd8';

  ctx.save();

  // Sombra interna suave da borda sobre o piso para profundidade dark-cute
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 10;
  traceRoundedRect(ctx, left + 2, top + 2, width - 4, height - 4, 15);
  ctx.stroke();

  // Contorno externo grosso de tinta (#070508)
  ctx.globalAlpha = 1;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 13;
  traceRoundedRect(ctx, left, top, width, height, 16);
  ctx.stroke();

  // Friso temático chanfrado
  ctx.strokeStyle = rim;
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 5.5;
  traceRoundedRect(ctx, left, top, width, height, 16);
  ctx.stroke();

  // Filete interno claro/osso para sensação de recorte em relevo
  ctx.strokeStyle = BONE_ACCENT;
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 1.4;
  traceRoundedRect(ctx, left + 2, top + 2, width - 4, height - 4, 14);
  ctx.stroke();

  // Linha interna de tinta separando friso do piso jogável
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.96;
  ctx.lineWidth = 2.6;
  traceRoundedRect(ctx, left + 3, top + 3, width - 6, height - 6, 13);
  ctx.stroke();

  // Cantoneiras de tinta e osso nos 4 cantos
  const corners = [
    { x: left + 6, y: top + 6, dx: 1, dy: 1 },
    { x: right - 6, y: top + 6, dx: -1, dy: 1 },
    { x: left + 6, y: bottom - 6, dx: 1, dy: -1 },
    { x: right - 6, y: bottom - 6, dx: -1, dy: -1 },
  ];
  const arm = 20;

  ctx.lineCap = 'square';
  for (let i = 0; i < corners.length; i += 1) {
    const c = corners[i];
    // Contorno de tinta da cantoneira
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + c.dy * arm);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(c.x + c.dx * arm, c.y);
    ctx.stroke();

    // Recheio osso/pergaminho da cantoneira
    ctx.strokeStyle = BONE_ACCENT;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + c.dy * arm);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(c.x + c.dx * arm, c.y);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Gera e cacheia o canvas offscreen `1280 x 720` do piso jogável + moldura da fase.
 * Retorna `null` se nenhum ambiente de canvas estiver disponível (ex.: Node.js sem DOM).
 * @param {Object} stageConfig
 * @returns {HTMLCanvasElement | OffscreenCanvas | null}
 */
export function getStageFloorCanvas(stageConfig) {
  if (!stageConfig) return null;
  const stageId = Math.max(1, Number(stageConfig.id) || 1);

  if (floorCanvasCache.has(stageId)) {
    return floorCanvasCache.get(stageId);
  }

  const surface = createOffscreenSurface(ARENA_WIDTH, ARENA_HEIGHT);
  if (!surface) return null;

  const ctx = surface.getContext('2d');
  if (!ctx) return null;

  const theme = stageConfig.theme || FALLBACK_THEME;
  const bounds = getArenaBounds();
  const rng = createBiomePrng(stageId * 977 + 13);

  // Recorte estrito na zona jogável para manter o exterior transparente (Camada 1 visível)
  ctx.save();
  traceRoundedRect(ctx, bounds.left, bounds.top, bounds.width, bounds.height, 16);
  ctx.clip();

  // Fundo base do piso
  ctx.fillStyle = theme.floorBase || FALLBACK_THEME.floorBase;
  ctx.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);

  // Manchas orgânicas e ruído suave
  drawOrganicBlotches(ctx, bounds, theme, rng);

  // Padrão exclusivo do bioma
  drawFloorPattern(ctx, bounds, theme, rng);

  // Sombra sutil junto às paredes da arena
  const innerShade = ctx.createRadialGradient(
    bounds.cx,
    bounds.cy,
    bounds.height * 0.28,
    bounds.cx,
    bounds.cy,
    bounds.width * 0.62
  );
  innerShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  innerShade.addColorStop(1, 'rgba(7, 5, 8, 0.28)');
  ctx.fillStyle = innerShade;
  ctx.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);

  // Selo ritualístico central discreto
  drawCenterRitualMotif(ctx, bounds, theme);

  ctx.restore();

  // Moldura de tinta + friso temático + cantoneiras nos 4 cantos
  drawArenaFrame(ctx, bounds, theme);

  floorCanvasCache.set(stageId, surface);
  return surface;
}

/**
 * Cria o pool determinístico de partículas ambientais (JavaScript puro, seguro em Node.js).
 * @param {Object} stageConfig
 * @returns {{ stageId: number, lastTimeSec: number | null, particles: Array<Object> }}
 */
export function createAmbientParticles(stageConfig) {
  const stageId = Math.max(1, Number(stageConfig?.id) || 1);
  const theme = stageConfig?.theme || FALLBACK_THEME;
  const pCfg = theme.particles || FALLBACK_THEME.particles;
  const count = Math.max(18, Math.min(32, Math.round(Number(pCfg.count) || 22)));
  const speed = Math.max(4, Number(pCfg.speed) || 20);
  const type = pCfg.type || 'mist';
  const rng = createBiomePrng(stageId * 1301 + 37);

  const particles = new Array(count);
  for (let i = 0; i < count; i += 1) {
    let vx = (rng() - 0.5) * speed * 0.7;
    let vy = (rng() - 0.5) * speed * 0.7;
    let size = 2.2 + rng() * 2.8;
    let alpha = 0.22 + rng() * 0.20;

    if (type === 'leaves') {
      vx = -speed * (0.4 + rng() * 0.5);
      vy = speed * (0.55 + rng() * 0.45);
      size = 3.2 + rng() * 2.4;
      alpha = 0.24 + rng() * 0.18;
    } else if (type === 'mist') {
      vx = speed * (0.45 + rng() * 0.45) * (rng() < 0.5 ? 1 : -1);
      vy = (rng() - 0.5) * speed * 0.25;
      size = 14 + rng() * 16;
      alpha = 0.18 + rng() * 0.10;
    } else if (type === 'sand') {
      vx = speed * (0.9 + rng() * 0.6);
      vy = speed * (0.1 + rng() * 0.25);
      size = 1.6 + rng() * 1.8;
      alpha = 0.22 + rng() * 0.20;
    } else if (type === 'gold_dust') {
      vx = (rng() - 0.5) * speed * 0.45;
      vy = -speed * (0.3 + rng() * 0.4);
      size = 2.0 + rng() * 2.2;
      alpha = 0.22 + rng() * 0.22;
    } else if (type === 'embers') {
      vx = (rng() - 0.5) * speed * 0.5;
      vy = -speed * (0.7 + rng() * 0.6);
      size = 1.8 + rng() * 2.2;
      alpha = 0.26 + rng() * 0.20;
    } else if (type === 'snow') {
      vx = -speed * (0.2 + rng() * 0.35);
      vy = speed * (0.75 + rng() * 0.45);
      size = 2.0 + rng() * 2.2;
      alpha = 0.24 + rng() * 0.20;
    } else if (type === 'wisps') {
      vx = (rng() - 0.5) * speed * 0.7;
      vy = (rng() - 0.5) * speed * 0.7;
      size = 2.6 + rng() * 2.0;
      alpha = 0.24 + rng() * 0.18;
    } else if (type === 'crimson_sparks') {
      vx = speed * (0.55 + rng() * 0.55) * (rng() < 0.5 ? 1 : -1);
      vy = -speed * (0.65 + rng() * 0.55);
      size = 2.0 + rng() * 2.0;
      alpha = 0.24 + rng() * 0.20;
    } else if (type === 'royal_ash') {
      vx = (rng() - 0.5) * speed * 0.45;
      vy = speed * (0.35 + rng() * 0.45);
      size = 2.4 + rng() * 2.4;
      alpha = 0.22 + rng() * 0.20;
    } else {
      // spores
      vx = (rng() - 0.5) * speed * 0.65;
      vy = -speed * (0.25 + rng() * 0.45);
      size = 2.2 + rng() * 2.4;
      alpha = 0.22 + rng() * 0.20;
    }

    particles[i] = {
      x: rng() * ARENA_WIDTH,
      y: rng() * ARENA_HEIGHT,
      vx,
      vy,
      size,
      alpha,
      phase: rng() * Math.PI * 2,
      rot: rng() * Math.PI * 2,
      rotSpeed: (rng() - 0.5) * 2.4,
      wobbleAmp: 6 + rng() * 14,
      wobbleFreq: 0.9 + rng() * 1.4,
    };
  }

  return {
    stageId,
    lastTimeSec: null,
    particles,
  };
}

/**
 * Atualiza e renderiza as partículas ambientais do bioma em movimento contínuo (zero alocações por frame).
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} stageConfig
 * @param {number} [timeSec=0]
 */
export function drawArenaParticles(ctx, stageConfig, timeSec = 0) {
  if (!ctx || !stageConfig) return;
  const stageId = Math.max(1, Number(stageConfig.id) || 1);
  const theme = stageConfig.theme || FALLBACK_THEME;
  const pCfg = theme.particles || FALLBACK_THEME.particles;
  const type = pCfg.type || 'mist';
  const color = pCfg.color || '#e8dcc4';

  let pool = particlePoolCache.get(stageId);
  if (!pool) {
    pool = createAmbientParticles(stageConfig);
    particlePoolCache.set(stageId, pool);
  }

  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const dt = pool.lastTimeSec === null ? 0.016 : Math.min(0.05, Math.max(0, safeTime - pool.lastTimeSec));
  pool.lastTimeSec = safeTime;

  const particles = pool.particles;
  const margin = 24;

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    const sway = Math.sin(safeTime * p.wobbleFreq + p.phase) * p.wobbleAmp * dt;

    if (type === 'wisps' || type === 'spores') {
      p.x += p.vx * dt + sway;
      p.y += p.vy * dt + Math.cos(safeTime * p.wobbleFreq + p.phase) * 6 * dt;
    } else if (type === 'leaves' || type === 'snow' || type === 'royal_ash') {
      p.x += p.vx * dt + sway;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * dt;
    } else {
      p.x += p.vx * dt + sway * 0.45;
      p.y += p.vy * dt;
    }

    if (p.x < -margin) p.x = ARENA_WIDTH + margin;
    else if (p.x > ARENA_WIDTH + margin) p.x = -margin;
    if (p.y < -margin) p.y = ARENA_HEIGHT + margin;
    else if (p.y > ARENA_HEIGHT + margin) p.y = -margin;

    const pulse = 0.85 + 0.15 * Math.sin(safeTime * 2.1 + p.phase);
    const alpha = Math.max(0.18, Math.min(0.46, p.alpha * pulse));
    ctx.globalAlpha = alpha;

    if (type === 'leaves' || type === 'royal_ash') {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size, p.size * 0.52, p.rot, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'mist') {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.9, p.size * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'sand' || type === 'crimson_sparks') {
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.08, p.y - p.vy * 0.08);
      ctx.stroke();
    } else if (type === 'gold_dust') {
      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s);
      ctx.lineTo(p.x + s * 0.75, p.y);
      ctx.lineTo(p.x, p.y + s);
      ctx.lineTo(p.x - s * 0.75, p.y);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'snow') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // spores, embers, wisps
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Limpa os caches de canvas do piso e pools de partículas ambientais.
 */
export function clearStageFloorCache() {
  floorCanvasCache.clear();
  particlePoolCache.clear();
}
