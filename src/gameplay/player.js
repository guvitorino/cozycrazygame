import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  ARENA_PADDING,
  ELEMENTAL_DEBUFFS,
  PLAYER_BASE,
  SSJ_MAX_LEVEL,
  SSJ_TIERS,
  STAT_MIN,
  STAT_MAX,
  WEAKNESS_DAMAGE_MULTIPLIER,
  WEAKNESS_DEBUFF_MULTIPLIER,
} from '../config/contract.js';
import { getCandyById } from '../config/candies.js';

const PLAYABLE_MIN_X = ARENA_PADDING;
const PLAYABLE_MAX_X = ARENA_WIDTH - ARENA_PADDING;
const PLAYABLE_MIN_Y = ARENA_PADDING + 12;
const PLAYABLE_MAX_Y = ARENA_HEIGHT - ARENA_PADDING;

function sanitizeCombatStats(stats) {
  const clampStat = (val) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return STAT_MIN;
    return Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(n)));
  };
  return {
    speed: clampStat(stats?.speed),
    force: clampStat(stats?.force),
    regen: clampStat(stats?.regen),
  };
}

function normalizeCandyIds(candies) {
  if (!Array.isArray(candies)) return [];
  const seen = new Set();
  const result = [];
  for (const item of candies) {
    const id = typeof item === 'string' ? item : item?.id;
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

function clampSsjLevel(ssjLevel) {
  const n = Number(ssjLevel);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(SSJ_MAX_LEVEL, Math.round(n)));
}

/**
 * Calcula os atributos derivados do jogador a partir de { speed, force, regen }, balas passivas e nível SSJ.
 *
 * @param {{ speed: number, force: number, regen: number }} stats
 * @param {Array<string | { id: string }>} [candies=[]]
 * @param {number} [ssjLevel=0]
 */
export function computeDerivedPlayerStats(stats, candies = [], ssjLevel = 0) {
  const clean = sanitizeCombatStats(stats);
  const owned = new Set(normalizeCandyIds(candies));
  const cleanSsj = clampSsjLevel(ssjLevel);

  let maxHp = PLAYER_BASE.maxHp;
  let moveSpeed = PLAYER_BASE.baseMoveSpeed + (clean.speed - 1) * PLAYER_BASE.speedPerLevel;
  let attackDamage = PLAYER_BASE.baseDamage + (clean.force - 1) * PLAYER_BASE.damagePerLevel;
  const regenPerSec = PLAYER_BASE.baseRegen + (clean.regen - 1) * PLAYER_BASE.regenPerLevel;

  let attackCooldown = PLAYER_BASE.attackCooldown;
  let attackRange = PLAYER_BASE.attackRange;
  let attackArcDeg = PLAYER_BASE.attackArcDeg;
  let knockbackForce = PLAYER_BASE.baseKnockback;
  let dashDistance = PLAYER_BASE.dashDistance;
  const dashDuration = PLAYER_BASE.dashDuration;
  let dashCooldown = PLAYER_BASE.dashCooldown;
  let damageReduction = 0;

  if (owned.has('candy_titan')) {
    maxHp += 25 + clean.force * 8;
    knockbackForce *= 1.15;
  }

  if (owned.has('candy_swift')) {
    const cdr = (12 + clean.speed * 2.5) / 100;
    attackCooldown = Math.max(0.14, attackCooldown * (1 - cdr));
  }

  if (owned.has('candy_reach')) {
    attackRange += 16 + clean.force * 3;
    attackArcDeg += 25;
  }

  if (owned.has('candy_phantom')) {
    const dashCdr = (20 + clean.speed * 3) / 100;
    dashCooldown = Math.max(0.25, dashCooldown * (1 - dashCdr));
    dashDistance *= 1.25;
  }

  if (owned.has('candy_shell')) {
    damageReduction = Math.min(0.30, (6 + clean.regen * 2.2) / 100);
  }

  const ssjTier = cleanSsj >= 1 ? SSJ_TIERS[cleanSsj] : null;
  if (ssjTier) {
    moveSpeed *= ssjTier.speedMult;
    attackDamage = Math.round(attackDamage * ssjTier.damageMult);
    attackCooldown = Math.max(0.11, attackCooldown * ssjTier.attackCooldownMult);
    attackRange = Math.round(attackRange * ssjTier.rangeMult);
    attackArcDeg = Math.round(attackArcDeg * ssjTier.arcMult);
  } else {
    attackCooldown = Math.max(0.14, attackCooldown);
  }

  const attackArcRad = (attackArcDeg * Math.PI) / 180;

  return {
    maxHp,
    moveSpeed,
    attackDamage,
    regenPerSec,
    attackCooldown,
    attackRange,
    attackArcDeg,
    attackArcRad,
    knockbackForce,
    dashDistance,
    dashDuration,
    dashCooldown,
    damageReduction: Math.min(0.30, Math.max(0, damageReduction)),
  };
}

/**
 * Cria a entidade do jogador centralizada na arena.
 *
 * @param {Object} appearance
 * @param {{ speed: number, force: number, regen: number }} stats
 * @param {Array<string | { id: string }>} [candies=[]]
 * @param {{ weaknessElement?: string | null, ssjLevel?: number }} [options={}]
 */
export function createPlayer(appearance, stats, candies = [], options = {}) {
  const cleanStats = sanitizeCombatStats(stats);
  const candyIds = normalizeCandyIds(candies);
  const ssjLevel = clampSsjLevel(options?.ssjLevel ?? 0);
  const derived = computeDerivedPlayerStats(cleanStats, candyIds, ssjLevel);
  const weaknessElement =
    options?.weaknessElement ?? getCandyById(candyIds[0])?.weaknessElement ?? null;

  return {
    x: ARENA_WIDTH / 2,
    y: ARENA_HEIGHT / 2,
    vx: 0,
    vy: 0,
    radius: PLAYER_BASE.radius,
    facingAngle: 0,
    appearance,
    walkCycle: 0,
    isSwinging: false,
    swingProgress: 0,
    swingTimer: 0,
    swingDuration: PLAYER_BASE.attackSwingDuration,
    swingAngle: 0,
    isDashing: false,
    dashTimer: 0,
    dashDirX: 1,
    dashDirY: 0,
    dashCooldownTimer: 0,
    dashCooldownTotal: derived.dashCooldown,
    attackCooldownTimer: 0,
    invulnTimer: 0,
    hitFlashTimer: 0,
    weaknessElement,
    ssjLevel,
    deathAnimProgress: 0,
    burnTimer: 0,
    burnDps: 0,
    burnTickAccum: 0,
    burnEventTimer: 0,
    slowTimer: 0,
    slowFactor: 1,
    poisonTimer: 0,
    poisonDps: 0,
    poisonTickAccum: 0,
    poisonEventTimer: 0,
    lightningFlashTimer: 0,
    lastDamageMeta: null,
    tierIndex: 0,
    isBoss: false,
    hp: derived.maxHp,
    maxHp: derived.maxHp,
    bossState: null,
    swingCount: 0,
    stats: cleanStats,
    candies: candyIds,
    derived,
  };
}

/**
 * Sincroniza atributos, balas, nível SSJ e Vida Máxima do jogador após upgrades ou transformações.
 *
 * @param {Object} player
 * @param {{ speed: number, force: number, regen: number }} stats
 * @param {Array<string | { id: string }>} candies
 * @param {{ weaknessElement?: string | null, ssjLevel?: number }} [options={}]
 */
export function syncPlayerWithState(player, stats, candies, options = {}) {
  const oldMaxHp = player.maxHp;
  player.stats = sanitizeCombatStats(stats);
  player.candies = normalizeCandyIds(candies);

  if (options?.ssjLevel !== undefined) {
    player.ssjLevel = clampSsjLevel(options.ssjLevel);
  } else {
    player.ssjLevel = clampSsjLevel(player.ssjLevel ?? 0);
  }

  if (!player.weaknessElement) {
    player.weaknessElement =
      options?.weaknessElement ?? getCandyById(player.candies[0])?.weaknessElement ?? null;
  }

  const derived = computeDerivedPlayerStats(player.stats, player.candies, player.ssjLevel);
  player.derived = derived;
  player.maxHp = derived.maxHp;
  player.dashCooldownTotal = derived.dashCooldown;
  player.dashCooldownTimer = Math.min(player.dashCooldownTimer, derived.dashCooldown);

  const hpGain = Math.max(0, derived.maxHp - oldMaxHp);
  player.hp = Math.min(player.maxHp, player.hp + hpGain);

  return player;
}

/**
 * Atualiza movimento, dash, regeneração passiva, debuffs elementais e golpe físico em arco.
 *
 * @param {Object} player
 * @param {{ moveX: number, moveY: number, mouseX: number, mouseY: number, attackPressed: boolean, attackDown: boolean, dashPressed: boolean }} inputState
 * @param {number} dt
 */
export function updatePlayer(player, inputState, dt) {
  const safeDt = Math.max(0, dt);

  player.invulnTimer = Math.max(0, player.invulnTimer - safeDt);
  player.hitFlashTimer = Math.max(0, player.hitFlashTimer - safeDt);
  player.attackCooldownTimer = Math.max(0, player.attackCooldownTimer - safeDt);
  player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - safeDt);
  player.lightningFlashTimer = Math.max(0, (player.lightningFlashTimer || 0) - safeDt);

  const slowMult = (player.slowTimer || 0) > 0 ? (player.slowFactor ?? 0.72) : 1;
  if ((player.slowTimer || 0) > 0) {
    player.slowTimer = Math.max(0, player.slowTimer - safeDt);
    if (player.slowTimer === 0) {
      player.slowFactor = 1;
    }
  }

  // Captura fração de veneno ativa neste passo para modular a regeneração passiva
  const poisonActiveBefore = player.poisonTimer || 0;
  const poisonFraction =
    poisonActiveBefore > 0 && safeDt > 0 ? Math.min(1, poisonActiveBefore / safeDt) : 0;
  const regenMult =
    1 - poisonFraction * (1 - ELEMENTAL_DEBUFFS.poison.regenMultiplier);

  // DOT de Queimadura (ignora i-frames, sem disparar invulnTimer)
  let burnTickDamage = 0;
  if ((player.burnTimer || 0) > 0) {
    const stepDt = Math.min(safeDt, player.burnTimer);
    player.burnTimer = Math.max(0, player.burnTimer - safeDt);

    if (player.hp > 0) {
      const rawBurn = (player.burnDps || 0) * stepDt;
      const wasAlive = player.hp > 0;
      player.hp = Math.max(0, player.hp - rawBurn);

      player.burnTickAccum = (player.burnTickAccum || 0) + rawBurn;
      player.burnEventTimer = (player.burnEventTimer || 0) + stepDt;

      const diedFromBurn = wasAlive && player.hp <= 0;
      if (diedFromBurn || player.burnEventTimer >= 0.45 || player.burnTimer === 0) {
        let rounded = Math.round(player.burnTickAccum);
        if (diedFromBurn && rounded <= 0 && player.burnTickAccum > 0) {
          rounded = 1;
        }
        if (rounded > 0) {
          burnTickDamage = rounded;
        }
        player.burnTickAccum = 0;
        player.burnEventTimer = 0;
      }
    }

    if (player.burnTimer === 0) {
      player.burnDps = 0;
    }
  }

  // DOT de Veneno (ignora i-frames, sem disparar invulnTimer)
  let poisonTickDamage = 0;
  if ((player.poisonTimer || 0) > 0) {
    const stepDt = Math.min(safeDt, player.poisonTimer);
    player.poisonTimer = Math.max(0, player.poisonTimer - safeDt);

    if (player.hp > 0) {
      const rawPoison = (player.poisonDps || 0) * stepDt;
      const wasAlive = player.hp > 0;
      player.hp = Math.max(0, player.hp - rawPoison);

      player.poisonTickAccum = (player.poisonTickAccum || 0) + rawPoison;
      player.poisonEventTimer = (player.poisonEventTimer || 0) + stepDt;

      const diedFromPoison = wasAlive && player.hp <= 0;
      if (diedFromPoison || player.poisonEventTimer >= 0.45 || player.poisonTimer === 0) {
        let rounded = Math.round(player.poisonTickAccum);
        if (diedFromPoison && rounded <= 0 && player.poisonTickAccum > 0) {
          rounded = 1;
        }
        if (rounded > 0) {
          poisonTickDamage = rounded;
        }
        player.poisonTickAccum = 0;
        player.poisonEventTimer = 0;
      }
    }

    if (player.poisonTimer === 0) {
      player.poisonDps = 0;
    }
  }

  if (player.hp > 0 && player.hp < player.maxHp) {
    player.hp = Math.min(
      player.maxHp,
      player.hp + player.derived.regenPerSec * regenMult * safeDt
    );
  }

  if (typeof inputState?.mouseX === 'number' && typeof inputState?.mouseY === 'number') {
    const mdx = inputState.mouseX - player.x;
    const mdy = inputState.mouseY - player.y;
    if (mdx * mdx + mdy * mdy > 0.0001) {
      player.facingAngle = Math.atan2(mdy, mdx);
    }
  }

  const moveX = Number(inputState?.moveX) || 0;
  const moveY = Number(inputState?.moveY) || 0;
  const prevX = player.x;
  const prevY = player.y;

  let startedDash = false;
  if (inputState?.dashPressed && !player.isDashing && player.dashCooldownTimer <= 0) {
    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY) || 1;
      player.dashDirX = moveX / len;
      player.dashDirY = moveY / len;
    } else {
      player.dashDirX = Math.cos(player.facingAngle);
      player.dashDirY = Math.sin(player.facingAngle);
    }

    player.isDashing = true;
    player.dashTimer = player.derived.dashDuration;
    player.dashCooldownTimer = player.derived.dashCooldown;
    player.dashCooldownTotal = player.derived.dashCooldown;
    startedDash = true;
  }

  if (player.isDashing) {
    const dashSpeed = player.derived.dashDistance / Math.max(0.01, player.derived.dashDuration);
    const stepDt = Math.min(safeDt, player.dashTimer);
    player.x += player.dashDirX * dashSpeed * stepDt;
    player.y += player.dashDirY * dashSpeed * stepDt;
    player.dashTimer -= safeDt;
    if (player.dashTimer <= 0) {
      player.isDashing = false;
      player.dashTimer = 0;
    }
  } else if (moveX !== 0 || moveY !== 0) {
    const len = Math.hypot(moveX, moveY) || 1;
    const effectiveMoveSpeed = player.derived.moveSpeed * slowMult;
    player.x += (moveX / len) * effectiveMoveSpeed * safeDt;
    player.y += (moveY / len) * effectiveMoveSpeed * safeDt;
    player.walkCycle += safeDt * (8 + player.stats.speed * 0.6) * slowMult;
  } else {
    player.walkCycle = 0;
  }

  player.x = Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_MAX_X, player.x));
  player.y = Math.max(PLAYABLE_MIN_Y, Math.min(PLAYABLE_MAX_Y, player.y));
  player.vx = safeDt > 0 ? (player.x - prevX) / safeDt : 0;
  player.vy = safeDt > 0 ? (player.y - prevY) / safeDt : 0;

  if (player.isSwinging) {
    player.swingTimer += safeDt;
    player.swingProgress = Math.min(1, player.swingTimer / Math.max(0.01, player.swingDuration));
    if (player.swingTimer >= player.swingDuration) {
      player.isSwinging = false;
      player.swingProgress = 0;
      player.swingTimer = 0;
    }
  }

  let startedSwing = false;
  let swingEvent = null;

  if ((inputState?.attackPressed || inputState?.attackDown) && player.attackCooldownTimer <= 0) {
    player.swingCount += 1;
    player.isSwinging = true;
    player.swingTimer = 0;
    player.swingProgress = 0;
    player.swingDuration = Math.min(
      PLAYER_BASE.attackSwingDuration,
      player.derived.attackCooldown * 0.85
    );
    player.swingAngle = player.facingAngle;
    player.attackCooldownTimer = player.derived.attackCooldown;

    startedSwing = true;
    swingEvent = {
      angle: player.swingAngle,
      range: player.derived.attackRange,
      arcRad: player.derived.attackArcRad,
      damage: player.derived.attackDamage,
      knockback: player.derived.knockbackForce,
      swingIndex: player.swingCount,
    };
  }

  return {
    startedSwing,
    startedDash,
    swingEvent,
    burnTickDamage,
    poisonTickDamage,
  };
}

