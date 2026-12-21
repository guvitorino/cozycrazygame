# SWARM_PLAN.md — Plano de Execução para o Swarm

Este roteiro divide o desenvolvimento em **4 ondas** com propriedade exclusiva de arquivos por agente, evitando conflitos de merge e garantindo aderência total ao `AGENTS.md` e `docs/SPEC.md`.

---

## Onda 0 — Contrato em Código e Esqueleto Base (1 agente: `architect`)
**Objetivo:** Criar a base compartilhada que todos os outros agentes importarão.
- **Arquivos sob posse exclusiva:**
  - `index.html`
  - `styles.css`
  - `src/config/contract.js`
  - `src/config/stages.js`
  - `src/config/candies.js`
- **Critério de pronto:** Todos os tipos, constantes, fórmulas (níveis, custos, status), 10 balas e 10 fases exportados com ES Modules limpos e sem dependências externas.

---

## Onda 1 — Módulos Independentes em Paralelo (4 agentes simultâneos)
Após a Onda 0 concluir, disparar 4 agentes em paralelo sem sobreposição de arquivos:

### Agente 1: `engine-core`
- **Arquivos:** `src/engine/assets.js`, `src/engine/audio.js`, `src/engine/input.js`, `src/engine/storage.js`
- **Responsabilidades:**
  - Carregamento assíncrono dos PNGs de `./assets/sprite/...` com cache e fallback em Canvas 2D.
  - Gestor de áudio respeitando autoplay (desbloqueio na 1ª interação) usando `.ogg` de `./assets/audio/...` + SFX Web Audio API (golpe, impacto, dash, dano, raio, tremor).
  - Captura de teclado (`WASD`/Setas, `Espaço`, `Shift`) e mouse (coordenadas convertidas para o espaço lógico `1280x720`, clique esquerdo/direito).
  - Persistência de recorde em `localStorage`.

### Agente 2: `gameplay-core`
- **Arquivos:** `src/gameplay/levels.js`, `src/gameplay/player.js`, `src/gameplay/combat.js`, `src/gameplay/enemies.js`
- **Responsabilidades:**
  - Regra estrita de níveis (1–100, 3 tiers por fase, Fase 1 base 1–20, +10 por fase, `>= prevBase`, teto 100).
  - Movimento, dash com i-frames, regeneração contínua, golpe físico em arco na direção do mouse.
  - Aplicação das 10 balas únicas (5 passivas + 5 efeitos de golpe) escalando **exclusivamente** com `force`, `speed` e `regen` (**zero referência a `luck`**).
  - Spawner em ondas (25→100 inimigos, limite simultâneo na tela) e Chefe Final na Fase 10.

### Agente 3: `render-art`
- **Arquivos:** `src/render/monsterRenderer.js`, `src/render/arenaRenderer.js`, `src/render/effectsRenderer.js`
- **Responsabilidades:**
  - Compositor modular de monstros com `kenney_monster-builder-pack` (corpo, pernas com animação de passo, braços com swing de ataque, olhos, boca, detalhe) + variação visual dos 3 tiers de inimigos e do Chefe Final.
  - Renderização dos 10 ambientes com `kenney_background-elements` + tintura/iluminação de arena e bordas claras.
  - Efeitos visuais: arco do golpe físico, partículas de impacto, fogo, raio estático, gelo, onda sísmica, textos flutuantes de dano/cura/Energia Maligna.

### Agente 4: `ui-screens`
- **Arquivos:** `src/ui/creatorUI.js`, `src/ui/hudUI.js`, `src/ui/narrativeUI.js`, `src/ui/upgradeUI.js`
- **Responsabilidades:**
  - Tela de criação modular com preview animado em canvas + sorteio visual da bala inicial misteriosa.
  - HUD limpa: HP, Energia Maligna, fase atual, contador de inimigos restantes, cooldown do dash e ícones/tooltips das balas coletadas.
  - Modais curtos de narrativa (introdução, entre salas, vitória, game over com recorde).
  - Tela de upgrade (1 parada por fase) com os 4 status (1–10), custo crescente em Energia Maligna e descrição convincente para **Sorte**.

---

## Onda 2 — Integração e Loop Principal (1 agente: `integrator`)
- **Arquivos:** `src/main.js` (e ajustes pontuais de cola se necessários)
- **Responsabilidades:**
  - Conectar máquina de estados (`TITLE_CREATOR` -> `NARRATIVE_INTRO` -> `PLAYING` -> `STAGE_REWARD` -> `UPGRADE_SHOP` -> `VICTORY`/`GAME_OVER`).
  - Integrar `requestAnimationFrame` com `dt` limitado (`Math.min(dt, 0.05)`) para evitar saltos físicos.
  - Garantir que o botão de pausa/mute e redimensionamento de tela funcionem perfeitamente.

---

