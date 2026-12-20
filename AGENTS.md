# AGENTS.md — Roguelike 2D (Rebelião dos Monstros)

Este documento define as diretrizes e regras de negócio para o **Swarm do Google Antigravity** desenvolver este jogo. A arquitetura, divisão de arquivos e organização dos módulos ficam a critério do swarm.

## 1. Visão Geral, Stack e Hospedagem
- **Gênero:** Roguelike 2D top-down / arena de ação **100% corpo a corpo (golpe físico)**.
- **Stack:** **HTML5 + CSS3 + Canvas 2D + JavaScript (ES Modules puro, sem bundler/build)**.
- **Alvo:** Hospedagem estática no **GitHub Pages (`github.io`)**, rodando direto no navegador sem necessidade de backend.
- **Caminhos:** Sempre use **caminhos relativos** (`./assets/...`, `./src/...`) para funcionar corretamente em subdiretórios do `github.io`.
- **Idioma:** Português do Brasil (`pt-BR`) em toda a UI e narrativa.

## 2. Assets Existentes
- **Sprites:** `./assets/sprite/` (`kenney_monster-builder-pack` e `kenney_background-elements`)
- **Áudio:** `./assets/audio/` (`kenney_music-jingles` e `kenney_voiceover-pack-fighter`)
- **Regra:** Inspecione essas pastas e reutilize os arquivos encontrados antes de criar gráficos ou sons alternativos. Para SFX de golpe físico, impacto e dash (ausentes nos packs), sintetize com **Web Audio API**. Caso falte algum asset visual específico, faça fallback limpo em Canvas 2D.

## 3. História, Progressão e Combate (10 Ambientes)
- **Premissa:** Um monstro se rebelou contra o mundo dos monstros e agora enfrenta todos os seus antigos aliados.
- **Narrativa:** Exibir uma mini história / texto curto (no início, entre salas e no final) contando a jornada do rebelde.
- **Estrutura:** Exatamente **10 ambientes (fases) diferentes**, cada um com identidade visual própria e arena compacta de tela única.
- **Tamanho da sala e ondas:** Jogo curto e dinâmico — **no máximo 100 inimigos por sala** (escalando de ~25 na Fase 1 até 100 na Fase 10), surgindo em ondas contínuas com limite simultâneo na tela e um **chefe final na Fase 10**.
- **Combate:** **100% golpe físico (melee)**. `WASD` (ou setas) movimenta, clique esquerdo / `Espaço` desfere golpe físico em arco na direção do mouse (com animação dos braços e knockback) e `Shift` / clique direito executa **dash** com breve invulnerabilidade.
- **Morte:** Permadeath clássico de roguelike (reinicia a run do zero), salvando recordes/estatísticas em `localStorage`.

## 4. Sistema de Nível dos Inimigos (Regra Estrita)
- Escala global de nível dos inimigos: **1 a 100**.
- Cada fase contém inimigos de **3 níveis diferentes**.
- **Cálculo do nível base:**
  - Na **Fase 1**, o menor nível da sala (`baseAtual`) é **aleatório entre 1 e 20**.
  - A cada nova fase, a progressão sobe **de 10 em 10**, e **nenhum inimigo pode ter nível menor que o nível base da fase anterior** (teto máximo: **100**).
  - Exemplo: se o nível base da Fase 1 for `15`, a Fase 2 começa em `15` ou mais, escalando os 3 tiers da sala sem ultrapassar `100`.

## 5. Customização e Sistema de Balas (Doces de Melhoria)
- **Criação de personagem:** Montador modular completo usando `kenney_monster-builder-pack` (corpo/cor, olhos, boca, braços, pernas, detalhe + botão "Aleatório" e preview animado) e escolha de **1 bala inicial**, que concede um **poder aleatório**.
- **Natureza das balas:** As balas são **doces/itens de poder** (NÃO projéteis de arma de fogo) que fortalecem o personagem e seus golpes físicos.
- **Regra de unicidade:** São **10 tipos únicos de bala** (5 passivas de atributo/combate + 5 efeitos especiais aplicados ao golpe físico), sendo **no máximo 1 de cada tipo por run** (sem repetição).
- **Progressão de balas:** Ao completar cada fase, o jogador ganha **+1 bala** (sorteada entre os tipos ainda não obtidos).
- **Escalonamento:** O efeito e o dano/comportamento das balas dependem diretamente dos **atributos reais atuais do personagem** (`Força`, `Velocidade`, `Regeneração`) — **nunca** de `Sorte`.

