import { getCandyById } from '../config/candies.js';

/**
 * Controlador da HUD in-game (`PLAYING`).
 */
export function createHudUI() {
  const hudEl = document.getElementById('hud-overlay');
  const hpFillEl = document.getElementById('hud-hp-fill');
  const hpTextEl = document.getElementById('hud-hp-text');
  const energyValueEl = document.getElementById('hud-energy-value');
  const stageLabelEl = document.getElementById('hud-stage-label');
  const enemiesRemainingEl = document.getElementById('hud-enemies-remaining');
  const dashFillEl = document.getElementById('hud-dash-fill');
  const dashTextEl = document.getElementById('hud-dash-text');
  const candiesListEl = document.getElementById('hud-candies-list');
  const statsMiniEl = document.getElementById('hud-stats-mini');

  const bossBarEl = document.getElementById('hud-boss-bar');
  const bossNameEl = document.getElementById('hud-boss-name');
  const bossHpFillEl = document.getElementById('hud-boss-hp-fill');
  const bossHpTextEl = document.getElementById('hud-boss-hp-text');

  let lastCandiesKey = '';
  let lastStatsKey = '';

  function show() {
    if (hudEl) {
      hudEl.classList.remove('hidden');
    }
  }

  function hide() {
    if (hudEl) {
      hudEl.classList.add('hidden');
    }
  }

  function renderStatsMini(stats) {
    if (!statsMiniEl) return;
    const speed = stats?.speed ?? 1;
    const force = stats?.force ?? 1;
    const regen = stats?.regen ?? 1;
    const luck = stats?.luck ?? 1;
    const key = `${speed}|${force}|${regen}|${luck}`;
    if (key === lastStatsKey) return;
    lastStatsKey = key;

    statsMiniEl.replaceChildren();
    const chips = [
      { label: '⚡ VEL', value: speed },
      { label: '💪 FOR', value: force },
      { label: '💚 REG', value: regen },
      { label: '🍀 SOR', value: luck },
    ];

    for (const chipData of chips) {
      const chip = document.createElement('span');
      chip.className = 'hud-stat-chip';
      chip.textContent = `${chipData.label} ${chipData.value}`;
      statsMiniEl.appendChild(chip);
    }
  }

  function renderCandies(candies, stats) {
    if (!candiesListEl) return;
    const list = Array.isArray(candies) ? candies : [];
    const statsKey = `${stats?.speed ?? 1}|${stats?.force ?? 1}|${stats?.regen ?? 1}`;
    const idsKey = list
      .map((item) => (typeof item === 'string' ? item : item?.id ?? ''))
      .join(',') + `::${statsKey}`;
    if (idsKey === lastCandiesKey) return;
    lastCandiesKey = idsKey;

    candiesListEl.replaceChildren();

    if (list.length === 0) {
      const emptyEl = document.createElement('span');
      emptyEl.className = 'hud-candy-badge';
      emptyEl.textContent = 'Nenhuma bala';
      candiesListEl.appendChild(emptyEl);
      return;
    }

    for (const entry of list) {
      const candy = typeof entry === 'string' ? getCandyById(entry) : entry;
      if (!candy) continue;

      const badge = document.createElement('span');
      badge.className = 'hud-candy-badge';
      badge.style.borderColor = candy.color;
      badge.title = `${candy.name} (${candy.scaleLabel}): ${candy.describeEffect(stats)}`;
      badge.textContent = `${candy.icon} ${candy.name}`;
      candiesListEl.appendChild(badge);
    }
  }

  function update(hudState) {
    if (!hudState) return;

    const maxHp = Math.max(1, Number(hudState.maxHp) || 1);
    const hp = Math.max(0, Math.min(maxHp, Number(hudState.hp) || 0));
    const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));

    if (hpFillEl) {
      hpFillEl.style.width = `${hpPct.toFixed(1)}%`;
    }
    if (hpTextEl) {
      hpTextEl.textContent = `${Math.ceil(hp)} / ${Math.ceil(maxHp)}`;
    }

    if (energyValueEl) {
      energyValueEl.textContent = String(Math.max(0, Math.floor(hudState.evilEnergy ?? 0)));
    }

    if (stageLabelEl) {
      const stageNum = hudState.stageNumber ?? 1;
      const stageName = hudState.stageName ?? '';
      stageLabelEl.textContent = `Fase ${stageNum}/10 — ${stageName}`;
    }

    if (enemiesRemainingEl) {
      enemiesRemainingEl.textContent = String(Math.max(0, Math.floor(hudState.enemiesRemaining ?? 0)));
    }

    const dashTotal = Math.max(0.01, Number(hudState.dashCooldownTotal) || 1.6);
    const dashRem = Math.max(0, Number(hudState.dashCooldownRemaining) || 0);
    const dashPct = dashRem <= 0 ? 100 : Math.max(0, Math.min(100, ((dashTotal - dashRem) / dashTotal) * 100));

    if (dashFillEl) {
      dashFillEl.style.width = `${dashPct.toFixed(1)}%`;
    }
    if (dashTextEl) {
      dashTextEl.textContent = dashRem <= 0.02 ? 'Pronto' : `${dashRem.toFixed(1)}s`;
    }

    renderStatsMini(hudState.stats);
    renderCandies(hudState.candies, hudState.stats);

    if (bossBarEl) {
      const boss = hudState.boss;
      if (boss && boss.maxHp > 0) {
        bossBarEl.classList.remove('hidden');
        const bossMax = Math.max(1, boss.maxHp);
        const bossHp = Math.max(0, Math.min(bossMax, boss.hp));
        const bossPct = Math.max(0, Math.min(100, (bossHp / bossMax) * 100));
        if (bossNameEl) {
          bossNameEl.textContent = `👑 ${boss.name || 'Rei Monstro'}`;
        }
        if (bossHpFillEl) {
          bossHpFillEl.style.width = `${bossPct.toFixed(1)}%`;
        }
        if (bossHpTextEl) {
          bossHpTextEl.textContent = `${Math.ceil(bossHp)} / ${Math.ceil(bossMax)}`;
        }
      } else {
        bossBarEl.classList.add('hidden');
      }
    }
  }

  return {
    show,
    hide,
    update,
  };
}
