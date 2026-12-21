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
    │   ├── monsterRenderer.js  # Compositor modular de monstros (partes Kenney + animação + sombras)
    │   ├── arenaThemes.js      # Gerador procedural cacheado (offscreen canvas) + partículas dos 10 biomas (v4)
    │   ├── arenaRenderer.js    # Pipeline em camadas dos 10 ambientes (fundo, piso, props, vinheta, sem grid)
    │   └── effectsRenderer.js  # Arcos de golpe, partículas, textos de dano e efeitos das balas
    └── ui/
        ├── icons.js            # Biblioteca unificada de ícones SVG dark-cute (zero emojis)
        ├── creatorUI.js        # Montador modular + sorteio da 1ª bala misteriosa
        ├── hudUI.js            # HUD in-game estilo dark-cute (HP, Energia, fase, inimigos, balas, SSJ)
        ├── narrativeUI.js      # Modal curto de história (intro, entre fases, vitória/derrota)
        └── upgradeUI.js        # Santuário de Energia Maligna (1 parada por fase, 4 status 1–10 + inflação SSJ)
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
 * @typedef {'fire'|'ice'|'lightning'|'poison'} ElementType
 */

/**
 * @typedef {Object} RunState
 * @property {number} stageIndex         // 0..9 (Fase 1..10)
 * @property {number} stageBaseLevel     // baseAtual da fase atual (1..100)
 * @property {number[]} stageTiers       // exatamente 3 níveis [t1, t2, t3]
 * @property {number} evilEnergy         // Energia Maligna acumulada
 * @property {PlayerStats} stats         // { speed, force, regen, luck }
 * @property {string[]} candies          // IDs das balas obtidas (sem repetição, máx 10); candies[0] define a fraqueza
 * @property {ElementType} playerWeakness // Fraqueza elemental fixa definida pela bala inicial (candies[0])
 * @property {number} ssjLevel                // 0..5 — Forma Super Saiyajin atual na run (0=Normal, 1..4=SSJ 1..4, 5=SSJ Deus)
 * @property {number} ssjTransformCount       // 0..5 — Total de transformações SSJ realizadas nesta run (alimenta +10% composto nos upgrades)
 * @property {boolean} ssjTransformedThisStage // true se o jogador já se transformou na fase atual (limite máx. 1/fase)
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
- **Escala dos inimigos por nível `L` (1..100) e fase atual `stageNumber` (`stageIndex + 1`, de 1 a 10):**
  - **Vida (nível + 10% por fase do jogador):** `hp = Math.round((18 + L * 2.4) * (1 + 0.10 * stageNumber))` (`+10%` na Fase 1 até `+100%` na Fase 10).
  - **Dano base:** `damage = Math.round(5 + L * 0.35)`
  - **Velocidade de movimento:** `moveSpeed = 75 + Math.min(95, L * 0.85)` (px/s)
  - **Energia Maligna por monstro derrotado (decaimento progressivo por rodada):**
    - Tabela base por fase (`STAGE_BASE_ENERGY_DROP` para Fases 1..10): `[15, 13, 11, 9, 7, 6, 5, 4, 3, 2]`.
    - Bônus de tier: `+1` para inimigos Tier 3 (elite); Chefe Final = `5×` o valor base da Fase 10.
    - Meta econômica: o total acumulado nas Fases 1–9 fica em torno de `~3.500–3.700` de Energia Maligna, permitindo maximizar **~2 atributos úteis** (custo de 1→10 = `1.724` cada) ou distribuir os 3 úteis entre níveis 8–9, forçando escolha de build.
  - Visual dos 3 tiers na sala: Tier 1 (normal), Tier 2 (1.12x escala + contorno âmbar), Tier 3 (1.25x escala + contorno rubro/coroa).

### 4.2. Status do Jogador, Rebalanceamento de Sustain e Custo de Energia Maligna
- **Vida Máxima base:** `120` (modificável por bala passiva)
- **Velocidade de movimento:** `185 + (stats.speed - 1) * 18` px/s
- **Dano base do golpe físico:** `20 + (stats.force - 1) * 9`
- **Regeneração de vida (rebalanceada):** `0.4 + (stats.regen - 1) * 0.55` HP/s (máx. `5.35` HP/s no nível 10; reduzida em 50% enquanto envenenado)
- **Cooldown base do golpe físico:** `0.42` s | **Alcance base:** `74` px | **Arco base:** `110°`
- **Dash:** distância `140` px, duração `0.16` s (invulnerável), cooldown base `1.6` s
- **Custo de upgrade (nível `n` -> `n + 1`, para `n` de 1 a 9):**
  - `cost(n) = Math.round(25 * Math.pow(1.48, n - 1))`
  - Valores: `25, 37, 55, 81, 120, 178, 263, 389, 576` (mesma tabela para todos os 4 status, inclusive `Sorte`).

### 4.3. Sistema Elemental e Fraqueza pela Bala Inicial
- Existem **4 elementos**: `fire` (**Fogo 🔥**), `ice` (**Gelo ❄️**), `lightning` (**Raio ⚡**) e `poison` (**Veneno ☠️**).
- **Fraqueza do jogador:** determinada **exclusivamente pela bala inicial** (`candies[0]`), fixa durante toda a run e exibida tanto na revelação da bala inicial quanto permanentemente na HUD.
- **Afinidade elemental dos inimigos:** cada inimigo (corpo a corpo ou à distância) tem chance crescente por fase de nascer elemental (`elementalChance = Math.min(0.55, 0.15 + stageIndex * 0.045)` — de `15%` na Fase 1 até `~55%` na Fase 10); quando elemental, sorteia uniformemente 1 dos 4 elementos (`null` = físico puro). *Nunca influenciado por `stats.luck`.*
- **Efeitos dos ataques elementais no jogador:**
  - **Fogo (`fire`):** aplica queimadura (`4 + stageNumber * 0.8` DPS por `2.5s`).
  - **Gelo (`ice`):** aplica lentidão de `28%` na velocidade de movimento por `2.2s`.
  - **Raio (`lightning`):** causa `+20%` de dano instantâneo de choque + flash elétrico.
  - **Veneno (`poison`):** aplica veneno (`3 + stageNumber * 0.6` DPS) e **reduz regeneração em 50%** por `3.0s`.
- **Acerto na Fraqueza (`attackElement === player.weaknessElement`):**
  - Multiplica o dano do golpe/projétil/poça em **`1.6×` (+60%)**.
  - Aumenta a duração/intensidade do debuff elemental em **`1.5×`**.
  - Exibe feedback visual claro (`FRAQUEZA!`) e som distinto de impacto crítico.

### 4.4. Arquétipos de Inimigos, Projéteis, Investida Tier 3, Poças e Chefe Fase 2
- **Ataque Corpo a Corpo (Melee):** aproxima-se do jogador e desfere golpe físico (ou elemental, se tiver afinidade) com animação visível dos braços.
- **Inimigos à Distância (Ranged — a partir da Fase 2):**
  - Proporção na horda: `0%` na Fase 1; a partir da Fase 2 (`stageIndex >= 1`), `rangedChance = Math.min(0.35, 0.12 + (stageIndex - 1) * 0.03)` (de `12%` na Fase 2 até `35%` nas Fases 9–10).
  - Comportamento: mantêm distância média (`230–310` px), param para telegrafar o disparo (`windup = 0.55s` com indicador visual de mira/carga) e lançam **projétil desviável** (velocidade `290–350` px/s, físico ou do elemento do inimigo). Não são rebatíveis — devem ser evitados com movimentação ou dash.
- **Investida de Elite (Inimigos Tier 3 Melee):**
  - Periodicamente (cooldown `4.5s`, quando entre `110` e `270` px do jogador), param por `0.55s` exibindo uma linha/seta de alerta no chão e executam uma **investida rápida** (`3.1×` velocidade por `0.28s`) na direção travada, quebrando o *kiting* em círculos.
- **Poças Elementais Temporárias (Fase 5+ — `stageIndex >= 4`):**
  - Quando um inimigo elemental morre ou um projétil elemental atinge seu alcance máximo, cria uma **poça elemental** no chão (raio `46` px, duração `3.5s`).
  - Pisar na poça causa dano periódico leve (`0.5s` de intervalo) + aplica o debuff do elemento (respeitando `+60%` se for a fraqueza do jogador).
- **Chefe Final — Rei Monstro (Fase 10) com Fase 2 (Fúria):**
  - Ao atingir **`<= 50%` de HP**, entra em **Fase 2 (Fúria)**: aura rubra pulsante, velocidade `+18%`, cooldown do Slam reduzido (`4.2s -> 2.8s`) e passa a disparar periodicamente (`3.6s`) um **anel de 8 projéteis elementais** (alternando elementos e garantindo a fraqueza do jogador).

### 4.5. Modo Super Saiyajin (Atualização v3 + Regras v4 — SSJ 1, 2, 3, 4 e Deus)
- **Progressão permanente e sequencial na run:** `ssjLevel` inicia em `0` (Normal) e evolui sempre em ordem (`0 → 1 → 2 → 3 → 4 → 5`) cada vez que o jogador compra o orbe na arena, mantendo a forma nas fases seguintes até o fim da run.
- **Restrição de fase mínima (v4):** o Orbe Super Saiyajin **NÃO** pode surgir nas Fases 1 e 2. Só é habilitado a partir da **Fase 3** (`stageId >= 3`, equivalente a `stageIndex >= 2`; constante `SSJ_ORB_CONFIG.minStageId = 3` / `minStageIndex = 2`).
- **Limite estrito de transformações por fase (v4):** no máximo **1 transformação por fase** (`runState.ssjTransformedThisStage`).
  - Ao iniciar qualquer fase (`startStage`), `runState.ssjTransformedThisStage` é resetado para `false`.
  - Se o jogador comprar o Orbe e se transformar na fase atual, `runState.ssjTransformedThisStage` torna-se `true`, `runState.ssjTransformCount` incrementa `+1` e **nenhum outro Orbe SSJ pode surgir naquela fase**.
  - Se o Orbe surgir e expirar após `20s` sem ser comprado, o jogo ainda pode oferecer até 1 re-spawn na mesma fase (`maxSpawnsPerStage: 2`), desde que `ssjTransformedThisStage === false` e `ssjLevel < 5`.
- **Comportamento em Morte / Restart / Nova Run (v4):** permadeath clássico — `ssjLevel = 0`, `ssjTransformCount = 0`, `ssjTransformedThisStage = false` e qualquer orbe ativo é descartado ao morrer, abandonar a run ou iniciar nova rebelião.
- **Orbe aleatório na arena (`SSJ_ORB_CONFIG`):**
  - Durante o combate (`PLAYING`), quando `stageId >= 3`, `runState.ssjLevel < 5` e `!runState.ssjTransformedThisStage`, há chance de surgir um **Orbe Super Saiyajin** em posição segura dentro da arena (máx. 1 orbe ativo por vez). *Nunca influenciado por `stats.luck`.*
  - **Duração na arena:** `20` segundos com anel/contagem regressiva visual e sombra oval de contato antes de desaparecer.
  - **Interação segura:** aproximar-se do orbe (`<= 76` px) exibe o prompt flutuante limpo sem emoji `[E] Virar <Nome da Forma> (<Preço> EM)` (ou aviso de energia insuficiente). Pressionar **`E`** (`KeyE`) consome a Energia Maligna e dispara a transformação imediatamente.
  - **Preço do Orbe (`getSsjOrbCost(stageIndex, nextLevel)`):** segue sua própria curva independente da inflação do Santuário (`Math.round((75 + stageIndex * 22) * (1 + (nextLevel - 1) * 0.25))`).
- **Tabela de Formas e Bônus (`SSJ_TIERS` — zero ligação com `stats.luck`):**
  | Nível | ID | Nome | Dano | Vel. Mov. | Vel. Ataque (Redução CD) | Alcance / Arco | Cor Principal |
  |---|---|---|---|---|---|---|---|
  | `1` | `ssj1` | Super Saiyajin 1 | `+15%` | `+10%` | `+12%` | `+10%` | Dourado (`#facc15`) |
  | `2` | `ssj2` | Super Saiyajin 2 | `+28%` | `+16%` | `+20%` | `+18%` | Dourado Elétrico (`#fde047`) |
  | `3` | `ssj3` | Super Saiyajin 3 | `+44%` | `+22%` | `+28%` | `+26%` | Ouro Intenso (`#fbbf24`) |
  | `4` | `ssj4` | Super Saiyajin 4 | `+62%` | `+28%` | `+36%` | `+34%` | Carmesim/Magenta (`#f43f5e`) |
  | `5` | `ssj_god` | Super Saiyajin Deus | `+80%` | `+35%` | `+45%` | `+42%` | Azul-Ciano Divino (`#38bdf8`) |
- **Identidade Visual no Monstro (`monsterRenderer.js` + `effectsRenderer.js` — Atualização v5):**
  - **Aura de Ki multicamadas (SSJ 1 ao Deus):** composta por 4 camadas sincronizadas que escalam em intensidade conforme `ssjLevel`: (1) anel de pressão/impacto pulsante no chão sob os pés; (2) núcleo de brilho radial vibrante; (3) chamas de ki curvas e orgânicas (curvas Bézier ascendentes fluidas, substituindo triângulos rígidos); e (4) partículas/faíscas de ki subindo continuamente.
  - **SSJ 1:** cabelo espetado dourado desenhado sobre a cabeça + aura dourada multicamadas pulsante.
  - **SSJ 2:** cabelo dourado mais longo/afiado + aura dourada intensa + raios elétricos azuis/amarelos estalando ao redor.
  - **SSJ 3:** **cabelo dedicado sem aparência de coroa** (remove as pontas simétricas verticais no topo; usa franja pesada inclinada para trás + 1 mecha caída na testa + cabelão dourado volumoso em múltiplas camadas de mechas pontiagudas esvoaçando para trás/baixo) + aura dourada massiva (**SEM auréola/halo**).
  - **SSJ 4:** cabelo preto espetado longo + detalhes de pelagem avermelhada/cauda balançando + aura flamejante vermelho-magenta com brasas ascendentes.
  - **SSJ Deus:** cabelo espetado azul-ciano + aura divina azul-ciano brilhante + partículas divinas ascendentes + pedrinhas levitando ao redor.
  - **Feedback de transformação e combate:** onda de choque expansiva + partículas + texto flutuante sem emoji com o nome da forma + SFX sintetizado de power-up + cor do arco de golpe físico combinando com a forma ativa + ícone de buff SSJ estilo Elden Ring na HUD.

### 4.6. Transições de 3 Segundos (Atualização v3 — Morte e Fim de Fase)
- **Duração fixa:** `TRANSITION_DURATION = 3.0` segundos antes de exibir o overlay de `GAME_OVER` ou `STAGE_REWARD`, eliminando cortes secos.
- **Transição de Derrota (`death`, 3s):**
  - Ao atingir `player.hp <= 0`, o jogo entra em transição de morte (`input` de combate travado, inimigos em câmera lenta leve `~0.28×`).
  - O monstro do jogador executa animação de morte: gira, encolhe e explode em partículas energéticas com onda de impacto, enquanto uma vinheta/fade escuro cobre gradualmente a arena nos últimos segundos até abrir a tela de `GAME_OVER`.
- **Transição de Fim de Fase (`stage_clear`, 3s):**
  - Ao derrotar o último inimigo da sala, dispara onda de luz dourada + chuva de partículas/confete dourado + banner central **"FASE CONCLUÍDA!"** (com subtítulo da fase) sobre a arena durante 3 segundos antes de abrir `STAGE_REWARD` (ou seguir para a sequência final na Fase 10).

### 4.7. Bala Inicial Única e Fade por Proximidade (v3 → v4)
- **Bala Inicial Única (`src/ui/creatorUI.js`):**
  - O botão `#btn-draw-starter-candy` só pode ser acionado **1 vez** por visita à tela de criação (por run).
  - Após sortear, o botão é desabilitado (`disabled = true`), exibe `Bala Sorteada` com ícone SVG de check e bloqueia novos sorteios até o jogador voltar à tela de criação após o fim da run (`creatorUI.show()`). Se o jogador iniciar a run sem clicar antes, continua sorteando 1 bala automaticamente.
- **Fade por proximidade na HUD:** preservado na v4 — quando o jogador (`playerPos`) entra na área de qualquer bloco da HUD, aplica `.hud-proximity-fade` reduzindo suavemente a opacidade para `~0.24` sem bloquear a leitura da arena.

### 4.8. Reajuste Econômico de Upgrades v4 (+10% Composto por Transformação SSJ)
- **Regra de negócio:** a cada transformação Super Saiyajin executada na run (`runState.ssjTransformCount`, de `0` a `5`), o preço de todos os upgrades do Santuário aumenta em **10% composto**.
- **Constante e função oficial (`src/config/contract.js`):**
  - `SSJ_UPGRADE_INFLATION_RATE = 0.10`
  - `getUpgradeInflationMultiplier(ssjTransformCount = 0)`:
    ```js
    const count = Math.max(0, Math.floor(Number(ssjTransformCount) || 0));
    return Math.pow(1 + SSJ_UPGRADE_INFLATION_RATE, count);
    ```
  - `getUpgradeCost(currentLevel, ssjTransformCount = 0)`:
    ```js
    // Retorna null se currentLevel fora de [1..9]
    const base = UPGRADE_COSTS[currentLevel - 1];
    return Math.round(base * getUpgradeInflationMultiplier(ssjTransformCount));
    ```
- **Tabela de multiplicadores e exemplos (base `25` no nível 1→2 e `576` no nível 9→10):**
  | Transformações (`N`) | Multiplicador (`1.10^N`) | Acréscimo Exibido | Nível 1→2 | Nível 5→6 | Nível 9→10 |
  |---:|---:|---:|---:|---:|---:|
  | `0` | `1.0000×` | `+0%` | `25` | `120` | `576` |
  | `1` | `1.1000×` | `+10%` | `28` | `132` | `634` |
  | `2` | `1.2100×` | `+21%` | `30` | `145` | `697` |
  | `3` | `1.3310×` | `+33%` | `33` | `160` | `767` |
  | `4` | `1.4641×` | `+46%` | `37` | `176` | `843` |
  | `5` | `1.6105×` | `+61%` | `40` | `193` | `928` |
- **Escopo:** aplica-se aos **4 atributos do Santuário** (`speed`, `force`, `regen` e `luck`), usando sempre `Math.round(...)`. **Não** altera o preço do Orbe SSJ (`getSsjOrbCost`).
- **Persistência:** o multiplicador persiste entre todas as fases da run atual e reseta para `0` (`1.00×`) em caso de morte, abandono ou nova run.
- **Feedback no Santuário (`upgradeUI.js`):** quando `ssjTransformCount > 0`, exibir um selo/faixa informativa no cabeçalho do Santuário indicando o acréscimo ativo (ex.: `Aura SSJ ativa: upgrades +21% (2×)`), garantindo clareza para o jogador. *Zero ligação com `stats.luck`.*

### 4.9. Redesign Completo de Interface Dark-Cute v4 → v5 (Tela Cheia Sem Iframe + HUD Minimalista Estilo Elden Ring)
- **Objetivo:** eliminar completamente a estética "painel web/SaaS/IA" e a sensação de "iframe/caixa recortada com scrollbar", oferecendo uma experiência **100% tela cheia (`100vw × 100vh`)** com HUD minimalista de alto impacto visual inspirada em *Cult of the Lamb* + ícones de status estilo *Elden Ring*.
- **Viewport Tela Cheia e Zero Scrollbar (v5):**
  - `#app` e `#canvas-stage` ocupam **`100vw × 100vh` (`100dvh`)** sem padding externo, sem borda de caixa, sem `border-radius` e sem `box-shadow` externo.
  - O fundo periférico do bioma preenche toda a janela continuamente enquanto o espaço lógico `1280×720` escala responsivamente para ocupar o máximo da tela mantendo proporção e sem cortar nada (com conversão exata de coordenadas do mouse em `src/engine/input.js`).
  - Todos os overlays de tela (`#screen-title-creator`, `#screen-upgrade-shop`, `#screen-narrative`, `#screen-stage-reward`, `#screen-pause`, `#screen-end`) têm layout compacto/fluido garantindo **zero scrollbar vertical/horizontal** e **zero corte de botões** (ex.: botão `Iniciar Rebelião` sempre 100% visível mesmo em `1280×720` ou `1366×768`).
- **Diretrizes visuais unificadas (`styles.css` + `index.html` + `src/ui/*`):**
  - **Molduras de recorte/tinta (modais e selos):** superfícies de modais/botões com contorno de tinta marcado (`2.5px–3px solid #070508`), borda interna osso/dourado (`#e8dcc4` / `#f59e0b`) e sombra sólida deslocada (`0 4px 0 #070508`, sem `backdrop-filter` glassmórfico).
  - **Faixas recortadas (notched ribbons):** títulos de seção, banner de fase, barra do Chefe e botões ativos utilizam formato de faixa/estandarte com pontas recortadas.
  - **Paleta de alto contraste:** Obsidiana (`#110b13`), Tinta (`#070508`), Pergaminho/Osso (`#f4ead5` / `#e8dcc4`), Carmesim Ritual (`#dc2626`), Ouro (`#f59e0b`) e Turquesa de Acento (`#2dd4bf`).
  - **Zero emojis:** nenhum emoji Unicode em HTML, JS de UI ou textos flutuantes/prompts do Canvas. Todos os símbolos usam a biblioteca SVG em `src/ui/icons.js`.
- **Hierarquia da HUD in-game v5 (`hudUI.js`):**
  1. **Topo esquerdo (Vitals + Dash + Status Elden Ring + Balas — SEM caixa de fundo):**
     - **Sem painel/fundo retangular** envolvendo o bloco: apenas o medalhão do retrato do monstro (contorno de tinta) ao lado das barras flutuantes limpas.
     - **Barra de Vida** (robusta, contorno de tinta, trail de dano e pulso crítico) e **Barra de Dash logo abaixo da Barra de Vida** (compacta, com flash ao recarregar).
     - **Linha 1 abaixo do Dash (Ícones quadrados estilo Elden Ring):**
       - **Fraqueza Elemental fixa:** ícone quadrado do elemento com **setinha preta para baixo** (sinalizando vulnerabilidade) + tooltip no hover.
       - **Debuffs ativos (`fire`, `ice`, `poison`, `lightning`):** ícones quadrados do elemento com **setinha preta para baixo** + indicador sutil de duração/timer.
       - **Forma Super Saiyajin ativa (`ssjLevel >= 1`):** ícone quadrado com cor da forma e **setinha para cima** (buff).
     - **Linha 2 abaixo da Linha 1 (Balas Ativas):**
       - Ícones compactos representativos das balas coletadas na run (`1..10`) integrados ao bloco do topo esquerdo, com tooltip dark-cute no hover/foco (posicionado de modo a nunca cortar nas bordas da tela).
  2. **Canto inferior direito (Energia Maligna estilo Runas/Almas de Elden Ring):**
     - Contador limpo e isolado de Energia Maligna (ícone SVG do orbe + valor numérico nítido com sombra de tinta, sem caixa pesada no topo esquerdo).
  3. **Topo direito (Ritmo da Arena + Utilidades sem sobreposição):**
     - Faixa recortada limpa com `Fase N/10 — Nome` + contador de inimigos restantes + trilha de progresso da onda, alinhada em container flexível à esquerda dos botões utilitários (`Som`, `Pausar`) para garantir **zero sobreposição**.
  4. **Centro superior (Fase 10):** estandarte largo do **Rei Monstro** com ícone de coroa SVG e modo Fúria pulsante.
  5. **Status removidos da HUD in-game:** `#hud-stats-mini` (`VEL`, `FOR`, `REG`, `SOR`) é **removido da tela de combate**. Os 4 atributos só são exibidos no **Santuário de Energia Maligna** (`UPGRADE_SHOP`) e no resumo de fim de run.
  6. **Legenda de controles:** mantida exclusivamente no **Criador de Monstro** e no **Modal de Pausa** (zero ruído durante o combate).
  7. **Fade por proximidade:** preservado para os novos blocos da HUD (`.hud-vitals`, `.hud-stage-box`, `.hud-boss-wrap`, `.hud-energy-corner`).

### 4.10. IA Tática de Flanqueamento, Golpe Surpresa pelas Costas e Efeitos Visuais dos Inimigos (v5)
- **Isolamento de `stats.luck`:** nenhum cálculo de IA, flanqueamento, emboscada ou VFX depende de `stats.luck`.
- **IA Tática em 2 Camadas para Inimigos Melee (a partir da Fase 2 — `stageIndex >= 1`):**
  - **Interceptadores Preditivos (`aiRole = 'interceptor'`):** parcela dos inimigos melee (`~25%–35%` conforme a fase) calcula um ponto de interceptação à frente do vetor de velocidade do jogador (`leadTime ~0.35s–0.55s`), fechando o ângulo de quem tenta apenas correr em círculos pela arena.
  - **Flanqueadores / Emboscadores (`aiRole = 'flanker'`):** parcela dos inimigos melee (`FLANKER_AI_CONFIG`, `20%` na Fase 2 escalando até `35%` na Fase 10) busca ativamente o **ponto cego atrás das costas do jogador** (`backAngle = player.facingAngle + Math.PI`), contornando o cone frontal de ataque em arco lateral (`orbitSign`) em vez de caminhar em linha reta para a frente do jogador.
  - **Golpe Surpresa pelas Costas (`ambushState`):**
    - Quando o Flanqueador está no hemisfério traseiro do jogador (fora do cone frontal de visão/mira, dentro de `~145px`) e fora de cooldown (`3.8s`), entra em **`windup` curto e legível (`0.35s`)** exibindo brilho afiado nos olhos + marcador direcional curto no chão, e executa uma **estocada rápida (`lunge`, `2.6×` velocidade por `0.20s`)** em direção às costas do jogador.
    - **Dano de Emboscada:** se a estocada acertar o jogador pelas costas (ponto de impacto atrás da direção `player.facingAngle`), aplica **`+25%` de dano** (`AMBUSH_DAMAGE_MULTIPLIER = 1.25`), dispara texto flutuante **`EMBOSCADA!`** e toca SFX sintetizado próprio (`enemy_ambush`). Virar a mira a tempo ou usar dash neutraliza a emboscada.
- **Pacote de Efeitos Visuais (Juice & Clareza) dos Inimigos (`monsterRenderer.js` + `effectsRenderer.js`):**
  - **Animação de surgimento (`spawnAnimTimer`, `0.35s`):** fenda/poeira sombria no chão + escala elástica ao entrar na arena.
  - **Arcos de garra/golpe inimigos:** ataques melee e estocadas de emboscada desenham um arco de corte/garra curto na cor do tier ou elemento, tornando o alcance e o momento do golpe imediatamente legíveis.
  - **Auras elementais animadas:** partículas próprias e leves em movimento ao redor de inimigos elementais (brasas no fogo, cristais giratórios no gelo, faíscas elétricas no raio, bolhas tóxicas no veneno).
  - **Squash-and-stretch + recoil no impacto:** breve deformação elástica (`hitRecoilTimer`) combinada ao flash de impacto ao receber golpes do jogador.
  - **Sinalização de Emboscada:** brilho intenso nos olhos do Flanqueador durante o `windup` + rastro curto sombrio/carmesim durante o `lunge`.
  - **Explosão de morte estilizada:** burst de tinta escura + partículas temáticas conforme o elemento e tier do inimigo derrotado.

---

## 5. Catálogo das 10 Balas Únicas (`src/config/candies.js`)

Regra: **1 de cada tipo por run (sem repetição)**. O jogador começa com 1 sorteada e ganha +1 sorteada entre as restantes ao completar cada fase (1 a 9, ou bônus comemorativo na 10). Todas escalam **apenas** com `force`, `speed` ou `regen`.

### Grupo A — 5 Balas Passivas de Atributo/Combate
| # | ID | Nome | Escala com | Fraqueza se Inicial | Efeito |
|---|---|---|---|---|---|
| 1 | `candy_titan` | Bala de Ferro | `force` | Raio ⚡ (`lightning`) | `+25 + force * 8` de Vida Máxima (cura a diferença ao pegar) e `+15%` de knockback |
| 2 | `candy_swift` | Bala Relâmpago | `speed` | Gelo ❄️ (`ice`) | Reduz cooldown do golpe físico em `12% + speed * 2.5%` |
| 3 | `candy_reach` | Bala Elástica | `force` | Fogo 🔥 (`fire`) | Aumenta alcance do golpe físico em `+16 + force * 3` px e arco em `+25°` |
| 4 | `candy_phantom` | Bala Fantasma | `speed` | Raio ⚡ (`lightning`) | Reduz cooldown do dash em `20% + speed * 3%` e aumenta distância do dash em `+25%` |
| 5 | `candy_shell` | Bala de Casca | `regen` | Veneno ☠️ (`poison`) | Reduz todo dano recebido em `6% + regen * 2.2%` (teto **30%**) |

### Grupo B — 5 Balas de Efeitos Especiais no Golpe Físico
| # | ID | Nome | Escala com | Fraqueza se Inicial | Efeito no Golpe Físico |
|---|---|---|---|---|---|
| 6 | `candy_ember` | Bala Pimenta | `force` | Gelo ❄️ (`ice`) | Aplica queimadura nos inimigos atingidos: `4 + force * 2.2` dano/s por 3s |
| 7 | `candy_volt` | Bala Estática | `speed` | Veneno ☠️ (`poison`) | Ao acertar um inimigo, salta um arco elétrico para até `2` inimigos próximos causando `35% + speed * 3%` do dano do golpe |
| 8 | `candy_vamp` | Bala Sanguínea | `regen` | Fogo 🔥 (`fire`) | Recupera `1.2 + regen * 0.65` de HP por inimigo atingido no golpe (máx 3 ativações por golpe) |
| 9 | `candy_quake` | Bala Sísmica | `force` | Veneno ☠️ (`poison`) | A cada 3º golpe físico, libera uma onda de choque 360° (raio `115` px) causando `80% + force * 6%` do dano e forte empurrão |
| 10 | `candy_frost` | Bala Glacial | `regen` | Fogo 🔥 (`fire`) | Golpes aplicam lentidão de `35%` nos inimigos por `1.6 + regen * 0.2` s |

---

## 6. Os 10 Ambientes / Fases — Direção de Arte e Pipeline Híbrido v4 (`src/config/stages.js`, `src/render/arenaThemes.js`, `src/render/arenaRenderer.js`)

Arena fixa lógica: `1280 x 720` (escalada responsivamente no Canvas mantendo proporção), com limites jogáveis preservados (`ARENA_PADDING = 44`, topo `ARENA_PADDING + 12`). Limite simultâneo na tela: `12` a `24` inimigos (60 FPS estáveis).

### 6.1. Pipeline Híbrido em Camadas (100% Autocontido)
Para dar vida e identidade visual inspirada em *Cult of the Lamb* (alto contraste, recorte/tinta, dark-cute) sem depender de downloads externos:
- **Cache Offscreen por `stageId` (`src/render/arenaThemes.js`):** ao entrar em uma fase, o gerador cria/cacheia 1 canvas offscreen (`1280×720`) contendo o fundo externo, a textura procedural orgânica do chão jogável, decals/manchas/rachaduras determinísticas (PRNG com seed fixa por `stageId`) e a moldura/muro de tinta da arena. Durante o loop `rAF`, esse buffer é desenhado com **1 único `drawImage`**, mantendo 60 FPS.
- **Ordem estrita de renderização (8 camadas):**
  1. **Fundo periférico:** cor profunda do bioma + composição escurecida do background `kenney_background-elements` (quando aplicável) fora da área jogável.
  2. **Chão jogável procedural (offscreen cache):** superfície orgânica com ruído de cor suave, manchas/lajotas/dunas/rachaduras do bioma, marcação central ritualística sutil e **zero grid tático por padrão** (`ARENA_DEBUG.showGrid = false`, toggle opcional apenas para debug).
  3. **Efeitos de chão:** poças elementais pulsantes e telegraphs de investida Tier 3 / Slam do Chefe.
  4. **Sombras ovais de contato:** elipses escuras (`rgba(7, 5, 8, 0.42)`) sob **todas** as entidades (jogador, inimigos, chefe, Orbe SSJ e props periféricos) para ancorar os personagens no chão e eliminar o aspecto de "recorte flutuante".
  5. **Moldura da arena e props periféricos:** borda de tinta grossa (`#070508`) + beiral temático (troncos, pedras, muralhas, pilares) + sprites reaproveitados de `kenney_background-elements` com contorno de tinta, tintura harmonizada e leve balanço orgânico fora dos limites jogáveis.
  6. **Entidades e combate:** monstros (ordenados por `y`), arcos de golpe, projéteis e impactos.
  7. **Partículas ambientais da fase:** 18–32 partículas leves em movimento contínuo (esporos, folhas, névoa, areia, brasas, flocos de neve, cinzas) que não competem com projéteis inimigos.
  8. **Vinheta e iluminação atmosférica:** gradiente radial quente/frio nas bordas e luz focal suave no centro garantindo alto contraste dos monstros e projéteis.

### 6.2. Schema de Tema por Fase (`StageTheme`)
Cada objeto em `STAGES` (`src/config/stages.js`) mantém os campos existentes (`index`, `id`, `name`, `subtitle`, `narrative`, `backgroundPath`, `propPaths`, `totalEnemies`, `maxSimultaneous`, `hasBoss`) e adiciona o bloco `theme`:
```js
/**
 * @typedef {Object} StageTheme
 * @property {string} outerBg           // Cor profunda fora da arena
 * @property {string} floorBase         // Cor principal do chão jogável (baixo brilho p/ contraste)
 * @property {string} floorAccent       // Cor secundária de variação/manchas do chão
 * @property {string} floorDecal        // Cor de rachaduras, pedrinhas, lajotas ou dunas
 * @property {'moss'|'forest_roots'|'mist_stone'|'sand_dunes'|'temple_tiles'|'ash_cracks'|'ice_plates'|'dark_bark'|'citadel_brick'|'obsidian_throne'} floorPattern
 * @property {string} inkBorder         // Cor do contorno principal de tinta (padrão '#070508')
 * @property {string} rimColor          // Cor do friso/beiral temático da moldura
 * @property {string} propTint          // Tintura aplicada aos props Kenney para harmonizar com o bioma
 * @property {string} centerMotif       // Cor do símbolo ritualístico discreto no centro do chão
 * @property {{ type: 'spores'|'leaves'|'mist'|'sand'|'gold_dust'|'embers'|'snow'|'wisps'|'crimson_sparks'|'royal_ash', color: string, count: number, speed: number }} particles
 * @property {{ color: string, strength: number }} vignette
 */
