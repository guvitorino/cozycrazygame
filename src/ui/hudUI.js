import { ARENA_HEIGHT, ARENA_WIDTH, ELEMENT_METADATA, SSJ_TIERS } from '../config/contract.js';
import { getCandyById } from '../config/candies.js';
import { drawMonster } from '../render/monsterRenderer.js';
import {
  createIconEl,
  getCandyIconName,
  getElementIconName,
} from './icons.js';

const PROXIMITY_MARGIN = 44;

const HUD_PROXIMITY_FALLBACK_RECTS = Object.freeze([
  { selector: '.hud-vitals', rect: { x1: 0, y1: 0, x2: 330, y2: 215 } },
  { selector: '.hud-stage-box', rect: { x1: 770, y1: 0, x2: 1100, y2: 110 } },
  { selector: '.hud-boss-wrap', rect: { x1: 360, y1: 75, x2: 920, y2: 165 } },
  { selector: '.hud-energy-corner', rect: { x1: 1080, y1: 635, x2: 1280, y2: 720 } },
]);

function triggerOneShotClass(el, className) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

/**
 * Controlador da HUD in-game (`PLAYING`).
 */
export function createHudUI() {
  const gameCanvas = document.getElementById('game-canvas');
  const hudEl = document.getElementById('hud-overlay');
  const topRowEl = hudEl ? hudEl.querySelector('.hud-top-row') : null;
  const topControlsEl = document.getElementById('top-controls');
  const vitalsEl = hudEl ? hudEl.querySelector('.hud-vitals') : null;
  const vignetteEl = document.getElementById('hud-vignette');
  const portraitCanvas = document.getElementById('hud-portrait-canvas');
  const portraitCtx = portraitCanvas ? portraitCanvas.getContext('2d') : null;

  const stageBannerEl = document.getElementById('hud-stage-banner');
  const stageBannerKickerEl = document.getElementById('stage-banner-kicker');
  const stageBannerTitleEl = document.getElementById('stage-banner-title');

  const hpFillEl = document.getElementById('hud-hp-fill');
  const hpTrailEl = document.getElementById('hud-hp-trail');
  const hpTextEl = document.getElementById('hud-hp-text');
  const energyValueEl = document.getElementById('hud-energy-value');
  const stageLabelEl = document.getElementById('hud-stage-label');
  const stageProgressFillEl = document.getElementById('hud-stage-progress-fill');
  const enemiesRemainingEl = document.getElementById('hud-enemies-remaining');
  const dashFillEl = document.getElementById('hud-dash-fill');
  const dashTrackEl = hudEl ? hudEl.querySelector('.dash-track') : null;
  const dashTextEl = document.getElementById('hud-dash-text');
  const candiesListEl = document.getElementById('hud-candies-list');
  const weaknessBadgeEl = document.getElementById('hud-weakness-badge');
  const ssjBadgeEl = document.getElementById('hud-ssj-badge');
  const debuffsListEl = document.getElementById('hud-debuffs-list');

  const bossBarEl = document.getElementById('hud-boss-bar');
  const bossNameEl = document.getElementById('hud-boss-name');
  const bossHpFillEl = document.getElementById('hud-boss-hp-fill');
  const bossHpTrailEl = document.getElementById('hud-boss-hp-trail');
  const bossHpTextEl = document.getElementById('hud-boss-hp-text');

  const proximityBlocks = HUD_PROXIMITY_FALLBACK_RECTS.map(({ selector, rect }) => ({
    el: hudEl ? hudEl.querySelector(selector) : document.querySelector(selector),
    fallbackRect: rect,
  }));

  let lastCandiesKey = '';
  let lastWeaknessKey = null;
  let lastSsjKey = null;
  let lastDebuffsKey = null;
  let lastPortraitKey = '';
  let lastBossNameKey = '';
  let lastTopClearance = 0;

  let lastHp = null;
  let lastEnergy = null;
  let lastEnemiesRemaining = null;
  let wasDashCooling = false;
  let damageFlashTimeout = null;
  let bannerTimeout = null;

  function syncTopControlsClearance() {
    if (!topRowEl || !topControlsEl) return;
    const rect =
      typeof topControlsEl.getBoundingClientRect === 'function'
        ? topControlsEl.getBoundingClientRect()
        : null;
    const controlsWidth = rect && rect.width > 0 ? Math.ceil(rect.width) : 0;
    const clearance = Math.max(210, controlsWidth + 24);
    if (clearance !== lastTopClearance) {
      lastTopClearance = clearance;
      topRowEl.style.paddingRight = `${clearance}px`;
    }
  }

  function clearProximityFade() {
    for (const block of proximityBlocks) {
      if (block.el) {
        block.el.classList.remove('hud-proximity-fade');
      }
    }
  }

  function resetReactiveState() {
    lastHp = null;
    lastEnergy = null;
    lastEnemiesRemaining = null;
    wasDashCooling = false;
    if (damageFlashTimeout) {
      clearTimeout(damageFlashTimeout);
      damageFlashTimeout = null;
    }
    vignetteEl?.classList.remove('damage-flash', 'hp-critical');
    vitalsEl?.classList.remove('hp-critical');
  }

  function show() {
    resetReactiveState();
    if (hudEl) {
      hudEl.classList.remove('hidden');
    }
    syncTopControlsClearance();
  }

  function hide() {
    clearProximityFade();
    resetReactiveState();
    if (bannerTimeout) {
      clearTimeout(bannerTimeout);
      bannerTimeout = null;
    }
    stageBannerEl?.classList.add('hidden');
    if (hudEl) {
      hudEl.classList.add('hidden');
    }
  }

  function showStageBanner(stageNumber, stageName, hasBoss = false) {
    if (!stageBannerEl) return;
    if (bannerTimeout) {
      clearTimeout(bannerTimeout);
      bannerTimeout = null;
    }
    if (stageBannerKickerEl) {
      stageBannerKickerEl.textContent = hasBoss
        ? `ARENA FINAL — FASE ${stageNumber} DE 10`
        : `ARENA ${stageNumber} DE 10`;
    }
    if (stageBannerTitleEl) {
      stageBannerTitleEl.textContent = stageName || '';
    }
    stageBannerEl.classList.remove('hidden');
    stageBannerEl.style.animation = 'none';
    void stageBannerEl.offsetWidth;
    stageBannerEl.style.animation = '';

    bannerTimeout = setTimeout(() => {
      stageBannerEl.classList.add('hidden');
      bannerTimeout = null;
    }, 2450);
  }

  function renderPortrait(appearance, ssjLevel = 0) {
    if (!portraitCtx || !portraitCanvas || !appearance) return;
    const key = `${appearance.color}|${appearance.body}|${appearance.eye}|${appearance.mouth}|${appearance.detail}|${ssjLevel}`;
    if (key === lastPortraitKey) return;
    lastPortraitKey = key;

    const w = portraitCanvas.width;
    const h = portraitCanvas.height;
    portraitCtx.clearRect(0, 0, w, h);

    const portraitEntity = {
      x: w / 2,
      y: h / 2 + 6,
      radius: 20,
      facingAngle: 0,
      appearance,
      walkCycle: 0,
      isSwinging: false,
      swingProgress: 0,
      isDashing: false,
      invulnTimer: 0,
      hitFlashTimer: 0,
      burnTimer: 0,
      slowTimer: 0,
      tierIndex: 0,
      isBoss: false,
      hp: 100,
      maxHp: 100,
      ssjLevel: ssjLevel || 0,
    };

    drawMonster(portraitCtx, portraitEntity, { scale: 0.74, showHpBar: false });
  }

  function renderCandies(candies, stats) {
    if (!candiesListEl) return;
    const list = Array.isArray(candies) ? candies : [];
    const statsKey = `${stats?.speed ?? 1}|${stats?.force ?? 1}|${stats?.regen ?? 1}`;
    const idsKey =
      list.map((item) => (typeof item === 'string' ? item : item?.id ?? '')).join(',') +
      `::${statsKey}`;
    if (idsKey === lastCandiesKey) return;
    lastCandiesKey = idsKey;

    candiesListEl.replaceChildren();
    if (list.length === 0) return;

    for (const entry of list) {
      const candy = typeof entry === 'string' ? getCandyById(entry) : entry;
      if (!candy) continue;

      const slot = document.createElement('div');
      slot.className = 'hud-candy-slot';
      slot.tabIndex = 0;
      slot.style.color = candy.color;
      slot.style.setProperty('--candy-ring', candy.color);
      slot.setAttribute('aria-label', `${candy.name}: ${candy.describeEffect(stats)}`);

      const icon = createIconEl(getCandyIconName(candy.id), { size: 16 });

      const tooltip = document.createElement('div');
      tooltip.className = 'hud-candy-tooltip';

      const tipName = document.createElement('span');
      tipName.className = 'candy-tip-name';
      tipName.style.color = candy.color;
      tipName.textContent = candy.name;

      const tipScale = document.createElement('span');
      tipScale.className = 'candy-tip-scale';
      tipScale.textContent = candy.scaleLabel;

      const tipDesc = document.createElement('span');
      tipDesc.className = 'candy-tip-desc';
      tipDesc.textContent = candy.describeEffect(stats);

      tooltip.append(tipName, tipScale, tipDesc);
      slot.append(icon, tooltip);
      candiesListEl.appendChild(slot);
    }
  }

  function renderWeaknessBadge(playerWeakness) {
    if (!weaknessBadgeEl) return;
    const elem = playerWeakness ? ELEMENT_METADATA[playerWeakness] : null;
    const key = elem ? elem.key : '';
    if (key === lastWeaknessKey) return;
    lastWeaknessKey = key;

    if (!elem) {
      weaknessBadgeEl.classList.add('hidden');
      weaknessBadgeEl.removeAttribute('data-weakness');
      weaknessBadgeEl.removeAttribute('aria-label');
      weaknessBadgeEl.replaceChildren();
      weaknessBadgeEl.style.color = '';
      weaknessBadgeEl.style.backgroundColor = '';
      weaknessBadgeEl.style.borderColor = '';
      weaknessBadgeEl.style.removeProperty('--er-ring');
      return;
    }

    const labelText = `Fraqueza: ${elem.label} (+60% dano)`;
    weaknessBadgeEl.classList.remove('hidden');
    weaknessBadgeEl.dataset.weakness = elem.key;
    weaknessBadgeEl.tabIndex = 0;
    weaknessBadgeEl.setAttribute('aria-label', labelText);

    const tooltip = document.createElement('span');
    tooltip.className = 'hud-er-tooltip';
    tooltip.textContent = labelText;

    weaknessBadgeEl.replaceChildren(
      createIconEl(getElementIconName(elem.key), { size: 16, className: 'hud-er-main-icon' }),
      createIconEl('erArrowDown', { size: 12, className: 'hud-er-arrow hud-er-arrow-down' }),
      tooltip
    );
    weaknessBadgeEl.style.color = elem.color;
    weaknessBadgeEl.style.backgroundColor = elem.bgColor;
    weaknessBadgeEl.style.borderColor = '#070508';
    weaknessBadgeEl.style.setProperty('--er-ring', elem.borderColor);
  }

  function renderSsjBadge(ssjLevel) {
    if (!ssjBadgeEl) return;
    const rawLevel = Math.round(Number(ssjLevel) || 0);
    const tier = rawLevel >= 1 ? SSJ_TIERS[rawLevel] : null;
    const key = tier ? String(rawLevel) : '';
    if (key === lastSsjKey) return;
    lastSsjKey = key;

    if (!tier) {
      ssjBadgeEl.classList.add('hidden');
      ssjBadgeEl.removeAttribute('data-ssj-level');
      ssjBadgeEl.removeAttribute('aria-label');
      ssjBadgeEl.replaceChildren();
      ssjBadgeEl.style.color = '';
      ssjBadgeEl.style.backgroundColor = '';
      ssjBadgeEl.style.borderColor = '';
      ssjBadgeEl.style.removeProperty('--er-ring');
      return;
    }

    ssjBadgeEl.classList.remove('hidden');
    ssjBadgeEl.dataset.ssjLevel = String(rawLevel);
    ssjBadgeEl.tabIndex = 0;
    ssjBadgeEl.setAttribute('aria-label', tier.name);

    const tooltip = document.createElement('span');
    tooltip.className = 'hud-er-tooltip';
    tooltip.textContent = tier.name;

    ssjBadgeEl.replaceChildren(
      createIconEl('lightning', { size: 16, className: 'hud-er-main-icon' }),
      createIconEl('erArrowUp', { size: 12, className: 'hud-er-arrow hud-er-arrow-up' }),
      tooltip
    );
    ssjBadgeEl.style.color = tier.color;
    ssjBadgeEl.style.backgroundColor = tier.bgColor;
    ssjBadgeEl.style.borderColor = '#070508';
    ssjBadgeEl.style.setProperty('--er-ring', tier.borderColor);
  }

  function updateProximityFade(playerPos) {
    if (!playerPos || !Number.isFinite(playerPos.x) || !Number.isFinite(playerPos.y)) {
      clearProximityFade();
      return;
    }

    const px = playerPos.x;
    const py = playerPos.y;
    const canvasRect =
      gameCanvas && typeof gameCanvas.getBoundingClientRect === 'function'
        ? gameCanvas.getBoundingClientRect()
        : null;
    const hudRect =
      hudEl && typeof hudEl.getBoundingClientRect === 'function'
        ? hudEl.getBoundingClientRect()
        : null;
    const refRect =
      canvasRect && canvasRect.width > 0 && canvasRect.height > 0 ? canvasRect : hudRect;
    const hasLayout = Boolean(refRect && refRect.width > 0 && refRect.height > 0);
    const scaleX = hasLayout ? ARENA_WIDTH / refRect.width : 1;
    const scaleY = hasLayout ? ARENA_HEIGHT / refRect.height : 1;

    for (const block of proximityBlocks) {
      const el = block.el;
      if (!el) continue;

      if (el.classList.contains('hidden')) {
        el.classList.remove('hud-proximity-fade');
        continue;
      }

      let box = null;
      if (hasLayout) {
        const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
        if (!rect || rect.width <= 0 || rect.height <= 0) {
          el.classList.remove('hud-proximity-fade');
          continue;
        }
        box = {
          x1: (rect.left - refRect.left) * scaleX,
          y1: (rect.top - refRect.top) * scaleY,
          x2: (rect.right - refRect.left) * scaleX,
          y2: (rect.bottom - refRect.top) * scaleY,
        };
      } else {
        box = block.fallbackRect;
      }

      const isNear =
        px >= box.x1 - PROXIMITY_MARGIN &&
        px <= box.x2 + PROXIMITY_MARGIN &&
        py >= box.y1 - PROXIMITY_MARGIN &&
        py <= box.y2 + PROXIMITY_MARGIN;

      el.classList.toggle('hud-proximity-fade', isNear);
    }
  }

  function renderDebuffs(debuffs) {
    if (!debuffsListEl) return;

    const burnTimer = Number(debuffs?.burnTimer) || 0;
    const slowTimer = Number(debuffs?.slowTimer) || 0;
    const poisonTimer = Number(debuffs?.poisonTimer) || 0;
    const lightningFlashTimer = Number(debuffs?.lightningFlashTimer) || 0;

    const activeItems = [];
    if (burnTimer > 0) {
      const t = `${Math.max(0.1, burnTimer).toFixed(1)}s`;
      activeItems.push({
        key: 'fire',
        shortTimer: t,
        tooltipText: `Queimadura ${t}`,
      });
    }
    if (slowTimer > 0) {
      const t = `${Math.max(0.1, slowTimer).toFixed(1)}s`;
      activeItems.push({
        key: 'ice',
        shortTimer: t,
        tooltipText: `Lento ${t}`,
      });
    }
    if (poisonTimer > 0) {
      const t = `${Math.max(0.1, poisonTimer).toFixed(1)}s`;
      activeItems.push({
        key: 'poison',
        shortTimer: t,
        tooltipText: `Veneno ${t} (-50% Reg)`,
      });
    }
    if (lightningFlashTimer > 0) {
      activeItems.push({
        key: 'lightning',
        shortTimer: '',
        tooltipText: 'Choque!',
      });
    }

    const cacheKey = activeItems.map((item) => `${item.key}:${item.tooltipText}`).join('|');
    if (cacheKey === lastDebuffsKey) return;
    lastDebuffsKey = cacheKey;

    debuffsListEl.replaceChildren();
    for (const item of activeItems) {
      const pill = document.createElement('span');
      pill.className = `hud-er-icon hud-debuff-pill debuff-${item.key}`;
      pill.tabIndex = 0;
      pill.setAttribute('aria-label', item.tooltipText);

      const children = [
        createIconEl(getElementIconName(item.key), { size: 16, className: 'hud-er-main-icon' }),
        createIconEl('erArrowDown', { size: 12, className: 'hud-er-arrow hud-er-arrow-down' }),
      ];

      if (item.shortTimer) {
        const timerBadge = document.createElement('span');
        timerBadge.className = 'hud-er-timer';
        timerBadge.textContent = item.shortTimer;
        children.push(timerBadge);
      }

      const tooltip = document.createElement('span');
      tooltip.className = 'hud-er-tooltip';
      tooltip.textContent = item.tooltipText;
      children.push(tooltip);

      pill.append(...children);
      debuffsListEl.appendChild(pill);
    }
  }

  function update(hudState) {
    if (!hudState) return;
    syncTopControlsClearance();

    const maxHp = Math.max(1, Number(hudState.maxHp) || 1);
    const hp = Math.max(0, Math.min(maxHp, Number(hudState.hp) || 0));
    const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));

    if (lastHp !== null && hp < lastHp - 0.5) {
      if (vignetteEl) {
        vignetteEl.classList.add('damage-flash');
        if (damageFlashTimeout) clearTimeout(damageFlashTimeout);
        damageFlashTimeout = setTimeout(() => {
          vignetteEl.classList.remove('damage-flash');
          damageFlashTimeout = null;
        }, 220);
      }
    }
    lastHp = hp;

    const isCritical = hpPct > 0 && hpPct < 25;
    vitalsEl?.classList.toggle('hp-critical', isCritical);
    vignetteEl?.classList.toggle('hp-critical', isCritical);

    if (hpFillEl) {
      hpFillEl.style.width = `${hpPct.toFixed(1)}%`;
    }
    if (hpTrailEl) {
      hpTrailEl.style.width = `${hpPct.toFixed(1)}%`;
    }
    if (hpTextEl) {
      hpTextEl.textContent = `${Math.ceil(hp)} / ${Math.ceil(maxHp)}`;
    }

    const energy = Math.max(0, Math.floor(hudState.evilEnergy ?? 0));
    if (energyValueEl) {
      if (lastEnergy !== null && energy > lastEnergy) {
        triggerOneShotClass(energyValueEl, 'hud-pop');
      }
      energyValueEl.textContent = String(energy);
    }
    lastEnergy = energy;

    const stageNum = hudState.stageNumber ?? 1;
    const stageName = hudState.stageName ?? '';
    if (stageLabelEl) {
      stageLabelEl.textContent = `Fase ${stageNum}/10 — ${stageName}`;
    }

    const remaining = Math.max(0, Math.floor(hudState.enemiesRemaining ?? 0));
    if (enemiesRemainingEl) {
      if (lastEnemiesRemaining !== null && remaining < lastEnemiesRemaining) {
        triggerOneShotClass(enemiesRemainingEl, 'hud-pop');
      }
      enemiesRemainingEl.textContent = String(remaining);
    }
    lastEnemiesRemaining = remaining;

    if (stageProgressFillEl) {
      const total = Math.max(1, Number(hudState.stageTotalEnemies) || remaining || 1);
      const defeatedPct = Math.max(0, Math.min(100, ((total - remaining) / total) * 100));
      stageProgressFillEl.style.width = `${defeatedPct.toFixed(1)}%`;
    }

    const dashTotal = Math.max(0.01, Number(hudState.dashCooldownTotal) || 1.6);
    const dashRem = Math.max(0, Number(hudState.dashCooldownRemaining) || 0);
    const isDashReady = dashRem <= 0.02;
    const dashPct = isDashReady
      ? 100
      : Math.max(0, Math.min(100, ((dashTotal - dashRem) / dashTotal) * 100));

    if (wasDashCooling && isDashReady) {
      triggerOneShotClass(dashTrackEl, 'dash-ready-flash');
    }
    wasDashCooling = !isDashReady;

    if (dashFillEl) {
      dashFillEl.style.width = `${dashPct.toFixed(1)}%`;
    }
    if (dashTextEl) {
      dashTextEl.textContent = isDashReady ? 'Pronto' : `${dashRem.toFixed(1)}s`;
    }

    renderPortrait(hudState.appearance, hudState.ssjLevel ?? 0);
    renderCandies(hudState.candies, hudState.stats);
    renderWeaknessBadge(hudState.playerWeakness);
    renderSsjBadge(hudState.ssjLevel ?? 0);
    renderDebuffs(hudState.debuffs);

    if (bossBarEl) {
      const boss = hudState.boss;
      if (boss && boss.maxHp > 0) {
        const isEnraged = Boolean(boss.isEnraged);
        bossBarEl.classList.remove('hidden');
        bossBarEl.classList.toggle('enraged', isEnraged);
        const bossMax = Math.max(1, boss.maxHp);
        const bossHp = Math.max(0, Math.min(bossMax, boss.hp));
        const bossPct = Math.max(0, Math.min(100, (bossHp / bossMax) * 100));

        const bossTitle = `${boss.name || 'Rei Monstro'}${isEnraged ? ' (FÚRIA!)' : ''}`;
        if (bossNameEl && bossTitle !== lastBossNameKey) {
          lastBossNameKey = bossTitle;
          bossNameEl.replaceChildren(
            createIconEl('crown', { size: 16 }),
            document.createTextNode(bossTitle)
          );
        }
        if (bossHpFillEl) {
          bossHpFillEl.style.width = `${bossPct.toFixed(1)}%`;
        }
        if (bossHpTrailEl) {
          bossHpTrailEl.style.width = `${bossPct.toFixed(1)}%`;
        }
        if (bossHpTextEl) {
          bossHpTextEl.textContent = `${Math.ceil(bossHp)} / ${Math.ceil(bossMax)}`;
        }
      } else {
        bossBarEl.classList.add('hidden');
        bossBarEl.classList.remove('enraged');
      }
    }

    updateProximityFade(hudState.playerPos);
  }

  return {
    show,
    hide,
    showStageBanner,
    update,
  };
}
