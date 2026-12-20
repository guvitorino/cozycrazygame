import {
  ELEMENT_METADATA,
  MONSTER_COLORS,
  MONSTER_PARTS,
  buildMonsterAppearance,
  createDefaultStats,
} from '../config/contract.js';
import { drawRandomAvailableCandy, getCandyById } from '../config/candies.js';
import { drawMonster } from '../render/monsterRenderer.js';
import { createIconEl, getCandyIconName, getElementIconName } from './icons.js';

const COLOR_DISPLAY = Object.freeze({
  red: { label: 'Rubro', hex: '#ef4444' },
  blue: { label: 'Azul', hex: '#3b82f6' },
  green: { label: 'Verde', hex: '#22c55e' },
  yellow: { label: 'Dourado', hex: '#eab308' },
  dark: { label: 'Sombrio', hex: '#334155' },
  white: { label: 'Alvo', hex: '#e2e8f0' },
});

const DETAIL_LABELS = Object.freeze({
  antenna_large: 'Antena Grande',
  antenna_small: 'Antena Pequena',
  ear: 'Orelha Pontuda',
  ear_round: 'Orelha Redonda',
  eye: 'Olho Extra',
  horn_large: 'Chifre Grande',
  horn_small: 'Chifre Pequeno',
});

const EYE_LABELS = Object.freeze({
  'eye_angry_blue.png': 'Furioso Azul',
  'eye_angry_green.png': 'Furioso Verde',
  'eye_angry_red.png': 'Furioso Rubro',
  'eye_blue.png': 'Azul Clássico',
  'eye_closed_feminine.png': 'Sereno',
  'eye_closed_happy.png': 'Sorridente',
  'eye_cute_dark.png': 'Fofo Escuro',
  'eye_cute_light.png': 'Fofo Claro',
  'eye_dead.png': 'Espectral',
  'eye_human.png': 'Focado',
  'eye_human_blue.png': 'Focado Azul',
  'eye_human_green.png': 'Focado Verde',
  'eye_human_red.png': 'Focado Rubro',
  'eye_psycho_dark.png': 'Insano Escuro',
  'eye_psycho_light.png': 'Insano Claro',
  'eye_red.png': 'Rubro Vivo',
  'eye_yellow.png': 'Âmbar Vivo',
});

const MOUTH_LABELS = Object.freeze({
  'mouthA.png': 'Presas A',
  'mouthB.png': 'Sorriso B',
  'mouthC.png': 'Espanto C',
  'mouthD.png': 'Feroz D',
  'mouthE.png': 'Sarcástica E',
  'mouthF.png': 'Grito F',
  'mouthG.png': 'Rosnado G',
  'mouthH.png': 'Mordida H',
  'mouthI.png': 'Voraz I',
  'mouthJ.png': 'Assustada J',
  'mouth_closed_fangs.png': 'Presas Cerradas',
  'mouth_closed_happy.png': 'Sorriso Fechado',
  'mouth_closed_sad.png': 'Carranca',
  'mouth_closed_teeth.png': 'Dentes Cerrados',
});

function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '—';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function randomInt(maxExclusive) {
  return Math.floor(Math.random() * maxExclusive);
}

function setButtonIconLabel(btn, iconName, labelText, iconSize = 16) {
  if (!btn) return;
  btn.replaceChildren(
    createIconEl(iconName, { size: iconSize }),
    document.createTextNode(labelText)
  );
}

/**
 * Controlador da tela inicial e criador modular de monstro (`TITLE_CREATOR`).
 */
