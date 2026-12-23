const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../js/core.js');
const Content = require('../js/content.js');

const run = (extra) => ({
  mode: 'endless', stage: 0, coins: 0, deliveries: 0, top: 0, specials: 0, heats: [], bestClean: 0, foods: [], ...extra,
});
const NONE = [false, false, false];

test('예전 버전 저장은 이어받고, 이상한 값은 버린다', () => {
  const old = Content.load({ bestFloor: 33, coins: 62, owned: ['rider', 'cat'], pick: 'cat', plays: 4, muted: true });
  assert.deepEqual([old.bestFloor, old.coins, old.pick, old.muted], [33, 62, 'cat', true]);
  assert.deepEqual(old.items, { hint: 2, pack: 2 });
  for (const bad of [null, 5, 'x', [], { coins: -3, bestFloor: 'NaN', owned: ['hacker'], pick: 'hacker', stars: [99, 'a'], stats: 3, daily: [], done: [1] }]) {
    const s = Content.load(bad);
    assert.equal(s.coins, 0);
    assert.deepEqual(s.owned, ['rider']);
    assert.equal(s.pick, 'rider');
    assert.ok(s.stars.every((m) => m >= 0 && m <= 7));
    assert.deepEqual(Content.load(JSON.parse(JSON.stringify(s))), s);
  }
});

test('별은 여러 판에 걸쳐 모이고, 보상은 별마다 한 번만 준다', () => {
  const save = Content.load({});
  const g = run({ mode: 'stage', stage: 2 });
  assert.equal(Content.record(save, g, [true, false, true]).stars, 2);
  assert.equal(Content.record(save, g, [true, true, false]).stars, 1);
  assert.equal(Content.record(save, g, [true, true, true]).stars, 0);
  assert.equal(save.coins, 3 * Content.STAR_REWARD);
  assert.equal(Content.progress(save).stars, 3);
  assert.ok(Content.unlocked(save, 3));
  assert.ok(!Content.unlocked(save, 5));
});

test('오늘의 배달: 하루 한 번만 보상하고, 이어서 하면 늘고, 하루 빠지면 처음부터', () => {
  const save = Content.load({});
  const g = run({ mode: 'daily', deliveries: 5, top: 40 });
  assert.equal(Content.record(save, g, NONE, '20261230').daily, 15);
  assert.equal(Content.record(save, g, NONE, '20261230').daily, 0);
  assert.equal(Content.record(save, g, NONE, '20261231').daily, 20);
  assert.equal(Content.record(save, g, NONE, '20270101').daily, 25); // 해가 바뀌어도 이어진다
  assert.equal(save.daily.streak, 3);
  assert.equal(Content.record(save, g, NONE, '20270103').daily, 15);
  assert.equal(save.daily.streak, 1);
  assert.equal(save.daily.bestStreak, 3);
  assert.equal(save.bestFloor, 0); // 무한 배달 기록과 섞이지 않는다
  assert.equal(Content.record(save, run({ mode: 'daily', deliveries: 4 }), NONE, '20270104').daily, 0);
});

test('도전 과제는 달성한 만큼만, 한 번씩만 보상한다', () => {
  const save = Content.load({ bestFloor: 70 });
  const fresh = Content.settle(save);
  assert.deepEqual(fresh.map((q) => q.id), ['best-25', 'best-63']);
  assert.equal(save.coins, 30);
  assert.deepEqual(Content.settle(save), []);
});

test('도전 과제와 목록이 게임 안에서 달성 가능한 값이다', () => {
  const max = { stars: Core.STAGES * 3, menu: Core.FOODS.length, staff: Content.CHARACTERS.length };
  for (const q of Content.GOALS) if (max[q.stat]) assert.ok(q.goal <= max[q.stat], q.id);
  assert.equal(new Set(Content.GOALS.map((q) => q.id)).size, Content.GOALS.length);
  assert.deepEqual(Object.keys(Content.ORDERS), Object.keys(Core.ORDERS));
  assert.deepEqual(Object.keys(Content.DEVICES).sort(), Object.keys(Core.CONFIG.unlock).sort());
});
