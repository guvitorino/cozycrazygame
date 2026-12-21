import { ARENA_HEIGHT, ARENA_WIDTH } from '../config/contract.js';

/**
 * Cria o controlador de teclado e mouse mapeado para o espaço lógico 1280x720.
 * @param {HTMLCanvasElement} canvas
 */
export function createInputController(canvas) {
  const heldKeys = new Set();
  let attached = false;

  let mouseX = ARENA_WIDTH / 2;
  let mouseY = ARENA_HEIGHT / 2;

  let mouseAttackDown = false;
  let keyAttackDown = false;

  let attackPressed = false;
  let dashPressed = false;
  let pausePressed = false;
  let interactPressed = false;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function updateMouseCoords(clientX, clientY) {
    if (
      !canvas ||
      typeof canvas.getBoundingClientRect !== 'function' ||
      !Number.isFinite(clientX) ||
      !Number.isFinite(clientY)
    ) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (
      !rect ||
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.height) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return;
    }

    const normX = (clientX - rect.left) / rect.width;
    const normY = (clientY - rect.top) / rect.height;

    mouseX = clamp(normX * ARENA_WIDTH, 0, ARENA_WIDTH);
    mouseY = clamp(normY * ARENA_HEIGHT, 0, ARENA_HEIGHT);
  }

  function isFormElement(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function onKeyDown(e) {
    const code = e.code || '';
    const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';

    if (
      (code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight') &&
      !isFormElement(e.target)
    ) {
      e.preventDefault();
    }

    if (code) {
      heldKeys.add(code);
    }

    if (code === 'Space' || key === ' ') {
      if (!e.repeat) {
        attackPressed = true;
      }
      keyAttackDown = true;
    }

    if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift') {
      if (!e.repeat) {
        dashPressed = true;
      }
    }

    if (code === 'Escape' || code === 'KeyP' || key === 'escape' || key === 'p') {
      if (!e.repeat) {
        pausePressed = true;
      }
    }

    const activeElement = typeof document !== 'undefined' ? document.activeElement : null;
    if (
      (code === 'KeyE' || key === 'e') &&
      !isFormElement(e.target) &&
      !isFormElement(activeElement)
    ) {
      if (!e.repeat) {
        interactPressed = true;
      }
    }
  }

  function onKeyUp(e) {
    const code = e.code || '';
    const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';

    if (code) {
      heldKeys.delete(code);
    }

    if (code === 'Space' || key === ' ') {
      keyAttackDown = false;
    }
  }

  function onMouseMove(e) {
    updateMouseCoords(e.clientX, e.clientY);
  }

  function onMouseDown(e) {
    updateMouseCoords(e.clientX, e.clientY);

    // Cliques de combate só disparam diretamente sobre o canvas (ignora overlays/UI)
    if (e.target !== canvas) {
      return;
    }

    if (e.button === 0) {
      attackPressed = true;
      mouseAttackDown = true;
    } else if (e.button === 2) {
      dashPressed = true;
    }
  }

  function onMouseUp(e) {
    if (e.button === 0) {
      mouseAttackDown = false;
    }
  }

  function onContextMenu(e) {
    if (e.target === canvas) {
      e.preventDefault();
    }
  }

  function onWindowBlur() {
    reset();
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) {
      reset();
    }
  }

  function computeMoveVector() {
    let x = 0;
    let y = 0;

    if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft')) x -= 1;
    if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight')) x += 1;
    if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp')) y -= 1;
    if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown')) y += 1;

    if (x !== 0 && y !== 0) {
      const invSqrt2 = Math.SQRT1_2;
      x *= invSqrt2;
      y *= invSqrt2;
    }

    return { moveX: x, moveY: y };
  }

  function attach() {
    if (attached || typeof window === 'undefined') return;
    attached = true;

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onWindowBlur);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    if (canvas && typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('contextmenu', onContextMenu);
    }
  }

  function detach() {
    if (!attached || typeof window === 'undefined') return;
    attached = false;

    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('blur', onWindowBlur);

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }

    if (canvas && typeof canvas.removeEventListener === 'function') {
      canvas.removeEventListener('contextmenu', onContextMenu);
    }

    reset();
  }

  function reset() {
    heldKeys.clear();
    mouseAttackDown = false;
    keyAttackDown = false;
    attackPressed = false;
    dashPressed = false;
    pausePressed = false;
    interactPressed = false;
  }

  function consumeFrameActions() {
    attackPressed = false;
    dashPressed = false;
    pausePressed = false;
    interactPressed = false;
  }

  function getState() {
    const { moveX, moveY } = computeMoveVector();
    return {
      moveX,
      moveY,
      mouseX,
      mouseY,
      attackPressed,
      attackDown: mouseAttackDown || keyAttackDown,
      dashPressed,
      pausePressed,
      interactPressed,
    };
  }

  return {
    attach,
    detach,
    getState,
    consumeFrameActions,
    reset,
  };
}