## Onda 3 — QA, Auditoria e Verificação no Navegador (1 agente: `qa-verifier`)
- **Checklist obrigatório:**
  1. **Auditoria da Sorte:** Confirmar via busca no código que `luck` não aparece em nenhum cálculo de dano, crítico, drop, RNG, esquiva ou efeito de bala.
  2. **Auditoria de Níveis:** Simular 100 runs de `levels.js` garantindo: Fase 1 base ∈ [1, 20], 3 níveis distintos por fase, nenhum inimigo abaixo da base da fase anterior, nenhum acima de 100.
  3. **Auditoria de Balas:** Confirmar que nunca há bala repetida na mesma run e que todas as 10 funcionam e escalam com atributos reais.
  4. **Caminhos Relativos (GitHub Pages):** Testar servindo a partir de um subdiretório ou servidor local estático, verificando zero erros 404 no console e zero erros de CORS/ES Modules.
  5. **Playtest visual:** Validar criação de personagem, combate físico + dash, transição de fase, compra na loja de Energia Maligna e áudio pós-interação.

---

## Plano de Atualização v2 — Melhorias de Game Design e Dificuldade

Para executar o pacote v2 definido em `docs/SPEC.md` (Seções 3.4, 4.1–4.4 e 5) em paralelo com o `/teamwork` sem conflitos de arquivo:

### Onda v2-0 — Contrato, Fórmulas e Catálogo (1 agente: `architect`)
- **Arquivos exclusivos:** `src/config/contract.js`, `src/config/candies.js`, `styles.css`
- **Entregas:**
  - Exportar `ELEMENTS` / `ELEMENT_METADATA` (`fire`, `ice`, `lightning`, `poison`), multiplicador de fraqueza (`1.6`), decaimento de energia (`STAGE_BASE_ENERGY_DROP`), nova fórmula de vida (`hp * (1 + 0.10 * stageNumber)`), rebalanceamento de `PLAYER_BASE` (`baseRegen: 0.4`, `regenPerLevel: 0.55`) e constantes da Fase 2 do Chefe, projéteis, investida Tier 3 e poças elementais.
  - Adicionar `weaknessElement` em cada uma das 10 balas em `candies.js` e atualizar textos/fórmulas da `candy_shell` (teto 30%) e `candy_vamp` (`1.2 + regen * 0.65`).
  - Adicionar estilos em `styles.css` para o badge de fraqueza elemental na HUD e no modal da bala inicial.

### Onda v2-1 — Implementação em Paralelo (3 agentes simultâneos)
1. **`gameplay-core`** (`src/gameplay/player.js`, `src/gameplay/combat.js`, `src/gameplay/enemies.js`):
   - `player.js`: guardar `weaknessElement`, gerenciar debuffs elementais no jogador (`burn`, `slow`, `poison` com corte de 50% na regeneração), aplicar multiplicador `+60%` em ataques da fraqueza e rebalancear `candy_shell` (teto 30%).
   - `combat.js`: atualizar cura da `candy_vamp` (`1.2 + regen * 0.65`) e garantir zero referência a `stats.luck`.
   - `enemies.js`: aplicar vida escalonada pela fase e energia decrescente por fase; atribuir afinidade elemental aleatória e arquétipo `ranged` (Fase 2+); implementar projéteis inimigos desviáveis, investida telegrafada de Tier 3, poças elementais temporárias (Fase 5+) e Fase 2 do Rei Monstro (`<= 50%` HP com anel de 8 projéteis elementais).
2. **`render-art`** (`src/render/monsterRenderer.js`, `src/render/effectsRenderer.js`):
   - `monsterRenderer.js`: desenhar aura/ícone elemental nos inimigos com afinidade, indicador de mira/carga nos `ranged`, seta/linha de telegrafia da investida Tier 3 e aura de Fúria na Fase 2 do Chefe.
   - `effectsRenderer.js`: renderizar projéteis inimigos (físicos e elementais), poças elementais pulsantes no chão, efeitos de debuff no jogador e texto flutuante destacado de `FRAQUEZA!`.
3. **`ui-screens`** (`src/ui/creatorUI.js`, `src/ui/hudUI.js`, `src/engine/audio.js`):
   - `creatorUI.js`: exibir claramente a fraqueza elemental vinculada à bala inicial sorteada.
   - `hudUI.js`: exibir badge fixo da fraqueza elemental do jogador e ícones de debuffs ativos (queimadura, gelo, veneno).
   - `audio.js`: adicionar SFX sintetizados Web Audio API para tiro inimigo, impacto de fraqueza, investida Tier 3 e fúria do chefe.

### Onda v2-2 — Integração e Auditoria (2 agentes em sequência)
1. **`integrator`** (`src/main.js`, `index.html`): conectar `playerWeakness`, projéteis inimigos, poças elementais, eventos de debuff/fraqueza e renderização no loop principal.
2. **`qa-verifier`** (`tests/qa_audit.mjs`): atualizar e rodar a auditoria automatizada validando:
   - `stats.luck` com zero efeito mecânico em todo o código;
   - decaimento estrito de Energia Maligna por fase (total Fases 1–9 em ~3.400–3.800);
   - vida dos inimigos seguindo `hpBase(L) * (1 + 0.10 * stageNumber)`;
   - mapeamento de fraqueza das 10 balas iniciais + multiplicador `+60%`;
   - playtest visual no navegador confirmando inimigos `ranged`, elementais, investida Tier 3, poças (Fase 5+) e Fase 2 do Chefe.

