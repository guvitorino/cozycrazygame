import { ARENA_WIDTH, ARENA_HEIGHT, ARENA_PADDING } from '../config/contract.js';

const PLAYABLE_MIN_X = ARENA_PADDING;
const PLAYABLE_MAX_X = ARENA_WIDTH - ARENA_PADDING;
const PLAYABLE_MIN_Y = ARENA_PADDING + 12;
const PLAYABLE_MAX_Y = ARENA_HEIGHT - ARENA_PADDING;

function clampEnemyToArena(enemy) {
  if (!enemy?.enteredArena) return;
  enemy.x = Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_MAX_X, enemy.x));
  enemy.y = Math.max(PLAYABLE_MIN_Y, Math.min(PLAYABLE_MAX_Y, enemy.y));
}

function normalizeAngleDiff(a, b) {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

/**
 * Resolve colisão do golpe físico em arco, knockback e efeitos especiais das balas do Grupo B.
 *
 * @param {Object} player
 * @param {{ angle: number, range: number, arcRad: number, damage: number, knockback: number, swingIndex: number } | null} swingEvent
 * @param {Array<Object>} enemies
 */
export function resolvePlayerMeleeSwing(player, swingEvent, enemies) {
  if (!player || !swingEvent || !Array.isArray(enemies)) {
    return {
      hitCount: 0,
      killedCount: 0,
      quakeTriggered: false,
      healedAmount: 0,
      voltArcs: [],
      hitEvents: [],
    };
  }

  const candies = new Set(player.candies || []);
  const force = player.stats?.force ?? 1;
  const speed = player.stats?.speed ?? 1;
  const regen = player.stats?.regen ?? 1;

  const range = swingEvent.range ?? player.derived.attackRange;
  const arcHalf = (swingEvent.arcRad ?? player.derived.attackArcRad) / 2;
  const swingAngle = swingEvent.angle ?? player.facingAngle;
  const baseDamage = swingEvent.damage ?? player.derived.attackDamage;
  const knockbackForce = swingEvent.knockback ?? player.derived.knockbackForce;
  const swingIndex = swingEvent.swingIndex ?? player.swingCount ?? 1;

  const hitEnemies = [];
  const voltArcs = [];
  const hitEvents = [];
  let killedCount = 0;
  let healedAmount = 0;
  let quakeTriggered = false;

  for (const enemy of enemies) {
    if (!enemy || enemy.hp <= 0) continue;

    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const dist = Math.hypot(dx, dy);
    const enemyRadius = enemy.radius || 22;

    if (dist > range + enemyRadius) continue;

    if (dist > 4) {
      const angleToEnemy = Math.atan2(dy, dx);
      if (normalizeAngleDiff(angleToEnemy, swingAngle) > arcHalf) {
        continue;
      }
    }

    hitEnemies.push(enemy);
    enemy.hp -= baseDamage;
    enemy.hitFlashTimer = 0.14;

    const killed = enemy.hp <= 0;
    if (killed) {
      killedCount += 1;
    }

    const dirX = dist > 0.001 ? dx / dist : Math.cos(swingAngle);
    const dirY = dist > 0.001 ? dy / dist : Math.sin(swingAngle);
    const kbScale = enemy.isBoss ? 0.4 : 1.0;

    enemy.knockbackVx = (enemy.knockbackVx || 0) + dirX * knockbackForce * kbScale;
    enemy.knockbackVy = (enemy.knockbackVy || 0) + dirY * knockbackForce * kbScale;
    clampEnemyToArena(enemy);

    hitEvents.push({
      x: enemy.x,
      y: enemy.y,
      damage: baseDamage,
      killed,
      isVolt: false,
      isQuake: false,
    });
  }

  // Bala Pimenta (candy_ember): queimadura por 3s
  if (candies.has('candy_ember') && hitEnemies.length > 0) {
    const burnDps = 4 + force * 2.2;
    for (const enemy of hitEnemies) {
      if (enemy.hp > 0) {
        enemy.burnDps = burnDps;
        enemy.burnTimer = 3.0;
      }
    }
  }

  // Bala Glacial (candy_frost): lentidão de 35%
  if (candies.has('candy_frost') && hitEnemies.length > 0) {
    const slowDuration = 1.6 + regen * 0.2;
    for (const enemy of hitEnemies) {
      if (enemy.hp > 0) {
        enemy.slowFactor = 0.65;
        enemy.slowTimer = Math.max(enemy.slowTimer || 0, slowDuration);
      }
    }
  }

  // Bala Sanguínea (candy_vamp): drena vida, máximo 3 ativações por golpe
  if (candies.has('candy_vamp') && hitEnemies.length > 0) {
    const triggers = Math.min(3, hitEnemies.length);
    const healTotal = triggers * (1.2 + regen * 0.65);
    const prevHp = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + healTotal);
    healedAmount = player.hp - prevHp;
  }

  // Bala Estática (candy_volt): salta arco elétrico para até 2 inimigos vivos num raio de 185 px
  if (candies.has('candy_volt') && hitEnemies.length > 0) {
    const voltDamage = Math.round(baseDamage * (0.35 + speed * 0.03));
    const hitSet = new Set(hitEnemies);
    const struckByVolt = new Set();

    // Escolhe a origem mais próxima do jogador entre os alvos atingidos
    let origin = hitEnemies[0];
    let bestOriginDist = Math.hypot(origin.x - player.x, origin.y - player.y);
    for (let i = 1; i < hitEnemies.length; i++) {
      const d = Math.hypot(hitEnemies[i].x - player.x, hitEnemies[i].y - player.y);
      if (d < bestOriginDist) {
        bestOriginDist = d;
        origin = hitEnemies[i];
      }
    }

    const candidates = [];
    for (const candidate of enemies) {
      if (!candidate || candidate.hp <= 0 || candidate === origin || struckByVolt.has(candidate)) {
        continue;
      }
      const d = Math.hypot(candidate.x - origin.x, candidate.y - origin.y);
      if (d <= 185) {
        candidates.push({
          enemy: candidate,
          dist: d,
          alreadyPrimary: hitSet.has(candidate),
        });
      }
    }

    candidates.sort((a, b) => {
      if (a.alreadyPrimary !== b.alreadyPrimary) {
        return a.alreadyPrimary ? 1 : -1;
      }
      return a.dist - b.dist;
    });

    const maxChains = Math.min(2, candidates.length);
    for (let i = 0; i < maxChains; i++) {
      const target = candidates[i].enemy;
      struckByVolt.add(target);
      target.hp -= voltDamage;
      target.hitFlashTimer = 0.14;

      const killed = target.hp <= 0;
      if (killed) {
        killedCount += 1;
      }

      voltArcs.push({
        fromX: origin.x,
        fromY: origin.y,
        toX: target.x,
        toY: target.y,
      });

      hitEvents.push({
        x: target.x,
        y: target.y,
        damage: voltDamage,
        killed,
        isVolt: true,
        isQuake: false,
      });
    }
  }

  // Bala Sísmica (candy_quake): a cada 3º golpe físico, onda 360° de 115 px
  if (candies.has('candy_quake') && swingIndex % 3 === 0) {
    quakeTriggered = true;
    const quakeRadius = 115;
    const quakeDamage = Math.round(baseDamage * (0.80 + force * 0.06));
    const quakeKnockback = knockbackForce * 1.55;

    for (const enemy of enemies) {
      if (!enemy || enemy.hp <= 0) continue;

      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const dist = Math.hypot(dx, dy);
      const enemyRadius = enemy.radius || 22;

      if (dist > quakeRadius + enemyRadius) continue;

      enemy.hp -= quakeDamage;
      enemy.hitFlashTimer = 0.16;

      const killed = enemy.hp <= 0;
      if (killed) {
        killedCount += 1;
      }

      const dirX = dist > 0.001 ? dx / dist : Math.cos(swingAngle);
      const dirY = dist > 0.001 ? dy / dist : Math.sin(swingAngle);
      const kbScale = enemy.isBoss ? 0.45 : 1.0;

      enemy.knockbackVx = (enemy.knockbackVx || 0) + dirX * quakeKnockback * kbScale;
      enemy.knockbackVy = (enemy.knockbackVy || 0) + dirY * quakeKnockback * kbScale;
      clampEnemyToArena(enemy);

      hitEvents.push({
        x: enemy.x,
        y: enemy.y,
        damage: quakeDamage,
        killed,
        isVolt: false,
        isQuake: true,
      });
    }
  }

  return {
    hitCount: hitEvents.length,
    killedCount,
    quakeTriggered,
    healedAmount,
    voltArcs,
    hitEvents,
  };
}

