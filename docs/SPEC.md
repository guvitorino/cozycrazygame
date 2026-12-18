# SPEC.md — Contrato Compartilhado (Rebelião dos Monstros)

Este documento define a arquitetura, os contratos de dados, as fórmulas de jogo, o catálogo de balas, os 10 ambientes e o mapeamento de assets. **Todos os agentes do Swarm devem obedecer rigorosamente a este contrato.**

---

## 1. Arquitetura de Arquivos (ES Modules Puro — Zero Build)

```text
cozycrazygame/
├── index.html                  # Canvas + overlays de UI (criação, narrativa, upgrade, HUD, fim)
├── styles.css                  # Estilização cartunesca/arcade responsiva
├── AGENTS.md                   # Regras de negócio
├── docs/
│   ├── SPEC.md                 # Este contrato compartilhado
│   └── SWARM_PLAN.md           # Divisão de tarefas e ordem de execução do Swarm
├── assets/
│   ├── sprite/
│   │   ├── kenney_monster-builder-pack/
│   │   └── kenney_background-elements/
│   └── audio/
│       ├── kenney_music-jingles/
│       └── kenney_voiceover-pack-fighter/
└── src/
    ├── main.js                 # Bootstrap, máquina de estados de tela e loop principal (rAF)
    ├── config/
    │   ├── contract.js         # Constantes globais, fórmulas, limites e defaults
    │   ├── stages.js           # Definição dos 10 ambientes, narrativas e contagem de inimigos
    │   └── candies.js          # Catálogo das 10 balas únicas (5 passivas + 5 efeitos de golpe)
    ├── engine/
    │   ├── assets.js           # Loader assíncrono de imagens (com fallback Canvas 2D)
    │   ├── audio.js            # Gestor de áudio (.ogg Kenney + SFX Web Audio API pós-interação)
    │   ├── input.js            # Teclado (WASD/Setas/Espaço/Shift) + Mouse (posição/cliques)
    │   └── storage.js          # Recordes/estatísticas em localStorage
    ├── gameplay/
    │   ├── levels.js           # Regra estrita de níveis 1–100 (3 tiers por fase)
    │   ├── player.js           # Movimento, dash, regeneração, golpe físico em arco e status
    │   ├── combat.js           # Colisão do arco melee, knockback e efeitos das 10 balas
    │   └── enemies.js          # Spawner em ondas (até 100/sala), IA melee e Chefe da Fase 10
    ├── render/
    │   ├── monsterRenderer.js  # Compositor modular de monstros (partes Kenney + animação)
    │   ├── arenaRenderer.js    # Render dos 10 ambientes (backgrounds Kenney + tint/props)
    │   └── effectsRenderer.js  # Arcos de golpe, partículas, textos de dano e efeitos das balas
    └── ui/
        ├── creatorUI.js        # Montador modular + sorteio da 1ª bala misteriosa
        ├── hudUI.js            # HUD in-game (HP, Energia Maligna, fase, inimigos, balas)
        ├── narrativeUI.js      # Modal curto de história (intro, entre fases, vitória/derrota)
        └── upgradeUI.js        # Santuário de Energia Maligna (1 parada por fase, 4 status 1–10)
```

---

## 2. Máquina de Estados da Aplicação (`GameScreen`)

```text
TITLE_CREATOR ──► NARRATIVE_INTRO ──► PLAYING (Fase N)
                                         │
              ┌──────────────────────────┴──────────────────────────┐
              ▼ (HP <= 0)                                           ▼ (Todos inimigos derrotados)
          GAME_OVER ──► TITLE_CREATOR                     STAGE_REWARD (+1 Bala + Narrativa)
                                                                    │
                                                     ┌──────────────┴──────────────┐
                                                     ▼ (Fase < 10)                 ▼ (Fase === 10)
                                               UPGRADE_SHOP                     VICTORY ──► TITLE_CREATOR
                                               (1 parada livre)
                                                     │
                                                     ▼
                                            PLAYING (Fase N + 1)
```

---

## 3. Contratos de Dados Compartilhados

### 3.1. Aparência Modular do Monstro (`MonsterAppearance`)
Usa arquivos de `./assets/sprite/kenney_monster-builder-pack/PNG/Default/`:
```js
/**
 * @typedef {Object} MonsterAppearance
 * @property {'blue'|'dark'|'green'|'red'|'white'|'yellow'} color
 * @property {string} body    // ex: 'body_blueA.png' (A..F)
 * @property {string} arm     // ex: 'arm_blueA.png' (A..E)
 * @property {string} leg     // ex: 'leg_blueA.png' (A..E)
 * @property {string} eye     // ex: 'eye_angry_red.png'
 * @property {string} mouth   // ex: 'mouth_closed_fangs.png' ou 'mouthA.png'
 * @property {string|null} detail // ex: 'detail_blue_horn_small.png' ou null
 */
```

