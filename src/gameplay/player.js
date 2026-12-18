import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  ARENA_PADDING,
  PLAYER_BASE,
  STAT_MIN,
  STAT_MAX,
} from '../config/contract.js';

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

/**
 * Calcula os atributos derivados do jogador a partir de { speed, force, regen } e balas passivas.
 *
 * @param {{ speed: number, force: number, regen: number }} stats
 * @param {Array<string | { id: string }>} [candies=[]]
 */
export function computeDerivedPlayerStats(stats, candies = []) {
  const clean = sanitizeCombatStats(stats);
  const owned = new Set(normalizeCandyIds(candies));

  let maxHp = PLAYER_BASE.maxHp;
  const moveSpeed = PLAYER_BASE.baseMoveSpeed + (clean.speed - 1) * PLAYER_BASE.speedPerLevel;
  const attackDamage = PLAYER_BASE.baseDamage + (clean.force - 1) * PLAYER_BASE.damagePerLevel;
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
    damageReduction = Math.min(0.40, (8 + clean.regen * 2.5) / 100);
  }

  const attackArcRad = (attackArcDeg * Math.PI) / 180;

  return {
    maxHp,
    moveSpeed,
    attackDamage,
    regenPerSec,
    attackCooldown: Math.max(0.14, attackCooldown),
    attackRange,
    attackArcDeg,
    attackArcRad,
    knockbackForce,
    dashDistance,
    dashDuration,
    dashCooldown,
    damageReduction: Math.min(0.40, Math.max(0, damageReduction)),
  };
}

/**
 * Cria a entidade do jogador centralizada na arena.
 *
 * @param {Object} appearance
 * @param {{ speed: number, force: number, regen: number }} stats
 * @param {Array<string | { id: string }>} [candies=[]]
 */
export function createPlayer(appearance, stats, candies = []) {
  const cleanStats = sanitizeCombatStats(stats);
  const candyIds = normalizeCandyIds(candies);
  const derived = computeDerivedPlayerStats(cleanStats, candyIds);

  return {
    x: ARENA_WIDTH / 2,
    y: ARENA_HEIGHT / 2,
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
    burnTimer: 0,
    slowTimer: 0,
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
 * Sincroniza atributos, balas e Vida Máxima do jogador após upgrades ou recompensas.
 *
 * @param {Object} player
 * @param {{ speed: number, force: number, regen: number }} stats
 * @param {Array<string | { id: string }>} candies
 */
export function syncPlayerWithState(player, stats, candies) {
  const oldMaxHp = player.maxHp;
  player.stats = sanitizeCombatStats(stats);
  player.candies = normalizeCandyIds(candies);

  const derived = computeDerivedPlayerStats(player.stats, player.candies);
  player.derived = derived;
  player.maxHp = derived.maxHp;
  player.dashCooldownTotal = derived.dashCooldown;
  player.dashCooldownTimer = Math.min(player.dashCooldownTimer, derived.dashCooldown);

  const hpGain = Math.max(0, derived.maxHp - oldMaxHp);
  player.hp = Math.min(player.maxHp, player.hp + hpGain);

  return player;
}

/**
 * Atualiza movimento, dash, regeneração passiva e disparo do golpe físico em arco.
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

  if (player.hp > 0 && player.hp < player.maxHp) {
    player.hp = Math.min(player.maxHp, player.hp + player.derived.regenPerSec * safeDt);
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
    player.x += (moveX / len) * player.derived.moveSpeed * safeDt;
    player.y += (moveY / len) * player.derived.moveSpeed * safeDt;
    player.walkCycle += safeDt * (8 + player.stats.speed * 0.6);
  } else {
    player.walkCycle = 0;
  }

  player.x = Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_MAX_X, player.x));
  player.y = Math.max(PLAYABLE_MIN_Y, Math.min(PLAYABLE_MAX_Y, player.y));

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
  };
}

/**
 * Aplica dano bruto ao jogador respeitando i-frames do dash/hit e redução de dano.
 *
 * @param {Object} player
 * @param {number} rawDamage
 * @returns {number} dano efetivamente sofrido
 */
export function applyDamageToPlayer(player, rawDamage) {
  if (!player || player.hp <= 0 || rawDamage <= 0) return 0;
  if (player.isDashing || player.invulnTimer > 0) return 0;

  const reduction = Math.min(0.40, Math.max(0, player.derived?.damageReduction ?? 0));
  const actualDamage = Math.max(1, Math.round(rawDamage * (1 - reduction)));

  player.hp = Math.max(0, player.hp - actualDamage);
  player.invulnTimer = PLAYER_BASE.hurtInvulnDuration;
  player.hitFlashTimer = 0.16;

  return actualDamage;
}
