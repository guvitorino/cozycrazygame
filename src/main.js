import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BOSS_CONFIG,
  GAME_SCREENS,
  STAT_MAX,
  createDefaultStats,
  getUpgradeCost,
} from './config/contract.js';
import {
  DEFEAT_NARRATIVE,
  INTRO_NARRATIVE,
  STAGES,
  VICTORY_NARRATIVE,
  getStageConfig,
} from './config/stages.js';
import { drawRandomAvailableCandy } from './config/candies.js';

import { collectAllGameImagePaths, preloadImages } from './engine/assets.js';
import {
  isMuted,
  playJingle,
  playSfx,
  playVoice,
  toggleMute,
  unlockAudio,
} from './engine/audio.js';
import { createInputController } from './engine/input.js';
import { loadRecords, recordRunResult } from './engine/storage.js';

import { generateStageLevels } from './gameplay/levels.js';
import { createPlayer, syncPlayerWithState, updatePlayer } from './gameplay/player.js';
import { resolvePlayerMeleeSwing, updateEnemyStatuses } from './gameplay/combat.js';
import { createStageWaveState, updateEnemiesAndWaves } from './gameplay/enemies.js';

import { drawArena } from './render/arenaRenderer.js';
import { drawMonster } from './render/monsterRenderer.js';
import { createEffectsManager } from './render/effectsRenderer.js';

