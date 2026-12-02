// Renderiza uma partida em MP4 1080x1920 30fps (vídeo mudo + events.json p/ o áudio).
// uso: node render.js <seed> <saida.mp4> [config.json]
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');

(async () => {
  const seed = +(process.argv[2] || 1);
  const out = process.argv[3] || `out/seed${seed}.mp4`;
  const cfg = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')) : {};
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const engine = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.setContent(`<html><body style="margin:0;background:#000"><canvas id=c width=1080 height=1920></canvas></body></html>`);
  await page.addScriptTag({ content: engine });
  await page.evaluate(async ([seed, cfg]) => {
    for (const w of [400, 500, 600, 700, 800, 900]) await document.fonts.load(`${w} 40px Inter`);
    window.G = new SC.Game(Object.assign({}, cfg, { seed }));
    window.ctx = document.getElementById('c').getContext('2d');
  }, [seed, cfg]);

  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

  let n = 0;
  for (;;) {
    const r = await page.evaluate(() => {
      G.draw(ctx);
      const url = document.getElementById('c').toDataURL('image/jpeg', 0.93);
      const done = G.done; G.stepFrame();
      return { url, done };
    });
    const buf = Buffer.from(r.url.split(',')[1], 'base64');
    if (!ff.stdin.write(buf)) await new Promise((res) => ff.stdin.once('drain', res));
    n++;
    if (n % 150 === 0) process.stdout.write(`  frame ${n}\n`);
    if (r.done) break;
  }
  ff.stdin.end();
  await new Promise((res) => ff.on('close', res));
  const events = await page.evaluate(() => ({ duration: G.t, teams: G.o.teams, events: G.events }));
  fs.writeFileSync(out.replace(/\.mp4$/, '.events.json'), JSON.stringify(events));
  await browser.close();
  console.log(`ok: ${out} (${n} frames, ${(n / 30).toFixed(1)}s)`);
})();
