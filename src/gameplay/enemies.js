import {
  ARENA_WIDTH,
  ARENA_HEIGHT,
  ARENA_PADDING,
  BOSS_CONFIG,
  ELEMENT_KEYS,
  ENEMY_HIT_RECOIL_DURATION,
  ENEMY_SPAWN_ANIM_DURATION,
  FLANKER_AI_CONFIG,
  MONSTER_COLORS,
  MONSTER_PARTS,
  PUDDLE_CONFIG,
  RANGED_ENEMY_CONFIG,
  TIER3_CHARGE_CONFIG,
  TIER3_ENERGY_BONUS,
  buildMonsterAppearance,
  computeEnemyStatsForLevel,
  getElementalChanceForStage,
  getFlankerChanceForStage,
  getRangedChanceForStage,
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

function clampToPlayableBounds(x, y) {
  return {
    x: Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_MAX_X, x)),
    y: Math.max(PLAYABLE_MIN_Y, Math.min(PLAYABLE_MAX_Y, y)),
  };
}

function getCosToEnemy(player, enemy) {
  const toEnemyX = enemy.x - player.x;
  const toEnemyY = enemy.y - player.y;
  const dist = Math.hypot(toEnemyX, toEnemyY) || 1;
  const facing = player.facingAngle || 0;
  return (Math.cos(facing) * toEnemyX + Math.sin(facing) * toEnemyY) / dist;
}

function isBehindPlayer(player, enemy) {
  return getCosToEnemy(player, enemy) <= FLANKER_AI_CONFIG.rearConeCosThreshold;
}

function createPuddle(x, y, element, stageNumber) {
  const pos = clampToPlayableBounds(x, y);
  return {
    x: pos.x,
    y: pos.y,
    radius: PUDDLE_CONFIG.radius,
    element,
    age: 0,
    duration: PUDDLE_CONFIG.duration,
    tickTimer: 0,
    damage: Math.round(PUDDLE_CONFIG.baseDamagePerTick + stageNumber * PUDDLE_CONFIG.damagePerStage),
  };
}

/**
 * Inicializa o estado das ondas de inimigos para uma fase.
 *
 * @param {Object} stageConfig
 * @param {number[]} stageTiers
 */
export function createStageWaveState(stageConfig, stageTiers) {
  const stageIndex = stageConfig?.index ?? (stageConfig?.id ? stageConfig.id - 1 : 0);
  const stageNumber = stageConfig?.id ?? stageIndex + 1;
  return {
    stageIndex,
    stageNumber,
    totalToSpawn: stageConfig.totalEnemies,
    maxSimultaneous: stageConfig.maxSimultaneous,
    hasBoss: Boolean(stageConfig.hasBoss),
    tiers: Array.isArray(stageTiers) && stageTiers.length === 3 ? [...stageTiers] : [1, 6, 11],
    spawnedCount: 0,
    killedCount: 0,
    spawnTimer: 0.2,
    bossSpawned: false,
    projectiles: [],
    puddles: [],
  };
}

/**
 * Instancia um inimigo (ou o chefe Rei Monstro) conforme o nível global, fase, arquétipo e elemento.
 *
 * @param {{ tierIndex?: number, level: number, stageConfig?: Object, isBoss?: boolean, isRanged?: boolean | null, aiRole?: 'chaser'|'interceptor'|'flanker'|null, element?: string | null, x?: number, y?: number }} params
 */
