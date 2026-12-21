export const GAME_TITLE = 'Rebelião dos Monstros';

export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 720;
export const ARENA_PADDING = 44;

export const ARENA_DEBUG = Object.freeze({
  showGrid: false,
});

export const GAME_SCREENS = Object.freeze({
  TITLE_CREATOR: 'TITLE_CREATOR',
  NARRATIVE_INTRO: 'NARRATIVE_INTRO',
  PLAYING: 'PLAYING',
  STAGE_REWARD: 'STAGE_REWARD',
  UPGRADE_SHOP: 'UPGRADE_SHOP',
  VICTORY: 'VICTORY',
  GAME_OVER: 'GAME_OVER',
});

export const STAT_MIN = 1;
export const STAT_MAX = 10;

export const STAT_KEYS = Object.freeze(['speed', 'force', 'regen', 'luck']);

export const STAT_METADATA = Object.freeze({
  speed: Object.freeze({
    key: 'speed',
    label: 'Velocidade',
    icon: 'speed',
    description: 'Aumenta a agilidade de movimento e potencializa balas ligadas à velocidade.',
  }),
  force: Object.freeze({
    key: 'force',
    label: 'Força',
    icon: 'force',
    description: 'Aumenta o dano físico dos golpes em arco e potencializa balas de impacto.',
  }),
  regen: Object.freeze({
    key: 'regen',
    label: 'Regeneração',
    icon: 'regen',
    description: 'Acelera a recuperação contínua de vida e potencializa balas de sustentação.',
  }),
  luck: Object.freeze({
    key: 'luck',
    label: 'Sorte',
    icon: 'luck',
    description: 'Aumenta a afinidade com o destino sombrio, presságios favoráveis e encontros raros.',
  }),
});

// Custo para evoluir do nível n (1..9) para n + 1: Math.round(25 * Math.pow(1.48, n - 1))
export const UPGRADE_COSTS = Object.freeze([25, 37, 55, 81, 120, 178, 263, 389, 576]);

export const SSJ_UPGRADE_INFLATION_RATE = 0.10;

/**
 * Retorna o multiplicador composto de custo para `ssjTransformCount` transformações SSJ na run.
 * @param {number} [ssjTransformCount=0]
 * @returns {number}
 */
export function getUpgradeInflationMultiplier(ssjTransformCount = 0) {
  const count = Math.max(0, Math.floor(Number(ssjTransformCount) || 0));
  return Math.pow(1 + SSJ_UPGRADE_INFLATION_RATE, count);
}

/**
 * Retorna o custo em Energia Maligna para subir de `currentLevel` para `currentLevel + 1`,
 * aplicando o reajuste composto de +10% por transformação SSJ, ou `null` no nível máximo (10).
 * Retrocompatível quando `ssjTransformCount` é omitido (default 0 -> 1.00x).
 * @param {number} currentLevel
 * @param {number} [ssjTransformCount=0]
 * @returns {number | null}
 */
export function getUpgradeCost(currentLevel, ssjTransformCount = 0) {
  if (!Number.isInteger(currentLevel) || currentLevel < STAT_MIN || currentLevel >= STAT_MAX) {
    return null;
  }
  const base = UPGRADE_COSTS[currentLevel - 1];
  if (base === undefined) return null;
  return Math.round(base * getUpgradeInflationMultiplier(ssjTransformCount));
}

export const PLAYER_BASE = Object.freeze({
  maxHp: 120,
  radius: 26,
  baseMoveSpeed: 185,
  speedPerLevel: 18,
  baseDamage: 20,
  damagePerLevel: 9,
  baseRegen: 0.4,
  regenPerLevel: 0.55,
  attackCooldown: 0.42,
  attackRange: 74,
  attackArcDeg: 110,
  attackSwingDuration: 0.18,
  baseKnockback: 240,
  dashDistance: 140,
  dashDuration: 0.16,
  dashCooldown: 1.6,
  hurtInvulnDuration: 0.35,
});

