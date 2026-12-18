import { AUDIO_PATHS } from '../config/contract.js';

let audioUnlocked = false;
let muted = false;

/** @type {AudioContext | null} */
let audioCtx = null;

/** @type {AudioBuffer | null} */
let noiseBuffer = null;

/** @type {HTMLAudioElement | null} */
let activeVoiceElement = null;

/** @type {Set<HTMLAudioElement>} */
const activeJingleElements = new Set();

function getAudioContextClass() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function ensureAudioContext() {
  if (audioCtx) return audioCtx;
  const AudioCtx = getAudioContextClass();
  if (!AudioCtx) return null;
  try {
    audioCtx = new AudioCtx();
    return audioCtx;
  } catch {
    audioCtx = null;
    return null;
  }
}

function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return noiseBuffer;
}

function canPlayAudio() {
  return audioUnlocked && !muted;
}

/**
 * Inicializa/retoma o AudioContext e habilita a reprodução de áudio após a primeira
 * interação do usuário (política de autoplay dos navegadores).
 */
export function unlockAudio() {
  audioUnlocked = true;
  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      const resumePromise = ctx.resume();
      if (resumePromise && typeof resumePromise.catch === 'function') {
        resumePromise.catch(() => {});
      }
    } catch {
      // Ignora falhas de retomada em ambientes restritos
    }
  }
}

/**
 * @returns {boolean}
 */
export function isMuted() {
  return muted;
}

/**
 * @param {boolean} nextMuted
 */
export function setMuted(nextMuted) {
  muted = Boolean(nextMuted);

  if (muted) {
    if (activeVoiceElement) {
      try {
        activeVoiceElement.pause();
        activeVoiceElement.currentTime = 0;
      } catch {
        // Ignora
      }
      activeVoiceElement = null;
    }
    for (const el of activeJingleElements) {
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // Ignora
      }
    }
    activeJingleElements.clear();

    if (audioCtx && audioCtx.state === 'running') {
      try {
        const suspendPromise = audioCtx.suspend();
        if (suspendPromise && typeof suspendPromise.catch === 'function') {
          suspendPromise.catch(() => {});
        }
      } catch {
        // Ignora
      }
    }
  } else if (audioUnlocked && audioCtx && audioCtx.state === 'suspended') {
    try {
      const resumePromise = audioCtx.resume();
      if (resumePromise && typeof resumePromise.catch === 'function') {
        resumePromise.catch(() => {});
      }
    } catch {
      // Ignora
    }
  }
}

/**
 * Alterna o estado de mudo e retorna o novo valor.
 * @returns {boolean}
 */
export function toggleMute() {
  setMuted(!muted);
  return muted;
}

/**
 * Reproduz uma fala do pacote Kenney Voiceover (`AUDIO_PATHS.voice[key]`).
 * @param {string} key
 */
export function playVoice(key) {
  if (!canPlayAudio()) return;
  const rawPath = AUDIO_PATHS?.voice?.[key];
  if (!rawPath || typeof Audio === 'undefined') return;

  try {
    if (activeVoiceElement) {
      try {
        activeVoiceElement.pause();
        activeVoiceElement.currentTime = 0;
      } catch {
        // Ignora
      }
    }

    const audio = new Audio(encodeURI(rawPath));
    audio.volume = 0.72;
    activeVoiceElement = audio;

    audio.addEventListener(
      'ended',
      () => {
        if (activeVoiceElement === audio) {
          activeVoiceElement = null;
        }
      },
      { once: true }
    );

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (activeVoiceElement === audio) {
          activeVoiceElement = null;
        }
      });
    }
  } catch {
    // No-op seguro se o navegador bloquear ou Audio falhar
  }
}

/**
 * Reproduz um jingle do pacote Kenney Music Jingles (`AUDIO_PATHS.jingles[key]`).
 * @param {string} key
 */
export function playJingle(key) {
  if (!canPlayAudio()) return;
  const rawPath = AUDIO_PATHS?.jingles?.[key];
  if (!rawPath || typeof Audio === 'undefined') return;

  try {
    const audio = new Audio(encodeURI(rawPath));
    audio.volume = 0.58;
    activeJingleElements.add(audio);

    const cleanup = () => {
      activeJingleElements.delete(audio);
    };
    audio.addEventListener('ended', cleanup, { once: true });
    audio.addEventListener('error', cleanup, { once: true });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(cleanup);
    }
  } catch {
    // No-op seguro
  }
}

/**
 * Sintetiza e reproduz SFX via Web Audio API.
 * @param {'swing'|'hit'|'dash'|'hurt'|'quake'|'volt'|'frost'|'burn'|'vamp'|'boss_roar'|'ui_click'} name
 */
export function playSfx(name) {
  if (!canPlayAudio()) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      return;
    }
  }

  const now = ctx.currentTime;

  switch (name) {
    case 'swing': {
      // Whoosh filtrado + leve pitch descendente
      const src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.8, now);
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.14);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.16);
      break;
    }

    case 'hit': {
      // Impacto seco (thump + estalo curto)
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.28, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.07);
      break;
    }

    case 'dash': {
      // Zip rápido ascendente-descendente
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.15);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
      break;
    }

    case 'hurt': {
      // Tom áspero descendente de dano sofrido
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.18);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
      break;
    }

    case 'quake': {
      // Sub-grave pesado + tremor ruidoso
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.36, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(380, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.34);
      break;
    }

    case 'volt': {
      // Estalo elétrico agudo
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(1500, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.16);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(450, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      osc.connect(hp);
      hp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
      break;
    }

    case 'frost': {
      // Sopro cristalino gelado
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1320, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.17);
      break;
    }

    case 'burn': {
      // Crepitar de chama
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250, now);
      bp.Q.setValueAtTime(1.2, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.17);
      break;
    }

    case 'vamp': {
      // Pulso ascendente suave de drenagem de vida
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.16);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
      break;
    }

    case 'boss_roar': {
      // Rugido grave modulando dente-de-serra
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(115, now);
      osc1.frequency.exponentialRampToValueAtTime(52, now + 0.55);
      osc2.frequency.setValueAtTime(121, now);
      osc2.frequency.exponentialRampToValueAtTime(56, now + 0.55);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.55);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.6);
      osc2.stop(now + 0.6);
      break;
    }

    case 'ui_click': {
      // Clique leve de interface
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.045);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
      break;
    }

    default:
      break;
  }
}
