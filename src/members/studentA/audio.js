/**
 * Procedural WebAudio sound effects (member A, synchronized audio).
 *
 * No audio files are required: footsteps are filtered noise plus a low
 * thump, jumps are a short frequency sweep, and landings are a low impact.
 * Footstep calls are driven by the Walking clip's animation phase, so the
 * cadence changes with the animation rather than a wall-clock timer.
 */
export class AudioSystem {
  constructor({ volume = 0.8, muted = false } = {}) {
    this.volume = volume;
    this.muted = muted;
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.lastLandingAt = -Infinity;
  }

  async unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      const length = Math.floor(this.ctx.sampleRate * 0.4);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (this.master) {
      this.master.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.018,
      );
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master) {
      this.master.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.018,
      );
    }
  }

  noise({ duration = 0.08, gain = 0.1, frequency = 600, q = 0.8, type = 'bandpass' }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const envelope = this.ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(gain, now + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(envelope).connect(this.master);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  tone({ from = 220, to = 440, duration = 0.16, gain = 0.1, type = 'sine', delay = 0 }) {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + delay;
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  footstep() {
    const foot = Math.random() * 0.04;
    this.noise({ duration: 0.075, gain: 0.07, frequency: 520 + foot * 4000, q: 1.1 });
    this.tone({ from: 130, to: 76, duration: 0.07, gain: 0.055 });
  }

  jump() {
    this.tone({ from: 185, to: 440, duration: 0.18, gain: 0.09, type: 'triangle' });
    this.noise({ duration: 0.06, gain: 0.045, frequency: 900, type: 'highpass' });
  }

  land(impact = 0) {
    if (!this.ctx) return;
    if (this.ctx.currentTime - this.lastLandingAt < 0.08) return;
    this.lastLandingAt = this.ctx.currentTime;
    const strength = Math.max(0, Math.min(1, impact / 8));
    this.tone({ from: 105, to: 48, duration: 0.14, gain: 0.12 + strength * 0.16 });
    this.noise({ duration: 0.1, gain: 0.05 + strength * 0.06, frequency: 260, type: 'lowpass' });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((frequency, index) => {
      this.tone({
        from: frequency,
        to: frequency,
        duration: 0.26,
        gain: 0.09,
        type: 'triangle',
        delay: index * 0.11,
      });
    });
  }

  lose() {
    this.tone({ from: 330, to: 110, duration: 0.55, gain: 0.11, type: 'triangle' });
    this.tone({ from: 220, to: 82, duration: 0.65, gain: 0.08, type: 'sine', delay: 0.08 });
  }

  click() {
    this.noise({ duration: 0.035, gain: 0.025, frequency: 1600, type: 'highpass' });
  }

  setPaused() {
    // There is no continuous bed yet; individual effects finish naturally.
  }
}