/**
 * Atualiza queimadura (DOT), lentidão, flash de acerto e velocidade de knockback dos inimigos.
 *
 * @param {Array<Object>} enemies
 * @param {number} dt
 */
export function updateEnemyStatuses(enemies, dt) {
  const safeDt = Math.max(0, dt);
  const burnDamageEvents = [];
  let burnKills = 0;

  if (!Array.isArray(enemies)) {
    return { burnDamageEvents, burnKills };
  }

  const kbDecay = Math.exp(-10 * safeDt);

  for (const enemy of enemies) {
    if (!enemy) continue;

    enemy.hitFlashTimer = Math.max(0, (enemy.hitFlashTimer || 0) - safeDt);

    if ((enemy.slowTimer || 0) > 0) {
      enemy.slowTimer = Math.max(0, enemy.slowTimer - safeDt);
      if (enemy.slowTimer === 0) {
        enemy.slowFactor = 1;
      }
    }

    if (enemy.knockbackVx || enemy.knockbackVy) {
      enemy.x += (enemy.knockbackVx || 0) * safeDt;
      enemy.y += (enemy.knockbackVy || 0) * safeDt;
      enemy.knockbackVx = (enemy.knockbackVx || 0) * kbDecay;
      enemy.knockbackVy = (enemy.knockbackVy || 0) * kbDecay;

      if (Math.hypot(enemy.knockbackVx, enemy.knockbackVy) < 5) {
        enemy.knockbackVx = 0;
        enemy.knockbackVy = 0;
      }

      clampEnemyToArena(enemy);
    }

    if ((enemy.burnTimer || 0) > 0 && enemy.hp > 0) {
      const tickDt = Math.min(safeDt, enemy.burnTimer);
      enemy.burnTimer = Math.max(0, enemy.burnTimer - safeDt);

      const rawBurn = (enemy.burnDps || 0) * tickDt;
      const wasAlive = enemy.hp > 0;
      enemy.hp -= rawBurn;

      enemy.burnEventAccum = (enemy.burnEventAccum || 0) + rawBurn;
      enemy.burnEventTimer = (enemy.burnEventTimer || 0) + tickDt;

      const diedFromBurn = wasAlive && enemy.hp <= 0;
      if (diedFromBurn) {
        burnKills += 1;
      }

      if (diedFromBurn || enemy.burnEventTimer >= 0.45 || enemy.burnTimer === 0) {
        const rounded = Math.round(enemy.burnEventAccum);
        if (rounded > 0) {
          burnDamageEvents.push({
            x: enemy.x,
            y: enemy.y,
            damage: rounded,
          });
        }
        enemy.burnEventAccum = 0;
        enemy.burnEventTimer = 0;
      }
    }
  }

  return {
    burnDamageEvents,
    burnKills,
  };
}
