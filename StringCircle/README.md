# Batalha das Cordas — gerador de vídeos virais (Reels / TikTok / Shorts)

Engenharia reversa de um vídeo do gênero "simulação de física com países"
(estilo *String Circle / Titanium Royale*) e um gerador próprio, com **mais
gatilhos de retenção** que o original. Cada `seed` gera uma partida diferente,
então dá pra produzir vídeos ilimitados.

## 1. Engenharia reversa do vídeo de referência

| Elemento | Como é no original |
|---|---|
| Formato | 720x1280 (9:16), 30 fps, **44 s**, sem cortes de câmera (plano único) |
| Visual | Fundo azul-marinho quase preto, arena circular com aro branco brilhante (neon), cores saturadas por país |
| Layout | Título no topo → faixa de evento → arena no centro → placar 2x3 → @ do perfil |
| Mecânica | 6 bolas (bandeiras) quicando; cada uma presa à borda por **34 cordas** em leque. Bater na parede **ganha +1 corda**; passar pela corda de outro **corta**. 0 cordas = eliminado |
| Ritmo | 2 eliminações no 1º segundo e meio → 3ª em ~4 s → 4ª em ~13 s → **duelo final de ~28 s** → "UKRAINE WINS! CHAMPION • 1 STRING LEFT" |
| Áudio | Sem voz e sem música: SFX graves sintéticos em cada impacto, silêncios curtos entre eles, acorde de vitória no final |
| Texto | Mínimo, em inglês, só faixa de evento ("VIETNAM ELIMINATED", "FINAL DUEL • ITALY VS UKRAINE") |

**Por que funciona:** a pessoa escolhe um país nos primeiros segundos (identidade:
bandeiras) e fica pra ver se o dela ganha; o placar mostra que *qualquer um pode
virar*; o final apertado ("1 corda restante") dá recompensa; o loop curto gera
replay; e o "meu país perdeu / ganhou" gera comentário.

**Pontos fracos (onde dá pra ganhar dele):**
1. Nenhum gancho explícito — o vídeo começa sem dizer o que fazer.
2. As eliminações acontecem sem pausa: em 1,5 s duas bolas somem e ninguém vê.
3. Duelo final longo sem eventos visuais → é onde a audiência cai.
4. Nada pede comentário, nem follow.
5. Em inglês e sem o Brasil (público BR não se identifica).

## 2. O que o gerador faz diferente (retenção)

| Momento | Gatilho |
|---|---|
| 0–2,5 s | **Gancho**: "QUAL PAÍS SOBREVIVE? — COMENTA SEU PALPITE ANTES DO FIM" (obriga a escolher um lado e comentar) + impacto sonoro |
| Toda eliminação | **Câmera lenta + zoom + tremor + flash + onda de choque**, e um *riser* sonoro que começa **antes** da morte (o áudio antecipa) |
| Durante a partida | **Coroa no líder** e aviso de **"VIRADA!"** quando a liderança muda; placar treme e fica vermelho ao perder cordas; "+1" ao ganhar corda |
| Fim do jogo | "**POR UM FIO!**" quando alguém fica com ≤2 cordas; **pressão crescente** (velocidade sobe com o tempo) pro duelo não arrastar |
| Trilha | Pulso de grave cujo **BPM sobe a cada eliminação** (tensão crescente), notas afinadas na pentatônica (soa "satisfatório") |
| Final | Tela de campeão + **"VOCÊ ACERTOU? COMENTA AÍ"** + **"SEGUE PRA VER A PRÓXIMA RODADA"** |
| Partida | **Busca automática de seed**: simula centenas de partidas e escolhe a mais dramática (duração ~40 s, 1ª morte logo após o gancho, viradas, vitória apertada, eliminações espaçadas) |

## 3. Como gerar

Requisitos: Node 18+, Playwright (Chromium), Python 3 com `numpy` e `scipy`, ffmpeg.

```bash
cd StringCircle
node search.js 300                 # ranking das partidas mais dramáticas
./make.sh                          # escolhe a melhor seed sozinho e renderiza
./make.sh 229                      # renderiza uma seed específica
./make.sh 229 config.exemplo.json  # com seus países, @, textos e cores
```

Sai em `out/batalha_<seed>.mp4` (1080x1920, 30 fps, H.264 + AAC), pronto pra postar.

Personalize em `config.exemplo.json`: `handle`, títulos, gancho, CTA e a lista de
`teams` (bandeiras disponíveis: `brasil, argentina, portugal, japao, franca,
italia, alemanha, espanha, mexico, eua, inglaterra, ucrania, colombia, uruguai`).
Depois de mudar os times, rode `node search.js 300 config.exemplo.json` de novo:
a física muda e as melhores seeds também.

Arquivos:
- `engine.js` — física, regras, efeitos e desenho (roda no navegador e no Node)
- `search.js` — testa seeds e dá nota de "drama"
- `render.js` — renderiza quadro a quadro no Chromium headless → ffmpeg
- `audio.py` — sintetiza todos os sons a partir dos eventos (sem samples, sem direito autoral)
- `make.sh` — pipeline completo

## 4. Dicas de postagem

- **Série**: "Rodada 1, 2, 3…" com os mesmos países — quem perdeu volta pra "revanche" (gera follow).
- **Legenda**: pergunta direta — *"Comenta o país ANTES de assistir 👇"*.
- **Variações de tema**: times de futebol, estados do Brasil, signos, marcas de carro — é só trocar `teams` (para escudos de times, use cores + iniciais; evite logos registrados).
- **Capa**: o frame do gancho (todas as bandeiras com leques cheios) é o mais colorido.
- Poste a partida em que **o Brasil perde por 1 corda** também: indignação gera comentário.
