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