export const ENEMY_LIMITS = Object.freeze({
  minLevel: 1,
  maxLevel: 100,
  phase1BaseMin: 1,
  phase1BaseMax: 20,
  baseStepPerStage: 10,
  maxBaseForThreeTiers: 98,
  tiersPerStage: 3,
  bossStageIndex: 9,
});

export const ELEMENTS = Object.freeze({
  FIRE: 'fire',
  ICE: 'ice',
  LIGHTNING: 'lightning',
  POISON: 'poison',
});

export const ELEMENT_KEYS = Object.freeze(['fire', 'ice', 'lightning', 'poison']);

export const ELEMENT_METADATA = Object.freeze({
  fire: Object.freeze({
    key: 'fire',
    label: 'Fogo',
    icon: 'fire',
    color: '#f97316',
    bgColor: 'rgba(249, 115, 22, 0.22)',
    borderColor: 'rgba(251, 146, 60, 0.72)',
    glowColor: 'rgba(249, 115, 22, 0.36)',
  }),
  ice: Object.freeze({
    key: 'ice',
    label: 'Gelo',
    icon: 'ice',
    color: '#38bdf8',
    bgColor: 'rgba(56, 189, 248, 0.22)',
    borderColor: 'rgba(125, 211, 252, 0.72)',
    glowColor: 'rgba(56, 189, 248, 0.36)',
  }),
  lightning: Object.freeze({
    key: 'lightning',
    label: 'Raio',
    icon: 'lightning',
    color: '#facc15',
    bgColor: 'rgba(250, 204, 21, 0.22)',
    borderColor: 'rgba(253, 224, 71, 0.72)',
    glowColor: 'rgba(250, 204, 21, 0.36)',
  }),
  poison: Object.freeze({
    key: 'poison',
    label: 'Veneno',
    icon: 'poison',
    color: '#22c55e',
    bgColor: 'rgba(34, 197, 94, 0.22)',
    borderColor: 'rgba(74, 222, 128, 0.72)',
    glowColor: 'rgba(34, 197, 94, 0.36)',
  }),
});

export const WEAKNESS_DAMAGE_MULTIPLIER = 1.6;
export const WEAKNESS_DEBUFF_MULTIPLIER = 1.5;

export const STAGE_BASE_ENERGY_DROP = Object.freeze([15, 13, 11, 9, 7, 6, 5, 4, 3, 2]);
export const TIER3_ENERGY_BONUS = 1;

export const ELEMENTAL_SPAWN_CONFIG = Object.freeze({
  baseChance: 0.15,
  chancePerStage: 0.045,
  maxChance: 0.55,
});

export function getElementalChanceForStage(stageIndex) {
  const idx = Math.max(0, Math.min(9, Number(stageIndex) || 0));
  return Math.min(
    ELEMENTAL_SPAWN_CONFIG.maxChance,
    ELEMENTAL_SPAWN_CONFIG.baseChance + idx * ELEMENTAL_SPAWN_CONFIG.chancePerStage
  );
}

export const ELEMENTAL_DEBUFFS = Object.freeze({
  fire: Object.freeze({ duration: 2.5, baseDps: 4, dpsPerStage: 0.8 }),
  ice: Object.freeze({ duration: 2.2, slowRatio: 0.28 }),
  lightning: Object.freeze({ bonusDamageRatio: 0.20, flashDuration: 0.20 }),
  poison: Object.freeze({ duration: 3.0, baseDps: 3, dpsPerStage: 0.6, regenMultiplier: 0.5 }),
});

export const RANGED_ENEMY_CONFIG = Object.freeze({
  minStageIndex: 1, // Fase 2+
  baseChance: 0.12,
  chancePerStage: 0.03,
  maxChance: 0.35,
  preferredMinDist: 230,
  preferredMaxDist: 310,
  windupDuration: 0.55,
  cooldown: 2.3,
  projectileSpeedMin: 290,
  projectileSpeedMax: 350,
  projectileRadius: 8,
  projectileMaxRange: 540,
  projectileDamageMultiplier: 0.9,
});

