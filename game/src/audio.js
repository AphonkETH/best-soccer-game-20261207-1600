// All sound is synthesized with WebAudio: no audio files, no network.
// A kick is a low thump, a whistle two tones, a goal a horn plus crowd noise.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let crowdGain = null;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  /** Call from any user gesture so the browser unlocks sound. */
  function unlock() {
    ensure();
  }

  function tone(freq, dur, type, vol, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  /** Filtered noise burst: the crowd, or a soft wind bed. */
  function noise(dur, vol, filterFreq) {
    const ac = ensure();
    if (!ac || muted) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (muted && crowdGain) crowdGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    kick(power) {
      tone(140 + power * 60, 0.12, 'sine', 0.25 + power * 0.3, 55);
      noise(0.08, 0.12, 900);
    },
    pass() {
      tone(220, 0.07, 'triangle', 0.14, 160);
    },
    bounce() {
      tone(95, 0.06, 'sine', 0.12, 70);
    },
    whistle(long) {
      tone(2350, long ? 0.9 : 0.28, 'square', 0.07);
      tone(2480, long ? 0.9 : 0.28, 'square', 0.05);
    },
    goal() {
      tone(392, 0.7, 'sawtooth', 0.12, 392);
      tone(523, 0.7, 'sawtooth', 0.12, 523);
      tone(659, 0.9, 'sawtooth', 0.12, 659);
      noise(1.6, 0.35, 700);
    },
    save() {
      tone(520, 0.15, 'triangle', 0.16, 300);
      noise(0.5, 0.18, 500);
    },
    click() {
      tone(660, 0.05, 'triangle', 0.1);
    },
    /** A quiet crowd bed while a match runs; call once per match. */
    startCrowd() {
      const ac = ensure();
      if (!ac || muted || crowdGain) return;
      const len = ac.sampleRate * 2;
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ac.createGain();
      crowdGain.gain.value = 0.035;
      src.connect(filter).connect(crowdGain).connect(ac.destination);
      src.start();
    },
  };
}
