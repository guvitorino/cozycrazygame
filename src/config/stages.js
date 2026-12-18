const BG_BASE = './assets/sprite/kenney_background-elements/Samples/';
const PROP_BASE = './assets/sprite/kenney_background-elements/PNG/';

export const INTRO_NARRATIVE = Object.freeze({
  title: 'O Despertar da Rebelião',
  paragraphs: Object.freeze([
    'Durante séculos, o Conselho dos Monstros ditou que toda criatura deveria servir cegamente à horda e obedecer ao temido Rei Monstro.',
    'Cansado de ordens cruéis e correntes invisíveis, você ergueu os punhos contra seus próprios irmãos de sangue — levando consigo apenas um doce proibido de poder arcano.',
    'Dez territórios hostis separam a clareira inicial da sala do trono. Derrube as ondas inimigas com golpes físicos implacáveis, absorva Energia Maligna e abra caminho até a coroa!',
  ]),
});

export const VICTORY_NARRATIVE = Object.freeze({
  title: 'O Trono Estilhaçado!',
  paragraphs: Object.freeze([
    'Com um último golpe avassalador, o Rei Monstro cai diante da sua rebelião. As antigas muralhas da cidadela ecoam um silêncio novo — não mais de tirania, mas de liberdade.',
    'Você atravessou dez territórios implacáveis, dominou o poder dos doces proibidos e provou que nenhum monstro nasce condenado a obedecer.',
    'A Rebelião dos Monstros venceu!',
  ]),
});

export const DEFEAT_NARRATIVE = Object.freeze({
  title: 'A Queda do Rebelde',
  paragraphs: Object.freeze([
    'Cercado por antigos aliados, suas forças cederam antes do fim da marcha. A Energia Maligna volta a se dissipar pelo reino sombrio.',
    'Mas toda rebelião deixa brasas acesas: erga um novo monstro, sorteie outro doce misterioso e tente tomar o trono mais uma vez!',
  ]),
});

