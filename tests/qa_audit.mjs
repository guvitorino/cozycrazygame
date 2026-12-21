import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  ARENA_DEBUG,
  ARENA_HEIGHT,
  ARENA_PADDING,
  ARENA_WIDTH,
  AUDIO_PATHS,
  BOSS_CONFIG,
  ELEMENT_KEYS,
  ELEMENT_METADATA,
  ELEMENTAL_DEBUFFS,
  ENEMY_HIT_RECOIL_DURATION,
  ENEMY_SPAWN_ANIM_DURATION,
  FLANKER_AI_CONFIG,
  PLAYER_BASE,
  PUDDLE_CONFIG,
  RANGED_ENEMY_CONFIG,
  SSJ_MAX_LEVEL,
  SSJ_ORB_CONFIG,
  SSJ_TIERS,
  SSJ_UPGRADE_INFLATION_RATE,
  STAGE_BASE_ENERGY_DROP,
  STAT_KEYS,
  STAT_MAX,
  STAT_METADATA,
  STAT_MIN,
  STORAGE_KEY,
  TIER3_CHARGE_CONFIG,
  TIER3_ENERGY_BONUS,
  TRANSITION_DURATION,
  UPGRADE_COSTS,
  WEAKNESS_DAMAGE_MULTIPLIER,
  WEAKNESS_DEBUFF_MULTIPLIER,
  buildMonsterAppearance,
  computeEnemyStatsForLevel,
  getAllMonsterPartPaths,
  getElementalChanceForStage,
  getFlankerChanceForStage,
  getRangedChanceForStage,
  getSsjOrbCost,
  getUpgradeCost,
  getUpgradeInflationMultiplier,
} from '../src/config/contract.js';
import { STAGES } from '../src/config/stages.js';
import {
  CANDIES,
  CANDY_MAP,
  drawRandomAvailableCandy,
  getCandyById,
} from '../src/config/candies.js';
import { generateStageLevels, pickTierIndexForProgress } from '../src/gameplay/levels.js';
import {
  applyDamageToPlayer,
  computeDerivedPlayerStats,
  createPlayer,
  syncPlayerWithState,
  updatePlayer,
} from '../src/gameplay/player.js';
import { resolvePlayerMeleeSwing, updateEnemyStatuses } from '../src/gameplay/combat.js';
import {
  createStageWaveState,
  spawnEnemy,
  updateEnemiesAndWaves,
} from '../src/gameplay/enemies.js';
import { drawMonster } from '../src/render/monsterRenderer.js';
import { createEffectsManager } from '../src/render/effectsRenderer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

const results = [];

function recordCheck(name, details) {
  results.push({ name, status: 'PASS', details });
  console.log(`[PASS] ${name} — ${details}`);
}

async function listFilesRecursive(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(full)));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

// ---------------------------------------------------------------------------
// 1. Auditoria de Sorte (luck)
// ---------------------------------------------------------------------------
async function auditLuckIsolation() {
  const targetFiles = [
    'src/gameplay/combat.js',
    'src/gameplay/player.js',
    'src/gameplay/enemies.js',
    'src/gameplay/levels.js',
    'src/config/candies.js',
  ];

  const violations = [];
  for (const rel of targetFiles) {
    const full = path.join(ROOT_DIR, rel);
    const content = await fs.readFile(full, 'utf8');
    const matches = content.match(/luck|sorte/gi);
    if (matches && matches.length > 0) {
      violations.push({ file: rel, matches });
    }
  }

  assert.equal(
    violations.length,
    0,
    `Referências proibidas a luck/sorte encontradas: ${JSON.stringify(violations)}`
  );

  // Verifica equivalência comportamental estrita entre luck=1 e luck=10 (incluindo SSJ 0..5)
  const appearance = buildMonsterAppearance('red');
  const allCandyIds = CANDIES.map((c) => c.id);
  for (let ssj = 0; ssj <= SSJ_MAX_LEVEL; ssj += 1) {
    const derived1 = computeDerivedPlayerStats({ speed: 4, force: 5, regen: 6, luck: 1 }, allCandyIds, ssj);
    const derived10 = computeDerivedPlayerStats({ speed: 4, force: 5, regen: 6, luck: 10 }, allCandyIds, ssj);
    assert.deepEqual(derived1, derived10, `luck=1 vs luck=10 alterou atributos derivados (ssj=${ssj})`);

    const p1 = createPlayer(appearance, { speed: 4, force: 5, regen: 6, luck: 1 }, allCandyIds, { ssjLevel: ssj });
    const p10 = createPlayer(appearance, { speed: 4, force: 5, regen: 6, luck: 10 }, allCandyIds, { ssjLevel: ssj });
    assert.equal('luck' in p1.stats, false, 'player.stats não deve conter luck');
    assert.deepEqual(p1.derived, p10.derived, `createPlayer divergiu para luck=1 vs luck=10 (ssj=${ssj})`);

    syncPlayerWithState(p1, { speed: 5, force: 6, regen: 7, luck: 1 }, allCandyIds, { ssjLevel: ssj });
    syncPlayerWithState(p10, { speed: 5, force: 6, regen: 7, luck: 10 }, allCandyIds, { ssjLevel: ssj });
    assert.equal('luck' in p1.stats, false, 'syncPlayerWithState não deve inserir luck em player.stats');
    assert.deepEqual(p1.derived, p10.derived, `syncPlayerWithState divergiu para luck=1 vs luck=10 (ssj=${ssj})`);
  }

  // Garante que contrato de SSJ, inflação e transições não referencia luck/sorte
  assert.equal(/luck|sorte/i.test(getSsjOrbCost.toString()), false, 'getSsjOrbCost não deve referenciar luck');
  assert.equal(
    /luck|sorte/i.test(getUpgradeInflationMultiplier.toString()),
    false,
    'getUpgradeInflationMultiplier não deve referenciar luck'
  );
  assert.equal(/luck|sorte/i.test(getUpgradeCost.toString()), false, 'getUpgradeCost não deve referenciar luck');
  assert.equal(/luck|sorte/i.test(JSON.stringify(SSJ_TIERS)), false, 'SSJ_TIERS não deve referenciar luck');
  assert.equal(/luck|sorte/i.test(JSON.stringify(SSJ_ORB_CONFIG)), false, 'SSJ_ORB_CONFIG não deve referenciar luck');
  assert.equal(SSJ_MAX_LEVEL, 5);
  assert.equal(TRANSITION_DURATION, 3.0);
  assert.equal(SSJ_ORB_CONFIG.minStageId, 3);
  assert.equal(SSJ_ORB_CONFIG.minStageIndex, 2);
  assert.equal(SSJ_ORB_CONFIG.duration, 20);
  assert.equal(SSJ_ORB_CONFIG.interactRadius, 76);
  assert.equal(SSJ_ORB_CONFIG.orbRadius, 20);
  assert.equal(SSJ_ORB_CONFIG.maxSpawnsPerStage, 2);

  const expectedSsjTiers = {
    1: { id: 'ssj1', damageMult: 1.15, speedMult: 1.10, attackCooldownMult: 0.88, rangeMult: 1.10, arcMult: 1.10 },
    2: { id: 'ssj2', damageMult: 1.28, speedMult: 1.16, attackCooldownMult: 0.80, rangeMult: 1.18, arcMult: 1.18 },
    3: { id: 'ssj3', damageMult: 1.44, speedMult: 1.22, attackCooldownMult: 0.72, rangeMult: 1.26, arcMult: 1.26 },
    4: { id: 'ssj4', damageMult: 1.62, speedMult: 1.28, attackCooldownMult: 0.64, rangeMult: 1.34, arcMult: 1.34 },
    5: { id: 'ssj_god', damageMult: 1.80, speedMult: 1.35, attackCooldownMult: 0.55, rangeMult: 1.42, arcMult: 1.42 },
  };
  for (const [lvlStr, exp] of Object.entries(expectedSsjTiers)) {
    const tier = SSJ_TIERS[Number(lvlStr)];
    assert.ok(tier, `SSJ_TIERS[${lvlStr}] ausente`);
    for (const [k, v] of Object.entries(exp)) {
      assert.equal(tier[k], v, `SSJ_TIERS[${lvlStr}].${k} incorreto`);
    }
  }
  for (let sIdx = 0; sIdx < 10; sIdx += 1) {
    for (let lvl = 1; lvl <= 5; lvl += 1) {
      assert.equal(
        getSsjOrbCost(sIdx, lvl),
        Math.round((75 + sIdx * 22) * (1 + (lvl - 1) * 0.25)),
        `getSsjOrbCost(${sIdx}, ${lvl}) incorreto`
      );
    }
  }

  for (const elem of ELEMENT_KEYS) {
    for (const weakness of [null, elem]) {
      const p1 = createPlayer(appearance, { speed: 3, force: 3, regen: 3, luck: 1 }, ['candy_shell'], {
        weaknessElement: weakness,
      });
      const p10 = createPlayer(appearance, { speed: 3, force: 3, regen: 3, luck: 10 }, ['candy_shell'], {
        weaknessElement: weakness,
      });
      const out1 = {};
      const out10 = {};
      const d1 = applyDamageToPlayer(p1, 20, { element: elem, stageNumber: 5, out: out1 });
      const d10 = applyDamageToPlayer(p10, 20, { element: elem, stageNumber: 5, out: out10 });
      assert.equal(d1, d10, `luck alterou dano elemental (${elem})`);
      assert.deepEqual(out1, out10, `luck alterou metadados elementais (${elem})`);
      assert.equal(p1.burnTimer, p10.burnTimer);
      assert.equal(p1.slowTimer, p10.slowTimer);
      assert.equal(p1.poisonTimer, p10.poisonTimer);
      assert.equal(p1.lightningFlashTimer, p10.lightningFlashTimer);
    }
  }

  recordCheck(
    '1. Auditoria de Sorte (luck)',
    `0 ocorrências de luck/sorte nos ${targetFiles.length} módulos protegidos; luck=1 vs luck=10 idêntico em derivados (SSJ 0..5), dano/debuffs elementais e contrato SSJ/transições OK`
  );
}

// ---------------------------------------------------------------------------
// 2. Auditoria de Níveis (levels.js)
// ---------------------------------------------------------------------------
function auditLevels() {
  const RUN_COUNT = 100;
  let minStage1Base = Infinity;
  let maxStage1Base = -Infinity;
  let maxTierSeen = 0;

  for (let run = 0; run < RUN_COUNT; run += 1) {
    let prevBase = null;
    for (let stageIndex = 0; stageIndex < 10; stageIndex += 1) {
      const { baseLevel, tiers } = generateStageLevels(stageIndex, prevBase);
      assert.equal(Array.isArray(tiers), true, 'tiers deve ser um array');
      assert.equal(tiers.length, 3, 'cada fase deve ter exatamente 3 tiers');

      const [t1, t2, t3] = tiers;
      assert.equal(Number.isInteger(baseLevel), true, 'baseLevel deve ser inteiro');
      assert.equal(
        tiers.every((t) => Number.isInteger(t)),
        true,
        `todos os tiers devem ser inteiros: ${JSON.stringify(tiers)}`
      );

      if (stageIndex === 0) {
        assert.ok(baseLevel >= 1 && baseLevel <= 20, `Fase 1 baseLevel fora de [1, 20]: ${baseLevel}`);
        minStage1Base = Math.min(minStage1Base, baseLevel);
        maxStage1Base = Math.max(maxStage1Base, baseLevel);
      } else {
        assert.ok(
          t1 >= prevBase,
          `Run ${run} Fase ${stageIndex + 1}: t1 (${t1}) < prevBase (${prevBase})`
        );
      }

      assert.equal(t1, baseLevel, `t1 (${t1}) deve ser igual a baseLevel (${baseLevel})`);
      assert.ok(t1 < t2 && t2 < t3, `Tiers devem ser estritamente distintos e crescentes: ${tiers}`);
      assert.ok(t1 >= 1 && t3 <= 100, `Tiers fora do intervalo 1..100: ${tiers}`);

      maxTierSeen = Math.max(maxTierSeen, t3);
      prevBase = baseLevel;
    }
  }

  // Test deterministic edge bounds for Stage 1 rng=0 and rng=0.999999
  const lowRun = generateStageLevels(0, null, () => 0);
  const highRun = generateStageLevels(0, null, () => 0.999999);
  assert.equal(lowRun.baseLevel, 1);
  assert.equal(highRun.baseLevel, 20);

  let prevEdge = highRun.baseLevel;
  for (let s = 1; s < 10; s += 1) {
    const res = generateStageLevels(s, prevEdge, () => 0.999999);
    assert.ok(res.tiers[0] >= prevEdge);
    assert.ok(res.tiers[0] < res.tiers[1] && res.tiers[1] < res.tiers[2]);
    assert.ok(res.tiers[2] <= 100);
    prevEdge = res.baseLevel;
  }

  for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    const idx = pickTierIndexForProgress(p, () => 0.5);
    assert.ok(idx === 0 || idx === 1 || idx === 2);
  }

  // v2: Escala de HP e status dos inimigos por nível e fase
  for (let stageNumber = 1; stageNumber <= 10; stageNumber += 1) {
    for (const lvl of [1, 15, 50, 100]) {
      const stats = computeEnemyStatsForLevel(lvl, stageNumber);
      const expectedHp = Math.round((18 + lvl * 2.4) * (1 + 0.10 * stageNumber));
      assert.equal(
        stats.hp,
        expectedHp,
        `HP incorreto para L=${lvl}, Fase=${stageNumber}: esperado ${expectedHp}, obtido ${stats.hp}`
      );
      assert.equal(stats.evilEnergyDrop, STAGE_BASE_ENERGY_DROP[stageNumber - 1]);
    }
  }
  assert.deepEqual(
    computeEnemyStatsForLevel(25),
    computeEnemyStatsForLevel(25, 1),
    'computeEnemyStatsForLevel(L) com 1 argumento deve manter default stageNumber=1'
  );

  // v2: Decaimento estrito de Energia Maligna por fase + bônus Tier 3 + Chefe
  assert.deepEqual(STAGE_BASE_ENERGY_DROP, [15, 13, 11, 9, 7, 6, 5, 4, 3, 2]);
  assert.equal(TIER3_ENERGY_BONUS, 1);

  const s1t1 = spawnEnemy({ tierIndex: 0, level: 10, stageConfig: STAGES[0], isRanged: false, element: null });
  const s1t3 = spawnEnemy({ tierIndex: 2, level: 20, stageConfig: STAGES[0], isRanged: false, element: null });
  const s10boss = spawnEnemy({ tierIndex: 2, level: 100, stageConfig: STAGES[9], isBoss: true });
  assert.equal(s1t1.evilEnergyDrop, 15);
  assert.equal(s1t3.evilEnergyDrop, 16);
  assert.equal(s10boss.evilEnergyDrop, 10);

  // Simulação determinística do acumulado de energia nas Fases 1..9 (meta ~3.400..3.800)
  let seed = 1337;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let cumulativeEnergy1to9 = 0;
  for (let stageIdx = 0; stageIdx < 9; stageIdx += 1) {
    const total = STAGES[stageIdx].totalEnemies;
    const baseDrop = STAGE_BASE_ENERGY_DROP[stageIdx];
    for (let i = 0; i < total; i += 1) {
      const progress = total > 1 ? i / (total - 1) : 0;
      const tier = pickTierIndexForProgress(progress, detRng);
      cumulativeEnergy1to9 += baseDrop + (tier === 2 ? TIER3_ENERGY_BONUS : 0);
    }
  }
  assert.ok(
    cumulativeEnergy1to9 >= 3400 && cumulativeEnergy1to9 <= 3800,
    `Energia acumulada Fases 1–9 fora da faixa [3400, 3800]: ${cumulativeEnergy1to9}`
  );

  recordCheck(
    '2. Auditoria de Níveis e Economia v2 (levels.js / contract.js)',
    `100 runs x 10 fases OK (Fase 1 [${minStage1Base}, ${maxStage1Base}], teto ${maxTierSeen}/100); HP +10%/fase OK; Energia Fases 1–9 = ${cumulativeEnergy1to9}`
  );
}