---

## Plano de Atualização v3 — HUD Translúcida, Transições 3s, Bala Única e Modo Super Saiyajin

Para executar o pacote v3 definido em `docs/SPEC.md` (Seções 3.4, 4.5–4.7 e 7) em paralelo com o `/teamwork` sem conflitos de arquivo:

### Onda v3-0 — Contrato, Constantes e Estilos Base (1 agente: `architect`)
- **Arquivos exclusivos:** `src/config/contract.js`, `styles.css`, `index.html`
- **Entregas:**
  - Em `contract.js`: exportar `SSJ_TIERS` (níveis 1..5: SSJ 1, 2, 3, 4 e Deus, com multiplicadores de dano/velocidade/ataque/alcance e paleta de cores), `SSJ_ORB_CONFIG` (duração `20s`, raio de interação `76px`, intervalos de spawn), `getSsjOrbCost(stageIndex, nextLevel)` e `TRANSITION_DURATION = 3.0`.
  - Em `styles.css`: deixar `.hud-panel`, `.hud-controls-hint` e `.hud-boss-wrap` translúcidos (`rgba(15, 11, 28, 0.28–0.35)`, sem blur pesado, com `text-shadow` nítido), adicionar transição suave para `.hud-proximity-fade` (`opacity: 0.22`), estilizar o badge de forma Super Saiyajin na HUD e o estado desabilitado do botão de bala inicial.
  - Em `index.html`: adicionar slot `#hud-ssj-badge` na HUD e incluir `E Interagir` na legenda de controles (`.hud-controls-hint` e criador).

### Onda v3-1 — Implementação em Paralelo (3 agentes simultâneos)
1. **`gameplay-engine`** (`src/gameplay/player.js`, `src/gameplay/combat.js`, `src/engine/input.js`, `src/engine/audio.js`):
   - `input.js`: capturar tecla `KeyE` (`interactPressed`) como ação pontual consumida por frame.
   - `player.js`: armazenar `ssjLevel` (`0..5`) no jogador, aplicar os multiplicadores de `SSJ_TIERS` em `syncPlayerWithState` (dano, velocidade, cooldown de ataque, alcance/arco — **zero** referência a `stats.luck`) e expor estado de animação de morte (`deathAnimProgress`).
   - `combat.js`: garantir compatibilidade dos bônus de alcance/dano SSJ no golpe físico (zero referência a `stats.luck`).
   - `audio.js`: adicionar SFX Web Audio API `ssj_orb_spawn`, `ssj_transform`, `player_death` e `stage_clear_fanfare`.
2. **`render-art`** (`src/render/monsterRenderer.js`, `src/render/effectsRenderer.js`):
   - `monsterRenderer.js`: desenhar o visual das 5 transformações no monstro jogador (`ssjLevel` 1..5): SSJ1 (cabelo+aura dourada), SSJ2 (+raios elétricos), SSJ3 (cabelão longo dourado+aura massiva, **SEM auréola**), SSJ4 (cabelo preto espetado+pelagem/cauda avermelhada+aura vermelho-magenta), SSJ Deus (cabelo+aura azul-ciano+pedrinhas flutuando); suportar animação de morte (rotação/encolhimento/fade) quando `deathAnimProgress > 0`.
   - `effectsRenderer.js`: adicionar renderização do Orbe Super Saiyajin na arena (aura pulsante, anel de contagem regressiva de 20s, prompt flutuante `[E] Virar SSJ X (🔮 Preço)`), cor de arco de golpe baseada no `ssjLevel`, explosão de transformação, chuva de confete/partículas douradas e overlay em canvas do banner **"FASE CONCLUÍDA!"** + fade escuro gradual na morte.
3. **`ui-screens`** (`src/ui/creatorUI.js`, `src/ui/hudUI.js`):
   - `creatorUI.js`: travar o sorteio da bala inicial para **apenas 1 uso** por run (`hasDrawnStarterCandy`), desabilitando `#btn-draw-starter-candy` com rótulo `✓ Bala Sorteada` após o clique e resetando apenas em `show()`.
   - `hudUI.js`: atualizar o badge `#hud-ssj-badge` com a forma atual (`ssjLevel`) e implementar o fade automático por proximidade (`.hud-proximity-fade`) nos painéis da HUD quando `playerPos` entrar na região de cada canto.