export function spawnEnemy({
  tierIndex = 0,
  level,
  stageConfig = null,
  isBoss = false,
  isRanged = null,
  aiRole = null,
  element = undefined,
  x,
  y,
}) {
  const safeTier = Math.max(0, Math.min(2, tierIndex | 0));
  const stageIndex = stageConfig?.index ?? (stageConfig?.id ? stageConfig.id - 1 : 0);
  const stageNumber = stageConfig?.id ?? stageIndex + 1;
  const baseStats = computeEnemyStatsForLevel(level, stageNumber);
  const spawnPos =
    typeof x === 'number' && typeof y === 'number' ? { x, y } : pickPerimeterSpawnPoint();

  let hp = baseStats.hp;
  let damage = baseStats.damage;
  let moveSpeed = baseStats.moveSpeed;
  let evilEnergyDrop = baseStats.evilEnergyDrop;
  if (safeTier === 2 && !isBoss) {
    evilEnergyDrop += TIER3_ENERGY_BONUS;
  }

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
      isEnraged: false,
      ringCooldownTimer: BOSS_CONFIG.ringCooldown,
      ringPatternIndex: 0,
    };
  }

  let resolvedElement;
  if (element !== undefined) {
    resolvedElement = element;
  } else if (isBoss) {
    resolvedElement = null;
  } else {
    resolvedElement =
      Math.random() < getElementalChanceForStage(stageIndex)
        ? ELEMENT_KEYS[randomInt(ELEMENT_KEYS.length)]
        : null;
  }

  let archetype;
  if (isBoss) {
    archetype = 'melee';
  } else if (isRanged !== null) {
    archetype = isRanged ? 'ranged' : 'melee';
  } else {
    archetype = Math.random() < getRangedChanceForStage(stageIndex) ? 'ranged' : 'melee';
  }

  const rangedState =
    archetype === 'ranged'
      ? {
          phase: 'move',
          cooldownTimer: 0.9 + Math.random() * 0.8,
          windupTimer: 0,
          windupDuration: RANGED_ENEMY_CONFIG.windupDuration,
          aimAngle: 0,
          strafeSign: Math.random() < 0.5 ? 1 : -1,
        }
      : null;

  const chargeState =
    archetype === 'melee' && safeTier === 2 && !isBoss
      ? {
          phase: 'ready',
          cooldownTimer: 1.8 + Math.random() * 1.4,
          windupTimer: 0,
          windupDuration: TIER3_CHARGE_CONFIG.windupDuration,
          chargeTimer: 0,
          chargeDuration: TIER3_CHARGE_CONFIG.chargeDuration,
          dirX: 1,
          dirY: 0,
          hitPlayerThisCharge: false,
        }
      : null;

  let resolvedAiRole = 'chaser';
  if (archetype === 'melee' && !isBoss) {
    if (aiRole === 'chaser' || aiRole === 'interceptor' || aiRole === 'flanker') {
      resolvedAiRole = aiRole;
    } else if (stageIndex >= FLANKER_AI_CONFIG.minStageIndex) {
      const flankerChance = getFlankerChanceForStage(stageIndex);
      const roll = Math.random();
      if (roll < flankerChance) {
        resolvedAiRole = 'flanker';
      } else if (roll < flankerChance + FLANKER_AI_CONFIG.interceptorChance) {
        resolvedAiRole = 'interceptor';
      }
    }
  }

  const ambushState =
    resolvedAiRole === 'flanker' && archetype === 'melee' && !isBoss
      ? {
          phase: 'ready',
          cooldownTimer: 0.9 + Math.random() * 1.1,
          windupTimer: 0,
          windupDuration: FLANKER_AI_CONFIG.ambushWindup,
          lungeTimer: 0,
          lungeDuration: FLANKER_AI_CONFIG.ambushLungeDuration,
          dirX: 1,
          dirY: 0,
          hitPlayerThisLunge: false,
        }
      : null;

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
    spawnAnimTimer: ENEMY_SPAWN_ANIM_DURATION,
    hitRecoilTimer: 0,
    hitRecoilDirX: 0,
    hitRecoilDirY: 0,
    burnTimer: 0,
    burnDps: 0,
    slowTimer: 0,
    slowFactor: 1,
    tierIndex: isBoss ? 2 : safeTier,
    isBoss: Boolean(isBoss),
    hp,
    maxHp: hp,
    bossState,
    element: resolvedElement,
    archetype,
    aiRole: resolvedAiRole,
    orbitSign: Math.random() < 0.5 ? 1 : -1,
    rangedState,
    chargeState,
    ambushState,
    level: baseStats.level,
    damage,
    moveSpeed,
    evilEnergyDrop,
    attackCooldownTimer: 0.35,
    enteredArena: isInsidePlayableBounds(spawnPos.x, spawnPos.y),
    knockbackVx: 0,
    knockbackVy: 0,
    stageIndex,
    stageNumber,
  };
}

/**
 * Atualiza spawner em ondas, movimentação, ataques melee/ranged, investidas Tier 3, poças, projéteis e chefe.
 *
 * @param {Object} waveState
 * @param {Array<Object>} enemies
 * @param {Object} player
 * @param {Object} stageConfig
 * @param {number} dt
 */
