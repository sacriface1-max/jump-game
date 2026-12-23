/* 게임 진행: 입력, 메뉴, 저장, 화면 표시를 이어 준다. */
(function () {
  const { Core, Sprites, Render, Sound } = window;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'sikgi-jeone/v1';
  const TIPS = {
    first: '위를 먼저 보고 길을 고르세요',
    ice: '얼음: 가던 쪽으로 한 층 더 갑니다',
    key: '자물쇠: 열쇠를 먼저 주우세요',
    switch: '스위치: 빨강과 파랑이 바뀝니다',
    spring: '용수철: 곧장 두 층 위로 갑니다',
  };
  const won = (coins) => `${(coins * Core.CONFIG.coinValue).toLocaleString('ko-KR')}원`;

  // ---- 저장 (이 브라우저에만 남는다) ----
  const save = { bestFloor: 0, coins: 0, owned: ['rider'], pick: 'rider', muted: false, plays: 0 };
  try {
    const old = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    for (const key of ['bestFloor', 'coins', 'plays']) if (Number.isFinite(old[key])) save[key] = old[key];
    if (Array.isArray(old.owned)) save.owned = [...new Set(['rider', ...old.owned])];
    if (save.owned.includes(old.pick)) save.pick = old.pick;
    save.muted = old.muted === true;
  } catch { /* 저장된 값을 못 읽으면 새로 시작 */ }
  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch { /* 시크릿 모드 등: 저장 없이 진행 */ }
  }

  const scene = Render.create($('scene'));
  let game = Core.createGame(newSeed());
  let browsing = Math.max(0, Sprites.characters.findIndex((c) => c.id === save.pick));
  let endTimer = 0;
  let toastTimer = 0;

  function newSeed() {
    return (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
  }
  const screen = () => document.body.dataset.screen;
  const show = (name) => {
    document.body.dataset.screen = name;
    settle();
  };
  /** 캐릭터가 버튼이나 설명 상자 바로 위에 서도록 화면을 맞춘다 */
  function settle() {
    const now = screen();
    if (now === 'title' || now === 'info') scene.setStand(0.6, true);
    if (now !== 'play') return;
    const top = $('pads').getBoundingClientRect().top;
    scene.setStand(Math.max(0.5, Math.min(0.78, (top - 14) / window.innerHeight)), false);
  }
  function tip(text) {
    $('tip').textContent = text;
    settle();
  }

  // ---- 첫 화면 ----
  function openTitle() {
    clearTimeout(endTimer);
    game = Core.createGame(newSeed());
    scene.reset();
    show('title');
    $('best').textContent = `${save.bestFloor.toLocaleString('ko-KR')}층`;
    renderPick();
  }

  function renderPick() {
    const ch = Sprites.characters[browsing];
    const owned = save.owned.includes(ch.id);
    const short = ch.price - save.coins;
    scene.setCharacter(ch, !owned);
    $('who').textContent = ch.name;
    $('saved').textContent = won(save.coins);
    const start = $('start');
    start.dataset.kind = owned ? 'start' : 'hire';
    start.disabled = !owned && short > 0;
    start.textContent = owned ? '배달 시작' : short > 0 ? `${won(short)} 더 필요` : `${won(ch.price)}에 채용`;
  }

  function browse(delta) {
    const n = Sprites.characters.length;
    browsing = (browsing + delta + n) % n;
    const ch = Sprites.characters[browsing];
    if (save.owned.includes(ch.id)) {
      save.pick = ch.id;
      persist();
    }
    Sound.select();
    renderPick();
  }

  function startOrHire() {
    const ch = Sprites.characters[browsing];
    if (save.owned.includes(ch.id)) return startRun();
    if (save.coins < ch.price) return;
    save.coins -= ch.price;
    save.owned.push(ch.id);
    save.pick = ch.id;
    persist();
    Sound.hire();
    renderPick();
  }

  // ---- 플레이 ----
  function startRun() {
    clearTimeout(endTimer);
    if (document.activeElement) document.activeElement.blur();
    game = Core.createGame(newSeed());
    scene.reset();
    scene.setCharacter(Sprites.characters.find((c) => c.id === save.pick), false);
    save.plays += 1;
    persist();
    $('toast').classList.remove('on');
    show('play');
    tip(TIPS.first);
    shown = {};
    refreshHud();
  }

  function press(dir) {
    if (screen() !== 'play') return;
    const before = Render.zoneIndex(game.top);
    react(Core.act(game, dir));
    const zone = Render.zoneIndex(game.top);
    if (zone !== before && game.status === 'playing') toast(Render.ZONES[zone].name);
    refreshHud();
  }

  /** 도착하는 순간에 낼 소리 */
  function soundOf(e) {
    if (e.type === 'land') {
      return () => {
        Sound.step(e.row, Render.zoneIndex(e.row));
        if (e.cell === 'ice') Sound.slide();
        if (e.cell === 'spring') Sound.spring();
      };
    }
    if (e.type === 'switch') return () => Sound.toggle(e.sw);
    return Sound[e.type];
  }

  function react(events) {
    for (const e of events) {
      scene.handle(e, game, soundOf(e));
      if (e.type === 'section') tip(TIPS[e.intro] || '');
      if (e.type === 'fall' || e.type === 'cold') {
        if (navigator.vibrate) navigator.vibrate(e.type === 'fall' ? 80 : [30, 40, 30]);
        finish();
      } else if (e.type === 'stuck') {
        if (navigator.vibrate) navigator.vibrate(30);
      }
    }
    if (events.length) refreshHud();
  }

  function finish() {
    const record = game.top > save.bestFloor;
    save.bestFloor = Math.max(save.bestFloor, game.top);
    save.coins += game.coins;
    persist();
    show('ending');
    endTimer = setTimeout(() => openReceipt(record), 1100);
  }

  function openReceipt(record) {
    $('reason').textContent = game.reason === 'cold' ? '음식이 다 식었어요' : '발을 헛디뎠어요';
    $('r-steps').textContent = game.top.toLocaleString('ko-KR');
    $('r-best').textContent = `${save.bestFloor.toLocaleString('ko-KR')}층`;
    $('r-orders').textContent = `${game.deliveries}건`;
    $('r-tips').textContent = won(game.coins);
    $('r-saved').textContent = won(save.coins);
    $('stamp').hidden = !record;
    const goal = Sprites.characters.find((c) => !save.owned.includes(c.id));
    $('goal').textContent = !goal ? ''
      : goal.price > save.coins ? `${goal.name} 채용까지 ${won(goal.price - save.coins)}`
        : `처음 화면에서 ${goal.name} 채용 가능`;
    show('over');
    // 연타하다가 바로 다시 시작되는 일을 막는다
    $('retry').disabled = true;
    endTimer = setTimeout(() => { $('retry').disabled = false; }, 450);
  }

  function pause() {
    if (screen() === 'play') show('paused');
  }
  function resume() {
    if (screen() !== 'paused') return;
    if (document.activeElement) document.activeElement.blur();
    show('play');
  }
  /** 중간에 그만두어도 기록과 팁은 남긴다 */
  function quit() {
    save.bestFloor = Math.max(save.bestFloor, game.top);
    save.coins += game.coins;
    persist();
    openTitle();
  }

  function toast(text) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    $('toast').classList.add('on');
    toastTimer = setTimeout(() => $('toast').classList.remove('on'), 1300);
  }

  // ---- 상단 표시: 값이 바뀐 것만 DOM에 쓴다 ----
  let shown = {};
  function put(key, value, apply) {
    if (shown[key] === value) return;
    shown[key] = value;
    apply(value);
  }
  const foodUrl = {};
  for (const id of Object.keys(Sprites.foods)) foodUrl[id] = Sprites.foods[id].art.toDataURL();
  $('coin-icon').src = Sprites.coin.toDataURL();

  function refreshHud() {
    put('steps', game.top, (v) => { $('steps').textContent = v; });
    put('coins', game.coins, (v) => { $('tips').textContent = won(v); });
    put('food', game.food, (v) => {
      $('food-icon').src = foodUrl[v];
      $('food-icon').alt = Sprites.foods[v].name;
    });
    put('order', `${Sprites.foods[game.food].name} ${Core.floorsToDoor(game)}층 남음`, (v) => { $('order').textContent = v; });
    refreshGauge();
  }
  function refreshGauge() {
    const v = Math.max(0, game.gauge);
    $('heat-fill').style.transform = `scaleX(${v.toFixed(3)})`;
    put('heat', v > 0.6 ? 'hot' : v > 0.3 ? 'warm' : 'cool', (h) => { $('heat-meter').dataset.heat = h; });
    put('heatNow', Math.round(v * 10) * 10, (n) => $('heat-meter').setAttribute('aria-valuenow', n));
  }

  // ---- 입력 ----
  const pads = { [-1]: $('pad-left'), 1: $('pad-right') };
  function flash(dir) {
    const pad = pads[dir];
    pad.classList.add('down');
    clearTimeout(pad.timer);
    pad.timer = setTimeout(() => pad.classList.remove('down'), 90);
  }
  for (const dir of [-1, 1]) {
    pads[dir].addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      Sound.unlock();
      flash(dir);
      press(dir);
    });
    // 스크린리더/키보드로 버튼 자체를 누른 경우(detail 0)
    pads[dir].addEventListener('click', (e) => { if (e.detail === 0) press(dir); });
  }
  // 버튼 밖을 눌러도 화면 왼쪽 절반 = 왼쪽 위, 오른쪽 절반 = 오른쪽 위
  $('scene').addEventListener('pointerdown', (e) => {
    Sound.unlock();
    if (screen() !== 'play' || e.button > 0) return;
    const dir = e.clientX < window.innerWidth / 2 ? -1 : 1;
    flash(dir);
    press(dir);
  });

  const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    Sound.unlock();
    const now = screen();
    const onButton = e.target instanceof HTMLButtonElement;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (now === 'play') pause();
      else if (now === 'paused') resume();
      else if (now === 'info') openTitle();
      return;
    }
    if (now === 'play') {
      const dir = KEYS[e.code];
      if (!dir) return;
      e.preventDefault();
      if (e.repeat) return;
      flash(dir);
      press(dir);
      return;
    }
    if (now === 'title' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      browse(e.code === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if ((e.code === 'Enter' || e.code === 'Space') && !onButton && !e.repeat) {
      e.preventDefault();
      if (now === 'title') startOrHire();
      else if (now === 'paused') resume();
      else if (now === 'over' && !$('retry').disabled) startRun();
    }
  });

  const click = (id, fn) => $(id).addEventListener('click', () => {
    Sound.unlock();
    fn();
  });
  click('start', startOrHire);
  click('prev', () => browse(-1));
  click('next', () => browse(1));
  click('retry', startRun);
  click('home', openTitle);
  click('pause', pause);
  click('resume', resume);
  click('quit', quit);
  click('mute', () => {
    save.muted = !save.muted;
    persist();
    applyMute();
  });
  function applyMute() {
    Sound.setMuted(save.muted);
    $('mute').setAttribute('aria-pressed', String(save.muted));
    $('mute').setAttribute('aria-label', save.muted ? '소리 켜기' : '소리 끄기');
  }

  click('about', () => show('info'));
  click('info-close', openTitle);

  // ---- 안드로이드 앱: 뒤로가기 버튼 (브라우저에서는 아무 일도 하지 않는다) ----
  const app = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (app) {
    app.addListener('backButton', () => {
      const now = screen();
      if (now === 'play') pause();
      else if (now === 'paused') quit();
      else if (now === 'over' || now === 'info') openTitle();
      else if (now === 'title') app.exitApp();
    });
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---- 반복 ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const state = screen();
    if (state === 'play') {
      react(Core.tick(game, dt));
      refreshGauge();
    }
    if (state !== 'paused') scene.update(dt, game);
    scene.draw(game);
    requestAnimationFrame(frame);
  }

  scene.resize();
  new ResizeObserver(() => {
    scene.resize();
    settle();
  }).observe(document.body);
  applyMute();
  openTitle();
  requestAnimationFrame(frame);

  // 자동 테스트에서 상태를 읽기 위한 통로
  window.StairGame = { get state() { return game; } };
})();