### Onda v3-2 — Integração e Auditoria (2 agentes em sequência)
1. **`integrator`** (`src/main.js`):
   - Adicionar `ssjLevel: 0` ao `runState` (e suporte no `__qaHarness` para testar qualquer forma SSJ e spawn de orbe).
   - Gerenciar spawn aleatório, temporizador de 20s e compra por `KeyE` do Orbe Super Saiyajin na arena (consumindo Energia Maligna e disparando onda de choque + SFX).
   - Implementar a máquina de transição de **3 segundos** (`stageTransition`: `'death'` e `'stage_clear'`) com câmera lenta + animação de morte antes de `handleDefeat()`, e celebração + banner antes de `handleStageClear()`.
   - Passar `ssjLevel` e `playerPos` para `hudUI.update()`.
2. **`qa-verifier`** (`tests/qa_audit.mjs`):
   - Atualizar e rodar auditoria automatizada + verificação no navegador validando:
     - `stats.luck` continua com **zero** efeito mecânico (incluindo spawn/preço/bônus do SSJ);
     - botão da bala inicial trava após 1 sorteio;
     - HUD translúcida com fade por proximidade legível;
     - transições de 3s funcionando tanto na morte quanto na conclusão de fase sem cortes secos;
     - orbe SSJ aparece, cobra Energia Maligna proporcional à fase, evolui `1 → 2 → 3 → 4 → Deus` com visuais distintos (SSJ3 sem auréola!) e bônus ativos.

---

## Plano de Atualização v4 (`/teamwork`) — Identidade Visual das 10 Arenas, UI Dark-Cute, Regras SSJ e Economia +10%

Este plano divide a execução da **v4** (especificada em `docs/SPEC.md`, Seções 3.4, 4.5, 4.7–4.9 e 6) em **3 ondas** com posse exclusiva de arquivos por frente, pronto para execução via `/teamwork` sem conflitos de merge.

> **Restrição obrigatória para todas as frentes:** preservar intactos gameplay base, colisões, mira, fórmulas de dano, IA de inimigos/chefe e isolamento total de `stats.luck`, alterando apenas o estritamente necessário para contraste/legibilidade visual e as novas regras explícitas de Super Saiyajin e economia.

### Onda v4-0 — Contrato, Fórmulas e Schema dos 10 Biomas (1 agente: `architect`)
- **Arquivos exclusivos:** `src/config/contract.js`, `src/config/stages.js`
- **Entregas:**
  - Em `src/config/contract.js`:
    - Adicionar `ARENA_DEBUG = { showGrid: false }` (grid tático desligado por padrão).
    - Adicionar `SSJ_ORB_CONFIG.minStageId = 3` e `SSJ_ORB_CONFIG.minStageIndex = 2`.
    - Adicionar `SSJ_UPGRADE_INFLATION_RATE = 0.10`, exportar `getUpgradeInflationMultiplier(ssjTransformCount = 0)` e atualizar `getUpgradeCost(currentLevel, ssjTransformCount = 0)` usando juros compostos `Math.round(base * Math.pow(1.10, count))` (retrocompatível quando `ssjTransformCount` não é passado).
    - Remover emojis literais de `STAT_METADATA` e `ELEMENT_METADATA` (ou manter apenas chave de ícone para `icons.js`), garantindo zero emojis na UI.
  - Em `src/config/stages.js`:
    - Preencher o bloco `theme` (`StageTheme`) completo para todas as 10 fases (`id: 1..10`) seguindo a tabela da Seção 6.3 de `docs/SPEC.md` (`outerBg`, `floorBase`, `floorAccent`, `floorDecal`, `floorPattern`, `inkBorder`, `rimColor`, `propTint`, `centerMotif`, `particles`, `vignette`).

### Onda v4-1 — Execução em Paralelo por Frentes (4 agentes simultâneos)

#### Frente 1: `assets-procedural` (Novo módulo de texturas/partículas procedurais)
- **Arquivo exclusivo:** `src/render/arenaThemes.js` (novo)
- **Responsabilidades:**
  - Implementar PRNG determinístico por `stageId` e cache de canvas offscreen (`1280×720`) para cada um dos 10 `floorPattern` (`moss`, `forest_roots`, `mist_stone`, `sand_dunes`, `temple_tiles`, `ash_cracks`, `ice_plates`, `dark_bark`, `citadel_brick`, `obsidian_throne`).
  - Desenhar textura orgânica de chão, manchas/rachaduras/lajotas, símbolo ritualístico sutil no centro e moldura/muro da arena com contorno de tinta marcado (`#070508`) + friso temático (`rimColor`).
  - Fornecer gerenciador leve de partículas ambientais por fase (`spores`, `leaves`, `mist`, `sand`, `gold_dust`, `embers`, `snow`, `wisps`, `crimson_sparks`, `royal_ash`) que respeite 60 FPS e baixo contraste para não competir com projéteis.