export function getRangedChanceForStage(stageIndex) {
  const idx = Math.max(0, Math.min(9, Number(stageIndex) || 0));
  if (idx < RANGED_ENEMY_CONFIG.minStageIndex) return 0;
  return Math.min(
    RANGED_ENEMY_CONFIG.maxChance,
    RANGED_ENEMY_CONFIG.baseChance + (idx - RANGED_ENEMY_CONFIG.minStageIndex) * RANGED_ENEMY_CONFIG.chancePerStage
  );
}

export const TIER3_CHARGE_CONFIG = Object.freeze({
  cooldown: 4.5,
  minTriggerDist: 110,
  maxTriggerDist: 270,
  windupDuration: 0.55,
  chargeDuration: 0.28,
  speedMultiplier: 3.1,
});

export const PUDDLE_CONFIG = Object.freeze({
  minStageIndex: 4, // Fase 5+
  radius: 46,
  duration: 3.5,
  tickInterval: 0.5,
  baseDamagePerTick: 4,
  damagePerStage: 0.7,
});

export const BOSS_CONFIG = Object.freeze({
  name: 'Rei Monstro',
  radius: 44,
  scale: 1.75,
  hpMultiplier: 8,
  damageMultiplier: 1.5,
  evilEnergyMultiplier: 5,
  moveSpeed: 122,
  slamCooldown: 4.2,
  slamWindup: 0.85,
  slamRadius: 155,
  slamDamageMultiplier: 1.6,
  // v2 Phase 2 (Fúria)
  enrageHpThreshold: 0.5,
  enrageSpeedMultiplier: 1.18,
  enrageSlamCooldown: 2.8,
  ringCooldown: 3.6,
  ringProjectileCount: 8,
  ringProjectileSpeed: 280,
  ringProjectileRadius: 10,
  ringProjectileMaxRange: 640,
  ringProjectileDamageMultiplier: 0.9,
});

export const ENEMY_SPAWN_ANIM_DURATION = 0.35;
export const ENEMY_HIT_RECOIL_DURATION = 0.16;

export const FLANKER_AI_CONFIG = Object.freeze({
  minStageIndex: 1,            // A partir da Fase 2 (stageIndex >= 1)
  baseFlankerChance: 0.20,     // 20% na Fase 2 (stageIndex = 1)
  maxFlankerChance: 0.35,      // 35% na Fase 10 (stageIndex = 9)
  interceptorChance: 0.30,     // 30% dos inimigos melee a partir da Fase 2
  ambushTriggerDist: 145,      // Distância máxima para iniciar windup de emboscada (px)
  ambushWindup: 0.35,          // Duração da telegrafia antes da estocada (s)
  ambushLungeDuration: 0.20,   // Duração da estocada rápida (s)
  ambushSpeedMultiplier: 2.6,  // Multiplicador de velocidade na estocada
  ambushCooldown: 3.8,         // Cooldown entre emboscadas (s)
  ambushDamageMultiplier: 1.25,// +25% de dano ao acertar pelas costas
  rearConeCosThreshold: -0.25, // dot(playerFacing, toEnemy) <= -0.25 caracteriza costas
});

export function getFlankerChanceForStage(stageIndex) {
  const idx = Math.max(0, Math.min(9, Number(stageIndex) || 0));
  if (idx < FLANKER_AI_CONFIG.minStageIndex) return 0;
  const span = 9 - FLANKER_AI_CONFIG.minStageIndex;
  const t = span > 0 ? (idx - FLANKER_AI_CONFIG.minStageIndex) / span : 1;
  return (
    FLANKER_AI_CONFIG.baseFlankerChance +
    t * (FLANKER_AI_CONFIG.maxFlankerChance - FLANKER_AI_CONFIG.baseFlankerChance)
  );
}

// ============================================================
// Atualização v3 — Transições 3s e Modo Super Saiyajin (SSJ)
// ============================================================

export const TRANSITION_DURATION = 3.0;

export const SSJ_MAX_LEVEL = 5;

