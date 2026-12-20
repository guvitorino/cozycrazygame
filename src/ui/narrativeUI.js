import { CANDY_GROUPS } from '../config/candies.js';
import { createIconEl, getCandyIconName } from './icons.js';

function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0m 00s';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function setBtnLabelWithKbd(btn, label, kbdText = 'Enter') {
  if (!btn) return;
  const kbd = document.createElement('kbd');
  kbd.className = 'btn-kbd';
  kbd.textContent = kbdText;
  btn.replaceChildren(document.createTextNode(`${label} `), kbd);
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
  const rewardCandyEmblemEl = document.getElementById('reward-candy-emblem');
  const rewardCandyNameEl = document.getElementById('reward-candy-name');
  const rewardCandyDescEl = document.getElementById('reward-candy-desc');
  const rewardCandyScaleEl = document.getElementById('reward-candy-scale');
  const rewardContinueBtn = document.getElementById('btn-reward-continue');

  const endScreenEl = document.getElementById('screen-end');
  const endKickerEl = document.getElementById('end-kicker');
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
    setBtnLabelWithKbd(introContinueBtn, 'Continuar', 'Enter');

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
        rewardCandyCardEl.style.borderColor = '#fbbf24';
      }
      if (rewardCandyEmblemEl) {
        rewardCandyEmblemEl.style.borderColor = '#fbbf24';
        rewardCandyEmblemEl.style.color = '#fbbf24';
        rewardCandyEmblemEl.replaceChildren(createIconEl('crown', { size: 30 }));
      }
      if (rewardCandyTypeEl) rewardCandyTypeEl.textContent = 'Conquista Suprema';
      if (rewardCandyNameEl) rewardCandyNameEl.textContent = 'Arsenal Completo! Rei Monstro Derrotado!';
      if (rewardCandyDescEl) {
        rewardCandyDescEl.textContent =
          'Você já dominou todas as 10 balas únicas da rebelião e estilhaçou o trono da tirania!';
      }
      if (rewardCandyScaleEl) {
        rewardCandyScaleEl.textContent = '10 / 10 Balas Únicas Coletadas';
      }
      setBtnLabelWithKbd(rewardContinueBtn, 'Ver Vitória', 'Enter');
    } else {
      const color = candy.color || '#fbbf24';
      if (rewardCandyCardEl) {
        rewardCandyCardEl.classList.remove('hidden');
        rewardCandyCardEl.style.borderColor = color;
      }
      if (rewardCandyEmblemEl) {
        rewardCandyEmblemEl.style.borderColor = color;
        rewardCandyEmblemEl.style.color = color;
        rewardCandyEmblemEl.replaceChildren(createIconEl(getCandyIconName(candy.id), { size: 30 }));
      }
      if (rewardCandyTypeEl) {
        rewardCandyTypeEl.textContent =
          candy.group === CANDY_GROUPS.PASSIVE ? 'Bala Passiva' : 'Bala de Golpe Físico';
      }
      if (rewardCandyNameEl) {
        rewardCandyNameEl.textContent = candy.name;
      }
      if (rewardCandyDescEl) {
        rewardCandyDescEl.textContent =
          typeof candy.describeEffect === 'function' ? candy.describeEffect(stats) : candy.shortDesc ?? '';
      }
      if (rewardCandyScaleEl) {
        rewardCandyScaleEl.textContent = candy.scaleLabel ?? '';
      }
      setBtnLabelWithKbd(rewardContinueBtn, isFinalStage ? 'Ver Vitória' : 'Ir ao Santuário', 'Enter');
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

    if (endKickerEl) {
      endKickerEl.textContent = isVictory ? 'Trono Estilhaçado' : 'Fim da Jornada';
    }

    if (endTitleEl) {
      endTitleEl.textContent = title || (isVictory ? 'Vitória da Rebelião!' : 'A Queda do Rebelde');
      endTitleEl.style.color = isVictory ? '#fbbf24' : '#f87171';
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
        ['Energia Restante', String(runState?.evilEnergy ?? 0)],
        [
          'Atributos Finais',
          `VEL ${stats.speed} • FOR ${stats.force} • REG ${stats.regen} • SOR ${stats.luck}`,
        ],
      ];

      for (const [label, value] of rows) {
        const item = document.createElement('div');
        item.className = 'end-summary-item';
        const labelEl = document.createElement('strong');
        labelEl.textContent = label;
        const valEl = document.createElement('span');
        valEl.textContent = value;
        item.append(labelEl, valEl);
        endStatsSummaryEl.appendChild(item);
      }
    }

    if (endRecordsEl) {
      endRecordsEl.replaceChildren();

      const recLine = document.createElement('div');
      recLine.style.display = 'inline-flex';
      recLine.style.flexWrap = 'wrap';
      recLine.style.alignItems = 'center';
      recLine.style.justifyContent = 'center';
      recLine.style.gap = '6px';

      if (records && records.totalRuns > 0) {
        const fastest = Number.isFinite(records.fastestVictorySec)
          ? ` • Vitória mais rápida: ${formatDuration(records.fastestVictorySec)}`
          : '';
        recLine.append(
          createIconEl('trophy', { size: 14 }),
          document.createTextNode(
            `Recordes — Melhor Fase: ${records.bestStage ?? 1}/10 • Abates: ${records.bestKills ?? 0} • Vitórias: ${records.victories ?? 0}/${records.totalRuns}${fastest}`
          )
        );
      } else {
        recLine.append(
          createIconEl('scroll', { size: 14 }),
          document.createTextNode('Primeiro registro salvo no grimório local!')
        );
      }
      endRecordsEl.appendChild(recLine);

      const luckLevel = runState?.stats?.luck ?? 1;
      if (luckLevel > 1) {
        const spent = runState?.energySpentOnLuck ?? 0;
        const prankNote = document.createElement('div');
        prankNote.className = 'prank-note';
        prankNote.append(
          createIconEl('luck', { size: 14 }),
          document.createTextNode(
            spent > 0
              ? ` Confissão do Oráculo: você elevou Sorte até o nível ${luckLevel} (gastando ${spent} de Energia Maligna)... mas Sorte não faz absolutamente nada neste mundo!`
              : ` Confissão do Oráculo: você elevou Sorte até o nível ${luckLevel}... mas Sorte não faz absolutamente nada neste mundo!`
          )
        );
        endRecordsEl.appendChild(prankNote);
      }
    }

    setBtnLabelWithKbd(endRestartBtn, 'Nova Rebelião', 'Enter');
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

  // Atalho de teclado Enter nos modais narrativos / recompensa / fim
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.key !== 'Enter') return;
    const tag = e.target?.tagName?.toUpperCase();
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (introScreenEl && !introScreenEl.classList.contains('hidden')) {
      e.preventDefault();
      activeIntroContinue?.();
    } else if (rewardScreenEl && !rewardScreenEl.classList.contains('hidden')) {
      e.preventDefault();
      activeRewardContinue?.();
    } else if (endScreenEl && !endScreenEl.classList.contains('hidden')) {
      e.preventDefault();
      activeRestart?.();
    }
  });

  return {
    showIntro,
    showStageReward,
    showEndScreen,
    hideAll,
  };
}
