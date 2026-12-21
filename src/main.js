import {
  ARENA_HEIGHT,
  ARENA_PADDING,
  ARENA_WIDTH,
  BOSS_CONFIG,
  ELEMENT_METADATA,
  ENEMY_HIT_RECOIL_DURATION,
  GAME_SCREENS,
  PUDDLE_CONFIG,
  SSJ_MAX_LEVEL,
  SSJ_ORB_CONFIG,
  SSJ_TIERS,
  STAT_MAX,
  TRANSITION_DURATION,
  createDefaultAppearance,
  createDefaultStats,
  getSsjOrbCost,
  getUpgradeCost,
} from './config/contract.js';
import {
  DEFEAT_NARRATIVE,
  INTRO_NARRATIVE,
  STAGES,
  VICTORY_NARRATIVE,
  getStageConfig,
} from './config/stages.js';
import { drawRandomAvailableCandy, getCandyById } from './config/candies.js';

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
import { createStageWaveState, spawnEnemy, updateEnemiesAndWaves } from './gameplay/enemies.js';

import { drawArena, drawArenaAtmosphere } from './render/arenaRenderer.js';
import { drawMonster } from './render/monsterRenderer.js';
import { createEffectsManager } from './render/effectsRenderer.js';

import { createCreatorUI } from './ui/creatorUI.js';
import { createHudUI } from './ui/hudUI.js';
import { createNarrativeUI } from './ui/narrativeUI.js';
import { createUpgradeUI } from './ui/upgradeUI.js';
import { createIconEl } from './ui/icons.js';

