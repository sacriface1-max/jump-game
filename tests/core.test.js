const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../js/core.js');

const { CONFIG, STAGES } = Core;
const START = { row: 0, col: 3, key: 0, sw: 0, p: 0 };

/** 글자로 그린 구간을 만든다. 맨 아래 줄이 출발(S), 맨 위 줄이 배달지(D) */
function draw(...lines) {
  const type = { S: 'start', o: 'plain', k: 'plain', '~': 'ice', '^': 'spring', '/': 'switch', R: 'red', B: 'blue', '#': 'gate', D: 'door', '<': 'beltL', '>': 'beltR', a: 'sigA', b: 'sigB' };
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

/** 정답만 눌러 끝까지 간다 */
function clear(stage, opt = {}) {
  const g = Core.createGame(0, { mode: 'stage', stage, ...opt });
  for (let i = 0; i < 500 && g.status !== 'over'; i++) Core.act(g, Core.solve(g));
  return g;
}

test('지도 60코스는 모두 풀리고, 별 3개를 받을 수 있고, 매번 같은 길이다', () => {
  for (let stage = 0; stage < STAGES; stage++) {
    const g = clear(stage);
    assert.equal(g.reason, 'clear', `${stage}`);
    assert.equal(g.deliveries, Core.stageOrders(stage));
    assert.deepEqual(Core.goals(g), [true, true, true]);
    const again = Core.createGame(99, { mode: 'stage', stage });
    assert.deepEqual(again.sections[0].rows.map((r) => r.map((c) => c && c.type)), g.sections[0].rows.map((r) => r.map((c) => c && c.type)));
  }
});

test('지도 코스마다 정해진 장치가 정답이나 함정 길에 실제로 쓰인다', () => {
  const need = { ice: ['ice'], key: ['gate'], switch: ['switch'], spring: ['spring'], belt: ['beltL', 'beltR'], warp: ['warp'], signal: ['sigA', 'sigB'] };
  const met = new Set();
  let ratio = 0;
  let count = 0;
  for (let stage = 0; stage < STAGES; stage++) {
    for (const sec of clear(stage).sections) {
      const q = Core.inspect(sec);
      for (const d of sec.devices) assert.ok(need[d].some((t) => q.used.has(t)), `코스 ${stage}: ${d} 안 쓰임`);
      if (sec.intro) met.add(sec.intro);
      if (stage >= 10) {
        ratio += q.ratio;
        count += 1;
      }
    }
  }
  assert.equal(met.size, 7);
  assert.ok(ratio / count > 0.75, `갈림길 비율 ${ratio / count}`);
});

test('컨베이어는 온 방향과 상관없이 화살표 쪽으로 보낸다', () => {
  const s = draw('   D   ', '  o    ', ' o     ', '  < <  ', '   S   ');
  assert.deepEqual([Core.leap(s, START, -1).node.row, Core.leap(s, START, -1).node.col], [2, 1]);
  assert.equal(Core.leap(s, START, 1).fate, 'fall');
});

test('포털은 짝이 되는 위쪽 고리로 보낸다', () => {
  const s = draw('   D   ', '    o  ', '   o   ', '  o    ', '   S   ');
  s.rows[1][2] = { type: 'warp', pair: 0, to: { row: 3, col: 4 } };
  s.rows[3][4] = { type: 'exit', pair: 0 };
  const r = Core.leap(s, START, -1);
  assert.equal(r.fate, 'ok');
  assert.deepEqual([r.node.row, r.node.col], [3, 4]);
});

test('신호등 발판은 뛸 때마다 켜지고 꺼진다', () => {
  const s = draw('   D   ', '  a b  ', ' a b   ', '  a b  ', '   S   ');
  assert.equal(Core.leap(s, START, -1).fate, 'ok'); // 처음에는 a가 켜져 있다
  assert.equal(Core.leap(s, START, 1).fate, 'fall');
  const one = Core.leap(s, START, -1).node;
  assert.equal(Core.leap(s, one, -1).fate, 'fall'); // 한 번 뛰면 b가 켜진다
  const two = Core.leap(s, one, 1);
  assert.equal(two.fate, 'ok');
  assert.equal(Core.leap(s, two.node, -1).fate, 'ok');
});

test('특별 주문: 고르기 전에는 시간이 멈추고, 고른 조건대로 시간과 팁이 바뀐다', () => {
  const upToOffer = () => {
    const g = Core.createGame(5);
    while (!g.offer) Core.act(g, Core.solve(g));
    return g;
  };
  const finish = (g) => {
    const at = g.at;
    while (g.at === at) Core.act(g, Core.solve(g));
    return g;
  };
  const plain = upToOffer();
  Core.tick(plain, 50);
  assert.equal(plain.gauge, 1);
  const limit = Core.section(plain).limit;
  assert.deepEqual(Core.act(plain, -1), [{ type: 'order', order: null }]);
  const base = plain.coins;
  finish(plain);

  const rush = upToOffer();
  rush.offer = 'rush';
  Core.act(rush, 1);
  assert.ok(Math.abs(Core.section(rush).limit - limit * 0.65) < 1e-9);
  finish(rush);
  assert.equal(rush.coins - base, (plain.coins - base - 10) + 20); // 온도 100% 팁 10개 -> 20개
  assert.equal(rush.specials, 1);

  const vip = upToOffer();
  vip.offer = 'vip';
  Core.act(vip, 1);
  vip.slips = 1; // 한 번 막힌 상태
  finish(vip);
  assert.equal(vip.specials, 0);
});

test('같은 날의 오늘의 배달은 어떤 주문을 골라도 길이 같다', () => {
  const route = (pick) => {
    const g = Core.createGame(20261223, { mode: 'daily' });
    while (g.at < 16) Core.act(g, g.offer ? pick : Core.solve(g));
    return JSON.stringify(g.sections.map((s) => s.rows.map((r) => r.map((c) => c && c.type))));
  };
  assert.equal(route(-1), route(1));
});

test('캐릭터 능력: 고양이는 한 번 살아나고, 산신령은 덜 잃고, 이모는 천천히 식는다', () => {
  const cat = gameOn(draw('  D    ', ' o     ', '  o    ', '   S   '));
  cat.lives = 1;
  assert.equal(Core.act(cat, 1).at(-1).type, 'saved');
  assert.equal(cat.status, 'playing');
  assert.equal(cat.node.row, 0);
  assert.equal(Core.act(cat, 1).at(-1).type, 'fall');

  const spirit = gameOn(draw('D      ', ' o     ', 'o      ', ' o   o ', '  o o  ', '   S   '));
  spirit.perk = { slip: 0.5 };
  Core.act(spirit, 1);
  Core.act(spirit, 1);
  Core.tick(spirit, CONFIG.stuckPause + 0.01);
  assert.ok(Math.abs(spirit.gauge - (1 - CONFIG.rewindCost / 2)) < 1e-9);

  const cooled = (perk) => {
    const g = Core.createGame(1, { perk });
    Core.act(g, Core.solve(g));
    Core.tick(g, 5);
    return 1 - g.gauge;
  };
  assert.ok(Math.abs(cooled({ cool: 0.88 }) / cooled({}) - 0.88) < 1e-9);
});

test('준비물: 지도는 맞는 길만 알려 주고, 보온팩은 식었을 때만 쓸 수 있다', () => {
  const g = Core.createGame(4);
  assert.deepEqual(Core.useItem(g, 'hint'), []); // 시작 전에는 못 쓴다
  Core.act(g, Core.solve(g));
  assert.equal(Core.useItem(g, 'hint')[0].type, 'hint');
  assert.deepEqual(Core.useItem(g, 'hint'), []); // 겹쳐 쓰기 방지
  const path = Core.hintPath(g);
  assert.equal(path.length, CONFIG.hintSteps);
  for (const step of path) {
    const land = Core.act(g, step.dir).find((e) => e.type === 'land');
    assert.deepEqual([land.row, land.col], [step.row, step.col]);
  }
  assert.equal(g.hint, 0);
  assert.deepEqual(Core.useItem(g, 'pack'), []);
  g.gauge = 0.3;
  Core.useItem(g, 'pack');
  assert.ok(Math.abs(g.gauge - 0.7) < 1e-9);
});
