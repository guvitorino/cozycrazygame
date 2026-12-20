# 👹 Rebelião dos Monstros — Roguelike 2D

Um **Roguelike 2D top-down de ação em arena 100% corpo a corpo**, desenvolvido em **HTML5 + CSS3 + Canvas 2D + JavaScript (ES Modules puro, sem bundler ou build)**, pronto para rodar direto no navegador e ser hospedado no **GitHub Pages**.

> **Premissa:** Um monstro se rebela contra o Conselho dos Monstros e ergue os punhos contra seus antigos aliados. Atravesse **10 arenas hostis**, absorva **Energia Maligna**, colete **doces proibidos (Balas)** e derrote o **Rei Monstro** na sala do trono.

---

## 🚀 Como Executar o Jogo

Como o projeto usa **ES Modules nativos** (`<script type="module">`), os navegadores bloqueiam o carregamento direto via protocolo `file://` por política de CORS. Basta servir a pasta raiz com qualquer servidor HTTP estático local:

### Opção 1 — Python 3 (mais rápida)
```bash
python -m http.server 8080
```
Depois, acesse no navegador: `http://localhost:8080`

### Opção 2 — Node.js (`npx serve`)
```bash
npx serve . -l 8080
```
Depois, acesse no navegador: `http://localhost:8080`

### Opção 3 — VS Code (Live Server)
1. Abra a pasta do projeto no VS Code.
2. Clique com o botão direito em `index.html` e selecione **Open with Live Server**.

### 🌐 Hospedagem no GitHub Pages
Todos os caminhos de scripts, sprites e áudios são relativos (`./src/...`, `./assets/...`), permitindo publicação direta no GitHub Pages (inclusive em subdiretórios como `/cozycrazygame/`):
1. Vá em **Settings → Pages** no repositório do GitHub.
2. Em **Source**, selecione **Deploy from a branch** e escolha a branch principal (`/ (root)`).
3. Salve e acesse a URL gerada pelo GitHub Pages.

---

## 🎮 Controles

| Ação | Teclado / Mouse |
|---|---|
| **Movimentar** | `W A S D` ou `Setas` |
| **Golpe físico em arco** | `Clique Esquerdo` ou `Espaço` (mira na direção do mouse) |
| **Dash (esquiva invulnerável)** | `Clique Direito` ou `Shift` |
| **Pausar / Retomar** | `Esc` ou `P` |
| **Alternar Som (Mudo)** | `M` |

---

## ✨ O Que Foi Desenvolvido

### 1. Criador Modular de Monstro
- Montador completo em tempo real usando o **Kenney Monster Builder Pack** (`169` peças PNG):
  - **6 cores** (`blue`, `dark`, `green`, `red`, `white`, `yellow`)
  - **6 corpos**, **5 braços**, **5 pernas**, **17 olhos**, **14 bocas** e **7 detalhes** (além da opção sem detalhe)
- Botão **🎲 Aleatório** e **preview animado** em Canvas 2D.
- Sorteio da **Bala Inicial misteriosa**, que concede o primeiro poder da run e define a **fraqueza elemental** do jogador.

### 2. Combate 100% Corpo a Corpo e Progressão em 10 Arenas
- Combate focado em golpes físicos em arco com animação dos braços, *knockback* e dash com invulnerabilidade.
- **Narrativa curta integrada** no prólogo, entre as fases, na vitória e na derrota.
- **10 ambientes únicos** em arena lógica `1280 × 720` (escalada responsivamente), com ondas contínuas e limite simultâneo de inimigos para manter fluidez a 60 FPS:

| Fase | Ambiente | Total de Inimigos | Máx. Simultâneos | Destaque |
|---:|---|---:|---:|---|
| 1 | Clareira dos Esporos | 25 | 12 | Introdução e ondas melee |
| 2 | Bosque das Árvores Altas | 32 | 14 | Introdução de inimigos à distância |
| 3 | Colinas Cinzentas | 40 | 15 | Pressão crescente |
| 4 | Dunas Escaldantes | 48 | 16 | Arena aberta |
| 5 | Pirâmides do Pavor | 56 | 17 | Introdução de poças elementais |
| 6 | Planície de Cinzas | 64 | 18 | Hordas compactas |
| 7 | Picos Congelados | 72 | 19 | Guarda de elite constante |
| 8 | Floresta Sombria | 82 | 20 | Alta densidade de inimigos |
| 9 | Muralhas da Cidadela | 90 | 22 | Portões da fortaleza |
| 10 | Trono dos Monstros | 100 (99 + Chefe) | 24 | **Chefe Final: Rei Monstro** |