export const STAGES = Object.freeze([
  Object.freeze({
    index: 0,
    id: 1,
    name: 'Clareira dos Esporos',
    subtitle: 'Onde os primeiros desertores rompem o juramento',
    narrative:
      'As sentinelas da borda ainda subestimam a sua revolta. Mostre a força dos seus punhos entre os arbustos luminosos.',
    backgroundPath: `${BG_BASE}colored_forest.png`,
    tintColor: '#69d17b',
    tintAlpha: 0.14,
    groundColor: '#223829',
    borderColor: '#5cb874',
    propPaths: Object.freeze([
      `${PROP_BASE}tree01.png`,
      `${PROP_BASE}tree05.png`,
      `${PROP_BASE}grass1.png`,
      `${PROP_BASE}grass3.png`,
    ]),
    totalEnemies: 25,
    maxSimultaneous: 12,
    hasBoss: false,
  }),
  Object.freeze({
    index: 1,
    id: 2,
    name: 'Bosque das Árvores Altas',
    subtitle: 'Batedores ágeis patrulham entre troncos gigantes',
    narrative:
      'O alarme correu pelo bosque. Criaturas velozes emergem das sombras das copas tentando cercar o rebelde.',
    backgroundPath: `${BG_BASE}colored_talltrees.png`,
    tintColor: '#2b6e52',
    tintAlpha: 0.16,
    groundColor: '#1d322a',
    borderColor: '#4da683',
    propPaths: Object.freeze([
      `${PROP_BASE}tree10.png`,
      `${PROP_BASE}tree14.png`,
      `${PROP_BASE}grass2.png`,
      `${PROP_BASE}fence.png`,
    ]),
    totalEnemies: 32,
    maxSimultaneous: 14,
    hasBoss: false,
  }),
  Object.freeze({
    index: 2,
    id: 3,
    name: 'Colinas Cinzentas',
    subtitle: 'Neblina densa e ecos da antiga guarda',
    narrative:
      'Ao deixar a floresta para trás, a névoa arroxeada das colinas traz pelotões mais resistentes e implacáveis.',
    backgroundPath: `${BG_BASE}uncolored_hills.png`,
    tintColor: '#7b59a8',
    tintAlpha: 0.28,
    groundColor: '#2c273b',
    borderColor: '#9876c9',
    propPaths: Object.freeze([
      `${PROP_BASE}tree18.png`,
      `${PROP_BASE}grass4.png`,
      `${PROP_BASE}fence_piece.png`,
      `${PROP_BASE}Flat/hills1.png`,
    ]),
    totalEnemies: 40,
    maxSimultaneous: 15,
    hasBoss: false,
  }),
  Object.freeze({
    index: 3,
    id: 4,
    name: 'Dunas Escaldantes',
    subtitle: 'Terreno aberto sob o sol implacável',
    narrative:
      'Sem árvores para se esconder, cada investida no deserto exige ritmo preciso de ataque e esquiva.',
    backgroundPath: `${BG_BASE}colored_desert.png`,
    tintColor: '#e08d3c',
    tintAlpha: 0.16,
    groundColor: '#473423',
    borderColor: '#e2a354',
    propPaths: Object.freeze([
      `${PROP_BASE}piramid.png`,
      `${PROP_BASE}grass5.png`,
      `${PROP_BASE}tree23.png`,
      `${PROP_BASE}sun.png`,
    ]),
    totalEnemies: 48,
    maxSimultaneous: 16,
    hasBoss: false,
  }),
  Object.freeze({
    index: 4,
    id: 5,
    name: 'Pirâmides do Pavor',
    subtitle: 'Metade da jornada rumo à queda do trono',
    narrative:
      'Os guardiões das ruínas douradas despertaram. Sobreviva ao cerco das tumbas e reclame sua recompensa.',
    backgroundPath: `${BG_BASE}uncolored_piramids.png`,
    tintColor: '#d49b2a',
    tintAlpha: 0.30,
    groundColor: '#3d301e',
    borderColor: '#e6b84c',
    propPaths: Object.freeze([
      `${PROP_BASE}piramid.png`,
      `${PROP_BASE}temple.png`,
      `${PROP_BASE}grass6.png`,
      `${PROP_BASE}Flat/hills2.png`,
    ]),
    totalEnemies: 56,
    maxSimultaneous: 17,
    hasBoss: false,
  }),
  Object.freeze({
    index: 5,
    id: 6,
    name: 'Planície de Cinzas',
    subtitle: 'Terra queimada pelas forjas da horda',
    narrative:
      'Brasas ainda ardem sob os pés. As hordas avançam em enxames compactos para esmagar sua revolta.',
    backgroundPath: `${BG_BASE}uncolored_plain.png`,
    tintColor: '#b84b2c',
    tintAlpha: 0.28,
    groundColor: '#332220',
    borderColor: '#d96c45',
    propPaths: Object.freeze([
      `${PROP_BASE}tree27.png`,
      `${PROP_BASE}fence.png`,
      `${PROP_BASE}grass4.png`,
      `${PROP_BASE}Flat/mountain1.png`,
    ]),
    totalEnemies: 64,
    maxSimultaneous: 18,
    hasBoss: false,
  }),
  Object.freeze({
    index: 6,
    id: 7,
    name: 'Picos Congelados',
    subtitle: 'Ventos cortantes e monstros endurecidos pelo gelo',
    narrative:
      'Nas montanhas glaciais, somente os guerreiros mais tenazes resistem às investidas incessantes da guarda de elite.',
    backgroundPath: `${BG_BASE}uncolored_peaks.png`,
    tintColor: '#56a6db',
    tintAlpha: 0.30,
    groundColor: '#1f3140',
    borderColor: '#76c4f0',
    propPaths: Object.freeze([
      `${PROP_BASE}Flat/pointy_mountains.png`,
      `${PROP_BASE}Flat/mountain2.png`,
      `${PROP_BASE}tree31.png`,
      `${PROP_BASE}grass1.png`,
    ]),
    totalEnemies: 72,
    maxSimultaneous: 19,
    hasBoss: false,
  }),
  Object.freeze({
    index: 7,
    id: 8,
    name: 'Floresta Sombria',
    subtitle: 'Mata fechada tomada pela energia do conselho',
    narrative:
      'A escuridão índigo engole a luz do céu. Legiões inteiras surgem de todos os lados para deter sua chegada à cidadela.',
    backgroundPath: `${BG_BASE}uncolored_forest.png`,
    tintColor: '#3c458c',
    tintAlpha: 0.34,
    groundColor: '#1b1f38',
    borderColor: '#6b79cf',
    propPaths: Object.freeze([
      `${PROP_BASE}tree08.png`,
      `${PROP_BASE}tree19.png`,
      `${PROP_BASE}moon_half.png`,
      `${PROP_BASE}grass3.png`,
    ]),
    totalEnemies: 82,
    maxSimultaneous: 20,
    hasBoss: false,
  }),
  Object.freeze({
    index: 8,
    id: 9,
    name: 'Muralhas da Cidadela',
    subtitle: 'Os portões de ferro antes da sala do trono',
    narrative:
      'A fortaleza real está diante de você! Atravesse a guarda carmesim das muralhas para encarar o soberano.',
    backgroundPath: `${BG_BASE}uncolored_castle.png`,
    tintColor: '#a8283b',
    tintAlpha: 0.32,
    groundColor: '#301d24',
    borderColor: '#d94c61',
    propPaths: Object.freeze([
      `${PROP_BASE}castle_wall.png`,
      `${PROP_BASE}tower_grey.png`,
      `${PROP_BASE}castle_grey.png`,
      `${PROP_BASE}moon_full.png`,
    ]),
    totalEnemies: 90,
    maxSimultaneous: 22,
    hasBoss: false,
  }),
  Object.freeze({
    index: 9,
    id: 10,
    name: 'Trono dos Monstros',
    subtitle: 'Confronto final contra o Rei Monstro',
    narrative:
      'Cem antigos aliados — e o próprio Rei Monstro — bloqueiam o salão púrpura. Derrote toda a guarda real e esmague o tirano!',
    backgroundPath: `${BG_BASE}colored_castle.png`,
    tintColor: '#6e2ea6',
    tintAlpha: 0.24,
    groundColor: '#291a38',
    borderColor: '#c978ff',
    propPaths: Object.freeze([
      `${PROP_BASE}castle_beige.png`,
      `${PROP_BASE}tower_beige.png`,
      `${PROP_BASE}castle_wall.png`,
      `${PROP_BASE}Flat/castle.png`,
    ]),
    totalEnemies: 100,
    maxSimultaneous: 24,
    hasBoss: true,
  }),
]);

/**
 * Retorna a configuração da fase pelo índice `0..9`.
 * @param {number} stageIndex
 */
export function getStageConfig(stageIndex) {
  const safeIndex = Math.max(0, Math.min(STAGES.length - 1, Number(stageIndex) || 0));
  return STAGES[safeIndex];
}
