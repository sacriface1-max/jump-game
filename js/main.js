/* 게임 진행: 입력, 메뉴, 저장, 화면 표시를 이어 준다. */
(function () {
  const { Core, Sprites, Render, Sound } = window;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'sikgi-jeone/v1';
  const TEACH_STEPS = 12; // 첫 판에서 버튼을 알려 주는 칸 수
  const won = (coins) => `${(coins * Core.CONFIG.coinValue).toLocaleString('ko-KR')}원`;

  // ---- 저장 (이 브라우저에만 남는다) ----
  const save = { best: 0, coins: 0, owned: ['rider'], pick: 'rider', muted: false, plays: 0 };
  try {
    const old = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    for (const key of ['best', 'coins', 'plays']) if (Number.isFinite(old[key])) save[key] = old[key];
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
  let teach = false;

  function newSeed() {
    return (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
  }
  const screen = () => document.body.dataset.screen;
  const show = (name) => { document.body.dataset.screen = name; };

  // ---- 첫 화면 ----
  function openTitle() {
    clearTimeout(endTimer);
    game = Core.createGame(newSeed());
    scene.reset();
    show('title');
    $('best').textContent = `${save.best.toLocaleString('ko-KR')}칸`;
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
    teach = save.plays === 0;
    save.plays += 1;
    persist();
    $('toast').classList.remove('on');
    show('play');
    shown = {};
    refreshHud();
  }

  function press(action) {
    if (screen() !== 'play') return;
    const before = Render.zoneIndex(game.steps);
    react(Core.act(game, action));
    const zone = Render.zoneIndex(game.steps);
    if (zone !== before && game.status === 'playing') toast(Render.ZONES[zone].name);
    refreshHud();
  }

  function react(events) {
    for (const e of events) {
      scene.handle(e, game);
      if (e.type === 'step') Sound.step(game.steps, Render.zoneIndex(game.steps));
      if (e.type === 'coin') Sound.coin();
      if (e.type === 'delivery') Sound.delivery();
      if (e.type === 'fall' || e.type === 'cold') {
        Sound[e.type]();
        if (navigator.vibrate) navigator.vibrate(e.type === 'fall' ? 80 : [30, 40, 30]);
        finish();
      }
    }
  }

  function finish() {
    const record = game.steps > save.best;
    save.best = Math.max(save.best, game.steps);
    save.coins += game.coins;
    persist();
    show('ending');
    endTimer = setTimeout(() => openReceipt(record), 950);
  }

  function openReceipt(record) {
    $('reason').textContent = game.reason === 'cold' ? '음식이 다 식었어요' : '계단을 헛디뎠어요';
    $('r-steps').textContent = game.steps.toLocaleString('ko-KR');
    $('r-best').textContent = `${save.best.toLocaleString('ko-KR')}칸`;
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
    save.best = Math.max(save.best, game.steps);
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
    put('steps', game.steps, (v) => { $('steps').textContent = v; });
    put('coins', game.coins, (v) => { $('tips').textContent = won(v); });
    put('food', game.food, (v) => {
      $('food-icon').src = foodUrl[v];
      $('food-icon').alt = Sprites.foods[v].name;
    });
    put('order', `${Sprites.foods[game.food].name} 배달까지 ${Core.stepsToDoor(game)}칸`, (v) => { $('order').textContent = v; });
    refreshGauge();
    const hint = teach && game.steps < TEACH_STEPS && game.status !== 'over' ? Core.correctAction(game) : '';
    put('hint', hint, (v) => {
      $('pads').classList.toggle('teach', !!v);
      $('pad-turn').classList.toggle('hint', v === 'turn');
      $('pad-climb').classList.toggle('hint', v === 'climb');
    });
  }
  function refreshGauge() {
    const v = Math.max(0, game.gauge);
    $('heat-fill').style.transform = `scaleX(${v.toFixed(3)})`;
    put('heat', v > 0.6 ? 'hot' : v > 0.3 ? 'warm' : 'cool', (h) => { $('heat-meter').dataset.heat = h; });
    put('heatNow', Math.round(v * 10) * 10, (n) => $('heat-meter').setAttribute('aria-valuenow', n));
  }

  // ---- 입력 ----
  const pads = { turn: $('pad-turn'), climb: $('pad-climb') };
  function flash(action) {
    const pad = pads[action];
    pad.classList.add('down');
    clearTimeout(pad.timer);
    pad.timer = setTimeout(() => pad.classList.remove('down'), 90);
  }
  for (const action of ['turn', 'climb']) {
    pads[action].addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      Sound.unlock();
      flash(action);
      press(action);
    });
    // 스크린리더/키보드로 버튼 자체를 누른 경우(detail 0)
    pads[action].addEventListener('click', (e) => { if (e.detail === 0) press(action); });
  }
  // 버튼 밖을 눌러도 화면 왼쪽 절반 = 방향 전환, 오른쪽 절반 = 오르기
  $('scene').addEventListener('pointerdown', (e) => {
    Sound.unlock();
    if (screen() !== 'play' || e.button > 0) return;
    const action = e.clientX < window.innerWidth / 2 ? 'turn' : 'climb';
    flash(action);
    press(action);
  });

  const KEYS = {
    ArrowLeft: 'turn', KeyA: 'turn', ArrowRight: 'climb', KeyD: 'climb', ArrowUp: 'climb', Space: 'climb',
  };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    Sound.unlock();
    const now = screen();
    const onButton = e.target instanceof HTMLButtonElement;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (now === 'play') pause();
      else if (now === 'paused') resume();
      return;
    }
    if (now === 'play') {
      const action = KEYS[e.code];
      if (!action) return;
      e.preventDefault();
      if (e.repeat) return;
      flash(action);
      press(action);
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
  new ResizeObserver(() => scene.resize()).observe(document.body);
  applyMute();
  openTitle();
  requestAnimationFrame(frame);

  // 자동 테스트에서 상태를 읽기 위한 통로
  window.StairGame = { get state() { return game; } };
})();
