/*
 * 게임 규칙만 담은 파일. 화면/소리/저장은 전혀 모른다.
 * 브라우저에서는 window.Core, Node 테스트에서는 require()로 쓴다.
 *
 * 난이도를 바꾸고 싶으면 아래 CONFIG 숫자만 고치면 된다.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const CONFIG = {
    // 온도 게이지: 한 칸 오를 때 회복량 (1 = 가득)
    refill: 0.08,
    // 게이지를 유지하는 데 필요한 "초당 계단 수". min에서 시작해 max에 가까워진다.
    paceMin: 1.4,
    paceMax: 9,
    // 클수록 천천히 어려워진다. (계단 수 단위)
    paceGrowth: 600,
    // 방향이 꺾일 확률: 처음 -> 나중
    bendStart: 0.25,
    bendEnd: 0.45,
    bendFullAt: 60,
    // 같은 방향으로 이어지는 최대 칸 수
    maxRun: 7,
    // 배달지 간격: 첫 배달 25칸, 이후 5칸씩 늘어 최대 60칸
    firstOrder: 25,
    orderStep: 5,
    orderMax: 60,
    // 배달 팁(동전 개수): 기본 + 온도에 비례한 보너스
    tipBase: 2,
    tipHeat: 8,
    // 계단 위에 동전이 놓일 확률
    coinChance: 0.08,
    // 동전 1개의 표시 금액(원)
    coinValue: 100,
    lookAhead: 80,
  };

  const FOODS = ['jjajang', 'chicken', 'tteokbokki', 'gukbap', 'pizza'];

  // 시드 고정 난수(mulberry32). 같은 시드면 항상 같은 계단이 나온다.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function orderGap(n) {
    return Math.min(CONFIG.orderMax, CONFIG.firstOrder + CONFIG.orderStep * n);
  }

  function pace(steps) {
    const { paceMin, paceMax, paceGrowth } = CONFIG;
    return paceMin + (paceMax - paceMin) * (1 - Math.exp(-steps / paceGrowth));
  }

  /** 1초에 줄어드는 게이지 양 */
  function drainPerSecond(steps) {
    return pace(steps) * CONFIG.refill;
  }

  function createGame(seed) {
    const game = {
      seed,
      random: rng(seed),
      status: 'ready', // ready -> playing -> over
      reason: null, // 'fall' | 'cold'
      steps: 0,
      facing: 1, // 1 = 오른쪽, -1 = 왼쪽
      col: 0,
      gauge: 1,
      coins: 0,
      deliveries: 0,
      elapsed: 0,
      food: FOODS[Math.floor(rng(seed ^ 0x9e3779b9)() * FOODS.length)],
      // stairs[i] = { dir: 직전 칸에서 온 방향, col: 가로 칸, coin, door }
      stairs: [{ dir: 1, col: 0, coin: false, door: false }],
      run: 0,
      doorCount: 0,
      doorAt: CONFIG.firstOrder, // 생성 중 다음 배달지 위치
    };
    grow(game);
    return game;
  }

  function grow(game) {
    const { stairs, random } = game;
    while (stairs.length < game.steps + CONFIG.lookAhead) {
      const i = stairs.length;
      const prev = stairs[i - 1];
      let dir = prev.dir;
      if (i > 4) {
        // 처음 4칸은 항상 직진: 조작에 익숙해질 시간
        const t = Math.min(1, i / CONFIG.bendFullAt);
        const bend = CONFIG.bendStart + (CONFIG.bendEnd - CONFIG.bendStart) * t;
        if (random() < bend || game.run >= CONFIG.maxRun) dir = -dir;
      }
      game.run = dir === prev.dir ? game.run + 1 : 1;
      const door = i === game.doorAt;
      if (door) {
        game.doorCount += 1;
        game.doorAt = i + orderGap(game.doorCount);
      }
      const coin = random() < CONFIG.coinChance && !door && i > 4;
      stairs.push({ dir, col: prev.col + dir, coin, door });
    }
  }

  /** 다음 배달지까지 남은 칸 수 */
  function stepsToDoor(game) {
    for (let i = game.steps + 1; i < game.stairs.length; i++) {
      if (game.stairs[i].door) return i - game.steps;
    }
    return 0;
  }

  /** 다음 칸으로 가려면 눌러야 하는 버튼 */
  function correctAction(game) {
    return game.stairs[game.steps + 1].dir === game.facing ? 'climb' : 'turn';
  }

  /**
   * 버튼 입력. action: 'climb'(오르기) | 'turn'(방향 전환)
   * 일어난 일을 배열로 돌려준다. 화면과 소리는 이 배열만 보고 반응한다.
   */
  function act(game, action) {
    if (game.status === 'over') return [];
    if (action !== 'climb' && action !== 'turn') return [];
    const events = [];
    if (game.status === 'ready') {
      game.status = 'playing';
      events.push({ type: 'start' });
    }
    if (action === 'turn') game.facing = -game.facing;
    game.col += game.facing;

    const next = game.stairs[game.steps + 1];
    if (next.col !== game.col) {
      game.status = 'over';
      game.reason = 'fall';
      events.push({ type: 'fall', col: game.col, row: game.steps + 1 });
      return events;
    }

    game.steps += 1;
    game.gauge = Math.min(1, game.gauge + CONFIG.refill);
    events.push({ type: 'step', turned: action === 'turn' });

    if (next.coin) {
      next.coin = false;
      game.coins += 1;
      events.push({ type: 'coin' });
    }
    if (next.door) {
      const heat = game.gauge;
      const tip = CONFIG.tipBase + Math.round(CONFIG.tipHeat * heat);
      const delivered = game.food;
      game.coins += tip;
      game.deliveries += 1;
      game.gauge = 1;
      let pick = Math.floor(game.random() * (FOODS.length - 1));
      if (FOODS[pick] === delivered) pick = FOODS.length - 1;
      game.food = FOODS[pick];
      events.push({ type: 'delivery', tip, heat, food: delivered });
    }
    grow(game);
    return events;
  }

  /** 시간 경과. dt는 초 단위 */
  function tick(game, dt) {
    if (game.status !== 'playing') return [];
    game.elapsed += dt;
    game.gauge -= drainPerSecond(game.steps) * dt;
    if (game.gauge > 0) return [];
    game.gauge = 0;
    game.status = 'over';
    game.reason = 'cold';
    return [{ type: 'cold' }];
  }

  return {
    CONFIG, FOODS, createGame, act, tick, pace, drainPerSecond, orderGap, stepsToDoor, correctAction,
  };
});