#### Frente 2: `render-themes` (Pipeline em camadas, sombras de contato e limpeza visual)
- **Arquivos exclusivos:** `src/render/arenaRenderer.js`, `src/render/monsterRenderer.js`, `src/render/effectsRenderer.js`
- **Responsabilidades:**
  - `arenaRenderer.js`: integrar `arenaThemes.js` no pipeline de camadas (fundo periférico → chão offscreen cacheado → props periféricos do `kenney_background-elements` com tintura, contorno de tinta e sombra de contato → partículas ambientais → vinheta atmosférica). Desligar o grid tático por padrão (renderizar apenas se `ARENA_DEBUG.showGrid === true`).
  - `monsterRenderer.js`: adicionar **sombra oval de contato** bem definida sob o jogador, todos os inimigos e o Chefe Final (escala proporcional ao raio/porte e reduzindo na animação de morte); reforçar legibilidade/contraste de contornos sobre os novos pisos.
  - `effectsRenderer.js`: adicionar sombra oval de contato sob o Orbe SSJ; remover quaisquer emojis dos prompts/textos renderizados no Canvas (ex.: `[E] Virar SSJ 1 (120 EM)`).

#### Frente 3: `hud-ui-darkcute` (Redesign completo da interface estilo *Cult of the Lamb*)
- **Arquivos exclusivos:** `index.html`, `styles.css`, `src/ui/icons.js`, `src/ui/hudUI.js`, `src/ui/creatorUI.js`, `src/ui/narrativeUI.js`, `src/ui/upgradeUI.js`
- **Responsabilidades:**
  - `styles.css` & `index.html`: aplicar estética dark-cute unificada em **toda a interface** (HUD in-game, Criador, Santuário, Modais de Narrativa, Recompensa, Pausa e Fim de Run) — contorno de tinta marcado (`2.5px–3px solid #070508`), sombra sólida deslocada (`0 4px 0 #070508`), faixas recortadas (notched ribbons), paleta osso/obsidiana/carmesim/ouro/turquesa, removendo visual de painel web/SaaS/chips.
  - **Remover `.hud-controls-hint` da HUD in-game**; manter a legenda de controles apenas no **Criador** e adicionar um bloco limpo de controles no **Modal de Pausa** (`#screen-pause`).
  - `icons.js`: garantir cobertura completa de SVGs consistentes (incluindo quaisquer ícones extras de inflação/SSJ/controles) com traço consistente.
  - `hudUI.js`: remover emojis/SR hacks desnecessários, preservar fade por proximidade (`.hud-proximity-fade`), retrato, HP com trail, Energia Maligna, Fraqueza, SSJ, Debuffs, Chefe, Dash e Balas.
  - `upgradeUI.js`: usar `getUpgradeCost(level, runState.ssjTransformCount)` ao renderizar custos e estado `canAfford`; exibir faixa/aviso claro no cabeçalho do Santuário quando `runState.ssjTransformCount > 0` mostrando a sobretaxa composta (ex.: `+10%`, `+21%`, `+33%`, `+46%`, `+61%`).
  - `creatorUI.js` & `narrativeUI.js`: eliminar qualquer emoji remanescente e alinhar badges/botões ao novo tema de faixas recortadas.

#### Frente 4: `gameplay-state` (Regras de estado SSJ v4 e integração da economia +10%)
- **Arquivo exclusivo:** `src/main.js`
- **Responsabilidades:**
  - Adicionar `ssjTransformCount: 0` e `ssjTransformedThisStage: false` em `runState` (resetando ambos em `startNewRun` e `returnToCreator`, e resetando `ssjTransformedThisStage = false` em `startStage`).
  - Em `updateSsjOrbLifecycle`:
    - Bloquear completamente spawn de Orbe SSJ quando `activeStageConfig.id < SSJ_ORB_CONFIG.minStageId` (Fases 1 e 2).
    - Bloquear spawn/respawn assim que `runState.ssjTransformedThisStage === true` (máx. 1 transformação por fase).
    - Ao transformar com `[E]`: marcar `runState.ssjTransformedThisStage = true`, incrementar `runState.ssjTransformCount += 1`, e descartar qualquer timer de respawn na fase atual.
  - Em `openUpgradeShop`: calcular custo via `getUpgradeCost(currentLevel, runState.ssjTransformCount)` na compra de qualquer um dos 4 atributos (inclusive `luck`, somando o valor pago em `energySpentOnLuck`).
  - Remover emojis dos textos flutuantes em `src/main.js` (`⚡`, `🔮`, `👑`) mantendo destaque visual limpo.
  - Expor suporte no `__qaHarness` para inspecionar/simular `ssjTransformCount`, `ssjTransformedThisStage` e fases `1..10` sem alterar o gameplay normal.