### 3.2. Atributos do Jogador (`PlayerStats`)
Cada status vai de **1 a 10**.
```js
/**
 * @typedef {Object} PlayerStats
 * @property {number} speed   // 1..10 — velocidade de movimento e escala de agilidade
 * @property {number} force   // 1..10 — dano dos golpes físicos e escala de impacto
 * @property {number} regen   // 1..10 — recuperação de vida/s e escala de sustentação
 * @property {number} luck    // 1..10 — ZERO EFEITO MECÂNICO (pegadinha obrigatória)
 */
```

### 3.3. Regra Rígida da Pegadinha (`luck` / Sorte)
- `stats.luck` **PODE** ser lido apenas por:
  - `upgradeUI.js` (para exibir nível, custo e descrição convincente, ex: *"Aumenta a afinidade com o destino sombrio e eventos raros."*).
  - `storage.js` / telas de resumo (para mostrar quanto o jogador gastou em Sorte, opcionalmente com uma piada sutil na tela de vitória/derrota).
- `stats.luck` **NUNCA PODE** ser importado ou referenciado em `combat.js`, `player.js`, `enemies.js`, `levels.js` ou `candies.js`.

### 3.4. Estado da Run (`RunState`)
```js
/**
 * @typedef {Object} RunState
 * @property {number} stageIndex         // 0..9 (Fase 1..10)
 * @property {number} stageBaseLevel     // baseAtual da fase atual (1..100)
 * @property {number[]} stageTiers       // exatamente 3 níveis [t1, t2, t3]
 * @property {number} evilEnergy         // Energia Maligna acumulada
 * @property {PlayerStats} stats         // { speed, force, regen, luck }
 * @property {string[]} candies          // IDs das balas obtidas (sem repetição, máx 10)
 * @property {MonsterAppearance} appearance
 * @property {number} totalKills
 * @property {number} runTimeSeconds
 */
```

---

## 4. Fórmulas Oficiais de Gameplay

### 4.1. Sistema de Níveis dos Inimigos (`src/gameplay/levels.js`)
- **Fase 1 (`stageIndex === 0`):**
  - `baseAtual = randomInt(1, 20)`
- **Fases 2 a 10 (`stageIndex >= 1`):**
  - `nextBase = Math.min(100, prevBase + 10)` (garantindo `nextBase >= prevBase` e teto `100`).
- **Os 3 níveis distintos da sala (`stageTiers`):**
  - Quando `baseAtual <= 90`: `[baseAtual, Math.min(100, baseAtual + 5), Math.min(100, baseAtual + 10)]`
  - Quando `baseAtual > 90` (próximo do teto 100): `[Math.max(prevBase, Math.min(baseAtual, 98)), Math.min(99, baseAtual + 1), 100]` garantindo sempre **3 níveis distintos** respeitando `min >= prevBase` e `max <= 100`.
- **Escala dos inimigos por nível `L` (1..100):**
  - `hp = Math.round(18 + L * 2.4)`
  - `damage = Math.round(5 + L * 0.35)`
  - `moveSpeed = 75 + Math.min(95, L * 0.85)` (px/s)
  - `evilEnergyDrop = Math.round(3 + L * 0.45)`
  - Visual dos 3 tiers na sala: Tier 1 (normal), Tier 2 (1.12x escala + contorno âmbar), Tier 3 (1.25x escala + contorno rubro/coroa).

### 4.2. Status do Jogador e Custo de Energia Maligna
- **Vida Máxima base:** `120` (modificável por bala passiva)
- **Velocidade de movimento:** `185 + (stats.speed - 1) * 18` px/s
- **Dano base do golpe físico:** `20 + (stats.force - 1) * 9`
- **Regeneração de vida:** `0.6 + (stats.regen - 1) * 0.9` HP/s
- **Cooldown base do golpe físico:** `0.42` s | **Alcance base:** `74` px | **Arco base:** `110°`
- **Dash:** distância `140` px, duração `0.16` s (invulnerável), cooldown base `1.6` s
- **Custo de upgrade (nível `n` -> `n + 1`, para `n` de 1 a 9):**
  - `cost(n) = Math.round(25 * Math.pow(1.48, n - 1))`
  - Valores: `25, 37, 55, 81, 120, 178, 263, 389, 576` (mesma tabela para todos os 4 status, inclusive `Sorte`).

---

## 5. Catálogo das 10 Balas Únicas (`src/config/candies.js`)

Regra: **1 de cada tipo por run (sem repetição)**. O jogador começa com 1 sorteada e ganha +1 sorteada entre as restantes ao completar cada fase (1 a 9, ou bônus comemorativo na 10). Todas escalam **apenas** com `force`, `speed` ou `regen`.

