import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  ARENA_PADDING,
  BOSS_CONFIG,
  MONSTER_COLORS,
  MONSTER_PARTS,
  buildMonsterAppearance,
  computeEnemyStatsForLevel,
} from '../config/contract.js';
import { pickTierIndexForProgress } from './levels.js';
import { applyDamageToPlayer } from './player.js';

const PLAYABLE_MIN_X = ARENA_PADDING;
const PLAYABLE_MAX_X = ARENA_WIDTH - ARENA_PADDING;
const PLAYABLE_MIN_Y = ARENA_PADDING + 12;
const PLAYABLE_MAX_Y = ARENA_HEIGHT - ARENA_PADDING;

const TIER_SCALES = [1.0, 1.12, 1.25];

function randomInt(maxExclusive) {
  return Math.floor(Math.random() * maxExclusive);
}

function createEnemyAppearance(tierIndex, isBoss) {
  if (isBoss) {
    return buildMonsterAppearance('dark', {
      bodyIndex: 5,
      armIndex: 4,
      legIndex: 4,
      eyeIndex: 2,
      mouthIndex: 10,
      detailIndex: 5,
    });
  }

  const colorPool =
    tierIndex === 2
      ? ['red', 'dark', 'yellow']
      : tierIndex === 1
        ? ['blue', 'yellow', 'red', 'dark']
        : MONSTER_COLORS;

  const color = colorPool[randomInt(colorPool.length)];
  return buildMonsterAppearance(color, {
    bodyIndex: randomInt(MONSTER_PARTS.bodyVariants.length),
    armIndex: randomInt(MONSTER_PARTS.armVariants.length),
    legIndex: randomInt(MONSTER_PARTS.legVariants.length),
    eyeIndex: randomInt(MONSTER_PARTS.eyes.length),
    mouthIndex: randomInt(MONSTER_PARTS.mouths.length),
    detailIndex: tierIndex === 0 && Math.random() < 0.3 ? -1 : randomInt(MONSTER_PARTS.detailSuffixes.length),
  });
}

function pickPerimeterSpawnPoint() {
  const edge = randomInt(4);
  const margin = 28;
  switch (edge) {
    case 0:
      return {
        x: PLAYABLE_MIN_X + Math.random() * (PLAYABLE_MAX_X - PLAYABLE_MIN_X),
        y: -margin,
      };
    case 1:
      return {
        x: ARENA_WIDTH + margin,
        y: PLAYABLE_MIN_Y + Math.random() * (PLAYABLE_MAX_Y - PLAYABLE_MIN_Y),
      };
    case 2:
      return {
        x: PLAYABLE_MIN_X + Math.random() * (PLAYABLE_MAX_X - PLAYABLE_MIN_X),
        y: ARENA_HEIGHT + margin,
      };
    default:
      return {
        x: -margin,
        y: PLAYABLE_MIN_Y + Math.random() * (PLAYABLE_MAX_Y - PLAYABLE_MIN_Y),
      };
  }
}

function isInsidePlayableBounds(x, y) {
  return x >= PLAYABLE_MIN_X && x <= PLAYABLE_MAX_X && y >= PLAYABLE_MIN_Y && y <= PLAYABLE_MAX_Y;
}

/**
 * Inicializa o estado das ondas de inimigos para uma fase.
 *
 * @param {Object} stageConfig
 * @param {number[]} stageTiers
 */
export function createStageWaveState(stageConfig, stageTiers) {
  return {
    stageIndex: stageConfig.index,
    totalToSpawn: stageConfig.totalEnemies,
    maxSimultaneous: stageConfig.maxSimultaneous,
    hasBoss: Boolean(stageConfig.hasBoss),
    tiers: Array.isArray(stageTiers) && stageTiers.length === 3 ? [...stageTiers] : [1, 6, 11],
    spawnedCount: 0,
    killedCount: 0,
    spawnTimer: 0.2,
    bossSpawned: false,
  };
}

/**
 * Instancia um inimigo (ou o chefe Rei Monstro) conforme o nível global e tier.
 *
 * @param {{ tierIndex?: number, level: number, stageConfig?: Object, isBoss?: boolean, x?: number, y?: number }} params
 */
