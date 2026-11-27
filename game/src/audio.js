// Sound, synthesised live with WebAudio: an engine drone that follows the throttle, wind
// that follows the speed, and short chimes for rings, landings and crashes. No audio files,
// no network, and nothing starts until the player first presses a key or clicks.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 110;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const gain2 = context.createGain();
      gain2.gain.value = 0.4;
      engineOsc.connect(filter);
      engineOsc2.connect(gain2);
      gain2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      // Wind: a looped noise buffer through a bandpass, quiet until the airspeed rises.
      const len = context.sampleRate * 2;
      const buffer = context.createBuffer(1, len, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 0.6;
      windGain = context.createGain();
      windGain.gain.value = 0;
      noise.connect(band);
      band.connect(windGain);
      windGain.connect(context.destination);
      noise.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, when = 0) {
    if (!context || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function setEngine(throttle, speed) {
    if (!ensure() || muted) {
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return;
    }
    if (context.state === 'suspended') context.resume();
    const target = 0.02 + throttle * 0.06;
    engineGain.gain.setTargetAtTime(target, context.currentTime, 0.1);
    engineOsc.frequency.setTargetAtTime(48 + throttle * 55, context.currentTime, 0.1);
    engineOsc2.frequency.setTargetAtTime(96 + throttle * 110, context.currentTime, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.12, (speed / 96) * 0.12), context.currentTime, 0.2);
  }

  function ring() {
    tone(880, 0.18, 'sine', 0.22);
    tone(1318, 0.3, 'sine', 0.18, 0.09);
  }

  function land() {
    tone(523, 0.25, 'sine', 0.2);
    tone(659, 0.25, 'sine', 0.2, 0.12);
    tone(784, 0.4, 'sine', 0.2, 0.24);
  }

  function crash() {
    if (!context || muted) return;
    const t0 = context.currentTime;
    const len = Math.floor(context.sampleRate * 0.4);
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = context.createBufferSource();
    src.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = 0.5;
    src.connect(gain);
    gain.connect(context.destination);
    src.start(t0);
    tone(70, 0.5, 'sine', 0.35);
  }

  function click() {
    tone(660, 0.08, 'sine', 0.12);
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
    }
    return muted;
  }

  return { ensure, setEngine, ring, land, crash, click, toggleMute };
}
