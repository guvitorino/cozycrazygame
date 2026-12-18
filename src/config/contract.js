export const GAME_TITLE = 'Rebelião dos Monstros';

export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 720;
export const ARENA_PADDING = 44;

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
    icon: '⚡',
    description: 'Aumenta a agilidade de movimento e potencializa balas ligadas à velocidade.',
  }),
  force: Object.freeze({
    key: 'force',
    label: 'Força',
    icon: '💪',
    description: 'Aumenta o dano físico dos golpes em arco e potencializa balas de impacto.',
  }),
  regen: Object.freeze({
    key: 'regen',
    label: 'Regeneração',
    icon: '💚',
    description: 'Acelera a recuperação contínua de vida e potencializa balas de sustentação.',
  }),
  luck: Object.freeze({
    key: 'luck',
    label: 'Sorte',
    icon: '🍀',
    description: 'Aumenta a afinidade com o destino sombrio, presságios favoráveis e encontros raros.',
  }),
});

// Custo para evoluir do nível n (1..9) para n + 1: Math.round(25 * Math.pow(1.48, n - 1))
export const UPGRADE_COSTS = Object.freeze([25, 37, 55, 81, 120, 178, 263, 389, 576]);

/**
 * Retorna o custo em Energia Maligna para subir de `currentLevel` para `currentLevel + 1`,
 * ou `null` quando o atributo já atingiu o teto (10).
 * @param {number} currentLevel
 * @returns {number | null}
 */
export function getUpgradeCost(currentLevel) {
  if (!Number.isInteger(currentLevel) || currentLevel < STAT_MIN || currentLevel >= STAT_MAX) {
    return null;
  }
  return UPGRADE_COSTS[currentLevel - 1] ?? null;
}

export const PLAYER_BASE = Object.freeze({
  maxHp: 120,
  radius: 26,
  baseMoveSpeed: 185,
  speedPerLevel: 18,
  baseDamage: 20,
  damagePerLevel: 9,
  baseRegen: 0.6,
  regenPerLevel: 0.9,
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
});

/**
 * Calcula atributos base de um inimigo para o nível global `level` (1..100).
 * @param {number} level
 */
export function computeEnemyStatsForLevel(level) {
  const clamped = Math.max(ENEMY_LIMITS.minLevel, Math.min(ENEMY_LIMITS.maxLevel, Math.round(level)));
  return {
    level: clamped,
    hp: Math.round(18 + clamped * 2.4),
    damage: Math.round(5 + clamped * 0.35),
    moveSpeed: 75 + Math.min(95, clamped * 0.85),
    evilEnergyDrop: Math.round(3 + clamped * 0.45),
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
