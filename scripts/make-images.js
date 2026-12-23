/*
 * 앱 아이콘과 스토어 이미지를 게임 그림으로 만든다. (개발용, 앱에는 들어가지 않음)
 * 실행: node scripts/make-images.js   (playwright 필요)
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const res = path.join(root, 'android/app/src/main/res');
const store = path.join(root, 'store');
const save = (file, dataUrl) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
};

// 브라우저 안에서 실행: n x n 도트로 그리고 scale배 확대
function drawIcon({ n, scale, layers, size }) {
  const { Sprites } = window;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const mid = Math.floor(n / 2);
  if (layers.includes('back')) {
    const sky = ['#3f86b5', '#5f9dbd', '#86b8c4', '#c4cdb2', '#f7d9a0', '#f8bf80', '#f8a765', '#f28a5f', '#ee6f5b'];
    const band = Math.ceil(n / sky.length);
    sky.forEach((color, i) => box(0, i * band, n, band, color));
    for (let y = -9; y <= 9; y++) {
      const half = Math.floor(Math.sqrt(84 - y * y));
      box(mid + 8 - half, mid - 7 + y, half * 2, 1, '#fff0b8');
    }
    const walls = ['#e98f7c', '#8fd0c6', '#f6d98a', '#9fc4e6', '#f4c3cf'];
    for (let r = 0; r < 4; r++) {
      for (let i = -1; i < n / 9 + 1; i++) {
        const x = i * 9 + (r % 2) * 4;
        const y = mid + 7 + r * 7 + ((i * 7 + r * 3) % 4);
        box(x, y, 8, n, walls[(i * 2 + r * 3 + 10) % walls.length]);
        box(x, y - 1, 9, 1, '#fff3df');
        box(x + 2, y + 2, 2, 2, '#5a4a62');
        box(x + 5, y + 2, 2, 2, '#ffe08a');
      }
    }
  }
  const tile = (x, y, mono) => {
    if (mono) return box(x, y, 14, 4, '#fff');
    box(x, y, 14, 6, '#2b1d2e');
    box(x + 1, y + 1, 12, 2, '#6fe0a6');
    box(x + 1, y + 3, 12, 2, '#1f9d6b');
  };
  const mono = layers.includes('mono');
  if (layers.includes('front') || mono) {
    tile(mid - 14, mid + 12, mono);
    tile(mid - 1, mid + 5, mono);
    const rider = Sprites.characters[0].frames.step;
    let art = rider;
    if (mono) {
      art = document.createElement('canvas');
      art.width = rider.width;
      art.height = rider.height;
      const ag = art.getContext('2d');
      ag.drawImage(rider, 0, 0);
      const px = ag.getImageData(0, 0, art.width, art.height);
      for (let i = 0; i < px.data.length; i += 4) {
        const ink = px.data[i] < 60 && px.data[i + 1] < 60;
        if (ink) px.data[i + 3] = 0;
        px.data[i] = px.data[i + 1] = px.data[i + 2] = 255;
      }
      ag.putImageData(px, 0, 0);
    }
    g.drawImage(art, mid - 15, mid - 27);
  }
  const out = document.createElement('canvas');
  out.width = out.height = size || n * scale;
  const og = out.getContext('2d');
  const crop = layers.includes('legacy') ? 9 : 0; // 구형 아이콘은 가장자리를 잘라 크게
  og.imageSmoothingEnabled = !!crop;
  og.imageSmoothingQuality = 'high';
  if (layers.includes('round')) {
    og.beginPath();
    og.arc(out.width / 2, out.width / 2, out.width / 2, 0, 7);
    og.clip();
  }
  if (crop) {
    const big = document.createElement('canvas');
    big.width = big.height = n * 16;
    const bg = big.getContext('2d');
    bg.imageSmoothingEnabled = false;
    bg.drawImage(c, 0, 0, big.width, big.height);
    og.drawImage(big, crop * 16, crop * 16, (n - crop * 2) * 16, (n - crop * 2) * 16, 0, 0, out.width, out.width);
  } else {
    og.drawImage(c, 0, 0, out.width, out.width);
  }
  return out.toDataURL('image/png');
}

(async () => {
  const browser = await chromium.launch();
  const url = `file://${path.join(root, 'index.html')}`;
  const seed = (extra) => JSON.stringify({ bestFloor: 0, coins: 0, owned: ['rider'], pick: 'rider', plays: 5, ...extra });
  const open = async (viewport, scale, save0) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript((s) => localStorage.setItem('sikgi-jeone/v1', s), save0);
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    return page;
  };

  const icons = async () => {
    const page = await open({ width: 360, height: 640 }, 1, seed({}));
    const density = { mdpi: 2, hdpi: 3, xhdpi: 4, xxhdpi: 6, xxxhdpi: 8 };
    for (const [name, scale] of Object.entries(density)) {
      const dir = path.join(res, `mipmap-${name}`);
      const draw = (layers, size) => page.evaluate(drawIcon, { n: 54, scale, layers, size });
      save(`${dir}/ic_launcher_background.png`, await draw(['back']));
      save(`${dir}/ic_launcher_foreground.png`, await draw(['front']));
      save(`${dir}/ic_launcher_monochrome.png`, await draw(['mono']));
      save(`${dir}/ic_launcher.png`, await draw(['back', 'front', 'legacy'], scale * 24));
      save(`${dir}/ic_launcher_round.png`, await draw(['back', 'front', 'legacy', 'round'], scale * 24));
    }
    // 스토어 아이콘 512x512 (40도트 영역을 꽉 채운다)
    save(`${store}/icon-512.png`, await page.evaluate(drawIcon, { n: 54, scale: 1, layers: ['back', 'front', 'legacy'], size: 512 }));
  };

  // 가로 홍보 이미지: 게임 장면을 1/3 크기로 찍어 3배로 확대하고 제목을 얹는다
  const feature = async () => {
    const page = await open({ width: 342, height: 167 }, 1, seed({}));
    await page.evaluate(() => StairGame.play({ mode: 'endless' }));
    const scene = await page.evaluate(async () => {
      for (let i = 0; i < 10; i++) {
        const id = Core.solve(StairGame.state) < 0 ? 'pad-left' : 'pad-right';
        document.getElementById(id).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        await new Promise((r) => setTimeout(r, 170));
      }
      await new Promise((r) => setTimeout(r, 1200));
      return new Promise((r) => requestAnimationFrame(() => r(document.getElementById('scene').toDataURL())));
    });
    const art = await open({ width: 1024, height: 500 }, 1, seed({}));
    await art.evaluate((src) => {
      document.body.innerHTML = `<img src="${src}" style="position:absolute;left:0;top:0;width:1026px;height:501px;image-rendering:pixelated">
        <h1 style="position:absolute;left:44px;top:36px;font-size:112px;-webkit-text-stroke-width:18px;white-space:nowrap">식기 전에</h1>`;
    }, scene);
    await art.waitForTimeout(200);
    await art.screenshot({ path: `${store}/feature-1024x500.png` });
  };

  // 실제로 플레이해서 찍는다. 정답을 hops번 누른 순간. at이 있으면 그 구간까지는 빠르게 지나간다.
  const shot = async (name, save0, play, after) => {
    const page = await open({ width: 360, height: 640 }, 3, save0);
    if (play) {
      await page.evaluate(async ({ mode, stage = 0, at = 0, hops = 0, offer = false }) => {
        StairGame.play({ mode, stage });
        const g = StairGame.state;
        const hop = async (wait) => {
          const id = Core.solve(g) < 0 ? 'pad-left' : 'pad-right';
          document.getElementById(id).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
          await new Promise((r) => setTimeout(r, g.offer && !offer ? 700 : wait));
        };
        while (g.at < at) await hop(5);
        while (offer && !g.offer) await hop(5);
        if (at || offer) await new Promise((r) => setTimeout(r, 1500));
        for (let i = 0; i < hops && g.status !== 'over'; i++) await hop(280);
      }, play);
    }
    if (after) await after(page);
    await page.waitForTimeout(play ? 500 : 1700); // 첫 화면 알림이 사라진 뒤
    await page.screenshot({ path: `${store}/phone-${name}.png` });
  };
  const all = ['rider', 'auntie', 'penguin', 'cat', 'ninja', 'robot', 'spirit', 'astro'];
  const stars = [7, 7, 3, 7, 7, 1, 7, 7, 3, 7, 7, 7, 3, 7, 1, 3, 7];
  const pick = (id) => seed({ owned: all, pick: id, bestFloor: 87, coins: 86, stars });

  await Promise.all([
    icons(), feature(),
    shot('1-title', pick('rider')),
    shot('2-map', pick('rider'), null, (page) => page.tap('#start')),
    shot('3-key', pick('auntie'), { mode: 'stage', stage: 12, hops: 1 }),
    shot('4-switch', pick('cat'), { mode: 'stage', stage: 22, hops: 2 }),
    shot('5-portal', pick('ninja'), { mode: 'stage', stage: 43, hops: 2 }),
    shot('6-signal', pick('astro'), { mode: 'stage', stage: 52, hops: 2 }),
    shot('7-order', pick('penguin'), { mode: 'endless', offer: true }),
    shot('8-clear', pick('rider'), { mode: 'stage', stage: 17, hops: 60 }, (page) => page.waitForTimeout(2400)),
  ]);
  await browser.close();
})();
