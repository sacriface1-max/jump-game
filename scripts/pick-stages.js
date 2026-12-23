/*
 * 배달 지도 60코스의 시드를 고른다. (개발용, 앱에는 들어가지 않음)
 * 후보 시드마다 실제로 코스를 만들어 보고, 갈림길이 가장 많고 함정이 깊은 것을 골라 js/core.js에 써 넣는다.
 * 규칙이나 장치 확률을 바꿨다면 다시 실행한다: node scripts/pick-stages.js
 */
const fs = require('node:fs');
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const file = path.join(__dirname, '../js/core.js');
const TRIES = 40;

function best(Core, stage) {
  let top = null;
  for (let i = 0; i < TRIES; i++) {
    const seed = (stage + 1) * 1000 + i;
    Core.STAGE_SEEDS[stage] = seed;
    const g = Core.createGame(0, { mode: 'stage', stage });
    let worst = 9;
    let sum = 0;
    while (g.status !== 'over') {
      if (g.node.row === 0) {
        const { ratio, depth } = Core.section(g).quality;
        const score = ratio + 0.12 * Math.min(depth, 4);
        worst = Math.min(worst, score);
        sum += score;
      }
      Core.act(g, Core.solve(g));
    }
    const score = worst + sum / g.goal;
    if (!top || score > top.score) top = { stage, seed, score };
  }
  return top;
}

if (isMainThread) {
  const jobs = 4;
  const seeds = [];
  let left = jobs;
  for (let j = 0; j < jobs; j++) {
    const w = new Worker(__filename, { workerData: { j, jobs } });
    w.on('message', (m) => { seeds[m.stage] = m.seed; });
    w.on('exit', () => {
      if (--left) return;
      const src = fs.readFileSync(file, 'utf8');
      const lines = [];
      for (let i = 0; i < seeds.length; i += 10) lines.push(`    ${seeds.slice(i, i + 10).join(', ')},`);
      fs.writeFileSync(file, src.replace(/const STAGE_SEEDS = \[[^\]]*\];/, `const STAGE_SEEDS = [\n${lines.join('\n')}\n  ];`));
      console.log(`코스 ${seeds.length}개의 시드를 골랐습니다.`);
    });
  }
} else {
  const Core = require(file);
  for (let s = workerData.j; s < Core.STAGES; s += workerData.jobs) parentPort.postMessage(best(Core, s));
}
