// Retro 8-bit Web Audio API Synthesizer Sound Generator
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

  // Play a simple tone with customized options
  playTone(freqStart, freqEnd, duration, type = 'square', gainStart = 0.1, gainEnd = 0.01) {
    if (!this.ctx) return;
    
    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, this.ctx.currentTime);
    
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, this.ctx.currentTime + duration);
    }
    
    gainNode.gain.setValueAtTime(gainStart, this.ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(gainEnd, this.ctx.currentTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);
    
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playJump() {
    this.init();
    // Quick sweep upwards (square wave)
    this.playTone(150, 600, 0.15, 'square', 0.1, 0.01);
  }

  playCoin() {
    this.init();
    if (!this.ctx) return;

    // Classic coin dual tone arpeggio
    const now = this.ctx.currentTime;
    
    const playToneAt = (freq, startDelay, duration) => {
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startDelay);
      
      gainNode.gain.setValueAtTime(0.08, now + startDelay);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + startDelay + duration);
      
      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      
      osc.start(now + startDelay);
      osc.stop(now + startDelay + duration);
    };

    playToneAt(987.77, 0, 0.08); // B5
    playToneAt(1318.51, 0.08, 0.25); // E6
  }

  playStomp() {
    this.init();
    // Deep crunch (triangle/noise simulation)
    this.playTone(120, 30, 0.15, 'triangle', 0.2, 0.01);
  }

  playPowerup() {
    this.init();
    if (!this.ctx) return;

    // Ascending arpeggio
    const notes = [330, 392, 659, 523, 587, 784]; // E4, G4, E5, C5, D5, G5
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      
      gainNode.gain.setValueAtTime(0.1, now + idx * 0.07);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.07 + 0.12);
      
      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.12);
    });
  }

  playDie() {
    this.init();
    if (!this.ctx) return;
    
    // Sad chromatic descending sweeps
    const notes = [500, 450, 400, 350, 300, 200, 100];
    const now = this.ctx.currentTime;
    
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      
      gainNode.gain.setValueAtTime(0.1, now + idx * 0.09);
      gainNode.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.09 + 0.15);
      
      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.15);
    });
  }

  playShoot() {
    this.init();
    // High-to-low noise/square laser
    this.playTone(800, 200, 0.12, 'sawtooth', 0.05, 0.01);
  }

  playWin() {
    this.init();
    if (!this.ctx) return;

    // Victory fanfare notes: C5, E5, G5, C6, G5, C6
    const notes = [523, 659, 784, 1047, 784, 1047];
    const durations = [0.15, 0.15, 0.15, 0.15, 0.15, 0.4];
    const now = this.ctx.currentTime;
    let accumTime = 0;

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gainNode = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + accumTime);
      
      gainNode.gain.setValueAtTime(0.08, now + accumTime);
      gainNode.gain.exponentialRampToValueAtTime(0.005, now + accumTime + durations[idx]);
      
      osc.connect(gainNode);
      gainNode.connect(this.ctx.destination);
      
      osc.start(now + accumTime);
      osc.stop(now + accumTime + durations[idx]);
      
      accumTime += durations[idx] + 0.02;
    });
  }
}

const sounds = new SoundManager();
window.sounds = sounds;
