const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../js/core.js');

const { CONFIG } = Core;
const START = { row: 0, col: 3, key: 0, sw: 0 };

/** 글자로 그린 구간을 만든다. 맨 아래 줄이 출발(S), 맨 위 줄이 배달지(D) */
function draw(...lines) {
  const type = { S: 'start', o: 'plain', k: 'plain', '~': 'ice', '^': 'spring', '/': 'switch', R: 'red', B: 'blue', '#': 'gate', D: 'door' };
  const rows = lines.reverse().map((line) => [...line].map((ch) => (type[ch] ? { type: type[ch], ...(ch === 'k' && { key: true }) } : null)));
  return {
    rows, length: rows.length - 1, base: 0, startCol: 3, endCol: rows.at(-1).findIndex(Boolean), memo: new Map(), limit: 20, n: 0,
  };
}
function gameOn(section) {
  const g = Core.createGame(1);
  g.sections[0] = section;
  g.sections.length = 1;
  return g;
}
const types = (events) => events.map((e) => e.type);

test('같은 시드는 같은 길을 만든다', () => {
  const shape = (seed) => JSON.stringify(Core.createGame(seed).sections.map((s) => s.rows));
  assert.equal(shape(7), shape(7));
  assert.notEqual(shape(7), shape(8));
});

test('정답만 고르면 한 번도 막히지 않고 끝없이 오른다', () => {
  for (let seed = 0; seed < 25; seed++) {
    const g = Core.createGame(seed);
    while (g.top < 400) {
      const dir = Core.solve(g);
      assert.notEqual(dir, 0, `seed ${seed}, ${g.top}층: 길이 없음`);
      Core.act(g, dir);
      assert.equal(g.status, 'playing');
    }
    assert.equal(g.rewinds, 0);
  }
});

test('구간끼리 이어지고, 발판은 뛰어서 닿는 자리에만 있다', () => {
  for (let seed = 0; seed < 10; seed++) {
    const g = Core.createGame(seed);
    for (let i = 0; i < 25; i++) {
      const s = Core.section(g);
      assert.equal(s.rows[0][s.startCol].type, 'start');
      assert.equal(s.rows[s.length][s.endCol].type, 'door');
      s.rows.forEach((row, r) => row.forEach((cell, c) => {
        if (cell) assert.equal((c + r) % 2, s.startCol % 2);
      }));
      const [end, next] = [s.endCol, g.sections[g.at + 1]];
      assert.equal(next.startCol, end);
      assert.equal(next.base, s.base + s.length);
      while (Core.section(g) === s) Core.act(g, Core.solve(g));
    }
  }
});

test('갈림길 비율: 익숙해진 뒤에는 평균 70% 이상의 층에서 고민해야 한다', () => {
  let ratio = 0;
  let depth = 0;
  let count = 0;
  for (let seed = 0; seed < 15; seed++) {
    const g = Core.createGame(seed);
    while (g.at < 24) {
      const s = Core.section(g);
      const q = Core.inspect(s);
      assert.ok(q.ratio >= 0.25, `구간 ${s.n}: ${q.ratio}`);
      if (s.n >= 9) {
        ratio += q.ratio;
        depth += q.depth;
        count += 1;
      }
      while (Core.section(g) === s) Core.act(g, Core.solve(g));
    }
  }
  assert.ok(ratio / count >= 0.7, `평균 ${ratio / count}`);
  assert.ok(depth / count >= 2.5, `함정 깊이 ${depth / count}`);
});

test('아무렇게나 누르면 오래 못 간다', () => {
  let sum = 0;
  for (let seed = 0; seed < 60; seed++) {
    const g = Core.createGame(seed);
    let x = seed + 1;
    while (g.status !== 'over') {
      x = (x * 16807) % 2147483647;
      Core.act(g, x % 2 ? 1 : -1);
      Core.tick(g, 0.8);
    }
    sum += g.top;
  }
  assert.ok(sum / 60 < 12, `평균 ${sum / 60}층`);
});

test('빈 곳으로 뛰면 떨어지고, 끝난 뒤 입력은 무시한다', () => {
  const g = gameOn(draw('  D    ', ' o     ', '  o    ', '   S   '));
  const events = Core.act(g, 1);
  assert.equal(events.at(-1).type, 'fall');
  assert.equal(g.reason, 'fall');
  assert.equal(g.top, 0);
  assert.deepEqual(Core.act(g, -1), []);
});

