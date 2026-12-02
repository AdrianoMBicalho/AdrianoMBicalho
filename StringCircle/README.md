# ÚLTIMO FIO — gerador de vídeos de batalha de países (Reels / TikTok / Shorts)

Gerador de vídeos verticais 1080x1920 com uma batalha de física entre países.
Partiu da análise de um vídeo do gênero "simulação de bolinhas com países", mas
tem **identidade, regras visuais e trilha próprias**. Cada `seed` gera uma
partida diferente, então dá pra produzir vídeos ilimitados.

## Regras do jogo (todas visíveis na tela)

1. Cada país é uma esfera com bandeira, presa às paredes de uma **arena hexagonal**
   por fios de luz que saem de um **anel** em volta dela.
2. **Bateu na parede → ganha +3 fios** ancorados ali (aparece "+3").
3. **Encostou no fio de outro país → corta.** Sempre: o teste de corte usa
   exatamente o que é desenhado, e há uma verificação automática de que nenhum
   quadro tem bola encostada em fio sem cortar.
4. 0 fios = eliminado. O último vivo vence.

## Como ele se diferencia do vídeo de referência

| | Referência | Último Fio |
|---|---|---|
| Arena | Círculo com aro branco | Hexágono de vidro com moldura em degradê e pontos de luz nos cantos |
| Fundo | Azul-marinho chapado | Aurora em movimento que **assume a cor do país líder** + poeira estelar |
| Fios | Leques retos de cor sólida | Fios de luz em degradê saindo de um anel, âncoras brilhantes na parede |
| Bolas | Círculos chapados | Esferas com reflexo, brilho e coroa no líder |
| Placar | Grade 2x3 fixa | **Ranking ao vivo** que reordena sozinho conforme os fios mudam |
| Abertura | Começa direto | Gancho "QUAL PAÍS SOBREVIVE?" + contagem **3 · 2 · 1 · VALENDO!** com os fios crescendo |
| Final | Faixa "X WINS" | Tela de campeão com confete, bandeira gigante e CTA de comentário/seguir |
| Som | SFX secos com silêncios | Trilha contínua (pad + grave + marimba), com reverb, sem agudos |

## Gatilhos de retenção

- **0–2,6 s:** gancho com pedido de palpite nos comentários e contagem regressiva (antecipação).
- **Eliminações:** câmera lenta, zoom, tremor, onda hexagonal e um som que cresce **antes** do impacto.
- **No meio:** avisos de "VIRADA!", "POR UM FIO!" e "DUELO FINAL"; o ranking muda de posição ao vivo.
- **Tensão crescente:** a velocidade sobe com o tempo e o andamento da trilha acelera a cada eliminação.
- **Final:** "VOCÊ ACERTOU? COMENTA AÍ" + "Segue pra ver a próxima rodada".
- **Escolha da partida:** `search.js` simula centenas de seeds e dá nota de drama
  (duração ~40 s, viradas, duelo longo, eliminações espaçadas).

## Som

`audio.py` gera tudo por síntese a partir dos eventos da partida (sem samples, sem direito autoral):
base de acordes contínua (Lám–Fá–Dó–Sol) que abre conforme a tensão sobe, pulso grave,
notas de marimba macias nas batidas, "tic" abafado nos cortes, boom grave nas
eliminações, acorde maior na vitória. Reverb em tudo e filtro passa-baixa no master
(5,5 kHz): nada estridente.

## Como gerar

Requisitos: Node 18+, Playwright (Chromium), Python 3 com `numpy` e `scipy`, ffmpeg.

```bash
cd StringCircle
node search.js 300                     # ranking das partidas mais dramáticas
./make.sh                              # escolhe a melhor seed e renderiza
./make.sh 167                          # renderiza uma seed específica
./make.sh 167 config.exemplo.json      # com seus países, @, textos e cores
node snapshot.js 167 out/previa.png    # folha de quadros pra conferir rápido
```

Saída: `out/batalha_<seed>.mp4` (1080x1920, 30 fps, H.264 + AAC).

No `config.exemplo.json` dá pra mudar `handle`, título, gancho, CTA, os `teams`
(bandeiras: `brasil, argentina, portugal, japao, franca, italia, alemanha, espanha,
mexico, eua, inglaterra, ucrania, colombia, uruguai`) e a física (`sides` da arena,
`strings`, `wallGain`, `speed`). Depois de mudar, rode `search.js` de novo com o
mesmo config: as melhores seeds mudam.

Arquivos: `engine.js` (regras, física, desenho), `search.js` (nota de drama),
`render.js` (Chromium headless → ffmpeg), `audio.py` (trilha), `snapshot.js` (prévia), `make.sh`.

## Dicas de postagem

- **Série:** "Rodada 1, 2, 3…" com os mesmos países (quem perde volta pra revanche).
- **Legenda:** "Comenta o país ANTES de assistir 👇".
- **Temas:** times, estados, signos, marcas — é só trocar `teams` (sem logos registrados).
- **Capa:** o quadro da contagem (todos os fios em estrela) é o mais bonito.
