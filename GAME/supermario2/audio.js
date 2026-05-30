// 16-Bit SNES-Style Polyphonic Web Audio API Synth Engine
class SoundManager {
  constructor() {
    this.ctx = null;
  }

  init() {
    try {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    } catch (e) {
      console.warn("AudioContext failed to initialize:", e);
    }
  }

  // Create a polyphonic tone with envelope and filter
  playTone(freq, type, duration, gainStart = 0.15, gainEnd = 0.001, detune = 0, delay = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;

    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.detune.setValueAtTime(detune, now);

    // Warm retro lowpass filter
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2500, now);
    filter.frequency.exponentialRampToValueAtTime(800, now + duration);

    gainNode.gain.setValueAtTime(gainStart, now);
    gainNode.gain.exponentialRampToValueAtTime(gainEnd, now + duration);

    osc.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playJump() {
    this.init();
    if (!this.ctx) return;
    // Layered oscillator sweep for springy SNES feel
    this.playTone(180, 'triangle', 0.22, 0.2, 0.001);
    this.playTone(360, 'sine', 0.22, 0.1, 0.001, 10);
  }

  playCoin() {
    this.init();
    if (!this.ctx) return;
    // Beautiful dual chime arpeggio
    this.playTone(987.77, 'sine', 0.08, 0.1, 0.01, 0, 0); // B5
    this.playTone(1318.51, 'sine', 0.25, 0.08, 0.001, 0, 0.07); // E6
  }

  playStomp() {
    this.init();
    if (!this.ctx) return;
    // Deep heavy low-pass stomp crunch
    this.playTone(110, 'triangle', 0.12, 0.25, 0.01);
    this.playTone(55, 'sawtooth', 0.08, 0.15, 0.01);
  }

  playSkid() {
    this.init();
    if (!this.ctx) return;
    // Modulation tone to simulate rubber tire skid squeal
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1000, now);
    osc.frequency.linearRampToValueAtTime(1500, now + 0.15);

    // Apply rapid pitch modulation for screech
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    mod.frequency.value = 45; // Hz
    modGain.gain.value = 150; // Detune sweep range

    mod.connect(modGain);
    modGain.connect(osc.frequency);
    
    gainNode.gain.setValueAtTime(0.04, now);
    gainNode.gain.linearRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    mod.start(now);
    osc.start(now);
    mod.stop(now + 0.18);
    osc.stop(now + 0.18);
  }

  playPowerup() {
    this.init();
    if (!this.ctx) return;
    // Layered 16-bit ascending chord (Major 7th arpeggio)
    const notes = [261.63, 329.63, 392.00, 493.88, 523.25, 659.25, 783.99, 987.77]; // C4, E4, G4, B4, C5, E5, G5, B5
    notes.forEach((freq, idx) => {
      this.playTone(freq, 'triangle', 0.15, 0.08, 0.002, 5, idx * 0.05);
    });
  }

  playDie() {
    this.init();
    if (!this.ctx) return;
    // Melancholy descending sliding arpeggio
    const notes = [659.25, 622.25, 587.33, 554.37, 523.25, 392.00, 261.63]; // E5, D#5, D5, C#5, C5, G4, C4
    notes.forEach((freq, idx) => {
      this.playTone(freq, 'sawtooth', 0.25, 0.08, 0.005, -5, idx * 0.08);
    });
  }

  playShoot() {
    this.init();
    if (!this.ctx) return;
    // SNES bubble-laser pop sound effect
    this.playTone(880, 'sine', 0.05, 0.08, 0.001);
    this.playTone(1760, 'triangle', 0.08, 0.05, 0.001, 10, 0.02);
  }

  playThrow() {
    this.init();
    if (!this.ctx) return;
    // Throwing shell whoosh
    this.playTone(300, 'triangle', 0.15, 0.15, 0.001);
    this.playTone(150, 'sawtooth', 0.1, 0.1, 0.001);
  }

  playWin() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    
    // Polyphonic Victory Fanfare (Major Theme)
    const melody = [523.25, 659.25, 783.99, 1046.50, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, G5, C6, E6
    const duration = [0.18, 0.18, 0.18, 0.25, 0.12, 0.18, 0.6];
    const delays = [0, 0.18, 0.36, 0.54, 0.79, 0.91, 1.09];

    // Main Melody Voice
    melody.forEach((freq, idx) => {
      this.playTone(freq, 'square', duration[idx], 0.08, 0.005, 5, delays[idx]);
    });

    // Supporting Chord Voice (Harmony)
    const harmony = [329.63, 392.00, 523.25, 659.25, 523.25, 659.25, 783.99]; // E4, G4, C5, E5, C5, E5, G5
    harmony.forEach((freq, idx) => {
      this.playTone(freq, 'triangle', duration[idx], 0.06, 0.005, -5, delays[idx]);
    });
  }
}

const sounds = new SoundManager();
window.sounds = sounds;