### 3. Sistema de Níveis (1–100), Arquétipos e Chefe Final
- **Progressão estrita de níveis:** na Fase 1, o nível base é sorteado entre `1` e `20`; a cada fase seguinte sobe de `10` em `10` (teto `100`), sempre com **3 tiers distintos** por sala (Tier 1 normal, Tier 2 contorno âmbar, Tier 3 elite rubro com coroa).
- **Arquétipos inimigos:**
  - **Melee:** perseguição e ataque corpo a corpo animado.
  - **Ranged (Fase 2+):** mantêm distância média, telegrafam o disparo e lançam projéteis desviáveis.
  - **Investida de Elite (Tier 3 Melee):** telegrafam uma linha de alerta no chão e executam uma investida rápida.
  - **Poças Elementais (Fase 5+):** criadas ao derrotar inimigos elementais ou no fim do alcance de projéteis elementais.
- **Chefe Final — Rei Monstro (Fase 10):** possui ataque *Slam* em área e entra em **Fase 2 (Fúria)** ao atingir `≤ 50%` de vida, ganhando aura rubra, mais velocidade, *Slam* mais frequente e um **anel de 8 projéteis elementais**.

### 4. Sistema Elemental e Fraqueza
- **4 elementos:** Fogo 🔥 (queimadura), Gelo ❄️ (lentidão), Raio ⚡ (+20% dano de choque) e Veneno ☠️ (dano contínuo + regeneração reduzida em 50%).
- Inimigos têm chance crescente por fase de nascerem com afinidade elemental (`15%` na Fase 1 até `55%` na Fase 10).
- A **Bala Inicial** define uma **fraqueza elemental fixa** para toda a run (exibida na HUD): ataques desse elemento causam **`1.6×` de dano** e **`1.5×` de duração/intensidade** de debuff.

### 5. Catálogo de 10 Balas Únicas (Doces de Poder)
As balas são doces de melhoria (não projéteis) com regra de **unicidade** (no máximo 1 de cada tipo por run). O jogador começa com 1 bala sorteada e ganha +1 ao concluir cada fase. Todas escalam exclusivamente com **Força**, **Velocidade** ou **Regeneração**:

**Balas Passivas:**
- 🛡️ **Bala de Ferro** (`Força`): aumenta Vida Máxima (curando a diferença) e amplia o knockback.
- ⚡ **Bala Relâmpago** (`Velocidade`): reduz o cooldown do golpe físico.
- 🌀 **Bala Elástica** (`Força`): aumenta o alcance e a abertura do arco do golpe físico.
- 👻 **Bala Fantasma** (`Velocidade`): reduz o cooldown e aumenta a distância do dash.
- 🐢 **Bala de Casca** (`Regeneração`): reduz todo dano recebido (teto de 30%).

**Balas de Efeito no Golpe Físico:**
- 🔥 **Bala Pimenta** (`Força`): aplica queimadura contínua nos inimigos atingidos.
- 🌩️ **Bala Estática** (`Velocidade`): salta arcos elétricos para até 2 inimigos próximos.
- 🩸 **Bala Sanguínea** (`Regeneração`): recupera vida por inimigo atingido (até 3 ativações por golpe).
- 💥 **Bala Sísmica** (`Força`): a cada 3º golpe, libera onda de choque 360° com forte empurrão.
- ❄️ **Bala Glacial** (`Regeneração`): aplica lentidão de 35% nos alvos atingidos.

### 6. Energia Maligna, Santuário de Upgrades e Atributos (1–10)
- Inimigos derrotados concedem **Energia Maligna** (com decaimento progressivo por fase para exigir escolhas estratégicas de build).
- Ao final de cada fase há **1 parada no Santuário** para evoluir os 4 atributos do nível `1` ao `10` (com custo crescente):
  - ⚡ **Velocidade:** aumenta a velocidade de movimento e escala balas de agilidade.
  - 💪 **Força:** aumenta o dano dos golpes físicos e escala balas de impacto.
  - 💚 **Regeneração:** acelera a recuperação contínua de vida e escala balas de sustentação.
  - 🍀 **Sorte:** *pegadinha proposital do jogo* — comprável e exibida na UI, mas com **zero efeito mecânico** no combate, drops ou RNG.

