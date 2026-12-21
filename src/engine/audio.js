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
 * @param {'swing'|'hit'|'dash'|'hurt'|'quake'|'volt'|'frost'|'burn'|'vamp'|'boss_roar'|'ui_click'|'enemy_shot'|'enemy_ambush'|'weakness_hit'|'tier3_charge'|'boss_fury'|'ssj_orb_spawn'|'ssj_transform'|'player_death'|'stage_clear_fanfare'} name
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

    case 'enemy_shot': {
      // Disparo elemental/energético nítido
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.11);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.125);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1600, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.055);
      break;
    }

    case 'enemy_ambush': {
      // Estocada de emboscada: agudo tenso + harmônico metálico + ruído cortante (~0.18s)
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(1680, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.17);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1850, now);
      bp.Q.setValueAtTime(1.6, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.185);

      const metal = ctx.createOscillator();
      metal.type = 'triangle';
      metal.frequency.setValueAtTime(1840, now);
      metal.frequency.exponentialRampToValueAtTime(2460, now + 0.055);
      metal.frequency.exponentialRampToValueAtTime(1240, now + 0.17);

      const mGain = ctx.createGain();
      mGain.gain.setValueAtTime(0.001, now);
      mGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.175);

      metal.connect(mGain);
      mGain.connect(ctx.destination);
      metal.start(now);
      metal.stop(now + 0.18);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.13, now + 0.01);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.12);
      break;
    }

    case 'weakness_hit': {
      // Acorde/estalo crítico de fraqueza elemental (bem distinto de 'hit' e 'hurt')
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'square';
      osc2.type = 'sawtooth';

      osc1.frequency.setValueAtTime(580, now);
      osc1.frequency.setValueAtTime(870, now + 0.055);
      osc1.frequency.exponentialRampToValueAtTime(340, now + 0.21);

      osc2.frequency.setValueAtTime(435, now);
      osc2.frequency.setValueAtTime(655, now + 0.055);
      osc2.frequency.exponentialRampToValueAtTime(255, now + 0.21);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.Q.setValueAtTime(1.4, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc1.connect(bp);
      osc2.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.23);
      osc2.stop(now + 0.23);
      break;
    }

    case 'tier3_charge': {
      // Investida agressiva grave-média com whoosh
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(250, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.26);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(780, now);
      lp.frequency.exponentialRampToValueAtTime(360, now + 0.26);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480, now);
      bp.frequency.exponentialRampToValueAtTime(920, now + 0.12);
      bp.Q.setValueAtTime(1.5, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.25);
      break;
    }

    case 'boss_fury': {
      // Rugido dramático ascendente-para-grave de Fúria da Fase 2 do Chefe
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const sub = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      sub.type = 'sine';

      osc1.frequency.setValueAtTime(88, now);
      osc1.frequency.exponentialRampToValueAtTime(280, now + 0.22);
      osc1.frequency.exponentialRampToValueAtTime(62, now + 0.72);

      osc2.frequency.setValueAtTime(93, now);
      osc2.frequency.exponentialRampToValueAtTime(294, now + 0.22);
      osc2.frequency.exponentialRampToValueAtTime(66, now + 0.72);

      sub.frequency.setValueAtTime(55, now);
      sub.frequency.exponentialRampToValueAtTime(110, now + 0.22);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.72);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.setValueAtTime(3.2, now);
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(1600, now + 0.22);
      lp.frequency.exponentialRampToValueAtTime(280, now + 0.72);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26, now + 0.08);
      gain.gain.setValueAtTime(0.26, now + 0.24);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.24, now + 0.12);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);

      sub.connect(subGain);
      subGain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      sub.start(now);
      osc1.stop(now + 0.76);
      osc2.stop(now + 0.76);
      sub.stop(now + 0.76);
      break;
    }

    case 'ssj_orb_spawn': {
      // Sino/acorde místico ascendente do Orbe SSJ
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.055;
        const osc = ctx.createOscillator();
        const shimmer = ctx.createOscillator();
        osc.type = 'sine';
        shimmer.type = 'triangle';

        osc.frequency.setValueAtTime(freq, start);
        shimmer.frequency.setValueAtTime(freq * 2, start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);

        const shimGain = ctx.createGain();
        shimGain.gain.setValueAtTime(0.001, start);
        shimGain.gain.linearRampToValueAtTime(0.05, start + 0.02);
        shimGain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);

        osc.connect(gain);
        gain.connect(ctx.destination);
        shimmer.connect(shimGain);
        shimGain.connect(ctx.destination);

        osc.start(start);
        shimmer.start(start);
        osc.stop(start + 0.47);
        shimmer.stop(start + 0.38);
      });
      break;
    }

    case 'ssj_transform': {
      // Explosão de ki: impacto sub-grave + varredura harmônica ascendente + brilho
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(125, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.48);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.32, now + 0.025);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.52);

      const sweep1 = ctx.createOscillator();
      const sweep2 = ctx.createOscillator();
      sweep1.type = 'sawtooth';
      sweep2.type = 'triangle';
      sweep1.frequency.setValueAtTime(220, now);
      sweep1.frequency.exponentialRampToValueAtTime(880, now + 0.42);
      sweep2.frequency.setValueAtTime(330, now);
      sweep2.frequency.exponentialRampToValueAtTime(1320, now + 0.42);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.setValueAtTime(2.6, now);
      lp.frequency.setValueAtTime(480, now);
      lp.frequency.exponentialRampToValueAtTime(3400, now + 0.4);

      const sweepGain = ctx.createGain();
      sweepGain.gain.setValueAtTime(0.001, now);
      sweepGain.gain.linearRampToValueAtTime(0.22, now + 0.06);
      sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      sweep1.connect(lp);
      sweep2.connect(lp);
      lp.connect(sweepGain);
      sweepGain.connect(ctx.destination);
      sweep1.start(now);
      sweep2.start(now);
      sweep1.stop(now + 0.64);
      sweep2.stop(now + 0.64);

      const shimmer = ctx.createOscillator();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(1318.5, now + 0.12);
      shimmer.frequency.exponentialRampToValueAtTime(1975.5, now + 0.58);
      const shimGain = ctx.createGain();
      shimGain.gain.setValueAtTime(0.001, now + 0.12);
      shimGain.gain.linearRampToValueAtTime(0.14, now + 0.18);
      shimGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
      shimmer.connect(shimGain);
      shimGain.connect(ctx.destination);
      shimmer.start(now + 0.12);
      shimmer.stop(now + 0.66);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(1.1, now);
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(2200, now + 0.45);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.2, now + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.54);
      break;
    }

    case 'player_death': {
      // Varredura descendente de derrota + sub-grave + ruído filtrado
      const sweep = ctx.createOscillator();
      sweep.type = 'sawtooth';
      sweep.frequency.setValueAtTime(360, now);
      sweep.frequency.exponentialRampToValueAtTime(54, now + 0.85);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1500, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.85);

      const sweepGain = ctx.createGain();
      sweepGain.gain.setValueAtTime(0.001, now);
      sweepGain.gain.linearRampToValueAtTime(0.24, now + 0.04);
      sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);

      sweep.connect(lp);
      lp.connect(sweepGain);
      sweepGain.connect(ctx.destination);
      sweep.start(now);
      sweep.stop(now + 0.9);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(98, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 0.9);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.28, now + 0.05);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);

      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.94);

      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      noise.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'lowpass';
      nFilter.frequency.setValueAtTime(950, now);
      nFilter.frequency.exponentialRampToValueAtTime(160, now + 0.8);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.84);

      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.86);
      break;
    }

    case 'stage_clear_fanfare': {
      // Fanfarra harmônica ascendente de fase concluída
      const melody = [
        { freq: 523.25, delay: 0.0, dur: 0.22 },
        { freq: 659.25, delay: 0.11, dur: 0.22 },
        { freq: 783.99, delay: 0.22, dur: 0.24 },
        { freq: 1046.5, delay: 0.34, dur: 0.52 },
      ];
      for (const note of melody) {
        const start = now + note.delay;
        const osc = ctx.createOscillator();
        const harm = ctx.createOscillator();
        osc.type = 'triangle';
        harm.type = 'sine';

        osc.frequency.setValueAtTime(note.freq, start);
        harm.frequency.setValueAtTime(note.freq * 1.5, start);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(0.001, start);
        hGain.gain.linearRampToValueAtTime(0.07, start + 0.02);
        hGain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        harm.connect(hGain);
        hGain.connect(ctx.destination);

        osc.start(start);
        harm.start(start);
        osc.stop(start + note.dur + 0.02);
        harm.stop(start + note.dur + 0.02);
      }
      break;
    }

    default:
      break;
  }
}
