// Sound: every noise is synthesised with WebAudio — engine growl that
// follows the throttle, wind rush, ring chimes, warning buzzes and the
// soft thump of a good touchdown. No audio files, nothing to download.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let enabled = true;

  function ensure() {
    if (context || !enabled) return context;
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return null;
    context = new Factory();
    engineOsc = context.createOscillator();
    engineOsc.type = "sawtooth";
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(context.destination);
    engineOsc.start();

    const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const windSource = context.createBufferSource();
    windSource.buffer = noise;
    windSource.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 900;
    windGain = context.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(context.destination);
    windSource.start();
    return context;
  }

  function tone(frequency, seconds, type = "sine", volume = 0.16, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    setEnabled(value) {
      enabled = value;
      if (!enabled && engineGain) engineGain.gain.value = 0;
      if (!enabled && windGain) windGain.gain.value = 0;
    },
    unlock() { if (ensure() && context.state === "suspended") context.resume(); },
    update(throttle, speedKnots, boosting) {
      if (!context || !enabled) return;
      const now = context.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 118 + (boosting ? 26 : 0), now, 0.08);
      engineGain.gain.setTargetAtTime(0.015 + throttle * 0.05, now, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.09, speedKnots / 2600), now, 0.15);
    },
    ring(centre) {
      tone(centre ? 1046 : 880, 0.28, "sine", 0.18);
      tone(centre ? 1568 : 1174, 0.4, "sine", 0.14, null, 0.07);
      if (centre) tone(2093, 0.5, "triangle", 0.1, null, 0.14);
    },
    warning() { tone(196, 0.22, "square", 0.07); },
    touchdown() { tone(120, 0.3, "sine", 0.22, 55); tone(660, 0.35, "triangle", 0.1, null, 0.05); },
    crash() { tone(90, 0.7, "sawtooth", 0.24, 34); tone(55, 0.9, "square", 0.16, 28, 0.05); },
    click() { tone(740, 0.07, "triangle", 0.08); },
    fanfare() {
      [523, 659, 784, 1046].forEach((note, index) => tone(note, 0.42, "triangle", 0.15, null, index * 0.13));
    },
  };
}