// ---------------------------------------------------------------------------
// 3. Auditoria das 10 Balas (candies.js, player.js, combat.js)
// ---------------------------------------------------------------------------
function auditCandiesAndScaling() {
  const expectedIds = [
    'candy_titan',
    'candy_swift',
    'candy_reach',
    'candy_phantom',
    'candy_shell',
    'candy_ember',
    'candy_volt',
    'candy_vamp',
    'candy_quake',
    'candy_frost',
  ];

  assert.equal(CANDIES.length, 10, 'Devem existir exatamente 10 balas');
  const actualIds = CANDIES.map((c) => c.id);
  assert.equal(new Set(actualIds).size, 10, 'IDs das balas devem ser únicos');
  for (const id of expectedIds) {
    assert.ok(CANDY_MAP[id], `Bala ausente em CANDY_MAP: ${id}`);
    assert.equal(getCandyById(id)?.id, id);
  }

  const expectedWeaknessByCandy = {
    candy_titan: 'lightning',
    candy_swift: 'ice',
    candy_reach: 'fire',
    candy_phantom: 'lightning',
    candy_shell: 'poison',
    candy_ember: 'ice',
    candy_volt: 'poison',
    candy_vamp: 'fire',
    candy_quake: 'poison',
    candy_frost: 'fire',
  };
  for (const [id, expectedElem] of Object.entries(expectedWeaknessByCandy)) {
    assert.equal(
      getCandyById(id)?.weaknessElement,
      expectedElem,
      `Fraqueza incorreta para ${id}`
    );
  }

  assert.equal(PLAYER_BASE.baseRegen, 0.4);
  assert.equal(PLAYER_BASE.regenPerLevel, 0.55);
  assert.ok(
    Math.abs(computeDerivedPlayerStats({ speed: 1, force: 1, regen: 10 }, []).regenPerSec - 5.35) < 1e-9
  );

  // 100 runs sorteando 10 balas sequenciais sem duplicação
  for (let run = 0; run < 100; run += 1) {
    const owned = [];
    for (let draw = 0; draw < 10; draw += 1) {
      const picked = drawRandomAvailableCandy(owned);
      assert.ok(picked, `Sorteio ${draw + 1} retornou null antes da 10ª bala`);
      assert.equal(owned.includes(picked.id), false, `Bala duplicada sorteada: ${picked.id}`);
      owned.push(picked.id);
    }
    assert.equal(new Set(owned).size, 10);
    assert.equal(drawRandomAvailableCandy(owned), null, '11º sorteio deve retornar null');
  }

  const appearance = buildMonsterAppearance('red');

  // Helper: garante que luck=1 vs luck=10 é idêntico
  function assertLuckInvariant(statsBase, candies) {
    const d1 = computeDerivedPlayerStats({ ...statsBase, luck: 1 }, candies);
    const d10 = computeDerivedPlayerStats({ ...statsBase, luck: 10 }, candies);
    assert.deepEqual(d1, d10, `Derivados divergiram com luck=1 vs luck=10 para ${candies.join(',')}`);

    const p1 = createPlayer(appearance, { ...statsBase, luck: 1 }, candies);
    const p10 = createPlayer(appearance, { ...statsBase, luck: 10 }, candies);
    assert.equal('luck' in p1.stats, false, 'player.stats não deve conter luck');
    assert.deepEqual(p1.derived, p10.derived);
  }

  // --- Grupo A: 5 passivas ---
  // 1) candy_titan (force)
  const titanLow = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 1 }, ['candy_titan']);
  const titanHigh = computeDerivedPlayerStats({ speed: 1, force: 6, regen: 1 }, ['candy_titan']);
  assert.equal(titanLow.maxHp, PLAYER_BASE.maxHp + 25 + 1 * 8);
  assert.equal(titanHigh.maxHp, PLAYER_BASE.maxHp + 25 + 6 * 8);
  assert.ok(titanHigh.maxHp > titanLow.maxHp, 'candy_titan deve escalar HP com force');
  assert.ok(Math.abs(titanLow.knockbackForce - PLAYER_BASE.baseKnockback * 1.15) < 1e-6);
  const titanPlayer = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, []);
  titanPlayer.hp = 80;
  syncPlayerWithState(titanPlayer, { speed: 1, force: 3, regen: 1 }, ['candy_titan']);
  assert.equal(titanPlayer.maxHp, PLAYER_BASE.maxHp + 25 + 24);
  assert.equal(titanPlayer.hp, 80 + 25 + 24, 'candy_titan deve curar a diferença de HP máximo');
  assertLuckInvariant({ speed: 2, force: 5, regen: 2 }, ['candy_titan']);

  // 2) candy_swift (speed)
  const swiftLow = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 1 }, ['candy_swift']);
  const swiftHigh = computeDerivedPlayerStats({ speed: 8, force: 1, regen: 1 }, ['candy_swift']);
  assert.ok(swiftLow.attackCooldown < PLAYER_BASE.attackCooldown);
  assert.ok(swiftHigh.attackCooldown < swiftLow.attackCooldown, 'candy_swift deve escalar com speed');
  assertLuckInvariant({ speed: 7, force: 2, regen: 1 }, ['candy_swift']);

  // 3) candy_reach (force)
  const reachLow = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 1 }, ['candy_reach']);
  const reachHigh = computeDerivedPlayerStats({ speed: 1, force: 7, regen: 1 }, ['candy_reach']);
  assert.equal(reachLow.attackRange, PLAYER_BASE.attackRange + 16 + 3);
  assert.equal(reachHigh.attackRange, PLAYER_BASE.attackRange + 16 + 21);
  assert.equal(reachLow.attackArcDeg, PLAYER_BASE.attackArcDeg + 25);
  assertLuckInvariant({ speed: 1, force: 7, regen: 1 }, ['candy_reach']);

  // 4) candy_phantom (speed)
  const phantomLow = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 1 }, ['candy_phantom']);
  const phantomHigh = computeDerivedPlayerStats({ speed: 8, force: 1, regen: 1 }, ['candy_phantom']);
  assert.ok(Math.abs(phantomLow.dashDistance - PLAYER_BASE.dashDistance * 1.25) < 1e-6);
  assert.ok(phantomLow.dashCooldown < PLAYER_BASE.dashCooldown);
  assert.ok(phantomHigh.dashCooldown < phantomLow.dashCooldown, 'candy_phantom deve escalar com speed');
  assertLuckInvariant({ speed: 8, force: 1, regen: 1 }, ['candy_phantom']);

  // 5) candy_shell (regen, teto 30%)
  const shellLow = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 1 }, ['candy_shell']);
  const shellHigh = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 9 }, ['candy_shell']);
  const shellMax = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 10 }, ['candy_shell']);
  assert.ok(Math.abs(shellLow.damageReduction - 0.082) < 1e-9);
  assert.ok(Math.abs(shellHigh.damageReduction - 0.258) < 1e-9);
  assert.ok(Math.abs(shellMax.damageReduction - 0.28) < 1e-9 && shellMax.damageReduction <= 0.30);
  const shellPlayer = createPlayer(appearance, { speed: 1, force: 1, regen: 9 }, ['candy_shell']);
  const dealt = applyDamageToPlayer(shellPlayer, 100);
  assert.equal(dealt, Math.round(100 * (1 - shellHigh.damageReduction)));
  assertLuckInvariant({ speed: 1, force: 1, regen: 9 }, ['candy_shell']);

  // --- Grupo B: 5 efeitos on-hit ---
  const makeTestEnemy = (x, y, hp = 500) => {
    const e = spawnEnemy({ tierIndex: 0, level: 10, x, y });
    e.hp = hp;
    e.maxHp = hp;
    return e;
  };

  // 6) candy_ember (force)
  const emberP1 = createPlayer(appearance, { speed: 1, force: 2, regen: 1, luck: 1 }, ['candy_ember']);
  const emberP10 = createPlayer(appearance, { speed: 1, force: 2, regen: 1, luck: 10 }, ['candy_ember']);
  const emberPForce = createPlayer(appearance, { speed: 1, force: 8, regen: 1 }, ['candy_ember']);
  const eEmber1 = makeTestEnemy(emberP1.x + 40, emberP1.y);
  const eEmber10 = makeTestEnemy(emberP10.x + 40, emberP10.y);
  const eEmberF = makeTestEnemy(emberPForce.x + 40, emberPForce.y);
  const swingSpec = { angle: 0, range: 74, arcRad: Math.PI, damage: 20, knockback: 100, swingIndex: 1 };
  resolvePlayerMeleeSwing(emberP1, swingSpec, [eEmber1]);
  resolvePlayerMeleeSwing(emberP10, swingSpec, [eEmber10]);
  resolvePlayerMeleeSwing(emberPForce, swingSpec, [eEmberF]);
  assert.equal(eEmber1.burnDps, 4 + 2 * 2.2);
  assert.equal(eEmber1.burnDps, eEmber10.burnDps);
  assert.equal(eEmberF.burnDps, 4 + 8 * 2.2);
  assert.ok(eEmberF.burnDps > eEmber1.burnDps);
  const hpBeforeBurn = eEmberF.hp;
  const statusRes = updateEnemyStatuses([eEmberF], 0.5);
  assert.ok(eEmberF.hp < hpBeforeBurn && statusRes.burnDamageEvents.length > 0);

  // 7) candy_volt (speed)
  const voltP1 = createPlayer(appearance, { speed: 2, force: 1, regen: 1, luck: 1 }, ['candy_volt']);
  const voltP10 = createPlayer(appearance, { speed: 2, force: 1, regen: 1, luck: 10 }, ['candy_volt']);
  const voltPSpeed = createPlayer(appearance, { speed: 9, force: 1, regen: 1 }, ['candy_volt']);
  const runVolt = (pl) => {
    const primary = makeTestEnemy(pl.x + 45, pl.y, 400);
    const chain1 = makeTestEnemy(pl.x - 90, pl.y, 400);
    const chain2 = makeTestEnemy(pl.x - 80, pl.y + 60, 400);
    const out = resolvePlayerMeleeSwing(pl, { ...swingSpec, damage: 40 }, [primary, chain1, chain2]);
    return { out, chain1Hp: chain1.hp, chain2Hp: chain2.hp };
  };
  const v1 = runVolt(voltP1);
  const v10 = runVolt(voltP10);
  const vFast = runVolt(voltPSpeed);
  assert.equal(v1.out.voltArcs.length, 2);
  assert.equal(v1.chain1Hp, v10.chain1Hp);
  assert.ok(vFast.chain1Hp < v1.chain1Hp, 'candy_volt deve escalar dano com speed');

  // 8) candy_vamp (regen)
  const vampP1 = createPlayer(appearance, { speed: 1, force: 1, regen: 2, luck: 1 }, ['candy_vamp']);
  const vampP10 = createPlayer(appearance, { speed: 1, force: 1, regen: 2, luck: 10 }, ['candy_vamp']);
  const vampPRegen = createPlayer(appearance, { speed: 1, force: 1, regen: 9 }, ['candy_vamp']);
  for (const p of [vampP1, vampP10, vampPRegen]) p.hp = 40;
  const vampEnemies = () => [
    makeTestEnemy(680, 360),
    makeTestEnemy(685, 370),
    makeTestEnemy(685, 350),
    makeTestEnemy(690, 365), // 4º inimigo testa teto de 3 ativações
  ];
  const vm1 = resolvePlayerMeleeSwing(vampP1, swingSpec, vampEnemies());
  const vm10 = resolvePlayerMeleeSwing(vampP10, swingSpec, vampEnemies());
  const vmR = resolvePlayerMeleeSwing(vampPRegen, swingSpec, vampEnemies());
  assert.ok(Math.abs(vm1.healedAmount - 3 * (1.2 + 2 * 0.65)) < 1e-9);
  assert.equal(vm1.healedAmount, vm10.healedAmount);
  assert.ok(Math.abs(vmR.healedAmount - 3 * (1.2 + 9 * 0.65)) < 1e-9);
  assert.ok(vmR.healedAmount > vm1.healedAmount);

  // 9) candy_quake (force, a cada 3º golpe)
  const quakeP1 = createPlayer(appearance, { speed: 1, force: 2, regen: 1, luck: 1 }, ['candy_quake']);
  const quakeP10 = createPlayer(appearance, { speed: 1, force: 2, regen: 1, luck: 10 }, ['candy_quake']);
  const quakePForce = createPlayer(appearance, { speed: 1, force: 8, regen: 1 }, ['candy_quake']);
  const q1No = resolvePlayerMeleeSwing(quakeP1, { ...swingSpec, swingIndex: 2 }, [makeTestEnemy(580, 360)]);
  assert.equal(q1No.quakeTriggered, false);
  const backEnemy1 = makeTestEnemy(580, 360, 500);
  const backEnemy10 = makeTestEnemy(580, 360, 500);
  const backEnemyF = makeTestEnemy(580, 360, 500);
  const q1 = resolvePlayerMeleeSwing(quakeP1, { ...swingSpec, damage: 40, swingIndex: 3 }, [backEnemy1]);
  const q10 = resolvePlayerMeleeSwing(quakeP10, { ...swingSpec, damage: 40, swingIndex: 3 }, [backEnemy10]);
  const qF = resolvePlayerMeleeSwing(quakePForce, { ...swingSpec, damage: 40, swingIndex: 3 }, [backEnemyF]);
  assert.equal(q1.quakeTriggered, true);
  assert.equal(backEnemy1.hp, backEnemy10.hp);
  assert.ok(backEnemyF.hp < backEnemy1.hp, 'candy_quake deve escalar dano com force');

  // 10) candy_frost (regen)
  const frostP1 = createPlayer(appearance, { speed: 1, force: 1, regen: 2, luck: 1 }, ['candy_frost']);
  const frostP10 = createPlayer(appearance, { speed: 1, force: 1, regen: 2, luck: 10 }, ['candy_frost']);
  const frostPRegen = createPlayer(appearance, { speed: 1, force: 1, regen: 9 }, ['candy_frost']);
  const ef1 = makeTestEnemy(680, 360);
  const ef10 = makeTestEnemy(680, 360);
  const efR = makeTestEnemy(680, 360);
  resolvePlayerMeleeSwing(frostP1, swingSpec, [ef1]);
  resolvePlayerMeleeSwing(frostP10, swingSpec, [ef10]);
  resolvePlayerMeleeSwing(frostPRegen, swingSpec, [efR]);
  assert.equal(ef1.slowFactor, 0.65);
  assert.ok(Math.abs(ef1.slowTimer - (1.6 + 2 * 0.2)) < 1e-6);
  assert.equal(ef1.slowTimer, ef10.slowTimer);
  assert.ok(efR.slowTimer > ef1.slowTimer);

  // Also test stationary dash uses facingAngle toward mouse
  const dashPlayer = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, []);
  const dashRes = updatePlayer(
    dashPlayer,
    { moveX: 0, moveY: 0, mouseX: 640, mouseY: 100, attackPressed: false, attackDown: false, dashPressed: true },
    0.016
  );
  assert.equal(dashRes.startedDash, true);
  assert.ok(dashPlayer.y < ARENA_HEIGHT / 2, 'Dash parado deve seguir direção do mouse');
  assert.ok(
    dashPlayer.x >= ARENA_PADDING &&
      dashPlayer.x <= ARENA_WIDTH - ARENA_PADDING &&
      dashPlayer.y >= ARENA_PADDING + 12 &&
      dashPlayer.y <= ARENA_HEIGHT - ARENA_PADDING
  );

  // --- v2: Fraqueza elemental (1.6x dano, 1.5x debuff) e DOT/Regen nos 4 elementos ---
  assert.equal(WEAKNESS_DAMAGE_MULTIPLIER, 1.6);
  assert.equal(WEAKNESS_DEBUFF_MULTIPLIER, 1.5);

  const stageNum = 5;
  // Fire: normal vs weakness + DOT tick
  const fireNormP = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_titan']); // weakness: lightning
  const fireWeakP = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_reach']); // weakness: fire
  assert.equal(applyDamageToPlayer(fireNormP, 20, { element: 'fire', stageNumber: stageNum }), 20);
  assert.equal(applyDamageToPlayer(fireWeakP, 20, { element: 'fire', stageNumber: stageNum }), 32);
  assert.equal(fireNormP.burnTimer, ELEMENTAL_DEBUFFS.fire.duration);
  assert.equal(fireWeakP.burnTimer, ELEMENTAL_DEBUFFS.fire.duration * 1.5);
  assert.ok(Math.abs(fireWeakP.burnDps - fireNormP.burnDps * 1.5) < 1e-9);
  const fireHpBeforeDot = fireWeakP.hp;
  const fireStep = updatePlayer(fireWeakP, { moveX: 0, moveY: 0, attackPressed: false, attackDown: false, dashPressed: false }, 0.5);
  assert.ok(fireStep.burnTickDamage > 0 && fireWeakP.hp < fireHpBeforeDot);

  // Ice: normal vs weakness + slow
  const iceNormP = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_titan']);
  const iceWeakP = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_swift']); // weakness: ice
  assert.equal(applyDamageToPlayer(iceNormP, 20, { element: 'ice', stageNumber: stageNum }), 20);
  assert.equal(applyDamageToPlayer(iceWeakP, 20, { element: 'ice', stageNumber: stageNum }), 32);
  assert.equal(iceNormP.slowTimer, ELEMENTAL_DEBUFFS.ice.duration);
  assert.equal(iceWeakP.slowTimer, ELEMENTAL_DEBUFFS.ice.duration * 1.5);
  assert.ok(Math.abs(iceNormP.slowFactor - (1 - 0.28)) < 1e-9);
  assert.ok(Math.abs(iceWeakP.slowFactor - (1 - 0.28 * 1.5)) < 1e-9);

  // Lightning: +20% normal vs 1.6x * +30% weakness
  const lightNormP = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_reach']);
  const lightWeakP = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_titan']); // weakness: lightning
  assert.equal(applyDamageToPlayer(lightNormP, 20, { element: 'lightning', stageNumber: stageNum }), Math.round(20 * 1.2));
  assert.equal(applyDamageToPlayer(lightWeakP, 20, { element: 'lightning', stageNumber: stageNum }), Math.round(20 * 1.6 * 1.3));
  assert.ok(Math.abs(lightNormP.lightningFlashTimer - 0.20) < 1e-9);
  assert.ok(Math.abs(lightWeakP.lightningFlashTimer - 0.30) < 1e-9);

  // Poison: 1.6x damage, 1.5x duration/DPS, DOT tick + 50% regen cut
  const poisonNormP = createPlayer(appearance, { speed: 1, force: 1, regen: 10 }, ['candy_titan']);
  const poisonWeakP = createPlayer(appearance, { speed: 1, force: 1, regen: 10 }, ['candy_shell']); // weakness: poison
  // candy_shell tem redução de 28% no regen=10; testemos também player sem candy_shell com weaknessElement='poison'
  const poisonWeakRawP = createPlayer(appearance, { speed: 1, force: 1, regen: 10 }, ['candy_titan'], { weaknessElement: 'poison' });
  assert.equal(applyDamageToPlayer(poisonNormP, 20, { element: 'poison', stageNumber: stageNum }), 20);
  assert.equal(applyDamageToPlayer(poisonWeakRawP, 20, { element: 'poison', stageNumber: stageNum }), 32);
  assert.equal(poisonNormP.poisonTimer, ELEMENTAL_DEBUFFS.poison.duration);
  assert.equal(poisonWeakRawP.poisonTimer, ELEMENTAL_DEBUFFS.poison.duration * 1.5);
  assert.ok(Math.abs(poisonWeakRawP.poisonDps - poisonNormP.poisonDps * 1.5) < 1e-9);
  const poisonStep = updatePlayer(poisonWeakRawP, { moveX: 0, moveY: 0, attackPressed: false, attackDown: false, dashPressed: false }, 0.5);
  assert.ok(poisonStep.poisonTickDamage > 0);
  // Verifica corte de 50% na regeneração durante veneno
  const regenClean = createPlayer(appearance, { speed: 1, force: 1, regen: 10 }, []);
  const regenPoison = createPlayer(appearance, { speed: 1, force: 1, regen: 10 }, []);
  regenClean.hp = 50;
  regenPoison.hp = 50;
  regenPoison.poisonTimer = 2.0;
  regenPoison.poisonDps = 0;
  updatePlayer(regenClean, { moveX: 0, moveY: 0, attackPressed: false, attackDown: false, dashPressed: false }, 1.0);
  updatePlayer(regenPoison, { moveX: 0, moveY: 0, attackPressed: false, attackDown: false, dashPressed: false }, 1.0);
  assert.ok(Math.abs((regenClean.hp - 50) - 5.35) < 1e-6);
  assert.ok(Math.abs((regenPoison.hp - 50) - 5.35 * 0.5) < 1e-6, 'Veneno deve cortar regeneração passiva em 50%');

  // --- v2: Ranged (Fase 2+), Investida Tier 3, Poças (Fase 5+) e Chefe Fase 2 (Fase 10) ---
  assert.equal(getRangedChanceForStage(0), 0);
  assert.ok(getRangedChanceForStage(1) > 0 && getRangedChanceForStage(9) === 0.35);
  assert.equal(getElementalChanceForStage(0), 0.15);
  assert.equal(getElementalChanceForStage(9), 0.55);

  // Ranged AI & projétil
  const rangedWave = createStageWaveState(STAGES[1], [11, 16, 21]);
  rangedWave.spawnedCount = rangedWave.totalToSpawn;
  const rangedPlayer = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_reach']);
  const rangedEnemy = spawnEnemy({
    tierIndex: 0,
    level: 11,
    stageConfig: STAGES[1],
    isRanged: true,
    element: 'fire',
    x: 340,
    y: 360,
  });
  rangedEnemy.rangedState.cooldownTimer = 0;
  const rStep1 = updateEnemiesAndWaves(rangedWave, [rangedEnemy], rangedPlayer, STAGES[1], 0.05);
  assert.equal(rangedEnemy.rangedState.phase, 'windup');
  assert.equal(rStep1.projectiles.length, 0);
  const rStep2 = updateEnemiesAndWaves(rangedWave, [rangedEnemy], rangedPlayer, STAGES[1], RANGED_ENEMY_CONFIG.windupDuration + 0.05);
  assert.equal(rangedEnemy.rangedState.phase, 'move');
  assert.equal(rStep2.rangedShots.length, 1);
  assert.equal(rStep2.projectiles.length, 1);
  assert.equal(rStep2.projectiles[0].element, 'fire');

  // Tier 3 melee charge state machine
  const t3Wave = createStageWaveState(STAGES[2], [21, 26, 31]);
  t3Wave.spawnedCount = t3Wave.totalToSpawn;
  const t3Player = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_titan']);
  const t3Enemy = spawnEnemy({
    tierIndex: 2,
    level: 31,
    stageConfig: STAGES[2],
    isRanged: false,
    element: null,
    x: t3Player.x - 200,
    y: t3Player.y,
  });
  t3Enemy.chargeState.cooldownTimer = 0;
  updateEnemiesAndWaves(t3Wave, [t3Enemy], t3Player, STAGES[2], 0.05);
  assert.equal(t3Enemy.chargeState.phase, 'windup');
  const t3ChargeOut = updateEnemiesAndWaves(t3Wave, [t3Enemy], t3Player, STAGES[2], TIER3_CHARGE_CONFIG.windupDuration + 0.02);
  assert.equal(t3Enemy.chargeState.phase, 'charging');
  assert.equal(t3ChargeOut.tier3Charges.length, 1);
  updateEnemiesAndWaves(t3Wave, [t3Enemy], t3Player, STAGES[2], TIER3_CHARGE_CONFIG.chargeDuration + 0.05);
  assert.equal(t3Enemy.chargeState.phase, 'ready');
  assert.ok(t3Enemy.chargeState.cooldownTimer > 4.0);

  // Poças elementais na Fase 5+ (morte elemental e projétil no maxRange), ausentes na Fase 1
  const s1Wave = createStageWaveState(STAGES[0], [1, 6, 11]);
  s1Wave.spawnedCount = s1Wave.totalToSpawn;
  const deadS1 = spawnEnemy({ tierIndex: 0, level: 5, stageConfig: STAGES[0], isRanged: false, element: 'fire', x: 300, y: 300 });
  deadS1.hp = 0;
  updateEnemiesAndWaves(s1Wave, [deadS1], rangedPlayer, STAGES[0], 0.05);
  assert.equal(s1Wave.puddles.length, 0, 'Fase 1 não deve gerar poças elementais');

  const s5Wave = createStageWaveState(STAGES[4], [41, 46, 51]);
  s5Wave.spawnedCount = s5Wave.totalToSpawn;
  const s5Player = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_reach']); // weakness: fire
  const deadS5 = spawnEnemy({ tierIndex: 0, level: 41, stageConfig: STAGES[4], isRanged: false, element: 'fire', x: s5Player.x, y: s5Player.y });
  deadS5.hp = 0;
  s5Wave.projectiles.push({
    x: 200,
    y: 200,
    vx: 100,
    vy: 0,
    speed: 100,
    radius: 8,
    damage: 10,
    element: 'ice',
    traveled: 539,
    maxRange: 540,
    isBossShot: false,
  });
  const s5Out = updateEnemiesAndWaves(s5Wave, [deadS5], s5Player, STAGES[4], 0.05);
  assert.equal(s5Wave.puddles.length, 2, 'Fase 5+ deve criar poça na morte elemental e no maxRange de projétil');
  assert.ok(s5Out.weaknessHits.length >= 1, 'Pisar na poça de fraqueza deve registrar weaknessHits');
  assert.ok(s5Player.burnTimer > 0);

  // Fase 10 Chefe Fase 2 (<= 50% HP -> Fúria + anel de 8 projéteis elementais)
  const s10Wave = createStageWaveState(STAGES[9], [90, 95, 100]);
  s10Wave.spawnedCount = s10Wave.totalToSpawn;
  s10Wave.bossSpawned = true;
  const s10Player = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, ['candy_titan']); // weakness: lightning
  s10Player.x = 200;
  s10Player.y = 550;
  const boss = spawnEnemy({ tierIndex: 2, level: 100, stageConfig: STAGES[9], isBoss: true, x: 640, y: 260 });
  boss.hp = Math.floor(boss.maxHp * 0.5);
  const bEnrage = updateEnemiesAndWaves(s10Wave, [boss], s10Player, STAGES[9], 0.05);
  assert.equal(boss.bossState.isEnraged, true);
  assert.ok(bEnrage.bossEnragedEvent !== null);
  assert.equal(boss.moveSpeed, Math.round(BOSS_CONFIG.moveSpeed * BOSS_CONFIG.enrageSpeedMultiplier));
  const bRing = updateEnemiesAndWaves(s10Wave, [boss], s10Player, STAGES[9], 0.85);
  assert.ok(bRing.bossRingEvent && bRing.bossRingEvent.count === 8);
  const bossShots = s10Wave.projectiles.filter((p) => p.isBossShot);
  assert.equal(bossShots.length, 8);
  assert.ok(
    bossShots.some((p) => p.element === s10Player.weaknessElement),
    'Anel do chefe deve incluir a fraqueza elemental do jogador'
  );

  // --- v3: Multiplicadores SSJ 1..5 em computeDerivedPlayerStats ---
  const baseSsj = computeDerivedPlayerStats({ speed: 3, force: 4, regen: 2 }, ['candy_reach'], 0);
  let prevSsj = baseSsj;
  for (let lvl = 1; lvl <= SSJ_MAX_LEVEL; lvl += 1) {
    const tier = SSJ_TIERS[lvl];
    const cur = computeDerivedPlayerStats({ speed: 3, force: 4, regen: 2 }, ['candy_reach'], lvl);
    assert.ok(Math.abs(cur.moveSpeed - baseSsj.moveSpeed * tier.speedMult) < 1e-9);
    assert.equal(cur.attackDamage, Math.round(baseSsj.attackDamage * tier.damageMult));
    assert.ok(Math.abs(cur.attackCooldown - Math.max(0.11, baseSsj.attackCooldown * tier.attackCooldownMult)) < 1e-9);
    assert.equal(cur.attackRange, Math.round(baseSsj.attackRange * tier.rangeMult));
    assert.equal(cur.attackArcDeg, Math.round(baseSsj.attackArcDeg * tier.arcMult));
    assert.ok(cur.attackDamage > prevSsj.attackDamage, `SSJ ${lvl} deve aumentar dano`);
    assert.ok(cur.moveSpeed > prevSsj.moveSpeed, `SSJ ${lvl} deve aumentar velocidade`);
    assert.ok(cur.attackCooldown < prevSsj.attackCooldown, `SSJ ${lvl} deve reduzir cooldown`);
    assert.ok(cur.attackRange > prevSsj.attackRange, `SSJ ${lvl} deve aumentar alcance`);
    assert.ok(cur.attackArcDeg > prevSsj.attackArcDeg, `SSJ ${lvl} deve aumentar arco`);
    prevSsj = cur;
  }

  // --- v3 Regressão: drawMonster preserva globalAlpha em deathAnimProgress=0.85 e invulnTimer=0.05 para SSJ 1..5 ---
  function runMonsterAlphaRegression(entity, maxAllowedAlpha, label) {
    const alphaStack = [];
    let drawCount = 0;
    let entityPassStarted = false;
    const mockCtx = {
      globalAlpha: 1,
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalCompositeOperation: 'source-over',
      save() {
        alphaStack.push(this.globalAlpha);
      },
      restore() {
        if (alphaStack.length > 0) {
          this.globalAlpha = alphaStack.pop();
        }
      },
      translate(tx, ty) {
        if (Math.abs(tx - entity.x) < 1e-6 && Math.abs(ty - entity.y) < 1e-6) {
          entityPassStarted = true;
        }
      },
      rotate() {},
      scale() {},
      setLineDash() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      bezierCurveTo() {},
      arc() {},
      ellipse() {},
      createRadialGradient() {
        return { addColorStop() {} };
      },
      createLinearGradient() {
        return { addColorStop() {} };
      },
      _checkAlpha(op) {
        if (!entityPassStarted) return;
        drawCount += 1;
        assert.ok(
          this.globalAlpha <= maxAllowedAlpha + 1e-6,
          `${label}: globalAlpha (${this.globalAlpha}) excedeu ${maxAllowedAlpha} em ${op}`
        );
      },
      fill() {
        this._checkAlpha('fill');
      },
      stroke() {
        this._checkAlpha('stroke');
      },
      fillRect() {
        this._checkAlpha('fillRect');
      },
      drawImage() {
        this._checkAlpha('drawImage');
      },
    };
    drawMonster(mockCtx, entity, { showHpBar: false });
    assert.ok(drawCount > 5, `${label}: poucos comandos de desenho observados (${drawCount})`);
  }

  const expectedDeathAlpha = Math.max(0, 1 - Math.pow(0.85, 1.35));
  assert.ok(expectedDeathAlpha < 0.25);
  for (let ssj = 1; ssj <= SSJ_MAX_LEVEL; ssj += 1) {
    const dyingEnt = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, [], { ssjLevel: ssj });
    dyingEnt.deathAnimProgress = 0.85;
    runMonsterAlphaRegression(dyingEnt, expectedDeathAlpha, `deathAnimProgress=0.85 ssj=${ssj}`);

    const invulnEnt = createPlayer(appearance, { speed: 1, force: 1, regen: 1 }, [], { ssjLevel: ssj });
    invulnEnt.invulnTimer = 0.05;
    runMonsterAlphaRegression(invulnEnt, 0.45, `invulnTimer=0.05 ssj=${ssj}`);
  }

  recordCheck(
    '3. Auditoria das 10 Balas, Fraqueza Elemental e Mecânicas v2/v3',
    '10 IDs/fraquezas únicos, 100 runs sem repetição, 1.6x dano / 1.5x debuff (4 elementos + corte 50% regen), ranged, investida Tier 3, poças Fase 5+, Chefe Fase 2, multiplicadores SSJ 1..5 e regressão alpha SSJ OK'
  );
}