import { createCreatorUI } from './ui/creatorUI.js';
import { createHudUI } from './ui/hudUI.js';
import { createNarrativeUI } from './ui/narrativeUI.js';
import { createUpgradeUI } from './ui/upgradeUI.js';

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;

  const muteBtn = document.getElementById('btn-mute');
  const pauseBtn = document.getElementById('btn-pause');
  const pauseScreenEl = document.getElementById('screen-pause');
  const resumeBtn = document.getElementById('btn-resume');
  const quitRunBtn = document.getElementById('btn-quit-run');

  const input = createInputController(canvas);
  input.attach();

  const effectsManager = createEffectsManager();
  const hudUI = createHudUI();
  const narrativeUI = createNarrativeUI();
  const upgradeUI = createUpgradeUI();

  let currentScreen = GAME_SCREENS.TITLE_CREATOR;
  let isPaused = false;
  let activeStageToken = 0;

  let runState = null;
  let player = null;
  let activeStageConfig = getStageConfig(0);
  let waveState = null;
  let enemies = [];
  const renderSortBuffer = [];

  let elapsedTime = 0;
  let lastFrameMs = 0;

  function updateMuteButtonUI() {
    if (!muteBtn) return;
    const muted = isMuted();
    muteBtn.textContent = muted ? '🔇 Mudo' : '🔊 Som';
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.title = muted ? 'Ativar som (M)' : 'Silenciar som (M)';
  }

  function handleFirstInteractionUnlock() {
    unlockAudio();
    window.removeEventListener('pointerdown', handleFirstInteractionUnlock, true);
    window.removeEventListener('keydown', handleFirstInteractionUnlock, true);
  }

  window.addEventListener('pointerdown', handleFirstInteractionUnlock, true);
  window.addEventListener('keydown', handleFirstInteractionUnlock, true);

  function handleToggleMute() {
    unlockAudio();
    const muted = toggleMute();
    updateMuteButtonUI();
    if (!muted) {
      playSfx('ui_click');
    }
  }

  muteBtn?.addEventListener('click', handleToggleMute);

  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName?.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!e.repeat && (e.code === 'KeyM' || e.key?.toLowerCase() === 'm')) {
      handleToggleMute();
    }
  });

  function setPauseState(paused) {
    if (currentScreen !== GAME_SCREENS.PLAYING) return;
    isPaused = Boolean(paused);
    pauseScreenEl?.classList.toggle('hidden', !isPaused);
    if (pauseBtn) {
      pauseBtn.textContent = isPaused ? '▶ Retomar' : '⏸ Pausar';
      pauseBtn.setAttribute('aria-pressed', String(isPaused));
    }
    input.reset();
  }

  pauseBtn?.addEventListener('click', () => {
    playSfx('ui_click');
    setPauseState(!isPaused);
  });

  resumeBtn?.addEventListener('click', () => {
    playSfx('ui_click');
    setPauseState(false);
  });

  quitRunBtn?.addEventListener('click', () => {
    playSfx('ui_click');
    returnToCreator();
  });

  const creatorUI = createCreatorUI({
    onUiAction: (action) => {
      unlockAudio();
      if (action === 'draw_candy' || action === 'randomize' || action === 'start') {
        playSfx('ui_click');
      }
    },
    onStartRun: ({ appearance, starterCandyId }) => {
      startNewRun(appearance, starterCandyId);
    },
  });

  function returnToCreator() {
    activeStageToken += 1;
    currentScreen = GAME_SCREENS.TITLE_CREATOR;
    isPaused = false;
    runState = null;
    player = null;
    waveState = null;
    enemies = [];
    activeStageConfig = getStageConfig(0);
    effectsManager.clear();

    hudUI.hide();
    narrativeUI.hideAll();
    upgradeUI.hide();
    pauseScreenEl?.classList.add('hidden');
    pauseBtn?.classList.add('hidden');
    input.reset();

    creatorUI.show(loadRecords());
    playVoice('choose');
  }

  function startNewRun(appearance, starterCandyId) {
    const stage1Levels = generateStageLevels(0, null);
    const initialStats = createDefaultStats();
    const initialCandies = starterCandyId ? [starterCandyId] : [];

    runState = {
      stageIndex: 0,
      stageBaseLevel: stage1Levels.baseLevel,
      stageTiers: stage1Levels.tiers,
      evilEnergy: 0,
      stats: initialStats,
      candies: initialCandies,
      appearance,
      totalKills: 0,
      runTimeSeconds: 0,
      energySpentOnLuck: 0,
    };

    player = createPlayer(appearance, runState.stats, runState.candies);
    activeStageConfig = getStageConfig(0);
    enemies = [];
    waveState = null;
    effectsManager.clear();

    currentScreen = GAME_SCREENS.NARRATIVE_INTRO;
    isPaused = false;
    creatorUI.hide();
    hudUI.hide();
    upgradeUI.hide();
    pauseScreenEl?.classList.add('hidden');
    pauseBtn?.classList.add('hidden');
    input.reset();

    narrativeUI.showIntro({
      kicker: 'Prólogo da Rebelião',
      title: INTRO_NARRATIVE.title,
      paragraphs: INTRO_NARRATIVE.paragraphs,
      meta: `Arena 1/10: ${activeStageConfig.name} • Níveis: ${runState.stageTiers.join(' / ')} • Inimigos: ${activeStageConfig.totalEnemies}`,
      onContinue: () => {
        playSfx('ui_click');
        startStage(0);
      },
    });
  }

  function startStage(stageIndex) {
    if (!runState || !player) return;

    activeStageToken += 1;
    const token = activeStageToken;

    activeStageConfig = getStageConfig(stageIndex);
    waveState = createStageWaveState(activeStageConfig, runState.stageTiers);
    enemies = [];
    effectsManager.clear();

    syncPlayerWithState(player, runState.stats, runState.candies);
    player.x = ARENA_WIDTH / 2;
    player.y = ARENA_HEIGHT / 2;
    player.hp = Math.min(player.maxHp, Math.max(1, player.hp));
    player.isDashing = false;
    player.dashTimer = 0;
    player.dashCooldownTimer = 0;
    player.isSwinging = false;
    player.swingTimer = 0;
    player.swingProgress = 0;
    player.attackCooldownTimer = 0;
    player.invulnTimer = 0;
    player.hitFlashTimer = 0;
    player.walkCycle = 0;

    currentScreen = GAME_SCREENS.PLAYING;
    isPaused = false;

    creatorUI.hide();
    narrativeUI.hideAll();
    upgradeUI.hide();
    pauseScreenEl?.classList.add('hidden');

    if (pauseBtn) {
      pauseBtn.classList.remove('hidden');
      pauseBtn.textContent = '⏸ Pausar';
      pauseBtn.setAttribute('aria-pressed', 'false');
    }

    hudUI.show();
    updateHudSnapshot();
    input.reset();

    if (activeStageConfig.hasBoss) {
      playVoice('final_round');
      setTimeout(() => {
        if (
          token === activeStageToken &&
          currentScreen === GAME_SCREENS.PLAYING &&
          !isPaused
        ) {
          playVoice('fight');
        }
      }, 1250);
    } else {
      playVoice('ready');
      setTimeout(() => {
        if (
          token === activeStageToken &&
          currentScreen === GAME_SCREENS.PLAYING &&
          !isPaused
        ) {
          playVoice('fight');
        }
      }, 850);
    }
  }

  function updateHudSnapshot() {
    if (!player || !runState || !activeStageConfig || !waveState) return;

    const activeBoss = enemies.find((e) => e && e.isBoss && e.hp > 0);
    const bossHud = activeBoss
      ? {
          name: BOSS_CONFIG.name,
          hp: activeBoss.hp,
          maxHp: activeBoss.maxHp,
        }
      : null;

    const enemiesRemaining = Math.max(0, waveState.totalToSpawn - waveState.killedCount);

    hudUI.update({
      hp: player.hp,
      maxHp: player.maxHp,
      evilEnergy: runState.evilEnergy,
      stageNumber: activeStageConfig.id,
      stageName: activeStageConfig.name,
      enemiesRemaining,
      dashCooldownRemaining: player.dashCooldownTimer,
      dashCooldownTotal: player.dashCooldownTotal,
      candies: runState.candies,
      stats: runState.stats,
      boss: bossHud,
    });
  }

  function handleDefeat() {
    activeStageToken += 1;
    currentScreen = GAME_SCREENS.GAME_OVER;
    isPaused = false;
    input.reset();

    hudUI.hide();
    pauseScreenEl?.classList.add('hidden');
    pauseBtn?.classList.add('hidden');

    const records = recordRunResult({
      isVictory: false,
      stageIndex: runState.stageIndex,
      totalKills: runState.totalKills,
      runTimeSeconds: runState.runTimeSeconds,
      energySpentOnLuck: runState.energySpentOnLuck,
      luckLevel: runState.stats.luck,
      candiesCount: runState.candies.length,
    });

    playVoice('game_over');
    playJingle('defeat');

    narrativeUI.showEndScreen({
      isVictory: false,
      title: DEFEAT_NARRATIVE.title,
      narrative: DEFEAT_NARRATIVE.paragraphs,
      runState,
      records,
      onRestart: () => {
        playSfx('ui_click');
        returnToCreator();
      },
    });
  }

  function handleVictory() {
    activeStageToken += 1;
    currentScreen = GAME_SCREENS.VICTORY;
    isPaused = false;
    input.reset();

    hudUI.hide();
    pauseScreenEl?.classList.add('hidden');
    pauseBtn?.classList.add('hidden');

    const records = recordRunResult({
      isVictory: true,
      stageIndex: runState.stageIndex,
      totalKills: runState.totalKills,
      runTimeSeconds: runState.runTimeSeconds,
      energySpentOnLuck: runState.energySpentOnLuck,
      luckLevel: runState.stats.luck,
      candiesCount: runState.candies.length,
    });

    playVoice('you_win');

    narrativeUI.showEndScreen({
      isVictory: true,
      title: VICTORY_NARRATIVE.title,
      narrative: VICTORY_NARRATIVE.paragraphs,
      runState,
      records,
      onRestart: () => {
        playSfx('ui_click');
        returnToCreator();
      },
    });
  }

  function openUpgradeShop() {
    if (!runState || !player) return;

    currentScreen = GAME_SCREENS.UPGRADE_SHOP;
    narrativeUI.hideAll();
    hudUI.hide();
    pauseBtn?.classList.add('hidden');
    input.reset();

    const nextStageIndex = runState.stageIndex + 1;
    const nextLevels = generateStageLevels(nextStageIndex, runState.stageBaseLevel);
    const nextStageConfig = getStageConfig(nextStageIndex);

    upgradeUI.show({
      runState,
      nextStageConfig,
      onBuyStat: (statKey) => {
        if (!runState || !player) return;
        const currentLevel = runState.stats[statKey];
        const cost = getUpgradeCost(currentLevel);
        if (cost === null || currentLevel >= STAT_MAX || runState.evilEnergy < cost) {
          return;
        }

        runState.evilEnergy -= cost;
        runState.stats[statKey] = currentLevel + 1;
        if (statKey === 'luck') {
          runState.energySpentOnLuck += cost;
        }

        syncPlayerWithState(player, runState.stats, runState.candies);
        playJingle('upgrade');
        upgradeUI.refresh(runState);
      },
      onNextStage: () => {
        playSfx('ui_click');
        upgradeUI.hide();
        runState.stageIndex = nextStageIndex;
        runState.stageBaseLevel = nextLevels.baseLevel;
        runState.stageTiers = nextLevels.tiers;
        startStage(nextStageIndex);
      },
    });
  }

  function handleStageClear() {
    if (!runState || !player || !activeStageConfig) return;

    activeStageToken += 1;
    currentScreen = GAME_SCREENS.STAGE_REWARD;
    isPaused = false;
    input.reset();

    hudUI.hide();
    pauseScreenEl?.classList.add('hidden');
    pauseBtn?.classList.add('hidden');

    const isFinalStage = runState.stageIndex >= STAGES.length - 1;
    const rewardCandy = drawRandomAvailableCandy(runState.candies);
    if (rewardCandy) {
      runState.candies.push(rewardCandy.id);
      syncPlayerWithState(player, runState.stats, runState.candies);
    }

    playJingle('reward');

    narrativeUI.showStageReward({
      stageTitle: `Fase ${activeStageConfig.id}/10 — ${activeStageConfig.name} Conquistada!`,
      narrativeText: activeStageConfig.narrative,
      candy: rewardCandy,
      stats: runState.stats,
      isFinalStage,
      onContinue: () => {
        playSfx('ui_click');
        if (isFinalStage) {
          handleVictory();
        } else {
          openUpgradeShop();
        }
      },
    });
  }

  function spawnSwingFeedback(swingEvent, outcome) {
    effectsManager.addSlashArc({
      x: player.x,
      y: player.y,
      angle: swingEvent.angle,
      arcRad: swingEvent.arcRad,
      range: swingEvent.range,
      color: outcome.quakeTriggered ? '#f59e0b' : '#fde047',
    });

    if (outcome.quakeTriggered) {
      playSfx('quake');
      effectsManager.addShockwave({
        x: player.x,
        y: player.y,
        maxRadius: 115,
        color: '#d97706',
      });
    }

    if (outcome.voltArcs.length > 0) {
      playSfx('volt');
      effectsManager.addVoltChain(outcome.voltArcs);
    }

    if (outcome.healedAmount > 0) {
      playSfx('vamp');
      effectsManager.addFloatingText({
        x: player.x,
        y: player.y - 24,
        text: `+${Math.round(outcome.healedAmount)} HP`,
        color: '#4ade80',
        scale: 0.95,
      });
    }

    const hadPrimaryHit = outcome.hitEvents.some((ev) => !ev.isVolt && !ev.isQuake);
    if (outcome.hitCount > 0) {
      playSfx('hit');
      if (hadPrimaryHit && player.candies.includes('candy_ember')) {
        playSfx('burn');
      }
      if (hadPrimaryHit && player.candies.includes('candy_frost')) {
        playSfx('frost');
      }
    }

    for (const ev of outcome.hitEvents) {
      effectsManager.addHitParticles({
        x: ev.x,
        y: ev.y,
        color: ev.isVolt ? '#38bdf8' : ev.isQuake ? '#f59e0b' : '#f87171',
        count: ev.killed ? 12 : 7,
      });
      effectsManager.addFloatingText({
        x: ev.x,
        y: ev.y - 8,
        text: `-${ev.damage}`,
        color: ev.isVolt ? '#7dd3fc' : ev.isQuake ? '#fbbf24' : '#ffffff',
        scale: ev.killed ? 1.15 : 0.95,
      });
    }

    if (outcome.killedCount >= 5) {
      playVoice('multi_kill');
    } else if (outcome.killedCount >= 3) {
      playVoice('combo');
    }
  }

  function updatePlayingFrame(dt) {
    if (!player || !runState || !waveState || !activeStageConfig) return;

    const inputState = input.getState();

    if (inputState.pausePressed) {
      input.consumeFrameActions();
      setPauseState(!isPaused);
      return;
    }

    if (isPaused) {
      input.consumeFrameActions();
      return;
    }

    runState.runTimeSeconds += dt;

    // 1. Jogador (movimento, dash, regeneração, ataque)
    const playerResult = updatePlayer(player, inputState, dt);
    if (playerResult.startedDash) {
      playSfx('dash');
    }
    if (playerResult.startedSwing) {
      playSfx('swing');
    }

    // 2. Golpe físico em arco + balas on-hit
    if (playerResult.startedSwing && playerResult.swingEvent) {
      const swingOutcome = resolvePlayerMeleeSwing(player, playerResult.swingEvent, enemies);
      spawnSwingFeedback(playerResult.swingEvent, swingOutcome);
    }

    // 3. Status contínuos dos inimigos ANTES da coleta de mortes por updateEnemiesAndWaves
    const statusOutcome = updateEnemyStatuses(enemies, dt);
    for (const burnEv of statusOutcome.burnDamageEvents) {
      effectsManager.addFloatingText({
        x: burnEv.x,
        y: burnEv.y - 10,
        text: `-${burnEv.damage}`,
        color: '#fb923c',
        scale: 0.85,
      });
      effectsManager.addHitParticles({
        x: burnEv.x,
        y: burnEv.y,
        color: '#f97316',
        count: 4,
      });
    }

    // 4. Ondas, IA, colisões, chefe e coleta de inimigos derrotados
    const waveOutcome = updateEnemiesAndWaves(waveState, enemies, player, activeStageConfig, dt);

    if (waveOutcome.spawnedBoss) {
      playSfx('boss_roar');
      effectsManager.addShockwave({
        x: ARENA_WIDTH / 2,
        y: 120,
        maxRadius: 185,
        color: '#c026d3',
      });
      effectsManager.addFloatingText({
        x: ARENA_WIDTH / 2,
        y: 180,
        text: '👑 REI MONSTRO CHEGOU!',
        color: '#facc15',
        scale: 1.35,
      });
    }

    if (waveOutcome.bossSlamEvent) {
      playSfx('quake');
      effectsManager.addShockwave({
        x: waveOutcome.bossSlamEvent.x,
        y: waveOutcome.bossSlamEvent.y,
        maxRadius: waveOutcome.bossSlamEvent.radius,
        color: '#ef4444',
      });
      effectsManager.addHitParticles({
        x: waveOutcome.bossSlamEvent.x,
        y: waveOutcome.bossSlamEvent.y,
        color: '#facc15',
        count: 18,
      });
    }

    if (waveOutcome.playerDamageTaken > 0) {
      playSfx('hurt');
      effectsManager.addHitParticles({
        x: player.x,
        y: player.y,
        color: '#ef4444',
        count: 10,
      });
      effectsManager.addFloatingText({
        x: player.x,
        y: player.y - 18,
        text: `-${waveOutcome.playerDamageTaken}`,
        color: '#f87171',
        scale: 1.05,
      });
    }

    if (waveOutcome.killedEnemies.length > 0) {
      runState.evilEnergy += waveOutcome.totalEvilEnergyGained;
      runState.totalKills += waveOutcome.killedEnemies.length;
      for (const dead of waveOutcome.killedEnemies) {
        effectsManager.addHitParticles({
          x: dead.x,
          y: dead.y,
          color: dead.isBoss ? '#facc15' : '#a855f7',
          count: dead.isBoss ? 24 : 10,
        });
        if ((dead.evilEnergyDrop || 0) > 0) {
          effectsManager.addFloatingText({
            x: dead.x,
            y: dead.y - 18,
            text: `+${dead.evilEnergyDrop} 🔮`,
            color: '#e879f9',
            scale: dead.isBoss ? 1.3 : 0.88,
          });
        }
      }
    }

    // 5. Efeitos visuais e HUD
    effectsManager.update(dt);
    updateHudSnapshot();

    // 6. Consumir ações pontuais do frame
    input.consumeFrameActions();

    // 7. Verificar derrota ou conclusão da fase
    if (player.hp <= 0) {
      handleDefeat();
      return;
    }

    if (waveOutcome.stageCleared) {
      handleStageClear();
    }
  }

  function renderFrame() {
    if (!ctx) return;

    ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    drawArena(ctx, activeStageConfig, elapsedTime);

    if (currentScreen === GAME_SCREENS.PLAYING && player) {
      renderSortBuffer.length = 0;
      for (let i = 0; i < enemies.length; i += 1) {
        renderSortBuffer.push(enemies[i]);
      }
      renderSortBuffer.push(player);
      renderSortBuffer.sort((a, b) => a.y - b.y);

      for (let i = 0; i < renderSortBuffer.length; i += 1) {
        const entity = renderSortBuffer[i];
        drawMonster(ctx, entity, { showHpBar: entity !== player });
      }

      effectsManager.render(ctx);
    }
  }

  function frameLoop(nowMs) {
    if (!lastFrameMs) {
      lastFrameMs = nowMs;
    }
    const rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    const dt = Math.min(Math.max(0, rawDt), 0.05);

    if (!isPaused) {
      elapsedTime += dt;
    }

    if (currentScreen === GAME_SCREENS.TITLE_CREATOR) {
      creatorUI.updatePreview(dt);
    } else if (currentScreen === GAME_SCREENS.PLAYING) {
      updatePlayingFrame(dt);
    }

    renderFrame();
    requestAnimationFrame(frameLoop);
  }

  updateMuteButtonUI();
  creatorUI.show(loadRecords());
  preloadImages(collectAllGameImagePaths());
  requestAnimationFrame(frameLoop);
}

bootstrap();
