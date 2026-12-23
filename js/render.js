/*
 * 화면 그리기. 낮은 해상도 캔버스에 그린 뒤 정수배로 확대해서 도트가 깨지지 않는다.
 * 게임 상태를 읽기만 하고 바꾸지는 않는다.
 */
(function () {
  const { FRAME, characters, foods, coin, key: keyArt, lock, spring, switch: switchArt, scooter, PALETTE } = window.Sprites;
  const Core = window.Core;
  const STEP_X = 25; // 옆 칸, 위층까지의 간격(도트)
  const STEP_Y = 28;
  const MID = (window.Core.CONFIG.cols - 1) / 2;
  const TILE = 26;
  const RISE = 4; // 1층 = 배경 높이 단위(at) 4. 크게 하면 하늘이 빨리 바뀐다
  const INK = PALETTE.k;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 높이에 따라 바뀌는 하늘. night: 별과 창문 불빛의 세기
  const SKY = [
    { at: 0, colors: ['#3f86b5', '#86b8c4', '#f7d9a0', '#f8a765', '#ee6f5b'], night: 0 },
    { at: 60, colors: ['#2f6796', '#6f93b0', '#eeb088', '#ec7d5f', '#c94f5c'], night: 0.25 },
    { at: 130, colors: ['#17305a', '#2c4a7c', '#6d5b8c', '#b8627f', '#d9786f'], night: 0.75 },
    { at: 220, colors: ['#0b1838', '#11254f', '#1b3768', '#28507f', '#3a6b92'], night: 1 },
    { at: 360, colors: ['#0f2148', '#1c3b6b', '#35628d', '#5f92a8', '#a9c6b8'], night: 0.9 },
    { at: 440, colors: ['#3b78a8', '#74aec4', '#bfdccb', '#fbe3b0', '#fbbf8f'], night: 0.15 },
    { at: 620, colors: ['#1f7fc4', '#3f9bd6', '#6db8e2', '#9fd3ea', '#cfeaf0'], night: 0 },
    { at: 820, colors: ['#0d3f83', '#1a62ad', '#3787c9', '#68aede', '#a5d3ec'], night: 0.2 },
    { at: 960, colors: ['#04081f', '#08143a', '#0d2459', '#123a7c', '#1d5da0'], night: 1 },
  ];

  // 구역별 보통 발판 색. 빨강/파랑/얼음 발판과 헷갈리는 색은 쓰지 않는다.
  const ZONES = [
    { at: 0, name: '골목길', top: '#6fe0a6', lit: '#c4f7d8', face: '#1f9d6b', dark: '#12613f' },
    { at: 100, name: '옥상 위', top: '#ffd9a0', lit: '#fff0cf', face: '#c98f4a', dark: '#8a5a2c' },
    { at: 250, name: '밤하늘', top: '#d3b8f5', lit: '#f0e4ff', face: '#8c5bb0', dark: '#5a3580' },
    { at: 400, name: '새벽 구름', top: '#fff8ec', lit: '#ffffff', face: '#cfa893', dark: '#94706c' },
    { at: 600, name: '한낮의 하늘', top: '#d2f07f', lit: '#f1ffc4', face: '#7da82f', dark: '#4f7320' },
    { at: 900, name: '우주', top: '#ffe066', lit: '#fff7c2', face: '#e59a22', dark: '#9c5a14' },
  ];
  const zoneIndex = (floor) => {
    let z = 0;
    while (z + 1 < ZONES.length && floor * RISE >= ZONES[z + 1].at) z++;
    return z;
  };

  /** 지도 코스는 구역이 정해져 있고, 무한 배달은 층수로 정해진다 */
  const zoneOf = (game, floor) => (game.mode === 'stage' ? game.zone : zoneIndex(floor));
  /** 지도 코스의 배경 높이: 그 구역이 막 시작된 층 */
  const startFloor = (game) => (game.mode === 'stage' && game.zone ? Math.ceil(ZONES[game.zone].at / RISE) + 3 : 0);

  // ---- 작은 도구 ----
  const rgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const wrap = (v, m) => ((v % m) + m) % m;
  const hash = (x, y, k) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  function layer(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'));
    return c;
  }
  SKY.forEach((s) => (s.rgb = s.colors.map(rgb)));

  function skyAt(step) {
    let i = 0;
    while (i + 1 < SKY.length && step >= SKY[i + 1].at) i++;
    const a = SKY[i];
    const b = SKY[i + 1] || a;
    const t = a === b ? 0 : (step - a.at) / (b.at - a.at);
    return { stops: a.rgb.map((c, k) => mix(c, b.rgb[k], t)), night: a.night + (b.night - a.night) * t };
  }

  // ---- 배경: 산비탈 집들 (좌우로 이어 붙는 그림) ----
  const HILL_W = 512;
  const HILL_BASE = 250; // 그림 안에서 출발 지점 바닥에 해당하는 높이
  const WALLS = ['#f3b7a0', '#8fd0c6', '#f6d98a', '#9fc4e6', '#f2efe2', '#e98f7c', '#b9dba0', '#f4c3cf'];

  function hill(night) {
    return layer(HILL_W, HILL_BASE + 130, (g) => {
      const crest = (x) => 62
        - 26 * Math.sin((x / HILL_W) * Math.PI * 2 + 0.7)
        - 12 * Math.sin((x / HILL_W) * Math.PI * 4 + 2);
      const tint = (hex, depth) => {
        let c = mix(rgb(hex), [226, 150, 122], 0.5 - depth * 0.14);
        if (night) c = mix(c, [24, 38, 84], 0.74);
        return css(c);
      };
      for (let x = 0; x < HILL_W; x++) {
        const y = Math.round(crest(x)) + 14;
        g.fillStyle = tint('#5c7f5a', 0);
        g.fillRect(x, y, 1, 999);
      }
      const rect = (x, y, w, h, color) => {
        g.fillStyle = color;
        for (const ox of [0, -HILL_W]) g.fillRect(x + ox, y, w, h);
      };
      const rows = 17;
      for (let r = 0; r < rows; r++) {
        const depth = Math.min(1, r / 12);
        let x = Math.floor(hash(r, 1, 9) * 20);
        const end = HILL_W + x - 14;
        for (let i = 0; x < end; i++) {
          const w = 20 + Math.floor(hash(r, i, 1) * 16);
          const h = 16 + Math.floor(hash(r, i, 2) * 12);
          const base = Math.round(crest(x + w / 2) + 20 + r * 19 + hash(r, i, 3) * 6);
          const y = base - h;
          const wall = WALLS[Math.floor(hash(r, i, 4) * WALLS.length)];
          if (hash(r, i, 5) < 0.1) {
            // 나무
            rect(x + 6, base - 6, 3, 10, tint('#5f3b28', depth));
            rect(x + 1, base - 17, 13, 9, tint('#3f8a55', depth));
            rect(x + 3, base - 20, 9, 4, tint('#5aa866', depth));
            x += 15;
            continue;
          }
          rect(x, y, w, h + 24, tint(wall, depth));
          rect(x + w - 6, y, 6, h + 24, tint('#a87f7c', depth * 0.6));
          g.globalAlpha = 0.45;
          rect(x + w - 6, y, 6, h + 24, tint(wall, depth));
          g.globalAlpha = 1;
          const flat = hash(r, i, 6) < 0.62;
          if (flat) {
            rect(x - 1, y - 2, w + 2, 3, tint('#fff3df', depth));
            rect(x + 1, y - 3, w - 2, 1, tint('#2f9c72', depth));
            if (hash(r, i, 7) < 0.45) {
              // 옥상 물탱크
              const tank = hash(r, i, 8) < 0.5 ? '#2f7fc4' : '#f0b429';
              rect(x + 3, y - 10, 8, 7, tint(tank, depth));
              rect(x + 4, y - 11, 6, 1, tint(tank, depth));
              rect(x + 9, y - 10, 2, 7, tint('#6a5a6a', depth));
            } else if (hash(r, i, 7) < 0.7) {
              // 빨랫줄
              rect(x + 2, y - 9, 1, 7, tint('#5f4a52', depth));
              rect(x + w - 4, y - 9, 1, 7, tint('#5f4a52', depth));
              rect(x + 2, y - 9, w - 5, 1, tint('#fff3df', depth));
              for (let k = 0; k < 3; k++) {
                rect(x + 5 + k * 5, y - 8, 3, 4, tint(['#e8402f', '#fff8ec', '#2f6fb3'][(k + i) % 3], depth));
              }
            }
          } else {
            const roof = hash(r, i, 7) < 0.5 ? '#c2493a' : '#3d6f9e';
            for (let k = 0; k < 5; k++) rect(x - 2 + k, y - k, w + 4 - k * 2, 1, tint(roof, depth));
          }
          for (let k = 0; k < Math.floor((w - 6) / 8); k++) {
            const lit = hash(r * 31 + i, k, 9) < 0.6;
            const wx = x + 3 + k * 8;
            rect(wx, y + 5, 5, 5, night && lit ? '#ffd766' : tint(lit ? '#5a7f9a' : '#47617c', depth));
            if (night && lit) rect(wx, y + 5, 5, 1, '#fff2b8');
          }
          x += w + 1 + Math.floor(hash(r, i, 10) * 3);
        }
      }
    });
  }
  const hillDay = hill(false);
  const hillNight = hill(true);

  // 먼 산과 전망탑
  const FAR_W = 640;
  function far(night) {
    return layer(FAR_W, 260, (g) => {
      const shade = (hex) => (night ? css(mix(rgb(hex), [18, 34, 80], 0.7)) : hex);
      const ridge = (x, a, k) => a - 30 * Math.sin((x / FAR_W) * Math.PI * 2 + k) - 9 * Math.sin((x / FAR_W) * Math.PI * 10 + k * 3);
      for (let x = 0; x < FAR_W; x++) {
        g.fillStyle = shade('#c98a86');
        g.fillRect(x, Math.round(ridge(x, 70, 1)), 1, 999);
        g.fillStyle = shade('#a8707e');
        g.fillRect(x, Math.round(ridge(x, 100, 3.4)), 1, 999);
      }
      const tx = 60;
      const ty = Math.round(ridge(tx, 70, 1));
      g.fillStyle = shade('#8c5a70');
      g.fillRect(tx - 1, ty - 58, 2, 30);
      g.fillRect(tx - 2, ty - 34, 4, 40);
      g.fillRect(tx - 7, ty - 32, 14, 5);
      g.fillRect(tx - 5, ty - 27, 10, 3);
      g.fillStyle = night ? '#ffd766' : '#ffe6bd';
      g.fillRect(tx - 6, ty - 30, 12, 1);
      g.fillStyle = '#e8402f';
      g.fillRect(tx - 1, ty - 60, 2, 2);
    });
  }
  const farDay = far(false);
  const farNight = far(true);

  // ---- 구름, 달, 행성 ----
  const puff = (w, blobs) => layer(w, 26, (g) => {
    const shape = (dy, color) => {
      g.fillStyle = color;
      for (const [x, y, bw, bh] of blobs) {
        g.fillRect(x + 1, y + dy, bw - 2, bh);
        g.fillRect(x, y + dy + 1, bw, bh - 2);
      }
    };
    shape(2, 'rgba(150,170,205,.55)');
    shape(0, '#fff8ef');
  });
  const clouds = [
    puff(64, [[0, 14, 64, 9], [10, 7, 26, 10], [20, 2, 20, 12], [38, 9, 18, 8]]),
    puff(44, [[0, 14, 44, 8], [8, 7, 20, 9], [22, 10, 14, 7]]),
    puff(84, [[0, 15, 84, 8], [8, 9, 30, 8], [20, 3, 24, 10], [46, 7, 26, 10]]),
  ];
  const disc = (r, colors, extra) => layer(r * 2 + 24, r * 2 + 2, (g) => {
    const cx = r + 12;
    for (let y = -r; y <= r; y++) {
      const half = Math.floor(Math.sqrt(r * r - y * y + r * 0.6));
      g.fillStyle = colors[0];
      g.fillRect(cx - half, y + r, half * 2, 1);
      g.fillStyle = colors[1];
      g.fillRect(cx + Math.floor(half * 0.35), y + r, half - Math.floor(half * 0.35), 1);
    }
    if (extra) extra(g, cx, r);
  });
  const sun = disc(24, ['#fff0b8', '#ffe08a']);
  const moon = disc(17, ['#fff6d6', '#ecdcae'], (g, cx, r) => {
    g.fillStyle = '#dcc894';
    [[-8, -5, 5, 4], [2, 3, 6, 5], [-4, 8, 3, 2], [5, -9, 3, 3]].forEach(([x, y, w, h]) => g.fillRect(cx + x, r + y, w, h));
  });
  const planet = disc(20, ['#f6a35c', '#d9683f'], (g, cx, r) => {
    g.fillStyle = '#ffd59a';
    g.fillRect(cx - 17, r - 7, 24, 2);
    g.fillRect(cx - 14, r + 6, 18, 2);
    g.fillStyle = '#ffe9c4';
    g.fillRect(cx - 32, r - 1, 64, 2);
    g.fillRect(cx - 27, r + 1, 54, 1);
  });

  // ---- 발판, 문, 축대 ----
  const tile = (c, extra) => layer(TILE, 13, (g) => {
    const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
    box(1, 0, TILE - 2, 12, INK);
    box(0, 1, TILE, 10, INK);
    box(1, 1, TILE - 2, 4, c.top);
    box(1, 1, TILE - 2, 1, c.lit);
    box(1, 5, TILE - 2, 5, c.face);
    box(1, 9, TILE - 2, 2, c.dark);
    if (extra) extra(box);
    else {
      box(8, 5, 1, 4, c.dark);
      box(17, 5, 1, 4, c.dark);
    }
  });
  const RED = { top: '#ff8a70', lit: '#ffc9b8', face: '#e8402f', dark: '#a3202a' };
  const BLUE = { top: '#7fb6e6', lit: '#cfe8fb', face: '#2f6fb3', dark: '#214f88' };
  // 색을 구분하기 어려운 사람도 알 수 있게 빨강은 줄, 파랑은 점 무늬를 넣는다
  const redMark = (box, color) => { box(6, 6, 14, 2, color); };
  const blueMark = (box, color) => { for (const x of [5, 12, 19]) box(x, 6, 2, 2, color); };
  const tiles = ZONES.map((z) => tile(z));
  const iceTile = tile({ top: '#e4faff', lit: '#ffffff', face: '#8fd6f2', dark: '#4fa3cf' }, (box) => {
    box(4, 2, 6, 1, '#8fd6f2');
    box(13, 3, 8, 1, '#8fd6f2');
    box(6, 6, 2, 3, '#e4faff');
    box(15, 6, 2, 2, '#e4faff');
    for (const x of [4, 11, 19]) box(x, 11, 3, 2, '#8fd6f2');
  });
  // 컨베이어: 화살표가 흐른다 (4장)
  const beltTile = (dir) => [0, 1, 2, 3].map((step) => tile({ top: '#8d8794', lit: '#c3bdc9', face: '#4c4552', dark: '#332c38' }, (box) => {
    for (let i = -1; i < 4; i++) {
      const at = i * 8 + step * 2;
      for (const [dx, dy] of [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4]]) {
        const x = dir > 0 ? at + dx : TILE - 2 - at - dx;
        if (x > 0 && x < TILE - 2) box(x, 5 + dy, 2, 1, '#ffcf3f');
      }
    }
  }));
  const belts = { beltL: beltTile(-1), beltR: beltTile(1) };
  const arrow = (dir) => layer(13, 13, (g) => {
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(dir > 0 ? x : 13 - x - w, y, w, h); };
    box(4, 0, 9, 9, INK);
    box(0, 5, 8, 8, INK);
    box(5, 1, 7, 2, '#ffcf3f');
    box(10, 1, 2, 7, '#ffcf3f');
    for (let i = 0; i < 6; i++) box(2 + i, 9 - i, 2, 2, '#ffcf3f');
  });
  const beltSign = { beltL: arrow(-1), beltR: arrow(1) };

  // 포털: 입구는 소용돌이가 돌고, 출구는 빈 고리
  const HUES = [['#8c5bb0', '#d3b8f5', '#ffffff'], ['#d9683f', '#ffc27a', '#ffffff']];
  const portal = ([deep, lit, core], spin) => layer(20, 22, (g) => {
    for (let y = 0; y < 22; y++) {
      for (let x = 0; x < 20; x++) {
        const [dx, dy] = [(x - 9.5) / 9.5, (y - 10.5) / 10.5];
        const d = Math.hypot(dx, dy);
        if (d > 1) continue;
        let c = null;
        if (d > 0.86) c = INK;
        else if (d > 0.64) c = lit;
        else if (spin >= 0) {
          const a = Math.atan2(dy, dx) / (Math.PI * 2) + d * 1.3 - spin / 4;
          c = d < 0.2 ? core : wrap(a * 2, 1) < 0.5 ? deep : lit;
        }
        if (c) {
          g.fillStyle = c;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    if (spin < 0) {
      g.globalAlpha = 0.3;
      g.fillStyle = deep;
      g.beginPath();
      g.ellipse(10, 11, 6, 7, 0, 0, 7);
      g.fill();
    }
  });
  const portals = HUES.map((h) => ({ warp: [0, 1, 2, 3].map((i) => portal(h, i)), exit: portal(h, -1) }));

  // 신호등 발판: 켜지면 단단하고 초록 등, 꺼지면 점선과 빈 등
  const GREEN = { top: '#7fdcd0', lit: '#d4f7f0', face: '#22908a', dark: '#125c5c' };
  const lampMark = (on) => (box, color) => {
    for (const x of [6, 17]) {
      box(x, 5, 4, 4, on ? '#f4ffd0' : color);
      if (on) box(x + 1, 6, 2, 2, '#ffffff');
    }
  };
  const solid = { red: tile(RED, (box) => redMark(box, '#fff8ec')), blue: tile(BLUE, (box) => blueMark(box, '#fff8ec')), sig: tile(GREEN, lampMark(true)) };
  const ghostOf = (color, mark) => layer(TILE, 13, (g) => {
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    g.globalAlpha = 0.22;
    box(1, 1, TILE - 2, 10, color);
    g.globalAlpha = 1;
    for (let x = 1; x < TILE - 1; x += 4) {
      box(x, 0, 2, 1, color);
      box(x, 11, 2, 1, color);
    }
    for (let y = 1; y < 11; y += 4) {
      box(0, y, 1, 2, color);
      box(TILE - 1, y, 1, 2, color);
    }
    mark(box, color);
  });
  const ghost = { red: ghostOf('#ff8a70', redMark), blue: ghostOf('#8fc6f5', blueMark), sig: ghostOf('#9af0e4', lampMark(false)) };

  // 셔터 문: 잠기면 자물쇠, 열리면 말려 올라간다
  const gate = (open) => layer(24, 26, (g) => {
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    box(0, 0, 24, 26, INK);
    box(1, 1, 22, 4, '#6b6472');
    if (open) {
      g.clearRect(3, 7, 18, 19);
      box(1, 5, 1, 21, '#6b6472');
      box(22, 5, 1, 21, '#6b6472');
    } else {
      for (let y = 5; y < 26; y += 3) {
        box(1, y, 22, 2, '#a9b4bd');
        box(1, y, 22, 1, '#d5dde1');
      }
      g.drawImage(lock, 6, 11);
    }
  });
  const gateShut = gate(false);
  const gateOpen = gate(true);

  // 지도 준비물이 켜졌을 때 정답 발판 위에 뜨는 화살표
  const pointer = layer(13, 12, (g) => {
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    box(3, 0, 7, 7, INK);
    for (let i = 0; i < 6; i++) box(i, 5 + i, 13 - i * 2, 2, INK);
    box(4, 1, 5, 6, '#7ff0a0');
    for (let i = 0; i < 5; i++) box(2 + i, 6 + i, 9 - i * 2, 1, '#7ff0a0');
    box(4, 1, 5, 1, '#dcffe4');
  });

  /** 장치 설명 화면에 쓰는 그림 */
  const samples = {
    ice: [iceTile],
    key: [gateShut, keyArt],
    switch: [switchArt, solid.red, ghost.blue],
    spring: [spring],
    belt: [belts.beltR[0]],
    warp: [portals[0].warp[0], portals[0].exit],
    signal: [solid.sig, ghost.sig],
  };

  const door = (open) => layer(28, 34, (g) => {
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    box(3, 7, 22, 27, INK);
    box(4, 8, 20, 26, '#c9674a');
    for (let y = 10; y < 34; y += 4) box(4, y, 20, 1, '#94382c');
    box(7, 11, 14, 23, INK);
    if (open) {
      box(8, 12, 12, 22, '#ffe08a');
      box(8, 12, 12, 3, '#fff2b8');
      // 손 흔드는 손님
      box(11, 18, 6, 6, '#ffcfa3');
      box(10, 16, 8, 3, '#4a3140');
      box(12, 20, 1, 2, INK);
      box(15, 20, 1, 2, INK);
      box(10, 24, 8, 10, '#46a69f');
      box(18, 19, 2, 6, '#46a69f');
      box(18, 17, 2, 2, '#ffcfa3');
    } else {
      box(8, 12, 12, 22, '#2f6fb3');
      box(8, 12, 12, 1, '#7fb6e6');
      box(13, 12, 2, 22, '#214f88');
      box(9, 15, 3, 8, '#214f88');
      box(16, 15, 3, 8, '#214f88');
      box(16, 25, 2, 2, '#ffcf3f');
    }
    // 줄무늬 차양
    box(0, 2, 28, 7, INK);
    for (let i = 0; i < 13; i++) box(1 + i * 2, 3, 2, 5, i % 4 < 2 ? '#e8402f' : '#fff8ec');
    box(1, 7, 26, 1, 'rgba(43,29,46,.35)');
  });
  const doorShut = door(false);
  const doorOpen = door(true);

  const bubble = layer(24, 23, (g) => {
    g.fillStyle = INK;
    g.fillRect(1, 0, 22, 19);
    g.fillRect(0, 1, 24, 17);
    g.fillRect(9, 19, 6, 2);
    g.fillRect(11, 21, 2, 2);
    g.fillStyle = '#fff8ec';
    g.fillRect(1, 1, 22, 17);
    g.fillRect(10, 18, 4, 2);
    g.fillRect(11, 20, 2, 1);
  });

  const stoneWall = layer(64, 48, (g) => {
    g.fillStyle = '#5b4a5c';
    g.fillRect(0, 0, 64, 48);
    for (let r = 0; r < 4; r++) {
      let x = r % 2 ? -8 : 0;
      for (let i = 0; x < 64; i++) {
        const w = 16;
        const tone = ['#8d7b84', '#9b8890', '#83727e'][Math.floor(hash(r, i % 4, 3) * 3)];
        g.fillStyle = tone;
        g.fillRect(x + 1, r * 12 + 1, w - 2, 10);
        g.fillStyle = '#b3a1a6';
        g.fillRect(x + 2, r * 12 + 1, w - 4, 1);
        x += w;
      }
    }
  });

  const lamp = layer(20, 72, (g) => {
    g.fillStyle = INK;
    g.fillRect(13, 6, 4, 66);
    g.fillRect(4, 4, 12, 4);
    g.fillRect(1, 6, 9, 5);
    g.fillStyle = '#6b5a6c';
    g.fillRect(14, 8, 2, 64);
    g.fillStyle = '#ffe08a';
    g.fillRect(2, 9, 7, 3);
  });

  // ==================================================================
  function create(canvas) {
    const g = canvas.getContext('2d', { alpha: false });
    const view = { w: 200, h: 400, scale: 2, anchor: 0.6, stand: 0.6 }; // anchor: 캐릭터 발이 놓이는 화면 높이 비율
    const cam = { x: 0, y: 0 };
    const body = {};
    let opened = new Set(); // 연 자물쇠와 주운 열쇠 자리 ("층,칸")
    let particles = [];
    let popups = [];
    let shake = 0;
    let time = 0;
    let altitude = 0; // 부드럽게 따라가는 계단 높이(하늘색용)
    let character = characters[0];
    let locked = false;
    let holding = false;
    let preview = true;

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      const dw = Math.max(1, Math.round(window.innerWidth * dpr));
      const dh = Math.max(1, Math.round(window.innerHeight * dpr));
      view.scale = Math.max(1, Math.min(Math.round(dh / 380), Math.floor(dw / 184)));
      view.w = Math.ceil(dw / view.scale);
      view.h = Math.ceil(dh / view.scale);
      canvas.width = view.w;
      canvas.height = view.h;
      // 캔버스 1도트 = 기기 픽셀 정수배가 되도록 맞춘다
      canvas.style.setProperty('--cw', `${(view.w * view.scale) / dpr}px`);
      canvas.style.setProperty('--ch', `${(view.h * view.scale) / dpr}px`);
      g.imageSmoothingEnabled = false;
    }

    const sx = (x) => Math.round(view.w / 2 + x - cam.x);
    const sy = (y) => Math.round(view.h * view.anchor - (y - cam.y));

    const colX = (col) => (col - MID) * STEP_X;

    let base = 0; // 배경만 이만큼(층) 위에서 시작한다

    function reset(game) {
      base = game ? startFloor(game) : 0;
      Object.assign(cam, { x: 0, y: 0 });
      Object.assign(body, { x: 0, y: 0, face: 1, vy: 0, spin: 0, mode: 'idle', moving: null, queue: [] });
      opened = new Set();
      particles = [];
      popups = [];
      shake = 0;
      altitude = base * RISE;
    }
    reset();

    /** 이동을 예약한다. 앞선 이동이 끝나면 이어서 하고, 도착하면 done을 부른다 */
    function move(col, floor, { time: len = 0.15, arc = 9, hidden = false, done } = {}) {
      body.queue.push({ x: colX(col), y: floor * STEP_Y, len, arc, hidden, done });
    }

    function burst(x, y, colors, count, power) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = power * (0.4 + Math.random() * 0.6);
        particles.push({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + power * 0.5, g: 240,
          life: 0.5 + Math.random() * 0.4, age: 0, size: Math.random() < 0.4 ? 3 : 2,
          color: colors[i % colors.length],
        });
      }
    }

    function popup(text, x, y, color) {
      popups.push({ text, x, y, color, age: 0 });
    }

    /** Core.act / Core.tick이 돌려준 사건에 맞춰 연출을 예약한다. sound는 도착 순간에 낸다 */
    function handle(event, game, sound = () => {}) {
      const { type } = event;
      const x = colX(event.col);
      const y = event.row * STEP_Y;
      const spot = `${event.row},${event.col}`;
      // 이미 예약된 이동이 끝나는 순간에 맞춰 실행
      const later = (fn) => {
        const last = body.queue[body.queue.length - 1] || body.moving;
        if (!last) return fn();
        const prev = last.done;
        last.done = () => {
          if (prev) prev();
          fn();
        };
      };
      if (type === 'land') {
        const from = body.slide;
        move(event.col, event.row, {
          time: { ice: 0.13, beltL: 0.15, beltR: 0.15, spring: 0.24, warp: 0.22 }[from] || 0.15,
          arc: { ice: 2, beltL: 3, beltR: 3, spring: 14, warp: 0 }[from] ?? 9,
          hidden: from === 'warp',
          done: () => {
            sound();
            if (event.cell === 'warp' || event.cell === 'exit') burst(x, y + 12, ['#d3b8f5', '#fff8ec', '#8c5bb0'], 10, 60);
            const z = ZONES[zoneOf(game, event.row)];
            for (let i = 0; i < 4; i++) {
              particles.push({
                x: x + (Math.random() - 0.5) * 18, y: y + 2, vx: (Math.random() - 0.5) * 50, vy: 15 + Math.random() * 25,
                g: 120, life: 0.25, age: 0, size: 2, color: event.cell === 'ice' ? '#e4faff' : z.lit,
              });
            }
          },
        });
        body.slide = event.cell;
        body.nextFace = game.facing;
      } else if (type === 'coin') {
        later(() => {
          sound();
          burst(x, y + 14, ['#ffcf3f', '#fff2b8'], 6, 50);
          popup(`+${event.value * 100}원`, x, y + 30, '#ffe066');
        });
      } else if (type === 'key' || type === 'unlock') {
        later(() => {
          sound();
          opened.add(spot);
          burst(x, y + 14, ['#ffcf3f', '#fff8ec'], 9, 60);
        });
      } else if (type === 'switch') {
        later(() => {
          sound();
          burst(x, y + 6, event.sw ? ['#2f6fb3', '#7fb6e6'] : ['#e8402f', '#ff8a70'], 12, 70);
        });
      } else if (type === 'delivery') {
        later(() => {
          sound();
          burst(x, y + 16, ['#e8402f', '#ffcf3f', '#fff8ec', '#46a69f'], 22, 90);
          popup(event.tip ? `팁 ${(event.tip * 100).toLocaleString('ko-KR')}원` : '팁 없음', x, y + 48, event.tip ? '#ffe066' : '#ffc9b8');
        });
      } else if (type === 'stuck') {
        later(() => {
          sound();
          shake = 0.12;
          popup(event.locked ? '열쇠가 없어요' : '막다른 길!', x, y + 34, '#ffc9b8');
        });
      } else if (type === 'rewind') {
        opened = new Set([...opened].filter((k) => Number(k.split(',')[0]) <= event.row));
        body.slide = null;
        sound();
        move(event.col, event.row, { time: 0.32, arc: 0, done: () => popup('여기서 다시', x, y + 34, '#fff8ec') });
      } else if (type === 'saved') {
        opened = new Set([...opened].filter((k) => Number(k.split(',')[0]) <= event.back.row));
        body.nextFace = game.facing;
        move(event.col, event.row, { time: 0.18, arc: 6, done: sound });
        body.slide = null;
        move(event.back.col, event.back.row, {
          time: 0.36, arc: 16, done: () => popup('살았다!', colX(event.back.col), event.back.row * STEP_Y + 34, '#7ff0a0'),
        });
      } else if (type === 'hint') {
        sound();
        popup('이쪽!', x, y + 34, '#7ff0a0');
      } else if (type === 'pack') {
        sound();
        burst(x, y + 16, ['#e8402f', '#f6923a', '#ffcf3f'], 16, 70);
        popup('따끈따끈', x, y + 34, '#ffc27a');
      } else if (type === 'clear') {
        later(() => {
          sound();
          for (let i = 0; i < 3; i++) burst(x + (i - 1) * 24, y + 30 + i * 8, ['#ffcf3f', '#7ff0a0', '#ff8a70', '#7fb6e6'], 14, 120);
        });
      } else if (type === 'fall') {
        body.nextFace = game.facing;
        move(event.col, event.row, {
          time: 0.16,
          done: () => {
            sound();
            body.mode = 'fall';
            body.vy = 0;
            shake = 0.3;
            burst(body.x, body.y + 12, ['#fff8ec', '#8a5a3a', '#e8402f'], 14, 70);
          },
        });
      } else if (type === 'cold') {
        later(() => {
          sound();
          body.mode = 'frozen';
          burst(body.x, body.y + 14, ['#ecfcff', '#a9e4f2', '#4b93b8'], 18, 60);
          shake = 0.25;
        });
      }
    }

    function update(dt, game) {
      time += dt;
      view.anchor += (view.stand - view.anchor) * (1 - Math.exp(-dt * 6));

      let left = dt;
      while (left > 0 && (body.moving || body.queue.length)) {
        if (!body.moving) {
          body.moving = Object.assign(body.queue.shift(), { fromX: body.x, fromY: body.y, t: 0 });
          if (body.nextFace) body.face = body.nextFace;
        }
        const m = body.moving;
        const len = m.len / (1 + body.queue.length * 0.6); // 밀려 있으면 서둘러 따라잡는다
        const use = Math.min(left, (1 - m.t) * len);
        m.t = Math.min(1, m.t + use / len + 1e-6);
        left -= use + 1e-6;
        body.x = m.fromX + (m.x - m.fromX) * m.t;
        body.y = m.fromY + (m.y - m.fromY) * m.t + Math.sin(m.t * Math.PI) * m.arc;
        if (m.t >= 1) {
          body.x = m.x;
          body.y = m.y;
          body.moving = null;
          if (m.done) m.done();
        }
      }
      if (!body.moving && !body.queue.length && body.mode === 'idle') body.slide = null;
      if (body.mode === 'fall') {
        body.vy -= 620 * dt;
        body.y += body.vy * dt;
        if (!calm.matches) body.spin += dt * 7 * -body.face;
      }
      const floor = Core.floorOf(game);
      const goal = game.status === 'over' ? floor * STEP_Y : body.moving ? body.moving.y : body.y;
      cam.y += (goal - cam.y) * (1 - Math.exp(-dt * 9));
      altitude += ((floor + base) * RISE - altitude) * (1 - Math.exp(-dt * 3));
      shake = Math.max(0, shake - dt);
      for (const p of particles) {
        p.age += dt;
        p.vy -= p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      particles = particles.filter((p) => p.age < p.life);
      for (const p of popups) p.age += dt;
      popups = popups.filter((p) => p.age < 1);
      // 음식에서 오르는 김: 뜨거울수록 자주
      if (!calm.matches && game.status !== 'over' && Math.random() < dt * (1 + game.gauge * 6)) {
        particles.push({
          x: body.x - body.face * (6 + Math.random() * 6), y: body.y + 20, vx: (Math.random() - 0.5) * 6, vy: 16, g: -8,
          life: 0.7, age: 0, size: 2, color: 'rgba(255,248,236,.75)',
        });
      }
    }

    function drawTiled(img, y, offset) {
      let x = -wrap(offset, img.width);
      for (; x < view.w; x += img.width) g.drawImage(img, Math.round(x), Math.round(y));
    }

    function drawBackdrop() {
      const lift = ((cam.y / STEP_Y) + base) * RISE * 12;
      const { stops, night } = skyAt(altitude);
      const bands = 26;
      const bh = Math.ceil(view.h / bands);
      for (let i = 0; i < bands; i++) {
        const p = (i / (bands - 1)) * (stops.length - 1);
        const k = Math.min(stops.length - 2, Math.floor(p));
        g.fillStyle = css(mix(stops[k], stops[k + 1], p - k));
        g.fillRect(0, i * bh, view.w, bh);
      }

      if (night > 0.05) {
        const cell = 34;
        const ox = cam.x * 0.04;
        const oy = -lift * 0.05;
        const x0 = Math.floor(ox / cell);
        const y0 = Math.floor(oy / cell);
        for (let cy = y0; cy <= y0 + Math.ceil(view.h / cell) + 1; cy++) {
          for (let cx = x0; cx <= x0 + Math.ceil(view.w / cell) + 1; cx++) {
            const h = hash(cx, cy, 5);
            if (h > 0.6) continue;
            const twinkle = calm.matches ? 1 : 0.65 + 0.35 * Math.sin(time * 2 + h * 60);
            g.globalAlpha = night * twinkle;
            g.fillStyle = h < 0.1 ? '#ffe08a' : '#fff8ec';
            const s = h < 0.14 ? 2 : 1;
            g.fillRect(Math.round(cx * cell + hash(cx, cy, 6) * cell - ox), Math.round(cy * cell + hash(cx, cy, 7) * cell - oy), s, s);
          }
        }
        g.globalAlpha = 1;
      }

      const ground = view.h * view.anchor;
      const place = (img, fx, y, alpha) => {
        if (alpha <= 0 || y > view.h || y < -80) return;
        g.globalAlpha = Math.min(1, alpha);
        g.drawImage(img, Math.round(view.w * fx - img.width / 2 - cam.x * 0.02), Math.round(y));
        g.globalAlpha = 1;
      };
      place(sun, 0.74, ground - 196 + lift * 0.16, 1);
      if (altitude < 700) place(moon, 0.27, view.h * 0.3 + (altitude - 230) * 0.35, (altitude - 90) / 60);
      place(planet, 0.75, view.h * 0.3 + (altitude - 1050) * 0.2, (altitude - 860) / 80);

      const fy = ground - 226 + lift * 0.1;
      if (fy < view.h) {
        drawTiled(farDay, fy, cam.x * 0.06 + 140);
        if (night > 0) {
          g.globalAlpha = night;
          drawTiled(farNight, fy, cam.x * 0.06 + 140);
          g.globalAlpha = 1;
        }
      }
      const ny = ground - HILL_BASE + 74 + lift * 0.2;
      if (ny < view.h) {
        drawTiled(hillDay, ny, cam.x * 0.18 + 60);
        if (night > 0) {
          g.globalAlpha = Math.min(1, night * 1.25);
          drawTiled(hillNight, ny, cam.x * 0.18 + 60);
          g.globalAlpha = 1;
        }
      }

      // 구름: 높이 올라갈수록 많아졌다가 우주에서는 사라진다
      const cw = 120;
      const ch = 74;
      const par = 0.32;
      const ox = cam.x * par + (calm.matches ? 0 : time * 3);
      const x0 = Math.floor((ox - 90) / cw);
      const bottom = Math.floor((lift * par - view.h * (1 - view.anchor)) / ch) - 1;
      const top = Math.ceil((lift * par + view.h * view.anchor) / ch) + 1;
      for (let cy = bottom; cy <= top; cy++) {
        const alt = (cy * ch) / par / 12;
        const density = alt < 40 ? 0 : alt < 380 ? 0.28 : alt < 860 ? 0.7 : 0;
        if (!density) continue;
        for (let cx = x0; cx <= x0 + Math.ceil(view.w / cw) + 2; cx++) {
          if (hash(cx, cy, 1) > density) continue;
          const img = clouds[Math.floor(hash(cx, cy, 2) * clouds.length)];
          g.globalAlpha = 0.72 - night * 0.52;
          g.drawImage(
            img,
            Math.round(cx * cw + hash(cx, cy, 3) * 40 - ox),
            Math.round(view.h * view.anchor - (cy * ch + hash(cx, cy, 4) * 40 - lift * par)),
          );
        }
      }
      g.globalAlpha = 1;
    }

    function drawGround() {
      const y = sy(0) + 3;
      if (base || y > view.h) return;
      for (let gy = y + 6; gy < view.h; gy += stoneWall.height) drawTiled(stoneWall, gy, cam.x);
      g.fillStyle = INK;
      g.fillRect(0, y - 1, view.w, 8);
      g.fillStyle = '#6b6472';
      g.fillRect(0, y, view.w, 6);
      g.fillStyle = '#8a8390';
      g.fillRect(0, y, view.w, 1);
      g.drawImage(lamp, sx(-96), y - 71);
      g.drawImage(scooter, sx(-62), y - 18);
    }

    /** 발판 한 층. sw: 지금 단단한 색(0 빨강, 1 파랑), p: 신호등 상태 */
    function drawFloor(game, sec, r, { sw, p }, reached, hideBelow) {
      const floor = sec.base + r;
      const y = sy(floor * STEP_Y);
      if (y < -60 || y > view.h + 60) return;
      sec.rows[r].forEach((cell, col) => {
        if (!cell || (cell.type === 'start' && r === 0 && floor > 0)) return; // 구간 첫 칸은 앞 구간의 배달지다
        const x = sx(colX(col));
        const left = x - TILE / 2;
        const { type } = cell;
        if (type === 'door') g.drawImage(reached ? doorOpen : doorShut, x - 14, y - 32);
        if (type === 'gate') g.drawImage(opened.has(`${floor},${col}`) ? gateOpen : gateShut, x - 12, y - 25);
        const beat = calm.matches ? 0 : Math.floor(time * 8) % 4;
        const paintKey = { red: 'red', blue: 'blue', sigA: 'sig', sigB: 'sig' }[type];
        const under = floor === hideBelow && x === sx(body.x); // 지금 밟고 있는 발판은 꺼져도 단단하게 그린다
        if (paintKey) g.drawImage(under || Core.solid(type, sw, p) ? solid[paintKey] : ghost[paintKey], left, y - 1);
        else if (belts[type]) {
          g.drawImage(belts[type][beat], left, y - 1);
          g.drawImage(beltSign[type], x - 6, y - 15);
        } else g.drawImage(type === 'ice' ? iceTile : tiles[zoneOf(game, floor)], left, y - 1);
        if (type === 'warp') g.drawImage(portals[cell.pair].warp[beat], x - 10, y - 22);
        if (type === 'exit') g.drawImage(portals[cell.pair].exit, x - 10, y - 22);
        if (type === 'spring') g.drawImage(spring, x - 7, y - 8);
        if (type === 'switch') g.drawImage(switchArt, x - 8, y - 6);
        const float = calm.matches ? 0 : Math.round(Math.sin(time * 4 + floor + col));
        if (cell.key && !opened.has(`${floor},${col}`)) g.drawImage(keyArt, x - 6, y - 14 + float);
        if (cell.coin) g.drawImage(coin, x - 4, y - 14 + float);
      });
    }

    function drawTower(game) {
      // 양옆 비계 기둥: 여기까지가 오를 수 있는 폭
      const edge = (MID + 0.5) * STEP_X + 4;
      const foot = Math.min(view.h, sy(0) + 4);
      g.globalAlpha = 0.2;
      g.fillStyle = INK;
      g.fillRect(sx(-edge), 0, edge * 2, foot);
      g.globalAlpha = 1;
      for (const x of [sx(-edge) - 2, sx(edge) - 1]) {
        g.fillStyle = INK;
        g.fillRect(x, 0, 4, foot);
        g.fillStyle = '#c9d3d8';
        g.fillRect(x + 1, 0, 1, foot);
        g.fillStyle = '#8595a1';
        g.fillRect(x + 2, 0, 1, foot);
      }

      const now = Core.section(game);
      const here = game.node.row;
      const done = game.reason === 'clear';
      const fogFrom = now.order === 'fog' ? now.base + here + Core.CONFIG.fogView : Infinity;
      for (let k = Math.min(game.sections.length - 1, game.at + 1); k >= Math.max(0, game.at - 1); k--) {
        const sec = game.sections[k];
        for (let r = sec.length; r >= 0; r--) {
          if (sec.base + r > fogFrom) continue;
          if (preview && sec.base + r > 3) continue; // 첫 화면에서는 제목을 가리지 않게 아래층만
          const passed = k < game.at || (k === game.at && r < here);
          g.globalAlpha = passed ? 0.4 : 1;
          drawFloor(game, sec, r, k === game.at ? game.node : { sw: 0, p: 0 }, k < game.at || done, now.base + here);
        }
      }
      g.globalAlpha = 1;

      if (preview) return;
      if (fogFrom < now.base + now.length) {
        // 안개: 보이는 층 위를 뿌옇게 덮는다
        const line = sy((fogFrom + 0.45) * STEP_Y);
        for (let i = 0; i < 4; i++) {
          g.globalAlpha = 0.3 + i * 0.18;
          g.fillStyle = '#dfe6ea';
          g.fillRect(sx(-edge) + 2, i === 3 ? 0 : line - 6 - i * 6, edge * 2 - 3, i === 3 ? Math.max(0, line - 24) : 6);
        }
        g.globalAlpha = 1;
      }
      if (game.hint > 0 && game.status === 'playing') {
        const hop = calm.matches ? 0 : Math.round(Math.abs(Math.sin(time * 5)) * 3);
        Core.hintPath(game).forEach((step, i) => {
          g.globalAlpha = 1 - i * 0.22;
          g.drawImage(pointer, sx(colX(step.col)) - 6, sy(step.row * STEP_Y) - 34 - hop);
        });
        g.globalAlpha = 1;
      }
      if (done || fogFrom < now.base + now.length) return;
      const doorY = sy((now.base + now.length) * STEP_Y);
      const bob = calm.matches ? 0 : Math.round(Math.sin(time * 5));
      g.drawImage(bubble, sx(colX(now.endCol)) - 12, doorY - 56 + bob);
      g.drawImage(foods[game.food].art, sx(colX(now.endCol)) - 8, doorY - 53 + bob);
    }

    function drawBody() {
      const frame = locked ? 'shadow' : body.mode === 'frozen' ? 'frozen' : body.moving || body.mode === 'fall' ? 'step' : 'idle';
      const img = character.frames[frame];
      const x = sx(body.x);
      const y = sy(body.y);
      if (y > view.h + 60 || (body.moving && body.moving.hidden)) return;
      g.save();
      g.translate(x, y);
      if (body.spin) {
        g.translate(0, -12);
        g.rotate(Math.round(body.spin / 0.4) * 0.4);
        g.translate(0, 12);
      }
      g.scale(body.face, 1);
      g.drawImage(img, -FRAME.px - 8, -FRAME.py - 20);
      g.restore();
      if (holding && body.mode !== 'fall') g.drawImage(keyArt, x - 6, y - (['auntie', 'penguin'].includes(character.id) ? 41 : 34));
    }

    function label(text, x, y, color, alpha) {
      g.globalAlpha = alpha;
      g.font = '12px Galmuri, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = INK;
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [0, 2]]) g.fillText(text, x + ox, y + oy);
      g.fillStyle = color;
      g.fillText(text, x, y);
      g.globalAlpha = 1;
    }

    function draw(game) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (shake > 0 && !calm.matches) {
        g.translate(Math.round((Math.random() - 0.5) * shake * 14), Math.round((Math.random() - 0.5) * shake * 14));
      }
      drawBackdrop();
      drawGround();
      holding = game.node.key > 0;
      drawTower(game);
      drawBody();
      for (const p of particles) {
        g.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2);
        g.fillStyle = p.color;
        g.fillRect(sx(p.x), sy(p.y), p.size, p.size);
      }
      g.globalAlpha = 1;
      for (const p of popups) label(p.text, sx(p.x), sy(p.y + Math.min(1, p.age * 3) * 10), p.color, Math.min(1, (1 - p.age) * 3));
    }

    return {
      resize, reset, handle, update, draw,
      /** 발이 놓일 화면 높이(0~1). 조작 버튼과 설명 상자에 가리지 않게 main.js가 정한다 */
      setStand(ratio, isPreview) {
        view.stand = ratio;
        preview = isPreview;
      },
      setCharacter(ch, isLocked) {
        character = ch;
        locked = isLocked;
      },
    };
  }

  window.Render = { create, zoneIndex, zoneOf, ZONES, STEP_Y, samples };
})();
