// Gera uma folha com quadros de uma partida (pra conferir o visual rápido).
// uso: node snapshot.js <seed> <saida.png> [tempos separados por vírgula]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const seed = +(process.argv[2] || 1), out = process.argv[3] || 'out/snap.png';
  const times = (process.argv[4] || '0.5,1.8,3.0,6,12,20,30,999').split(',').map(Number);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.setContent('<body style="margin:0"><canvas id=c width=1080 height=1920></canvas><canvas id=s></canvas></body>');
  await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8') });
  const url = await p.evaluate(async ([seed, times]) => {
    for (const w of [500, 600, 700, 800, 900]) await document.fonts.load(`${w} 40px Inter`);
    const G = new SC.Game({ seed }), c = document.getElementById('c'), ctx = c.getContext('2d');
    const s = document.getElementById('s'), cols = 4, rows = Math.ceil(times.length / cols), sw = 360, sh = 640;
    s.width = cols * sw; s.height = rows * sh; const sc = s.getContext('2d');
    let i = 0;
    while (i < times.length) {
      if (G.t >= times[i] || G.done) { G.draw(ctx); sc.drawImage(c, (i % cols) * sw, Math.floor(i / cols) * sh, sw, sh); i++; continue; }
      G.stepFrame();
    }
    return s.toDataURL('image/png');
  }, [seed, times]);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); await b.close(); console.log('ok', out);
})();
