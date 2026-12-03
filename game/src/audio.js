// Sound, synthesised in WebAudio — no audio files, no network. An engine
// hum that follows speed, a scrape while drifting, beeps for the lights
// and a short arpeggio at the finish. Silent until the first gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSrc = null;
  let skidGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = noise;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter).connect(skidGain).connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, length) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.22, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + length + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Called every frame while racing: speed 0..640, drifting bool. */
    engine(speed, drifting) {
      if (!ctx) return;
      const f = 70 + (speed / 640) * 210;
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(380 + (speed / 640) * 1400, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + (speed / 640) * 0.05, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.09 : 0, ctx.currentTime, 0.05);
    },
    idle() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    countBeep() {
      if (ensure()) beep(880, 0, 0.16);
    },
    goBeep() {
      if (ensure()) beep(1318, 0, 0.4);
    },
    finish() {
      if (!ensure()) return;
      [523, 659, 784, 1046].forEach((freq, i) => beep(freq, i * 0.12, 0.3));
    },
  };
}
