/**
 * Every sound in Decodify is synthesized at runtime with the Web Audio API.
 * No audio files, no licences, nothing to download.
 *
 * Browsers only allow audio after a user gesture, so the AudioContext is
 * created on the first key press or tap. `M` toggles mute (saved).
 */

import { STORY_AUDIO } from '@/config/story';

const MUTE_KEY = 'decodify.muted.v1';

/** A minor-pentatonic scale over two octaves, in Hz (A3 upward). */
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];

type Wave = OscillatorType;

class Sfx {
  private ctx?: AudioContext;
  private master?: GainNode;
  private musicGain?: GainNode;
  private musicTimer?: number;
  private nextNoteAt = 0;
  private step = 0;
  private mood: keyof typeof STORY_AUDIO = 'quiet';
  muted = false;

  constructor() {
    if (typeof window === 'undefined') return;
    try {
      this.muted = window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
    const unlock = () => this.init();
    window.addEventListener('keydown', unlock);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', (event) => {
      if (event.code === 'KeyM' && !event.repeat) this.toggleMute();
    });
  }

  private init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = STORY_AUDIO[this.mood].level;
    this.musicGain.connect(this.master);
    this.startMusic();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      /* private mode: mute just won't persist */
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  /* ------------------------------------------------------------ voices */

  private tone(
    freq: number,
    duration: number,
    options: { wave?: Wave; volume?: number; delay?: number; slideTo?: number; out?: AudioNode } = {},
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + (options.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = options.wave ?? 'square';
    osc.frequency.setValueAtTime(freq, start);
    if (options.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(options.slideTo, start + duration);
    }
    const volume = options.volume ?? 0.2;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(options.out ?? this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise(duration: number, volume: number, filterFreq: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start);
  }

  /* ------------------------------------------------------- game sounds */

  jump(big = false): void {
    this.tone(big ? 300 : 360, big ? 0.22 : 0.14, {
      wave: 'square',
      volume: 0.09,
      slideTo: big ? 900 : 720,
    });
  }

  land(): void {
    this.noise(0.06, 0.08, 900);
  }

  /** Touching a stone: pitch climbs with the buffer length. */
  letter(index: number): void {
    const note = SCALE[Math.min(SCALE.length - 1, 3 + index)];
    this.tone(note, 0.12, { wave: 'triangle', volume: 0.22 });
    this.tone(note * 2, 0.08, { wave: 'sine', volume: 0.08, delay: 0.02 });
  }

  /** A word completed: a bright rising chord. */
  decoded(): void {
    [0, 2, 4, 7].forEach((n, i) => {
      this.tone(SCALE[n] * 2, 0.5, { wave: 'triangle', volume: 0.16, delay: i * 0.06 });
    });
    this.tone(SCALE[0], 0.6, { wave: 'sine', volume: 0.2 });
  }

  broken(): void {
    this.tone(140, 0.25, { wave: 'sawtooth', volume: 0.08, slideTo: 70 });
  }

  erase(): void {
    this.noise(0.25, 0.25, 500);
    this.tone(260, 0.2, { wave: 'sawtooth', volume: 0.06, slideTo: 90 });
  }

  freeze(): void {
    for (let i = 0; i < 6; i++) this.noise(0.05, 0.12, 4000 + i * 600, i * 0.04);
    this.tone(1318, 0.4, { wave: 'sine', volume: 0.06, delay: 0.1 });
  }

  coin(): void {
    this.tone(988, 0.07, { wave: 'square', volume: 0.07 });
    this.tone(1319, 0.12, { wave: 'square', volume: 0.07, delay: 0.06 });
  }

  stomp(): void {
    this.tone(220, 0.12, { wave: 'square', volume: 0.12, slideTo: 80 });
    this.noise(0.08, 0.15, 600);
  }

  hurt(): void {
    this.tone(330, 0.2, { wave: 'square', volume: 0.1, slideTo: 110 });
  }

  die(): void {
    [7, 5, 3, 0].forEach((n, i) => {
      this.tone(SCALE[n], 0.16, { wave: 'square', volume: 0.1, delay: i * 0.09 });
    });
  }

  goal(): void {
    [0, 2, 4, 5, 7, 9].forEach((n, i) => {
      this.tone(SCALE[n] * 2, 0.22, { wave: 'triangle', volume: 0.14, delay: i * 0.07 });
    });
  }

  select(): void {
    this.tone(660, 0.05, { wave: 'square', volume: 0.05 });
  }

  music(mood: keyof typeof STORY_AUDIO): void {
    this.mood = mood;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(STORY_AUDIO[mood].level, this.ctx.currentTime, 0.12);
    }
  }

  gaze(dark: boolean): void {
    this.tone(dark ? 198 : 580, 0.23, { wave: 'triangle', volume: 0.14, slideTo: dark ? 83 : 1040 });
    this.noise(0.17, 0.075, dark ? 620 : 4200);
  }

  /* ------------------------------------------------------------- music */

  /**
   * A quiet music-box loop: a slow pentatonic arpeggio over a soft bass.
   * Look-ahead scheduling (100 ms ahead, every 25 ms) keeps it in time.
   */
  private startMusic(): void {
    const ctx = this.ctx;
    if (!ctx || this.musicTimer !== undefined) return;
    const melody = [0, 4, 7, 4, 5, 9, 7, 4, 2, 4, 7, 9, 8, 7, 4, 2];
    const bass = [0, 0, 3, 3, 1, 1, 2, 2];
    const stepTime = 0.32;
    this.nextNoteAt = ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain) return;
      if (this.ctx.currentTime - this.nextNoteAt > 0.5) this.nextNoteAt = this.ctx.currentTime;
      while (this.nextNoteAt < this.ctx.currentTime + 0.1) {
        const delay = Math.max(0, this.nextNoteAt - this.ctx.currentTime);
        const n = melody[this.step % melody.length];
        const pitch = STORY_AUDIO[this.mood].pitch;
        this.tone(SCALE[n] * 2 * pitch, 0.6, {
          wave: 'triangle',
          volume: 0.35,
          delay,
          out: this.musicGain,
        });
        if (this.step % 2 === 0) {
          const b = bass[(this.step / 2) % bass.length];
          this.tone(SCALE[b] / 2 * pitch, 0.9, { wave: 'sine', volume: 0.5, delay, out: this.musicGain });
        }
        this.step += 1;
        this.nextNoteAt += stepTime;
      }
    }, 25);
  }
}

export const sfx = new Sfx();
