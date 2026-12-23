/*
 * 효과음. 음원 파일 없이 Web Audio로 그때그때 만든다.
 * 한 층 오를 때마다 5음 음계 가락이 한 음씩 이어진다.
 */
(function () {
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
  const TUNE = [0, 2, 3, 2, 4, 3, 2, 1, 0, 1, 2, 4, 5, 4, 3, 2, 3, 4, 6, 5, 4, 2, 3, 1];
  let ctx = null;
  let out = null;
  let muted = false;

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        out = ctx.createGain();
        out.gain.value = 0.5;
        out.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      ctx = null; // 소리를 못 내는 환경이면 조용히 진행한다
    }
  }

  function tone(freq, { type = 'square', at = 0, len = 0.09, vol = 0.12, to = freq } = {}) {
    if (!ctx || muted || ctx.state !== 'running') return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + len);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + len + 0.02);
  }

  const note = (semi) => 392 * Math.pow(2, semi / 12);

  window.Sound = {
    unlock,
    setMuted(value) { muted = value; },
    step(n, zone) {
      tone(note(SCALE[TUNE[n % TUNE.length]] + (zone % 3) * 2), { len: 0.1, vol: 0.1 });
      tone(120, { type: 'triangle', len: 0.05, vol: 0.18, to: 70 });
    },
    slide() { tone(1400, { type: 'triangle', len: 0.16, vol: 0.14, to: 700 }); },
    spring() { tone(220, { len: 0.22, vol: 0.12, to: 880 }); },
    key() { [12, 16, 19].forEach((s, i) => tone(note(s), { at: i * 0.05, len: 0.12, vol: 0.09 })); },
    unlock() {
      tone(180, { len: 0.06, vol: 0.14 });
      tone(784, { at: 0.07, len: 0.18, vol: 0.11 });
    },
    toggle(sw) { tone(sw ? 330 : 494, { len: 0.09, vol: 0.13, to: sw ? 494 : 330 }); },
    stuck() { [3, 0].forEach((s, i) => tone(note(s) / 2, { at: i * 0.14, len: 0.16, vol: 0.14 })); },
    rewind() { tone(300, { type: 'triangle', len: 0.3, vol: 0.16, to: 700 }); },
    coin() {
      tone(1175, { len: 0.06, vol: 0.09 });
      tone(1568, { at: 0.06, len: 0.16, vol: 0.09 });
    },
    delivery() {
      [0, 4, 7, 12].forEach((s, i) => tone(note(s), { at: i * 0.07, len: 0.18, vol: 0.12 }));
    },
    fall() {
      tone(520, { len: 0.55, vol: 0.14, to: 70 });
    },
    cold() {
      [16, 12, 9, 4].forEach((s, i) => tone(note(s), { type: 'triangle', at: i * 0.1, len: 0.22, vol: 0.2 }));
    },
    select() { tone(660, { len: 0.05, vol: 0.08 }); },
    hire() {
      [0, 7, 12, 16].forEach((s, i) => tone(note(s), { at: i * 0.09, len: 0.22, vol: 0.12 }));
    },
  };
})();