export function spawnEnemy({ tierIndex = 0, level, stageConfig = null, isBoss = false, x, y }) {
  const safeTier = Math.max(0, Math.min(2, tierIndex | 0));
  const baseStats = computeEnemyStatsForLevel(level);
  const spawnPos =
    typeof x === 'number' && typeof y === 'number' ? { x, y } : pickPerimeterSpawnPoint();

  let hp = baseStats.hp;
  let damage = baseStats.damage;
  let moveSpeed = baseStats.moveSpeed;
  let evilEnergyDrop = baseStats.evilEnergyDrop;
  let scale = TIER_SCALES[safeTier];
  let radius = Math.round(22 * scale);
  let bossState = null;

  if (isBoss) {
    hp = Math.round(baseStats.hp * BOSS_CONFIG.hpMultiplier);
    damage = Math.round(baseStats.damage * BOSS_CONFIG.damageMultiplier);
    evilEnergyDrop = Math.round(baseStats.evilEnergyDrop * BOSS_CONFIG.evilEnergyMultiplier);
    moveSpeed = BOSS_CONFIG.moveSpeed;
    scale = BOSS_CONFIG.scale;
    radius = BOSS_CONFIG.radius;
    bossState = {
      phase: 'chase',
      cooldownTimer: BOSS_CONFIG.slamCooldown,
      windupTimer: 0,
      windupDuration: BOSS_CONFIG.slamWindup,
      slamRadius: BOSS_CONFIG.slamRadius,
      slamDamage: Math.round(damage * BOSS_CONFIG.slamDamageMultiplier),
    };
  }

  return {
    x: spawnPos.x,
    y: spawnPos.y,
    radius,
    scale,
    facingAngle: 0,
    appearance: createEnemyAppearance(safeTier, isBoss),
    walkCycle: Math.random() * Math.PI * 2,
    isSwinging: false,
    swingProgress: 0,
    swingTimer: 0,
    isDashing: false,
    invulnTimer: 0,
    hitFlashTimer: 0,
    burnTimer: 0,
    burnDps: 0,
    slowTimer: 0,
    slowFactor: 1,
    tierIndex: isBoss ? 2 : safeTier,
    isBoss: Boolean(isBoss),
    hp,
    maxHp: hp,
    bossState,
    level: baseStats.level,
    damage,
    moveSpeed,
    evilEnergyDrop,
    attackCooldownTimer: 0.35,
    enteredArena: isInsidePlayableBounds(spawnPos.x, spawnPos.y),
    knockbackVx: 0,
    knockbackVy: 0,
    stageIndex: stageConfig?.index ?? 0,
  };
}

/**
 * Atualiza spawner em ondas, movimentação com separação suave, ataques físicos e chefe da Fase 10.
 *
 * @param {Object} waveState
 * @param {Array<Object>} enemies
 * @param {Object} player
 * @param {Object} stageConfig
 * @param {number} dt
 */
