import { CANDY_GROUPS } from '../config/candies.js';

function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0m 00s';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Controlador das telas narrativas: prólogo/transição, recompensa da fase e fim de run.
 */
export function createNarrativeUI() {
  const introScreenEl = document.getElementById('screen-narrative');
  const introKickerEl = document.getElementById('narrative-kicker');
  const introTitleEl = document.getElementById('narrative-title');
  const introTextEl = document.getElementById('narrative-text');
  const introMetaEl = document.getElementById('narrative-meta');
  const introContinueBtn = document.getElementById('btn-narrative-continue');

  const rewardScreenEl = document.getElementById('screen-stage-reward');
  const rewardTitleEl = document.getElementById('reward-stage-title');
  const rewardNarrativeEl = document.getElementById('reward-narrative-text');
  const rewardCandyCardEl = document.getElementById('reward-candy-card');
  const rewardCandyTypeEl = document.getElementById('reward-candy-type');
  const rewardCandyNameEl = document.getElementById('reward-candy-name');
  const rewardCandyDescEl = document.getElementById('reward-candy-desc');
  const rewardCandyScaleEl = document.getElementById('reward-candy-scale');
  const rewardContinueBtn = document.getElementById('btn-reward-continue');

  const endScreenEl = document.getElementById('screen-end');
  const endTitleEl = document.getElementById('end-title');
  const endNarrativeEl = document.getElementById('end-narrative');
  const endStatsSummaryEl = document.getElementById('end-stats-summary');
  const endRecordsEl = document.getElementById('end-records');
  const endRestartBtn = document.getElementById('btn-restart-run');

  let activeIntroContinue = null;
  let activeRewardContinue = null;
  let activeRestart = null;

  function hideAll() {
    introScreenEl?.classList.add('hidden');
    rewardScreenEl?.classList.add('hidden');
    endScreenEl?.classList.add('hidden');
  }

  function renderParagraphs(container, content) {
    if (!container) return;
    container.replaceChildren();
    const list = Array.isArray(content)
      ? content
      : Array.isArray(content?.paragraphs)
        ? content.paragraphs
        : typeof content === 'string' && content.trim()
          ? [content]
          : [];

    for (const text of list) {
      const p = document.createElement('p');
      p.textContent = text;
      container.appendChild(p);
    }
  }

  function showIntro({ kicker = 'Prólogo', title = '', paragraphs = [], meta = '', onContinue } = {}) {
    hideAll();
    activeIntroContinue = typeof onContinue === 'function' ? onContinue : null;

    if (introKickerEl) introKickerEl.textContent = kicker;
    if (introTitleEl) introTitleEl.textContent = title;
    renderParagraphs(introTextEl, paragraphs);
    if (introMetaEl) {
      introMetaEl.textContent = meta || '';
      introMetaEl.classList.toggle('hidden', !meta);
    }

    introScreenEl?.classList.remove('hidden');
  }

  function showStageReward({
    stageTitle = 'Fase Concluída',
    narrativeText = '',
    candy = null,
    stats = null,
    isFinalStage = false,
    onContinue,
  } = {}) {
    hideAll();
    activeRewardContinue = typeof onContinue === 'function' ? onContinue : null;

    if (rewardTitleEl) rewardTitleEl.textContent = stageTitle;
    if (rewardNarrativeEl) rewardNarrativeEl.textContent = narrativeText;

    if (candy === null) {
      if (rewardCandyCardEl) {
        rewardCandyCardEl.classList.remove('hidden');
        rewardCandyCardEl.style.borderColor = '#facc15';
      }
      if (rewardCandyTypeEl) rewardCandyTypeEl.textContent = 'Conquista Suprema';
      if (rewardCandyNameEl) rewardCandyNameEl.textContent = 'Arsenal Completo! Rei Monstro Derrotado!';
      if (rewardCandyDescEl) {
        rewardCandyDescEl.textContent =
          'Você já dominou todas as 10 balas únicas da rebelião e estilhaçou o trono da tirania!';
      }
      if (rewardCandyScaleEl) {
        rewardCandyScaleEl.textContent = '🍬 10 / 10 Balas Únicas Coletadas';
      }
      if (rewardContinueBtn) {
        rewardContinueBtn.textContent = 'Ver Vitória';
      }
    } else {
      if (rewardCandyCardEl) {
        rewardCandyCardEl.classList.remove('hidden');
        rewardCandyCardEl.style.borderColor = candy.color || '';
      }
      if (rewardCandyTypeEl) {
        rewardCandyTypeEl.textContent =
          candy.group === CANDY_GROUPS.PASSIVE ? 'Bala Passiva' : 'Bala de Golpe Físico';
      }
      if (rewardCandyNameEl) {
        rewardCandyNameEl.textContent = `${candy.icon} ${candy.name}`;
      }
      if (rewardCandyDescEl) {
        rewardCandyDescEl.textContent =
          typeof candy.describeEffect === 'function' ? candy.describeEffect(stats) : candy.shortDesc ?? '';
      }
      if (rewardCandyScaleEl) {
        rewardCandyScaleEl.textContent = candy.scaleLabel ?? '';
      }
      if (rewardContinueBtn) {
        rewardContinueBtn.textContent = isFinalStage ? 'Ver Vitória' : 'Ir ao Santuário';
      }
    }

    rewardScreenEl?.classList.remove('hidden');
  }

  function showEndScreen({
    isVictory = false,
    title = '',
    narrative = [],
    runState = null,
    records = null,
    onRestart,
  } = {}) {
    hideAll();
    activeRestart = typeof onRestart === 'function' ? onRestart : null;

    if (endTitleEl) {
      endTitleEl.textContent = title || (isVictory ? 'Vitória da Rebelião!' : 'A Queda do Rebelde');
      endTitleEl.style.color = isVictory ? '#facc15' : '#f87171';
    }

    renderParagraphs(endNarrativeEl, narrative);

    if (endStatsSummaryEl) {
      endStatsSummaryEl.replaceChildren();
      const stageReached = Math.min(10, (runState?.stageIndex ?? 0) + 1);
      const stats = runState?.stats ?? { speed: 1, force: 1, regen: 1, luck: 1 };
      const rows = [
        ['Fase Alcançada', `${stageReached} / 10`],
        ['Abates Totais', String(runState?.totalKills ?? 0)],
        ['Tempo da Run', formatDuration(runState?.runTimeSeconds ?? 0)],
        ['Balas Coletadas', `${runState?.candies?.length ?? 0} / 10`],
        ['Energia Restante', `🔮 ${runState?.evilEnergy ?? 0}`],
        [
          'Atributos Finais',
          `⚡${stats.speed} • 💪${stats.force} • 💚${stats.regen} • 🍀${stats.luck}`,
        ],
      ];

      for (const [label, value] of rows) {
        const item = document.createElement('div');
        const labelEl = document.createElement('strong');
        labelEl.textContent = `${label}: `;
        const valEl = document.createElement('span');
        valEl.textContent = value;
        item.append(labelEl, valEl);
        endStatsSummaryEl.appendChild(item);
      }
    }

    if (endRecordsEl) {
      endRecordsEl.replaceChildren();

      const recLine = document.createElement('div');
      if (records && records.totalRuns > 0) {
        const fastest = Number.isFinite(records.fastestVictorySec)
          ? ` • ⏱️ Vitória mais rápida: ${formatDuration(records.fastestVictorySec)}`
          : '';
        recLine.textContent = `🏆 Recordes — Melhor Fase: ${records.bestStage ?? 1}/10 • 👾 Abates: ${records.bestKills ?? 0} • 👑 Vitórias: ${records.victories ?? 0}/${records.totalRuns}${fastest}`;
      } else {
        recLine.textContent = '🏆 Primeiro registro salvo no grimório local!';
      }
      endRecordsEl.appendChild(recLine);

      const luckLevel = runState?.stats?.luck ?? 1;
      if (luckLevel > 1) {
        const spent = runState?.energySpentOnLuck ?? 0;
        const prankNote = document.createElement('div');
        prankNote.style.marginTop = '6px';
        prankNote.style.fontSize = '0.8rem';
        prankNote.style.color = '#fda4af';
        prankNote.textContent =
          spent > 0
            ? `🍀 Confissão do Oráculo: você elevou Sorte até o nível ${luckLevel} (gastando ${spent} de Energia Maligna)... mas Sorte não faz absolutamente nada neste mundo!`
            : `🍀 Confissão do Oráculo: você elevou Sorte até o nível ${luckLevel}... mas Sorte não faz absolutamente nada neste mundo!`;
        endRecordsEl.appendChild(prankNote);
      }
    }

    endScreenEl?.classList.remove('hidden');
  }

  introContinueBtn?.addEventListener('click', () => {
    activeIntroContinue?.();
  });

  rewardContinueBtn?.addEventListener('click', () => {
    activeRewardContinue?.();
  });

  endRestartBtn?.addEventListener('click', () => {
    activeRestart?.();
  });

  return {
    showIntro,
    showStageReward,
    showEndScreen,
    hideAll,
  };
}
