/**
 * Biblioteca de ícones SVG vetoriais (estilo Cartoon Sombrio / Indie Polido).
 * 100% offline, sem emojis de sistema, com traços expressivos e alto contraste.
 */

const SVG_PATHS = Object.freeze({
  // Controles e utilidades
  soundOn: '<path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" opacity="0.25"/><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  soundOff: '<path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" opacity="0.25"/><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1.5" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1.5" fill="currentColor"/>',
  play: '<path d="M6 4l14 8-14 8V4z" fill="currentColor"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" opacity="0.16"/><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/>',
  swords: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M9.5 17.5L21 6V3h-3L6.5 14.5"/><path d="M11 19l-6-6"/><path d="M8 16l-4 4"/><path d="M5 21l-2-2"/>',
  crown: '<path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z" fill="currentColor" opacity="0.28"/><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z"/><path d="M4 21h16"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="currentColor" opacity="0.25"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3"/><path d="M17 6h3v2a3 3 0 0 1-3 3"/><path d="M12 14v5"/><path d="M8 20h8"/>',
  clock: '<circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.16"/><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  scroll: '<path d="M8 4h11a2 2 0 0 1 2 2v2h-3v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2h3V6a2 2 0 0 1 2-2z" fill="currentColor" opacity="0.18"/><path d="M8 4h11a2 2 0 0 1 2 2v2h-3v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2h3V6a2 2 0 0 1 2-2z"/><path d="M10 9h5"/><path d="M10 13h5"/>',
  warning: '<path d="M12 3L2.5 19.5h19L12 3z" fill="currentColor" opacity="0.24"/><path d="M12 3L2.5 19.5h19L12 3z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.8" r="1" fill="currentColor"/>',
  skull: '<path d="M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.8 3.5 6v2.5A1.5 1.5 0 0 0 10 20h4a1.5 1.5 0 0 0 1.5-1.5V16c2.1-1.2 3.5-3.4 3.5-6a7 7 0 0 0-7-7z" fill="currentColor" opacity="0.22"/><path d="M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.8 3.5 6v2.5A1.5 1.5 0 0 0 10 20h4a1.5 1.5 0 0 0 1.5-1.5V16c2.1-1.2 3.5-3.4 3.5-6a7 7 0 0 0-7-7z"/><circle cx="9.2" cy="11" r="1.4" fill="currentColor"/><circle cx="14.8" cy="11" r="1.4" fill="currentColor"/><path d="M10 17v3"/><path d="M14 17v3"/>',
  sparkle: '<path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z" fill="currentColor" opacity="0.28"/><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  arrowUp: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>',
  erArrowDown: '<path d="M9 3h6v9h4.5L12 21 4.5 12H9V3z" fill="#070508" stroke="#f4ead5" stroke-width="3" stroke-linejoin="round"/><path d="M9 3h6v9h4.5L12 21 4.5 12H9V3z" fill="#070508" stroke="#070508" stroke-width="0.6" stroke-linejoin="round"/>',
  erArrowUp: '<path d="M9 21h6v-9h4.5L12 3 4.5 12H9v9z" fill="currentColor" stroke="#070508" stroke-width="3" stroke-linejoin="round"/><path d="M9 21h6v-9h4.5L12 3 4.5 12H9v9z" fill="currentColor" stroke="none"/>',
  shield: '<path d="M12 3l7.5 3.2v5.6c0 4.6-3.2 8-7.5 9.4-4.3-1.4-7.5-4.8-7.5-9.4V6.2L12 3z" fill="currentColor" opacity="0.28"/><path d="M12 3l7.5 3.2v5.6c0 4.6-3.2 8-7.5 9.4-4.3-1.4-7.5-4.8-7.5-9.4V6.2L12 3z"/>',
  flame: '<path d="M12 2.5c2.2 3.2 6 5.6 6 10.2a6 6 0 1 1-12 0c0-2.5 1.3-4.7 3-6.4.2 1.8 1.2 2.9 2.3 3.2-.5-2.3-.2-4.7.7-7z" fill="currentColor" opacity="0.3"/><path d="M12 2.5c2.2 3.2 6 5.6 6 10.2a6 6 0 1 1-12 0c0-2.5 1.3-4.7 3-6.4.2 1.8 1.2 2.9 2.3 3.2-.5-2.3-.2-4.7.7-7z"/>',
  keyboard: '<rect x="2.5" y="5.5" width="19" height="13" rx="2" fill="currentColor" opacity="0.18"/><rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M6 10h1"/><path d="M10 10h1"/><path d="M14 10h1"/><path d="M18 10h0.5"/><path d="M7 14h10"/>',

  // Vitais e Atributos
  heart: '<path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.7 4.5 7.3 4.5c2 0 3.7 1.1 4.7 2.7 1-1.6 2.7-2.7 4.7-2.7 3.6 0 5.7 3.5 4.5 6.8-1.7 4.5-9.2 9.2-9.2 9.2z" fill="currentColor" opacity="0.32"/><path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.7 4.5 7.3 4.5c2 0 3.7 1.1 4.7 2.7 1-1.6 2.7-2.7 4.7-2.7 3.6 0 5.7 3.5 4.5 6.8-1.7 4.5-9.2 9.2-9.2 9.2z"/>',
  orb: '<circle cx="12" cy="12" r="8.5" fill="currentColor" opacity="0.25"/><circle cx="12" cy="12" r="8.5"/><path d="M12 6.5l2.2 3.8 3.8 1.7-3.8 1.7L12 17.5l-2.2-3.8L6 12l3.8-1.7L12 6.5z" fill="currentColor"/>',
  dash: '<path d="M3 8h9a3 3 0 1 0-2.5-4.6"/><path d="M3 13h14a3 3 0 1 1-2.5 4.6"/><path d="M3 18h6"/>',
  speed: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="currentColor" opacity="0.3"/><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  force: '<path d="M14.5 4.5l5 5-9.5 9.5-5.5.5.5-5.5 9.5-9.5z" fill="currentColor" opacity="0.25"/><path d="M14.5 4.5l5 5-9.5 9.5-5.5.5.5-5.5 9.5-9.5z"/><path d="M12 7l5 5"/>',
  regen: '<path d="M12 4v16"/><path d="M4 12h16"/><circle cx="12" cy="12" r="9" fill="currentColor" opacity="0.18"/>',
  luck: '<path d="M12 12c-2.5-3.5-7-2.5-7 1s3.5 4.5 7 1c3.5 3.5 7 2.5 7-1s-4.5-4.5-7-1z" fill="currentColor" opacity="0.26"/><path d="M12 12c-3.5-2.5-2.5-7 1-7s4.5 3.5 1 7" fill="currentColor" opacity="0.26"/><path d="M12 12c2.5-3.5 1.5-7-1.5-7S6 8.5 9.5 11"/><path d="M12 12c-2.5-3.5-7-2.5-7 1s3.5 4.5 7 1c3.5 3.5 7 2.5 7-1s-4.5-4.5-7-1z"/><path d="M12 14v7"/>',

  // Elementos
  fire: '<path d="M12 2.5c2.2 3.2 6 5.6 6 10.2a6 6 0 1 1-12 0c0-2.5 1.3-4.7 3-6.4.2 1.8 1.2 2.9 2.3 3.2-.5-2.3-.2-4.7.7-7z" fill="currentColor" opacity="0.3"/><path d="M12 2.5c2.2 3.2 6 5.6 6 10.2a6 6 0 1 1-12 0c0-2.5 1.3-4.7 3-6.4.2 1.8 1.2 2.9 2.3 3.2-.5-2.3-.2-4.7.7-7z"/>',
  ice: '<path d="M12 2v20"/><path d="M3.3 7l17.4 10"/><path d="M20.7 7L3.3 17"/><path d="M9.5 4.5L12 7l2.5-2.5"/><path d="M9.5 19.5L12 17l2.5 2.5"/>',
  lightning: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="currentColor" opacity="0.32"/><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  poison: '<path d="M12 3c4.4 0 8 3.2 8 7.2 0 2.5-1.3 4.6-3.4 5.9V19a2 2 0 0 1-2 2h-5.2a2 2 0 0 1-2-2v-2.9C5.3 14.8 4 12.7 4 10.2 4 6.2 7.6 3 12 3z" fill="currentColor" opacity="0.25"/><path d="M12 3c4.4 0 8 3.2 8 7.2 0 2.5-1.3 4.6-3.4 5.9V19a2 2 0 0 1-2 2h-5.2a2 2 0 0 1-2-2v-2.9C5.3 14.8 4 12.7 4 10.2 4 6.2 7.6 3 12 3z"/><circle cx="9.2" cy="10.8" r="1.3" fill="currentColor"/><circle cx="14.8" cy="10.8" r="1.3" fill="currentColor"/>',

  // Balas (genérica + 10 únicas)
  candy: '<ellipse cx="12" cy="12" rx="6" ry="5" fill="currentColor" opacity="0.28"/><ellipse cx="12" cy="12" rx="6" ry="5"/><path d="M6 12L2.5 8.5v7L6 12z"/><path d="M18 12l3.5-3.5v7L18 12z"/><path d="M9.5 9.5c1.5 1 3.5 1 5 0"/>',
  candy_titan: '<path d="M12 3l7.5 3.2v5.6c0 4.6-3.2 8-7.5 9.4-4.3-1.4-7.5-4.8-7.5-9.4V6.2L12 3z" fill="currentColor" opacity="0.28"/><path d="M12 3l7.5 3.2v5.6c0 4.6-3.2 8-7.5 9.4-4.3-1.4-7.5-4.8-7.5-9.4V6.2L12 3z"/><path d="M12 7.5v8.5"/>',
  candy_swift: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="currentColor" opacity="0.32"/><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  candy_reach: '<path d="M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0" opacity="0.18" fill="currentColor"/><path d="M12 4a8 8 0 0 1 8 8"/><path d="M12 8a4 4 0 0 1 4 4"/><path d="M4 12a8 8 0 0 0 8 8"/><path d="M8 12a4 4 0 0 0 4 4"/>',
  candy_phantom: '<path d="M5 20V11a7 7 0 0 1 14 0v9l-2.8-2-2.2 2-2-2-2 2-2.2-2L5 20z" fill="currentColor" opacity="0.28"/><path d="M5 20V11a7 7 0 0 1 14 0v9l-2.8-2-2.2 2-2-2-2 2-2.2-2L5 20z"/><circle cx="9.5" cy="11" r="1.2" fill="currentColor"/><circle cx="14.5" cy="11" r="1.2" fill="currentColor"/>',
  candy_shell: '<path d="M4 15a8 8 0 0 1 16 0v2H4v-2z" fill="currentColor" opacity="0.28"/><path d="M4 15a8 8 0 0 1 16 0v2H4v-2z"/><path d="M12 7v10"/><path d="M7.5 9.5L12 12l4.5-2.5"/>',
  candy_ember: '<path d="M12 2.5c2.2 3.2 6 5.6 6 10.2a6 6 0 1 1-12 0c0-2.5 1.3-4.7 3-6.4.2 1.8 1.2 2.9 2.3 3.2-.5-2.3-.2-4.7.7-7z" fill="currentColor" opacity="0.3"/><path d="M12 2.5c2.2 3.2 6 5.6 6 10.2a6 6 0 1 1-12 0c0-2.5 1.3-4.7 3-6.4.2 1.8 1.2 2.9 2.3 3.2-.5-2.3-.2-4.7.7-7z"/>',
  candy_volt: '<path d="M7 10a4.5 4.5 0 0 1 8.7-1.2A3.5 3.5 0 1 1 17 15H7a3.5 3.5 0 0 1 0-5z" fill="currentColor" opacity="0.22"/><path d="M13 11l-2.5 4.5h3L11.5 21"/>',
  candy_vamp: '<path d="M12 3.5C12 3.5 5.5 10.2 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.2 12 3.5 12 3.5z" fill="currentColor" opacity="0.32"/><path d="M12 3.5C12 3.5 5.5 10.2 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.2 12 3.5 12 3.5z"/>',
  candy_quake: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 3v3"/><path d="M12 18v3"/><path d="M3 12h3"/><path d="M18 12h3"/><path d="M5.6 5.6l2.2 2.2"/><path d="M16.2 16.2l2.2 2.2"/><path d="M18.4 5.6l-2.2 2.2"/><path d="M7.8 16.2l-2.2 2.2"/>',
  candy_frost: '<path d="M12 2v20"/><path d="M3.3 7l17.4 10"/><path d="M20.7 7L3.3 17"/><circle cx="12" cy="12" r="2.5" fill="currentColor" opacity="0.35"/>',
});