### Onda v4-2 — QA, Auditoria Automatizada e Playtest Visual (1 agente: `qa-verifier`)
- **Arquivo exclusivo:** `tests/qa_audit.mjs`
- **Responsabilidades:**
  - Atualizar `tests/qa_audit.mjs` com suíte automatizada v4:
    1. Verificar que `stats.luck` permanece com **zero** efeito mecânico (incluindo SSJ e inflação de preços).
    2. Validar `getUpgradeCost(level, N)` para `N = 0..5` confirmando juros compostos `Math.round(base * 1.10^N)` nos 4 status e preço do Orbe SSJ inalterado.
    3. Validar gating SSJ: Fases 1 e 2 (`id < 3`) nunca geram Orbe SSJ; Fase 3+ (`id >= 3`) permite no máximo 1 transformação por fase; morte/restart zera `ssjLevel`, `ssjTransformCount` e `ssjTransformedThisStage`.
    4. Validar schema `theme` presente e completo em todas as 10 fases de `STAGES` e `ARENA_DEBUG.showGrid === false`.
    5. Verificar ausência de emojis nos elementos da UI/HUD e remoção da legenda de controles na tela `PLAYING`.
    6. Executar playtest visual no navegador validando contraste, sombras de contato, partículas ambientais, HUD dark-cute e zero erros no console.

---

### Checklist de Aceite por Fase (v4)

#### Critérios Globais (todas as 10 fases)
- [ ] **Sem grid visível** por padrão na arena (`ARENA_DEBUG.showGrid === false`).
- [ ] **Sombras ovais de contato** visíveis sob o jogador, todos os inimigos, chefe (Fase 10), Orbe SSJ (Fase 3+) e props periféricos.
- [ ] **HUD dark-cute** com contorno de tinta marcado e sombra sólida, zero emojis, fade por proximidade funcional e **sem legenda de controles** em combate (legenda presente no Criador e no Modal de Pausa).
- [ ] **Contraste e legibilidade:** jogador, inimigos, projéteis, poças e telegraphs destacam-se claramente sobre o piso procedural e partículas ambientais.
- [ ] **Gameplay preservado:** movimento, mira, arco melee, dash, colisões, níveis 1–100, balas únicas e `Sorte` (zero efeito) inalterados.

#### Critérios Específicos por Fase
- [ ] **Fase 1 — Clareira dos Esporos:** piso `moss`, partículas `spores`, props de floresta harmonizados, **nenhum Orbe SSJ** nasce; upgrades no Santuário com multiplicador `1.00×`.
- [ ] **Fase 2 — Bosque das Árvores Altas:** piso `forest_roots`, partículas `leaves`, inimigos `ranged` legíveis sobre o piso, **nenhum Orbe SSJ** nasce.
- [ ] **Fase 3 — Colinas Cinzentas:** piso `mist_stone`, partículas `mist`, **primeiro desbloqueio do Orbe SSJ**; ao transformar 1×, nenhum segundo orbe nasce na fase e o Santuário exibe `+10%` nos 4 upgrades.
- [ ] **Fase 4 — Dunas Escaldantes:** piso `sand_dunes`, partículas `sand`, alto contraste de projéteis dourados/laranja sobre a areia; máx. 1 transformação SSJ (se transformar, Santuário passa a `+21%`).
- [ ] **Fase 5 — Pirâmides do Pavor:** piso `temple_tiles`, partículas `gold_dust`, poças elementais bem destacadas sobre as lajotas; máx. 1 transformação SSJ.
- [ ] **Fase 6 — Planície de Cinzas:** piso `ash_cracks`, partículas `embers`, inimigos de fogo e brasas distinguíveis sem poluição visual; máx. 1 transformação SSJ.
- [ ] **Fase 7 — Picos Congelados:** piso `ice_plates`, partículas `snow`, projéteis de gelo legíveis sobre o piso glacial; máx. 1 transformação SSJ.
- [ ] **Fase 8 — Floresta Sombria:** piso `dark_bark`, partículas `wisps`, hordas densas (até 20 simultâneos) mantendo 60 FPS com cache offscreen; máx. 1 transformação SSJ.
- [ ] **Fase 9 — Muralhas da Cidadela:** piso `citadel_brick`, partículas `crimson_sparks`, telegraphs vermelhos de investida Tier 3 com contraste preservado; máx. 1 transformação SSJ.
- [ ] **Fase 10 — Trono dos Monstros:** piso `obsidian_throne`, partículas `royal_ash`, estandarte dark-cute do **Rei Monstro** (e Fase 2 Fúria) legível; morte ou vitória + nova run reseta completamente `ssjLevel = 0` e `ssjTransformCount = 0` (`1.00×` no Santuário).

---

## Plano de Atualização v5 (`/teamwork`) — Tela Cheia, HUD Estilo Elden Ring, SSJ Aprimorado, IA de Emboscada e VFX Inimigos

Este plano divide a execução da **v5** (especificada em `docs/SPEC.md`, Seções 4.5, 4.9, 4.10 e 7) em **3 ondas** com posse exclusiva de arquivos por frente, pronto para execução via `/teamwork` sem conflitos de merge.

> **Restrição obrigatória para todas as frentes:** manter 100% intactos caminhos relativos (GitHub Pages), zero build, isolamento absoluto de `stats.luck` (nunca conectado à IA, flanqueamento, emboscada, SSJ ou VFX) e todas as regras de negócio de `AGENTS.md`.