## 6. Atributos (Status), Energia Maligna e Super Saiyajin
- Inimigos derrotados acumulam **Energia Maligna**.
- **Momento de upgrade:** **Apenas 1 parada de upgrade ao final de cada fase**, onde o jogador pode gastar livremente a Energia Maligna acumulada (com custo crescente por nível) antes de seguir para a próxima sala.
- **Escala:** Cada status vai do nível **1 ao 10**.
- **Os 4 Status:**
  1. **Velocidade:** Aumenta a velocidade de movimentação do personagem (e escala balas ligadas à agilidade).
  2. **Força:** Aumenta o dano dos golpes físicos (e escala balas ligadas a dano/impacto).
  3. **Regeneração:** Aumenta a velocidade de recuperação de vida ao longo do tempo (e escala balas ligadas a sustentação).
  4. **Sorte:** **NÃO FAZ ABSOLUTAMENTE NADA.** É uma pegadinha proposital para enganar o jogador.
     - *Instrução crítica para o Swarm:* **NENHUM** agente deve conectar `Sorte` a crítico, drop, RNG, desvio ou efeito das balas. Mantenha o status visível na UI, comprável com Energia Maligna (1–10) e com descrição convincente, mas com **zero efeito mecânico** no código.
- **Transformação Super Saiyajin (v4):**
  - Progressão permanente na run (`SSJ 1 → 2 → 3 → 4 → Deus`) via Orbe na arena (comprado com Energia Maligna), disponível **apenas a partir da Fase 3 (`stageId >= 3`)** e limitada a **no máximo 1 transformação por fase**. Reseta ao morrer ou reiniciar a run.
  - **Reajuste econômico:** a cada transformação Super Saiyajin realizada na run, o preço de todos os 4 upgrades do Santuário (incluindo `Sorte`) aumenta em **+10% composto** (`Math.round(baseCost * 1.10^N)`), persistindo até o fim da run e resetando ao morrer/reiniciar. O preço do Orbe SSJ mantém sua própria curva.

## 7. Direção de Arte, UI e Restrições Técnicas (v4)
- **Direção visual (arenas e UI):** estética **dark-cute de alto contraste / recorte e tinta** (inspirada em *Cult of the Lamb*, sem cópia literal).
- **Arenas:** pipeline híbrido autocontido (props reaproveitados do `kenney_background-elements` com tintura/contorno + chão/bordas/decals/partículas procedurais em offscreen canvas por `stageId`), sombras ovais de contato sob todas as entidades, vinheta atmosférica e **grid tático desligado por padrão**.
- **UI/HUD:** visual 100% de jogo (faixas recortadas, contorno de tinta marcado, sombra sólida deslocada, ícones SVG unificados e **zero emojis**), aplicado a toda a interface (HUD, Criador, Santuário e modais). Legenda de controles exibida apenas no Criador e no Modal de Pausa (zero ruído durante o combate).
- **Preservação de gameplay:** manter física, colisões, mira, dano, IA e isolamento de `Sorte`, alterando apenas o necessário para legibilidade/contraste e as regras explícitas de SSJ/economia.
- Garanta controles responsivos e claros para desktop (teclado/mouse).
- Inicialize o áudio apenas após a primeira interação do usuário (política de autoplay dos navegadores).
- Siga obrigatoriamente o contrato compartilhado em [docs/SPEC.md](./docs/SPEC.md) e o plano de divisão de trabalho em [docs/SWARM_PLAN.md](./docs/SWARM_PLAN.md) antes de editar módulos em paralelo, evitando conflitos de nomes de variáveis e regras.