export const SSJ_TIERS = Object.freeze({
  1: Object.freeze({
    id: 'ssj1',
    name: 'Super Saiyajin 1',
    shortName: 'SSJ 1',
    damageMult: 1.15,
    speedMult: 1.10,
    attackCooldownMult: 0.88,
    rangeMult: 1.10,
    arcMult: 1.10,
    color: '#facc15',
    slashColor: '#fde047',
    auraColor: 'rgba(250, 204, 21, 0.42)',
    bgColor: 'rgba(250, 204, 21, 0.20)',
    borderColor: 'rgba(250, 204, 21, 0.75)',
  }),
  2: Object.freeze({
    id: 'ssj2',
    name: 'Super Saiyajin 2',
    shortName: 'SSJ 2',
    damageMult: 1.28,
    speedMult: 1.16,
    attackCooldownMult: 0.80,
    rangeMult: 1.18,
    arcMult: 1.18,
    color: '#fde047',
    slashColor: '#fef08a',
    auraColor: 'rgba(253, 224, 71, 0.48)',
    bgColor: 'rgba(253, 224, 71, 0.22)',
    borderColor: 'rgba(253, 224, 71, 0.82)',
  }),
  3: Object.freeze({
    id: 'ssj3',
    name: 'Super Saiyajin 3',
    shortName: 'SSJ 3',
    damageMult: 1.44,
    speedMult: 1.22,
    attackCooldownMult: 0.72,
    rangeMult: 1.26,
    arcMult: 1.26,
    color: '#fbbf24',
    slashColor: '#fbbf24',
    auraColor: 'rgba(251, 191, 36, 0.52)',
    bgColor: 'rgba(251, 191, 36, 0.22)',
    borderColor: 'rgba(251, 191, 36, 0.82)',
  }),
  4: Object.freeze({
    id: 'ssj4',
    name: 'Super Saiyajin 4',
    shortName: 'SSJ 4',
    damageMult: 1.62,
    speedMult: 1.28,
    attackCooldownMult: 0.64,
    rangeMult: 1.34,
    arcMult: 1.34,
    color: '#f43f5e',
    slashColor: '#f43f5e',
    auraColor: 'rgba(244, 63, 94, 0.52)',
    bgColor: 'rgba(244, 63, 94, 0.22)',
    borderColor: 'rgba(244, 63, 94, 0.82)',
  }),
  5: Object.freeze({
    id: 'ssj_god',
    name: 'Super Saiyajin Deus',
    shortName: 'SSJ Deus',
    damageMult: 1.80,
    speedMult: 1.35,
    attackCooldownMult: 0.55,
    rangeMult: 1.42,
    arcMult: 1.42,
    color: '#38bdf8',
    slashColor: '#38bdf8',
    auraColor: 'rgba(56, 189, 248, 0.52)',
    bgColor: 'rgba(56, 189, 248, 0.22)',
    borderColor: 'rgba(56, 189, 248, 0.82)',
  }),
});

export const SSJ_ORB_CONFIG = Object.freeze({
  minStageId: 3,
  minStageIndex: 2,
  duration: 20,
  interactRadius: 76,
  orbRadius: 20,
  maxSpawnsPerStage: 2,
  firstSpawnDelayMin: 5.5,
  firstSpawnDelayMax: 11.0,
  respawnDelayMin: 12.0,
  respawnDelayMax: 18.0,
  spawnMargin: 110,
});

export function getSsjOrbCost(stageIndex, nextLevel) {
  const idx = Math.max(0, Math.min(9, Number(stageIndex) || 0));
  const lvl = Math.max(1, Math.min(SSJ_MAX_LEVEL, Math.round(Number(nextLevel) || 1)));
  return Math.round((75 + idx * 22) * (1 + (lvl - 1) * 0.25));
}

/**
 * Calcula atributos base de um inimigo para o nível global `level` (1..100) e fase `stageNumber` (1..10).
 * @param {number} level
 * @param {number} [stageNumber=1]
 */
