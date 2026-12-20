import {
  STAT_KEYS,
  STAT_MAX,
  STAT_METADATA,
  getUpgradeCost,
  getUpgradeInflationMultiplier,
} from '../config/contract.js';
import { getCandyById } from '../config/candies.js';
import { createIconEl, getCandyIconName, getStatIconName } from './icons.js';

const STAT_ACCENT_COLORS = Object.freeze({
  speed: '#facc15',
  force: '#f87171',
  regen: '#4ade80',
  luck: '#c084fc',
});

/**
 * Controlador do Santuário de Energia Maligna (`UPGRADE_SHOP`).
 * Exibe os 4 atributos (incluindo Sorte) entre fases com 1 parada livre de compra.
 */
export function createUpgradeUI() {
  const screenEl = document.getElementById('screen-upgrade-shop');
  const stageInfoEl = document.getElementById('shop-stage-info');
  const inflationBannerEl = document.getElementById('shop-ssj-inflation-banner');
  const energyDisplayEl = document.getElementById('shop-energy-display');
  const statsGridEl = document.getElementById('shop-stats-grid');
  const candiesSummaryEl = document.getElementById('shop-candies-summary');
  const nextStageBtn = document.getElementById('btn-next-stage');

  let activeOnBuyStat = null;
  let activeOnNextStage = null;
  let currentNextStageConfig = null;
  let lastUpgradedStat = null;

  function renderCandies(runState) {
    if (!candiesSummaryEl) return;
    candiesSummaryEl.replaceChildren();

    const candyIds = Array.isArray(runState?.candies) ? runState.candies : [];
    const stats = runState?.stats ?? { speed: 1, force: 1, regen: 1, luck: 1 };

    if (candyIds.length === 0) {
      const emptyEl = document.createElement('span');
      emptyEl.className = 'hud-candy-empty';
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

      const icon = createIconEl(getCandyIconName(candy.id), { size: 14 });
      icon.style.color = candy.color;
      badge.append(icon, document.createTextNode(candy.name));
      candiesSummaryEl.appendChild(badge);
    }
  }

  function renderInflationBanner(ssjTransformCount) {
    if (!inflationBannerEl) return;
    if (ssjTransformCount > 0) {
      const pct = Math.round((getUpgradeInflationMultiplier(ssjTransformCount) - 1) * 100);
      inflationBannerEl.classList.remove('hidden');
      inflationBannerEl.replaceChildren(
        createIconEl('lightning', { size: 15 }),
        document.createTextNode(`Aura SSJ ativa: upgrades +${pct}% (${ssjTransformCount}×)`)
      );
    } else {
      inflationBannerEl.classList.add('hidden');
      inflationBannerEl.replaceChildren();
    }
  }

  function renderStats(runState) {
    if (!statsGridEl) return;
    statsGridEl.replaceChildren();

    const stats = runState?.stats ?? { speed: 1, force: 1, regen: 1, luck: 1 };
    const evilEnergy = Math.max(0, Math.floor(runState?.evilEnergy ?? 0));
    const ssjTransformCount = Math.max(0, Math.floor(Number(runState?.ssjTransformCount) || 0));
    const ownedCandies = (Array.isArray(runState?.candies) ? runState.candies : [])
      .map((id) => getCandyById(id))
      .filter(Boolean);

    for (const key of STAT_KEYS) {
      const meta = STAT_METADATA[key];
      const level = Math.max(1, Math.min(STAT_MAX, Number(stats[key]) || 1));
      const cost = getUpgradeCost(level, ssjTransformCount);
      const isMaxed = cost === null || level >= STAT_MAX;
      const canAfford = !isMaxed && evilEnergy >= cost;

      const card = document.createElement('div');
      card.className =
        lastUpgradedStat === key ? 'shop-stat-card stat-upgraded' : 'shop-stat-card';

      const topRow = document.createElement('div');
      topRow.className = 'shop-stat-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'shop-stat-name';
      const statIcon = createIconEl(getStatIconName(key), { size: 17 });
      statIcon.style.color = STAT_ACCENT_COLORS[key] ?? '#e8dcc4';
      nameEl.append(statIcon, document.createTextNode(meta.label));

      const levelEl = document.createElement('span');
      levelEl.className = 'shop-stat-level';
      levelEl.textContent = `Nível ${level} / ${STAT_MAX}`;

      topRow.append(nameEl, levelEl);

      const descEl = document.createElement('p');
      descEl.className = 'shop-stat-desc';
      descEl.textContent = meta.description;

      // Sinergia com balas atuais (Sorte permanece 100% cosmética, sem conexão com balas)
      const synergyRow = document.createElement('div');
      synergyRow.className = 'shop-synergy-row';
      if (key === 'luck') {
        const chip = document.createElement('span');
        chip.className = 'shop-synergy-chip synergy-muted';
        chip.append(
          createIconEl('sparkle', { size: 11 }),
          document.createTextNode('Afinidade com presságios raros')
        );
        synergyRow.appendChild(chip);
      } else {
        const matchingCandies = ownedCandies.filter((c) => c.scaleStat === key);
        if (matchingCandies.length > 0) {
          for (const candy of matchingCandies) {
            const chip = document.createElement('span');
            chip.className = 'shop-synergy-chip';
            chip.style.borderColor = candy.color;
            const cIcon = createIconEl(getCandyIconName(candy.id), { size: 11 });
            cIcon.style.color = candy.color;
            chip.append(cIcon, document.createTextNode(candy.name));
            synergyRow.appendChild(chip);
          }
        } else {
          const emptyChip = document.createElement('span');
          emptyChip.className = 'shop-synergy-chip synergy-muted';
          emptyChip.textContent = 'Sem balas deste atributo ainda';
          synergyRow.appendChild(emptyChip);
        }
      }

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
      if (isMaxed) {
        buyBtn.append(
          createIconEl('check', { size: 15 }),
          document.createTextNode('Nível Máximo')
        );
      } else {
        const orbIcon = createIconEl('orb', { size: 15 });
        orbIcon.style.color = '#f0abfc';
        buyBtn.append(
          document.createTextNode('Evoluir ('),
          orbIcon,
          document.createTextNode(` ${cost})`)
        );
      }
      buyBtn.addEventListener('click', () => {
        lastUpgradedStat = key;
        activeOnBuyStat?.(key);
      });

      card.append(topRow, descEl, synergyRow, barsEl, buyBtn);
      statsGridEl.appendChild(card);
    }

    lastUpgradedStat = null;
  }

  function refresh(runState) {
    const evilEnergy = Math.max(0, Math.floor(runState?.evilEnergy ?? 0));
    const ssjTransformCount = Math.max(0, Math.floor(Number(runState?.ssjTransformCount) || 0));
    if (energyDisplayEl) {
      energyDisplayEl.textContent = String(evilEnergy);
    }
    renderInflationBanner(ssjTransformCount);
    if (stageInfoEl) {
      if (currentNextStageConfig) {
        stageInfoEl.textContent = `Próxima Arena: Fase ${currentNextStageConfig.id}/10 — ${currentNextStageConfig.name}`;
      } else {
        const nextNum = Math.min(10, (runState?.stageIndex ?? 0) + 1);
        stageInfoEl.textContent = `Prepare-se para a Fase ${nextNum}/10`;
      }
    }
    if (nextStageBtn) {
      const label = currentNextStageConfig
        ? `Avançar para Fase ${currentNextStageConfig.id}`
        : 'Avançar';
      nextStageBtn.replaceChildren(
        createIconEl('swords', { size: 17 }),
        document.createTextNode(label)
      );
    }

    renderStats(runState);
    renderCandies(runState);
  }

  function show({ runState, nextStageConfig = null, onBuyStat, onNextStage } = {}) {
    activeOnBuyStat = typeof onBuyStat === 'function' ? onBuyStat : null;
    activeOnNextStage = typeof onNextStage === 'function' ? onNextStage : null;
    currentNextStageConfig = nextStageConfig;
    lastUpgradedStat = null;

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