### Grupo A — 5 Balas Passivas de Atributo/Combate
| # | ID | Nome | Escala com | Efeito |
|---|---|---|---|---|
| 1 | `candy_titan` | Bala de Ferro | `force` | `+25 + force * 8` de Vida Máxima (cura a diferença ao pegar) e `+15%` de knockback |
| 2 | `candy_swift` | Bala Relâmpago | `speed` | Reduz cooldown do golpe físico em `12% + speed * 2.5%` |
| 3 | `candy_reach` | Bala Elástica | `force` | Aumenta alcance do golpe físico em `+16 + force * 3` px e arco em `+25°` |
| 4 | `candy_phantom` | Bala Fantasma | `speed` | Reduz cooldown do dash em `20% + speed * 3%` e aumenta distância do dash em `+25%` |
| 5 | `candy_shell` | Bala de Casca | `regen` | Reduz todo dano recebido em `8% + regen * 2.5%` (teto 40%) |

### Grupo B — 5 Balas de Efeitos Especiais no Golpe Físico
| # | ID | Nome | Escala com | Efeito no Golpe Físico |
|---|---|---|---|---|
| 6 | `candy_ember` | Bala Pimenta | `force` | Aplica queimadura nos inimigos atingidos: `4 + force * 2.2` dano/s por 3s |
| 7 | `candy_volt` | Bala Estática | `speed` | Ao acertar um inimigo, salta um arco elétrico para até `2` inimigos próximos causando `35% + speed * 3%` do dano do golpe |
| 8 | `candy_vamp` | Bala Sanguínea | `regen` | Recupera `2 + regen * 1.1` de HP por inimigo atingido no golpe (máx 3 ativações por golpe) |
| 9 | `candy_quake` | Bala Sísmica | `force` | A cada 3º golpe físico, libera uma onda de choque 360° (raio `115` px) causando `80% + force * 6%` do dano e forte empurrão |
| 10 | `candy_frost` | Bala Glacial | `regen` | Golpes aplicam lentidão de `35%` nos inimigos por `1.6 + regen * 0.2` s |

---

## 6. Os 10 Ambientes / Fases (`src/config/stages.js`)

Arena fixa lógica: `1280 x 720` (escalada responsivamente no Canvas mantendo proporção). Limite simultâneo na tela: `14` a `24` inimigos (para manter 60 FPS e clareza visual).

| Fase | Nome do Ambiente | Base Visual (`kenney_background-elements`) | Total de Inimigos | Máx. Simultâneos | Destaque |
|---|---|---|---|---|---|
| 1 | Clareira dos Esporos | `colored_forest.png` + tint verde claro | 25 | 12 | Introdução tranquila |
| 2 | Bosque das Árvores Altas | `colored_talltrees.png` | 32 | 14 | Inimigos ágeis |
| 3 | Colinas Cinzentas | `uncolored_hills.png` + tint roxo névoa | 40 | 15 | Pressão crescente |
| 4 | Dunas Escaldantes | `colored_desert.png` | 48 | 16 | Terreno aberto |
| 5 | Pirâmides do Pavor | `uncolored_piramids.png` + tint dourado/ocre | 56 | 17 | Metade da jornada |
| 6 | Planície de Cinzas | `uncolored_plain.png` + tint carvão/brasa | 64 | 18 | Hordas mais densas |
| 7 | Picos Congelados | `uncolored_peaks.png` + tint azul glacial | 72 | 19 | Pressão constante |
| 8 | Floresta Sombria | `uncolored_forest.png` + tint índigo escuro | 82 | 20 | Alta densidade |
| 9 | Muralhas da Cidadela | `uncolored_castle.png` + tint carmesim | 90 | 22 | Portões do trono |
| 10 | Trono dos Monstros | `colored_castle.png` + tint púrpura real | 100 (99 + 1 Chefe) | 24 | **Chefe Final** (Rei Monstro) entra nos últimos inimigos |

---

## 7. Mapeamento de Áudio (`src/engine/audio.js`)

- **Inicialização:** `AudioContext` e buffers/tags de áudio só iniciam após o primeiro `pointerdown` ou `keydown`.
- **Voiceovers (`./assets/audio/kenney_voiceover-pack-fighter/Audio/`):**
  - Criação de personagem: `choose_your_character.ogg`
  - Início de fase 1–9: `ready.ogg` -> `fight.ogg`
  - Início da Fase 10: `final_round.ogg` -> `fight.ogg`
  - Multi-abate em 1 golpe (3+): `combo.ogg` ou `multi_kill.ogg`
  - Vitória final: `you_win.ogg`
  - Derrota: `game_over.ogg`
- **Jingles (`./assets/audio/kenney_music-jingles/Audio/`):**
  - Nova bala / fase concluída: `8-Bit jingles/jingles_NES00.ogg`
  - Upgrade comprado: `Hit jingles/jingles_HIT00.ogg`
  - Derrota: `8-Bit jingles/jingles_NES01.ogg`
- **SFX Web Audio API (sintetizados):** golpe físico (whoosh), acerto (thump), dash (zip), dano sofrido, onda sísmica, raio estático.