export function computeEnemyStatsForLevel(level, stageNumber = 1) {
  const clamped = Math.max(ENEMY_LIMITS.minLevel, Math.min(ENEMY_LIMITS.maxLevel, Math.round(level)));
  const safeStageNumber = Math.max(1, Math.min(10, Math.round(Number(stageNumber) || 1)));
  return {
    level: clamped,
    hp: Math.round((18 + clamped * 2.4) * (1 + 0.10 * safeStageNumber)),
    damage: Math.round(5 + clamped * 0.35),
    moveSpeed: 75 + Math.min(95, clamped * 0.85),
    evilEnergyDrop: STAGE_BASE_ENERGY_DROP[safeStageNumber - 1],
  };
}

export const MONSTER_BASE_PATH = './assets/sprite/kenney_monster-builder-pack/PNG/Default/';

export const MONSTER_COLORS = Object.freeze(['blue', 'dark', 'green', 'red', 'white', 'yellow']);

export const MONSTER_PARTS = Object.freeze({
  bodyVariants: Object.freeze(['A', 'B', 'C', 'D', 'E', 'F']),
  armVariants: Object.freeze(['A', 'B', 'C', 'D', 'E']),
  legVariants: Object.freeze(['A', 'B', 'C', 'D', 'E']),
  eyes: Object.freeze([
    'eye_angry_blue.png',
    'eye_angry_green.png',
    'eye_angry_red.png',
    'eye_blue.png',
    'eye_closed_feminine.png',
    'eye_closed_happy.png',
    'eye_cute_dark.png',
    'eye_cute_light.png',
    'eye_dead.png',
    'eye_human.png',
    'eye_human_blue.png',
    'eye_human_green.png',
    'eye_human_red.png',
    'eye_psycho_dark.png',
    'eye_psycho_light.png',
    'eye_red.png',
    'eye_yellow.png',
  ]),
  mouths: Object.freeze([
    'mouthA.png',
    'mouthB.png',
    'mouthC.png',
    'mouthD.png',
    'mouthE.png',
    'mouthF.png',
    'mouthG.png',
    'mouthH.png',
    'mouthI.png',
    'mouthJ.png',
    'mouth_closed_fangs.png',
    'mouth_closed_happy.png',
    'mouth_closed_sad.png',
    'mouth_closed_teeth.png',
  ]),
  detailSuffixes: Object.freeze([
    'antenna_large',
    'antenna_small',
    'ear',
    'ear_round',
    'eye',
    'horn_large',
    'horn_small',
  ]),
});

/**
 * Monta um objeto `MonsterAppearance` válido a partir de cor + índices ou overrides diretos.
 * @param {'blue'|'dark'|'green'|'red'|'white'|'yellow'} [color='red']
 * @param {Object} [indicesOrOverrides]
 */
export function buildMonsterAppearance(color = 'red', indicesOrOverrides = {}) {
  const safeColor = MONSTER_COLORS.includes(color) ? color : 'red';
  const opts = indicesOrOverrides || {};

  const pickByIndex = (arr, index, fallback = 0) => {
    const idx = Number.isInteger(index) ? ((index % arr.length) + arr.length) % arr.length : fallback;
    return arr[idx];
  };

  const bodyVariant = pickByIndex(MONSTER_PARTS.bodyVariants, opts.bodyIndex, 0);
  const armVariant = pickByIndex(MONSTER_PARTS.armVariants, opts.armIndex, 0);
  const legVariant = pickByIndex(MONSTER_PARTS.legVariants, opts.legIndex, 0);

  const body = typeof opts.body === 'string' ? opts.body : `body_${safeColor}${bodyVariant}.png`;
  const arm = typeof opts.arm === 'string' ? opts.arm : `arm_${safeColor}${armVariant}.png`;
  const leg = typeof opts.leg === 'string' ? opts.leg : `leg_${safeColor}${legVariant}.png`;
  const eye = typeof opts.eye === 'string' ? opts.eye : pickByIndex(MONSTER_PARTS.eyes, opts.eyeIndex, 2);
  const mouth = typeof opts.mouth === 'string' ? opts.mouth : pickByIndex(MONSTER_PARTS.mouths, opts.mouthIndex, 10);

  let detail = null;
  if (opts.detail === null || opts.detailIndex === null || opts.detailIndex === -1) {
    detail = null;
  } else if (typeof opts.detail === 'string') {
    detail = opts.detail;
  } else if (Number.isInteger(opts.detailIndex)) {
    const suffix = pickByIndex(MONSTER_PARTS.detailSuffixes, opts.detailIndex, 0);
    detail = `detail_${safeColor}_${suffix}.png`;
  } else {
    detail = `detail_${safeColor}_horn_small.png`;
  }

  return {
    color: safeColor,
    body,
    arm,
    leg,
    eye,
    mouth,
    detail,
  };
}