function bootstrap() {
  const canvasStageEl = document.getElementById('canvas-stage');
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;

  function syncStageOuterBg(color = '#0d0810') {
    const safeColor = typeof color === 'string' && color.trim() ? color.trim() : '#0d0810';
    if (typeof document !== 'undefined') {
      document.documentElement?.style?.setProperty('--stage-outer-bg', safeColor);
      if (document.body?.style) {
        document.body.style.backgroundColor = safeColor;
      }
      if (canvasStageEl?.style) {
        canvasStageEl.style.backgroundColor = safeColor;
      }
    }
  }

  syncStageOuterBg('#0d0810');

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

  let stageTransition = null;
  let deathBurstTriggered = false;
  let deathParticleAccum = 0;
  let clearParticleAccum = 0;

  let activeSsjOrb = null;
  let ssjOrbSpawnsThisStage = 0;
  let ssjOrbSpawnTimer = 0;

  let elapsedTime = 0;
  let lastFrameMs = 0;

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function createSsjOrbObject(x, y, remaining = SSJ_ORB_CONFIG.duration) {
    if (!runState || runState.ssjLevel >= SSJ_MAX_LEVEL) return null;
    const nextLevel = Math.min(SSJ_MAX_LEVEL, Math.max(1, (runState.ssjLevel || 0) + 1));
    const tier = SSJ_TIERS[nextLevel];
    if (!tier) return null;

    return {
      x,
      y,
      nextLevel,
      tierId: tier.id,
      tierName: tier.name,
      color: tier.color,
      cost: getSsjOrbCost(runState.stageIndex, nextLevel),
      duration: SSJ_ORB_CONFIG.duration,
      remaining,
      age: 0,
    };
  }

  function updateMuteButtonUI() {
    if (!muteBtn) return;
    const muted = isMuted();
    muteBtn.replaceChildren(
      createIconEl(muted ? 'soundOff' : 'soundOn', { size: 15 }),
      document.createTextNode(muted ? 'Mudo' : 'Som')
    );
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
    if (stageTransition !== null) return;
    isPaused = Boolean(paused);
    pauseScreenEl?.classList.toggle('hidden', !isPaused);
    if (pauseBtn) {
      pauseBtn.replaceChildren(
        createIconEl(isPaused ? 'play' : 'pause', { size: 14 }),
        document.createTextNode(isPaused ? 'Retomar' : 'Pausar')
      );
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
    stageTransition = null;
    deathBurstTriggered = false;
    deathParticleAccum = 0;
    clearParticleAccum = 0;
    activeSsjOrb = null;
    ssjOrbSpawnsThisStage = 0;
    ssjOrbSpawnTimer = 0;
    activeStageConfig = getStageConfig(0);
    syncStageOuterBg('#0d0810');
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
    const playerWeakness = getCandyById(starterCandyId)?.weaknessElement ?? null;

    runState = {
      stageIndex: 0,
      stageBaseLevel: stage1Levels.baseLevel,
      stageTiers: stage1Levels.tiers,
      evilEnergy: 0,
      stats: initialStats,
      candies: initialCandies,
      appearance,
      playerWeakness,
      ssjLevel: 0,
      ssjTransformCount: 0,
      ssjTransformedThisStage: false,
      totalKills: 0,
      runTimeSeconds: 0,
      energySpentOnLuck: 0,
    };

    player = createPlayer(appearance, runState.stats, runState.candies, {
      weaknessElement: runState.playerWeakness,
      ssjLevel: 0,
    });
    activeStageConfig = getStageConfig(0);
    enemies = [];
    waveState = null;
    stageTransition = null;
    deathBurstTriggered = false;
    deathParticleAccum = 0;
    clearParticleAccum = 0;
    activeSsjOrb = null;
    ssjOrbSpawnsThisStage = 0;
    ssjOrbSpawnTimer = 0;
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
    syncStageOuterBg(activeStageConfig.theme?.outerBg || '#0d0810');
    waveState = createStageWaveState(activeStageConfig, runState.stageTiers);
    enemies = [];
    stageTransition = null;
    deathBurstTriggered = false;
    deathParticleAccum = 0;
    clearParticleAccum = 0;
    activeSsjOrb = null;
    ssjOrbSpawnsThisStage = 0;
    runState.ssjTransformedThisStage = false;
    ssjOrbSpawnTimer = randomRange(
      SSJ_ORB_CONFIG.firstSpawnDelayMin,
      SSJ_ORB_CONFIG.firstSpawnDelayMax
    );
    effectsManager.clear();

    syncPlayerWithState(player, runState.stats, runState.candies, {
      ssjLevel: runState.ssjLevel,
    });
    player.deathAnimProgress = 0;
    player.x = ARENA_WIDTH / 2;
    player.y = ARENA_HEIGHT / 2;
    player.vx = 0;
    player.vy = 0;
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
    player.burnTimer = 0;
    player.burnDps = 0;
    player.burnTickAccum = 0;
    player.burnEventTimer = 0;
    player.slowTimer = 0;
    player.slowFactor = 1;
    player.poisonTimer = 0;
    player.poisonDps = 0;
    player.poisonTickAccum = 0;
    player.poisonEventTimer = 0;
    player.lightningFlashTimer = 0;
    player.lastDamageMeta = null;

    currentScreen = GAME_SCREENS.PLAYING;
    isPaused = false;

    creatorUI.hide();
    narrativeUI.hideAll();
    upgradeUI.hide();
    pauseScreenEl?.classList.add('hidden');

    if (pauseBtn) {
      pauseBtn.classList.remove('hidden');
      pauseBtn.replaceChildren(
        createIconEl('pause', { size: 14 }),
        document.createTextNode('Pausar')
      );
      pauseBtn.setAttribute('aria-pressed', 'false');
    }

    hudUI.show();
    hudUI.showStageBanner(
      activeStageConfig.id,
      activeStageConfig.name,
      Boolean(activeStageConfig.hasBoss)
    );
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
          isEnraged: Boolean(activeBoss.bossState?.isEnraged),
        }
      : null;

    const enemiesRemaining = Math.max(0, waveState.totalToSpawn - waveState.killedCount);

    hudUI.update({
      hp: player.hp,
      maxHp: player.maxHp,
      evilEnergy: runState.evilEnergy,
      stageNumber: activeStageConfig.id,
      stageName: activeStageConfig.name,
      stageTotalEnemies: waveState.totalToSpawn,
      enemiesRemaining,
      dashCooldownRemaining: player.dashCooldownTimer,
      dashCooldownTotal: player.dashCooldownTotal,
      candies: runState.candies,
      stats: runState.stats,
      appearance: runState.appearance,
      playerWeakness: runState.playerWeakness ?? player.weaknessElement ?? null,
      ssjLevel: runState.ssjLevel ?? 0,
      playerPos: { x: player.x, y: player.y },
      debuffs: {
        burnTimer: player.burnTimer || 0,
        slowTimer: player.slowTimer || 0,
        poisonTimer: player.poisonTimer || 0,
        lightningFlashTimer: player.lightningFlashTimer || 0,
      },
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

    isPaused = false;
    stageTransition = null;
    pauseScreenEl?.classList.add('hidden');

    currentScreen = GAME_SCREENS.UPGRADE_SHOP;
    narrativeUI.hideAll();
    hudUI.hide();
    pauseBtn?.classList.add('hidden');
    input.reset();

    const nextStageIndex = Math.min(STAGES.length - 1, runState.stageIndex + 1);
    const nextLevels = generateStageLevels(nextStageIndex, runState.stageBaseLevel);
    const nextStageConfig = getStageConfig(nextStageIndex);

    upgradeUI.show({
      runState,
      nextStageConfig,
      onBuyStat: (statKey) => {
        if (!runState || !player) return;
        const currentLevel = runState.stats[statKey];
        const cost = getUpgradeCost(currentLevel, runState.ssjTransformCount);
        if (cost === null || currentLevel >= STAT_MAX || runState.evilEnergy < cost) {
          return;
        }

        runState.evilEnergy -= cost;
        runState.stats[statKey] = currentLevel + 1;
        if (statKey === 'luck') {
          runState.energySpentOnLuck += cost;
        }

        syncPlayerWithState(player, runState.stats, runState.candies, {
          ssjLevel: runState.ssjLevel,
        });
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
      syncPlayerWithState(player, runState.stats, runState.candies, {
        ssjLevel: runState.ssjLevel,
      });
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
    const ssjSlashColor =
      (player.ssjLevel || 0) > 0 ? SSJ_TIERS[player.ssjLevel]?.slashColor : null;
    const slashColor = ssjSlashColor || (outcome.quakeTriggered ? '#f59e0b' : '#fde047');

    effectsManager.addSlashArc({
      x: player.x,
      y: player.y,
      angle: swingEvent.angle,
      arcRad: swingEvent.arcRad,
      range: swingEvent.range,
      color: slashColor,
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

  function beginDeathTransition() {
    if (!activeStageConfig || !player || stageTransition) return;
    isPaused = false;
    pauseScreenEl?.classList.add('hidden');
    pauseBtn?.classList.add('hidden');

    stageTransition = {
      type: 'death',
      timer: 0,
      duration: TRANSITION_DURATION,
      stageId: activeStageConfig.id,
      stageName: activeStageConfig.name,
      isFinalStage: false,
    };
    deathBurstTriggered = false;
    deathParticleAccum = 0;

    player.deathAnimProgress = 0;
    player.isDashing = false;
    player.isSwinging = false;
    activeSsjOrb = null;
    input.reset();

    playSfx('player_death');
    effectsManager.addShockwave({
      x: player.x,
      y: player.y,
      maxRadius: 155,
      color: '#f43f5e',
    });
    effectsManager.addHitParticles({
      x: player.x,
      y: player.y,
      color: '#fb7185',
      count: 18,
    });
  }

  function beginStageClearTransition() {
    if (!activeStageConfig || !player || !runState || !waveState || stageTransition) return;
    isPaused = false;
    pauseScreenEl?.classList.add('hidden');
    pauseBtn?.classList.add('hidden');

    stageTransition = {
      type: 'stage_clear',
      timer: 0,
      duration: TRANSITION_DURATION,
      stageId: activeStageConfig.id,
      stageName: activeStageConfig.name,
      isFinalStage: runState.stageIndex >= STAGES.length - 1,
    };
    clearParticleAccum = 0;

    waveState.projectiles = [];
    waveState.puddles = [];
    player.isDashing = false;
    player.isSwinging = false;
    activeSsjOrb = null;
    input.reset();

    playSfx('stage_clear_fanfare');
    effectsManager.addShockwave({
      x: player.x,
      y: player.y,
      maxRadius: 260,
      color: '#fde047',
    });
    effectsManager.addHitParticles({
      x: player.x,
      y: player.y,
      color: '#fde047',
      count: 22,
    });
    effectsManager.addHitParticles({
      x: ARENA_WIDTH * 0.5,
      y: ARENA_HEIGHT * 0.35,
      color: '#facc15',
      count: 18,
    });
  }

  function updateSsjOrbLifecycle(dt, inputState, stageCleared) {
    if (!runState || !player || stageTransition) return;

    if (!activeStageConfig || activeStageConfig.id < SSJ_ORB_CONFIG.minStageId) {
      activeSsjOrb = null;
      return;
    }

    if (!activeSsjOrb) {
      if (
        !stageCleared &&
        !runState.ssjTransformedThisStage &&
        runState.ssjLevel < SSJ_MAX_LEVEL &&
        ssjOrbSpawnsThisStage < SSJ_ORB_CONFIG.maxSpawnsPerStage
      ) {
        ssjOrbSpawnTimer -= dt;
        if (ssjOrbSpawnTimer <= 0) {
          const margin = SSJ_ORB_CONFIG.spawnMargin;
          const spawnX = margin + Math.random() * (ARENA_WIDTH - margin * 2);
          const spawnY = margin + Math.random() * (ARENA_HEIGHT - margin * 2);
          activeSsjOrb = createSsjOrbObject(spawnX, spawnY, SSJ_ORB_CONFIG.duration);
          if (activeSsjOrb) {
            ssjOrbSpawnsThisStage += 1;
            playSfx('ssj_orb_spawn');
          }
        }
      }
      return;
    }

    activeSsjOrb.age += dt;
    activeSsjOrb.remaining -= dt;

    if (activeSsjOrb.remaining <= 0) {
      activeSsjOrb = null;
      if (
        !runState.ssjTransformedThisStage &&
        runState.ssjLevel < SSJ_MAX_LEVEL &&
        ssjOrbSpawnsThisStage < SSJ_ORB_CONFIG.maxSpawnsPerStage
      ) {
        ssjOrbSpawnTimer = randomRange(
          SSJ_ORB_CONFIG.respawnDelayMin,
          SSJ_ORB_CONFIG.respawnDelayMax
        );
      }
      return;
    }

    if (inputState.interactPressed) {
      const dist = Math.hypot(player.x - activeSsjOrb.x, player.y - activeSsjOrb.y);
      if (dist <= SSJ_ORB_CONFIG.interactRadius) {
        if (runState.evilEnergy >= activeSsjOrb.cost) {
          runState.evilEnergy -= activeSsjOrb.cost;
          runState.ssjLevel = activeSsjOrb.nextLevel;
          runState.ssjTransformCount = (runState.ssjTransformCount || 0) + 1;
          runState.ssjTransformedThisStage = true;
          syncPlayerWithState(player, runState.stats, runState.candies, {
            ssjLevel: runState.ssjLevel,
          });
          playSfx('ssj_transform');

          const tier = SSJ_TIERS[runState.ssjLevel];
          const fxColor = tier?.color || '#facc15';
          effectsManager.addShockwave({
            x: player.x,
            y: player.y,
            maxRadius: 200,
            color: fxColor,
          });
          effectsManager.addHitParticles({
            x: player.x,
            y: player.y,
            color: fxColor,
            count: 24,
          });
          effectsManager.addFloatingText({
            x: player.x,
            y: player.y - 44,
            text: `${tier?.name || 'Super Saiyajin'}!`,
            color: fxColor,
            scale: 1.35,
            isHighlight: true,
            duration: 1.3,
          });

          activeSsjOrb = null;
          ssjOrbSpawnTimer = 0;
        } else {
          playSfx('ui_click');
          effectsManager.addFloatingText({
            x: activeSsjOrb.x,
            y: activeSsjOrb.y - 34,
            text: `Custo: ${activeSsjOrb.cost} EM`,
            color: '#fca5a5',
            scale: 1.0,
            isHighlight: true,
            duration: 0.95,
          });
        }
      }
    }
  }

  function updatePlayingFrame(dt) {
    if (!player || !runState || !waveState || !activeStageConfig) return;

    if (stageTransition !== null) {
      input.consumeFrameActions();
      stageTransition.timer += dt;
      const progress = Math.min(1, stageTransition.timer / Math.max(0.1, stageTransition.duration));

      if (stageTransition.type === 'death') {
        player.deathAnimProgress = progress;
        const slowDt = dt * 0.28;
        updateEnemyStatuses(enemies, slowDt);
        updateEnemiesAndWaves(waveState, enemies, player, activeStageConfig, slowDt);

        deathParticleAccum += dt;
        if (deathParticleAccum >= 0.14) {
          deathParticleAccum = 0;
          effectsManager.addHitParticles({
            x: player.x,
            y: player.y,
            color: progress >= 0.5 ? '#fde047' : '#fb7185',
            count: 6,
          });
        }

        if (!deathBurstTriggered && progress >= 0.65) {
          deathBurstTriggered = true;
          effectsManager.addShockwave({
            x: player.x,
            y: player.y,
            maxRadius: 210,
            color: '#f43f5e',
          });
          effectsManager.addHitParticles({
            x: player.x,
            y: player.y,
            color: '#fde047',
            count: 24,
          });
        }

        effectsManager.update(dt);
        updateHudSnapshot();

        if (stageTransition.timer >= stageTransition.duration) {
          stageTransition = null;
          handleDefeat();
        }
        return;
      }

      if (stageTransition.type === 'stage_clear') {
        clearParticleAccum += dt;
        if (clearParticleAccum >= 0.22) {
          clearParticleAccum = 0;
          effectsManager.addHitParticles({
            x: 120 + Math.random() * (ARENA_WIDTH - 240),
            y: 90 + Math.random() * (ARENA_HEIGHT - 180),
            color: Math.random() < 0.5 ? '#fde047' : '#facc15',
            count: 7,
          });
        }

        effectsManager.update(dt);
        updateHudSnapshot();

        if (stageTransition.timer >= stageTransition.duration) {
          stageTransition = null;
          handleStageClear();
        }
        return;
      }
    }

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
    if (playerResult.burnTickDamage > 0) {
      effectsManager.addFloatingText({
        x: player.x,
        y: player.y - 22,
        text: `-${playerResult.burnTickDamage}`,
        color: '#fb923c',
        scale: 0.92,
      });
      effectsManager.addHitParticles({
        x: player.x,
        y: player.y,
        color: '#fb923c',
        count: 4,
      });
    }
    if (playerResult.poisonTickDamage > 0) {
      effectsManager.addFloatingText({
        x: player.x,
        y: player.y - 22,
        text: `-${playerResult.poisonTickDamage}`,
        color: '#4ade80',
        scale: 0.92,
      });
      effectsManager.addHitParticles({
        x: player.x,
        y: player.y,
        color: '#22c55e',
        count: 4,
      });
    }

    // 2. Golpe físico em arco + balas on-hit
    if (playerResult.startedSwing && playerResult.swingEvent) {
      const swingOutcome = resolvePlayerMeleeSwing(player, playerResult.swingEvent, enemies);
      for (let i = 0; i < enemies.length; i += 1) {
        const enemy = enemies[i];
        if (!enemy || enemy.hp <= 0) continue;
        if ((enemy.hitFlashTimer || 0) >= 0.139) {
          enemy.hitRecoilTimer = ENEMY_HIT_RECOIL_DURATION;
          const dx = enemy.x - player.x;
          const dy = enemy.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.001) {
            enemy.hitRecoilDirX = dx / dist;
            enemy.hitRecoilDirY = dy / dist;
          } else {
            const fallbackAngle = Number.isFinite(player.facingAngle) ? player.facingAngle : 0;
            enemy.hitRecoilDirX = Math.cos(fallbackAngle);
            enemy.hitRecoilDirY = Math.sin(fallbackAngle);
          }
        }
      }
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
        text: 'REI MONSTRO CHEGOU!',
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
        color: '#f87171',
      });
      effectsManager.addHitParticles({
        x: waveOutcome.bossSlamEvent.x,
        y: waveOutcome.bossSlamEvent.y,
        color: '#facc15',
        count: 18,
      });
    }

    if (waveOutcome.bossEnragedEvent) {
      playSfx('boss_fury');
      effectsManager.addShockwave({
        x: waveOutcome.bossEnragedEvent.x,
        y: waveOutcome.bossEnragedEvent.y,
        maxRadius: 220,
        color: '#f43f5e',
      });
      effectsManager.addHitParticles({
        x: waveOutcome.bossEnragedEvent.x,
        y: waveOutcome.bossEnragedEvent.y,
        color: '#e879f9',
        count: 20,
      });
      effectsManager.addFloatingText({
        x: waveOutcome.bossEnragedEvent.x,
        y: waveOutcome.bossEnragedEvent.y - 48,
        text: 'FÚRIA DO REI MONSTRO!',
        color: '#fda4af',
        scale: 1.35,
        isHighlight: true,
        duration: 1.25,
      });
    }

    if (waveOutcome.bossRingEvent) {
      playSfx('enemy_shot');
      effectsManager.addShockwave({
        x: waveOutcome.bossRingEvent.x,
        y: waveOutcome.bossRingEvent.y,
        maxRadius: 115,
        color: '#e879f9',
      });
    }

    if (waveOutcome.rangedShots?.length > 0) {
      playSfx('enemy_shot');
      for (const shot of waveOutcome.rangedShots) {
        const shotColor =
          (shot.element && ELEMENT_METADATA[shot.element]?.color) || '#fb7185';
        effectsManager.addHitParticles({
          x: shot.x,
          y: shot.y,
          color: shotColor,
          count: 5,
        });
      }
    }

    if (waveOutcome.tier3Charges?.length > 0) {
      playSfx('tier3_charge');
      for (const ch of waveOutcome.tier3Charges) {
        effectsManager.addHitParticles({
          x: ch.x,
          y: ch.y,
          color: '#fbbf24',
          count: 8,
        });
      }
    }

    if (waveOutcome.enemyMeleeSwings?.length > 0) {
      for (const swing of waveOutcome.enemyMeleeSwings) {
        effectsManager.spawnEnemySlashEffect(swing);
      }
    }

    if (waveOutcome.ambushHits?.length > 0) {
      playSfx('enemy_ambush');
      for (const hit of waveOutcome.ambushHits) {
        effectsManager.addFloatingText({
          x: hit.x,
          y: hit.y - 38,
          text: 'EMBOSCADA!',
          color: '#f43f5e',
          scale: 1.22,
          isHighlight: true,
          duration: 0.95,
        });
        effectsManager.addHitParticles({
          x: hit.x,
          y: hit.y,
          color: '#f43f5e',
          count: 14,
        });
      }
    }

    if (waveOutcome.weaknessHits?.length > 0) {
      playSfx('weakness_hit');
      for (const wh of waveOutcome.weaknessHits) {
        const elemColor =
          (wh.element && ELEMENT_METADATA[wh.element]?.color) || '#fde047';
        effectsManager.addFloatingText({
          x: wh.x,
          y: wh.y - 38,
          text: 'FRAQUEZA!',
          color: elemColor,
          scale: 1.15,
          isHighlight: true,
          duration: 0.85,
        });
        effectsManager.addHitParticles({
          x: wh.x,
          y: wh.y,
          color: elemColor,
          count: 10,
        });
      }
    }

    if (waveOutcome.debuffEvents?.length > 0) {
      for (const ev of waveOutcome.debuffEvents) {
        const elemColor =
          (ev.element && ELEMENT_METADATA[ev.element]?.color) || '#ffffff';
        effectsManager.addHitParticles({
          x: ev.x,
          y: ev.y,
          color: elemColor,
          count: ev.isWeakness ? 7 : 4,
        });
      }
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
        effectsManager.spawnEnemyDeathBurst({
          x: dead.x,
          y: dead.y,
          element: dead.element ?? null,
          tierIndex: dead.tierIndex ?? 0,
          isBoss: Boolean(dead.isBoss),
        });
        if ((dead.evilEnergyDrop || 0) > 0) {
          effectsManager.addFloatingText({
            x: dead.x,
            y: dead.y - 18,
            text: `+${dead.evilEnergyDrop} EM`,
            color: '#e879f9',
            scale: dead.isBoss ? 1.3 : 0.88,
          });
        }
      }
    }

    // 5. Orbe Super Saiyajin (spawn, contagem regressiva e interação via KeyE)
    if (player.hp > 0) {
      updateSsjOrbLifecycle(dt, inputState, waveOutcome.stageCleared);
    }

    // 6. Efeitos visuais e HUD
    effectsManager.update(dt);
    updateHudSnapshot();

    // 7. Consumir ações pontuais do frame
    input.consumeFrameActions();

    // 8. Verificar derrota ou conclusão da fase (com transições de 3s)
    if (player.hp <= 0) {
      beginDeathTransition();
      return;
    }

    if (waveOutcome.stageCleared) {
      beginStageClearTransition();
    }
  }

  function renderFrame() {
    if (!ctx) return;

    ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    drawArena(ctx, activeStageConfig, elapsedTime);

    if (currentScreen === GAME_SCREENS.PLAYING && player) {
      effectsManager.renderPuddles(ctx, waveState?.puddles || []);

      if (activeSsjOrb && !stageTransition) {
        effectsManager.renderSsjOrb(ctx, activeSsjOrb, player, runState?.evilEnergy ?? 0);
      }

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

      effectsManager.renderProjectiles(ctx, waveState?.projectiles || []);
      effectsManager.render(ctx);
      drawArenaAtmosphere(ctx, activeStageConfig, elapsedTime);

      if (stageTransition) {
        effectsManager.renderStageTransition(ctx, stageTransition);
      }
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

  const isQaMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('qa') === '1';

  if (isQaMode) {
    window.__qaHarness = {
      getState() {
        return {
          currentScreen,
          runState,
          player,
          activeStageConfig,
          waveState,
          enemies,
          activeSsjOrb,
          stageTransition,
        };
      },
      spawnSsjOrb(opts = {}) {
        if (
          !runState ||
          !player ||
          !activeStageConfig ||
          activeStageConfig.id < SSJ_ORB_CONFIG.minStageId ||
          runState.ssjLevel >= SSJ_MAX_LEVEL ||
          runState.ssjTransformedThisStage
        ) {
          return null;
        }
        const margin = SSJ_ORB_CONFIG.spawnMargin;
        const orbX =
          typeof opts.x === 'number'
            ? Math.max(ARENA_PADDING, Math.min(ARENA_WIDTH - ARENA_PADDING, opts.x))
            : margin + Math.random() * (ARENA_WIDTH - margin * 2);
        const orbY =
          typeof opts.y === 'number'
            ? Math.max(ARENA_PADDING + 12, Math.min(ARENA_HEIGHT - ARENA_PADDING, opts.y))
            : margin + Math.random() * (ARENA_HEIGHT - margin * 2);
        const remaining =
          typeof opts.remaining === 'number' && opts.remaining > 0
            ? opts.remaining
            : SSJ_ORB_CONFIG.duration;

        activeSsjOrb = createSsjOrbObject(orbX, orbY, remaining);
        return activeSsjOrb;
      },
      jumpToStage(stageIndex, opts = {}) {
        const safeStage = Math.max(0, Math.min(STAGES.length - 1, Number(stageIndex) || 0));

        if (!runState || !player) {
          const fallbackCandy = opts.starterCandyId || 'candy_titan';
          const initialCandies = Array.isArray(opts.candies)
            ? [...opts.candies]
            : [fallbackCandy];
          const weakness =
            opts.playerWeakness !== undefined
              ? opts.playerWeakness
              : getCandyById(initialCandies[0])?.weaknessElement ?? null;

          const s1 = generateStageLevels(0, null);
          runState = {
            stageIndex: 0,
            stageBaseLevel: s1.baseLevel,
            stageTiers: s1.tiers,
            evilEnergy: 0,
            stats: createDefaultStats(),
            candies: initialCandies,
            appearance: opts.appearance || createDefaultAppearance(),
            playerWeakness: weakness,
            ssjLevel: 0,
            ssjTransformCount: 0,
            ssjTransformedThisStage: false,
            totalKills: 0,
            runTimeSeconds: 0,
            energySpentOnLuck: 0,
          };
          player = createPlayer(runState.appearance, runState.stats, runState.candies, {
            weaknessElement: runState.playerWeakness,
            ssjLevel: runState.ssjLevel,
          });
        }

        let baseLevel = runState.stageBaseLevel;
        let tiers = runState.stageTiers;
        if (safeStage === 0) {
          const lvl = generateStageLevels(0, null);
          baseLevel = lvl.baseLevel;
          tiers = lvl.tiers;
        } else {
          let prevBase = null;
          for (let i = 0; i <= safeStage; i += 1) {
            const lvl = generateStageLevels(i, prevBase);
            baseLevel = lvl.baseLevel;
            tiers = lvl.tiers;
            prevBase = baseLevel;
          }
        }

        runState.stageIndex = safeStage;
        runState.stageBaseLevel = baseLevel;
        runState.stageTiers = tiers;

        if (opts.stats && typeof opts.stats === 'object') {
          Object.assign(runState.stats, opts.stats);
        }
        if (Array.isArray(opts.candies)) {
          runState.candies = [...opts.candies];
        }
        if (typeof opts.evilEnergy === 'number') {
          runState.evilEnergy = opts.evilEnergy;
        }
        if (typeof opts.ssjLevel === 'number') {
          runState.ssjLevel = Math.max(0, Math.min(SSJ_MAX_LEVEL, Math.round(opts.ssjLevel)));
          if (runState.ssjLevel === 0 && typeof opts.ssjTransformCount !== 'number') {
            runState.ssjTransformCount = 0;
          }
        }
        if (typeof opts.ssjTransformCount === 'number') {
          runState.ssjTransformCount = Math.max(0, Math.round(opts.ssjTransformCount));
        }
        if (opts.playerWeakness !== undefined) {
          runState.playerWeakness = opts.playerWeakness;
          player.weaknessElement = opts.playerWeakness;
        } else if (opts.starterCandyId) {
          const w = getCandyById(opts.starterCandyId)?.weaknessElement ?? null;
          runState.playerWeakness = w;
          player.weaknessElement = w;
        }

        startStage(safeStage);

        if (typeof opts.ssjTransformedThisStage === 'boolean') {
          runState.ssjTransformedThisStage = opts.ssjTransformedThisStage;
        }

        if (typeof opts.hp === 'number') {
          player.hp = Math.max(1, Math.min(player.maxHp, opts.hp));
        }

        if (opts.spawnPuddle) {
          const pOpts = typeof opts.spawnPuddle === 'object' ? opts.spawnPuddle : {};
          const px = Math.max(
            ARENA_PADDING,
            Math.min(ARENA_WIDTH - ARENA_PADDING, pOpts.x ?? player.x)
          );
          const py = Math.max(
            ARENA_PADDING + 12,
            Math.min(ARENA_HEIGHT - ARENA_PADDING, pOpts.y ?? player.y)
          );
          const stageNum = activeStageConfig.id;
          waveState.puddles.push({
            x: px,
            y: py,
            radius: pOpts.radius ?? PUDDLE_CONFIG.radius,
            element: pOpts.element ?? runState.playerWeakness ?? 'fire',
            age: 0,
            duration: pOpts.duration ?? PUDDLE_CONFIG.duration,
            tickTimer: 0,
            damage: Math.round(
              PUDDLE_CONFIG.baseDamagePerTick + stageNum * PUDDLE_CONFIG.damagePerStage
            ),
          });
        }

        if (opts.spawnBoss || opts.setBossHpRatio !== undefined) {
          let boss = enemies.find((e) => e && e.isBoss);
          if (!boss) {
            boss = spawnEnemy({
              tierIndex: 2,
              level: runState.stageTiers[2] ?? 100,
              stageConfig: activeStageConfig,
              isBoss: true,
              x: ARENA_WIDTH * 0.5,
              y: ARENA_HEIGHT * 0.28,
            });
            enemies.push(boss);
            waveState.bossSpawned = true;
            if (waveState.spawnedCount < waveState.totalToSpawn) {
              waveState.spawnedCount = waveState.totalToSpawn;
            }
          }
          if (typeof opts.setBossHpRatio === 'number') {
            const ratio = Math.max(0.01, Math.min(1, opts.setBossHpRatio));
            boss.hp = Math.max(1, Math.round(boss.maxHp * ratio));
          }
        }

        if (opts.spawnSsjOrb) {
          const orbOpts = typeof opts.spawnSsjOrb === 'object' ? opts.spawnSsjOrb : {};
          this.spawnSsjOrb(orbOpts);
        }

        if (opts.triggerStageClear) {
          beginStageClearTransition();
        } else if (opts.triggerDeath) {
          player.hp = 0;
          beginDeathTransition();
        }

        updateHudSnapshot();
        return this.getState();
      },
      openUpgradeShop() {
        if (!runState || !player) return false;
        openUpgradeShop();
        return true;
      },
      spawnEnemy(opts = {}) {
        if (!runState || !player || !activeStageConfig) return null;
        const enemy = spawnEnemy({
          ...opts,
          level:
            opts.level ??
            runState?.stageTiers?.[opts.tierIndex ?? 0] ??
            runState?.stageBaseLevel ??
            10,
          isRanged: opts.isRanged ?? (opts.aiRole ? false : null),
          stageConfig: activeStageConfig,
        });
        enemies.push(enemy);
        return enemy;
      },
    };
  }

  updateMuteButtonUI();
  creatorUI.show(loadRecords());
  preloadImages(collectAllGameImagePaths());
  requestAnimationFrame(frameLoop);
}

bootstrap();