```

### 6.3. Catálogo Visual dos 10 Ambientes
| Fase (`id`) | Nome do Ambiente | Padrão do Piso (`floorPattern`) | Paleta Principal (`floorBase` / `rimColor`) | Props Reaproveitados (`kenney_background-elements`) | Partículas Ambientais | Inimigos / Máx. Simult. | Destaque |
|---:|---|---|---|---|---|---:|---|
| 1 | Clareira dos Esporos | `moss` (terra úmida + manchas de musgo e pedras) | `#233325` / `#65a30d` | `tree01`, `tree05`, `grass1`, `grass3` | `spores` (esporos verde-lima) | 25 / 12 | Introdução (sem Orbe SSJ) |
| 2 | Bosque das Árvores Altas | `forest_roots` (solo de folhas caídas + raízes radiais) | `#1e2d24` / `#3f8f6b` | `tree10`, `tree14`, `grass2`, `fence` | `leaves` (folhas secas) | 32 / 14 | Inimigos ranged (sem Orbe SSJ) |
| 3 | Colinas Cinzentas | `mist_stone` (pedra cinza-arroxeada + rachaduras) | `#272235` / `#9d7bd8` | `tree18`, `grass4`, `fence_piece`, `Flat/hills1` | `mist` (fiapos de névoa) | 40 / 15 | **Desbloqueio do Orbe SSJ** |
| 4 | Dunas Escaldantes | `sand_dunes` (ondulações de areia + ossos/pedras) | `#4a3522` / `#e59a45` | `piramid`, `grass5`, `tree23`, `sun` | `sand` (grãos de areia) | 48 / 16 | Arena aberta solar |
| 5 | Pirâmides do Pavor | `temple_tiles` (lajotas de arenito + glifos quebrados) | `#3a2d1c` / `#eab308` | `piramid`, `temple`, `grass6`, `Flat/hills2` | `gold_dust` (poeira dourada) | 56 / 17 | Poças elementais |
| 6 | Planície de Cinzas | `ash_cracks` (solo carbonizado + fendas de brasa) | `#2b1d1b` / `#ea580c` | `tree27`, `fence`, `grass4`, `Flat/mountain1` | `embers` (brasas subindo) | 64 / 18 | Hordas compactas |
| 7 | Picos Congelados | `ice_plates` (placas de gelo + fraturas cristalinas) | `#1b2c3b` / `#67d4f6` | `Flat/pointy_mountains`, `Flat/mountain2`, `tree31`, `grass1` | `snow` (flocos de neve) | 72 / 19 | Alto contraste frio |
| 8 | Floresta Sombria | `dark_bark` (mata ritualística índigo + raízes sombrias) | `#181a30` / `#6366f1` | `tree08`, `tree19`, `moon_half`, `grass3` | `wisps` (vagalumes arcanos) | 82 / 20 | Alta densidade |
| 9 | Muralhas da Cidadela | `citadel_brick` (pedras de fortaleza + marcas de batalha) | `#2b1820` / `#e11d48` | `castle_wall`, `tower_grey`, `castle_grey`, `moon_full` | `crimson_sparks` (faíscas rubras) | 90 / 22 | Portões do trono |
| 10 | Trono dos Monstros | `obsidian_throne` (obsidiana + tapete/selo real púrpura) | `#21142e` / `#c084fc` | `castle_beige`, `tower_beige`, `castle_wall`, `Flat/castle` | `royal_ash` (cinzas púrpuras) | 100 / 24 | **Chefe Final: Rei Monstro** |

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
- **SFX Web Audio API (sintetizados):** golpe físico (whoosh), acerto (thump), dash (zip), dano sofrido, onda sísmica, raio estático, tiro inimigo, impacto de fraqueza, investida Tier 3, fúria do chefe, surgimento do orbe SSJ (`ssj_orb_spawn`), transformação Super Saiyajin (`ssj_transform`), animação de morte (`player_death`), fanfarra de fase concluída (`stage_clear_fanfare`) e golpe surpresa pelas costas (`enemy_ambush`).