### Onda v5-0 — Contrato de IA Tática e Constantes (1 agente: `architect`)
- **Arquivo exclusivo:** `src/config/contract.js`
- **Entregas:**
  - Exportar `FLANKER_AI_CONFIG` (fase mínima `minStageIndex: 1`, chance por fase `getFlankerChanceForStage(stageIndex)` de `20%` na Fase 2 até `35%` na Fase 10, `interceptorChance: 0.30`, `ambushTriggerDist: 145`, `ambushWindup: 0.35`, `ambushLungeDuration: 0.20`, `ambushSpeedMultiplier: 2.6`, `ambushCooldown: 3.8`, `ambushDamageMultiplier: 1.25`, `rearConeCosThreshold: -0.25`).
  - Exportar constantes de animação de inimigos (`ENEMY_SPAWN_ANIM_DURATION = 0.35`, `ENEMY_HIT_RECOIL_DURATION = 0.16`).

### Onda v5-1 — Execução em Paralelo por Frentes (4 agentes simultâneos)

#### Frente 1: `fullscreen-hud-ui` (Tela Cheia Sem Scrollbar + HUD Estilo Elden Ring)
- **Arquivos exclusivos:** `index.html`, `styles.css`, `src/ui/hudUI.js`, `src/ui/icons.js`
- **Responsabilidades:**
  - **Tela cheia (`100vw × 100vh`) sem cara de iframe:** remover padding/bordas/sombras externas de `#app` e `#canvas-stage`; fazer `#canvas-stage` ocupar `100vw × 100dvh` com fundo do bioma preenchendo toda a janela e o canvas `1280×720` escalado ao máximo sem cortar nada.
  - **Zero scrollbar nos modais:** compactar e tornar responsivos `#screen-title-creator`, `#screen-upgrade-shop` e demais overlays para caberem 100% em `1280×720` / `1366×768` sem scrollbar nem corte do botão `Iniciar Rebelião`.
  - **HUD Topo Esquerdo sem caixa de fundo:** retrato em medalhão + Barra de Vida + Barra de Dash logo abaixo da Barra de Vida.
  - **Ícones estilo Elden Ring abaixo do Dash:**
    - Linha 1: ícones quadrados compactos com **setinha preta para baixo** para Fraqueza Elemental fixa e Debuffs ativos (`fire`, `ice`, `poison`, `lightning`, com barra/timer sutil) + ícone de buff SSJ com **setinha para cima** quando `ssjLevel >= 1`.
    - Linha 2: ícones compactos das **Balas Ativas** com tooltip dark-cute seguro contra corte nas bordas.
  - **Canto Inferior Direito:** contador isolado de **Energia Maligna** (estilo Runas/Almas de Elden Ring).
  - **Topo Direito sem sobreposição:** alinhar `.hud-stage-box` e `#top-controls` (`Som`, `Pausar`) em layout flexível sem sobreposição.
  - **Remover status da tela de combate:** remover `#hud-stats-mini` (`VEL`, `FOR`, `REG`, `SOR`), `.hud-dash-stats` e `.hud-candies-box` antigos da HUD in-game; atualizar `HUD_PROXIMITY_FALLBACK_RECTS` para os novos blocos.
  - `icons.js`: adicionar ícones SVG nítidos de seta para baixo/cima (para sobreposição estilo Elden Ring) se necessário.

#### Frente 2: `enemy-ai-tactics` (Flanqueamento, Interceptação e Emboscada pelas Costas)
- **Arquivos exclusivos:** `src/gameplay/enemies.js`, `src/gameplay/player.js`, `src/engine/audio.js`
- **Responsabilidades:**
  - `player.js`: expor velocidade instantânea (`vx`, `vy`) do jogador no frame para permitir interceptação preditiva pelos inimigos (sem alterar física/sensação dos controles).
  - `enemies.js`:
    - Atribuir `aiRole` (`'chaser' | 'interceptor' | 'flanker'`) em `spawnEnemy` para inimigos melee a partir da Fase 2 (`stageIndex >= 1`), **nunca** lendo `stats.luck`.
    - Adicionar `spawnAnimTimer` (`ENEMY_SPAWN_ANIM_DURATION`) e `hitRecoilTimer` nos inimigos.
    - Implementar interceptação preditiva (`interceptor`) e contorno lateral em direção ao ponto cego traseiro (`flanker`: `player.facingAngle + Math.PI`).
    - Implementar estado `ambushState` (`ready` → `windup` `0.35s` → `lunging` `0.20s` → `ready` com cooldown `3.8s`): ao atingir o jogador pelas costas durante o golpe surpresa, aplicar multiplicador `+25%` (`1.25×`) e emitir evento em `ambushHits` / `enemyMeleeSwings` para feedback visual e sonoro.
  - `audio.js`: adicionar SFX Web Audio API `enemy_ambush` (som agudo/tenso curto de golpe surpresa pelas costas).

