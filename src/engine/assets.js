import { getAllMonsterPartPaths } from '../config/contract.js';
import { STAGES } from '../config/stages.js';

/** @type {Map<string, HTMLImageElement | null>} */
const imageCache = new Map();

/** @type {Map<string, Promise<HTMLImageElement | null>>} */
const pendingLoads = new Map();

/**
 * Carrega uma imagem de forma assíncrona com cache e deduplicação de requisições em voo.
 * Nunca rejeita: em caso de falha ou ambiente sem `Image`, resolve `null`.
 * @param {string} path
 * @returns {Promise<HTMLImageElement | null>}
 */
export function loadImage(path) {
  if (!path || typeof path !== 'string') {
    return Promise.resolve(null);
  }

  if (imageCache.has(path)) {
    const cached = imageCache.get(path);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      return Promise.resolve(cached);
    }
    return Promise.resolve(null);
  }

  if (pendingLoads.has(path)) {
    return pendingLoads.get(path);
  }

  if (typeof Image === 'undefined') {
    imageCache.set(path, null);
    return Promise.resolve(null);
  }

  const promise = new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      pendingLoads.delete(path);
      imageCache.set(path, result);
      resolve(result);
    };

    img.onload = () => {
      if (img.naturalWidth > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };

    img.onerror = () => {
      finish(null);
    };

    img.src = path;

    // Caso a imagem já esteja em cache síncrono do navegador
    if (img.complete) {
      if (img.naturalWidth > 0) {
        finish(img);
      } else {
        finish(null);
      }
    }
  });

  pendingLoads.set(path, promise);
  return promise;
}

/**
 * Retorna a imagem já carregada e válida (`complete && naturalWidth > 0`), ou `null`.
 * @param {string | null | undefined} path
 * @returns {HTMLImageElement | null}
 */
export function getImage(path) {
  if (!path || typeof path !== 'string') {
    return null;
  }
  const img = imageCache.get(path);
  if (img && img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

/**
 * Pré-carrega uma lista de caminhos de imagens em paralelo, reportando progresso opcional.
 * @param {string[]} paths
 * @param {(done: number, total: number, path?: string) => void} [onProgress]
 * @returns {Promise<{ loaded: number, total: number, failed: string[] }>}
 */
export async function preloadImages(paths, onProgress) {
  const uniquePaths = [];
  const seen = new Set();

  if (Array.isArray(paths)) {
    for (const p of paths) {
      if (typeof p === 'string' && p.length > 0 && !seen.has(p)) {
        seen.add(p);
        uniquePaths.push(p);
      }
    }
  }

  const total = uniquePaths.length;
  if (total === 0) {
    if (typeof onProgress === 'function') {
      try {
        onProgress(0, 0);
      } catch {
        // Ignora erro de callback
      }
    }
    return { loaded: 0, total: 0, failed: [] };
  }

  let completed = 0;
  let loaded = 0;
  const failed = [];

  await Promise.all(
    uniquePaths.map(async (path) => {
      const img = await loadImage(path);
      completed += 1;
      if (img) {
        loaded += 1;
      } else {
        failed.push(path);
      }
      if (typeof onProgress === 'function') {
        try {
          onProgress(completed, total, path);
        } catch {
          // Ignora erro de callback
        }
      }
    })
  );

  return { loaded, total, failed };
}

/**
 * Coleta todos os caminhos de imagens do jogo (fundos das 10 fases, props e peças de monstro),
 * sem duplicatas.
 * @returns {string[]}
 */
export function collectAllGameImagePaths() {
  const seen = new Set();
  const addPath = (p) => {
    if (typeof p === 'string' && p.length > 0) {
      seen.add(p);
    }
  };

  for (const stage of STAGES) {
    addPath(stage.backgroundPath);
    if (Array.isArray(stage.propPaths)) {
      for (const propPath of stage.propPaths) {
        addPath(propPath);
      }
    }
  }

  for (const partPath of getAllMonsterPartPaths()) {
    addPath(partPath);
  }

  return Array.from(seen);
}