// ---------------------------------------------------------------------------
// 3b. Auditoria v4 — Contratos, Inflação SSJ +10%, 10 Biomas, Node Safe & Zero Emojis
// ---------------------------------------------------------------------------
async function auditV4ContractsAndThemes() {
  // 1) Flags e constantes v4
  assert.equal(ARENA_DEBUG.showGrid, false, 'ARENA_DEBUG.showGrid deve ser false por padrão');
  assert.equal(SSJ_ORB_CONFIG.minStageId, 3, 'SSJ_ORB_CONFIG.minStageId deve ser 3');
  assert.equal(SSJ_ORB_CONFIG.minStageIndex, 2, 'SSJ_ORB_CONFIG.minStageIndex deve ser 2');
  assert.equal(SSJ_UPGRADE_INFLATION_RATE, 0.10, 'SSJ_UPGRADE_INFLATION_RATE deve ser 0.10');

  // 2) Fórmulas de inflação composta (+10% por transformação SSJ) e getSsjOrbCost inalterado
  assert.equal(getUpgradeInflationMultiplier(), 1);
  assert.equal(getUpgradeInflationMultiplier(0), 1);
  assert.equal(getUpgradeInflationMultiplier(-3), 1);

  for (let n = 0; n <= 5; n += 1) {
    const mult = getUpgradeInflationMultiplier(n);
    const expectedMult = Math.pow(1.1, n);
    assert.ok(
      Math.abs(mult - expectedMult) < 1e-12,
      `getUpgradeInflationMultiplier(${n}) = ${mult}, esperado ${expectedMult}`
    );

    for (let lvl = STAT_MIN; lvl < STAT_MAX; lvl += 1) {
      const expectedCost = Math.round(UPGRADE_COSTS[lvl - 1] * Math.pow(1.1, n));
      assert.equal(
        getUpgradeCost(lvl, n),
        expectedCost,
        `getUpgradeCost(${lvl}, ${n}) incorreto: esperado ${expectedCost}, obtido ${getUpgradeCost(lvl, n)}`
      );
      if (n === 0) {
        assert.equal(getUpgradeCost(lvl), UPGRADE_COSTS[lvl - 1], `getUpgradeCost(${lvl}) retrocompatível`);
      }
    }
    assert.equal(getUpgradeCost(STAT_MAX, n), null, `getUpgradeCost(10, ${n}) deve retornar null`);
    assert.equal(getUpgradeCost(0, n), null, `getUpgradeCost(0, ${n}) deve retornar null`);
  }

  // Spot-checks exatos da especificação (N=0..5)
  assert.deepEqual(
    Array.from({ length: 9 }, (_, i) => getUpgradeCost(i + 1, 0)),
    [25, 37, 55, 81, 120, 178, 263, 389, 576]
  );
  assert.equal(getUpgradeCost(1, 1), 28);
  assert.equal(getUpgradeCost(5, 1), 132);
  assert.equal(getUpgradeCost(9, 1), 634);
  assert.equal(getUpgradeCost(1, 2), 30);
  assert.equal(getUpgradeCost(5, 2), 145);
  assert.equal(getUpgradeCost(9, 2), 697);
  assert.equal(getUpgradeCost(1, 3), 33);
  assert.equal(getUpgradeCost(5, 3), 160);
  assert.equal(getUpgradeCost(9, 3), 767);
  assert.equal(getUpgradeCost(1, 4), 37);
  assert.equal(getUpgradeCost(5, 4), 176);
  assert.equal(getUpgradeCost(9, 4), 843);
  assert.equal(getUpgradeCost(1, 5), 40);
  assert.equal(getUpgradeCost(5, 5), 193);
  assert.equal(getUpgradeCost(9, 5), 928);

  // 3) Metadados sem emojis literais (chaves SVG unificadas)
  const emojiRegex = /\p{Extended_Pictographic}/gu;
  for (const key of STAT_KEYS) {
    const meta = STAT_METADATA[key];
    assert.ok(meta, `STAT_METADATA.${key} ausente`);
    assert.equal(meta.icon, key, `STAT_METADATA.${key}.icon deve ser '${key}'`);
    assert.equal(emojiRegex.test(JSON.stringify(meta)), false, `Emoji encontrado em STAT_METADATA.${key}`);
  }
  for (const key of ELEMENT_KEYS) {
    const meta = ELEMENT_METADATA[key];
    assert.ok(meta, `ELEMENT_METADATA.${key} ausente`);
    assert.equal(meta.icon, key, `ELEMENT_METADATA.${key}.icon deve ser '${key}'`);
    assert.equal(emojiRegex.test(JSON.stringify(meta)), false, `Emoji encontrado em ELEMENT_METADATA.${key}`);
  }

  // 4) Schema StageTheme completo nas 10 fases
  const expectedPatterns = [
    'moss',
    'forest_roots',
    'mist_stone',
    'sand_dunes',
    'temple_tiles',
    'ash_cracks',
    'ice_plates',
    'dark_bark',
    'citadel_brick',
    'obsidian_throne',
  ];
  assert.equal(STAGES.length, 10, 'Devem existir exatamente 10 fases');
  const seenPatterns = new Set();
  for (let i = 0; i < STAGES.length; i += 1) {
    const stage = STAGES[i];
    const theme = stage.theme;
    assert.ok(theme && typeof theme === 'object', `Fase ${stage.id} sem bloco theme`);
    for (const field of [
      'outerBg',
      'floorBase',
      'floorAccent',
      'floorDecal',
      'floorPattern',
      'inkBorder',
      'rimColor',
      'propTint',
      'centerMotif',
    ]) {
      assert.ok(
        typeof theme[field] === 'string' && theme[field].trim().length > 0,
        `Fase ${stage.id} theme.${field} inválido`
      );
    }
    assert.equal(theme.floorPattern, expectedPatterns[i], `Fase ${stage.id} floorPattern inesperado`);
    assert.equal(theme.inkBorder, '#070508', `Fase ${stage.id} theme.inkBorder deve ser #070508`);
    seenPatterns.add(theme.floorPattern);

    assert.ok(theme.particles && typeof theme.particles === 'object', `Fase ${stage.id} theme.particles ausente`);
    assert.ok(typeof theme.particles.type === 'string' && theme.particles.type.length > 0);
    assert.ok(typeof theme.particles.color === 'string' && theme.particles.color.length > 0);
    assert.ok(
      Number.isInteger(theme.particles.count) && theme.particles.count >= 18 && theme.particles.count <= 32,
      `Fase ${stage.id} particles.count (${theme.particles.count}) fora de [18, 32]`
    );
    assert.ok(typeof theme.particles.speed === 'number' && theme.particles.speed > 0);

    assert.ok(theme.vignette && typeof theme.vignette === 'object', `Fase ${stage.id} theme.vignette ausente`);
    assert.ok(typeof theme.vignette.color === 'string' && theme.vignette.color.length > 0);
    assert.ok(
      typeof theme.vignette.strength === 'number' &&
        theme.vignette.strength >= 0.25 &&
        theme.vignette.strength <= 0.75,
      `Fase ${stage.id} vignette.strength (${theme.vignette.strength}) fora de [0.25, 0.75]`
    );
  }
  assert.equal(seenPatterns.size, 10, 'Todos os 10 floorPatterns devem ser distintos');

  // 5) Importação segura de src/render/arenaThemes.js em Node (sem DOM)
  const arenaThemes = await import('../src/render/arenaThemes.js');
  assert.equal(typeof arenaThemes.createBiomePrng, 'function');
  assert.equal(typeof arenaThemes.getStageFloorCanvas, 'function');
  assert.equal(typeof arenaThemes.createAmbientParticles, 'function');
  assert.equal(typeof arenaThemes.drawArenaParticles, 'function');
  assert.equal(typeof arenaThemes.clearStageFloorCache, 'function');

  const prng1A = arenaThemes.createBiomePrng(1);
  const prng1B = arenaThemes.createBiomePrng(1);
  const prng2 = arenaThemes.createBiomePrng(2);
  const seq1A = Array.from({ length: 8 }, () => prng1A());
  const seq1B = Array.from({ length: 8 }, () => prng1B());
  const seq2 = Array.from({ length: 8 }, () => prng2());
  assert.deepEqual(seq1A, seq1B, 'createBiomePrng deve ser determinístico para o mesmo seed');
  assert.notDeepEqual(seq1A, seq2, 'createBiomePrng deve variar entre seeds distintos');
  for (const val of seq1A) {
    assert.ok(typeof val === 'number' && val >= 0 && val < 1, `PRNG fora de [0, 1): ${val}`);
  }

  for (const stage of STAGES) {
    const pool = arenaThemes.createAmbientParticles(stage);
    assert.equal(pool.stageId, stage.id);
    assert.equal(pool.lastTimeSec, null);
    assert.equal(Array.isArray(pool.particles), true);
    assert.equal(
      pool.particles.length,
      stage.theme.particles.count,
      `createAmbientParticles(${stage.id}) contagem divergente`
    );
  }
  assert.equal(arenaThemes.getStageFloorCanvas(STAGES[0]), null, 'Sem DOM, getStageFloorCanvas deve retornar null');
  arenaThemes.clearStageFloorCache();

  // 6) Varredura zero emojis Unicode pictográficos em HTML/config/main/render/ui (exceto candies.js intocado)
  const renderFiles = (await listFilesRecursive(path.join(ROOT_DIR, 'src/render'))).filter((f) => f.endsWith('.js'));
  const uiFiles = (await listFilesRecursive(path.join(ROOT_DIR, 'src/ui'))).filter((f) => f.endsWith('.js'));
  const scanFiles = [
    path.join(ROOT_DIR, 'index.html'),
    path.join(ROOT_DIR, 'src/config/contract.js'),
    path.join(ROOT_DIR, 'src/config/stages.js'),
    path.join(ROOT_DIR, 'src/main.js'),
    ...renderFiles,
    ...uiFiles,
  ];
  const emojiViolations = [];
  for (const full of scanFiles) {
    const content = await fs.readFile(full, 'utf8');
    const matches = content.match(emojiRegex);
    if (matches && matches.length > 0) {
      emojiViolations.push({
        file: path.relative(ROOT_DIR, full).replace(/\\/g, '/'),
        matches: [...new Set(matches)],
      });
    }
  }
  assert.equal(
    emojiViolations.length,
    0,
    `Emojis Unicode pictográficos encontrados na v4: ${JSON.stringify(emojiViolations)}`
  );

  recordCheck(
    '3b. Auditoria v4 (Contratos, Inflação +10%, 10 Biomas, arenaThemes Node & Zero Emojis)',
    `ARENA_DEBUG/SSJ gating/inflação N=0..5 OK; 10 StageThemes distintos OK; arenaThemes.js seguro em Node OK; 0 emojis em ${scanFiles.length} arquivos`
  );
}