export function updateEnemiesAndWaves(waveState, enemies, player, stageConfig, dt) {
  const safeDt = Math.max(0, dt);
  if (!Array.isArray(waveState.projectiles)) waveState.projectiles = [];
  if (!Array.isArray(waveState.puddles)) waveState.puddles = [];

  const stageIndex =
    waveState.stageIndex ?? stageConfig?.index ?? (stageConfig?.id ? stageConfig.id - 1 : 0);
  const stageNumber = waveState.stageNumber ?? stageConfig?.id ?? stageIndex + 1;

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

        if (stageIndex >= PUDDLE_CONFIG.minStageIndex && enemy.element) {
          waveState.puddles.push(createPuddle(enemy.x, enemy.y, enemy.element, stageNumber));
        }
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
  let bossEnragedEvent = null;
  let bossRingEvent = null;
  const rangedShots = [];
  const tier3Charges = [];
  const weaknessHits = [];
  const debuffEvents = [];
  const ambushHits = [];
  const enemyMeleeSwings = [];

  const applyEnemyDamage = (rawDamage, element, hitX, hitY, triggerInvuln = true) => {
    const out = {};
    const dealt = applyDamageToPlayer(player, rawDamage, {
      element: element ?? null,
      stageNumber,
      triggerInvuln,
      out,
    });
    if (dealt > 0) {
      playerDamageTaken += dealt;
      if (out.isWeakness) {
        weaknessHits.push({
          x: hitX,
          y: hitY,
          damage: dealt,
          element: out.element,
        });
      }
      if (out.appliedDebuff) {
        debuffEvents.push({
          x: hitX,
          y: hitY,
          element: out.appliedDebuff,
          isWeakness: Boolean(out.isWeakness),
        });
      }
    }
    return dealt;
  };

  for (const enemy of enemies) {
    enemy.attackCooldownTimer = Math.max(0, (enemy.attackCooldownTimer || 0) - safeDt);
    enemy.spawnAnimTimer = Math.max(0, (enemy.spawnAnimTimer || 0) - safeDt);
    enemy.hitRecoilTimer = Math.max(0, (enemy.hitRecoilTimer || 0) - safeDt);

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

    const slowMult = (enemy.slowTimer || 0) > 0 ? (enemy.slowFactor ?? 0.65) : 1;
    let effectiveSpeed = enemy.moveSpeed * slowMult;
    let pauseStandardMovement = false;

    if (enemy.isBoss && enemy.bossState) {
      const bs = enemy.bossState;

      if (!bs.isEnraged && enemy.hp <= enemy.maxHp * BOSS_CONFIG.enrageHpThreshold) {
        bs.isEnraged = true;
        enemy.moveSpeed = Math.round(BOSS_CONFIG.moveSpeed * BOSS_CONFIG.enrageSpeedMultiplier);
        effectiveSpeed = enemy.moveSpeed * slowMult;
        bs.cooldownTimer = Math.min(bs.cooldownTimer, BOSS_CONFIG.enrageSlamCooldown);
        bs.ringCooldownTimer = Math.min(bs.ringCooldownTimer ?? BOSS_CONFIG.ringCooldown, 0.8);
        bossEnragedEvent = { x: enemy.x, y: enemy.y };
      }

      if (bs.isEnraged) {
        bs.ringCooldownTimer -= safeDt;
        if (bs.ringCooldownTimer <= 0 && enemy.enteredArena) {
          bs.ringCooldownTimer = BOSS_CONFIG.ringCooldown;
          const count = BOSS_CONFIG.ringProjectileCount;
          const patternIdx = bs.ringPatternIndex || 0;
          const angleOffset = (patternIdx % 2) * (Math.PI / count);
          const shotDamage = Math.max(
            1,
            Math.round(enemy.damage * BOSS_CONFIG.ringProjectileDamageMultiplier)
          );

          for (let i = 0; i < count; i++) {
            const angle = i * ((Math.PI * 2) / count) + angleOffset;
            let shotElement = ELEMENT_KEYS[(i + patternIdx) % ELEMENT_KEYS.length];
            if (player.weaknessElement && i % 4 === 0) {
              shotElement = player.weaknessElement;
            }
            waveState.projectiles.push({
              x: enemy.x,
              y: enemy.y,
              vx: Math.cos(angle) * BOSS_CONFIG.ringProjectileSpeed,
              vy: Math.sin(angle) * BOSS_CONFIG.ringProjectileSpeed,
              speed: BOSS_CONFIG.ringProjectileSpeed,
              radius: BOSS_CONFIG.ringProjectileRadius,
              damage: shotDamage,
              element: shotElement,
              traveled: 0,
              maxRange: BOSS_CONFIG.ringProjectileMaxRange,
              isBossShot: true,
            });
          }

          bs.ringPatternIndex = patternIdx + 1;
          bossRingEvent = { x: enemy.x, y: enemy.y, count };
        }
      }

      if (bs.phase === 'chase') {
        bs.cooldownTimer -= safeDt;
        if (bs.cooldownTimer <= 0 && dist <= bs.slamRadius * 1.15 && enemy.enteredArena) {
          bs.phase = 'windup';
          bs.windupTimer = bs.windupDuration;
          pauseStandardMovement = true;
        }
      } else if (bs.phase === 'windup') {
        pauseStandardMovement = true;
        bs.windupTimer -= safeDt;
        if (bs.windupTimer <= 0) {
          bs.phase = 'slam';
          let slamDealt = 0;
          if (dist <= bs.slamRadius + player.radius) {
            slamDealt = applyEnemyDamage(bs.slamDamage, null, player.x, player.y, true);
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
          bs.cooldownTimer = bs.isEnraged
            ? BOSS_CONFIG.enrageSlamCooldown
            : BOSS_CONFIG.slamCooldown;
        }
      }
    } else if (enemy.archetype === 'ranged' && enemy.rangedState) {
      pauseStandardMovement = true;
      const rs = enemy.rangedState;
      rs.cooldownTimer = Math.max(0, rs.cooldownTimer - safeDt);

      if (rs.phase === 'move') {
        if (
          rs.cooldownTimer <= 0 &&
          enemy.enteredArena &&
          dist <= RANGED_ENEMY_CONFIG.projectileMaxRange
        ) {
          rs.phase = 'windup';
          rs.windupTimer = rs.windupDuration;
          rs.aimAngle = Math.atan2(dy, dx);
          enemy.facingAngle = rs.aimAngle;
        } else {
          let vx = 0;
          let vy = 0;
          if (!enemy.enteredArena || dist > RANGED_ENEMY_CONFIG.preferredMaxDist) {
            vx = (dx / dist) * effectiveSpeed;
            vy = (dy / dist) * effectiveSpeed;
          } else if (dist < RANGED_ENEMY_CONFIG.preferredMinDist) {
            vx = -(dx / dist) * effectiveSpeed * 0.75;
            vy = -(dy / dist) * effectiveSpeed * 0.75;
          } else {
            const strafeSign = rs.strafeSign ?? 1;
            vx = (-dy / dist) * effectiveSpeed * 0.45 * strafeSign;
            vy = (dx / dist) * effectiveSpeed * 0.45 * strafeSign;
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
      } else if (rs.phase === 'windup') {
        if (rs.windupTimer > 0.15) {
          rs.aimAngle = Math.atan2(dy, dx);
        }
        enemy.facingAngle = rs.aimAngle;
        rs.windupTimer -= safeDt;
        if (rs.windupTimer <= 0) {
          const projSpeed = Math.min(
            RANGED_ENEMY_CONFIG.projectileSpeedMax,
            RANGED_ENEMY_CONFIG.projectileSpeedMin + stageIndex * 7
          );
          const spawnX = enemy.x + Math.cos(rs.aimAngle) * (enemy.radius + 6);
          const spawnY = enemy.y + Math.sin(rs.aimAngle) * (enemy.radius + 6);
          const projDamage = Math.max(
            1,
            Math.round(enemy.damage * RANGED_ENEMY_CONFIG.projectileDamageMultiplier)
          );

          waveState.projectiles.push({
            x: spawnX,
            y: spawnY,
            vx: Math.cos(rs.aimAngle) * projSpeed,
            vy: Math.sin(rs.aimAngle) * projSpeed,
            speed: projSpeed,
            radius: RANGED_ENEMY_CONFIG.projectileRadius,
            damage: projDamage,
            element: enemy.element ?? null,
            traveled: 0,
            maxRange: RANGED_ENEMY_CONFIG.projectileMaxRange,
            isBossShot: false,
          });
          rangedShots.push({
            x: spawnX,
            y: spawnY,
            element: enemy.element ?? null,
          });
          enemy.isSwinging = true;
          enemy.swingTimer = 0;
          enemy.swingProgress = 0;
          rs.phase = 'move';
          rs.cooldownTimer = RANGED_ENEMY_CONFIG.cooldown;
        }
      }
    } else {
      if (enemy.chargeState) {
        const cs = enemy.chargeState;
        const ambushBusy =
          enemy.ambushState?.phase === 'windup' || enemy.ambushState?.phase === 'lunging';
        if (cs.phase === 'ready') {
          cs.cooldownTimer = Math.max(0, cs.cooldownTimer - safeDt);
          if (
            !ambushBusy &&
            cs.cooldownTimer <= 0 &&
            enemy.enteredArena &&
            dist >= TIER3_CHARGE_CONFIG.minTriggerDist &&
            dist <= TIER3_CHARGE_CONFIG.maxTriggerDist
          ) {
            cs.phase = 'windup';
            cs.windupTimer = cs.windupDuration;
            cs.dirX = dx / dist;
            cs.dirY = dy / dist;
            cs.hitPlayerThisCharge = false;
            pauseStandardMovement = true;
            enemy.facingAngle = Math.atan2(cs.dirY, cs.dirX);
          }
        } else if (cs.phase === 'windup') {
          pauseStandardMovement = true;
          enemy.facingAngle = Math.atan2(cs.dirY, cs.dirX);
          cs.windupTimer -= safeDt;
          if (cs.windupTimer <= 0) {
            cs.phase = 'charging';
            cs.chargeTimer = cs.chargeDuration;
            tier3Charges.push({ x: enemy.x, y: enemy.y });
          }
        } else if (cs.phase === 'charging') {
          pauseStandardMovement = true;
          enemy.facingAngle = Math.atan2(cs.dirY, cs.dirX);
          const chargeSpeed = effectiveSpeed * TIER3_CHARGE_CONFIG.speedMultiplier;
          enemy.x += cs.dirX * chargeSpeed * safeDt;
          enemy.y += cs.dirY * chargeSpeed * safeDt;
          enemy.walkCycle += safeDt * (8 + chargeSpeed * 0.03);

          const cDist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
          if (!cs.hitPlayerThisCharge && cDist <= enemy.radius + player.radius + 6) {
            const dealt = applyEnemyDamage(enemy.damage, enemy.element, player.x, player.y, true);
            if (dealt > 0) {
              cs.hitPlayerThisCharge = true;
            }
          }

          cs.chargeTimer -= safeDt;
          if (cs.chargeTimer <= 0) {
            cs.phase = 'ready';
            cs.cooldownTimer = TIER3_CHARGE_CONFIG.cooldown;
          }
        }
      }

      if (enemy.ambushState) {
        const as = enemy.ambushState;
        const chargeBusy =
          enemy.chargeState?.phase === 'windup' || enemy.chargeState?.phase === 'charging';

        if (as.phase === 'ready') {
          as.cooldownTimer = Math.max(0, (as.cooldownTimer || 0) - safeDt);
          if (
            !chargeBusy &&
            as.cooldownTimer <= 0 &&
            enemy.enteredArena &&
            dist <= FLANKER_AI_CONFIG.ambushTriggerDist &&
            isBehindPlayer(player, enemy)
          ) {
            as.phase = 'windup';
            as.windupTimer = as.windupDuration ?? FLANKER_AI_CONFIG.ambushWindup;
            as.dirX = dx / dist;
            as.dirY = dy / dist;
            as.hitPlayerThisLunge = false;
            pauseStandardMovement = true;
            enemy.facingAngle = Math.atan2(as.dirY, as.dirX);
          }
        } else if (as.phase === 'windup') {
          pauseStandardMovement = true;
          enemy.facingAngle = Math.atan2(as.dirY, as.dirX);
          as.windupTimer -= safeDt;
          if (as.windupTimer <= 0) {
            as.phase = 'lunging';
            as.lungeTimer = as.lungeDuration ?? FLANKER_AI_CONFIG.ambushLungeDuration;
            enemy.isSwinging = true;
            enemy.swingTimer = 0;
            enemy.swingProgress = 0;
            enemyMeleeSwings.push({
              x: enemy.x,
              y: enemy.y,
              angle: enemy.facingAngle,
              range: Math.round(enemy.radius * 2.1),
              element: enemy.element ?? null,
              tierIndex: enemy.tierIndex,
              isBoss: false,
              isAmbush: true,
            });
          }
        } else if (as.phase === 'lunging') {
          pauseStandardMovement = true;
          enemy.facingAngle = Math.atan2(as.dirY, as.dirX);
          const lungeSpeed = effectiveSpeed * FLANKER_AI_CONFIG.ambushSpeedMultiplier;
          enemy.x += as.dirX * lungeSpeed * safeDt;
          enemy.y += as.dirY * lungeSpeed * safeDt;
          enemy.walkCycle += safeDt * (8 + lungeSpeed * 0.03);

          const lDist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
          if (!as.hitPlayerThisLunge && lDist <= enemy.radius + player.radius + 8) {
            const isBackstab = isBehindPlayer(player, enemy);
            const rawDmg = isBackstab
              ? Math.round(enemy.damage * FLANKER_AI_CONFIG.ambushDamageMultiplier)
              : enemy.damage;
            const dealt = applyEnemyDamage(rawDmg, enemy.element, player.x, player.y, true);
            if (dealt > 0) {
              as.hitPlayerThisLunge = true;
              if (isBackstab) {
                ambushHits.push({
                  x: player.x,
                  y: player.y,
                  damage: dealt,
                  isBackstab: true,
                  enemy,
                });
              }
            }
          }

          as.lungeTimer -= safeDt;
          if (as.lungeTimer <= 0) {
            as.phase = 'ready';
            as.cooldownTimer = FLANKER_AI_CONFIG.ambushCooldown;
            enemy.attackCooldownTimer = Math.max(enemy.attackCooldownTimer || 0, 0.45);
          }
        }
      }
    }

    if (!pauseStandardMovement) {
      const stopDist = (enemy.radius + player.radius) * 0.85;

      let vx = 0;
      let vy = 0;

      if (enemy.aiRole === 'interceptor' && !enemy.isBoss && enemy.archetype === 'melee') {
        const leadTime =
          dist <= stopDist * 1.2
            ? 0
            : Math.max(0.18, Math.min(0.55, dist / Math.max(120, effectiveSpeed * 2.2)));
        const target = clampToPlayableBounds(
          player.x + (player.vx || 0) * leadTime,
          player.y + (player.vy || 0) * leadTime
        );
        const tdx = target.x - enemy.x;
        const tdy = target.y - enemy.y;
        const tdist = Math.hypot(tdx, tdy);
        if (dist > stopDist) {
          if (tdist > 2) {
            vx = (tdx / tdist) * effectiveSpeed;
            vy = (tdy / tdist) * effectiveSpeed;
          } else {
            vx = (dx / dist) * effectiveSpeed;
            vy = (dy / dist) * effectiveSpeed;
          }
        }
      } else if (
        enemy.aiRole === 'flanker' &&
        enemy.ambushState?.phase === 'ready' &&
        enemy.enteredArena &&
        !enemy.isBoss &&
        enemy.archetype === 'melee'
      ) {
        const cosToEnemy = getCosToEnemy(player, enemy);
        if (cosToEnemy > FLANKER_AI_CONFIG.rearConeCosThreshold) {
          const toEnemyX = enemy.x - player.x;
          const toEnemyY = enemy.y - player.y;
          const toEnemyLen = Math.hypot(toEnemyX, toEnemyY) || 1;
          const rx = toEnemyX / toEnemyLen;
          const ry = toEnemyY / toEnemyLen;
          const sign = enemy.orbitSign || 1;
          const tx = -ry * sign;
          const ty = rx * sign;
          const desiredFlankDist = 110;
          const radialError = toEnemyLen - desiredFlankDist;
          const radialPull = Math.max(-0.55, Math.min(0.65, radialError / 90));
          const moveDirX = tx - rx * radialPull;
          const moveDirY = ty - ry * radialPull;
          const moveLen = Math.hypot(moveDirX, moveDirY) || 1;
          vx = (moveDirX / moveLen) * effectiveSpeed;
          vy = (moveDirY / moveLen) * effectiveSpeed;
        } else {
          const facing = player.facingAngle || 0;
          const rearTarget = clampToPlayableBounds(
            player.x + Math.cos(facing + Math.PI) * 55,
            player.y + Math.sin(facing + Math.PI) * 55
          );
          const rearDist = Math.hypot(rearTarget.x - enemy.x, rearTarget.y - enemy.y);
          const useRearPoint = dist > 90 && rearDist > 12;
          const targetX = useRearPoint ? rearTarget.x : player.x;
          const targetY = useRearPoint ? rearTarget.y : player.y;
          const tdx = targetX - enemy.x;
          const tdy = targetY - enemy.y;
          const tdist = Math.hypot(tdx, tdy) || 0.001;
          if (dist > stopDist) {
            vx = (tdx / tdist) * effectiveSpeed;
            vy = (tdy / tdist) * effectiveSpeed;
          }
        }
      } else if (dist > stopDist) {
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
      const clampedX = Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_MAX_X, enemy.x));
      const clampedY = Math.max(PLAYABLE_MIN_Y, Math.min(PLAYABLE_MAX_Y, enemy.y));
      if (enemy.aiRole === 'flanker' && (clampedX !== enemy.x || clampedY !== enemy.y)) {
        enemy.orbitSign = -(enemy.orbitSign || 1);
      }
      enemy.x = clampedX;
      enemy.y = clampedY;
    }

    const canMeleeAttack =
      enemy.archetype !== 'ranged' &&
      (!enemy.isBoss || enemy.bossState?.phase === 'chase') &&
      enemy.chargeState?.phase !== 'windup' &&
      enemy.chargeState?.phase !== 'charging' &&
      enemy.ambushState?.phase !== 'windup' &&
      enemy.ambushState?.phase !== 'lunging';

    const attackDist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    if (canMeleeAttack && attackDist <= enemy.radius + player.radius + 6 && enemy.attackCooldownTimer <= 0) {
      applyEnemyDamage(enemy.damage, enemy.element, player.x, player.y, true);
      enemy.attackCooldownTimer = enemy.isBoss ? 1.0 : 0.95;
      enemy.isSwinging = true;
      enemy.swingTimer = 0;
      enemy.swingProgress = 0;
      enemyMeleeSwings.push({
        x: enemy.x,
        y: enemy.y,
        angle: enemy.facingAngle,
        range: Math.round(enemy.radius * 1.9),
        element: enemy.element ?? null,
        tierIndex: enemy.tierIndex,
        isBoss: Boolean(enemy.isBoss),
        isAmbush: false,
      });
    }
  }

  for (let i = waveState.projectiles.length - 1; i >= 0; i--) {
    const proj = waveState.projectiles[i];
    if (!proj) {
      waveState.projectiles.splice(i, 1);
      continue;
    }

    const stepX = proj.vx * safeDt;
    const stepY = proj.vy * safeDt;
    proj.x += stepX;
    proj.y += stepY;
    proj.traveled += Math.hypot(stepX, stepY);

    if (!player.isDashing) {
      const pDist = Math.hypot(player.x - proj.x, player.y - proj.y);
      if (pDist <= proj.radius + player.radius * 0.78) {
        applyEnemyDamage(proj.damage, proj.element, player.x, player.y, true);
        waveState.projectiles.splice(i, 1);
        continue;
      }
    }

    const outOfArena =
      proj.x < -30 || proj.x > ARENA_WIDTH + 30 || proj.y < -30 || proj.y > ARENA_HEIGHT + 30;
    if (proj.traveled >= proj.maxRange || outOfArena) {
      if (
        proj.traveled >= proj.maxRange &&
        stageIndex >= PUDDLE_CONFIG.minStageIndex &&
        proj.element
      ) {
        waveState.puddles.push(createPuddle(proj.x, proj.y, proj.element, stageNumber));
      }
      waveState.projectiles.splice(i, 1);
    }
  }

  for (let i = waveState.puddles.length - 1; i >= 0; i--) {
    const puddle = waveState.puddles[i];
    if (!puddle) {
      waveState.puddles.splice(i, 1);
      continue;
    }

    puddle.age += safeDt;
    puddle.tickTimer = Math.max(0, (puddle.tickTimer || 0) - safeDt);

    if (puddle.age >= puddle.duration) {
      waveState.puddles.splice(i, 1);
      continue;
    }

    const distToPlayer = Math.hypot(player.x - puddle.x, player.y - puddle.y);
    if (distToPlayer <= puddle.radius + player.radius * 0.5 && puddle.tickTimer <= 0) {
      const dealt = applyEnemyDamage(puddle.damage, puddle.element, player.x, player.y, false);
      if (dealt > 0) {
        puddle.tickTimer = PUDDLE_CONFIG.tickInterval;
      }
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
    projectiles: waveState.projectiles,
    puddles: waveState.puddles,
    rangedShots,
    tier3Charges,
    bossEnragedEvent,
    bossRingEvent,
    weaknessHits,
    debuffEvents,
    ambushHits,
    enemyMeleeSwings,
  };
}
