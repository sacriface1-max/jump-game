/*
 * 게임에 들어가는 목록과 문구: 캐릭터 능력, 준비물, 특별 주문, 장치 설명, 도전 과제.
 * 가격이나 보상, 문구를 바꾸고 싶으면 이 파일만 고치면 된다. 금액은 동전 개수다(1개 = 100원).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Content = api;
})(typeof self !== 'undefined' ? self : this, function () {
  // perk 값의 뜻은 core.js의 createGame 설명 참고
  const CHARACTERS = [
    { id: 'rider', name: '신입 배달원', price: 0, perk: {}, text: '특별한 능력은 없습니다' },
    { id: 'auntie', name: '쟁반 이모', price: 100, perk: { cool: 0.88 }, text: '음식이 12% 천천히 식습니다' },
    { id: 'penguin', name: '펭귄 알바', price: 180, perk: { coin: 2 }, text: '길에서 줍는 동전이 2배입니다' },
    { id: 'cat', name: '골목 고양이', price: 300, perk: { lives: 1 }, text: '판마다 한 번 떨어져도 살아납니다' },
    { id: 'ninja', name: '야식 닌자', price: 450, perk: { order: 1.5 }, text: '특별 주문 팁이 1.5배입니다' },
    { id: 'robot', name: '배달 로봇', price: 600, perk: { hint: 1 }, text: '판마다 지도 1장이 공짜입니다' },
    { id: 'spirit', name: '뒷산 산신령', price: 1000, perk: { slip: 0.5 }, text: '막혔을 때 온도를 절반만 잃습니다' },
    { id: 'astro', name: '우주 배달원', price: 1500, perk: { pack: 1, cool: 0.92 }, text: '판마다 보온팩 1개가 공짜이고, 8% 천천히 식습니다' },
  ];

  const ITEMS = {
    hint: { name: '지도', price: 15, text: '맞는 길을 3칸 앞까지 알려 줍니다' },
    pack: { name: '보온팩', price: 10, text: '음식 온도를 40% 올립니다' },
  };

  const ORDERS = {
    rush: { name: '급한 주문', text: '시간 35% 짧음', reward: '팁 2배' },
    soup: { name: '국물 주문', text: '막히면 온도 절반', reward: '팁 2배' },
    fog: { name: '안개 주문', text: '3층 앞까지만 보임', reward: '팁 2배' },
    vip: { name: '단골 주문', text: '막히면 팁 없음', reward: '팁 3배' },
  };

  // tip: 처음 만났을 때 한 줄, text: 장치 설명 화면
  const DEVICES = {
    ice: { name: '얼음', tip: '얼음: 가던 쪽으로 한 층 더 갑니다', text: '밟으면 가던 쪽으로 한 층 더 미끄러집니다.' },
    key: { name: '열쇠와 자물쇠', tip: '자물쇠: 열쇠를 먼저 주우세요', text: '열쇠 하나로 자물쇠 하나를 엽니다. 열쇠 없이는 막힙니다.' },
    switch: { name: '스위치', tip: '스위치: 빨강과 파랑이 바뀝니다', text: '밟을 때마다 단단한 색이 빨강과 파랑으로 바뀝니다. 점선은 밟을 수 없습니다.' },
    spring: { name: '용수철', tip: '용수철: 곧장 두 층 위로 갑니다', text: '밟으면 같은 칸에서 두 층 위로 튀어 오릅니다.' },
    belt: { name: '컨베이어', tip: '컨베이어: 화살표 쪽으로 한 층 더 갑니다', text: '어느 쪽에서 왔든 화살표 쪽으로 한 층 더 올라갑니다.' },
    warp: { name: '포털', tip: '포털: 같은 색 고리로 나옵니다', text: '소용돌이를 밟으면 위쪽에 있는 같은 색 고리로 나옵니다.' },
    signal: { name: '신호등', tip: '신호등: 뛸 때마다 켜지고 꺼집니다', text: '한 번 뛸 때마다 켜진 발판과 꺼진 발판이 서로 바뀝니다. 몇 번 뒤에 밟을지 세어 보세요.' },
  };

  // 통계(save.stats) 이름과 목표. 달성하면 자동으로 보상을 준다.
  const tiers = (stat, name, list) => list.map(([goal, reward]) => ({
    id: `${stat}-${goal}`, stat, goal, reward, name: name.replace('N', goal.toLocaleString('ko-KR')),
  }));
  const GOALS = [
    ...tiers('stars', '배달 지도에서 별 N개', [[10, 10], [30, 20], [60, 30], [100, 50], [140, 80], [180, 150]]),
    ...tiers('best', '무한 배달에서 N층 도착', [[25, 10], [63, 20], [100, 40], [150, 70], [225, 120]]),
    ...tiers('deliveries', '배달 N건', [[10, 5], [50, 15], [200, 40], [500, 80], [1000, 150]]),
    ...tiers('floors', '모두 합쳐 N층 오르기', [[300, 10], [1500, 30], [5000, 80]]),
    ...tiers('clean', '막힘 없이 N건 연속 배달', [[5, 10], [10, 30], [15, 60]]),
    ...tiers('hot', '온도 90% 이상으로 N건 배달', [[5, 5], [30, 20], [100, 60]]),
    ...tiers('specials', '특별 주문 N건 성공', [[1, 5], [10, 25], [50, 80]]),
    ...tiers('menu', '서로 다른 메뉴 N가지 배달', [[5, 5], [10, 15]]),
    ...tiers('staff', '캐릭터 N명 모으기', [[3, 10], [8, 100]]),
    ...tiers('streak', '오늘의 배달 N일 연속', [[3, 15], [7, 40], [30, 150]]),
  ];

  // 오늘의 배달: 하루에 한 번, 목표 건수를 채우면 보상
  const DAILY = { goal: 5, reward: 15, bonus: 5, bonusMax: 7 };
  const STAR_REWARD = 3; // 지도에서 처음 받는 별 1개마다

  /** 도전 과제에 쓰는 값들을 저장된 기록에서 계산한다 */
  function progress(save) {
    const count = (mask) => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
    const { stats } = save;
    return {
      stars: save.stars.reduce((sum, m) => sum + count(m || 0), 0),
      best: save.bestFloor,
      deliveries: stats.deliveries,
      floors: stats.floors,
      clean: stats.clean,
      hot: stats.hot,
      specials: stats.specials,
      menu: save.menu.length,
      staff: save.owned.length,
      streak: save.daily.bestStreak,
    };
  }

  /** 새로 달성한 도전 과제를 찾아 save에 반영하고 돌려준다 */
  function settle(save) {
    const now = progress(save);
    const fresh = GOALS.filter((q) => now[q.stat] >= q.goal && !save.done.includes(q.id));
    for (const q of fresh) {
      save.done.push(q.id);
      save.coins += q.reward;
    }
    return fresh;
  }

  /** 한 판의 결과를 save에 더한다. 화면에 보여 줄 내용을 돌려준다. */
  function record(save, game, goals, today) {
    const out = { record: false, stars: 0, starCoins: 0, daily: 0 };
    const { stats } = save;
    save.coins += game.coins;
    stats.deliveries += game.deliveries;
    stats.floors += game.top;
    stats.specials += game.specials;
    stats.hot += game.heats.filter((h) => h >= 0.9).length;
    stats.clean = Math.max(stats.clean, game.bestClean);
    save.menu = [...new Set([...save.menu, ...game.foods])];
    if (game.mode === 'stage') {
      const mask = goals.reduce((m, ok, i) => m | (ok ? 1 << i : 0), 0);
      const old = save.stars[game.stage] || 0;
      const added = mask & ~old;
      out.stars = (added & 1) + ((added >> 1) & 1) + ((added >> 2) & 1);
      out.starCoins = out.stars * STAR_REWARD;
      save.coins += out.starCoins;
      save.stars[game.stage] = old | mask;
    } else if (game.mode === 'daily') {
      const d = save.daily;
      if (d.date !== today) Object.assign(d, { date: today, best: 0, done: false });
      out.record = game.top > d.best;
      d.best = Math.max(d.best, game.top);
      if (!d.done && game.deliveries >= DAILY.goal) {
        d.done = true;
        d.streak = d.last && dayGap(d.last, today) === 1 ? d.streak + 1 : 1;
        d.last = today;
        d.bestStreak = Math.max(d.bestStreak, d.streak);
        out.daily = DAILY.reward + DAILY.bonus * (Math.min(d.streak, DAILY.bonusMax) - 1);
        save.coins += out.daily;
      }
    } else {
      out.record = game.top > save.bestFloor;
      save.bestFloor = Math.max(save.bestFloor, game.top);
    }
    return out;
  }

  /** 'YYYYMMDD' 두 날짜의 차이(일) */
  function dayGap(a, b) {
    const at = (t) => Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8));
    return Math.round((at(b) - at(a)) / 86400000);
  }

  /** 기기 시간 기준 오늘 날짜 'YYYYMMDD' */
  function dayOf(date) {
    const two = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`;
  }

  /** 저장된 값을 읽어 온다. 예전 버전 기록은 이어받고, 이상한 값은 버린다. */
  function load(old) {
    const num = (v, d = 0) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
    const o = old && typeof old === 'object' ? old : {};
    const part = (v) => (v && typeof v === 'object' ? v : {});
    const list = (v, ok) => (Array.isArray(v) ? [...new Set(v.filter(ok))] : []);
    const ids = CHARACTERS.map((c) => c.id);
    const [items, stats, daily] = [part(o.items), part(o.stats), part(o.daily)];
    const save = {
      bestFloor: num(o.bestFloor),
      coins: num(o.coins),
      plays: num(o.plays),
      owned: [...new Set(['rider', ...list(o.owned, (id) => ids.includes(id))])],
      pick: 'rider',
      muted: o.muted === true,
      stars: Array.isArray(o.stars) ? o.stars.slice(0, 60).map((m) => num(m) & 7) : [],
      items: { hint: num(items.hint, 2), pack: num(items.pack, 2) },
      stats: {},
      menu: list(o.menu, (id) => typeof id === 'string'),
      done: list(o.done, (id) => GOALS.some((q) => q.id === id)),
      daily: {
        date: typeof daily.date === 'string' ? daily.date : '',
        last: typeof daily.last === 'string' ? daily.last : '',
        best: num(daily.best), done: daily.done === true, streak: num(daily.streak), bestStreak: num(daily.bestStreak),
      },
    };
    for (const key of ['deliveries', 'floors', 'clean', 'hot', 'specials']) save.stats[key] = num(stats[key]);
    if (save.owned.includes(o.pick)) save.pick = o.pick;
    return save;
  }

  /** 지도 코스가 열려 있는가: 바로 앞 코스를 완료했으면 열린다 */
  const unlocked = (save, stage) => stage === 0 || ((save.stars[stage - 1] || 0) & 1) === 1;

  return {
    CHARACTERS, ITEMS, ORDERS, DEVICES, GOALS, DAILY, STAR_REWARD, progress, settle, record, load, unlocked, dayOf, dayGap,
  };
});
