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
    unlock: { ice: 2, key: 4, switch: 7, spring: 10 },
    // 갈림길 비율 목표: 전체 층 중 "둘 다 갈 수 있어 보이는데 하나만 맞는" 층
    puzzleMin: 0.6,
    puzzleMax: 0.95,
    drafts: 80, // 무작위 초안 수. 이 중 가장 좋은 것을 골라
    edits: 500, // 발판을 하나씩 바꿔 보며 다듬는다
  };

  const FOODS = ['jjajang', 'chicken', 'tteokbokki', 'gukbap', 'pizza'];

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
  // 구간 풀기. node = { row(구간 안에서의 층), col, key(열쇠 수), sw(0 빨강 / 1 파랑이 단단함) }
  // 칸 종류: plain, ice, spring, switch, red, blue, gate, door. 칸에 key: true가 붙을 수 있다.
  // ==================================================================

  /**
   * node에서 dir로 뛰면 어떻게 되는지 계산한다. 상태는 바꾸지 않는다.
   * fate: 'ok' 도착 | 'fall' 추락 | 'blocked' 잠긴 문에 막힘
   */
  function leap(section, node, dir) {
    let { key, sw } = node;
    let row = node.row + 1;
    let col = node.col + dir;
    const path = [];
    for (;;) {
      const line = section.rows[row];
      const cell = line && line[col];
      const missing = !cell || (cell.type === 'red' && sw !== 0) || (cell.type === 'blue' && sw !== 1);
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
      } else {
        return { fate: 'ok', path, node: { row, col, key, sw } };
      }
    }
  }

  const idOf = (n) => n.row * 10000 + n.col * 100 + n.key * 10 + n.sw;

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
    const start = { row: 0, col: section.startCol, key: 0, sw: 0 };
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
    if (old && old.key) return null;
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
      const type = options[Math.floor(random() * options.length)];
      if ((old ? old.type : null) === type) return null;
      next = type ? { type } : null;
    }
    row[c] = next;
    return () => { row[c] = old; };
  }

  function buildSection(n, base, startCol, random) {
    const { rowsMin, rowsMax, rowsEvery, puzzleMin, puzzleMax, drafts, edits } = CONFIG;
    const length = Math.min(rowsMax, rowsMin + Math.floor(n / rowsEvery));
    const { devices, intro } = devicesFor(n, random);
    const grow = Math.min(1, n / 12);
    const wantRatio = puzzleMin + (puzzleMax - puzzleMin) * grow;
    const wantDepth = 1.6 + 1.2 * grow;
    const need = { ice: 'ice', key: 'gate', switch: 'switch', spring: 'spring' };
    const grade = (section) => {
      const q = inspect(section);
      if (!q) return null;
      const missing = devices.filter((d) => !q.used.has(need[d])).length;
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
    const sec = CONFIG.secFast + (CONFIG.secSlow - CONFIG.secFast) * Math.exp(-n / CONFIG.secFade);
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
  function createGame(seed) {
    const game = {
      seed,
      random: rng(seed),
      status: 'ready', // ready -> playing -> over
      reason: null, // 'fall' | 'cold'
      sections: [],
      at: 0, // 지금 오르는 구간 번호
      node: { row: 0, col: CONFIG.startCol, key: 0, sw: 0 },
      trail: [], // 이 구간에서 지나온 자리(되돌아가기용)
      facing: 1,
      top: 0, // 가장 높이 오른 층 = 점수
      gauge: 1,
      coins: 0,
      deliveries: 0,
      rewinds: 0,
      hold: false, // 새 장치 설명을 읽는 동안 시간 멈춤
      stuck: 0, // 0보다 크면 막다른 길에 갇혀 있는 시간
      elapsed: 0,
      food: FOODS[Math.floor(rng(seed ^ 0x9e3779b9)() * FOODS.length)],
    };
    extend(game);
    return game;
  }

  /** 항상 다음 구간까지 두 개를 미리 만들어 둔다 */
  function extend(game) {
    while (game.sections.length < game.at + 2) {
      const last = game.sections[game.sections.length - 1];
      game.sections.push(last
        ? buildSection(game.sections.length, last.base + last.length, last.endCol, game.random)
        : buildSection(0, 0, CONFIG.startCol, game.random));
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
        game.coins += 1;
        events.push({ type: 'coin', ...abs(p) });
      }
      if (p.type === 'switch') events.push({ type: 'switch', sw: 1 - p.sw, ...abs(p) });
      game.top = Math.max(game.top, sec.base + p.row);
    }

    if (r.fate === 'fall') {
      game.status = 'over';
      game.reason = 'fall';
      events.push({ type: 'fall', ...abs(r.at) });
      return events;
    }

    game.trail.push(game.node);
    game.node = r.node;

    if (r.node.row === sec.length) {
      const heat = game.gauge;
      const tip = CONFIG.tipBase + Math.round(CONFIG.tipHeat * heat);
      const delivered = game.food;
      game.coins += tip;
      game.deliveries += 1;
      game.gauge = 1;
      let pick = Math.floor(game.random() * (FOODS.length - 1));
      if (FOODS[pick] === delivered) pick = FOODS.length - 1;
      game.food = FOODS[pick];
      events.push({ type: 'delivery', tip, heat, food: delivered, row: sec.base + sec.length, col: r.node.col });
      game.at += 1;
      game.trail = [];
      game.node = { row: 0, col: sec.endCol, key: 0, sw: 0 };
      extend(game);
      game.hold = !!section(game).intro;
      events.push({ type: 'section', n: game.at, intro: section(game).intro });
    } else if (!survivable(sec, game.node)) {
      game.stuck = CONFIG.stuckPause;
      const locked = [-1, 1].some((d) => leap(sec, game.node, d).fate === 'blocked');
      events.push({ type: 'stuck', locked, row: floorOf(game), col: game.node.col });
    }
    return events;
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
      game.gauge -= CONFIG.rewindCost;
      const events = [{ type: 'rewind', row: floorOf(game), col: game.node.col }];
      if (game.gauge <= 0) events.push(freeze(game));
      return events;
    }
    game.gauge -= dt / section(game).limit;
    return game.gauge > 0 ? [] : [freeze(game)];
  }

  /** 정답 방향(-1/1). 테스트와 스크린샷용이며 게임 화면에서는 쓰지 않는다. */
  function solve(game) {
    const sec = section(game);
    const good = [-1, 1].filter((d) => {
      const r = leap(sec, game.node, d);
      return r.fate === 'ok' && winnable(sec, r.node);
    });
    return good.length ? good[0] : 0;
  }

  return {
    CONFIG, FOODS, createGame, act, tick, solve, leap, winnable, inspect, section, floorOf, floorsToDoor,
  };
});
