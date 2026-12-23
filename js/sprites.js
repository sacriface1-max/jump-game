/*
 * 도트 그림 모음. 글자 하나 = 픽셀 하나, 글자별 색은 PALETTE에 있다.
 * 그림을 바꾸고 싶으면 문자열만 고치면 된다. ('.'은 투명)
 */
(function () {
  const PALETTE = {
    k: '#2b1d2e', w: '#fff8ec', W: '#d9cfc6',
    s: '#ffcfa3', S: '#e8a878', p: '#ff8fa0',
    r: '#e8402f', R: '#b0262a', o: '#f6923a', O: '#cf6a22',
    y: '#ffcf3f', Y: '#d99b1e', g: '#c9d3d8', G: '#8595a1',
    b: '#2f6fb3', B: '#214f88', t: '#7fdcd0', T: '#46a69f',
    h: '#4a3140', H: '#6d4b57', v: '#8c5bb0', V: '#6a3f8d',
    n: '#8a5a3a', N: '#5f3b28', e: '#1f9d6b', E: '#13704d',
    m: '#ffb3c7', M: '#e37a9b',
  };

  // ---- 캐릭터 몸통(16x16)과 다리 두 동작(16x4) ----
  const rider = {
    body: [
      '....kkkkkk......',
      '...krrrrrrkk....',
      '..krrwwrrrrrk...',
      '..krwrrrrrrrk...',
      '..krrrrrrrrrrk..',
      '..krrkkkkkkkkkk.',
      '..krkssssssk....',
      '..krkssksskk....',
      '..kRkssksskk....',
      '...kksssssSk....',
      '...kyyykkkk.....',
      '..kbbbbbbbbk....',
      '..kbBbbbbbssk...',
      '..kyyyyyyyykk...',
      '..kbbbbbbbbk....',
      '...kkkkkkkk.....',
    ],
    idle: [
      '...kGGkkGGk.....',
      '...kGGkkGGk.....',
      '...kwwwkwwwk....',
      '...kkkkkkkkk....',
    ],
    step: [
      '..kGGGkGGGGk....',
      '.kGGkk..kGGGk...',
      '.kwwk....kwwwk..',
      '.kkkk....kkkkk..',
    ],
  };

  const auntie = {
    body: [
      '....kkkkkk......',
      '..kkhhhhhhkk....',
      '.khhHhhhHhhhk...',
      '.khhhhhhhhhhhk..',
      'khHhhhhhhhhHhk..',
      'khhhhhsssshhhk..',
      'khhhhssssssshk..',
      '.khhssksskskk...',
      '.khhssksskssk...',
      '..kkpsssspsk....',
      '..kkmssssmkk....',
      '.kmmwmmmmwmk....',
      '.kmmmmmwmmssk...',
      '.kmwmmmmmmkk....',
      '..kmmmwmmmk.....',
      '..kvvvvvvvvk....',
    ],
    idle: [
      '..kvvyvvvyvk....',
      '..kvvvkkvvvk....',
      '...kwwk.kwwk....',
      '...kkkk.kkkk....',
    ],
    step: [
      '.kvvyvvvyvvvk...',
      '.kvvvk..kvvvvk..',
      '.kwwk....kkwwk..',
      '.kkkk.....kkkk..',
    ],
  };

  const cat = {
    body: [
      '..kk......kk....',
      '..kokk..kkok....',
      '..kpookkoopk....',
      '..koOooooOok....',
      '.kooOoOoOoook...',
      '.kooooooooook...',
      '.koookooookok...',
      '.koookooookok...',
      '.koowwwppwwok...',
      '.koowwwwwwwok...',
      '..kkowwwwwkk....',
      '...krrrrrrk.....',
      '..kooowwwook....',
      '..koOowwwwook...',
      '..kooowwwokk....',
      '..koOoowwok.....',
    ],
    idle: [
      '...kookkook.....',
      '...kookkook.....',
      '...kwwkkwwwk....',
      '...kkkkkkkkk....',
    ],
    step: [
      '..koookkoook....',
      '.kook....kook...',
      '.kwwk....kwwwk..',
      '.kkkk....kkkkk..',
    ],
  };

  const robot = {
    body: [
      '......kkk.......',
      '......kyk.......',
      '......kkk.......',
      '..kkkkkkkkkkk...',
      '.kwwwwwwwwwwgk..',
      '.kwkkkkkkkkkgk..',
      '.kwkkktkktkkgk..',
      '.kwkkktkktkkgk..',
      '.kwkkkkkkkkkgk..',
      '.kggggggggggGk..',
      '..kkkkkkkkkkk...',
      '.kwwwwwwwwwwgk..',
      '.kwooooooooogk..',
      '.kwoowwoooOogk..',
      '.kwooooooooogk..',
      '.kggggggggggGk..',
    ],
    idle: [
      '..kkkkkkkkkkk...',
      '..kGGkkkkkGGk...',
      '.kGggGk.kGggGk..',
      '..kkkk...kkkk...',
    ],
    step: [
      '..kkkkkkkkkkk...',
      '..kGGkk.kkGGk...',
      '.kGGgGk.kGgGGk..',
      '..kkkk...kkkk...',
    ],
  };

  const spirit = {
    body: [
      '......kkk.......',
      '.....kwwwk......',
      '....kkwwwkk.....',
      '...kwwwwwwwk....',
      '..kwwwsssswwk...',
      '..kwwssssssk....',
      '..kwwswwswwk....',
      '..kwwsskssk.....',
      '..kwwpsssspk....',
      '..kwwwwwwwwk....',
      '..kkwwwwwwwk....',
      '.kttkwwwwwktk...',
      '.ktttkwwwkttk...',
      '.ktTttkwwktssk..',
      '.ktTtttkwktkk...',
      '.kyyyyyyyyyyk...',
    ],
    idle: [
      '.kttttTttttTk...',
      '.kttttTttttTk...',
      '..kkkkkkkkkk....',
      '...kNNk.kNNk....',
    ],
    step: [
      '.ktttTttttttk...',
      'kttttTtttttTk...',
      '.kkkkkkkkkkk....',
      '.kNNk....kNNk...',
    ],
  };

  const penguin = {
    body: [
      '................',
      '....kkkkkkk.....',
      '...kBBBBBBBk....',
      '..kBbBBBBBBBk...',
      '..kBBwwBBwwBk...',
      '..kBwkwwwkwwk...',
      '..kBwkwoowkwk...',
      '..kBwwooooowk...',
      '..kBBwwwoowwk...',
      '..kkrrrrrrrkk...',
      '.kBBrRrrrrrBBk..',
      '.kBBwwwwwrrBBk..',
      '.kBBwwwwwrRwBk..',
      '.kBkwwwwwwwwkk..',
      '..kkwwwwwwwWk...',
      '...kwwwwwwWWk...',
    ],
    idle: [
      '...kWwwwwWWk....',
      '....kkkkkkkk....',
      '...koookoook....',
      '...kkkkkkkkk....',
    ],
    step: [
      '...kWwwwwWWk....',
      '...kkkkkkkkk....',
      '..koook..koook..',
      '..kkkkk..kkkkk..',
    ],
  };

  const ninja = {
    body: [
      '....kkkkkkk.....',
      '...kvVVVVVVk....',
      '..kvVVVVVVVVk...',
      '..kVVVVVVVVVk...',
      'kkkrrrrrrrrrk...',
      'rRkRRRRRRRRRk...',
      'kRrksssssssk....',
      '.rkVsskssksk....',
      '.kkVsskssksk....',
      '..kVVVVVVVVk....',
      '...kVVVVVVk.....',
      '..kkVVvVVVkk....',
      '..kVVVvvVVVVk...',
      '..kVVVVvvVssk...',
      '..krrrrrrrrkk...',
      '..kVVVVVVVVk....',
    ],
    idle: [
      '...kVVkkVVk.....',
      '...kVVkkVVk.....',
      '...khhhkhhhk....',
      '...kkkkkkkkk....',
    ],
    step: [
      '..kVVVkVVVVk....',
      '.kVVkk..kVVVk...',
      '.khhk....khhhk..',
      '.kkkk....kkkkk..',
    ],
  };

  const astro = {
    body: [
      '....kkkkkkk.....',
      '..kkwwwwwwwkk...',
      '.kwwwwwwwwwwwk..',
      '.kwwkkkkkkkkkk..',
      '.kwkBtBBBBBBBk..',
      '.kwktBssssssBk..',
      '.kWkBsskssksBk..',
      '.kWkBsskssksBk..',
      '.kWkBBssssssBk..',
      '.kWWkkkkkkkkk...',
      '..kkWWWWWWWk....',
      '..kwkkkkkkkk....',
      '..kwwwwrrwwwk...',
      '..kWwwwbbwwwk...',
      '..kooooooookk...',
      '..kwwwwwwwwk....',
    ],
    idle: [
      '...kwwkkwwk.....',
      '...kWWkkWWk.....',
      '...koookoook....',
      '...kkkkkkkkk....',
    ],
    step: [
      '..kwwwkwwwwk....',
      '.kWWkk..kwwwk...',
      '.kook....koook..',
      '.kkkk....kkkkk..',
    ],
  };

  // ---- 들고 다니는 물건. x, y는 몸통 왼쪽 위 기준 위치 ----
  const BOX = [
    '...kkkkk...',
    '...k...k...',
    'kkkkkkkkkkk',
    'kwwggggggGk',
    'kwgggggggGk',
    'kggkkkkkgGk',
    'kgggggggGGk',
    'kgggggggGGk',
    'kGGGGGGGGGk',
    'kkkkkkkkkkk',
  ];
  const TRAY = [
    '....kkkkkkkk....',
    '...kwwrwwrwwk...',
    '...kkwwwwwwkk...',
    '..kyyykkkkrrrk..',
    '.kwwwwwkkwwwwwk.',
    '..kwwwkggkwwwk..',
    'kkkkkkkkkkkkkkkk',
    'kwggggggggggggGk',
    '.kkkkkkkkkkkkkk.',
  ];
  const BUNDLE = [
    '.kk...kk.',
    'kmmk.kmmk',
    '.kmmkmmk.',
    '..kMmMk..',
    '.kmmmmmk.',
    'kmmMmmMmk',
    'kmmmmmmMk',
    'kmMmmMmMk',
    '.kMMMMMk.',
    '..kkkkk..',
  ];
  const STAFF = [
    '..kkk.',
    '.knnnk',
    'knkknk',
    'knk.k.',
    'knk...',
    '.knk..',
    '.knk..',
    '.knk..',
    '.knk..',
    '.knk..',
    '.knk..',
    '.knk..',
    '.knk..',
    '.knk..',
    '.knk..',
    '.kNk..',
    '.kNk..',
    '.kNk..',
    '..k...',
  ];

  const TANK = [
    '.kkkkk.',
    'kGgggGk',
    'kGgggGk',
    'krrrrrk',
    'kGgggGk',
    'kGgggGk',
    '.kkkkk.',
  ];

  // 이름, 가격, 능력은 content.js에 있다
  const LOOKS = {
    rider: { art: rider, item: { art: BOX, x: -6, y: 8, back: true } },
    auntie: { art: auntie, item: { art: TRAY, x: -2, y: -7, back: false } },
    penguin: { art: penguin, item: { art: TRAY, x: -1, y: -6, back: false } },
    cat: { art: cat, item: { art: BUNDLE, x: -5, y: 7, back: true } },
    ninja: { art: ninja, item: { art: BUNDLE, x: -6, y: 8, back: true } },
    robot: { art: robot, item: null },
    spirit: { art: spirit, item: { art: STAFF, x: 11, y: 1, back: false } },
    astro: { art: astro, item: { art: TANK, x: -3, y: 10, back: true } },
  };

  // ---- 음식 아이콘 (16x14) ----
  const FOOD_ART = {
    jjajang: [
      '..........kk....',
      '.........knk.kk.',
      '........knk.knk.',
      '..kkkkkknkkknkk.',
      '.kNNhNNnNNhnNNk.',
      'kNhNNeeNNhNNhNNk',
      'kkNNeeeeNNhNNNkk',
      'kwkkkkkkkkkkkkWk',
      'kwwwwwwwwwwwwWWk',
      '.kwbwbwbwbwbWWk.',
      '.kwwwwwwwwwwWk..',
      '..kkwwwwwwWkk...',
      '....kkkkkkk.....',
      '................',
    ],
    chicken: [
      '.....kkkkk......',
      '...kkooooOkk....',
      '..kooyooooOOk...',
      '.kooyoooOooOk...',
      '.koooooooooOOk..',
      '.koOoooyooooOk..',
      '.koooooooooOk...',
      '..kOooOoooOOk...',
      '...kOOoooOkk....',
      '....kkkOOkkk....',
      '.......kkkwwkk..',
      '.........kwwwwk.',
      '..........kwkwk.',
      '...........k.k..',
    ],
    tteokbokki: [
      '................',
      '....kkk..kkk....',
      '...krrrkkwwyk...',
      '..kkrRrrkwyywkk.',
      '.krrkrrRkkwwkrrk',
      '.kRrrkkrrrkkrrRk',
      'kkkkkkkkkkkkkkkk',
      'keeweeeweeeweeEk',
      'keweeeweeeweeeEk',
      '.keeeweeeweeeEk.',
      '.kweeeweeeweeEk.',
      '..kEEEEEEEEEEk..',
      '...kkkkkkkkkk...',
      '................',
    ],
    gukbap: [
      '....g...g...g...',
      '...g...g...g....',
      '....g...g...g...',
      '..kkkkkkkkkkkk..',
      '.kwwewwRRwwewwk.',
      'kwwwRRwwwweewwwk',
      'kkkkkkkkkkkkkkkk',
      'kHhhhhhhhhhhhhhk',
      'kkhHhhhhhhhhhhkk',
      '.khHhhhhhhhhhhk.',
      '.khhhhhhhhhhhhk.',
      '..kkhhhhhhhhkk..',
      '....kkkkkkkk....',
      '................',
    ],
    pizza: [
      '................',
      '.kkkkkkkkkkkkkk.',
      'knnnnnnnnnnnnnnk',
      'kOoooooooooooooK',
      '.kyyyyyyyrryyyk.',
      '.kyrryyyyrryyk..',
      '..krryyeyyyyyk..',
      '..kyyyyyyyyyk...',
      '...kyyyrryyyk...',
      '...kyeyrryyk....',
      '....kyyyyyk.....',
      '....kyyykk......',
      '.....kyk........',
      '......k.........',
    ].map((r) => r.replace('K', 'k')),
    kimbap: [
      '................',
      '................',
      '...kkkk..kkkk...',
      '..kEEEEkkEEEEk..',
      '.kEwwwwEEwwwwEk.',
      '.kEwyrwEEwyrwEk.',
      '.kEweowEEweowEk.',
      '.kEwwwwEEwwwwEk.',
      '..kEEEEkkEEEEk..',
      'kkkkkkkkkkkkkkkk',
      'kwwwwwwwwwwwwwWk',
      '.kWWWWWWWWWWWWk.',
      '..kkkkkkkkkkkk..',
      '................',
    ],
    mandu: [
      '................',
      '.....g...g......',
      '....g...g.......',
      '....kkkkkkkk....',
      '..kkwwwwwwwwkk..',
      '.kwwWwWwwWwWwwk.',
      'kwwwwWwWWwWwwwwk',
      'kwWwwwwwwwwwwWwk',
      'kWwwwwwwwwwwwwWk',
      '.kkWWWWWWWWWWkk.',
      'kkkkkkkkkkkkkkkk',
      'knOnOnOnOnOnOnNk',
      'kNnNnNnNnNnNnNNk',
      '.kkkkkkkkkkkkkk.',
    ],
    burger: [
      '................',
      '....kkkkkkkk....',
      '..kkooooooookk..',
      '.koowoowoowoook.',
      '.kooooooooooook.',
      'kkkkkkkkkkkkkkkk',
      'keewweeewweeewek',
      '.kyyrryyrryyrrk.',
      'kNNNNNNNNNNNNNNk',
      'kkkkkkkkkkkkkkkk',
      '.koooooooooooOk.',
      '..kOOOOOOOOOOk..',
      '...kkkkkkkkkk...',
      '................',
    ],
    bungeo: [
      '................',
      '................',
      '....kkkkkk...kk.',
      '..kkooooookkkok.',
      '.kooOoOoOoookook',
      'koookoOoOoOooOok',
      'kooooooOoOoOoook',
      'koooooOoOoOooOok',
      '.kooOoOoOoookook',
      '..kkoooooookkkok',
      '....kkkkkkk..kk.',
      '................',
      '................',
      '................',
    ],
    ramyun: [
      '...g...g...g....',
      '....g...g...g...',
      '...g...g...g....',
      '..kkkkkkkkkkkk..',
      '.koyoyoyyoyoyok.',
      'koyyowwyoyeyyoyk',
      'kkkkkkkkkkkkkkkk',
      'kyYYYYYYYYYYYYyk',
      'kkyYYYYYYYYYYykk',
      '.kyyYYYYYYYYyyk.',
      '.kYyyyyyyyyyyYk.',
      '..kYYYYYYYYYYk..',
      '...kkkkkkkkkk...',
      '................',
    ],
  };

  const FOOD_NAMES = {
    jjajang: '짜장면', chicken: '치킨', tteokbokki: '떡볶이', gukbap: '국밥', pizza: '피자',
    kimbap: '김밥', mandu: '만두', burger: '햄버거', bungeo: '붕어빵', ramyun: '라면',
  };

  const COIN = [
    '..kkkk..',
    '.kyyyyk.',
    'kywyyyYk',
    'kyyYYyYk',
    'kyyYYyYk',
    'kyyyyyYk',
    '.kYYYYk.',
    '..kkkk..',
  ];

  const KEY = [
    '..kkk.......',
    '.kyyykkkkkk.',
    'kyykyyyyyyyk',
    'kykkkyyyyyYk',
    'kyykyykkykYk',
    '.kYYYk.kYkYk',
    '..kkk...k.k.',
  ];
  const LOCK = [
    '...kkkkkk...',
    '..kggggggk..',
    '.kggkkkkggk.',
    '.kgk....kgk.',
    'kkkkkkkkkkkk',
    'kywyyyyyyyyk',
    'kyyyykkyyyYk',
    'kyyyykkyyyYk',
    'kyyyyykyyyYk',
    'kYYYYYYYYYYk',
    'kkkkkkkkkkkk',
  ];
  const SPRING = [
    'kkkkkkkkkkkkkk',
    'koooooooooooOk',
    'kkkkkkkkkkkkkk',
    '..kwwkkkkwwk..',
    '...kkggggkk...',
    '..kwwkkkkwwk..',
    '...kkggggkk...',
    '..kwwkkkkwwk..',
  ];
  const SWITCH = [
    '...kkkkkkkkkk...',
    '..krrrrrbbbbbk..',
    '.krrwrrrbbwbbbk.',
    '.kRRRRRRBBBBBBk.',
    'kkkkkkkkkkkkkkkk',
    'kggggggggggggggk',
  ];

  const MAP = [
    'kkkk.kkkkkkkkk',
    'kwwwkwwwwkWWWk',
    'kwewkwwrwkwWWk',
    'kwewkwrrrkwwWk',
    'kweekwwrwkwwWk',
    'kwwekwewwkewWk',
    'kwwekwewwkewWk',
    'kwweeeewwkeeWk',
    'kwwwkwwwwkWWWk',
    'kkkk.kkkkkkkkk',
  ];
  const PACK = [
    '.kkkkkkkkkk.',
    'krrrrrrrrrRk',
    'krrrryrrrrRk',
    'krrryyrrrrRk',
    'krryyyyrrrRk',
    'krryywyyrrRk',
    'krryywwyrrRk',
    'krrryyyrrrRk',
    'krrrrrrrrrRk',
    '.kkkkkkkkkk.',
  ];

  const SCOOTER = [
    '.................kkk......',
    '................kGkkk.....',
    '................kk.kwk....',
    '.kkkkkkkkkk......kkkk.....',
    '.krrrrrrrRk......krrk.....',
    '.krwwrwwrRk......krrk.....',
    '.krrrrrrrRk.......krrk....',
    '.krrrrrrrRk.......krrk....',
    '.kkkkkkkkkkkkkkk..krrk....',
    '..krrrrkhhhhhhhk..krrrk...',
    '..krrrrrkkkkkkkkkkkrrrk...',
    '.krrrrrrrrrrrrrrrrrrRkkk..',
    '.kRRRkkkkRRRRRRRRRRkkkkkk.',
    '..kkkGGGkkkkkkkkkkkkGGGkk.',
    '...kGgggGk.......kkGgggGk.',
    '...kGgwgGk........kGgwgGk.',
    '...kGgggGk........kGgggGk.',
    '....kGGGk..........kGGGk..',
    '.....kkk............kkk...',
  ];

  // ---- 그림 문자열 -> 캔버스 ----
  function paint(rows, map) {
    const h = rows.length;
    const w = Math.max(...rows.map((r) => r.length));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const color = PALETTE[row[x]];
        if (!color) continue;
        g.fillStyle = map ? map(color) : color;
        g.fillRect(x, y, 1, 1);
      }
    });
    return c;
  }

  // 식었을 때 쓰는 푸른 버전
  function frozen(hex) {
    const n = parseInt(hex.slice(1), 16);
    const l = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
    const mix = (a, b) => Math.round(a + (b - a) * l);
    return `rgb(${mix(28, 214)},${mix(52, 240)},${mix(104, 255)})`;
  }

  // 여백을 둔 한 장(36x34)에 몸통 + 다리 + 물건을 합친다. 발바닥 중앙 = (PX+8, PY+20)
  const FRAME = { w: 36, h: 34, px: 10, py: 13 };
  function compose(ch, legs, map) {
    const c = document.createElement('canvas');
    c.width = FRAME.w;
    c.height = FRAME.h;
    const g = c.getContext('2d');
    const bob = legs === 'step' ? -1 : 0;
    const item = () => {
      if (!ch.item) return;
      g.drawImage(paint(ch.item.art, map), FRAME.px + ch.item.x, FRAME.py + ch.item.y + bob);
    };
    if (ch.item && ch.item.back) item();
    g.drawImage(paint(ch.art[legs], map), FRAME.px, FRAME.py + 16);
    const body = paint(ch.art.body, map);
    g.drawImage(body, FRAME.px, FRAME.py); // 몸이 1픽셀 뜰 때 허리에 틈이 생기지 않게 먼저 깔아 둔다
    if (bob) {
      g.clearRect(FRAME.px, FRAME.py, 16, 14);
      if (ch.item && ch.item.back) item();
      g.drawImage(body, FRAME.px, FRAME.py + bob);
    }
    if (ch.item && !ch.item.back) item();
    return c;
  }

  const characters = window.Content.CHARACTERS.map((info) => ({ ...info, ...LOOKS[info.id] })).map((ch) => ({
    id: ch.id,
    name: ch.name,
    price: ch.price,
    perk: ch.perk,
    text: ch.text,
    frames: {
      idle: compose(ch, 'idle'),
      step: compose(ch, 'step'),
      frozen: compose(ch, 'idle', frozen),
      shadow: compose(ch, 'idle', () => '#2b1d2e'),
    },
  }));

  const foods = {};
  for (const id of Object.keys(FOOD_ART)) {
    foods[id] = { id, name: FOOD_NAMES[id], art: paint(FOOD_ART[id]) };
  }

  window.Sprites = {
    PALETTE, FRAME, characters, foods, coin: paint(COIN), key: paint(KEY), lock: paint(LOCK), spring: paint(SPRING), switch: paint(SWITCH), map: paint(MAP), pack: paint(PACK), scooter: paint(SCOOTER), paint,
  };
})();
