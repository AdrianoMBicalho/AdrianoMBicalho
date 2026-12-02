#!/usr/bin/env bash
# Gera um vídeo pronto pra postar.
#   ./make.sh                -> procura a partida mais dramática entre 300 seeds e renderiza
#   ./make.sh 229            -> renderiza a seed 229
#   ./make.sh 229 config.json
set -euo pipefail
cd "$(dirname "$0")"
CFG="${2:-}"
SEED="${1:-}"
if [ -z "$SEED" ]; then
  SEED=$(node -e "
    const SC=require('./engine.js'),fs=require('fs');
    const cfg='$CFG'?JSON.parse(fs.readFileSync('$CFG','utf8')):{};
    let best=null;
    for(let s=1;s<=300;s++){const r=SC.dramaScore(SC.simulate({...cfg,seed:s}));if(!best||r.score>best.score)best={...r,seed:s};}
    console.error('melhor partida:',JSON.stringify(best));console.log(best.seed);")
fi
mkdir -p out
node render.js "$SEED" "out/raw_$SEED.mp4" $CFG
python3 audio.py "out/raw_$SEED.events.json" "out/audio_$SEED.wav"
ffmpeg -y -v error -i "out/raw_$SEED.mp4" -i "out/audio_$SEED.wav" -c:v copy -c:a aac -b:a 192k -shortest "out/batalha_$SEED.mp4"
rm -f "out/raw_$SEED.mp4" "out/audio_$SEED.wav"
echo "pronto: out/batalha_$SEED.mp4"
