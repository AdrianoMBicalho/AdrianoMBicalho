// Testa muitas seeds e mostra as partidas mais dramáticas.
// uso: node search.js [quantas=300] [config.json]
const SC = require('./engine.js');
const fs = require('fs');
const N = +(process.argv[2] || 300);
const cfg = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : {};
const res = [];
for (let seed = 1; seed <= N; seed++) {
  const g = SC.simulate(Object.assign({}, cfg, { seed }));
  res.push(Object.assign({ seed }, SC.dramaScore(g)));
}
res.sort((a, b) => b.score - a.score);
console.table(res.slice(0, 12));
const durs = res.map(r => r.dur).filter(Boolean).sort((a,b)=>a-b);
console.log('duração mediana:', durs[durs.length>>1], 's | sem vencedor:', res.filter(r=>r.score<-1e8).length);
