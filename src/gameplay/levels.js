import { ENEMY_LIMITS } from '../config/contract.js';

/**
 * Gera os 3 níveis distintos de inimigos para uma fase (escala global 1..100).
 * - Fase 1 (stageIndex === 0): baseLevel aleatório entre 1 e 20.
 * - Fases 2..10 (stageIndex >= 1): sobe de 10 em 10, nunca abaixo do baseLevel anterior, teto 98 para caber 3 tiers <= 100.
 *
 * @param {number} stageIndex
 * @param {number | null} [prevBaseLevel=null]
 * @param {() => number} [rng=Math.random]
 * @returns {{ baseLevel: number, tiers: [number, number, number] }}
 */
export function generateStageLevels(stageIndex, prevBaseLevel = null, rng = Math.random) {
  let baseLevel;

  if (stageIndex === 0) {
    const span = ENEMY_LIMITS.phase1BaseMax - ENEMY_LIMITS.phase1BaseMin + 1;
    const raw = ENEMY_LIMITS.phase1BaseMin + Math.floor(rng() * span);
    baseLevel = Math.max(ENEMY_LIMITS.phase1BaseMin, Math.min(ENEMY_LIMITS.phase1BaseMax, raw));
  } else {
    const prev = prevBaseLevel ?? ENEMY_LIMITS.minLevel;
    const stepped = prev + ENEMY_LIMITS.baseStepPerStage;
    baseLevel = Math.max(prev, Math.min(ENEMY_LIMITS.maxBaseForThreeTiers, stepped));
    baseLevel = Math.min(ENEMY_LIMITS.maxBaseForThreeTiers, baseLevel);
  }

  let tiers;
  if (baseLevel <= 90) {
    tiers = [baseLevel, baseLevel + 5, baseLevel + 10];
  } else {
    const mid = Math.min(
      99,
      Math.max(baseLevel + 1, Math.round((baseLevel + ENEMY_LIMITS.maxLevel) / 2))
    );
    tiers = [baseLevel, mid, ENEMY_LIMITS.maxLevel];
  }

  return { baseLevel, tiers };
}

/**
 * Seleciona o índice de tier (0, 1 ou 2) conforme o progresso da onda na sala.
 * Favorece Tier 1 no início, Tier 2 no meio e Tier 3 no final.
 *
 * @param {number} progress01
 * @param {() => number} [rng=Math.random]
 * @returns {0 | 1 | 2}
 */
export function pickTierIndexForProgress(progress01, rng = Math.random) {
  const p = Math.max(0, Math.min(1, Number(progress01) || 0));

  const w0 = Math.max(0.08, 0.75 - p * 0.70);
  const w2 = Math.max(0.05, -0.05 + p * 0.65);
  const w1 = 0.25 + 0.35 * (1 - Math.abs(p - 0.5) * 2);

  const total = w0 + w1 + w2;
  const roll = Math.max(0, Math.min(0.999999, rng())) * total;

  if (roll < w0) return 0;
  if (roll < w0 + w1) return 1;
  return 2;
}