#### Frente 3: `ssj-and-enemy-vfx` (Aura SSJ Multicamadas, Cabelo SSJ3 Sem Coroa e Juice nos Inimigos)
- **Arquivos exclusivos:** `src/render/monsterRenderer.js`, `src/render/effectsRenderer.js`
- **Responsabilidades:**
  - **Super Saiyajin (`monsterRenderer.js`):**
    - Reescrever `drawSsjBackVisuals` e `drawSsjForegroundEffects` com **aura em 4 camadas**: (1) anel de impacto/pressão pulsante no chão; (2) núcleo radial luminoso; (3) chamas de ki curvas orgânicas (curvas Bézier fluidas ascendentes); e (4) faíscas/partículas de ki subindo continuamente (escalando de SSJ 1 até SSJ Deus, preservando raios no SSJ2 e pedrinhas no SSJ Deus).
    - Reescrever cabelo do **SSJ 3** com função dedicada (`drawSsj3Hair`): remover completamente a silhueta simétrica em formato de "coroa" no topo; desenhar franja pesada inclinada para trás + 1 mecha caída na testa + cabelão dourado volumoso em camadas pontiagudas esvoaçando para trás/baixo (**SEM auréola/halo**).
  - **Efeitos Visuais dos Inimigos (`monsterRenderer.js` + `effectsRenderer.js`):**
    - Animação de surgimento (`spawnAnimTimer`): poeira/fenda sombria no chão + escala elástica ao surgir.
    - Squash-and-stretch (`hitRecoilTimer`) + flash nítido de impacto ao sofrer dano.
    - Auras elementais animadas com partículas leves específicas por elemento (brasas, cristais, faíscas elétricas, bolhas tóxicas).
    - Sinalização visual de Emboscada no Flanqueador: brilho nos olhos + indicador direcional no `windup` e rastro curto durante o `lunge`.
    - Em `effectsRenderer.js`: adicionar **arcos de garra/corte inimigos** (`spawnEnemySlashEffect`), **explosão de morte estilizada por elemento/tier** (`spawnEnemyDeathBurst`) e destaque de texto flutuante **`EMBOSCADA!`**.

#### Frente 4: `viewport-and-integration` (Escala Full-Bleed do Canvas, Input e Cola Principal)
- **Arquivos exclusivos:** `src/main.js`, `src/render/arenaRenderer.js`, `src/engine/input.js`
- **Responsabilidades:**
  - `arenaRenderer.js` & `main.js`: garantir que o fundo periférico do bioma sincronize com a cor de fundo da viewport (`document.body` / `#canvas-stage`) para eliminar qualquer borda/sensação de iframe em monitores ultrawide ou 16:10, mantendo o espaço lógico `1280×720` nítido e centralizado.
  - `input.js`: validar conversão precisa de coordenadas do mouse (`clientX/clientY` → `1280×720`) no novo layout tela cheia sem padding/moldura.
  - `main.js`: conectar eventos de `ambushHits` (texto `EMBOSCADA!` + `audio.playSfx('enemy_ambush')`), `enemyMeleeSwings` (arcos de garra inimigos), `killedEnemies` (explosão de morte estilizada por elemento/tier) e `hitRecoilTimer` ao aplicar dano nos inimigos; atualizar `__qaHarness` para testar Flanqueador/Emboscada, SSJ3 e HUD v5.

### Onda v5-2 — QA, Auditoria Automatizada e Playtest Visual (1 agente: `qa-verifier`)
- **Arquivo exclusivo:** `tests/qa_audit.mjs`
- **Responsabilidades:**
  - Atualizar e executar `tests/qa_audit.mjs` + playtest visual no navegador validando:
    1. **Tela cheia & zero scrollbar:** `document.documentElement.scrollHeight <= window.innerHeight` em `TITLE_CREATOR`, `PLAYING` e `UPGRADE_SHOP` (botão `Iniciar Rebelião` 100% visível sem corte).
    2. **HUD v5:** sem caixa de fundo no bloco de vida; barra de Dash logo abaixo da Vida; ícones quadrados estilo Elden Ring (com setinha preta para baixo em Fraqueza/Debuffs e setinha para cima no SSJ); Balas Ativas no bloco de vida; Energia Maligna no canto inferior direito; **zero** exibição de `VEL/FOR/REG/SOR` em `PLAYING`; zero sobreposição entre Fase e botões `Som`/`Pausar`.
    3. **Super Saiyajin:** aura multicamadas fluida e SSJ3 sem formato de coroa e sem auréola.
    4. **IA de Flanqueamento & Emboscada:** inimigos `flanker` e `interceptor` surgindo a partir da Fase 2, executando estocada telegrafada pelas costas com `+25%` de dano e `stats.luck` com **zero** influência.
    5. **VFX Inimigos:** surgimento, arcos de garra, auras elementais animadas, squash-and-stretch e explosão de morte rodando a 60 FPS sem erros no console.