export function updateEnemiesAndWaves(waveState, enemies, player, stageConfig, dt) {
  const safeDt = Math.max(0, dt);
  const killedEnemies = [];
  let totalEvilEnergyGained = 0;

  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i];
    if (!enemy || enemy.hp <= 0) {
      enemies.splice(i, 1);
      if (enemy) {
        killedEnemies.push(enemy);
        totalEvilEnergyGained += enemy.evilEnergyDrop || 0;
        waveState.killedCount += 1;
      }
    }
  }

  let spawnedBoss = false;
  waveState.spawnTimer = Math.max(-0.45, waveState.spawnTimer - safeDt);

  while (
    enemies.length < waveState.maxSimultaneous &&
    waveState.spawnedCount < waveState.totalToSpawn &&
    waveState.spawnTimer <= 0
  ) {
    const isBossSpawn =
      waveState.hasBoss &&
      !waveState.bossSpawned &&
      waveState.spawnedCount === waveState.totalToSpawn - 1;

    let tierIndex;
    let level;

    if (isBossSpawn) {
      tierIndex = 2;
      level = waveState.tiers[2] ?? 100;
      waveState.bossSpawned = true;
      spawnedBoss = true;
    } else {
      const progress =
        waveState.totalToSpawn > 1 ? waveState.spawnedCount / (waveState.totalToSpawn - 1) : 0;
      tierIndex = pickTierIndexForProgress(progress);
      level = waveState.tiers[tierIndex] ?? waveState.tiers[0];
    }

    enemies.push(
      spawnEnemy({
        tierIndex,
        level,
        stageConfig,
        isBoss: isBossSpawn,
      })
    );

    waveState.spawnedCount += 1;
    waveState.spawnTimer += enemies.length < 5 ? 0.22 : 0.45;
  }

  let playerDamageTaken = 0;
  let bossSlamEvent = null;

  for (const enemy of enemies) {
    enemy.attackCooldownTimer = Math.max(0, (enemy.attackCooldownTimer || 0) - safeDt);

    if (enemy.isSwinging) {
      enemy.swingTimer += safeDt;
      enemy.swingProgress = Math.min(1, enemy.swingTimer / 0.22);
      if (enemy.swingTimer >= 0.22) {
        enemy.isSwinging = false;
        enemy.swingProgress = 0;
        enemy.swingTimer = 0;
      }
    }

    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    enemy.facingAngle = Math.atan2(dy, dx);

    let pauseForBossWindup = false;

    if (enemy.isBoss && enemy.bossState) {
      const bs = enemy.bossState;
      if (bs.phase === 'chase') {
        bs.cooldownTimer -= safeDt;
        if (bs.cooldownTimer <= 0 && dist <= bs.slamRadius * 1.15 && enemy.enteredArena) {
          bs.phase = 'windup';
          bs.windupTimer = bs.windupDuration;
          pauseForBossWindup = true;
        }
      } else if (bs.phase === 'windup') {
        pauseForBossWindup = true;
        bs.windupTimer -= safeDt;
        if (bs.windupTimer <= 0) {
          bs.phase = 'slam';
          let slamDealt = 0;
          if (dist <= bs.slamRadius + player.radius) {
            slamDealt = applyDamageToPlayer(player, bs.slamDamage);
            playerDamageTaken += slamDealt;
          }
          bossSlamEvent = {
            x: enemy.x,
            y: enemy.y,
            radius: bs.slamRadius,
            damageDealt: slamDealt,
          };
          enemy.isSwinging = true;
          enemy.swingTimer = 0;
          enemy.swingProgress = 0;
          bs.phase = 'chase';
          bs.cooldownTimer = BOSS_CONFIG.slamCooldown;
        }
      }
    }

    if (!pauseForBossWindup) {
      const slowMult = (enemy.slowTimer || 0) > 0 ? (enemy.slowFactor ?? 0.65) : 1;
      const effectiveSpeed = enemy.moveSpeed * slowMult;
      const stopDist = (enemy.radius + player.radius) * 0.85;

      let vx = 0;
      let vy = 0;

      if (dist > stopDist) {
        vx = (dx / dist) * effectiveSpeed;
        vy = (dy / dist) * effectiveSpeed;
      }

      for (const other of enemies) {
        if (other === enemy) continue;
        const sx = enemy.x - other.x;
        const sy = enemy.y - other.y;
        const sdist = Math.hypot(sx, sy);
        const minSep = (enemy.radius + other.radius) * 0.95;
        if (sdist > 0.001 && sdist < minSep) {
          const push = ((minSep - sdist) / minSep) * 110;
          vx += (sx / sdist) * push;
          vy += (sy / sdist) * push;
        }
      }

      enemy.x += vx * safeDt;
      enemy.y += vy * safeDt;
      enemy.walkCycle += safeDt * (5 + effectiveSpeed * 0.04);
    }

    if (!enemy.enteredArena && isInsidePlayableBounds(enemy.x, enemy.y)) {
      enemy.enteredArena = true;
    }

    if (enemy.enteredArena) {
      enemy.x = Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_MAX_X, enemy.x));
      enemy.y = Math.max(PLAYABLE_MIN_Y, Math.min(PLAYABLE_MAX_Y, enemy.y));
    }

    const canMeleeAttack = !enemy.isBoss || enemy.bossState?.phase === 'chase';
    if (canMeleeAttack && dist <= enemy.radius + player.radius + 6 && enemy.attackCooldownTimer <= 0) {
      const dealt = applyDamageToPlayer(player, enemy.damage);
      playerDamageTaken += dealt;
      enemy.attackCooldownTimer = enemy.isBoss ? 1.0 : 0.95;
      enemy.isSwinging = true;
      enemy.swingTimer = 0;
      enemy.swingProgress = 0;
    }
  }

  const stageCleared =
    waveState.spawnedCount >= waveState.totalToSpawn &&
    waveState.killedCount >= waveState.totalToSpawn &&
    enemies.length === 0;

  return {
    spawnedBoss,
    killedEnemies,
    totalEvilEnergyGained,
    playerDamageTaken,
    bossSlamEvent,
    stageCleared,
  };
}