/**
 * Resolve o caminho relativo completo para uma peça do Kenney Monster Builder Pack.
 * @param {string | null | undefined} filename
 * @returns {string | null}
 */
export function getMonsterPartPath(filename) {
  if (!filename) return null;
  return `${MONSTER_BASE_PATH}${filename}`;
}

/**
 * Lista todos os 169 PNGs de peças de monstros para pré-carregamento.
 * @returns {string[]}
 */
export function getAllMonsterPartPaths() {
  const paths = [];
  for (const color of MONSTER_COLORS) {
    for (const v of MONSTER_PARTS.bodyVariants) {
      paths.push(`${MONSTER_BASE_PATH}body_${color}${v}.png`);
    }
    for (const v of MONSTER_PARTS.armVariants) {
      paths.push(`${MONSTER_BASE_PATH}arm_${color}${v}.png`);
    }
    for (const v of MONSTER_PARTS.legVariants) {
      paths.push(`${MONSTER_BASE_PATH}leg_${color}${v}.png`);
    }
    for (const suffix of MONSTER_PARTS.detailSuffixes) {
      paths.push(`${MONSTER_BASE_PATH}detail_${color}_${suffix}.png`);
    }
  }
  for (const eye of MONSTER_PARTS.eyes) {
    paths.push(`${MONSTER_BASE_PATH}${eye}`);
  }
  for (const mouth of MONSTER_PARTS.mouths) {
    paths.push(`${MONSTER_BASE_PATH}${mouth}`);
  }
  return paths;
}

export const AUDIO_PATHS = Object.freeze({
  voice: Object.freeze({
    choose: './assets/audio/kenney_voiceover-pack-fighter/Audio/choose_your_character.ogg',
    ready: './assets/audio/kenney_voiceover-pack-fighter/Audio/ready.ogg',
    fight: './assets/audio/kenney_voiceover-pack-fighter/Audio/fight.ogg',
    final_round: './assets/audio/kenney_voiceover-pack-fighter/Audio/final_round.ogg',
    combo: './assets/audio/kenney_voiceover-pack-fighter/Audio/combo.ogg',
    multi_kill: './assets/audio/kenney_voiceover-pack-fighter/Audio/multi_kill.ogg',
    you_win: './assets/audio/kenney_voiceover-pack-fighter/Audio/you_win.ogg',
    game_over: './assets/audio/kenney_voiceover-pack-fighter/Audio/game_over.ogg',
  }),
  jingles: Object.freeze({
    reward: './assets/audio/kenney_music-jingles/Audio/8-Bit jingles/jingles_NES00.ogg',
    upgrade: './assets/audio/kenney_music-jingles/Audio/Hit jingles/jingles_HIT00.ogg',
    defeat: './assets/audio/kenney_music-jingles/Audio/8-Bit jingles/jingles_NES01.ogg',
  }),
});

export const STORAGE_KEY = 'rebeliao_dos_monstros_save_v1';

/**
 * Cria o objeto padrão de atributos do jogador (todos iniciam no nível 1).
 */
export function createDefaultStats() {
  return {
    speed: STAT_MIN,
    force: STAT_MIN,
    regen: STAT_MIN,
    luck: STAT_MIN,
  };
}

/**
 * Cria uma aparência inicial válida para o criador de monstro.
 */
export function createDefaultAppearance() {
  return buildMonsterAppearance('red', {
    bodyIndex: 1,
    armIndex: 2,
    legIndex: 0,
    eyeIndex: 2,
    mouthIndex: 10,
    detailIndex: 6,
  });
}