/**
 * Aplica dano bruto ao jogador respeitando i-frames, fraqueza elemental, debuffs e redução de dano.
 *
 * @param {Object} player
 * @param {number} rawDamage
 * @param {{ element?: string | null, stageNumber?: number, ignoreInvuln?: boolean, triggerInvuln?: boolean, out?: Object | null }} [options={}]
 * @returns {number} dano efetivamente sofrido
 */
export function applyDamageToPlayer(player, rawDamage, options = {}) {
  const {
    element = null,
    stageNumber = 1,
    ignoreInvuln = false,
    triggerInvuln = true,
    out = null,
  } = options || {};

  if (!player || player.hp <= 0 || rawDamage <= 0) return 0;
  if (!ignoreInvuln && (player.isDashing || player.invulnTimer > 0)) return 0;

  const isWeakness = Boolean(
    element && player.weaknessElement && element === player.weaknessElement
  );
  const damageMult = isWeakness ? WEAKNESS_DAMAGE_MULTIPLIER : 1;
  const debuffMult = isWeakness ? WEAKNESS_DEBUFF_MULTIPLIER : 1;

  let scaledDamage = rawDamage * damageMult;
  if (element === 'lightning') {
    const shockBonus = ELEMENTAL_DEBUFFS.lightning.bonusDamageRatio * debuffMult;
    scaledDamage *= 1 + shockBonus;
    player.lightningFlashTimer = Math.max(
      player.lightningFlashTimer || 0,
      ELEMENTAL_DEBUFFS.lightning.flashDuration * debuffMult
    );
  }

  const reduction = Math.min(0.30, Math.max(0, player.derived?.damageReduction ?? 0));
  const actualDamage = Math.max(1, Math.round(scaledDamage * (1 - reduction)));

  player.hp = Math.max(0, player.hp - actualDamage);
  player.hitFlashTimer = 0.16;
  if (triggerInvuln) {
    player.invulnTimer = PLAYER_BASE.hurtInvulnDuration;
  }

  if (element === 'fire') {
    const dps =
      (ELEMENTAL_DEBUFFS.fire.baseDps + stageNumber * ELEMENTAL_DEBUFFS.fire.dpsPerStage) *
      debuffMult;
    player.burnDps = Math.max(player.burnDps || 0, dps);
    player.burnTimer = Math.max(
      player.burnTimer || 0,
      ELEMENTAL_DEBUFFS.fire.duration * debuffMult
    );
  } else if (element === 'ice') {
    const slowRatio = Math.min(0.55, ELEMENTAL_DEBUFFS.ice.slowRatio * debuffMult);
    player.slowFactor = Math.min(player.slowFactor ?? 1, 1 - slowRatio);
    player.slowTimer = Math.max(
      player.slowTimer || 0,
      ELEMENTAL_DEBUFFS.ice.duration * debuffMult
    );
  } else if (element === 'poison') {
    const dps =
      (ELEMENTAL_DEBUFFS.poison.baseDps + stageNumber * ELEMENTAL_DEBUFFS.poison.dpsPerStage) *
      debuffMult;
    player.poisonDps = Math.max(player.poisonDps || 0, dps);
    player.poisonTimer = Math.max(
      player.poisonTimer || 0,
      ELEMENTAL_DEBUFFS.poison.duration * debuffMult
    );
  }

  const meta = {
    actualDamage,
    isWeakness,
    element: element || null,
    appliedDebuff: element || null,
  };
  player.lastDamageMeta = meta;
  if (out && typeof out === 'object') {
    Object.assign(out, meta);
  }

  return actualDamage;
}
