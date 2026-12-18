import {
  STAT_KEYS,
  STAT_MAX,
  STAT_METADATA,
  getUpgradeCost,
} from '../config/contract.js';
import { getCandyById } from '../config/candies.js';

/**
 * Controlador do Santuário de Energia Maligna (`UPGRADE_SHOP`).
 * Exibe os 4 atributos (incluindo Sorte) entre fases com 1 parada livre de compra.
 */
export function createUpgradeUI() {
  const screenEl = document.getElementById('screen-upgrade-shop');
  const stageInfoEl = document.getElementById('shop-stage-info');
  const energyDisplayEl = document.getElementById('shop-energy-display');
  const statsGridEl = document.getElementById('shop-stats-grid');
  const candiesSummaryEl = document.getElementById('shop-candies-summary');
  const nextStageBtn = document.getElementById('btn-next-stage');

  let activeOnBuyStat = null;
  let activeOnNextStage = null;
  let currentNextStageConfig = null;

  function renderCandies(runState) {
    if (!candiesSummaryEl) return;
    candiesSummaryEl.replaceChildren();

    const candyIds = Array.isArray(runState?.candies) ? runState.candies : [];
    const stats = runState?.stats ?? { speed: 1, force: 1, regen: 1, luck: 1 };

    if (candyIds.length === 0) {
      const emptyEl = document.createElement('span');
      emptyEl.className = 'hud-candy-badge';
      emptyEl.textContent = 'Nenhuma bala na run';
      candiesSummaryEl.appendChild(emptyEl);
      return;
    }

    for (const id of candyIds) {
      const candy = getCandyById(id);
      if (!candy) continue;

      const badge = document.createElement('span');
      badge.className = 'hud-candy-badge';
      badge.style.borderColor = candy.color;
      badge.title = `${candy.name} (${candy.scaleLabel}): ${candy.describeEffect(stats)}`;
      badge.textContent = `${candy.icon} ${candy.name}`;
      candiesSummaryEl.appendChild(badge);
    }
  }

  function renderStats(runState) {
    if (!statsGridEl) return;
    statsGridEl.replaceChildren();

    const stats = runState?.stats ?? { speed: 1, force: 1, regen: 1, luck: 1 };
    const evilEnergy = Math.max(0, Math.floor(runState?.evilEnergy ?? 0));

    for (const key of STAT_KEYS) {
      const meta = STAT_METADATA[key];
      const level = Math.max(1, Math.min(STAT_MAX, Number(stats[key]) || 1));
      const cost = getUpgradeCost(level);
      const isMaxed = cost === null || level >= STAT_MAX;
      const canAfford = !isMaxed && evilEnergy >= cost;

      const card = document.createElement('div');
      card.className = 'shop-stat-card';

      const topRow = document.createElement('div');
      topRow.className = 'shop-stat-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'shop-stat-name';
      nameEl.textContent = `${meta.icon} ${meta.label}`;

      const levelEl = document.createElement('span');
      levelEl.className = 'shop-stat-level';
      levelEl.textContent = `Nível ${level} / ${STAT_MAX}`;

      topRow.append(nameEl, levelEl);

      const descEl = document.createElement('p');
      descEl.className = 'shop-stat-desc';
      descEl.textContent = meta.description;

      const barsEl = document.createElement('div');
      barsEl.className = 'shop-stat-bars';
      for (let pipIdx = 1; pipIdx <= STAT_MAX; pipIdx += 1) {
        const pip = document.createElement('span');
        pip.className = pipIdx <= level ? 'shop-pip filled' : 'shop-pip';
        barsEl.appendChild(pip);
      }

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = canAfford ? 'btn btn-accent' : 'btn btn-secondary';
      buyBtn.dataset.stat = key;
      buyBtn.disabled = isMaxed || !canAfford;
      buyBtn.textContent = isMaxed ? 'Nível Máximo' : `Evoluir (🔮 ${cost})`;
      buyBtn.addEventListener('click', () => {
        activeOnBuyStat?.(key);
      });

      card.append(topRow, descEl, barsEl, buyBtn);
      statsGridEl.appendChild(card);
    }
  }

  function refresh(runState) {
    const evilEnergy = Math.max(0, Math.floor(runState?.evilEnergy ?? 0));
    if (energyDisplayEl) {
      energyDisplayEl.textContent = String(evilEnergy);
    }
    if (stageInfoEl) {
      if (currentNextStageConfig) {
        stageInfoEl.textContent = `Próxima Arena: Fase ${currentNextStageConfig.id}/10 — ${currentNextStageConfig.name}`;
      } else {
        const nextNum = Math.min(10, (runState?.stageIndex ?? 0) + 1);
        stageInfoEl.textContent = `Prepare-se para a Fase ${nextNum}/10`;
      }
    }
    if (nextStageBtn) {
      nextStageBtn.textContent = currentNextStageConfig
        ? `Avançar para Fase ${currentNextStageConfig.id}`
        : 'Avançar';
    }

    renderStats(runState);
    renderCandies(runState);
  }

  function show({ runState, nextStageConfig = null, onBuyStat, onNextStage } = {}) {
    activeOnBuyStat = typeof onBuyStat === 'function' ? onBuyStat : null;
    activeOnNextStage = typeof onNextStage === 'function' ? onNextStage : null;
    currentNextStageConfig = nextStageConfig;

    refresh(runState);
    screenEl?.classList.remove('hidden');
  }

  function hide() {
    screenEl?.classList.add('hidden');
  }

  nextStageBtn?.addEventListener('click', () => {
    activeOnNextStage?.();
  });

  return {
    show,
    refresh,
    hide,
  };
}