// ---------------------------------------------------------------------------
// 3c. Auditoria v5 — Contratos IA Tática, Velocidade Player, VFX e Zero Emojis Global
// ---------------------------------------------------------------------------
async function auditV5ContractsAndAI() {
  // 1) Constantes v5 e FLANKER_AI_CONFIG congelado e livre de luck/sorte
  assert.equal(ENEMY_SPAWN_ANIM_DURATION, 0.35, 'ENEMY_SPAWN_ANIM_DURATION deve ser 0.35');
  assert.equal(ENEMY_HIT_RECOIL_DURATION, 0.16, 'ENEMY_HIT_RECOIL_DURATION deve ser 0.16');
  assert.equal(Object.isFrozen(FLANKER_AI_CONFIG), true, 'FLANKER_AI_CONFIG deve ser Object.freeze');

  const expectedFlankerConfig = {
    minStageIndex: 1,
    baseFlankerChance: 0.20,
    maxFlankerChance: 0.35,
    interceptorChance: 0.30,
    ambushTriggerDist: 145,
    ambushWindup: 0.35,
    ambushLungeDuration: 0.20,
    ambushSpeedMultiplier: 2.6,
    ambushCooldown: 3.8,
    ambushDamageMultiplier: 1.25,
    rearConeCosThreshold: -0.25,
  };
  assert.deepEqual(Object.keys(FLANKER_AI_CONFIG).sort(), Object.keys(expectedFlankerConfig).sort());
  for (const [k, v] of Object.entries(expectedFlankerConfig)) {
    assert.equal(FLANKER_AI_CONFIG[k], v, `FLANKER_AI_CONFIG.${k} esperado ${v}, obtido ${FLANKER_AI_CONFIG[k]}`);
  }

  assert.equal(getFlankerChanceForStage(0), 0, 'Fase 1 (stageIndex=0) deve ter 0% flanker');
  assert.equal(getFlankerChanceForStage(1), 0.20, 'Fase 2 (stageIndex=1) deve ter 20% flanker');
  assert.equal(getFlankerChanceForStage(9), 0.35, 'Fase 10 (stageIndex=9) deve ter 35% flanker');
  let prevChance = getFlankerChanceForStage(1);
  for (let s = 2; s <= 9; s += 1) {
    const cur = getFlankerChanceForStage(s);
    assert.ok(cur > prevChance, `getFlankerChanceForStage(${s})=${cur} deve crescer monotonicamente (> ${prevChance})`);
    prevChance = cur;
  }
  assert.equal(/luck|sorte/i.test(JSON.stringify(FLANKER_AI_CONFIG)), false, 'FLANKER_AI_CONFIG não pode referenciar luck');
  assert.equal(/luck|sorte/i.test(getFlankerChanceForStage.toString()), false, 'getFlankerChanceForStage não pode referenciar luck');

  // 2) Rastreamento de player.vx / player.vy em createPlayer e updatePlayer
  const appearance = buildMonsterAppearance('red');
  const velPlayer = createPlayer(appearance, { speed: 4, force: 3, regen: 2 }, []);
  assert.equal(velPlayer.vx, 0, 'createPlayer deve inicializar vx = 0');
  assert.equal(velPlayer.vy, 0, 'createPlayer deve inicializar vy = 0');

  updatePlayer(
    velPlayer,
    { moveX: 1, moveY: 0, mouseX: 900, mouseY: 360, attackPressed: false, attackDown: false, dashPressed: false },
    0.05
  );
  assert.ok(
    Math.abs(velPlayer.vx - velPlayer.derived.moveSpeed) < 1e-6,
    `player.vx (${velPlayer.vx}) deve igualar moveSpeed (${velPlayer.derived.moveSpeed}) ao andar para +X`
  );
  assert.equal(velPlayer.vy, 0);

  updatePlayer(
    velPlayer,
    { moveX: 0, moveY: 0, mouseX: 900, mouseY: 360, attackPressed: false, attackDown: false, dashPressed: false },
    0.05
  );
  assert.equal(velPlayer.vx, 0, 'player.vx deve zerar quando parado');
  assert.equal(velPlayer.vy, 0, 'player.vy deve zerar quando parado');

  updatePlayer(
    velPlayer,
    { moveX: 0, moveY: 1, mouseX: 900, mouseY: 360, attackPressed: false, attackDown: false, dashPressed: true },
    0.02
  );
  assert.ok(velPlayer.vy > velPlayer.derived.moveSpeed * 2, `player.vy deve refletir velocidade de dash (${velPlayer.vy})`);

  // 3) spawnEnemy aiRole por fase e invariância luck=1 vs luck=10
  for (let i = 0; i < 100; i += 1) {
    const s1Enemy = spawnEnemy({ tierIndex: 0, level: 10, stageConfig: STAGES[0], isRanged: false });
    assert.equal(s1Enemy.aiRole, 'chaser', 'Fase 1 deve gerar apenas aiRole=chaser');
    assert.equal(s1Enemy.ambushState, null);
    assert.equal(s1Enemy.spawnAnimTimer, ENEMY_SPAWN_ANIM_DURATION);
    assert.equal(s1Enemy.hitRecoilTimer, 0);
  }

  for (const sIdx of [1, 9]) {
    const roleCounts = { chaser: 0, interceptor: 0, flanker: 0 };
    for (let i = 0; i < 400; i += 1) {
      const e = spawnEnemy({ tierIndex: i % 3, level: 30, stageConfig: STAGES[sIdx], isRanged: false });
      assert.ok(e.aiRole in roleCounts, `aiRole inesperado: ${e.aiRole}`);
      roleCounts[e.aiRole] += 1;
      if (e.aiRole === 'flanker') {
        assert.ok(e.ambushState && e.ambushState.phase === 'ready', 'flanker deve possuir ambushState inicializado');
      } else {
        assert.equal(e.ambushState, null);
      }
    }
    assert.ok(roleCounts.chaser > 20, `Fase ${sIdx + 1}: poucos chasers (${roleCounts.chaser})`);
    assert.ok(roleCounts.interceptor > 20, `Fase ${sIdx + 1}: poucos interceptors (${roleCounts.interceptor})`);
    assert.ok(roleCounts.flanker > 20, `Fase ${sIdx + 1}: poucos flankers (${roleCounts.flanker})`);
  }

  const rangedS5 = spawnEnemy({ tierIndex: 0, level: 40, stageConfig: STAGES[4], isRanged: true });
  const bossS10 = spawnEnemy({ tierIndex: 2, level: 100, stageConfig: STAGES[9], isBoss: true });
  assert.equal(rangedS5.aiRole, 'chaser');
  assert.equal(bossS10.aiRole, 'chaser');
  assert.equal(bossS10.ambushState, null);

  // Invariância determinística luck=1 vs luck=10 para IA tática e emboscada
  const runTacticalStep = (luckVal) => {
    const p = createPlayer(appearance, { speed: 4, force: 3, regen: 2, luck: luckVal }, [], { weaknessElement: 'fire' });
    p.x = 640;
    p.y = 360;
    p.facingAngle = 0;
    p.vx = 180;
    p.vy = 0;
    const w = createStageWaveState(STAGES[4], [35, 42, 50]);
    w.spawnedCount = w.totalToSpawn;
    const f = spawnEnemy({ tierIndex: 1, level: 42, stageConfig: STAGES[4], isRanged: false, aiRole: 'flanker', element: 'ice', x: 540, y: 360 });
    f.ambushState.cooldownTimer = 0;
    f.attackCooldownTimer = 3.0;
    const out1 = updateEnemiesAndWaves(w, [f], p, STAGES[4], 0.05);
    const out2 = updateEnemiesAndWaves(w, [f], p, STAGES[4], FLANKER_AI_CONFIG.ambushWindup + 0.02);
    const out3 = updateEnemiesAndWaves(w, [f], p, STAGES[4], 0.08);
    return {
      hp: p.hp,
      phase: f.ambushState.phase,
      fx: f.x,
      fy: f.y,
      swings: out2.enemyMeleeSwings.length,
      ambushHits: out3.ambushHits.map((h) => ({ damage: h.damage, isBackstab: h.isBackstab })),
    };
  };
  assert.deepEqual(runTacticalStep(1), runTacticalStep(10), 'luck=1 vs luck=10 divergiu na IA de emboscada');

  // 4) Interceptador: mira preditiva à frente do jogador em movimento
  const intWave = createStageWaveState(STAGES[2], [20, 26, 32]);
  intWave.spawnedCount = intWave.totalToSpawn;
  const intPlayer = createPlayer(appearance, { speed: 5, force: 3, regen: 2 }, []);
  intPlayer.x = 640;
  intPlayer.y = 360;
  intPlayer.vx = 260;
  intPlayer.vy = 0;

  const interceptor = spawnEnemy({ tierIndex: 0, level: 20, stageConfig: STAGES[2], isRanged: false, aiRole: 'interceptor', element: null, x: 640, y: 160 });
  const chaser = spawnEnemy({ tierIndex: 0, level: 20, stageConfig: STAGES[2], isRanged: false, aiRole: 'chaser', element: null, x: 640, y: 160 });
  // Atualiza separadamente para não haver repulsão mútua
  const intWave2 = createStageWaveState(STAGES[2], [20, 26, 32]);
  intWave2.spawnedCount = intWave2.totalToSpawn;
  updateEnemiesAndWaves(intWave, [interceptor], intPlayer, STAGES[2], 0.05);
  updateEnemiesAndWaves(intWave2, [chaser], intPlayer, STAGES[2], 0.05);
  assert.ok(interceptor.x > 640 + 1.5, `Interceptor deve antecipar movimento em +X (x=${interceptor.x})`);
  assert.ok(Math.abs(chaser.x - 640) < 1e-6, `Chaser deve seguir posição atual (x=${chaser.x})`);

  // 5) Flanqueador: órbita lateral na frente + máquina de estados ambushState (backstab 1.25x vs frente 1.0x)
  const orbWave = createStageWaveState(STAGES[2], [20, 26, 32]);
  orbWave.spawnedCount = orbWave.totalToSpawn;
  const orbPlayer = createPlayer(appearance, { speed: 3, force: 3, regen: 2 }, []);
  orbPlayer.x = 640;
  orbPlayer.y = 360;
  orbPlayer.facingAngle = 0; // olhando para +X
  const orbFlanker = spawnEnemy({ tierIndex: 0, level: 20, stageConfig: STAGES[2], isRanged: false, aiRole: 'flanker', element: null, x: 760, y: 360 });
  orbFlanker.orbitSign = 1;
  orbFlanker.ambushState.cooldownTimer = 2.0;
  updateEnemiesAndWaves(orbWave, [orbFlanker], orbPlayer, STAGES[2], 0.05);
  assert.ok(Math.abs(orbFlanker.y - 360) > 1.5, `Flanker na frente deve orbitar lateralmente (y=${orbFlanker.y})`);
  assert.equal(orbFlanker.ambushState.phase, 'ready');

  // 5a) Backstab completo pelas costas: ready -> windup (0.35s) -> lunging (0.20s @ 2.6x) -> ready (3.8s cooldown), 1.25x + ambushHits
  const ambWave = createStageWaveState(STAGES[3], [30, 36, 42]);
  ambWave.spawnedCount = ambWave.totalToSpawn;
  const ambPlayer = createPlayer(appearance, { speed: 3, force: 3, regen: 2 }, [], { weaknessElement: null });
  ambPlayer.x = 640;
  ambPlayer.y = 360;
  ambPlayer.facingAngle = 0; // costas em -X
  const backFlanker = spawnEnemy({ tierIndex: 1, level: 36, stageConfig: STAGES[3], isRanged: false, aiRole: 'flanker', element: null, x: 540, y: 360 });
  backFlanker.ambushState.cooldownTimer = 0;
  backFlanker.attackCooldownTimer = 3.0;

  const wOut1 = updateEnemiesAndWaves(ambWave, [backFlanker], ambPlayer, STAGES[3], 0.05);
  assert.equal(backFlanker.ambushState.phase, 'windup', 'Flanker atrás do jogador dentro de 145px deve entrar em windup');
  assert.equal(wOut1.ambushHits.length, 0);

  const wOut2 = updateEnemiesAndWaves(ambWave, [backFlanker], ambPlayer, STAGES[3], FLANKER_AI_CONFIG.ambushWindup + 0.01);
  assert.equal(backFlanker.ambushState.phase, 'lunging', 'Após 0.35s de windup deve entrar em lunging');
  assert.ok(
    wOut2.enemyMeleeSwings.some((s) => s.isAmbush === true),
    'Transição para lunging deve emitir enemyMeleeSwings com isAmbush=true'
  );

  // Avança durante a estocada (0.20s) e verifica velocidade 2.6x + hit 1.25x
  const xBeforeLungeStep = backFlanker.x;
  let totalBackstabHits = [];
  let maxStepSpeed = 0;
  for (let step = 0; step < 6; step += 1) {
    const px = backFlanker.x;
    const stepOut = updateEnemiesAndWaves(ambWave, [backFlanker], ambPlayer, STAGES[3], 0.04);
    if (backFlanker.ambushState.phase === 'lunging' || step === 0) {
      const spd = (backFlanker.x - px) / 0.04;
      maxStepSpeed = Math.max(maxStepSpeed, spd);
    }
    totalBackstabHits.push(...stepOut.ambushHits);
    if (backFlanker.ambushState.phase === 'ready') break;
  }
  assert.ok(backFlanker.x > xBeforeLungeStep, 'Flanker em lunging deve avançar em direção ao jogador');
  assert.ok(
    Math.abs(maxStepSpeed - backFlanker.moveSpeed * FLANKER_AI_CONFIG.ambushSpeedMultiplier) < 25,
    `Velocidade de estocada (${maxStepSpeed}) deve ser ~2.6x (${backFlanker.moveSpeed * FLANKER_AI_CONFIG.ambushSpeedMultiplier})`
  );
  assert.equal(totalBackstabHits.length, 1, 'Backstab deve emitir exatamente 1 ambushHits');
  assert.equal(totalBackstabHits[0].isBackstab, true);
  assert.equal(
    totalBackstabHits[0].damage,
    Math.round(backFlanker.damage * FLANKER_AI_CONFIG.ambushDamageMultiplier),
    'Dano de emboscada pelas costas deve ser 1.25x'
  );
  assert.equal(backFlanker.ambushState.phase, 'ready', 'Após 0.20s de estocada deve retornar a ready');
  assert.ok(
    backFlanker.ambushState.cooldownTimer >= FLANKER_AI_CONFIG.ambushCooldown - 0.05,
    `Cooldown após emboscada deve reiniciar em ${FLANKER_AI_CONFIG.ambushCooldown}s (obtido ${backFlanker.ambushState.cooldownTimer})`
  );

  // 5b) Jogador vira de frente para o flanker durante lunging -> dano 1.0x e ZERO ambushHits
  const frontWave = createStageWaveState(STAGES[3], [30, 36, 42]);
  frontWave.spawnedCount = frontWave.totalToSpawn;
  const frontPlayer = createPlayer(appearance, { speed: 3, force: 3, regen: 2 }, [], { weaknessElement: null });
  frontPlayer.x = 640;
  frontPlayer.y = 360;
  frontPlayer.facingAngle = 0; // inicialmente costas para -X
  const turnFlanker = spawnEnemy({ tierIndex: 1, level: 36, stageConfig: STAGES[3], isRanged: false, aiRole: 'flanker', element: null, x: 540, y: 360 });
  turnFlanker.ambushState.cooldownTimer = 0;
  turnFlanker.attackCooldownTimer = 3.0;

  updateEnemiesAndWaves(frontWave, [turnFlanker], frontPlayer, STAGES[3], 0.05);
  assert.equal(turnFlanker.ambushState.phase, 'windup');
  updateEnemiesAndWaves(frontWave, [turnFlanker], frontPlayer, STAGES[3], FLANKER_AI_CONFIG.ambushWindup + 0.01);
  assert.equal(turnFlanker.ambushState.phase, 'lunging');

  // Jogador vira para encarar o flanqueador antes do impacto
  frontPlayer.facingAngle = Math.PI;
  let frontOutHits = [];
  let frontDmgTaken = 0;
  for (let step = 0; step < 6; step += 1) {
    const out = updateEnemiesAndWaves(frontWave, [turnFlanker], frontPlayer, STAGES[3], 0.04);
    frontOutHits.push(...out.ambushHits);
    frontDmgTaken += out.playerDamageTaken;
  }
  assert.equal(frontOutHits.length, 0, 'Se o jogador virou de frente, ambushHits deve ser 0');
  assert.equal(frontDmgTaken, turnFlanker.damage, 'Estocada defendida de frente deve causar dano 1.0x');

  // 6) drawMonster (spawnAnimTimer, hitRecoilTimer, auras elementais, ambush windup/lunging) + createEffectsManager
  const drawOps = { fills: 0, strokes: 0, texts: 0 };
  const mockCtx = {
    globalAlpha: 1,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    setLineDash() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    measureText(t) { return { width: String(t || '').length * 7 }; },
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
    fill() { drawOps.fills += 1; },
    stroke() { drawOps.strokes += 1; },
    fillRect() { drawOps.fills += 1; },
    fillText() { drawOps.texts += 1; },
    strokeText() { drawOps.strokes += 1; },
    drawImage() {},
  };

  for (const elem of ELEMENT_KEYS) {
    const vfxEnemy = spawnEnemy({ tierIndex: 2, level: 55, stageConfig: STAGES[5], isRanged: false, aiRole: 'flanker', element: elem, x: 400, y: 300 });
    vfxEnemy.spawnAnimTimer = 0.2;
    vfxEnemy.hitRecoilTimer = 0.1;
    vfxEnemy.hitRecoilDirX = 1;
    vfxEnemy.hitRecoilDirY = 0;
    vfxEnemy.ambushState.phase = 'windup';
    vfxEnemy.ambushState.windupTimer = 0.2;
    drawMonster(mockCtx, vfxEnemy, { showHpBar: true });
    vfxEnemy.spawnAnimTimer = 0;
    vfxEnemy.ambushState.phase = 'lunging';
    vfxEnemy.ambushState.lungeTimer = 0.1;
    drawMonster(mockCtx, vfxEnemy, { showHpBar: true });
  }
  assert.ok(drawOps.fills > 20 && drawOps.strokes > 20, 'drawMonster v5 VFX deve executar comandos de desenho');

  const fx = createEffectsManager();
  assert.equal(typeof fx.spawnEnemySlashEffect, 'function');
  assert.equal(typeof fx.spawnEnemyDeathBurst, 'function');
  fx.spawnEnemySlashEffect({ x: 300, y: 300, angle: 0.4, range: 52, element: 'fire', tierIndex: 2, isAmbush: true });
  fx.spawnEnemyDeathBurst({ x: 400, y: 300, element: 'poison', tierIndex: 2, isBoss: true });
  fx.update(0.05);
  const beforeFxFills = drawOps.fills;
  fx.render(mockCtx);
  assert.ok(drawOps.fills > beforeFxFills, 'effectsManager.render deve desenhar partículas/arcos v5');
  fx.clear();
  const afterClearFills = drawOps.fills;
  fx.render(mockCtx);
  assert.equal(drawOps.fills, afterClearFills, 'effectsManager.clear deve limpar todos os efeitos v5');

  // 7) Varredura zero emojis Unicode pictográficos em TODOS os arquivos src/**/*.js (exceto candies.js) e index.html
  const emojiRegex = /\p{Extended_Pictographic}/gu;
  const allSrcJs = (await listFilesRecursive(path.join(ROOT_DIR, 'src'))).filter(
    (f) => f.endsWith('.js') && !f.endsWith(`${path.sep}candies.js`)
  );
  const allScanFiles = [path.join(ROOT_DIR, 'index.html'), ...allSrcJs];
  const emojiViolations = [];
  for (const full of allScanFiles) {
    const content = await fs.readFile(full, 'utf8');
    const matches = content.match(emojiRegex);
    if (matches && matches.length > 0) {
      emojiViolations.push({
        file: path.relative(ROOT_DIR, full).replace(/\\/g, '/'),
        matches: [...new Set(matches)],
      });
    }
  }
  assert.equal(
    emojiViolations.length,
    0,
    `Emojis Unicode pictográficos encontrados na v5: ${JSON.stringify(emojiViolations)}`
  );

  recordCheck(
    '3c. Auditoria v5 (Contratos IA Tática, vx/vy, Flanker/Interceptor, VFX Inimigos & Zero Emojis)',
    `FLANKER_AI_CONFIG/spawn/recoil OK; vx/vy OK; interceptor/flanker (backstab 1.25x vs frente 1.0x) OK; luck=1 vs 10 idêntico; VFX & 0 emojis em ${allScanFiles.length} arquivos`
  );
}