/**
 * Retorna string HTML de um ícone SVG inline.
 * @param {string} name
 * @param {object} [opts]
 * @param {number} [opts.size=16]
 * @param {string} [opts.className='']
 */
export function iconMarkup(name, { size = 16, className = '' } = {}) {
  const inner = SVG_PATHS[name] ?? SVG_PATHS.sparkle;
  const cls = className ? `ui-icon ${className}` : 'ui-icon';
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

/**
 * Cria um elemento SVG DOM pronto para appendChild.
 * @param {string} name
 * @param {object} [opts]
 * @param {number} [opts.size=16]
 * @param {string} [opts.className='']
 */
export function createIconEl(name, opts = {}) {
  const template = document.createElement('template');
  template.innerHTML = iconMarkup(name, opts);
  return template.content.firstElementChild;
}

/**
 * Retorna o nome do ícone SVG correspondente a um ID de bala.
 * @param {string} candyId
 */
export function getCandyIconName(candyId) {
  return SVG_PATHS[candyId] ? candyId : 'candy';
}

/**
 * Retorna o nome do ícone SVG correspondente a um elemento.
 * @param {string} elementKey
 */
export function getElementIconName(elementKey) {
  return SVG_PATHS[elementKey] ? elementKey : 'warning';
}

/**
 * Retorna o nome do ícone SVG correspondente a um atributo.
 * @param {string} statKey
 */
export function getStatIconName(statKey) {
  return SVG_PATHS[statKey] ? statKey : 'sparkle';
}
