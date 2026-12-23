const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../js/core.js');

/** 항상 정답만 누르는 봇. rate = 초당 누르는 횟수 */
function playBot(seed, rate, maxSteps) {
  const g = Core.createGame(seed);
  while (g.status !== 'over' && g.steps < maxSteps) {
    Core.act(g, Core.correctAction(g));
    Core.tick(g, 1 / rate);
  }
  return g;
}

test('같은 시드는 같은 계단을 만든다', () => {
  const a = Core.createGame(7).stairs.map((s) => s.col);
  const b = Core.createGame(7).stairs.map((s) => s.col);
  const c = Core.createGame(8).stairs.map((s) => s.col);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('계단은 항상 옆으로 한 칸씩 이어지고 직진 제한을 넘지 않는다', () => {
  for (let seed = 0; seed < 50; seed++) {
    const g = playBot(seed, 20, 1500);
    let run = 0;
    for (let i = 1; i < g.stairs.length; i++) {
      const s = g.stairs[i];
      assert.equal(Math.abs(s.col - g.stairs[i - 1].col), 1);
      assert.equal(s.col - g.stairs[i - 1].col, s.dir);
      run = i > 1 && s.dir === g.stairs[i - 1].dir ? run + 1 : 1;
      assert.ok(run <= Core.CONFIG.maxRun + 1, `run ${run}`);
    }
  }
});

test('첫 4칸은 직진이다', () => {
  for (let seed = 0; seed < 30; seed++) {
    assert.deepEqual(Core.createGame(seed).stairs.slice(1, 5).map((s) => s.dir), [1, 1, 1, 1]);
  }
});

test('틀린 버튼을 누르면 떨어지고 점수는 오르지 않는다', () => {
  const g = Core.createGame(1);
  const events = Core.act(g, 'turn');
  assert.equal(g.status, 'over');
  assert.equal(g.reason, 'fall');
  assert.equal(g.steps, 0);
  assert.equal(events.at(-1).type, 'fall');
  assert.deepEqual(Core.act(g, 'climb'), []);
});

test('시작 전에는 게이지가 줄지 않고, 시작 후 멈춰 있으면 음식이 식는다', () => {
  const g = Core.createGame(1);
  Core.tick(g, 100);
  assert.equal(g.gauge, 1);
  assert.equal(g.status, 'ready');
  Core.act(g, 'climb');
  const events = Core.tick(g, 100);
  assert.equal(events[0].type, 'cold');
  assert.equal(g.reason, 'cold');
});

test('배달지에 도착하면 게이지가 가득 차고 온도에 따라 팁이 달라진다', () => {
  const tipAt = (gauge) => {
    const g = Core.createGame(3);
    while (g.steps < Core.CONFIG.firstOrder - 1) Core.act(g, Core.correctAction(g));
    assert.equal(Core.stepsToDoor(g), 1);
    g.gauge = gauge;
    const before = g.food;
    const e = Core.act(g, Core.correctAction(g)).find((x) => x.type === 'delivery');
    assert.equal(g.gauge, 1);
    assert.equal(g.deliveries, 1);
    assert.notEqual(g.food, before);
    return e.tip;
  };
  assert.ok(tipAt(0.9) > tipAt(0.1));
});

test('배달지 간격은 25칸에서 시작해 60칸까지 늘어난다', () => {
  const g = playBot(5, 20, 700);
  const doors = g.stairs.map((s, i) => (s.door ? i : 0)).filter(Boolean);
  const gaps = doors.map((d, i) => d - (doors[i - 1] || 0));
  assert.equal(gaps[0], 25);
  assert.equal(gaps[1], 30);
  assert.equal(Math.max(...gaps), 60);
});

test('난이도는 계속 올라가되 상한을 넘지 않는다', () => {
  let prev = 0;
  for (let s = 0; s <= 5000; s += 50) {
    const p = Core.pace(s);
    assert.ok(p > prev && p < Core.CONFIG.paceMax);
    prev = p;
  }
});

test('빠른 봇은 느린 봇보다 높이 올라간다', () => {
  const avg = (rate) => {
    let sum = 0;
    for (let seed = 0; seed < 20; seed++) sum += playBot(seed, rate, 3000).steps;
    return sum / 20;
  };
  const [slow, mid, fast] = [avg(2), avg(4), avg(12)];
  assert.ok(slow < mid && mid < fast);
  assert.equal(fast, 3000);
});