### 7. Áudio, HUD, Permadeath e Persistência
- **Áudio:** voiceovers e jingles `.ogg` (Kenney) combinados com efeitos sonoros sintetizados em tempo real via **Web Audio API** (golpe, acerto, dash, dano, onda sísmica, raio estático), inicializados somente após a primeira interação do usuário.
- **HUD completa:** vida, Energia Maligna, fase e contagem de inimigos, barra do chefe, recarga do dash, fraqueza elemental, debuffs ativos e lista de balas.
- **Permadeath e Recordes:** ao morrer, a run reinicia do zero; melhor fase alcançada, maior número de abates, vitórias, tempo mais rápido e estatísticas da última run ficam salvos no `localStorage`.

---

## 🗂️ Estrutura do Projeto

```text
cozycrazygame/
├── index.html                    # Canvas principal e overlays de telas/HUD
├── styles.css                    # Estilização arcade/cartunesca responsiva
├── AGENTS.md                     # Regras de negócio e diretrizes do projeto
├── docs/
│   ├── SPEC.md                   # Contrato compartilhado, fórmulas e catálogos
│   └── SWARM_PLAN.md             # Plano de divisão de trabalho do desenvolvimento
├── assets/
│   ├── sprite/
│   │   ├── kenney_monster-builder-pack/
│   │   └── kenney_background-elements/
│   └── audio/
│       ├── kenney_music-jingles/
│       └── kenney_voiceover-pack-fighter/
├── src/
│   ├── main.js                   # Bootstrap, máquina de estados e loop principal (rAF)
│   ├── config/
│   │   ├── contract.js           # Constantes, fórmulas, elementos e peças de monstros
│   │   ├── stages.js             # Configuração dos 10 ambientes e textos narrativos
│   │   └── candies.js            # Catálogo das 10 balas únicas
│   ├── engine/
│   │   ├── assets.js             # Loader assíncrono de imagens com fallback Canvas 2D
│   │   ├── audio.js              # Reprodução .ogg + síntese Web Audio API
│   │   ├── input.js              # Controle de teclado e mouse
│   │   └── storage.js            # Persistência de recordes em localStorage
│   ├── gameplay/
│   │   ├── levels.js             # Regra de progressão de níveis 1–100 (3 tiers/sala)
│   │   ├── player.js             # Movimento, dash, regeneração, debuffs e ataque melee
│   │   ├── combat.js             # Colisão em arco, knockback e efeitos das 10 balas
│   │   └── enemies.js            # Ondas, IA melee/ranged, investida Tier 3, poças e Chefe
│   ├── render/
│   │   ├── monsterRenderer.js    # Composição modular e animação dos monstros
│   │   ├── arenaRenderer.js      # Renderização dos 10 cenários, tint e props
│   │   └── effectsRenderer.js    # Arcos de golpe, partículas, textos de dano e poças
│   └── ui/
│       ├── creatorUI.js          # Tela de título e criador modular de monstro
│       ├── hudUI.js              # HUD in-game
│       ├── narrativeUI.js        # Modais de narrativa e tela de fim de run
│       └── upgradeUI.js          # Tela de recompensa de bala e Santuário de upgrades
└── tests/
    └── qa_audit.mjs              # Auditoria automatizada de regras, assets e playtest E2E
```

---

## 🧪 Executando os Testes / Auditoria de QA

O projeto inclui um script de auditoria automatizada em Node.js (`tests/qa_audit.mjs`) que valida:
- Isolamento total do atributo `Sorte` (`luck`) nas fórmulas de gameplay;
- Progressão de níveis `1–100` e 3 tiers por fase;
- Unicidade e escalonamento das 10 balas;
- Integridade dos caminhos relativos e assets em disco;
- Carregamento estático em subdiretório (`/cozycrazygame/`) e playtest E2E no navegador.

```bash
# Auditoria completa (regras + servidor estático + playtest E2E no navegador)
node tests/qa_audit.mjs

# Apenas auditoria de regras, fórmulas e integridade de assets (sem navegador)
node tests/qa_audit.mjs --no-browser
```

---

## 🎨 Créditos de Assets

- **Sprites e Áudio:** [Kenney.nl](https://kenney.nl/) (*Monster Builder Pack*, *Background Elements*, *Music Jingles* e *Voiceover Pack Fighter*).
- **Efeitos Sonoros de Combate:** Sintetizados via **Web Audio API**.
