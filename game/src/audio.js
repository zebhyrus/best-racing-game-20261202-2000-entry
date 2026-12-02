// Synthesised sound, no audio files: an engine hum that follows the speed,
// a skid hiss when the tyres slide, and beeps for the lights and the finish.
// Everything is created lazily on the first user gesture, so browsers that
// block autoplay never hear a thing until the player starts the race.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let skidSrc = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped noise through a band-pass, silent until a slide.
      const length = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, duration, volume = 0.18) {
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + duration + 0.02);
    } catch {
      // A beep that fails is never worth breaking the race over.
    }
  }

  return {
    /** Call from the first gesture (start button, key press). */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Engine pitch and skid level, called every frame while racing. */
    update(speed, maxSpeed, slipping) {
      if (!ctx) return;
      const ratio = Math.min(1, speed / maxSpeed);
      const freq = 55 + ratio * 165;
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.05 + ratio * 0.05, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(slipping ? 0.09 : 0, ctx.currentTime, 0.05);
    },
    /** One beep per red light, a higher one for green. */
    countdownBeep(light) {
      if (!ensure()) return;
      beep(light > 0 ? 440 : 880, 0, light > 0 ? 0.12 : 0.35);
    },
    /** A short three-note flourish at the finish. */
    finishFanfare() {
      if (!ensure()) return;
      beep(523, 0, 0.16);
      beep(659, 0.16, 0.16);
      beep(784, 0.32, 0.34);
    },
    /** Silence the engine (title screen, pause, tab hidden). */
    mute() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
  };
}
