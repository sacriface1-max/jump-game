/*
 * 게임 규칙만 담은 파일. 화면/소리/저장은 전혀 모른다.
 * 브라우저에서는 window.Core, Node 테스트에서는 require()로 쓴다.
 *
 * 왼쪽 위(-1) 또는 오른쪽 위(+1)로만 오른다. 배달지에서 다음 배달지까지가 "구간" 하나이고,
 * 구간은 만들 때마다 직접 풀어 봐서 (1) 반드시 풀리고 (2) 고민할 갈림길이 충분한 것만 쓴다.
 *
 * 난이도를 바꾸고 싶으면 아래 CONFIG 숫자만 고치면 된다.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const CONFIG = {
    cols: 7, // 가로 칸 수
    startCol: 3,
    // 구간 길이(층): 처음 -> 최대, 몇 구간마다 1층씩 늘어나는지
    rowsMin: 7,
    rowsMax: 13,
    rowsEvery: 3,
    // 제한 시간 = 층수 x 1층당 초. slow에서 시작해 fast에 가까워진다.
    secSlow: 3.4,
    secFast: 1.5,
    secFade: 14,
    // 새 장치가 처음 나오는 구간은 시간을 더 준다
    introTime: 1.6,
    // 막다른 길에 갇혔을 때 잃는 온도와, 갈림길로 돌아가기까지 걸리는 초
    rewindCost: 0.25,
    stuckPause: 0.7,
    // 배달 팁(동전 개수): 기본 + 온도에 비례한 보너스
    tipBase: 2,
    tipHeat: 8,
    coinValue: 100, // 동전 1개의 표시 금액(원)
    // 장치가 처음 나오는 구간 번호 (0부터)
    unlock: { ice: 2, key: 4, switch: 7, spring: 10, belt: 13, warp: 16, signal: 19 },
    // 무한 배달의 특별 주문: 몇 번째 구간부터, 몇 구간마다 고를 수 있는지
    offerFrom: 5,
    offerEvery: 3,
    // 별 3개째 조건: 배달한 음식의 평균 온도
    starHeat: 0.5,
    packHeat: 0.4, // 보온팩이 올려 주는 온도
    hintSteps: 3, // 지도 한 장이 알려 주는 칸 수
    fogView: 3, // 안개 주문에서 보이는 층 수
    // 갈림길 비율 목표: 전체 층 중 "둘 다 갈 수 있어 보이는데 하나만 맞는" 층
    puzzleMin: 0.6,
    puzzleMax: 0.95,
    drafts: 80, // 무작위 초안 수. 이 중 가장 좋은 것을 골라
    edits: 500, // 발판을 하나씩 바꿔 보며 다듬는다
  };

  const FOODS = [
    'jjajang', 'chicken', 'tteokbokki', 'gukbap', 'pizza', 'kimbap', 'mandu', 'burger', 'bungeo', 'ramyun',
  ];

  // 특별 주문. time: 제한 시간 배수, tip: 팁 배수, slip: 막혔을 때 잃는 온도, strict: 막히면 팁 없음
  const ORDERS = {
    rush: { time: 0.65, tip: 2 },
    soup: { slip: 0.5, tip: 2 },
    fog: { fog: true, tip: 2 },
    vip: { strict: true, tip: 3 },
  };

  // ---- 배달 지도: 6구역 x 10코스 ----
  const STAGES = 60;
  // 구역마다 새로 배우는 장치. 값은 구역 안에서 처음 나오는 코스 번호(0부터)
  const STAGE_DEVICES = [
    { ice: 4 }, { key: 0 }, { switch: 0, spring: 5 }, { belt: 0 }, { warp: 0 }, { signal: 0 },
  ];
  // 코스별 시드. scripts/pick-stages.js가 후보 중 갈림길이 가장 알찬 것을 고른 결과다.
  const STAGE_SEEDS = [
    1000, 2006, 3017, 4039, 5011, 6002, 7016, 8029, 9037, 10013,
    11001, 12001, 13019, 14004, 15039, 16018, 17030, 18037, 19015, 20019,
    21011, 22017, 23002, 24015, 25032, 26012, 27035, 28008, 29017, 30000,
    31015, 32010, 33010, 34030, 35037, 36037, 37039, 38038, 39018, 40017,
    41029, 42011, 43017, 44002, 45011, 46001, 47010, 48030, 49011, 50025,
    51026, 52036, 53015, 54037, 55038, 56035, 57012, 58021, 59008, 60021,
  ];

  // 시드 고정 난수(mulberry32). 같은 시드면 항상 같은 길이 나온다.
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

  // ==================================================================
  // 구간 풀기. node = { row(구간 안에서의 층), col, key(열쇠 수), sw(0 빨강 / 1 파랑이 단단함), p(신호등: 뛸 때마다 0/1) }
  // 칸 종류: plain, ice, spring, switch, red, blue, gate, beltL, beltR, warp(-> to), exit, sigA, sigB, door.
  // 칸에 key: true가 붙을 수 있다. 모든 이동은 위로만 가므로 되돌아가는 고리는 생기지 않는다.
  // ==================================================================

  /** 지금 밟을 수 있는 발판인가. 색 발판은 스위치(sw), 신호등 발판은 뛴 횟수(p)에 따라 달라진다 */
  function solid(type, sw, p) {
    if (type === 'red') return sw === 0;
    if (type === 'blue') return sw === 1;
    if (type === 'sigA') return p === 0;
    if (type === 'sigB') return p === 1;
    return true;
  }

  /**
   * node에서 dir로 뛰면 어떻게 되는지 계산한다. 상태는 바꾸지 않는다.
   * fate: 'ok' 도착 | 'fall' 추락 | 'blocked' 잠긴 문에 막힘
   */
  function leap(section, node, dir) {
    let { key, sw } = node;
    const p = node.p || 0;
    let row = node.row + 1;
    let col = node.col + dir;
    const path = [];
    for (;;) {
      const line = section.rows[row];
      const cell = line && line[col];
      const missing = !cell || !solid(cell.type, sw, p);
      if (missing) return { fate: 'fall', path, at: { row, col } };
      if (cell.type === 'gate') {
        if (key < 1) return { fate: path.length ? 'fall' : 'blocked', path, at: { row, col } };
        key -= 1;
      }
      path.push({ row, col, type: cell.type, sw });
      if (cell.key) key += 1;
      if (cell.type === 'switch') sw = 1 - sw;
      if (cell.type === 'ice') {
        row += 1;
        col += dir;
      } else if (cell.type === 'spring') {
        row += 2;
      } else if (cell.type === 'beltL' || cell.type === 'beltR') {
        row += 1;
        col += cell.type === 'beltL' ? -1 : 1;
      } else if (cell.type === 'warp') {
        ({ row, col } = cell.to);
      } else {
        return { fate: 'ok', path, node: { row, col, key, sw, p: 1 - p } };
      }
    }
  }

  const idOf = (n) => (((n.row * 8 + n.col) * 8 + n.key) * 2 + n.sw) * 2 + (n.p || 0);

  /** 이 자리에서 배달지까지 갈 수 있는가 */
  function winnable(section, node, memo = section.memo) {
    if (node.row === section.length) return true;
    const id = idOf(node);
    if (memo.has(id)) return memo.get(id);
    let win = false;
    for (const dir of [-1, 1]) {
      const r = leap(section, node, dir);
      if (r.fate === 'ok' && winnable(section, r.node, memo)) win = true;
    }
    memo.set(id, win);
    return win;
  }

  /** 잘못된 길로 들어섰을 때 막히기 전까지 최대 몇 번 더 뛸 수 있는가 */
  function lure(section, result) {
    if (result.fate !== 'ok') return result.path.length ? 1 : 0;
    let best = 0;
    for (const dir of [-1, 1]) best = Math.max(best, lure(section, leap(section, result.node, dir)));
    return 1 + best;
  }

  /** 구간의 품질: 고민해야 하는 층의 비율과 함정 깊이 */
  function inspect(section) {
    const start = { row: 0, col: section.startCol, key: 0, sw: 0, p: 0 };
    if (!winnable(section, start)) return null;
    const seen = new Set();
    const used = new Set();
    let real = 0;
    let depth = 0;
    let first = false;
    const queue = [start];
    while (queue.length) {
      const node = queue.pop();
      if (node.row === section.length || seen.has(idOf(node))) continue;
      seen.add(idOf(node));
      const results = [-1, 1].map((d) => leap(section, node, d));
      const wins = results.map((r) => r.fate === 'ok' && winnable(section, r.node));
      results.forEach((r, i) => {
        r.path.forEach((p) => used.add(p.type));
        if (wins[i]) queue.push(r.node);
      });
      if (wins[0] !== wins[1]) {
        const bait = lure(section, results[wins[0] ? 1 : 0]);
        if (bait > 0) {
          real += 1;
          depth += bait;
          if (node === start) first = true;
        }
      }
    }
    return { ratio: real / seen.size, depth: real ? depth / real : 0, used, first, nodes: seen.size };
  }

  // ==================================================================
  // 구간 만들기
  // ==================================================================
  function devicesFor(n, random) {
    const { unlock } = CONFIG;
    const known = Object.keys(unlock).filter((d) => n >= unlock[d]);
    const intro = known.find((d) => n === unlock[d]);
    if (intro) return { devices: [intro], intro };
    if (known.length < 2) return { devices: known, intro: null };
    // 방금 배운 장치는 한 번 더 혼자 나오고, 그 뒤부터 섞는다
    const latest = known[known.length - 1];
    if (n === unlock[latest] + 1) return { devices: [latest], intro: null };
    const count = n < 18 ? 2 : 3;
    const pool = known.slice();
    const devices = [];
    while (devices.length < Math.min(count, known.length)) {
      devices.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    }
    return { devices, intro: null };
  }

  function sketch(length, base, startCol, devices, random) {
    const { cols } = CONFIG;
    const pickRow = (min, max) => min + Math.floor(random() * Math.max(1, max - min + 1));
    const has = (d) => devices.includes(d);
    const parity = (startCol + base) % 2;
    const slots = (row) => {
      const list = [];
      for (let c = 0; c < cols; c++) if ((c + base + row) % 2 === parity) list.push(c);
      return list;
    };
    const rows = [];
    rows[0] = Array(cols).fill(null);
    rows[0][startCol] = { type: 'start' };
    const fill = 0.7 + random() * 0.2;
    for (let r = 1; r < length; r++) {
      rows[r] = Array(cols).fill(null);
      for (const c of slots(r)) {
        if (random() > fill) continue;
        const cell = { type: 'plain' };
        if (has('ice') && random() < 0.24) cell.type = 'ice';
        else if (has('spring') && r < length - 2 && random() < 0.14) cell.type = 'spring';
        else if (has('belt') && random() < 0.26) cell.type = random() < 0.5 ? 'beltL' : 'beltR';
        rows[r][c] = cell;
      }
    }
    const spots = (r) => rows[r].map((cell, c) => (cell ? c : -1)).filter((c) => c >= 0);
    if (has('key')) {
      // 한 층을 통째로 자물쇠로 막고, 열쇠는 그 아래 한두 곳에만 둔다
      const lock = pickRow(4, length - 1);
      for (const c of spots(lock)) rows[lock][c] = { type: 'gate' };
      const keys = random() < 0.6 ? 1 : 2;
      for (let i = 0; i < keys; i++) {
        const r = pickRow(1, lock - 1);
        const s = spots(r);
        if (s.length) rows[r][s[Math.floor(random() * s.length)]] = { type: 'plain', key: true };
      }
    }
    if (has('switch')) {
      const count = 2 + Math.floor(random() * 3);
      for (let i = 0; i < count; i++) {
        const r = pickRow(1, length - 3);
        const s = spots(r).filter((c) => rows[r][c].type !== 'gate' && !rows[r][c].key);
        if (s.length) rows[r][s[Math.floor(random() * s.length)]] = { type: 'switch' };
      }
      for (let r = 2; r < length; r++) {
        for (const c of spots(r)) {
          const cell = rows[r][c];
          if (cell.type === 'plain' && !cell.key && random() < 0.42) cell.type = random() < 0.5 ? 'red' : 'blue';
        }
      }
    }
    if (has('signal')) {
      for (let r = 2; r < length; r++) {
        for (const c of spots(r)) {
          const cell = rows[r][c];
          if (cell.type === 'plain' && !cell.key && random() < 0.42) cell.type = random() < 0.5 ? 'sigA' : 'sigB';
        }
      }
    }
    if (has('warp')) {
      const pairs = length > 9 && random() < 0.6 ? 2 : 1;
      for (let pair = 0; pair < pairs; pair++) {
        const from = pickRow(1, length - 4);
        const to = pickRow(from + 2, Math.min(from + 4, length - 1));
        const free = (r) => spots(r).filter((c) => !rows[r][c].key && !['gate', 'warp', 'exit'].includes(rows[r][c].type));
        const [a, b] = [free(from), free(to)];
        if (!a.length || !b.length) continue;
        const [ca, cb] = [a[Math.floor(random() * a.length)], b[Math.floor(random() * b.length)]];
        rows[from][ca] = { type: 'warp', pair, to: { row: to, col: cb } };
        rows[to][cb] = { type: 'exit', pair };
      }
    }
    rows[length] = Array(cols).fill(null);
    const ends = slots(length);
    const endCol = ends[Math.floor(random() * ends.length)];
    rows[length][endCol] = { type: 'door' };
    return { rows, length, base, startCol, endCol, memo: new Map() };
  }

  /** 발판 하나를 바꾼다. 되돌리는 함수를 돌려준다. */
  function tweak(section, devices, random) {
    const r = 1 + Math.floor(random() * (section.length - 1));
    const row = section.rows[r];
    const parity = (section.startCol + r) % 2;
    let c = Math.floor(random() * CONFIG.cols);
    if (c % 2 !== parity) c = c > 0 ? c - 1 : c + 1;
    const old = row[c];
    if (old && (old.key || old.pair !== undefined)) return null;
    let next;
    if (row.some((cell) => cell && cell.type === 'gate')) {
      next = old ? null : { type: 'gate' };
    } else {
      const options = ['plain', null, null];
      if (devices.includes('ice')) options.push('ice');
      if (devices.includes('spring') && r < section.length - 2) options.push('spring');
      if (devices.includes('switch')) {
        if (r > 1) options.push('red', 'blue');
        if (r < section.length - 2) options.push('switch');
      }
      if (devices.includes('belt')) options.push('beltL', 'beltR');
      if (devices.includes('signal') && r > 1) options.push('sigA', 'sigB');
      const type = options[Math.floor(random() * options.length)];
      if ((old ? old.type : null) === type) return null;
      next = type ? { type } : null;
    }
    row[c] = next;
    return () => { row[c] = old; };
  }

  /** 무한 배달의 n번째 구간 설계 */
  function endlessPlan(n, random) {
    const { rowsMin, rowsMax, rowsEvery, secFast, secSlow, secFade } = CONFIG;
    return {
      ...devicesFor(n, random),
      n,
      length: Math.min(rowsMax, rowsMin + Math.floor(n / rowsEvery)),
      grow: Math.min(1, n / 12),
      sec: secFast + (secSlow - secFast) * Math.exp(-n / secFade),
    };
  }

  /** 지도 stage번 코스에서 배달할 횟수 */
  const stageOrders = (stage) => (stage % 10 < 3 ? 1 : stage % 10 < 7 ? 2 : 3);

  /** 지도 stage번 코스의 n번째 구간 설계 */
  function stagePlan(stage, n, random) {
    const zone = Math.floor(stage / 10);
    const k = stage % 10;
    const news = STAGE_DEVICES[zone];
    const known = STAGE_DEVICES.slice(0, zone).flatMap((d) => Object.keys(d));
    const learned = Object.keys(news).filter((d) => k >= news[d]);
    const newest = learned[learned.length - 1];
    const intro = n === 0 && newest && news[newest] === k ? newest : null;
    let devices = newest ? [newest] : [];
    // 새 장치만 두 코스 익힌 뒤부터 앞에서 배운 장치를 섞는다
    if (newest && k - news[newest] >= 2) {
      const pool = known.concat(learned.filter((d) => d !== newest));
      const extra = k >= 7 && zone > 1 ? 2 : 1;
      for (let i = 0; i < extra && pool.length; i++) devices.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    }
    const level = zone * 10 + k;
    return {
      devices, intro, n,
      length: Math.min(CONFIG.rowsMax, CONFIG.rowsMin + Math.floor(level / 8)),
      grow: Math.min(1, 0.2 + level / 30),
      sec: 3.8 - 1.7 * (level / (STAGES - 1)),
    };
  }

  function buildSection(plan, base, startCol, random) {
    const { puzzleMin, puzzleMax, drafts, edits } = CONFIG;
    const { n, devices, intro, length, grow, sec } = plan;
    const wantRatio = puzzleMin + (puzzleMax - puzzleMin) * grow;
    const wantDepth = 1.6 + 1.2 * grow;
    const need = {
      ice: ['ice'], key: ['gate'], switch: ['switch'], spring: ['spring'],
      belt: ['beltL', 'beltR'], warp: ['warp'], signal: ['sigA', 'sigB'],
    };
    const grade = (section) => {
      const q = inspect(section);
      if (!q) return null;
      const missing = devices.filter((d) => !need[d].some((t) => q.used.has(t))).length;
      const score = Math.min(q.ratio, wantRatio) / wantRatio
        + 0.35 * Math.min(q.depth, wantDepth) / wantDepth
        + (q.first ? 0.1 : 0) - missing;
      return { section, score, q, done: !missing && q.first && q.ratio >= wantRatio && q.depth >= wantDepth };
    };
    let best = null;
    for (let i = 0; i < drafts || !best; i++) {
      const g = grade(sketch(length, base, startCol, devices, random));
      if (g && (!best || g.score > best.score)) best = g;
    }
    for (let i = 0; i < edits && !best.done; i++) {
      const undo = tweak(best.section, devices, random);
      if (!undo) continue;
      best.section.memo = new Map();
      const g = grade(best.section);
      if (g && g.score >= best.score) best = g;
      else undo();
    }
    best.section.memo = new Map();
    const { section, q } = best;
    Object.assign(section, {
      n, devices, intro, quality: { ratio: q.ratio, depth: q.depth },
      limit: length * sec * (intro ? CONFIG.introTime : 1),
    });
    // 동전: 아무 발판 위에나 최대 2개. 함정 쪽에 놓일 수도 있다.
    for (let i = 0; i < 2; i++) {
      const row = section.rows[1 + Math.floor(random() * (length - 1))];
      const cells = row.filter((c) => c && c.type === 'plain' && !c.key);
      if (cells.length) cells[Math.floor(random() * cells.length)].coin = true;
    }
    return section;
  }

  // ==================================================================
  // 진행
  // ==================================================================
  /**
   * mode: 'endless' 무한 배달 | 'daily' 오늘의 배달(규칙은 무한과 같고 시드만 날짜) | 'stage' 지도 코스
   * perk: 캐릭터 능력. { cool 식는 속도 배수, lives 추락 구제 횟수, slip 막혔을 때 잃는 온도 배수,
   *       coin 동전 배수, order 특별 주문 팁 배수, hint/pack 판마다 공짜로 쓰는 준비물 수 }
   */
  function createGame(seed, { mode = 'endless', stage = 0, perk = {} } = {}) {
    const fixed = mode === 'stage' ? (STAGE_SEEDS[stage] ?? stage) : seed;
    const game = {
      mode,
      stage,
      zone: Math.floor(stage / 10),
      goal: mode === 'stage' ? stageOrders(stage) : Infinity, // 몇 번 배달하면 끝나는지
      perk,
      seed: fixed,
      random: rng(fixed),
      status: 'ready', // ready -> playing -> over
      reason: null, // 'fall' | 'cold' | 'clear'
      sections: [],
      at: 0, // 지금 오르는 구간 번호
      node: { row: 0, col: CONFIG.startCol, key: 0, sw: 0, p: 0 },
      trail: [], // 이 구간에서 지나온 자리(되돌아가기용)
      facing: 1,
      top: 0, // 가장 높이 오른 층 = 점수
      gauge: 1,
      coins: 0,
      deliveries: 0,
      foods: [], // 배달한 음식
      heats: [], // 배달할 때의 온도
      specials: 0, // 성공한 특별 주문 수
      rewinds: 0,
      slips: 0, // 이 구간에서 막히거나 떨어질 뻔한 횟수
      clean: 0, // 막힘 없이 이어진 배달 수
      bestClean: 0,
      lives: perk.lives || 0,
      free: { hint: perk.hint || 0, pack: perk.pack || 0 },
      hint: 0, // 정답을 보여 줄 남은 칸 수
      offer: null, // 고르기를 기다리는 특별 주문
      hold: false, // 새 장치 설명이나 주문을 읽는 동안 시간 멈춤
      stuck: 0, // 0보다 크면 막다른 길에 갇혀 있는 시간
      elapsed: 0,
      food: FOODS[Math.floor(rng(fixed ^ 0x9e3779b9)() * FOODS.length)],
    };
    extend(game);
    game.hold = !!section(game).intro;
    return game;
  }

  /** 항상 다음 구간까지 두 개를 미리 만들어 둔다 */
  function extend(game) {
    while (game.sections.length < Math.min(game.goal, game.at + 2)) {
      const n = game.sections.length;
      const last = game.sections[n - 1];
      const plan = game.mode === 'stage' ? stagePlan(game.stage, n, game.random) : endlessPlan(n, game.random);
      game.sections.push(buildSection(plan, last ? last.base + last.length : 0, last ? last.endCol : CONFIG.startCol, game.random));
    }
  }

  const section = (game) => game.sections[game.at];
  const floorOf = (game) => section(game).base + game.node.row;
  const floorsToDoor = (game) => section(game).length - game.node.row;

  function survivable(sec, node) {
    return [-1, 1].some((d) => leap(sec, node, d).fate === 'ok');
  }

  /**
   * 버튼 입력. dir: -1(왼쪽 위) | 1(오른쪽 위)
   * 일어난 일을 배열로 돌려준다. 화면과 소리는 이 배열만 보고 반응한다. (층 번호는 전체 기준)
   */
  function act(game, dir) {
    if (game.status === 'over' || game.stuck > 0 || (dir !== -1 && dir !== 1)) return [];
    if (game.offer) return choose(game, dir);
    const events = [];
    if (game.status === 'ready') {
      game.status = 'playing';
      events.push({ type: 'start' });
    }
    game.hold = false;
    const sec = section(game);
    const abs = (p) => ({ row: p.row + sec.base, col: p.col });
    const r = leap(sec, game.node, dir);
    game.facing = dir;

    if (r.fate === 'blocked') return events; // 잠긴 문: 제자리

    const holding = game.node.key;
    let key = holding;
    for (const p of r.path) {
      const cell = sec.rows[p.row][p.col];
      events.push({ type: 'land', ...abs(p), cell: p.type });
      if (p.type === 'gate') {
        key -= 1;
        events.push({ type: 'unlock', ...abs(p) });
      }
      if (cell.key) {
        key += 1;
        events.push({ type: 'key', ...abs(p) });
      }
      if (cell.coin) {
        cell.coin = false;
        const value = game.perk.coin || 1;
        game.coins += value;
        events.push({ type: 'coin', value, ...abs(p) });
      }
      if (p.type === 'switch') events.push({ type: 'switch', sw: 1 - p.sw, ...abs(p) });
      game.top = Math.max(game.top, sec.base + p.row);
    }

    if (r.fate === 'fall') {
      if (game.lives > 0) {
        // 고양이의 여벌 목숨: 뛰기 전 자리로 돌아온다
        game.lives -= 1;
        game.slips += 1;
        game.gauge -= CONFIG.rewindCost;
        events.push({ type: 'saved', ...abs(r.at), back: { row: floorOf(game), col: game.node.col } });
        if (game.gauge <= 0) events.push(freeze(game));
        return events;
      }
      game.status = 'over';
      game.reason = 'fall';
      events.push({ type: 'fall', ...abs(r.at) });
      return events;
    }

    game.trail.push(game.node);
    game.node = r.node;
    if (game.hint > 0) game.hint -= 1;

    if (r.node.row === sec.length) {
      deliver(game, sec, events);
    } else if (!survivable(sec, game.node)) {
      game.stuck = CONFIG.stuckPause;
      const locked = [-1, 1].some((d) => leap(sec, game.node, d).fate === 'blocked');
      events.push({ type: 'stuck', locked, row: floorOf(game), col: game.node.col });
    }
    return events;
  }

  /** 배달지 도착: 팁을 받고 다음 구간으로 넘어간다 */
  function deliver(game, sec, events) {
    const heat = game.gauge;
    const order = ORDERS[sec.order];
    let tip = CONFIG.tipBase + Math.round(CONFIG.tipHeat * heat);
    if (order) {
      const failed = order.strict && game.slips > 0;
      tip = failed ? 0 : Math.round(tip * order.tip * (game.perk.order || 1));
      if (!failed) game.specials += 1;
    }
    game.coins += tip;
    game.deliveries += 1;
    game.foods.push(game.food);
    game.heats.push(heat);
    game.clean = game.slips ? 0 : game.clean + 1;
    game.bestClean = Math.max(game.bestClean, game.clean);
    game.slips = 0;
    game.hint = 0;
    events.push({
      type: 'delivery', tip, heat, food: game.food, order: sec.order || null, row: sec.base + sec.length, col: sec.endCol,
    });
    if (game.deliveries >= game.goal) {
      game.status = 'over';
      game.reason = 'clear';
      events.push({ type: 'clear', row: sec.base + sec.length, col: sec.endCol });
      return;
    }
    let pick = Math.floor(game.random() * (FOODS.length - 1));
    if (FOODS[pick] === game.food) pick = FOODS.length - 1;
    game.food = FOODS[pick];
    game.gauge = 1;
    game.at += 1;
    game.trail = [];
    game.node = { row: 0, col: sec.endCol, key: 0, sw: 0, p: 0 };
    extend(game);
    const { intro } = section(game);
    game.hold = !!intro;
    events.push({ type: 'section', n: game.at, intro });
    const { offerFrom, offerEvery } = CONFIG;
    if (game.mode !== 'stage' && !intro && game.at >= offerFrom && (game.at - offerFrom) % offerEvery === 0) {
      const kinds = Object.keys(ORDERS);
      game.offer = kinds[Math.floor(game.random() * kinds.length)];
      game.hold = true;
      events.push({ type: 'offer', order: game.offer });
    }
  }

  /** 특별 주문 고르기: 왼쪽 = 보통 주문, 오른쪽 = 특별 주문 */
  function choose(game, dir) {
    const order = dir === 1 ? game.offer : null;
    game.offer = null;
    game.hold = false;
    if (order) {
      const sec = section(game);
      sec.order = order;
      sec.limit *= ORDERS[order].time || 1;
    }
    return [{ type: 'order', order }];
  }

  /** 준비물 쓰기. 쓸 수 없는 때면 빈 배열을 돌려주고, 그때는 개수를 줄이면 안 된다 */
  function useItem(game, item) {
    if (game.status !== 'playing' || game.stuck > 0 || game.offer) return [];
    const at = { row: floorOf(game), col: game.node.col };
    if (item === 'hint' && game.hint === 0) {
      game.hint = CONFIG.hintSteps;
      return [{ type: 'hint', ...at }];
    }
    if (item === 'pack' && game.gauge < 0.95) {
      game.gauge = Math.min(1, game.gauge + CONFIG.packHeat);
      return [{ type: 'pack', ...at }];
    }
    return [];
  }

  /** 지도 준비물이 보여 줄 발판들 (전체 기준 층 번호) */
  function hintPath(game) {
    const sec = section(game);
    const list = [];
    let { node } = game;
    for (let i = 0; i < game.hint && node.row < sec.length; i++) {
      const dir = rightWay(sec, node);
      if (!dir) break;
      const step = leap(sec, node, dir);
      list.push({ row: sec.base + step.path[0].row, col: step.path[0].col, dir });
      node = step.node;
    }
    return list;
  }

  /** 지도 코스의 별 조건 세 가지. [배달 완료, 막힘 없이, 뜨겁게] */
  function goals(game) {
    if (game.reason !== 'clear') return [false, false, false];
    const mean = game.heats.reduce((a, b) => a + b, 0) / game.heats.length;
    return [true, game.clean === game.goal, mean >= CONFIG.starHeat];
  }

  function freeze(game) {
    game.gauge = 0;
    game.status = 'over';
    game.reason = 'cold';
    return { type: 'cold' };
  }

  /** 시간 경과. dt는 초 단위 */
  function tick(game, dt) {
    if (game.status !== 'playing' || game.hold) return [];
    game.elapsed += dt;
    if (game.stuck > 0) {
      game.stuck -= dt;
      if (game.stuck > 0) return [];
      // 길을 잘못 고른 바로 그 갈림길로 되돌린다
      game.stuck = 0;
      const sec = section(game);
      while (game.trail.length && !winnable(sec, game.node)) game.node = game.trail.pop();
      game.rewinds += 1;
      const order = ORDERS[sec.order] || {};
      game.slips += 1;
      game.hint = 0;
      game.gauge -= (order.slip || CONFIG.rewindCost) * (game.perk.slip || 1);
      const events = [{ type: 'rewind', row: floorOf(game), col: game.node.col }];
      if (game.gauge <= 0) events.push(freeze(game));
      return events;
    }
    game.gauge -= (dt * (game.perk.cool || 1)) / section(game).limit;
    return game.gauge > 0 ? [] : [freeze(game)];
  }

  function rightWay(sec, node) {
    const good = [-1, 1].filter((d) => {
      const r = leap(sec, node, d);
      return r.fate === 'ok' && winnable(sec, r.node);
    });
    return good.length ? good[0] : 0;
  }

  /** 정답 방향(-1/1). 특별 주문을 고르는 중이면 보통 주문(-1). 테스트와 스크린샷용이다. */
  const solve = (game) => (game.offer ? -1 : rightWay(section(game), game.node));

  return {
    CONFIG, FOODS, ORDERS, STAGES, STAGE_DEVICES, STAGE_SEEDS, stageOrders,
    createGame, act, tick, useItem, hintPath, goals, solve, solid, leap, winnable, inspect, section, floorOf, floorsToDoor,
  };
});
