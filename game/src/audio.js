// Velocity Apex — synthesised sound: no audio files, everything is
// WebAudio oscillators and filtered noise. Silent until the first key
// press (browser autoplay rules), M toggles mute.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 28;
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 620;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  // speedRatio 0..1 (0 also silences the engine when parked).
  engine(speedRatio, boosting) {
    if (!this.ctx || this.muted) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      return;
    }
    const f = 52 + speedRatio * 175 + (boosting ? 42 : 0);
    this.engineOsc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(f * 0.5 + 3, this.ctx.currentTime, 0.06);
    this.engineFilter.frequency.setTargetAtTime(420 + speedRatio * 1500, this.ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(speedRatio < 0.02 ? 0 : 0.045 + speedRatio * 0.035, this.ctx.currentTime, 0.09);
  }

  beep(freq, seconds, when = 0) {
    if (!this.ensure() || this.muted) return;
    try {
      const t = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    } catch {
      // Audio is decoration; never break the game for it.
    }
  }

  countdown(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.22);
  }

  lapChime() {
    this.beep(660, 0.16, 0);
    this.beep(880, 0.2, 0.12);
  }

  nitroWhoosh() {
    if (!this.ensure() || this.muted) return;
    try {
      const dur = 0.7;
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.8;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch {
      // Decoration only.
    }
  }

  fanfare() {
    this.beep(523, 0.18, 0);
    this.beep(659, 0.18, 0.16);
    this.beep(784, 0.3, 0.32);
    this.beep(1047, 0.45, 0.5);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    return this.muted;
  }
}
