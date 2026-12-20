export const CANDY_GROUPS = Object.freeze({
  PASSIVE: 'passive',
  ON_HIT: 'on_hit',
});

export const CANDIES = Object.freeze([
  Object.freeze({
    id: 'candy_titan',
    name: 'Bala de Ferro',
    group: CANDY_GROUPS.PASSIVE,
    scaleStat: 'force',
    scaleLabel: 'Escala com Força',
    weaknessElement: 'lightning',
    color: '#94a3b8',
    icon: '🛡️',
    shortDesc: 'Aumenta a Vida Máxima (e cura a diferença) além de ampliar o empurrão físico.',
    describeEffect(stats) {
      const force = stats?.force ?? 1;
      const bonusHp = 25 + force * 8;
      return `+${bonusHp} Vida Máxima (cura a diferença ao obter) e +15% de knockback.`;
    },
  }),
  Object.freeze({
    id: 'candy_swift',
    name: 'Bala Relâmpago',
    group: CANDY_GROUPS.PASSIVE,
    scaleStat: 'speed',
    scaleLabel: 'Escala com Velocidade',
    weaknessElement: 'ice',
    color: '#facc15',
    icon: '⚡',
    shortDesc: 'Acelera o ritmo dos golpes físicos reduzindo o tempo de recarga.',
    describeEffect(stats) {
      const speed = stats?.speed ?? 1;
      const cdrPct = Math.round(12 + speed * 2.5);
      return `Reduz o cooldown do golpe físico em ${cdrPct}% (teto de redução automática seguro).`;
    },
  }),
  Object.freeze({
    id: 'candy_reach',
    name: 'Bala Elástica',
    group: CANDY_GROUPS.PASSIVE,
    scaleStat: 'force',
    scaleLabel: 'Escala com Força',
    weaknessElement: 'fire',
    color: '#fb7185',
    icon: '🌀',
    shortDesc: 'Estica os braços no golpe físico aumentando alcance e abertura do arco.',
    describeEffect(stats) {
      const force = stats?.force ?? 1;
      const bonusRange = 16 + force * 3;
      return `+${bonusRange} px de alcance no golpe físico e +25° na abertura do arco.`;
    },
  }),
  Object.freeze({
    id: 'candy_phantom',
    name: 'Bala Fantasma',
    group: CANDY_GROUPS.PASSIVE,
    scaleStat: 'speed',
    scaleLabel: 'Escala com Velocidade',
    weaknessElement: 'lightning',
    color: '#a78bfa',
    icon: '👻',
    shortDesc: 'Torna o dash mais longo e frequente para atravessar cercos inimigos.',
    describeEffect(stats) {
      const speed = stats?.speed ?? 1;
      const dashCdrPct = Math.round(20 + speed * 3);
      return `Reduz cooldown do dash em ${dashCdrPct}% e aumenta a distância do dash em +25%.`;
    },
  }),
  Object.freeze({
    id: 'candy_shell',
    name: 'Bala de Casca',
    group: CANDY_GROUPS.PASSIVE,
    scaleStat: 'regen',
    scaleLabel: 'Escala com Regeneração',
    weaknessElement: 'poison',
    color: '#34d399',
    icon: '🐢',
    shortDesc: 'Cria uma carapaça resistente que amortece todo dano sofrido.',
    describeEffect(stats) {
      const regen = stats?.regen ?? 1;
      const drPct = Math.min(30, +(6 + regen * 2.2).toFixed(1));
      return `Reduz todo dano recebido em ${drPct}% (máximo de 30%).`;
    },
  }),
  Object.freeze({
    id: 'candy_ember',
    name: 'Bala Pimenta',
    group: CANDY_GROUPS.ON_HIT,
    scaleStat: 'force',
    scaleLabel: 'Escala com Força',
    weaknessElement: 'ice',
    color: '#f97316',
    icon: '🔥',
    shortDesc: 'Incendeia inimigos atingidos pelo golpe físico com dano contínuo.',
    describeEffect(stats) {
      const force = stats?.force ?? 1;
      const dps = (4 + force * 2.2).toFixed(1);
      return `Aplica queimadura por 3s causando ${dps} de dano por segundo.`;
    },
  }),
  Object.freeze({
    id: 'candy_volt',
    name: 'Bala Estática',
    group: CANDY_GROUPS.ON_HIT,
    scaleStat: 'speed',
    scaleLabel: 'Escala com Velocidade',
    weaknessElement: 'poison',
    color: '#38bdf8',
    icon: '🌩️',
    shortDesc: 'Dispara arcos elétricos para inimigos próximos ao acertar um golpe.',
    describeEffect(stats) {
      const speed = stats?.speed ?? 1;
      const pct = Math.round(35 + speed * 3);
      return `Salta raio elétrico para até 2 alvos próximos causando ${pct}% do dano do golpe.`;
    },
  }),
  Object.freeze({
    id: 'candy_vamp',
    name: 'Bala Sanguínea',
    group: CANDY_GROUPS.ON_HIT,
    scaleStat: 'regen',
    scaleLabel: 'Escala com Regeneração',
    weaknessElement: 'fire',
    color: '#ef4444',
    icon: '🩸',
    shortDesc: 'Drena vitalidade dos inimigos atingidos a cada golpe físico.',
    describeEffect(stats) {
      const regen = stats?.regen ?? 1;
      const heal = (1.2 + regen * 0.65).toFixed(1);
      return `Recupera ${heal} de HP por inimigo atingido (máx. 3 ativações por golpe).`;
    },
  }),
  Object.freeze({
    id: 'candy_quake',
    name: 'Bala Sísmica',
    group: CANDY_GROUPS.ON_HIT,
    scaleStat: 'force',
    scaleLabel: 'Escala com Força',
    weaknessElement: 'poison',
    color: '#d97706',
    icon: '💥',
    shortDesc: 'A cada 3º golpe físico, libera uma onda de choque 360° devastadora.',
    describeEffect(stats) {
      const force = stats?.force ?? 1;
      const pct = Math.round(80 + force * 6);
      return `No 3º golpe, onda 360° (115 px) causa ${pct}% do dano com forte empurrão.`;
    },
  }),
  Object.freeze({
    id: 'candy_frost',
    name: 'Bala Glacial',
    group: CANDY_GROUPS.ON_HIT,
    scaleStat: 'regen',
    scaleLabel: 'Escala com Regeneração',
    weaknessElement: 'fire',
    color: '#67e8f9',
    icon: '❄️',
    shortDesc: 'Congela parcialmente os alvos atingidos reduzindo a velocidade deles.',
    describeEffect(stats) {
      const regen = stats?.regen ?? 1;
      const duration = (1.6 + regen * 0.2).toFixed(1);
      return `Aplica lentidão de 35% aos inimigos atingidos durante ${duration}s.`;
    },
  }),
]);

export const CANDY_MAP = Object.freeze(
  CANDIES.reduce((acc, candy) => {
    acc[candy.id] = candy;
    return acc;
  }, {})
);

/**
 * Busca a definição de uma bala pelo ID.
 * @param {string} id
 */
export function getCandyById(id) {
  return CANDY_MAP[id] ?? null;
}

/**
 * Seleciona aleatoriamente 1 bala ainda não possuída na run atual.
 * Retorna `null` se todas as 10 balas já tiverem sido obtidas.
 * @param {string[]} ownedCandyIds
 * @param {() => number} [rng=Math.random]
 */
export function drawRandomAvailableCandy(ownedCandyIds = [], rng = Math.random) {
  const owned = new Set(ownedCandyIds);
  const available = CANDIES.filter((candy) => !owned.has(candy.id));
  if (available.length === 0) return null;
  const index = Math.floor(rng() * available.length);
  return available[Math.max(0, Math.min(available.length - 1, index))];
}