// ---------------------------------------------------------------------------
// 4a. Caminhos Relativos e Integridade de Assets em Disco
// ---------------------------------------------------------------------------
async function auditRelativePathsAndAssetsOnDisk() {
  const htmlPath = path.join(ROOT_DIR, 'index.html');
  const cssPath = path.join(ROOT_DIR, 'styles.css');
  const srcFiles = (await listFilesRecursive(path.join(ROOT_DIR, 'src'))).filter((f) =>
    f.endsWith('.js')
  );

  const violations = [];

  const html = await fs.readFile(htmlPath, 'utf8');
  for (const m of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const val = m[1];
    if (val.startsWith('/') || /^https?:/i.test(val)) {
      violations.push({ file: 'index.html', ref: val });
    }
  }

  const css = await fs.readFile(cssPath, 'utf8');
  for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
    const val = m[1].trim();
    if (val.startsWith('/') || /^https?:/i.test(val)) {
      violations.push({ file: 'styles.css', ref: val });
    }
  }

  for (const full of srcFiles) {
    const rel = path.relative(ROOT_DIR, full).replace(/\\/g, '/');
    const content = await fs.readFile(full, 'utf8');

    // Static ES imports
    for (const m of content.matchAll(/import\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g)) {
      if (m[1].startsWith('/')) {
        violations.push({ file: rel, ref: m[1] });
      }
    }
    // Root-relative asset/src/styles literals
    for (const m of content.matchAll(/["'`](\/(?:assets|src|styles\.css|index\.html)[^"'`]*)["'`]/g)) {
      violations.push({ file: rel, ref: m[1] });
    }
  }

  assert.equal(
    violations.length,
    0,
    `Caminhos absolutos na raiz encontrados: ${JSON.stringify(violations)}`
  );

  // Verify all referenced asset files exist on disk
  const assetRefs = new Set();
  for (const p of getAllMonsterPartPaths()) assetRefs.add(p);
  for (const stage of STAGES) {
    assetRefs.add(stage.backgroundPath);
    for (const prop of stage.propPaths) assetRefs.add(prop);
  }
  for (const p of Object.values(AUDIO_PATHS.voice)) assetRefs.add(p);
  for (const p of Object.values(AUDIO_PATHS.jingles)) assetRefs.add(p);

  const missingAssets = [];
  for (const rel of assetRefs) {
    const diskPath = path.join(ROOT_DIR, rel.replace(/^\.\//, ''));
    try {
      await fs.access(diskPath);
    } catch {
      missingAssets.push(rel);
    }
  }
  assert.equal(
    missingAssets.length,
    0,
    `Assets ausentes no disco: ${JSON.stringify(missingAssets)}`
  );

  recordCheck(
    '4a. Caminhos Relativos & Assets em Disco',
    `0 caminhos root-relative em HTML/CSS/${srcFiles.length} módulos JS; todos os ${assetRefs.size} assets existem em disco`
  );
}

// ---------------------------------------------------------------------------
// HTTP Server (simula raiz '/' e subdiretório GitHub Pages '/cozycrazygame/')
// ---------------------------------------------------------------------------
function startStaticServer() {
  const requests = [];
  const failedRequests = [];

  const server = http.createServer(async (req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    let decoded;
    try {
      decoded = decodeURIComponent(rawUrl);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      failedRequests.push({ url: rawUrl, status: 400 });
      return;
    }

    let relPath = decoded;
    if (relPath === '/cozycrazygame' || relPath === '/cozycrazygame/') {
      relPath = '/index.html';
    } else if (relPath.startsWith('/cozycrazygame/')) {
      relPath = relPath.slice('/cozycrazygame'.length);
    } else if (relPath === '/') {
      relPath = '/index.html';
    }

    const safeRel = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^[/\\]+/, '');
    const fullPath = path.resolve(ROOT_DIR, safeRel);
    if (!fullPath.startsWith(ROOT_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      failedRequests.push({ url: rawUrl, status: 403 });
      return;
    }

    try {
      const stat = await fs.stat(fullPath);
      if (stat.isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        failedRequests.push({ url: rawUrl, status: 404 });
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      const data = await fs.readFile(fullPath);
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'no-store',
      });
      res.end(data);
      requests.push({ url: rawUrl, status: 200, mime });
    } catch {
      res.writeHead(404);
      res.end('Not Found');
      failedRequests.push({ url: rawUrl, status: 404 });
    }
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        requests,
        failedRequests,
      });
    });
  });
}

async function findBrowserBinary() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  for (const bin of candidates) {
    try {
      await fs.access(bin);
      return bin;
    } catch {
      // continue
    }
  }
  return null;
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', (e) => reject(e.error || new Error('WS error')), {
        once: true,
      });
    });

    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(`${msg.error.message} (${msg.error.code})`));
          } else {
            entry.resolve(msg.result);
          }
        }
      } else if (msg.method) {
        const set = this.listeners.get(msg.method);
        if (set) {
          for (const fn of set) fn(msg.params);
        }
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Page eval exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function launchBrowserCDP(browserBin) {
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'qa-cdp-'));
  const proc = spawn(
    browserBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let stderrBuf = '';
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout aguardando DevTools URL. stderr=${stderrBuf}`));
    }, 15000);

    const onData = (chunk) => {
      stderrBuf += chunk.toString('utf8');
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    };
    proc.stderr.on('data', onData);
    proc.stdout.on('data', onData);
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Navegador encerrou prematuramente (code=${code}). stderr=${stderrBuf}`));
    });
  });

  // Get page target WebSocket URL
  const parsed = new URL(wsUrl);
  const listRes = await fetch(`http://${parsed.host}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  assert.ok(pageTarget?.webSocketDebuggerUrl, 'Target page CDP não encontrado');

  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();

  return {
    cdp,
    async cleanup() {
      cdp.close();
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
      await new Promise((r) => setTimeout(r, 300));
      try {
        await fs.rm(userDataDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeoutMs = 15000, intervalMs = 100, label = 'condição') {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timeout (${timeoutMs}ms) aguardando ${label}`);
}

// ---------------------------------------------------------------------------
// 4b & 5. HTTP Subdirectory Load + Playtest Real no Navegador
// ---------------------------------------------------------------------------
async function auditBrowserAndPlaytest() {
  const browserBin = await findBrowserBinary();
  assert.ok(browserBin, 'Edge ou Chrome headless não encontrado');

  const httpCtx = await startStaticServer();
  const browserCtx = await launchBrowserCDP(browserBin);

  const consoleErrors = [];
  const pageExceptions = [];
  const networkFailures = [];

  try {
    const { cdp } = browserCtx;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const assertFullScreenNoScroll = async (contextLabel, { checkStartBtn = false, checkNextStageBtn = false } = {}) => {
      const m = await cdp.eval(`(() => {
        const doc = document.documentElement;
        const stage = document.getElementById('canvas-stage');
        const canvas = document.getElementById('game-canvas');
        const stageRect = stage.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        const stageCs = getComputedStyle(stage);
        const startBtn = document.getElementById('btn-start-run');
        const nextBtn = document.getElementById('btn-next-stage');
        const rectObj = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { top: r.top, left: r.left, bottom: r.bottom, right: r.right, width: r.width, height: r.height };
        };
        return {
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          scrollWidth: doc.scrollWidth,
          scrollHeight: doc.scrollHeight,
          stage: {
            width: stageRect.width,
            height: stageRect.height,
            borderTop: parseFloat(stageCs.borderTopWidth) || 0,
            paddingTop: parseFloat(stageCs.paddingTop) || 0,
            boxShadow: stageCs.boxShadow,
          },
          canvas: {
            width: canvasRect.width,
            height: canvasRect.height,
            ratio: canvasRect.width / canvasRect.height,
          },
          startBtnRect: rectObj(startBtn),
          nextBtnRect: rectObj(nextBtn),
        };
      })()`);
      assert.ok(
        m.scrollHeight <= m.innerHeight && m.scrollWidth <= m.innerWidth,
        `[${contextLabel}] Scrollbar detectada (${m.scrollWidth}x${m.scrollHeight} > ${m.innerWidth}x${m.innerHeight})`
      );
      assert.equal(Math.round(m.stage.width), m.innerWidth, `[${contextLabel}] #canvas-stage width deve preencher viewport`);
      assert.equal(Math.round(m.stage.height), m.innerHeight, `[${contextLabel}] #canvas-stage height deve preencher viewport`);
      assert.equal(m.stage.borderTop, 0, `[${contextLabel}] #canvas-stage não deve ter borda`);
      assert.equal(m.stage.paddingTop, 0, `[${contextLabel}] #canvas-stage não deve ter padding`);
      assert.equal(m.stage.boxShadow, 'none', `[${contextLabel}] #canvas-stage não deve ter boxShadow`);
      assert.ok(Math.abs(m.canvas.ratio - 16 / 9) < 0.02, `[${contextLabel}] #game-canvas deve manter 16:9 (obtido ${m.canvas.ratio})`);

      const assertInsideViewport = (r, name) => {
        assert.ok(r && r.width > 0 && r.height > 0, `[${contextLabel}] ${name} não visível`);
        assert.ok(
          r.top >= 0 && r.left >= 0 && r.bottom <= m.innerHeight && r.right <= m.innerWidth,
          `[${contextLabel}] ${name} cortado fora da viewport (${JSON.stringify(r)} vs ${m.innerWidth}x${m.innerHeight})`
        );
      };
      if (checkStartBtn) assertInsideViewport(m.startBtnRect, '#btn-start-run');
      if (checkNextStageBtn) assertInsideViewport(m.nextBtnRect, '#btn-next-stage');
    };

    const assertHudV5Layout = async (contextLabel, { expectSsjLevel = null, expectBoss = false } = {}) => {
      const h = await cdp.eval(`(() => {
        const hud = document.getElementById('hud-overlay');
        const vitals = document.querySelector('.hud-vitals');
        const vitalsCs = vitals ? getComputedStyle(vitals) : null;
        const hpGroup = document.querySelector('.hp-group');
        const dashGroup = document.querySelector('.dash-group');
        const hpRect = hpGroup ? hpGroup.getBoundingClientRect() : null;
        const dashRect = dashGroup ? dashGroup.getBoundingClientRect() : null;
        const weaknessBadge = document.getElementById('hud-weakness-badge');
        const ssjBadge = document.getElementById('hud-ssj-badge');
        const candiesList = document.getElementById('hud-candies-list');
        const energyCorner = document.querySelector('.hud-energy-corner');
        const energyVal = document.getElementById('hud-energy-value');
        const stageBox = document.querySelector('.hud-stage-box');
        const topControls = document.getElementById('top-controls');
        const bossBar = document.getElementById('hud-boss-bar');
        const canvasRect = document.getElementById('game-canvas')?.getBoundingClientRect();

        const rectObj = (el) => {
          if (!el || el.classList.contains('hidden')) return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        };

        return {
          hudHidden: hud?.classList.contains('hidden'),
          hudText: hud?.textContent || '',
          statsMiniExists: Boolean(document.getElementById('hud-stats-mini')),
          dashStatsExists: Boolean(document.querySelector('.hud-dash-stats')),
          candiesBoxExists: Boolean(document.querySelector('.hud-candies-box')),
          candiesCountExists: Boolean(document.getElementById('hud-candies-count')),
          vitalsHasPanelClass: vitals?.classList.contains('hud-panel') ?? false,
          vitalsStyle: vitalsCs ? {
            bg: vitalsCs.backgroundColor,
            borderW: parseFloat(vitalsCs.borderTopWidth) || 0,
            boxShadow: vitalsCs.boxShadow,
          } : null,
          hpRect: hpRect ? { top: hpRect.top, bottom: hpRect.bottom } : null,
          dashRect: dashRect ? { top: dashRect.top, bottom: dashRect.bottom } : null,
          weakness: weaknessBadge ? {
            hidden: weaknessBadge.classList.contains('hidden'),
            dataset: weaknessBadge.dataset.weakness || null,
            hasArrowDown: Boolean(weaknessBadge.querySelector('.hud-er-arrow-down')),
            tooltip: weaknessBadge.querySelector('.hud-er-tooltip')?.textContent?.trim() || '',
            ariaLabel: weaknessBadge.getAttribute('aria-label') || '',
          } : null,
          ssj: ssjBadge ? {
            hidden: ssjBadge.classList.contains('hidden'),
            dataset: ssjBadge.dataset.ssjLevel || null,
            hasArrowUp: Boolean(ssjBadge.querySelector('.hud-er-arrow-up')),
            text: ssjBadge.textContent?.trim() || '',
            tooltip: ssjBadge.querySelector('.hud-er-tooltip')?.textContent?.trim() || '',
          } : null,
          candiesInsideVitals: Boolean(vitals && candiesList && vitals.contains(candiesList)),
          energyInCorner: Boolean(energyCorner && energyVal && energyCorner.contains(energyVal)),
          energyCornerRect: rectObj(energyCorner),
          vitalsRect: rectObj(vitals),
          stageBoxRect: rectObj(stageBox),
          topControlsRect: rectObj(topControls),
          bossBarRect: rectObj(bossBar),
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          canvasRect: canvasRect ? { left: canvasRect.left, top: canvasRect.top, right: canvasRect.right, bottom: canvasRect.bottom } : null,
        };
      })()`);

      assert.equal(h.hudHidden, false, `[${contextLabel}] #hud-overlay deve estar visível`);
      assert.equal(h.statsMiniExists, false, `[${contextLabel}] #hud-stats-mini deve ter sido removido`);
      assert.equal(h.dashStatsExists, false, `[${contextLabel}] .hud-dash-stats antigo deve ter sido removido`);
      assert.equal(h.candiesBoxExists, false, `[${contextLabel}] .hud-candies-box antigo deve ter sido removido`);
      assert.equal(h.candiesCountExists, false, `[${contextLabel}] #hud-candies-count antigo deve ter sido removido`);
      assert.equal(/\b(VEL|FOR|REG|SOR)\b/.test(h.hudText), false, `[${contextLabel}] HUD não deve exibir VEL/FOR/REG/SOR`);

      assert.equal(h.vitalsHasPanelClass, false, `[${contextLabel}] .hud-vitals não deve ter .hud-panel`);
      assert.equal(h.vitalsStyle.bg, 'rgba(0, 0, 0, 0)', `[${contextLabel}] .hud-vitals deve ter fundo transparente`);
      assert.equal(h.vitalsStyle.borderW, 0, `[${contextLabel}] .hud-vitals não deve ter borda`);
      assert.equal(h.vitalsStyle.boxShadow, 'none', `[${contextLabel}] .hud-vitals não deve ter boxShadow`);

      assert.ok(h.hpRect && h.dashRect, `[${contextLabel}] Barras de Vida e Dash ausentes`);
      assert.ok(h.dashRect.top >= h.hpRect.bottom - 2, `[${contextLabel}] Dash deve ficar abaixo da Vida`);

      assert.ok(h.weakness && !h.weakness.hidden, `[${contextLabel}] #hud-weakness-badge visível`);
      assert.equal(h.weakness.hasArrowDown, true, `[${contextLabel}] #hud-weakness-badge deve ter .hud-er-arrow-down`);
      assert.match(h.weakness.tooltip, /Fraqueza:.*\(\+60% dano\)/i, `[${contextLabel}] Tooltip de fraqueza inválido`);

      assert.equal(h.candiesInsideVitals, true, `[${contextLabel}] #hud-candies-list deve estar dentro de .hud-vitals`);
      assert.equal(h.energyInCorner, true, `[${contextLabel}] #hud-energy-value deve estar dentro de .hud-energy-corner`);
      assert.ok(
        h.energyCornerRect &&
          h.energyCornerRect.right >= h.innerWidth - 60 &&
          h.energyCornerRect.bottom >= h.innerHeight - 60,
        `[${contextLabel}] .hud-energy-corner deve ficar no canto inferior direito`
      );

      assert.ok(h.stageBoxRect && h.topControlsRect, `[${contextLabel}] .hud-stage-box e #top-controls devem estar visíveis`);
      assert.ok(
        h.stageBoxRect.right <= h.topControlsRect.left - 4,
        `[${contextLabel}] .hud-stage-box (${h.stageBoxRect.right}) sobrepôs #top-controls (${h.topControlsRect.left})`
      );

      if (expectSsjLevel !== null && expectSsjLevel >= 1) {
        assert.ok(h.ssj && !h.ssj.hidden, `[${contextLabel}] #hud-ssj-badge deve estar visível`);
        assert.equal(h.ssj.dataset, String(expectSsjLevel));
        assert.equal(h.ssj.hasArrowUp, true, `[${contextLabel}] #hud-ssj-badge deve ter .hud-er-arrow-up`);
        assert.equal(h.ssj.text, SSJ_TIERS[expectSsjLevel].name);
      }

      if (expectBoss) {
        assert.ok(h.bossBarRect, `[${contextLabel}] #hud-boss-bar deve estar visível na Fase 10`);
        const overlapsVitals = !(
          h.bossBarRect.right <= h.vitalsRect.left ||
          h.bossBarRect.left >= h.vitalsRect.right ||
          h.bossBarRect.bottom <= h.vitalsRect.top ||
          h.bossBarRect.top >= h.vitalsRect.bottom
        );
        const overlapsStage = !(
          h.bossBarRect.right <= h.stageBoxRect.left ||
          h.bossBarRect.left >= h.stageBoxRect.right ||
          h.bossBarRect.bottom <= h.stageBoxRect.top ||
          h.bossBarRect.top >= h.stageBoxRect.bottom
        );
        assert.equal(overlapsVitals, false, `[${contextLabel}] #hud-boss-bar sobrepôs .hud-vitals`);
        assert.equal(overlapsStage, false, `[${contextLabel}] #hud-boss-bar sobrepôs .hud-stage-box`);
      }
    };

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push(p.args?.map((a) => a.value ?? a.description).join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      pageExceptions.push(p.exceptionDetails?.text || JSON.stringify(p.exceptionDetails));
    });
    cdp.on('Network.loadingFailed', (p) => {
      networkFailures.push({ errorText: p.errorText, type: p.type });
    });

    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const origEllipse = CanvasRenderingContext2D.prototype.ellipse;
        const origClearRect = CanvasRenderingContext2D.prototype.clearRect;
        const origFill = CanvasRenderingContext2D.prototype.fill;
        const origStroke = CanvasRenderingContext2D.prototype.stroke;
        let currentEntity = null;
        let frameEntities = [];
        let drawCapture = null;
        let pendingHaloEllipse = false;

        const resetDrawCapture = () => ({
          fillStyles: new Set(),
          strokeStyles: new Set(),
          rockStrokes: 0,
          haloEllipsesAboveHead: 0,
        });

        CanvasRenderingContext2D.prototype.clearRect = function(x, y, w, h) {
          if (this.canvas && this.canvas.id === 'game-canvas' && w === 1280 && h === 720) {
            if (currentEntity) frameEntities.push(currentEntity);
            if (frameEntities.length > 0) {
              const playerEnt = frameEntities.find((e) => !e.isEnemy) || null;
              const enemyEnts = frameEntities.filter((e) => e.isEnemy);
              window.__qaRenderSnapshot = { player: playerEnt, enemies: enemyEnts };
            }
            if (window.__qaTrackDraws && drawCapture) {
              window.__qaLastDrawCapture = {
                fillStyles: [...drawCapture.fillStyles],
                strokeStyles: [...drawCapture.strokeStyles],
                rockStrokes: drawCapture.rockStrokes,
                haloEllipsesAboveHead: drawCapture.haloEllipsesAboveHead,
              };
            }
            drawCapture = window.__qaTrackDraws ? resetDrawCapture() : null;
            pendingHaloEllipse = false;
            frameEntities = [];
            currentEntity = null;
          }
          return origClearRect.call(this, x, y, w, h);
        };

        CanvasRenderingContext2D.prototype.ellipse = function(x, y, rx, ry, ...rest) {
          if (
            this.canvas &&
            this.canvas.id === 'game-canvas' &&
            typeof this.fillStyle === 'string' &&
            this.fillStyle.startsWith('rgba(5, 4, 14,') &&
            ry > 0 &&
            Math.abs(rx / ry - 20 / 8.5) < 0.05
          ) {
            if (currentEntity) frameEntities.push(currentEntity);
            const unitScale = rx / 20;
            currentEntity = { x, y: y - 20 * unitScale, isEnemy: false, sawHpBg: false };
            pendingHaloEllipse = false;
          } else if (
            drawCapture &&
            currentEntity &&
            !currentEntity.isEnemy &&
            this.canvas &&
            this.canvas.id === 'game-canvas'
          ) {
            const m = this.getTransform();
            const worldX = m.a * x + m.c * y + m.e;
            const worldY = m.b * x + m.d * y + m.f;
            if (
              Math.abs(worldX - currentEntity.x) < 35 &&
              worldY < currentEntity.y - 34 &&
              rx > ry * 1.3 &&
              ry < 16
            ) {
              pendingHaloEllipse = true;
            }
          }
          return origEllipse.call(this, x, y, rx, ry, ...rest);
        };

        CanvasRenderingContext2D.prototype.fill = function(...args) {
          if (this.canvas && this.canvas.id === 'game-canvas') {
            if (drawCapture && typeof this.fillStyle === 'string') {
              drawCapture.fillStyles.add(this.fillStyle.toLowerCase());
            }
            if (currentEntity) {
              if (typeof this.fillStyle === 'string' && this.fillStyle.startsWith('rgba(10, 8, 20,')) {
                currentEntity.sawHpBg = true;
              } else if (
                currentEntity.sawHpBg &&
                (this.fillStyle === '#f97316' || this.fillStyle === '#ef4444' || this.fillStyle === '#d946ef')
              ) {
                currentEntity.isEnemy = true;
                frameEntities.push(currentEntity);
                currentEntity = null;
              }
            }
          }
          pendingHaloEllipse = false;
          return origFill.apply(this, args);
        };

        CanvasRenderingContext2D.prototype.stroke = function(...args) {
          if (drawCapture && this.canvas && this.canvas.id === 'game-canvas') {
            if (pendingHaloEllipse) {
              drawCapture.haloEllipsesAboveHead += 1;
              pendingHaloEllipse = false;
            }
            if (typeof this.strokeStyle === 'string') {
              const st = this.strokeStyle.toLowerCase();
              drawCapture.strokeStyles.add(st);
              if (st === '#7dd3fc') {
                drawCapture.rockStrokes += 1;
              }
            }
          }
          return origStroke.apply(this, args);
        };
      })();`,
    });

    const subUrl = `http://127.0.0.1:${httpCtx.port}/cozycrazygame/index.html`;
    await cdp.send('Page.navigate', { url: subUrl });

    // Aguarda boot e carregamento inicial + preload de imagens
    await waitFor(
      () =>
        cdp.eval(
          `Boolean(document.getElementById('btn-start-run')) && document.querySelectorAll('#creator-controls .creator-control-row').length >= 7`
        ),
      15000,
      100,
      'TITLE_CREATOR pronto'
    );
    await sleep(1200);

    // Verifica canvas aspect ratio 16/9, tela cheia e zero scrollbar em TITLE_CREATOR (1280x720)
    await assertFullScreenNoScroll('1280x720 TITLE_CREATOR (inicial)', { checkStartBtn: true });
    const layoutMetrics = await cdp.eval(`(() => {
      const c = document.getElementById('game-canvas');
      const r = c.getBoundingClientRect();
      const pc = document.getElementById('creator-preview-canvas');
      const pctx = pc.getContext('2d');
      const img = pctx.getImageData(0, 0, pc.width, pc.height).data;
      let nonZero = 0;
      for (let i = 3; i < img.length; i += 4) if (img[i] > 0) nonZero++;
      return { width: r.width, height: r.height, ratio: r.width / r.height, previewPixels: nonZero };
    })()`);
    assert.ok(Math.abs(layoutMetrics.ratio - 16 / 9) < 0.02, `Aspect ratio inválido: ${layoutMetrics.ratio}`);
    assert.ok(layoutMetrics.previewPixels > 100, 'Preview do monstro no criador não renderizou');

    // Helper para cliques reais via DOM + gesto de usuário CDP
    const clickButton = async (selector) => {
      const box = await cdp.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, disabled: el.disabled };
      })()`);
      assert.ok(box && !box.disabled, `Botão indisponível/desabilitado: ${selector}`);
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: box.x,
        y: box.y,
      });
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: box.x,
        y: box.y,
        button: 'left',
        clickCount: 1,
      });
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: box.x,
        y: box.y,
        button: 'left',
        clickCount: 1,
      });
    };

    // 5.1 TITLE_CREATOR: Aleatório + Sortear Bala Única (R3) + Legenda E + Iniciar
    const creatorLegendText = await cdp.eval(
      `document.querySelector('#screen-title-creator .controls-legend-card')?.innerText || ''`
    );
    assert.match(creatorLegendText, /Interagir.*Orbe SSJ/);
    assert.match(creatorLegendText, /\bE\b/);

    const drawBtnBefore = await cdp.eval(`(() => {
      const b = document.getElementById('btn-draw-starter-candy');
      return b ? { disabled: b.disabled, text: b.textContent.trim() } : null;
    })()`);
    assert.ok(drawBtnBefore && drawBtnBefore.disabled === false, 'Botão de sorteio deve iniciar habilitado');

    await clickButton('#btn-randomize');
    await sleep(100);
    await clickButton('#btn-draw-starter-candy');
    await sleep(100);

    const drawBtnAfter = await cdp.eval(`(() => {
      const b = document.getElementById('btn-draw-starter-candy');
      const r = b.getBoundingClientRect();
      return { disabled: b.disabled, text: b.textContent.trim(), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    assert.equal(drawBtnAfter.disabled, true, 'R3: #btn-draw-starter-candy deve ficar disabled após 1 sorteio');
    assert.equal(drawBtnAfter.text, 'Bala Sorteada', 'v4: texto deve mudar para "Bala Sorteada" (sem emoji/símbolo)');

    const starterDrawn = await cdp.eval(
      `!document.querySelector('#creator-candy-preview .candy-placeholder') && document.getElementById('creator-candy-preview').innerText.trim().length > 5`
    );
    assert.equal(starterDrawn, true, 'Bala inicial não foi exibida após sorteio');

    const starterCandyText = await cdp.eval(
      `document.getElementById('creator-candy-preview').innerText`
    );

    // Tenta clicar novamente em #btn-draw-starter-candy e confirma que NÃO re-sorteia
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: drawBtnAfter.x, y: drawBtnAfter.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: drawBtnAfter.x, y: drawBtnAfter.y, button: 'left', clickCount: 1 });
    await cdp.eval(`document.getElementById('btn-draw-starter-candy').click()`);
    await sleep(60);
    const afterSecondAttempt = await cdp.eval(`(() => {
      const b = document.getElementById('btn-draw-starter-candy');
      return { disabled: b.disabled, text: b.textContent.trim(), preview: document.getElementById('creator-candy-preview').innerText };
    })()`);
    assert.equal(afterSecondAttempt.disabled, true);
    assert.equal(afterSecondAttempt.text, 'Bala Sorteada');
    assert.equal(afterSecondAttempt.preview, starterCandyText, 'R3: segundo clique não pode re-sortear bala inicial');
    const creatorWeakness = await cdp.eval(`(() => {
      const badge = document.querySelector('#creator-candy-preview .candy-weakness-badge');
      return badge ? { text: badge.textContent.trim(), weakness: badge.dataset.weakness || null } : null;
    })()`);
    assert.ok(creatorWeakness, 'Badge de fraqueza elemental não exibido no sorteio da bala inicial');
    assert.ok(
      ELEMENT_KEYS.includes(creatorWeakness.weakness),
      `data-weakness inválido no criador: ${creatorWeakness.weakness}`
    );
    assert.match(creatorWeakness.text, /Fraqueza da Run:.*\+60% dano/);
    await assertFullScreenNoScroll('1280x720 TITLE_CREATOR (após sortear bala)', { checkStartBtn: true });
    const hasPhantomStarter = /Fantasma/i.test(starterCandyText);
    const starterDashDist = hasPhantomStarter ? 175 : 140;

    // Test Mute toggle via #btn-mute (também confirma gesto de usuário)
    await clickButton('#btn-mute');
    assert.equal(await cdp.eval(`document.getElementById('btn-mute').getAttribute('aria-pressed')`), 'true');
    await clickButton('#btn-mute');
    assert.equal(await cdp.eval(`document.getElementById('btn-mute').getAttribute('aria-pressed')`), 'false');

    await clickButton('#btn-start-run');
    await waitFor(
      () =>
        cdp.eval(
          `!document.getElementById('screen-narrative').classList.contains('hidden') && document.getElementById('screen-title-creator').classList.contains('hidden')`
        ),
      5000,
      50,
      'NARRATIVE_INTRO visível'
    );

    // 5.2 NARRATIVE_INTRO -> PLAYING
    await clickButton('#btn-narrative-continue');
    await waitFor(
      () =>
        cdp.eval(
          `!document.getElementById('hud-overlay').classList.contains('hidden') && !document.getElementById('btn-pause').classList.contains('hidden')`
        ),
      5000,
      50,
      'PLAYING HUD visível'
    );

    const initialStageLabel = await cdp.eval(`document.getElementById('hud-stage-label').textContent`);
    assert.match(initialStageLabel, /^Fase 1\/10/);

    const hudWeakness = await cdp.eval(`(() => {
      const badge = document.getElementById('hud-weakness-badge');
      return badge ? {
        hidden: badge.classList.contains('hidden'),
        text: badge.textContent.trim(),
        tooltip: badge.querySelector('.hud-er-tooltip')?.textContent?.trim() || '',
        hasArrowDown: Boolean(badge.querySelector('.hud-er-arrow-down')),
        ariaLabel: badge.getAttribute('aria-label') || '',
        weakness: badge.dataset.weakness || null,
      } : null;
    })()`);
    assert.ok(hudWeakness && !hudWeakness.hidden, 'Badge fixo #hud-weakness-badge não visível na HUD');
    assert.equal(hudWeakness.weakness, creatorWeakness.weakness, 'Fraqueza na HUD divergiu da bala inicial');
    assert.equal(hudWeakness.hasArrowDown, true, 'v5: #hud-weakness-badge deve possuir .hud-er-arrow-down');
    assert.match(hudWeakness.tooltip, /Fraqueza:.*\(\+60% dano\)/i);
    assert.match(hudWeakness.ariaLabel, /Fraqueza:.*\(\+60% dano\)/i);

    await assertFullScreenNoScroll('1280x720 PLAYING');
    await assertHudV5Layout('1280x720 PLAYING');

    // v5: Verifica HUD dark-cute (.hud-stage-box/.hud-panel, .hud-boss-wrap, .hud-er-icon, .hud-candy-slot sem backdropFilter, borda #070508, boxShadow sólida),
    // ausência de .hud-controls-hint e #hud-stats-mini em PLAYING, legendas presentes no Criador e Pausa, e #hud-ssj-badge oculto
    const hudStyleCheck = await cdp.eval(`(() => {
      const panelCount = document.querySelectorAll('.hud-panel').length;
      const targets = [
        ...document.querySelectorAll('.hud-panel'),
        document.querySelector('.hud-boss-wrap'),
        document.getElementById('hud-weakness-badge'),
        ...document.querySelectorAll('#hud-candies-list .hud-candy-slot'),
      ].filter(Boolean);
      const styles = targets.map((el) => {
        const cs = getComputedStyle(el);
        return {
          cls: el.className,
          backdropFilter: cs.backdropFilter || cs.webkitBackdropFilter || 'none',
          borderTopColor: cs.borderTopColor,
          borderTopWidth: parseFloat(cs.borderTopWidth) || 0,
          boxShadow: cs.boxShadow,
        };
      });
      const controlsHintCount = document.querySelectorAll('.hud-controls-hint').length;
      const creatorLegend = document.querySelector('#screen-title-creator .controls-legend-card');
      const pauseLegend = document.querySelector('#screen-pause .controls-legend-card');
      const ssjBadgeHidden = document.getElementById('hud-ssj-badge')?.classList.contains('hidden');
      return {
        panelCount,
        styles,
        controlsHintCount,
        hasCreatorLegend: Boolean(creatorLegend),
        hasPauseLegend: Boolean(pauseLegend),
        pauseLegendText: pauseLegend?.textContent || '',
        ssjBadgeHidden,
      };
    })()`);
    assert.equal(hudStyleCheck.ssjBadgeHidden, true, '#hud-ssj-badge deve iniciar oculto em ssjLevel=0');
    assert.equal(hudStyleCheck.controlsHintCount, 0, 'v4: .hud-controls-hint não deve existir durante PLAYING');
    assert.equal(hudStyleCheck.hasCreatorLegend, true, 'v4: #screen-title-creator .controls-legend-card ausente');
    assert.equal(hudStyleCheck.hasPauseLegend, true, 'v4: #screen-pause .controls-legend-card ausente');
    assert.match(hudStyleCheck.pauseLegendText, /\bE\b/);
    assert.match(hudStyleCheck.pauseLegendText, /Interagir/);
    assert.ok(hudStyleCheck.panelCount >= 1, 'Painel .hud-panel (.hud-stage-box) não encontrado na HUD');
    assert.ok(hudStyleCheck.styles.length >= 3, 'Elementos dark-cute da HUD v5 não encontrados');
    for (const s of hudStyleCheck.styles) {
      assert.equal(s.backdropFilter, 'none', `v4/v5: backdropFilter deve ser 'none' em "${s.cls}"`);
      assert.equal(
        s.borderTopColor,
        'rgb(7, 5, 8)',
        `v4/v5: borda de tinta #070508 esperada em "${s.cls}", obtido ${s.borderTopColor}`
      );
      assert.ok(s.borderTopWidth >= 2, `v4/v5: largura de borda de tinta insuficiente em "${s.cls}": ${s.borderTopWidth}`);
      assert.notEqual(s.boxShadow, 'none', `v4/v5: boxShadow sólida deve estar definida em "${s.cls}"`);
    }

    // 5.3 Pause & Resume (#btn-pause e tecla Escape) + legenda visível na pausa
    await clickButton('#btn-pause');
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-pause').classList.contains('hidden')`),
      3000,
      50,
      'Pause modal aberto via #btn-pause'
    );
    const pauseLegendVisible = await cdp.eval(`(() => {
      const el = document.querySelector('#screen-pause .controls-legend-card');
      return el ? { text: el.innerText, height: el.getBoundingClientRect().height } : null;
    })()`);
    assert.ok(pauseLegendVisible && pauseLegendVisible.height > 20, 'v4: legenda de controles deve estar visível no modal de pausa');
    assert.match(pauseLegendVisible.text, /Interagir/);
    await clickButton('#btn-resume');
    await waitFor(
      () => cdp.eval(`document.getElementById('screen-pause').classList.contains('hidden')`),
      3000,
      50,
      'Pause modal fechado via #btn-resume'
    );
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      code: 'Escape',
      key: 'Escape',
      windowsVirtualKeyCode: 27,
    });
    await cdp.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      code: 'Escape',
      key: 'Escape',
      windowsVirtualKeyCode: 27,
    });
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-pause').classList.contains('hidden')`),
      3000,
      50,
      'Pause modal aberto via Escape'
    );
    await clickButton('#btn-resume');
    await waitFor(
      () => cdp.eval(`document.getElementById('screen-pause').classList.contains('hidden')`),
      3000,
      50,
      'Pause modal fechado após Escape'
    );

    // 5.4 Combate real: movimentação WASD, Dash (ShiftLeft), Golpe físico em arco (mouse + Space)
    const canvasRect = await cdp.eval(`(() => {
      const r = document.getElementById('game-canvas').getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    })()`);

    const sendKey = async (type, code, key) => {
      await cdp.send('Input.dispatchKeyEvent', {
        type,
        code,
        key,
        windowsVirtualKeyCode: code === 'Space' ? 32 : code === 'ShiftLeft' ? 16 : code.charCodeAt(3),
      });
    };

    // Testa Dash parado com ShiftLeft mirando para a direita
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: canvasRect.left + canvasRect.width * 0.8,
      y: canvasRect.top + canvasRect.height * 0.5,
    });
    await sleep(40);
    await sendKey('keyDown', 'ShiftLeft', 'Shift');
    await sleep(40);
    await sendKey('keyUp', 'ShiftLeft', 'Shift');
    const dashTextAfterDash = await cdp.eval(`document.getElementById('hud-dash-text').textContent`);
    assert.notEqual(dashTextAfterDash, 'Pronto', 'Dash não entrou em cooldown após ShiftLeft');
    await sleep(180);

    let stage1Cleared = false;
    let maxKillsObserved = 0;
    let maxEnergyObserved = 0;
    const combatStart = Date.now();
    const heldMoveKeys = new Set();

    const setMoveVector = async (dx, dy) => {
      const desired = new Set();
      if (dx < -0.25) desired.add('KeyA');
      if (dx > 0.25) desired.add('KeyD');
      if (dy < -0.25) desired.add('KeyW');
      if (dy > 0.25) desired.add('KeyS');

      for (const k of [...heldMoveKeys]) {
        if (!desired.has(k)) {
          await sendKey('keyUp', k, k.slice(3).toLowerCase());
          heldMoveKeys.delete(k);
        }
      }
      for (const k of desired) {
        if (!heldMoveKeys.has(k)) {
          await sendKey('keyDown', k, k.slice(3).toLowerCase());
          heldMoveKeys.add(k);
        }
      }
    };

    await sendKey('keyDown', 'Space', ' ');
    const dashCooldownMs = hasPhantomStarter ? 1250 : 1650;
    let lastDashAt = Date.now();
    let lastRemaining = 25;
    let lastHpText = '';
    let stageClearObservedAt = null;
    let stageClearDelayMs = null;

    while (Date.now() - combatStart < 85000) {
      const state = await cdp.eval(`(() => {
        const rewardVisible = !document.getElementById('screen-stage-reward').classList.contains('hidden');
        const endVisible = !document.getElementById('screen-end').classList.contains('hidden');
        const pauseBtnHidden = document.getElementById('btn-pause').classList.contains('hidden');
        const remaining = Number(document.getElementById('hud-enemies-remaining').textContent);
        const energy = Number(document.getElementById('hud-energy-value').textContent);
        const hpText = document.getElementById('hud-hp-text').textContent;
        const snap = window.__qaRenderSnapshot || { player: null, enemies: [] };
        return { rewardVisible, endVisible, pauseBtnHidden, remaining, energy, hpText, snap };
      })()`);

      maxKillsObserved = Math.max(maxKillsObserved, 25 - state.remaining);
      maxEnergyObserved = Math.max(maxEnergyObserved, state.energy);
      lastRemaining = state.remaining;
      lastHpText = state.hpText;

      if (state.rewardVisible) {
        stage1Cleared = true;
        if (stageClearObservedAt !== null) {
          stageClearDelayMs = Date.now() - stageClearObservedAt;
        }
        break;
      }
      if (state.endVisible) {
        await sendKey('keyUp', 'Space', ' ');
        await setMoveVector(0, 0);
        throw new Error(
          `Jogador morreu antes de concluir a Fase 1 (kills=${maxKillsObserved}, energy=${maxEnergyObserved}, hp=${state.hpText})`
        );
      }

      // R2: Quando os 25 inimigos são derrotados, a transição de 3.0s mantém #screen-stage-reward oculto
      if (state.remaining === 0 && state.pauseBtnHidden) {
        if (stageClearObservedAt === null) {
          stageClearObservedAt = Date.now();
          await sendKey('keyUp', 'Space', ' ');
          await setMoveVector(0, 0);
        }
        await sleep(80);
        continue;
      }

      const px = state.snap.player?.x ?? 640;
      const py = state.snap.player?.y ?? 360;
      const targets = state.snap.enemies || [];

      let aimX = 640;
      let aimY = 360;
      let desiredDx = 0;
      let desiredDy = 0;
      let dangerClose = false;

      if (targets.length > 0) {
        let closest = targets[0];
        let bestDist = Infinity;
        let repulseX = 0;
        let repulseY = 0;
        let closeCount = 0;

        for (const t of targets) {
          const dx = t.x - px;
          const dy = t.y - py;
          const d = Math.hypot(dx, dy) || 1;
          if (d < bestDist) {
            bestDist = d;
            closest = t;
          }
          if (d < 92) closeCount += 1;
          if (d < 145) {
            const weight = Math.pow((145 - d) / 145, 2.0) * 1.4;
            repulseX -= (dx / d) * weight;
            repulseY -= (dy / d) * weight;
          }
        }

        aimX = closest.x;
        aimY = closest.y;
        dangerClose = bestDist < 68 || (closeCount >= 2 && bestDist < 82);

        const offX = px - 640;
        const offY = py - 360;
        const ellipR = Math.hypot(offX / 380, offY / 200) || 0.01;
        const orbitTx = -offY / (Math.hypot(offX, offY) || 1);
        const orbitTy = offX / (Math.hypot(offX, offY) || 1);
        const radialPull = ellipR > 0.95 ? Math.min(1.2, (ellipR - 0.95) * 2.0) : 0;
        const centerPullX = (-offX / (Math.hypot(offX, offY) || 1)) * radialPull;
        const centerPullY = (-offY / (Math.hypot(offX, offY) || 1)) * radialPull;

        if (bestDist > 90 && closeCount <= 1) {
          desiredDx = (closest.x - px) / bestDist + repulseX * 0.45 + orbitTx * 0.15;
          desiredDy = (closest.y - py) / bestDist + repulseY * 0.45 + orbitTy * 0.15;
        } else if (bestDist < 74 || closeCount >= 2) {
          const rx = Math.hypot(repulseX, repulseY) > 0.05 ? repulseX : -(closest.x - px) / bestDist;
          const ry = Math.hypot(repulseX, repulseY) > 0.05 ? repulseY : -(closest.y - py) / bestDist;
          desiredDx = rx + orbitTx * 0.48 + centerPullX;
          desiredDy = ry + orbitTy * 0.48 + centerPullY;
        } else {
          desiredDx = orbitTx * 0.55 + repulseX * 0.4 + centerPullX * 0.6;
          desiredDy = orbitTy * 0.55 + repulseY * 0.4 + centerPullY * 0.6;
        }

        if (px < 120) desiredDx += 1.2;
        if (px > 1160) desiredDx -= 1.2;
        if (py < 120) desiredDy += 1.2;
        if (py > 600) desiredDy -= 1.2;
      } else {
        desiredDx = 640 - px;
        desiredDy = 360 - py;
      }

      const dlen = Math.hypot(desiredDx, desiredDy);
      if (dlen > 0.05) {
        desiredDx /= dlen;
        desiredDy /= dlen;
      } else {
        desiredDx = 0;
        desiredDy = 0;
      }

      await setMoveVector(desiredDx, desiredDy);

      const mx = canvasRect.left + (aimX / 1280) * canvasRect.width;
      const my = canvasRect.top + (aimY / 720) * canvasRect.height;
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mx, y: my });

      const now = Date.now();
      if (dangerClose && now - lastDashAt > dashCooldownMs && dlen > 0.5) {
        lastDashAt = now;
        await sleep(15);
        await sendKey('keyDown', 'ShiftLeft', 'Shift');
        await sleep(25);
        await sendKey('keyUp', 'ShiftLeft', 'Shift');
      }

      await sleep(40);
    }

    await sendKey('keyUp', 'Space', ' ');
    await setMoveVector(0, 0);

    assert.ok(maxKillsObserved > 0, 'Nenhum inimigo foi derrotado em combate');
    assert.ok(maxEnergyObserved > 0, 'Nenhuma Energia Maligna foi coletada');
    assert.equal(
      stage1Cleared,
      true,
      `Fase 1 não concluiu para STAGE_REWARD dentro do tempo limite (remaining=${lastRemaining}, kills=${maxKillsObserved}, energy=${maxEnergyObserved}, hp=${lastHpText})`
    );
    if (stageClearDelayMs !== null) {
      assert.ok(
        stageClearDelayMs >= 2000,
        `R2: #screen-stage-reward abriu rápido demais (${stageClearDelayMs}ms < 2000ms) após concluir a Fase 1`
      );
    }

    // 5.5 STAGE_REWARD -> UPGRADE_SHOP
    const rewardTitle = await cdp.eval(`document.getElementById('reward-stage-title').textContent`);
    assert.match(rewardTitle, /Fase 1\/10/);

    await clickButton('#btn-reward-continue');
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-upgrade-shop').classList.contains('hidden')`),
      5000,
      50,
      'UPGRADE_SHOP visível'
    );
    await assertFullScreenNoScroll('1280x720 UPGRADE_SHOP', { checkNextStageBtn: true });

    const energyBeforeShop = await cdp.eval(`Number(document.getElementById('shop-energy-display').textContent)`);
    assert.ok(energyBeforeShop >= 50, `Energia insuficiente para testar compras: ${energyBeforeShop}`);

    // Compra 1 nível de Sorte (luck) e 1 nível de Força (force)
    await clickButton('#shop-stats-grid button[data-stat="luck"]');
    await sleep(80);
    await clickButton('#shop-stats-grid button[data-stat="force"]');
    await sleep(80);

    const energyAfterShop = await cdp.eval(`Number(document.getElementById('shop-energy-display').textContent)`);
    assert.equal(energyAfterShop, energyBeforeShop - 50, 'Desconto de Energia Maligna na loja incorreto');

    // Avança para Fase 2
    await clickButton('#btn-next-stage');
    await waitFor(
      () =>
        cdp.eval(
          `!document.getElementById('hud-overlay').classList.contains('hidden') && /^Fase 2\\/10/.test(document.getElementById('hud-stage-label').textContent)`
        ),
      5000,
      50,
      'Fase 2 iniciada'
    );

    // 5.6 Deixa inimigos derrotarem o jogador na Fase 2 para testar transição 3s + GAME_OVER + localStorage + confissão de Sorte
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-end').classList.contains('hidden')`),
      36000,
      200,
      'Tela GAME_OVER após derrota na Fase 2'
    );

    const endCheck = await cdp.eval(`(() => {
      const title = document.getElementById('end-title').textContent;
      const recordsText = document.getElementById('end-records').innerText;
      const raw = localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
      return { title, recordsText, saved: raw ? JSON.parse(raw) : null };
    })()`);

    assert.ok(endCheck.saved, 'localStorage não foi salvo no fim da run');
    assert.equal(endCheck.saved.bestStage, 2);
    assert.equal(endCheck.saved.lastRun.energySpentOnLuck, 25);
    assert.equal(endCheck.saved.lastRun.luckLevel, 2);
    assert.match(endCheck.recordsText, /Sorte até o nível 2/);

    // Reinicia para TITLE_CREATOR e confirma banner de recorde atualizado + R3 botão reabilitado
    await clickButton('#btn-restart-run');
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-title-creator').classList.contains('hidden')`),
      5000,
      50,
      'Retorno ao TITLE_CREATOR'
    );
    const banner = await cdp.eval(`document.getElementById('creator-best-record').textContent`);
    assert.match(banner, /Melhor Fase: 2\/10/);

    const drawBtnReset = await cdp.eval(`(() => {
      const b = document.getElementById('btn-draw-starter-candy');
      return b ? { disabled: b.disabled, text: b.textContent.trim() } : null;
    })()`);
    assert.equal(drawBtnReset?.disabled, false, 'R3: #btn-draw-starter-candy deve reabilitar ao reiniciar run');
    assert.match(drawBtnReset?.text || '', /Sortear Bala Inicial/);
    await clickButton('#btn-draw-starter-candy');
    await sleep(80);
    const drawBtnRelocked = await cdp.eval(`(() => {
      const b = document.getElementById('btn-draw-starter-candy');
      return b ? { disabled: b.disabled, text: b.textContent.trim() } : null;
    })()`);
    assert.equal(drawBtnRelocked?.disabled, true, 'R3: botão deve travar novamente após 1 sorteio na nova run');
    assert.equal(drawBtnRelocked?.text, 'Bala Sorteada');

    // Normal mode must NOT expose __qaHarness
    const hasQaInNormal = await cdp.eval(`Boolean(window.__qaHarness)`);
    assert.equal(hasQaInNormal, false, 'window.__qaHarness não deve existir fora de ?qa=1');

    // 5.7 Verificação v2/v3 via ?qa=1: R1 Fade Proximidade, R4 SSJ 1..5, R2 Transições 3s, Fase 5 Poças e Fase 10 Chefe Fase 2
    await cdp.send('Page.navigate', { url: `${subUrl}?qa=1` });
    await waitFor(
      () => cdp.eval(`Boolean(window.__qaHarness)`),
      10000,
      100,
      'window.__qaHarness disponível em ?qa=1'
    );

    // R1: Fade automático por proximidade na HUD (.hud-vitals)
    await cdp.eval(`window.__qaHarness.jumpToStage(0, { starterCandyId: 'candy_titan', hp: 500 })`);
    const centerHudCheck = await waitFor(
      () =>
        cdp.eval(`(() => {
          const v = document.querySelector('.hud-vitals');
          if (!v || document.getElementById('hud-overlay').classList.contains('hidden')) return null;
          return { hasFade: v.classList.contains('hud-proximity-fade'), opacity: Number(getComputedStyle(v).opacity) };
        })()`),
      3000,
      40,
      'HUD no centro sem fade'
    );
    assert.equal(centerHudCheck.hasFade, false, 'R1: .hud-vitals não deve ter fade com jogador no centro');

    await cdp.eval(`(() => { const st = window.__qaHarness.getState(); st.player.x = 120; st.player.y = 85; })()`);
    const nearHudCheck = await waitFor(
      () =>
        cdp.eval(`(() => {
          const v = document.querySelector('.hud-vitals');
          if (!v || !v.classList.contains('hud-proximity-fade')) return null;
          const op = Number(getComputedStyle(v).opacity);
          return Math.abs(op - 0.22) < 0.06 ? { hasFade: true, opacity: op } : null;
        })()`),
      3000,
      40,
      'R1: .hud-vitals com fade de proximidade (~0.22)'
    );
    assert.equal(nearHudCheck.hasFade, true);

    await cdp.eval(`(() => { const st = window.__qaHarness.getState(); st.player.x = 1200; st.player.y = 665; })()`);
    const nearEnergyCornerCheck = await waitFor(
      () =>
        cdp.eval(`(() => {
          const ec = document.querySelector('.hud-energy-corner');
          if (!ec || !ec.classList.contains('hud-proximity-fade')) return null;
          const op = Number(getComputedStyle(ec).opacity);
          return Math.abs(op - 0.22) < 0.06 ? { hasFade: true, opacity: op } : null;
        })()`),
      3000,
      40,
      'v5: .hud-energy-corner com fade de proximidade (~0.22)'
    );
    assert.equal(nearEnergyCornerCheck.hasFade, true);

    await cdp.eval(`(() => { const st = window.__qaHarness.getState(); st.player.x = 640; st.player.y = 360; })()`);
    const awayHudCheck = await waitFor(
      () =>
        cdp.eval(`(() => {
          const v = document.querySelector('.hud-vitals');
          const ec = document.querySelector('.hud-energy-corner');
          if (!v || !ec || v.classList.contains('hud-proximity-fade') || ec.classList.contains('hud-proximity-fade')) return null;
          const opV = Number(getComputedStyle(v).opacity);
          const opE = Number(getComputedStyle(ec).opacity);
          return opV > 0.9 && opE > 0.9 ? { hasFade: false, opV, opE } : null;
        })()`),
      3000,
      40,
      'R1/v5: .hud-vitals e .hud-energy-corner removem fade ao afastar para o centro'
    );
    assert.equal(awayHudCheck.hasFade, false);

    // v4 SSJ Gating: Fases 1 e 2 (id < 3) NUNCA geram Orbe SSJ
    for (const blockedStageIdx of [0, 1]) {
      const gated = await cdp.eval(`(() => {
        window.__qaHarness.jumpToStage(${blockedStageIdx}, {
          starterCandyId: 'candy_reach',
          evilEnergy: 3000,
          ssjLevel: 0,
          ssjTransformCount: 0,
          hp: 500,
        });
        const orbRes = window.__qaHarness.spawnSsjOrb({ x: 640, y: 360 });
        const st = window.__qaHarness.getState();
        return { stageId: st.activeStageConfig?.id, orbRes, activeSsjOrb: st.activeSsjOrb };
      })()`);
      assert.equal(gated.stageId, blockedStageIdx + 1);
      assert.equal(gated.orbRes, null, `v4: spawnSsjOrb deve retornar null na Fase ${blockedStageIdx + 1}`);
      assert.equal(gated.activeSsjOrb, null, `v4: nenhum Orbe SSJ deve nascer na Fase ${blockedStageIdx + 1}`);
    }

    // R4 / v4: Orbe SSJ na Fase 3 (stageIndex 2) — energia insuficiente e expiração 20s
    await cdp.eval(`window.__qaHarness.jumpToStage(2, { starterCandyId: 'candy_reach', evilEnergy: 10, ssjLevel: 0, ssjTransformCount: 0, hp: 500, spawnSsjOrb: { x: 640, y: 360 } })`);
    const orbDefaultInfo = await cdp.eval(`window.__qaHarness.getState().activeSsjOrb`);
    assert.equal(orbDefaultInfo?.duration, 20);
    assert.equal(orbDefaultInfo?.nextLevel, 1);
    assert.equal(orbDefaultInfo?.cost, getSsjOrbCost(2, 1));
    await sendKey('keyDown', 'KeyE', 'e');
    await sleep(30);
    await sendKey('keyUp', 'KeyE', 'e');
    await sleep(120);
    const orbInsuffAfter = await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      return {
        ssjLevel: st.runState.ssjLevel,
        ssjTransformCount: st.runState.ssjTransformCount,
        ssjTransformedThisStage: st.runState.ssjTransformedThisStage,
        energy: st.runState.evilEnergy,
        hasOrb: Boolean(st.activeSsjOrb),
      };
    })()`);
    assert.equal(orbInsuffAfter.ssjLevel, 0, 'R4: não deve transformar sem Energia Maligna suficiente');
    assert.equal(orbInsuffAfter.ssjTransformCount, 0);
    assert.equal(orbInsuffAfter.ssjTransformedThisStage, false);
    assert.equal(orbInsuffAfter.energy, 10);
    assert.equal(orbInsuffAfter.hasOrb, true);

    // Expiração do Orbe SSJ quando remaining chega a 0
    await cdp.eval(`window.__qaHarness.spawnSsjOrb({ x: 640, y: 360, remaining: 0.2 })`);
    await waitFor(
      () => cdp.eval(`window.__qaHarness.getState().activeSsjOrb === null`),
      2500,
      40,
      'R4: expiração do Orbe SSJ'
    );

    // v4: Evolução sequencial 0 -> 1 -> 2 -> 3 -> 4 -> 5 ao longo das Fases 3..7 (1 transformação por fase)
    await cdp.eval(`window.__qaHarness.jumpToStage(2, { starterCandyId: 'candy_reach', evilEnergy: 3000, ssjLevel: 0, ssjTransformCount: 0, hp: 500 })`);
    for (let targetLvl = 1; targetLvl <= SSJ_MAX_LEVEL; targetLvl += 1) {
      const stageIdx = targetLvl + 1; // Fases 3..7 (indices 2..6)
      if (targetLvl > 1) {
        await cdp.eval(`window.__qaHarness.jumpToStage(${stageIdx}, { starterCandyId: 'candy_reach', hp: 500 })`);
      }

      const before = await cdp.eval(`(() => {
        const st = window.__qaHarness.getState();
        const orb = window.__qaHarness.spawnSsjOrb({ x: st.player.x, y: st.player.y });
        return {
          stageId: st.activeStageConfig?.id,
          transformedBefore: st.runState.ssjTransformedThisStage,
          energy: st.runState.evilEnergy,
          derived: st.player.derived,
          playerY: st.player.y,
          orb,
        };
      })()`);
      assert.equal(before.stageId, stageIdx + 1);
      assert.equal(before.transformedBefore, false, `v4: ssjTransformedThisStage deve resetar na Fase ${stageIdx + 1}`);
      assert.ok(before.orb, `spawnSsjOrb retornou null para SSJ ${targetLvl} na Fase ${stageIdx + 1}`);
      assert.equal(before.orb.nextLevel, targetLvl);
      assert.equal(before.orb.duration, 20);
      assert.equal(before.orb.cost, getSsjOrbCost(stageIdx, targetLvl));

      await sendKey('keyDown', 'KeyE', 'e');
      await sleep(30);
      await sendKey('keyUp', 'KeyE', 'e');

      const after = await waitFor(
        () =>
          cdp.eval(`(() => {
            const st = window.__qaHarness.getState();
            const badge = document.getElementById('hud-ssj-badge');
            if (!st || st.runState.ssjLevel !== ${targetLvl} || st.activeSsjOrb !== null) return null;
            return {
              ssjLevel: st.runState.ssjLevel,
              ssjTransformCount: st.runState.ssjTransformCount,
              ssjTransformedThisStage: st.runState.ssjTransformedThisStage,
              playerSsj: st.player.ssjLevel,
              energy: st.runState.evilEnergy,
              derived: st.player.derived,
              badgeHidden: badge?.classList.contains('hidden'),
              badgeLevel: badge?.dataset?.ssjLevel || null,
              badgeText: badge?.textContent?.trim() || '',
              hasArrowUp: Boolean(badge?.querySelector('.hud-er-arrow-up')),
              tooltipText: badge?.querySelector('.hud-er-tooltip')?.textContent?.trim() || '',
            };
          })()`),
        3000,
        40,
        `R4: evolução para SSJ ${targetLvl}`
      );

      assert.equal(after.playerSsj, targetLvl);
      assert.equal(after.ssjTransformCount, targetLvl, `v4: ssjTransformCount esperado ${targetLvl}`);
      assert.equal(after.ssjTransformedThisStage, true, `v4: ssjTransformedThisStage deve ficar true na Fase ${stageIdx + 1}`);
      assert.equal(after.energy, before.energy - before.orb.cost);
      assert.equal(after.badgeHidden, false);
      assert.equal(after.badgeLevel, String(targetLvl));
      assert.equal(after.hasArrowUp, true, `v5: #hud-ssj-badge deve possuir .hud-er-arrow-up em SSJ ${targetLvl}`);
      assert.equal(after.tooltipText, SSJ_TIERS[targetLvl].name);
      assert.equal(after.badgeText, SSJ_TIERS[targetLvl].name, 'v4/v5: #hud-ssj-badge sem emoji prefixo');
      assert.ok(after.derived.attackDamage > before.derived.attackDamage, `SSJ ${targetLvl} damage`);
      assert.ok(after.derived.moveSpeed > before.derived.moveSpeed, `SSJ ${targetLvl} moveSpeed`);
      assert.ok(after.derived.attackCooldown < before.derived.attackCooldown, `SSJ ${targetLvl} cooldown`);
      assert.ok(after.derived.attackRange > before.derived.attackRange, `SSJ ${targetLvl} range`);
      assert.ok(after.derived.attackArcDeg > before.derived.attackArcDeg, `SSJ ${targetLvl} arc`);

      // Limite de 1 transformação por fase: segunda chamada na mesma fase deve retornar null
      const secondOrbSameStage = await cdp.eval(`window.__qaHarness.spawnSsjOrb({ x: 640, y: 360 })`);
      assert.equal(
        secondOrbSameStage,
        null,
        `v4: segunda chamada spawnSsjOrb na Fase ${stageIdx + 1} deve retornar null`
      );

      // Captura frame renderizado no canvas para validar snapshot CDP e detalhes visuais de SSJ3 / SSJ Deus
      await cdp.eval(`(() => {
        window.__qaLastDrawCapture = null;
        window.__qaTrackPlayerY = window.__qaHarness.getState().player.y;
        window.__qaTrackDraws = true;
      })()`);
      const drawCap = await waitFor(
        () => cdp.eval(`window.__qaLastDrawCapture`),
        2000,
        30,
        `Captura de frame canvas SSJ ${targetLvl}`
      );
      await cdp.eval(`window.__qaTrackDraws = false`);
      const snapCheck = await cdp.eval(`window.__qaRenderSnapshot`);
      assert.ok(snapCheck?.player, `Snapshot CDP do jogador quebrou no visual SSJ ${targetLvl}`);

      if (targetLvl === 3) {
        assert.equal(drawCap.haloEllipsesAboveHead, 0, 'R4: SSJ 3 NÃO deve desenhar auréola/halo acima da cabeça');
        assert.ok(drawCap.fillStyles.includes('#fbbf24') && drawCap.fillStyles.includes('#fde047'), 'R4: SSJ 3 deve desenhar cabelo dourado longo');
      } else if (targetLvl === 5) {
        assert.ok(drawCap.rockStrokes >= 5, `R4: SSJ Deus deve desenhar 5 pedrinhas flutuantes (#7dd3fc), obtido ${drawCap.rockStrokes}`);
        assert.ok(drawCap.fillStyles.includes('#38bdf8'), 'R4: SSJ Deus deve desenhar cabelo/ki azul-ciano');
      }
    }
    const orbAtMax = await cdp.eval(`window.__qaHarness.spawnSsjOrb()`);
    assert.equal(orbAtMax, null, 'R4: spawnSsjOrb deve retornar null em ssjLevel === 5');

    // v4: Inflação +10% composto no Santuário (ssjTransformCount === 2 -> +21% -> custo 30 EM) + reset após morte/reinício
    await cdp.eval(`(() => {
      window.__qaHarness.jumpToStage(3, {
        starterCandyId: 'candy_reach',
        evilEnergy: 500,
        ssjLevel: 2,
        ssjTransformCount: 2,
        stats: { speed: 1, force: 1, regen: 1, luck: 1 },
        hp: 500,
      });
      window.__qaHarness.openUpgradeShop();
    })()`);
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-upgrade-shop').classList.contains('hidden')`),
      3000,
      40,
      'v4: Santuário aberto com ssjTransformCount=2'
    );
    const inflatedShop = await cdp.eval(`(() => {
      const banner = document.getElementById('shop-ssj-inflation-banner');
      const costs = {};
      for (const key of ['speed', 'force', 'regen', 'luck']) {
        const btn = document.querySelector('#shop-stats-grid button[data-stat="' + key + '"]');
        costs[key] = btn ? btn.textContent.trim() : '';
      }
      return {
        bannerHidden: banner?.classList.contains('hidden'),
        bannerText: banner?.textContent?.trim() || '',
        costs,
        energy: Number(document.getElementById('shop-energy-display')?.textContent),
      };
    })()`);
    assert.equal(inflatedShop.bannerHidden, false, 'v4: #shop-ssj-inflation-banner deve ficar visível com ssjTransformCount=2');
    assert.match(inflatedShop.bannerText, /\+21%/);
    assert.match(inflatedShop.bannerText, /2/);
    await assertFullScreenNoScroll('1280x720 UPGRADE_SHOP (inflação SSJ ativa)', { checkNextStageBtn: true });
    for (const key of STAT_KEYS) {
      assert.match(inflatedShop.costs[key], /\b30\b/, `v4: custo nível 1->2 de ${key} com SSJ×2 deve ser 30 EM`);
    }
    await clickButton('#shop-stats-grid button[data-stat="luck"]');
    await sleep(80);
    const afterInflatedBuy = await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      return {
        shopEnergy: Number(document.getElementById('shop-energy-display')?.textContent),
        energySpentOnLuck: st.runState?.energySpentOnLuck,
        luckLevel: st.runState?.stats?.luck,
      };
    })()`);
    assert.equal(afterInflatedBuy.shopEnergy, 470, 'v4: compra de Sorte com inflação +21% deve descontar 30 EM');
    assert.equal(afterInflatedBuy.energySpentOnLuck, 30);
    assert.equal(afterInflatedBuy.luckLevel, 2);

    await clickButton('#btn-next-stage');
    await waitFor(
      () => cdp.eval(`!document.getElementById('hud-overlay').classList.contains('hidden')`),
      3000,
      40,
      'Retorno ao PLAYING após compra no Santuário inflacionado'
    );

    // Morte e reinício devem zerar ssjLevel, ssjTransformCount, ssjTransformedThisStage e custo volta a 25 EM
    await cdp.eval(`window.__qaHarness.jumpToStage(4, { starterCandyId: 'candy_reach', hp: 500, triggerDeath: true })`);
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-end').classList.contains('hidden')`),
      4500,
      50,
      'v4: tela de morte antes de testar reset de inflação'
    );
    await clickButton('#btn-restart-run');
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-title-creator').classList.contains('hidden')`),
      3000,
      40,
      'v4: retorno ao criador após morte'
    );
    assert.equal(await cdp.eval(`window.__qaHarness.getState().runState`), null, 'v4: runState deve ser null ao reiniciar');

    await clickButton('#btn-draw-starter-candy');
    await sleep(60);
    await clickButton('#btn-start-run');
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-narrative').classList.contains('hidden')`),
      3000,
      40,
      'v4: narrativa após reinício'
    );
    await clickButton('#btn-narrative-continue');
    await waitFor(
      () => cdp.eval(`!document.getElementById('hud-overlay').classList.contains('hidden')`),
      3000,
      40,
      'v4: PLAYING após reinício'
    );

    const resetRunCheck = await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      st.runState.evilEnergy = 200;
      const badgeHidden = document.getElementById('hud-ssj-badge')?.classList.contains('hidden');
      const snapshot = {
        ssjLevel: st.runState.ssjLevel,
        ssjTransformCount: st.runState.ssjTransformCount,
        ssjTransformedThisStage: st.runState.ssjTransformedThisStage,
        badgeHidden,
      };
      window.__qaHarness.openUpgradeShop();
      return snapshot;
    })()`);
    assert.equal(resetRunCheck.ssjLevel, 0);
    assert.equal(resetRunCheck.ssjTransformCount, 0);
    assert.equal(resetRunCheck.ssjTransformedThisStage, false);
    assert.equal(resetRunCheck.badgeHidden, true);

    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-upgrade-shop').classList.contains('hidden')`),
      3000,
      40,
      'v4: Santuário após reinício da run'
    );
    const resetShopCheck = await cdp.eval(`(() => {
      const banner = document.getElementById('shop-ssj-inflation-banner');
      const costs = {};
      for (const key of ['speed', 'force', 'regen', 'luck']) {
        const btn = document.querySelector('#shop-stats-grid button[data-stat="' + key + '"]');
        costs[key] = btn ? btn.textContent.trim() : '';
      }
      return { bannerHidden: banner?.classList.contains('hidden'), costs };
    })()`);
    assert.equal(resetShopCheck.bannerHidden, true, 'v4: banner de inflação deve ficar oculto após reinício');
    for (const key of STAT_KEYS) {
      assert.match(resetShopCheck.costs[key], /\b25\b/, `v4: custo de ${key} após reinício deve voltar a 25 EM`);
    }
    await clickButton('#btn-next-stage');
    await waitFor(
      () => cdp.eval(`!document.getElementById('hud-overlay').classList.contains('hidden')`),
      3000,
      40,
      'v4: retomada PLAYING após verificar reset do Santuário'
    );

    // R2: Transição de 3,0s em stage_clear (sem corte seco e com pausa bloqueada)
    await cdp.eval(`window.__qaHarness.jumpToStage(0, { starterCandyId: 'candy_reach', hp: 500, triggerStageClear: true })`);
    const clearStart = await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      return {
        type: st.stageTransition?.type || null,
        duration: st.stageTransition?.duration || 0,
        rewardHidden: document.getElementById('screen-stage-reward').classList.contains('hidden'),
      };
    })()`);
    assert.equal(clearStart.type, 'stage_clear');
    assert.equal(clearStart.duration, 3);
    assert.equal(clearStart.rewardHidden, true);

    await sleep(900);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(100);
    const clearMid = await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      return {
        timer: st.stageTransition?.timer || 0,
        rewardHidden: document.getElementById('screen-stage-reward').classList.contains('hidden'),
        pauseHidden: document.getElementById('screen-pause').classList.contains('hidden'),
      };
    })()`);
    assert.ok(clearMid.timer > 0.7 && clearMid.timer < 2.9, `R2: timer inesperado durante stage_clear (${clearMid.timer})`);
    assert.equal(clearMid.rewardHidden, true, 'R2: #screen-stage-reward não pode abrir antes dos 3,0s');
    assert.equal(clearMid.pauseHidden, true, 'R2: pausa deve ficar bloqueada durante transição');

    await waitFor(
      () =>
        cdp.eval(
          `!document.getElementById('screen-stage-reward').classList.contains('hidden') && window.__qaHarness.getState().stageTransition === null`
        ),
      4000,
      50,
      'R2: #screen-stage-reward após transição de 3,0s'
    );

    // R2: Transição de 3,0s em death (deathAnimProgress 0 -> 1 e espera 3,0s antes de #screen-end)
    await cdp.eval(`window.__qaHarness.jumpToStage(0, { starterCandyId: 'candy_reach', hp: 500, triggerDeath: true })`);
    const deathMid = await waitFor(
      () =>
        cdp.eval(`(() => {
          const st = window.__qaHarness.getState();
          const p = st.player?.deathAnimProgress || 0;
          if (st.stageTransition?.type !== 'death' || p < 0.4) return null;
          return {
            deathAnimProgress: p,
            endHidden: document.getElementById('screen-end').classList.contains('hidden'),
          };
        })()`),
      2600,
      40,
      'R2: animação de morte em andamento'
    );
    assert.ok(deathMid.deathAnimProgress >= 0.4 && deathMid.deathAnimProgress < 1);
    assert.equal(deathMid.endHidden, true, 'R2: #screen-end não pode abrir antes de concluir os 3,0s de death');

    await waitFor(
      () =>
        cdp.eval(
          `!document.getElementById('screen-end').classList.contains('hidden') && window.__qaHarness.getState().stageTransition === null`
        ),
      4000,
      50,
      'R2: #screen-end após transição de morte de 3,0s'
    );

    // Fase 5: poça de Fogo sob jogador com fraqueza a Fogo (candy_reach) -> debuff + FRAQUEZA! + pill na HUD
    await cdp.eval(`window.__qaHarness.jumpToStage(4, { starterCandyId: 'candy_reach', hp: 200, spawnPuddle: { element: 'fire' } })`);
    const stage5FireCheck = await waitFor(
      () =>
        cdp.eval(`(() => {
          const st = window.__qaHarness.getState();
          const pill = document.querySelector('#hud-debuffs-list .hud-debuff-pill.debuff-fire');
          const badge = document.getElementById('hud-weakness-badge');
          if (!st || st.activeStageConfig?.id !== 5 || !pill || !(st.player?.burnTimer > 0)) return null;
          return {
            stageId: st.activeStageConfig.id,
            puddlesCount: st.waveState?.puddles?.length || 0,
            burnTimer: st.player.burnTimer,
            isWeakness: Boolean(st.player.lastDamageMeta?.isWeakness),
            pillText: pill.textContent.trim(),
            hasArrowDown: Boolean(pill.querySelector('.hud-er-arrow-down')),
            tooltipText: pill.querySelector('.hud-er-tooltip')?.textContent?.trim() || '',
            weaknessAttr: badge?.dataset?.weakness || null,
          };
        })()`),
      5000,
      50,
      'Poça de fogo e debuff ativo na Fase 5'
    );
    assert.equal(stage5FireCheck.stageId, 5);
    assert.ok(stage5FireCheck.puddlesCount >= 1);
    assert.equal(stage5FireCheck.isWeakness, true, 'Poça de fogo não aplicou fraqueza em candy_reach');
    assert.equal(stage5FireCheck.weaknessAttr, 'fire');
    assert.equal(stage5FireCheck.hasArrowDown, true, 'v5: debuff de fogo deve ter .hud-er-arrow-down');
    assert.match(stage5FireCheck.tooltipText, /Queimadura/);
    assert.match(stage5FireCheck.pillText, /Queimadura/);

    // Fase 5: poça de Veneno -> pill de Veneno com (-50% Reg) na HUD
    await cdp.eval(`window.__qaHarness.jumpToStage(4, { starterCandyId: 'candy_reach', hp: 200, spawnPuddle: { element: 'poison' } })`);
    const stage5PoisonCheck = await waitFor(
      () =>
        cdp.eval(`(() => {
          const st = window.__qaHarness.getState();
          const pill = document.querySelector('#hud-debuffs-list .hud-debuff-pill.debuff-poison');
          if (!st || !pill || !(st.player?.poisonTimer > 0)) return null;
          return {
            poisonTimer: st.player.poisonTimer,
            pillText: pill.textContent.trim(),
            hasArrowDown: Boolean(pill.querySelector('.hud-er-arrow-down')),
            tooltipText: pill.querySelector('.hud-er-tooltip')?.textContent?.trim() || '',
          };
        })()`),
      5000,
      50,
      'Poça de veneno e debuff ativo na Fase 5'
    );
    assert.equal(stage5PoisonCheck.hasArrowDown, true, 'v5: debuff de veneno deve ter .hud-er-arrow-down');
    assert.match(stage5PoisonCheck.tooltipText, /Veneno.*-50% Reg/);
    assert.match(stage5PoisonCheck.pillText, /Veneno.*-50% Reg/);

    // Fase 10: Chefe Rei Monstro <= 50% HP -> Fase 2 (.enraged, (FÚRIA!) e anel de 8 projéteis elementais)
    await cdp.eval(`window.__qaHarness.jumpToStage(9, { starterCandyId: 'candy_titan', hp: 500, spawnBoss: true, setBossHpRatio: 0.45 })`);
    await setMoveVector(-1, 1);
    let stage10BossCheck;
    try {
      stage10BossCheck = await waitFor(
        () =>
          cdp.eval(`(() => {
            const st = window.__qaHarness.getState();
            const boss = st?.enemies?.find((e) => e && e.isBoss);
            const bossBar = document.getElementById('hud-boss-bar');
            const bossName = document.getElementById('hud-boss-name')?.textContent || '';
            const bossShots = (st?.waveState?.projectiles || []).filter((p) => p.isBossShot);
            if (!boss?.bossState?.isEnraged || !bossBar?.classList.contains('enraged') || bossShots.length < 8) return null;
            return {
              stageId: st.activeStageConfig?.id,
              isEnraged: boss.bossState.isEnraged,
              bossName,
              shotCount: bossShots.length,
              elements: bossShots.map((p) => p.element),
              playerWeakness: st.runState?.playerWeakness || null,
            };
          })()`),
        5000,
        40,
        'Chefe Fase 2 (Fúria + anel de 8 projéteis) na Fase 10'
      );
    } finally {
      await setMoveVector(0, 0);
    }
    assert.equal(stage10BossCheck.stageId, 10);
    assert.equal(stage10BossCheck.isEnraged, true);
    assert.match(stage10BossCheck.bossName, /\(FÚRIA!\)/);
    assert.equal(stage10BossCheck.shotCount, 8);
    assert.ok(
      stage10BossCheck.elements.includes(stage10BossCheck.playerWeakness),
      'Anel de projéteis do chefe no navegador deve incluir a fraqueza do jogador'
    );
    await assertHudV5Layout('1280x720 Stage 10 Boss', { expectBoss: true });

    // v5: IA Tática & VFX no Navegador (?qa=1) — Flanker ambush 1.25x pelas costas + spawnAnimTimer + hitRecoilTimer + morte
    await cdp.eval(`window.__qaHarness.jumpToStage(1, { starterCandyId: 'candy_titan', hp: 500 })`);
    const cRect1280 = await cdp.eval(`(() => {
      const r = document.getElementById('game-canvas').getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    })()`);
    // Mira para a direita (+X) para garantir costas em -X
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: cRect1280.left + cRect1280.width * 0.85,
      y: cRect1280.top + cRect1280.height * 0.5,
    });
    await sleep(60);

    const flankerSetup = await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      st.enemies.length = 0;
      st.waveState.spawnTimer = 15;
      st.player.hp = st.player.maxHp;
      st.player.invulnTimer = 0;
      st.player.lastDamageMeta = null;
      const f = window.__qaHarness.spawnEnemy({
        aiRole: 'flanker',
        tierIndex: 0,
        element: null,
        x: st.player.x - 85,
        y: st.player.y,
      });
      f.ambushState.cooldownTimer = 0;
      f.attackCooldownTimer = 3.0;
      return {
        aiRole: f.aiRole,
        spawnAnimTimer: f.spawnAnimTimer,
        baseDamage: f.damage,
        expectedBackstabDamage: Math.round(f.damage * 1.25),
      };
    })()`);
    assert.equal(flankerSetup.aiRole, 'flanker');
    assert.equal(flankerSetup.spawnAnimTimer, 0.35);

    const ambushRes = await waitFor(
      () =>
        cdp.eval(`(() => {
          const st = window.__qaHarness.getState();
          const f = st.enemies[0];
          const meta = st.player.lastDamageMeta;
          if (!f || !meta) return null;
          return {
            actualDamage: meta.actualDamage,
            spawnAnimTimerAfter: f.spawnAnimTimer,
            ambushPhase: f.ambushState?.phase,
            cooldownTimer: f.ambushState?.cooldownTimer,
          };
        })()`),
      4000,
      30,
      'v5: Flanker executando emboscada pelas costas no navegador'
    );
    assert.equal(
      ambushRes.actualDamage,
      flankerSetup.expectedBackstabDamage,
      `v5: Dano de emboscada esperado ${flankerSetup.expectedBackstabDamage} (1.25x), obtido ${ambushRes.actualDamage}`
    );
    assert.ok(ambushRes.spawnAnimTimerAfter < 0.35, 'spawnAnimTimer deve decrementar nos frames do navegador');

    // Testa hitRecoilTimer e morte (spawnEnemyDeathBurst) via golpe físico real
    const recoilSetup = await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      st.enemies.length = 0;
      st.waveState.spawnTimer = 15;
      st.player.attackCooldownTimer = 0;
      const target = window.__qaHarness.spawnEnemy({
        aiRole: 'chaser',
        tierIndex: 0,
        element: 'fire',
        x: st.player.x + 48,
        y: st.player.y,
      });
      target.hp = 250;
      target.maxHp = 250;
      return { killsBefore: st.runState.totalKills };
    })()`);
    await sendKey('keyDown', 'Space', ' ');
    await sleep(35);
    await sendKey('keyUp', 'Space', ' ');

    const recoilObs = await waitFor(
      () =>
        cdp.eval(`(() => {
          const st = window.__qaHarness.getState();
          const e = st.enemies[0];
          if (!e || e.hp >= 250 || e.hitRecoilTimer <= 0) return null;
          return { hp: e.hp, hitRecoilTimer: e.hitRecoilTimer, hitFlashTimer: e.hitFlashTimer };
        })()`),
      2000,
      20,
      'v5: hitRecoilTimer ativo após golpe físico'
    );
    assert.ok(recoilObs.hitRecoilTimer > 0 && recoilObs.hitRecoilTimer <= 0.16);

    await cdp.eval(`(() => {
      const st = window.__qaHarness.getState();
      if (st.enemies[0]) st.enemies[0].hp = 1;
      st.player.attackCooldownTimer = 0;
    })()`);
    await sendKey('keyDown', 'Space', ' ');
    await sleep(35);
    await sendKey('keyUp', 'Space', ' ');
    await waitFor(
      () =>
        cdp.eval(`(() => {
          const st = window.__qaHarness.getState();
          return st.runState.totalKills > ${recoilSetup.killsBefore} && st.enemies.length === 0;
        })()`),
      2500,
      30,
      'v5: inimigo morto e death burst executado'
    );

    // 5.8 Validação completa da v5 em 1366x768 (TITLE_CREATOR, PLAYING + Boss + SSJ + Mouse Mapping, UPGRADE_SHOP com inflação)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Page.navigate', { url: `${subUrl}?qa=1` });
    await waitFor(
      () =>
        cdp.eval(
          `Boolean(window.__qaHarness) && Boolean(document.getElementById('btn-start-run')) && !document.getElementById('screen-title-creator').classList.contains('hidden')`
        ),
      10000,
      100,
      '1366x768 TITLE_CREATOR pronto'
    );
    await assertFullScreenNoScroll('1366x768 TITLE_CREATOR (inicial)', { checkStartBtn: true });
    await clickButton('#btn-draw-starter-candy');
    await sleep(80);
    await assertFullScreenNoScroll('1366x768 TITLE_CREATOR (após sortear bala)', { checkStartBtn: true });

    await cdp.eval(`window.__qaHarness.jumpToStage(9, { starterCandyId: 'candy_reach', ssjLevel: 3, ssjTransformCount: 2, evilEnergy: 999, spawnBoss: true, hp: 500 })`);
    await waitFor(
      () => cdp.eval(`!document.getElementById('hud-overlay').classList.contains('hidden')`),
      3000,
      40,
      '1366x768 PLAYING pronto'
    );
    await assertFullScreenNoScroll('1366x768 PLAYING');
    await assertHudV5Layout('1366x768 PLAYING (SSJ3 + Boss)', { expectSsjLevel: 3, expectBoss: true });

    // Valida mapeamento de coordenadas do mouse em 1366x768 (esquerda -> ~PI, direita -> ~0)
    const cRect1366 = await cdp.eval(`(() => {
      const r = document.getElementById('game-canvas').getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    })()`);
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: cRect1366.left + cRect1366.width * 0.1,
      y: cRect1366.top + cRect1366.height * 0.5,
    });
    await waitFor(
      () => cdp.eval(`Math.abs(Math.abs(window.__qaHarness.getState().player.facingAngle) - Math.PI) < 0.25`),
      2000,
      30,
      '1366x768 mapeamento mouse esquerda'
    );
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: cRect1366.left + cRect1366.width * 0.9,
      y: cRect1366.top + cRect1366.height * 0.5,
    });
    await waitFor(
      () => cdp.eval(`Math.abs(window.__qaHarness.getState().player.facingAngle) < 0.25`),
      2000,
      30,
      '1366x768 mapeamento mouse direita'
    );

    await cdp.eval(`window.__qaHarness.openUpgradeShop()`);
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-upgrade-shop').classList.contains('hidden')`),
      3000,
      40,
      '1366x768 UPGRADE_SHOP pronto'
    );
    assert.equal(
      await cdp.eval(`document.getElementById('shop-ssj-inflation-banner')?.classList.contains('hidden')`),
      false,
      '1366x768: #shop-ssj-inflation-banner deve estar visível'
    );
    await assertFullScreenNoScroll('1366x768 UPGRADE_SHOP (inflação SSJ ativa)', { checkNextStageBtn: true });

    // 4b checks: HTTP 404s (excluindo probe automático /favicon.ico), vazamento para raiz '/', console errors, page exceptions
    const appFailedRequests = httpCtx.failedRequests.filter((r) => r.url !== '/favicon.ico');
    const rootAppLeaks = httpCtx.requests.filter((r) => !r.url.startsWith('/cozycrazygame/'));
    assert.equal(
      appFailedRequests.length,
      0,
      `Requisições HTTP com falha no servidor estático: ${JSON.stringify(appFailedRequests)}`
    );
    assert.equal(
      rootAppLeaks.length,
      0,
      `Requisições escaparam do subdiretório /cozycrazygame/: ${JSON.stringify(rootAppLeaks)}`
    );
    assert.ok(
      httpCtx.requests.some((r) => r.url.endsWith('.js')) &&
        httpCtx.requests.some((r) => r.url.endsWith('.png')) &&
        httpCtx.requests.some((r) => r.url.endsWith('.ogg')),
      'Esperava carregamento HTTP 200 de módulos .js, imagens .png e áudios .ogg'
    );
    assert.equal(
      networkFailures.length,
      0,
      `Falhas de rede no navegador: ${JSON.stringify(networkFailures)}`
    );
    assert.equal(
      consoleErrors.length,
      0,
      `Erros de console no navegador: ${JSON.stringify(consoleErrors)}`
    );
    assert.equal(
      pageExceptions.length,
      0,
      `Exceções não tratadas na página: ${JSON.stringify(pageExceptions)}`
    );

    recordCheck(
      '4b. Carregamento Estático Subdiretório (/cozycrazygame/)',
      `${httpCtx.requests.length} requisições HTTP 200 OK, 0 falhas 404/CORS/console/ESM`
    );
    recordCheck(
      '5. Playtest End-to-End no Navegador',
      `1280x720 & 1366x768 tela cheia/0 scrollbar, HUD v5 estilo Elden Ring/proximidade, Criador + bala única, pausa, dash/golpe físico, Fase 1 concluída (${maxEnergyObserved} EM), transições 3s, compra Sorte+Força, Fase 2 -> GAME_OVER, localStorage (${STORAGE_KEY}), ?qa=1 SSJ 1..5, inflação +10% & reset, Fase 5 poças, Fase 10 Chefe Fúria e IA Flanker/VFX v5 OK`
    );
  } finally {
    await browserCtx.cleanup();
    await new Promise((r) => httpCtx.server.close(r));
  }
}

async function main() {
  const skipBrowser = process.argv.includes('--no-browser');
  await auditLuckIsolation();
  auditLevels();
  auditCandiesAndScaling();
  await auditV4ContractsAndThemes();
  await auditV5ContractsAndAI();
  await auditRelativePathsAndAssetsOnDisk();
  if (!skipBrowser) {
    await auditBrowserAndPlaytest();
  }
  console.log(`\nQA AUDIT COMPLETE: ${results.length} checks PASSED.`);
}

main().catch((err) => {
  console.error('\n[FAIL] QA Audit aborted:', err);
  process.exitCode = 1;
});
