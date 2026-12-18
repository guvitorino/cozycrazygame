import { STORAGE_KEY } from '../config/contract.js';

function createDefaultRecords() {
  return {
    bestStage: 0,
    bestKills: 0,
    fastestVictorySec: null,
    totalRuns: 0,
    victories: 0,
    lastRun: null,
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toNonNegativeInt(value, fallback = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function toPositiveNumberOrNull(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

function sanitizeLastRun(raw) {
  if (!isPlainObject(raw)) {
    return null;
  }

  const luckSpent = toNonNegativeInt(
    raw.energySpentOnLuck ?? raw.luckSpent ?? 0,
    0
  );

  const runTimeSeconds =
    typeof raw.runTimeSeconds === 'number' && Number.isFinite(raw.runTimeSeconds) && raw.runTimeSeconds >= 0
      ? Math.round(raw.runTimeSeconds * 10) / 10
      : 0;

  return {
    victory: Boolean(raw.victory),
    stageReached: toNonNegativeInt(raw.stageReached, 0),
    kills: toNonNegativeInt(raw.kills, 0),
    runTimeSeconds,
    luckLevel: toNonNegativeInt(raw.luckLevel, 1) || 1,
    luckSpent,
    energySpentOnLuck: luckSpent,
    candiesCount: toNonNegativeInt(raw.candiesCount, 0),
    timestamp:
      typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp)
        ? raw.timestamp
        : Date.now(),
  };
}

function sanitizeRecords(raw) {
  if (!isPlainObject(raw)) {
    return createDefaultRecords();
  }

  return {
    bestStage: toNonNegativeInt(raw.bestStage, 0),
    bestKills: toNonNegativeInt(raw.bestKills, 0),
    fastestVictorySec: toPositiveNumberOrNull(raw.fastestVictorySec),
    totalRuns: toNonNegativeInt(raw.totalRuns, 0),
    victories: toNonNegativeInt(raw.victories, 0),
    lastRun: sanitizeLastRun(raw.lastRun),
  };
}

function getSafeLocalStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Carrega e valida os recordes persistidos no `localStorage`.
 * Retorna defaults seguros caso ausente, indisponível ou malformado.
 * @returns {{ bestStage: number, bestKills: number, fastestVictorySec: number | null, totalRuns: number, victories: number, lastRun: object | null }}
 */
export function loadRecords() {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createDefaultRecords();
  }

  try {
    const rawText = storage.getItem(STORAGE_KEY);
    if (!rawText || typeof rawText !== 'string') {
      return createDefaultRecords();
    }
    const parsed = JSON.parse(rawText);
    return sanitizeRecords(parsed);
  } catch {
    return createDefaultRecords();
  }
}

/**
 * Atualiza e persiste os recordes a partir do resumo de uma run finalizada.
 * @param {Object} summary
 * @returns {{ bestStage: number, bestKills: number, fastestVictorySec: number | null, totalRuns: number, victories: number, lastRun: object | null }}
 */
export function recordRunResult(summary = {}) {
  const current = loadRecords();
  const safeSummary = isPlainObject(summary) ? summary : {};

  const victory = Boolean(safeSummary.victory ?? safeSummary.isVictory);
  const stageReached = toNonNegativeInt(
    safeSummary.stageReached ??
      safeSummary.stageNumber ??
      (typeof safeSummary.stageIndex === 'number' ? safeSummary.stageIndex + 1 : 0),
    0
  );
  const kills = toNonNegativeInt(safeSummary.kills ?? safeSummary.totalKills, 0);
  const rawRunTime =
    typeof safeSummary.runTimeSeconds === 'number' && Number.isFinite(safeSummary.runTimeSeconds)
      ? Math.max(0, safeSummary.runTimeSeconds)
      : 0;
  const luckSpent = toNonNegativeInt(
    safeSummary.energySpentOnLuck ?? safeSummary.luckSpent ?? 0,
    0
  );
  const luckLevel = Math.max(1, toNonNegativeInt(safeSummary.luckLevel, 1));
  const candiesCount = toNonNegativeInt(safeSummary.candiesCount, 0);

  let nextFastest = current.fastestVictorySec;
  if (victory && rawRunTime > 0) {
    nextFastest =
      nextFastest === null ? rawRunTime : Math.min(nextFastest, rawRunTime);
  }

  const nextRecords = {
    bestStage: Math.max(current.bestStage, stageReached),
    bestKills: Math.max(current.bestKills, kills),
    fastestVictorySec: nextFastest,
    totalRuns: current.totalRuns + 1,
    victories: current.victories + (victory ? 1 : 0),
    lastRun: {
      victory,
      stageReached,
      kills,
      runTimeSeconds: Math.round(rawRunTime * 10) / 10,
      luckLevel,
      luckSpent,
      energySpentOnLuck: luckSpent,
      candiesCount,
      timestamp: Date.now(),
    },
  };

  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(nextRecords));
    } catch {
      // Ignora erro de cota ou modo privado
    }
  }

  return nextRecords;
}

/**
 * Remove os recordes salvos no `localStorage`.
 */
export function clearRecords() {
  const storage = getSafeLocalStorage();
  if (!storage) return;

  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignora falha silenciosamente
  }
}