export function createCreatorUI({ onStartRun, onUiAction } = {}) {
  const screenEl = document.getElementById('screen-title-creator');
  const bestRecordEl = document.getElementById('creator-best-record');
  const previewCanvas = document.getElementById('creator-preview-canvas');
  const previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
  const controlsEl = document.getElementById('creator-controls');
  const randomizeBtn = document.getElementById('btn-randomize');
  const candyBoxEl = document.getElementById('creator-candy-box');
  const candyPreviewEl = document.getElementById('creator-candy-preview');
  const drawCandyBtn = document.getElementById('btn-draw-starter-candy');
  const startRunBtn = document.getElementById('btn-start-run');

  setButtonIconLabel(randomizeBtn, 'dice', 'Aleatório', 16);
  setButtonIconLabel(drawCandyBtn, 'candy', 'Sortear Bala Inicial', 16);
  setButtonIconLabel(startRunBtn, 'swords', 'Iniciar Rebelião', 18);

  const selection = {
    colorIndex: MONSTER_COLORS.indexOf('red'),
    bodyIndex: 1,
    armIndex: 2,
    legIndex: 0,
    eyeIndex: 2,
    mouthIndex: 10,
    detailIndex: 6, // -1 representa "Nenhum"
  };

  let starterCandyId = null;
  let hasDrawnStarterCandy = false;
  let animTime = 0;

  const valueEls = {};
  const colorButtons = [];

  function getAppearance() {
    const color = MONSTER_COLORS[selection.colorIndex] ?? 'red';
    return buildMonsterAppearance(color, {
      bodyIndex: selection.bodyIndex,
      armIndex: selection.armIndex,
      legIndex: selection.legIndex,
      eyeIndex: selection.eyeIndex,
      mouthIndex: selection.mouthIndex,
      detailIndex: selection.detailIndex < 0 ? null : selection.detailIndex,
    });
  }

  function getStarterCandyId() {
    return starterCandyId;
  }

  function renderCandyPreview() {
    if (!candyPreviewEl) return;
    candyPreviewEl.replaceChildren();

    const candy = starterCandyId ? getCandyById(starterCandyId) : null;
    if (!candy) {
      if (candyBoxEl) {
        candyBoxEl.style.borderColor = '';
        candyBoxEl.classList.remove('candy-drawn');
      }
      const placeholder = document.createElement('span');
      placeholder.className = 'candy-placeholder';
      placeholder.append(
        createIconEl('candy', { size: 15 }),
        document.createTextNode('Sorteie sua bala inicial misteriosa ou inicie para revelar!')
      );
      candyPreviewEl.appendChild(placeholder);
      return;
    }

    if (candyBoxEl) {
      candyBoxEl.style.borderColor = candy.color;
      candyBoxEl.classList.remove('candy-drawn');
      void candyBoxEl.offsetWidth;
      candyBoxEl.classList.add('candy-drawn');
    }

    const titleRow = document.createElement('strong');
    titleRow.className = 'candy-starter-title';
    titleRow.style.color = candy.color;
    titleRow.append(
      createIconEl(getCandyIconName(candy.id), { size: 16 }),
      document.createTextNode(candy.name)
    );

    const scaleRow = document.createElement('span');
    scaleRow.style.fontSize = '0.71rem';
    scaleRow.style.color = '#fbbf24';
    scaleRow.style.fontWeight = '800';
    scaleRow.textContent = candy.scaleLabel;

    const descRow = document.createElement('span');
    descRow.style.fontSize = '0.74rem';
    descRow.style.color = '#f8f1e5';
    descRow.textContent = candy.describeEffect(createDefaultStats());

    candyPreviewEl.append(titleRow, scaleRow, descRow);

    const elem = candy.weaknessElement ? ELEMENT_METADATA[candy.weaknessElement] : null;
    if (elem) {
      const weaknessBadge = document.createElement('span');
      weaknessBadge.className = 'candy-weakness-badge';
      weaknessBadge.dataset.weakness = elem.key;
      weaknessBadge.append(
        createIconEl('warning', { size: 13 }),
        document.createTextNode('Fraqueza da Run: '),
        createIconEl(getElementIconName(elem.key), { size: 13 }),
        document.createTextNode(`${elem.label} (+60% dano)`)
      );
      weaknessBadge.style.color = elem.color;
      weaknessBadge.style.backgroundColor = elem.bgColor;
      weaknessBadge.style.borderColor = elem.borderColor;
      candyPreviewEl.appendChild(weaknessBadge);
    }
  }

  function drawStarterCandy(emitAction = true) {
    if (hasDrawnStarterCandy) {
      return null;
    }
    const drawn = drawRandomAvailableCandy([]);
    if (!drawn) return null;
    starterCandyId = drawn.id;
    hasDrawnStarterCandy = true;
    if (drawCandyBtn) {
      drawCandyBtn.disabled = true;
      drawCandyBtn.replaceChildren(
        createIconEl('check', { size: 15 }),
        document.createTextNode('Bala Sorteada')
      );
    }
    renderCandyPreview();
    if (emitAction) {
      onUiAction?.('draw_candy');
    }
    return drawn;
  }

  function updateControlsLabels() {
    colorButtons.forEach((btn, idx) => {
      btn.classList.toggle('active', idx === selection.colorIndex);
    });

    if (valueEls.body) {
      const variant = MONSTER_PARTS.bodyVariants[selection.bodyIndex];
      valueEls.body.textContent = `Tipo ${variant} (${selection.bodyIndex + 1}/${MONSTER_PARTS.bodyVariants.length})`;
    }
    if (valueEls.arm) {
      const variant = MONSTER_PARTS.armVariants[selection.armIndex];
      valueEls.arm.textContent = `Tipo ${variant} (${selection.armIndex + 1}/${MONSTER_PARTS.armVariants.length})`;
    }
    if (valueEls.leg) {
      const variant = MONSTER_PARTS.legVariants[selection.legIndex];
      valueEls.leg.textContent = `Tipo ${variant} (${selection.legIndex + 1}/${MONSTER_PARTS.legVariants.length})`;
    }
    if (valueEls.eye) {
      const eyeFile = MONSTER_PARTS.eyes[selection.eyeIndex];
      const label = EYE_LABELS[eyeFile] ?? `Olho ${selection.eyeIndex + 1}`;
      valueEls.eye.textContent = `${label} (${selection.eyeIndex + 1}/${MONSTER_PARTS.eyes.length})`;
    }
    if (valueEls.mouth) {
      const mouthFile = MONSTER_PARTS.mouths[selection.mouthIndex];
      const label = MOUTH_LABELS[mouthFile] ?? `Boca ${selection.mouthIndex + 1}`;
      valueEls.mouth.textContent = `${label} (${selection.mouthIndex + 1}/${MONSTER_PARTS.mouths.length})`;
    }
    if (valueEls.detail) {
      if (selection.detailIndex < 0) {
        valueEls.detail.textContent = 'Nenhum';
      } else {
        const suffix = MONSTER_PARTS.detailSuffixes[selection.detailIndex];
        const label = DETAIL_LABELS[suffix] ?? suffix;
        valueEls.detail.textContent = `${label} (${selection.detailIndex + 1}/${MONSTER_PARTS.detailSuffixes.length})`;
      }
    }
  }

  function stepIndex(current, length, delta, allowNone = false) {
    if (allowNone) {
      const total = length + 1; // -1..length-1
      const normalized = (((current + 1 + delta) % total) + total) % total;
      return normalized - 1;
    }
    return (((current + delta) % length) + length) % length;
  }

  function buildStepperRow({ key, label, onStep }) {
    const row = document.createElement('div');
    row.className = 'creator-control-row';

    const titleEl = document.createElement('span');
    titleEl.className = 'creator-control-label';
    titleEl.textContent = label;

    const picker = document.createElement('div');
    picker.className = 'creator-picker';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'creator-arrow-btn';
    prevBtn.appendChild(createIconEl('chevronLeft', { size: 15 }));
    prevBtn.setAttribute('aria-label', `${label} anterior`);
    prevBtn.addEventListener('click', () => {
      onStep(-1);
      updateControlsLabels();
    });

    const valueEl = document.createElement('span');
    valueEl.className = 'creator-picker-value';
    valueEls[key] = valueEl;

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'creator-arrow-btn';
    nextBtn.appendChild(createIconEl('chevronRight', { size: 15 }));
    nextBtn.setAttribute('aria-label', `Próximo ${label}`);
    nextBtn.addEventListener('click', () => {
      onStep(1);
      updateControlsLabels();
    });

    picker.append(prevBtn, valueEl, nextBtn);
    row.append(titleEl, picker);
    return row;
  }

  function buildControls() {
    if (!controlsEl) return;
    controlsEl.replaceChildren();
    colorButtons.length = 0;

    const colorRow = document.createElement('div');
    colorRow.className = 'creator-control-row';
    colorRow.style.gridColumn = '1 / -1';

    const colorLabel = document.createElement('span');
    colorLabel.className = 'creator-control-label';
    colorLabel.textContent = 'Cor do Monstro';

    const swatchesWrap = document.createElement('div');
    swatchesWrap.className = 'color-swatches';

    MONSTER_COLORS.forEach((colorKey, idx) => {
      const info = COLOR_DISPLAY[colorKey] ?? { label: colorKey, hex: '#888888' };
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'color-swatch';
      swatch.style.backgroundColor = info.hex;
      swatch.title = info.label;
      swatch.setAttribute('aria-label', `Cor ${info.label}`);
      swatch.addEventListener('click', () => {
        selection.colorIndex = idx;
        updateControlsLabels();
      });
      colorButtons.push(swatch);
      swatchesWrap.appendChild(swatch);
    });

    colorRow.append(colorLabel, swatchesWrap);
    controlsEl.appendChild(colorRow);

    controlsEl.appendChild(
      buildStepperRow({
        key: 'body',
        label: 'Corpo',
        onStep: (delta) => {
          selection.bodyIndex = stepIndex(selection.bodyIndex, MONSTER_PARTS.bodyVariants.length, delta);
        },
      })
    );

    controlsEl.appendChild(
      buildStepperRow({
        key: 'arm',
        label: 'Braços',
        onStep: (delta) => {
          selection.armIndex = stepIndex(selection.armIndex, MONSTER_PARTS.armVariants.length, delta);
        },
      })
    );

    controlsEl.appendChild(
      buildStepperRow({
        key: 'leg',
        label: 'Pernas',
        onStep: (delta) => {
          selection.legIndex = stepIndex(selection.legIndex, MONSTER_PARTS.legVariants.length, delta);
        },
      })
    );

    controlsEl.appendChild(
      buildStepperRow({
        key: 'eye',
        label: 'Olhos',
        onStep: (delta) => {
          selection.eyeIndex = stepIndex(selection.eyeIndex, MONSTER_PARTS.eyes.length, delta);
        },
      })
    );

    controlsEl.appendChild(
      buildStepperRow({
        key: 'mouth',
        label: 'Boca',
        onStep: (delta) => {
          selection.mouthIndex = stepIndex(selection.mouthIndex, MONSTER_PARTS.mouths.length, delta);
        },
      })
    );

    controlsEl.appendChild(
      buildStepperRow({
        key: 'detail',
        label: 'Detalhe',
        onStep: (delta) => {
          selection.detailIndex = stepIndex(
            selection.detailIndex,
            MONSTER_PARTS.detailSuffixes.length,
            delta,
            true
          );
        },
      })
    );

    updateControlsLabels();
  }

  function randomizeParts() {
    selection.colorIndex = randomInt(MONSTER_COLORS.length);
    selection.bodyIndex = randomInt(MONSTER_PARTS.bodyVariants.length);
    selection.armIndex = randomInt(MONSTER_PARTS.armVariants.length);
    selection.legIndex = randomInt(MONSTER_PARTS.legVariants.length);
    selection.eyeIndex = randomInt(MONSTER_PARTS.eyes.length);
    selection.mouthIndex = randomInt(MONSTER_PARTS.mouths.length);
    selection.detailIndex = randomInt(MONSTER_PARTS.detailSuffixes.length + 1) - 1;
    updateControlsLabels();
    onUiAction?.('randomize');
  }

  function renderRecordsBanner(records) {
    if (!bestRecordEl) return;
    bestRecordEl.replaceChildren();

    if (!records || !records.totalRuns) {
      const pill = document.createElement('span');
      pill.className = 'record-pill';
      pill.append(
        createIconEl('scroll', { size: 13 }),
        document.createTextNode('Nenhuma rebelião registrada — personalize seu monstro e conquiste as 10 arenas!')
      );
      bestRecordEl.appendChild(pill);
      return;
    }

    const items = [
      { icon: 'trophy', text: `Melhor Fase: ${records.bestStage ?? 0}/10` },
      { icon: 'skull', text: `Recorde de Abates: ${records.bestKills ?? 0}` },
      { icon: 'crown', text: `Vitórias: ${records.victories ?? 0}/${records.totalRuns}` },
    ];
    if (Number.isFinite(records.fastestVictorySec)) {
      items.push({ icon: 'clock', text: `Melhor Tempo: ${formatDuration(records.fastestVictorySec)}` });
    }

    for (const item of items) {
      const pill = document.createElement('span');
      pill.className = 'record-pill';
      pill.append(createIconEl(item.icon, { size: 13 }), document.createTextNode(item.text));
      bestRecordEl.appendChild(pill);
    }
  }

  function updatePreview(dt = 0.016) {
    if (!previewCtx || !previewCanvas) return;
    animTime += Math.max(0, dt);

    const w = previewCanvas.width;
    const h = previewCanvas.height;
    previewCtx.clearRect(0, 0, w, h);

    const cycle = animTime % 2.6;
    const isSwinging = cycle > 2.15;
    const swingProgress = isSwinging ? Math.min(1, (cycle - 2.15) / 0.25) : 0;

    const previewEntity = {
      x: w / 2,
      y: h / 2 + 10 + Math.sin(animTime * 3.2) * 3,
      radius: 26,
      facingAngle: Math.sin(animTime * 1.1) * 0.18,
      appearance: getAppearance(),
      walkCycle: animTime * 4.5,
      isSwinging,
      swingProgress,
      isDashing: false,
      invulnTimer: 0,
      hitFlashTimer: 0,
      burnTimer: 0,
      slowTimer: 0,
      tierIndex: 0,
      isBoss: false,
      hp: 120,
      maxHp: 120,
      bossState: null,
    };

    drawMonster(previewCtx, previewEntity, { scale: 2.1, showHpBar: false });
  }

  function show(records) {
    starterCandyId = null;
    hasDrawnStarterCandy = false;
    if (drawCandyBtn) {
      drawCandyBtn.disabled = false;
      setButtonIconLabel(drawCandyBtn, 'candy', 'Sortear Bala Inicial', 16);
    }
    renderCandyPreview();
    renderRecordsBanner(records);
    if (screenEl) {
      screenEl.classList.remove('hidden');
    }
    updatePreview(0);
  }

  function hide() {
    if (screenEl) {
      screenEl.classList.add('hidden');
    }
  }

  if (randomizeBtn) {
    randomizeBtn.addEventListener('click', randomizeParts);
  }

  if (drawCandyBtn) {
    drawCandyBtn.addEventListener('click', () => {
      drawStarterCandy(true);
    });
  }

  if (startRunBtn) {
    startRunBtn.addEventListener('click', () => {
      if (!starterCandyId) {
        drawStarterCandy(false);
      }
      onUiAction?.('start');
      onStartRun?.({
        appearance: getAppearance(),
        starterCandyId,
      });
    });
  }

  buildControls();
  renderCandyPreview();

  return {
    show,
    hide,
    updatePreview,
    getAppearance,
    getStarterCandyId,
  };
}