test('얼음은 가던 방향으로 한 층 더 보내고, 그 끝이 비면 떨어진다', () => {
  const s = draw(' D     ', '  o    ', ' o     ', '  ~ ~  ', '   S   ');
  const left = Core.leap(s, START, -1);
  assert.equal(left.fate, 'ok');
  assert.deepEqual([left.node.row, left.node.col], [2, 1]);
  assert.equal(Core.leap(s, START, 1).fate, 'fall');
});

test('용수철은 같은 칸 두 층 위로 보낸다', () => {
  const r = Core.leap(draw('   D   ', '  o    ', '   o   ', '  ^    ', '   S   '), START, -1);
  assert.deepEqual([r.node.row, r.node.col], [3, 2]);
});

test('열쇠 없이 자물쇠 층에 닿으면 막히고, 열쇠가 있으면 하나 쓰고 지나간다', () => {
  const map = ['   D   ', '    #  ', '   o   ', '  k o  ', '   S   '];
  const g = gameOn(draw(...map));
  Core.act(g, 1);
  const last = Core.act(g, -1).at(-1);
  assert.equal(last.type, 'stuck');
  assert.equal(last.locked, true);

  const h = gameOn(draw(...map));
  assert.ok(types(Core.act(h, -1)).includes('key'));
  Core.act(h, 1);
  assert.equal(h.node.key, 1);
  assert.ok(types(Core.act(h, 1)).includes('unlock'));
  assert.equal(h.node.key, 0);
});

test('스위치를 밟으면 빨강과 파랑이 서로 바뀐다', () => {
  const s = draw('   D   ', '  R B  ', '   o   ', '  / o  ', '   S   ');
  const via = (dir) => Core.leap(s, Core.leap(s, START, dir).node, -dir).node;
  assert.equal(Core.leap(s, via(1), -1).fate, 'ok'); // 스위치를 안 밟음: 빨강이 단단
  assert.equal(Core.leap(s, via(1), 1).fate, 'fall');
  assert.equal(Core.leap(s, via(-1), -1).fate, 'fall'); // 밟음: 파랑이 단단
  assert.equal(Core.leap(s, via(-1), 1).fate, 'ok');
});

test('막다른 길에 갇히면 잘못 고른 갈림길로 돌아가고 온도를 잃는다', () => {
  // 오른쪽은 두 번 더 갈 수 있지만 결국 막힌다
  const g = gameOn(draw('D      ', ' o     ', 'o      ', ' o   o ', '  o o  ', '   S   '));
  Core.act(g, 1);
  const last = Core.act(g, 1);
  assert.equal(last.at(-1).type, 'stuck');
  assert.deepEqual(Core.act(g, -1), []);
  const back = Core.tick(g, CONFIG.stuckPause + 0.01);
  assert.equal(back[0].type, 'rewind');
  assert.deepEqual([g.node.row, g.node.col], [0, 3]);
  assert.ok(Math.abs(g.gauge - (1 - CONFIG.rewindCost)) < 1e-9);
  assert.equal(Core.solve(g), -1);
});

test('시작 전과 새 장치 설명 중에는 시간이 멈추고, 그 외에는 음식이 식는다', () => {
  const g = Core.createGame(1);
  Core.tick(g, 100);
  assert.equal(g.gauge, 1);
  while (!Core.section(g).intro) Core.act(g, Core.solve(g));
  Core.tick(g, 100);
  assert.equal(g.gauge, 1);
  Core.act(g, Core.solve(g));
  assert.equal(Core.tick(g, 100)[0].type, 'cold');
  assert.equal(g.reason, 'cold');
});

test('배달하면 온도가 가득 차고, 뜨거울수록 팁이 크다', () => {
  const tipAt = (gauge) => {
    const g = Core.createGame(3);
    while (Core.floorsToDoor(g) > 1) Core.act(g, Core.solve(g));
    g.gauge = gauge;
    const before = g.food;
    const e = Core.act(g, Core.solve(g)).find((x) => x.type === 'delivery');
    assert.equal(g.gauge, 1);
    assert.equal(g.deliveries, 1);
    assert.notEqual(g.food, before);
    return e.tip;
  };
  assert.ok(tipAt(0.9) > tipAt(0.1));
});
