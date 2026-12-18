import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  ARENA_HEIGHT,
  ARENA_PADDING,
  ARENA_WIDTH,
  AUDIO_PATHS,
  PLAYER_BASE,
  STORAGE_KEY,
  buildMonsterAppearance,
  getAllMonsterPartPaths,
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
import { spawnEnemy } from '../src/gameplay/enemies.js';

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

  recordCheck(
    '1. Auditoria de Sorte (luck)',
    `0 ocorrências de luck/sorte nos ${targetFiles.length} módulos protegidos`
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

  recordCheck(
    '2. Auditoria de Níveis (levels.js)',
    `100 runs x 10 fases OK (Fase 1 base observado [${minStage1Base}, ${maxStage1Base}], teto máximo ${maxTierSeen}/100, 3 tiers estritos)`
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

  // 5) candy_shell (regen)
  const shellLow = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 1 }, ['candy_shell']);
  const shellHigh = computeDerivedPlayerStats({ speed: 1, force: 1, regen: 9 }, ['candy_shell']);
  assert.ok(shellLow.damageReduction > 0 && shellHigh.damageReduction > shellLow.damageReduction);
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
  assert.equal(vm1.healedAmount, 3 * (2 + 2 * 1.1));
  assert.equal(vm1.healedAmount, vm10.healedAmount);
  assert.equal(vmR.healedAmount, 3 * (2 + 9 * 1.1));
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

  recordCheck(
    '3. Auditoria das 10 Balas',
    '10 IDs únicos, 100 runs x 10 sorteios sem repetição, todas as 10 balas testadas mecanicamente (luck 1 vs 10 idêntico)'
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
      width: 1366,
      height: 820,
      deviceScaleFactor: 1,
      mobile: false,
    });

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
        let currentEntity = null;
        let frameEntities = [];

        CanvasRenderingContext2D.prototype.clearRect = function(x, y, w, h) {
          if (this.canvas && this.canvas.id === 'game-canvas' && w === 1280 && h === 720) {
            if (currentEntity) frameEntities.push(currentEntity);
            if (frameEntities.length > 0) {
              const playerEnt = frameEntities.find((e) => !e.isEnemy) || null;
              const enemyEnts = frameEntities.filter((e) => e.isEnemy);
              window.__qaRenderSnapshot = { player: playerEnt, enemies: enemyEnts };
            }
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
            currentEntity = { x, y: y - 20 * unitScale, isEnemy: false };
          }
          return origEllipse.call(this, x, y, rx, ry, ...rest);
        };

        const origFill = CanvasRenderingContext2D.prototype.fill;
        CanvasRenderingContext2D.prototype.fill = function(...args) {
          if (
            currentEntity &&
            this.canvas &&
            this.canvas.id === 'game-canvas' &&
            (this.fillStyle === '#f97316' || this.fillStyle === '#ef4444' || this.fillStyle === '#d946ef')
          ) {
            currentEntity.isEnemy = true;
          }
          return origFill.apply(this, args);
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

    // Verifica canvas aspect ratio 16/9 e preview renderizado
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

    // 5.1 TITLE_CREATOR: Aleatório + Sortear Bala + Iniciar
    await clickButton('#btn-randomize');
    await sleep(100);
    await clickButton('#btn-draw-starter-candy');
    await sleep(100);

    const starterDrawn = await cdp.eval(
      `!document.querySelector('#creator-candy-preview .candy-placeholder') && document.getElementById('creator-candy-preview').innerText.trim().length > 5`
    );
    assert.equal(starterDrawn, true, 'Bala inicial não foi exibida após sorteio');

    const starterCandyText = await cdp.eval(
      `document.getElementById('creator-candy-preview').innerText`
    );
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

    // 5.3 Pause & Resume (#btn-pause e tecla Escape)
    await clickButton('#btn-pause');
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-pause').classList.contains('hidden')`),
      3000,
      50,
      'Pause modal aberto via #btn-pause'
    );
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
    let lastDashAt = Date.now();
    let lastRemaining = 25;
    let lastHpText = '';

    while (Date.now() - combatStart < 75000) {
      const state = await cdp.eval(`(() => {
        const rewardVisible = !document.getElementById('screen-stage-reward').classList.contains('hidden');
        const endVisible = !document.getElementById('screen-end').classList.contains('hidden');
        const remaining = Number(document.getElementById('hud-enemies-remaining').textContent);
        const energy = Number(document.getElementById('hud-energy-value').textContent);
        const hpText = document.getElementById('hud-hp-text').textContent;
        const snap = window.__qaRenderSnapshot || { player: null, enemies: [] };
        return { rewardVisible, endVisible, remaining, energy, hpText, snap };
      })()`);

      maxKillsObserved = Math.max(maxKillsObserved, 25 - state.remaining);
      maxEnergyObserved = Math.max(maxEnergyObserved, state.energy);
      lastRemaining = state.remaining;
      lastHpText = state.hpText;

      if (state.rewardVisible) {
        stage1Cleared = true;
        break;
      }
      if (state.endVisible) {
        await sendKey('keyUp', 'Space', ' ');
        await setMoveVector(0, 0);
        throw new Error(
          `Jogador morreu antes de concluir a Fase 1 (kills=${maxKillsObserved}, energy=${maxEnergyObserved}, hp=${state.hpText})`
        );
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

        for (const t of targets) {
          const dx = t.x - px;
          const dy = t.y - py;
          const d = Math.hypot(dx, dy) || 1;
          if (d < bestDist) {
            bestDist = d;
            closest = t;
          }
          if (d < 165) {
            const weight = (165 - d) / 165;
            repulseX -= (dx / d) * weight;
            repulseY -= (dy / d) * weight;
          }
        }

        aimX = closest.x;
        aimY = closest.y;
        dangerClose = bestDist < 72;

        if (bestDist > 105) {
          desiredDx = (closest.x - px) / bestDist;
          desiredDy = (closest.y - py) / bestDist;
        } else if (bestDist < 82 && Math.hypot(repulseX, repulseY) > 0.1) {
          desiredDx = repulseX;
          desiredDy = repulseY;
        } else {
          desiredDx = -(closest.y - py) / bestDist;
          desiredDy = (closest.x - px) / bestDist;
        }

        if (px < 140) desiredDx = Math.max(desiredDx, 0.75);
        if (px > 1140) desiredDx = Math.min(desiredDx, -0.75);
        if (py < 140) desiredDy = Math.max(desiredDy, 0.75);
        if (py > 580) desiredDy = Math.min(desiredDy, -0.75);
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
      if (dangerClose && now - lastDashAt > 1700 && dlen > 0.5) {
        lastDashAt = now;
        await sendKey('keyDown', 'ShiftLeft', 'Shift');
        await sleep(25);
        await sendKey('keyUp', 'ShiftLeft', 'Shift');
      }

      await sleep(70);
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

    // 5.6 Deixa inimigos derrotarem o jogador na Fase 2 para testar GAME_OVER + localStorage + confissão de Sorte
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-end').classList.contains('hidden')`),
      30000,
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

    // Reinicia para TITLE_CREATOR e confirma banner de recorde atualizado
    await clickButton('#btn-restart-run');
    await waitFor(
      () => cdp.eval(`!document.getElementById('screen-title-creator').classList.contains('hidden')`),
      5000,
      50,
      'Retorno ao TITLE_CREATOR'
    );
    const banner = await cdp.eval(`document.getElementById('creator-best-record').textContent`);
    assert.match(banner, /Melhor Fase: 2\/10/);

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
      `Criador + bala inicial, áudio/mute, pausa/retomar, dash/golpe físico, Fase 1 concluída (${maxEnergyObserved} energia), compra de Sorte+Força, Fase 2 -> GAME_OVER, localStorage (${STORAGE_KEY}) e reinício OK`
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
