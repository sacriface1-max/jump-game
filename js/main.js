/* 게임 진행: 입력, 메뉴, 저장, 화면 표시를 이어 준다. */
(function () {
  const { Core, Content, Sprites, Render, Sound } = window;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'sikgi-jeone/v1';
  const FIRST_TIP = '위를 먼저 보고 길을 고르세요';
  const MENUS = ['map', 'shop', 'quests', 'info'];
  const num = (n) => n.toLocaleString('ko-KR');
  const won = (coins) => `${num(coins * Core.CONFIG.coinValue)}원`;
  const stageName = (stage) => `${Math.floor(stage / 10) + 1}-${(stage % 10) + 1}`;
  const today = () => Content.dayOf(new Date());

  // ---- 저장 (이 기기에만 남는다) ----
  let save;
  try {
    save = Content.load(JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
  } catch {
    save = Content.load({}); // 저장된 값을 못 읽으면 새로 시작
  }
  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch { /* 시크릿 모드 등: 저장 없이 진행 */ }
  }

  const scene = Render.create($('scene'));
  let game = Core.createGame(newSeed());
  let run = { mode: 'stage', stage: 0 }; // 지금 하는(또는 방금 한) 판
  let zone = 0; // 지도에서 보고 있는 구역
  let browsing = Math.max(0, Sprites.characters.findIndex((c) => c.id === save.pick));
  let endTimer = 0;
  let toastTimer = 0;
  let calmUntil = 0; // 이 시각 전의 입력은 무시한다(주문을 읽기도 전에 눌리는 것 방지)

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
    const above = (el, min, max) => Math.max(min, Math.min(max, (el.getBoundingClientRect().top - 14) / window.innerHeight));
    if (now === 'title') scene.setStand(above(document.querySelector('.counter'), 0.4, 0.62), true);
    if (now === 'play') scene.setStand(above($('pads'), 0.5, 0.78), false);
  }
  function tip(text) {
    $('tip').textContent = text;
    settle();
  }
  function make(tag, { cls, text, ...rest } = {}, kids = []) {
    const el = Object.assign(document.createElement(tag), rest);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    el.append(...kids);
    return el;
  }
  const picture = (canvas, scale = 2) => make('img', { alt: '', src: canvas.toDataURL(), width: canvas.width * scale });

  const rewardOf = (quests) => quests.reduce((sum, q) => sum + q.reward, 0);

  // ---- 첫 화면 ----
  function openTitle() {
    clearTimeout(endTimer);
    game = Core.createGame(newSeed());
    scene.reset();
    show('title');
    const { daily } = save;
    const fresh = daily.date !== today();
    const late = !daily.last || Content.dayGap(daily.last, today()) > 1;
    $('best').textContent = save.bestFloor ? `최고 ${num(save.bestFloor)}층` : '첫 도전';
    $('today').textContent = !fresh && daily.done ? `${daily.streak}일째 완료` : late || !daily.streak ? `${Content.DAILY.goal}건 도전` : `${daily.streak}일 연속 중`;
    renderPick();
  }

  function renderPick() {
    const ch = Sprites.characters[browsing];
    const owned = save.owned.includes(ch.id);
    const short = ch.price - save.coins;
    scene.setCharacter(ch, !owned);
    $('who').textContent = ch.name;
    $('perk').textContent = ch.text;
    $('saved').textContent = won(save.coins);
    const start = $('start');
    start.dataset.kind = owned ? 'start' : 'hire';
    start.disabled = !owned && short > 0;
    if (owned) start.replaceChildren('배달 지도', make('small', { text: `별 ${Content.progress(save).stars} / ${Core.STAGES * 3}` }));
    else start.textContent = short > 0 ? `${won(short)} 더 필요` : `${won(ch.price)}에 채용`;
    $('endless').disabled = $('daily').disabled = !owned;
    settle();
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
    if (save.owned.includes(ch.id)) return openMap();
    if (save.coins < ch.price) return;
    save.coins -= ch.price;
    save.owned.push(ch.id);
    save.pick = ch.id;
    const fresh = Content.settle(save);
    persist();
    Sound.hire();
    renderPick();
    if (fresh.length) toast(`도전 달성 +${won(rewardOf(fresh))}`);
  }

  // ---- 배달 지도 ----
  function openMap(at) {
    let next = 0;
    while (next < Core.STAGES - 1 && (save.stars[next] || 0) & 1) next++;
    zone = Math.floor((at ?? next) / 10);
    renderMap();
    show('map');
  }
  function renderMap() {
    const first = zone * 10;
    const masks = Array.from({ length: 10 }, (_, k) => save.stars[first + k] || 0);
    const lit = masks.reduce((sum, m) => sum + [1, 2, 4].filter((bit) => m & bit).length, 0);
    $('zone-name').textContent = `${zone + 1}구역 ${Render.ZONES[zone].name}`;
    $('zone-stars').textContent = `별 ${lit} / 30`;
    $('zone-prev').disabled = zone === 0;
    $('zone-next').disabled = zone === Render.ZONES.length - 1;
    $('stages').replaceChildren(...masks.map((mask, k) => {
      const stage = first + k;
      const open = Content.unlocked(save, stage);
      const count = [1, 2, 4].filter((bit) => mask & bit).length;
      const btn = make('button', { cls: 'stage', type: 'button', disabled: !open }, [
        String(k + 1), make('span', {}, [1, 2, 4].map((bit) => make('i', { cls: mask & bit ? 'on' : '' }))),
      ]);
      btn.setAttribute('aria-label', `${stageName(stage)} 코스, ${open ? `별 ${count}개` : '잠김'}`);
      btn.addEventListener('click', () => {
        Sound.wake();
        startRun({ mode: 'stage', stage });
      });
      return btn;
    }));
  }
  function turnZone(delta) {
    const to = zone + delta;
    if (to < 0 || to >= Render.ZONES.length) return;
    zone = to;
    Sound.select();
    renderMap();
  }

  // ---- 상점, 도전 과제, 장치 설명 ----
  function openShop() {
    $('shop-saved').textContent = won(save.coins);
    $('goods').replaceChildren(...Object.entries(Content.ITEMS).map(([id, item]) => {
      const buy = make('button', { cls: 'buy', type: 'button', text: won(item.price), disabled: save.coins < item.price });
      buy.setAttribute('aria-label', `${item.name} ${won(item.price)}에 사기`);
      buy.addEventListener('click', () => {
        if (save.coins < item.price) return;
        save.coins -= item.price;
        save.items[id] += 1;
        persist();
        Sound.coin();
        openShop();
      });
      return make('li', {}, [
        make('div', { cls: 'pic' }, [picture(itemArt[id], 3)]),
        make('div', {}, [make('b', { text: `${item.name} ${num(save.items[id])}개` }), make('p', { text: item.text })]),
        buy,
      ]);
    }));
    show('shop');
  }

  function openQuests() {
    const now = Content.progress(save);
    $('quest-count').textContent = `${save.done.length} / ${Content.GOALS.length} 달성`;
    const kinds = [...new Set(Content.GOALS.map((q) => q.stat))];
    $('quest-list').replaceChildren(...kinds.map((stat) => {
      const list = Content.GOALS.filter((q) => q.stat === stat);
      const q = list.find((x) => !save.done.includes(x.id));
      const target = q || list[list.length - 1];
      const have = Math.min(now[stat], target.goal);
      const fill = make('i');
      fill.style.transform = `scaleX(${have / target.goal})`;
      return make('li', { cls: q ? '' : 'full' }, [
        make('div', {}, [make('b', { text: target.name }), make('p', { text: `${num(have)} / ${num(target.goal)}` })]),
        make('em', { text: q ? won(q.reward) : '모두 달성' }),
        make('div', { cls: 'gauge' }, [fill]),
      ]);
    }));
    show('quests');
  }

  $('guide').replaceChildren(...Object.entries(Content.DEVICES).map(([id, d]) => make('li', {}, [
    make('div', { cls: 'pic' }, Render.samples[id].map((c) => picture(c, c.width > 20 ? 1.5 : 2))),
    make('div', {}, [make('b', { text: d.name }), make('p', { text: d.text })]),
  ])));

  // ---- 플레이 ----
  function startRun(next = run) {
    clearTimeout(endTimer);
    if (document.activeElement) document.activeElement.blur();
    run = { ...next, day: today() };
    const ch = Sprites.characters.find((c) => c.id === save.pick);
    // 오늘의 배달은 날짜가 시드라서 누구에게나 같은 길이 나온다
    const seed = run.mode === 'daily' ? Math.imul(Number(run.day), 2654435761) >>> 0 : newSeed();
    game = Core.createGame(seed, { mode: run.mode, stage: run.stage || 0, perk: ch.perk });
    scene.reset(game);
    scene.setCharacter(ch, false);
    save.plays += 1;
    persist();
    $('toast').classList.remove('on');
    $('offer').hidden = true;
    show('play');
    const { intro } = Core.section(game);
    tip(intro ? Content.DEVICES[intro].tip : run.mode !== 'stage' || run.stage < 2 ? FIRST_TIP : '');
    shown = {};
    refreshHud();
  }

  function press(dir) {
    if (screen() !== 'play' || performance.now() < calmUntil) return;
    const before = Render.zoneOf(game, game.top);
    react(Core.act(game, dir));
    const now = Render.zoneOf(game, game.top);
    if (now !== before && game.status === 'playing') toast(Render.ZONES[now].name);
    refreshHud();
  }

  function use(item) {
    if (screen() !== 'play') return;
    const free = game.free[item] > 0;
    if (!free && save.items[item] < 1) return;
    const events = Core.useItem(game, item);
    if (!events.length) return;
    if (free) game.free[item] -= 1;
    else save.items[item] -= 1;
    persist();
    react(events);
  }

  /** 도착하는 순간에 낼 소리 */
  function soundOf(e) {
    if (e.type === 'land') {
      return () => {
        Sound.step(e.row, Render.zoneOf(game, e.row));
        if (e.cell === 'ice') Sound.slide();
        if (e.cell === 'spring') Sound.spring();
        if (e.cell === 'warp') Sound.warp();
        if (e.cell === 'beltL' || e.cell === 'beltR') Sound.belt();
      };
    }
    if (e.type === 'switch') return () => Sound.toggle(e.sw);
    return Sound[e.type];
  }

  const buzz = (pattern) => { if (navigator.vibrate) navigator.vibrate(pattern); };

  function react(events) {
    for (const e of events) {
      scene.handle(e, game, soundOf(e));
      if (e.type === 'section') tip(e.intro ? Content.DEVICES[e.intro].tip : '');
      else if (e.type === 'offer') openOffer(e.order);
      else if (e.type === 'order') {
        $('offer').hidden = true;
        settle();
        if (e.order) toast(Content.ORDERS[e.order].name);
      } else if (e.type === 'stuck' || e.type === 'saved') buzz(30);
      else if (e.type === 'fall' || e.type === 'cold' || e.type === 'clear') {
        buzz({ fall: 80, cold: [30, 40, 30], clear: [20, 40, 20, 40, 60] }[e.type]);
        finish(e.type === 'clear' ? 1500 : 1100);
      }
    }
    if (events.length) refreshHud();
  }

  function openOffer(id) {
    const order = Content.ORDERS[id];
    $('offer-name').textContent = order.name;
    $('offer-text').textContent = order.text;
    $('offer-reward').textContent = order.reward;
    $('offer').hidden = false;
    $('tip').textContent = '';
    calmUntil = performance.now() + 600;
    Sound.offer();
    settle();
  }

  // ---- 결과 ----
  function finish(wait) {
    const goals = Core.goals(game);
    const result = Content.record(save, game, goals, run.day);
    const fresh = Content.settle(save);
    persist();
    show('ending');
    endTimer = setTimeout(() => openReceipt(goals, result, fresh), wait);
  }

  function openReceipt(goals, result, fresh) {
    const { mode, stage } = run;
    const clear = game.reason === 'clear';
    const why = game.reason === 'cold' ? '음식이 다 식었어요' : '발을 헛디뎠어요';
    $('r-title').textContent = mode === 'stage' ? `${stageName(stage)} ${clear ? '배달 완료' : '배달 실패'}` : mode === 'daily' ? '오늘의 배달' : '배달 영수증';
    $('reason').textContent = clear ? `${Render.ZONES[game.zone].name} ${game.goal}건 배달` : why;
    $('r-stars').hidden = mode !== 'stage';
    $('r-score').hidden = mode === 'stage';
    [...$('r-stars').children].forEach((li, i) => li.classList.toggle('on', goals[i]));
    $('r-steps').textContent = num(game.top);
    $('stamp').hidden = !result.record;

    const lines = [];
    if (mode === 'endless') lines.push(['최고 기록', `${num(save.bestFloor)}층`]);
    if (mode === 'daily') lines.push(['오늘 최고', `${num(save.daily.best)}층`]);
    if (mode !== 'stage') lines.push(['배달 완료', `${game.deliveries}건`]);
    lines.push(['이번 팁', won(game.coins)]);
    if (result.starCoins) lines.push([`새 별 ${result.stars}개`, won(result.starCoins)]);
    if (result.daily) lines.push([`${save.daily.streak}일째 보상`, won(result.daily)]);
    $('r-list').replaceChildren(
      ...lines.map(([k, v]) => make('div', {}, [make('dt', { text: k }), make('dd', { text: v })])),
      make('div', { cls: 'sum' }, [make('dt', { text: '모은 팁' }), make('dd', { text: won(save.coins) })]),
    );
    const news = fresh.slice(0, 2).map((q) => `도전 달성: ${q.name} +${won(q.reward)}`);
    if (fresh.length > 2) news.push(`외 ${fresh.length - 2}개 +${won(rewardOf(fresh.slice(2)))}`);
    $('r-news').replaceChildren(...news.map((text) => make('li', { text })));

    const left = Content.DAILY.goal - game.deliveries;
    const want = Sprites.characters.find((c) => !save.owned.includes(c.id));
    $('goal').textContent = mode === 'daily' && !save.daily.done ? `${left}건 더 배달하면 오늘의 보상`
      : !want ? '' : want.price > save.coins ? `${want.name} 채용까지 ${won(want.price - save.coins)}` : `처음 화면에서 ${want.name} 채용 가능`;

    const hasNext = clear && stage + 1 < Core.STAGES;
    $('retry').textContent = hasNext ? '다음 코스' : '다시 배달';
    $('again').hidden = !hasNext;
    $('home').textContent = mode === 'stage' ? '지도로' : '처음 화면';
    show('over');
    if (clear) goals.forEach((ok, i) => { if (ok) setTimeout(() => Sound.star(i), 200 + i * 160); });
    // 연타하다가 바로 다시 시작되는 일을 막는다
    $('retry').disabled = true;
    endTimer = setTimeout(() => { $('retry').disabled = false; }, 450);
  }
  function retry() {
    const next = run.mode === 'stage' && game.reason === 'clear' && run.stage + 1 < Core.STAGES;
    startRun(next ? { mode: 'stage', stage: run.stage + 1 } : run);
  }
  function leave() {
    if (run.mode === 'stage') openMap(run.stage);
    else openTitle();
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
    Content.record(save, game, [false, false, false], run.day);
    Content.settle(save);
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
  const itemArt = { hint: Sprites.map, pack: Sprites.pack };
  for (const id of Object.keys(itemArt)) $(`use-${id}`).querySelector('img').src = itemArt[id].toDataURL();

  function refreshHud() {
    put('steps', run.mode === 'stage' ? stageName(run.stage) : String(game.top), (v) => { $('steps').textContent = v; });
    put('coins', game.coins, (v) => { $('tips').textContent = won(v); });
    put('food', game.food, (v) => {
      $('food-icon').src = foodUrl[v];
      $('food-icon').alt = Sprites.foods[v].name;
    });
    const { order } = Core.section(game);
    const head = order ? `${Content.ORDERS[order].name}: ` : '';
    const tail = game.goal > 1 && run.mode === 'stage' ? ` (${Math.min(game.goal, game.deliveries + 1)}/${game.goal})` : '';
    put('order', `${head}${Sprites.foods[game.food].name} ${Core.floorsToDoor(game)}층 남음${tail}`, (v) => { $('order').textContent = v; });
    for (const id of Object.keys(itemArt)) {
      const free = game.free[id] > 0;
      const count = free ? game.free[id] : save.items[id];
      put(`item-${id}`, `${free ? '무료' : ''}${count}`, () => {
        const btn = $(`use-${id}`);
        btn.disabled = count < 1;
        btn.classList.toggle('free', free);
        btn.querySelector('span').textContent = count > 99 ? '99' : count;
        btn.setAttribute('aria-label', `${Content.ITEMS[id].name} 쓰기, ${free ? '공짜 ' : ''}${count}개`);
      });
    }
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
  /** 누르는 순간 반응하게 하고, 스크린리더/키보드로 누른 경우(detail 0)도 받는다 */
  function onPress(el, fn) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      Sound.wake();
      fn();
    });
    el.addEventListener('click', (e) => { if (e.detail === 0) fn(); });
  }
  for (const dir of [-1, 1]) {
    onPress(pads[dir], () => {
      flash(dir);
      press(dir);
    });
  }
  onPress($('use-hint'), () => use('hint'));
  onPress($('use-pack'), () => use('pack'));
  // 버튼 밖을 눌러도 화면 왼쪽 절반 = 왼쪽 위, 오른쪽 절반 = 오른쪽 위
  $('scene').addEventListener('pointerdown', (e) => {
    Sound.wake();
    if (screen() !== 'play' || e.button > 0) return;
    const dir = e.clientX < window.innerWidth / 2 ? -1 : 1;
    flash(dir);
    press(dir);
  });

  const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
  const TOOLS = { Digit1: 'hint', Digit2: 'pack' };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    Sound.wake();
    const now = screen();
    const onButton = e.target instanceof HTMLButtonElement;
    const dir = KEYS[e.code];
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (now === 'play') pause();
      else if (now === 'paused') resume();
      else if (MENUS.includes(now)) openTitle();
      return;
    }
    if (now === 'play') {
      if (TOOLS[e.code] && !e.repeat) use(TOOLS[e.code]);
      if (!dir) return;
      e.preventDefault();
      if (e.repeat) return;
      flash(dir);
      press(dir);
      return;
    }
    if (dir && now === 'title') return browse(dir);
    if (dir && now === 'map') return turnZone(dir);
    if ((e.code === 'Enter' || e.code === 'Space') && !onButton && !e.repeat) {
      e.preventDefault();
      if (now === 'title') startOrHire();
      else if (now === 'paused') resume();
      else if (now === 'over' && !$('retry').disabled) retry();
    }
  });

  const click = (el, fn) => (typeof el === 'string' ? $(el) : el).addEventListener('click', () => {
    Sound.wake();
    fn();
  });
  click('start', startOrHire);
  click('endless', () => startRun({ mode: 'endless' }));
  click('daily', () => startRun({ mode: 'daily' }));
  click('prev', () => browse(-1));
  click('next', () => browse(1));
  click('zone-prev', () => turnZone(-1));
  click('zone-next', () => turnZone(1));
  click('open-shop', openShop);
  click('open-quests', openQuests);
  click('about', () => show('info'));
  document.querySelectorAll('[data-close]').forEach((el) => click(el, openTitle));
  click('retry', retry);
  click('again', () => startRun());
  click('home', leave);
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

  // ---- 안드로이드 앱: 뒤로가기 버튼 (브라우저에서는 아무 일도 하지 않는다) ----
  const app = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (app) {
    app.addListener('backButton', () => {
      const now = screen();
      if (now === 'play') pause();
      else if (now === 'paused') quit();
      else if (now === 'over') leave();
      else if (MENUS.includes(now)) openTitle();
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
  // 도전 과제가 없던 예전 버전의 기록도 인정한다
  const earned = Content.settle(save);
  persist();
  openTitle();
  if (earned.length) toast(`도전 달성 +${won(rewardOf(earned))}`);
  requestAnimationFrame(frame);

  // 자동 테스트와 스크린샷 스크립트가 쓰는 통로
  window.StairGame = { get state() { return game; }, get save() { return save; }, play: startRun };
})();
