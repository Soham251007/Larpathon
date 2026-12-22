// Atmospheric Gothic Web Audio Synthesizer — Procedural Music + Tactile SFX
// Zero external assets. Ambient biomes sit on `ambientBus`, while Boss fights roar
// on a dedicated `bossBus` with Elden Ring / Bloodborne inspired orchestral scoring:
// thunderous war timpani, formant-filtered liturgical choir, saturated low brass,
// urgent spiccato strings, pipe organ pedals, and tolling cathedral bells.

export type MusicMood = 'title' | 'cozy' | 'catacomb' | 'sacred' | 'boss' | 'boss_p2' | 'victory';

const MOOD_SCALES: Record<MusicMood, number[]> = {
  // D natural minor / Dorian melancholic lullaby
  title: [146.83, 174.61, 220.0, 261.63, 293.66, 329.63, 349.23, 440.0],
  cozy: [146.83, 174.61, 220.0, 261.63, 293.66, 329.63, 349.23, 440.0, 523.25],
  // Phrygian eerie under-bed descent
  catacomb: [110.0, 116.54, 146.83, 164.81, 220.0, 233.08, 293.66, 329.63],
  // Gothic cathedral sacred fifths (D minor + harmonic raised C#)
  sacred: [146.83, 164.81, 174.61, 220.0, 277.18, 293.66, 349.23, 440.0, 554.37],
  // D harmonic minor / Phrygian monumental Soulsborne boss harmony
  boss: [73.42, 87.31, 98.0, 110.0, 116.54, 138.59, 146.83, 174.61, 220.0],
  boss_p2: [73.42, 82.41, 87.31, 110.0, 116.54, 138.59, 146.83, 174.61, 220.0],
  // Sunlit D major dawn resolution
  victory: [146.83, 185.0, 220.0, 293.66, 369.99, 440.0, 587.33],
};

const COZY_PATTERN = [4, 2, 5, 3, 6, 4, 2, 1, 4, 2, 7, 5, 4, 3, 2, 0];
const SACRED_PATTERN = [0, 3, 5, 3, 4, 2, 6, 4, 7, 5, 3, 2, 4, 3, 1, 0];
const CATACOMB_PATTERN = [0, -1, 2, -1, 4, -1, 1, -1, 0, -1, 3, -1, 5, -1, 2, -1];

// 4-phrase epic Soulsborne progression (Dm -> Bb -> Gm -> A7/sus4 -> resolves into Dm)
// Each chord lasts 12 eighth-note steps (two sweeping 3/4 / 6/8 waltz-march bars!)
interface BossChord {
  bass: number; // Pedal note (D1/Bb1/G1/A1 range)
  fifth: number; // Power fifth
  brass: number[]; // Roaring low brass voicing
  choir: number[]; // Liturgical choir voicing (AH / OH formants)
  ostinato: number[]; // 12-step cello spiccato line
  bell: number; // Tolling cathedral bell pitch
}

const BOSS_PROGRESSION: BossChord[] = [
  // Dm (Tragic Gothic Triumph)
  {
    bass: 73.42, // D2
    fifth: 110.0, // A2
    brass: [73.42, 110.0, 146.83, 174.61],
    choir: [146.83, 174.61, 220.0, 293.66, 349.23],
    ostinato: [146.83, 146.83, 220.0, 146.83, 174.61, 164.81, 146.83, 146.83, 220.0, 261.63, 220.0, 174.61],
    bell: 293.66, // D4
  },
  // Bb major (Sweeping Minor-Sixth Lift — classic Elden Ring heroism!)
  {
    bass: 58.27, // Bb1
    fifth: 87.31, // F2
    brass: [58.27, 87.31, 116.54, 146.83],
    choir: [116.54, 146.83, 174.61, 233.08, 293.66],
    ostinato: [116.54, 116.54, 174.61, 116.54, 146.83, 174.61, 116.54, 116.54, 233.08, 220.0, 174.61, 146.83],
    bell: 233.08, // Bb3
  },
  // Gm (Brooding Dark Descent)
  {
    bass: 49.0, // G1
    fifth: 73.42, // D2
    brass: [49.0, 73.42, 98.0, 116.54, 146.83],
    choir: [146.83, 196.0, 233.08, 293.66, 392.0],
    ostinato: [98.0, 98.0, 146.83, 98.0, 116.54, 146.83, 174.61, 146.83, 196.0, 174.61, 146.83, 116.54],
    bell: 196.0, // G3
  },
  // A7 / A harmonic minor tension (Vicious Phrygian pull back to Dm)
  {
    bass: 55.0, // A1
    fifth: 82.41, // E2
    brass: [55.0, 82.41, 110.0, 138.59, 164.81],
    choir: [138.59, 164.81, 220.0, 277.18, 329.63],
    ostinato: [110.0, 110.0, 164.81, 138.59, 164.81, 220.0, 174.61, 164.81, 138.59, 164.81, 220.0, 277.18],
    bell: 220.0, // A3
  },
];

// Soaring high soprano choir lament line for Phase 2 (`boss_p2`) — 48 steps
const BOSS_P2_CHOIR_MELODY: Array<number | null> = [
  // Over Dm
  587.33, null, null, 698.46, null, null, 659.25, null, null, 587.33, null, 523.25,
  // Over Bb
  466.16, null, null, 587.33, null, null, 698.46, null, null, 659.25, null, 587.33,
  // Over Gm
  587.33, null, null, 783.99, null, null, 698.46, null, 659.25, 587.33, null, 554.37,
  // Over A (climactic soaring C# -> E -> A/D)
  554.37, null, null, 659.25, null, null, 880.0, null, null, 783.99, null, 659.25,
];

function makeWarmDriveCurve(amount = 2.6): Float32Array<ArrayBuffer> {
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private bossBus: GainNode | null = null;
  private brassDrive: WaveShaperNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private bossReverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Dynamic soundtrack sequencer state
  private mood: MusicMood = 'title';
  private musicTimer: number | null = null;
  private step = 0;
  private hasPlayedBossCue = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.startMusicLoop();
  }

  private setupGraph(ctx: AudioContext): void {
    // Master gentle limiter + warm EQ so huge boss brass stays thunderous without clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 14;
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.14;

    const warmth = ctx.createBiquadFilter();
    warmth.type = 'highshelf';
    warmth.frequency.value = 4500;
    warmth.gain.value = -4.2;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.92;

    const sfx = ctx.createGain();
    sfx.gain.value = 0.68;

    const ambient = ctx.createGain();
    ambient.gain.value = this.isBossMood(this.mood) ? 0.0001 : 0.42;

    // Dedicated front-and-center boss orchestra bus!
    const boss = ctx.createGain();
    boss.gain.value = this.mood === 'boss_p2' ? 1.05 : this.mood === 'boss' ? 0.95 : 0.0001;

    // Warm analog tube saturation for snarling French horns / trombones
    const drive = ctx.createWaveShaper();
    drive.curve = makeWarmDriveCurve(2.4);
    drive.oversample = '2x';
    const brassTrim = ctx.createGain();
    brassTrim.gain.value = 0.62;
    drive.connect(brassTrim);
    brassTrim.connect(boss);

    // Synthesized lush 2.4s decaying gothic cathedral impulse response
    const rev = ctx.createConvolver();
    const revLen = Math.floor(ctx.sampleRate * 2.4);
    const revBuf = ctx.createBuffer(2, revLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = revBuf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < revLen; i++) {
        const env = Math.pow(1 - i / revLen, 2.65);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env;
      }
    }
    rev.buffer = revBuf;

    const revSend = ctx.createGain();
    revSend.gain.value = 0.38;

    const bossRevSend = ctx.createGain();
    bossRevSend.gain.value = 0.56;

    // Cached 1s white/pink noise buffer for crisp zero-allocation SFX & timpani mallet
    const nLen = ctx.sampleRate;
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < nLen; i++) {
      const w = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * w) / 1.04;
      nData[i] = (lastOut * 2.8 + w * 0.55) * 0.5;
    }
    this.noiseBuffer = nBuf;

    sfx.connect(warmth);
    ambient.connect(warmth);
    boss.connect(warmth);
    revSend.connect(rev);
    bossRevSend.connect(rev);
    rev.connect(warmth);
    warmth.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);

    this.masterGain = master;
    this.sfxGain = sfx;
    this.ambientBus = ambient;
    this.bossBus = boss;
    this.brassDrive = drive;
    this.reverbNode = rev;
    this.reverbSend = revSend;
    this.bossReverbSend = bossRevSend;
  }

  private isBossMood(m: MusicMood): boolean {
    return m === 'boss' || m === 'boss_p2';
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.92, now, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    const wasBoss = this.isBossMood(this.mood);
    const nowBoss = this.isBossMood(mood);
    this.mood = mood;

    if (this.ctx && this.ambientBus && this.bossBus) {
      const now = this.ctx.currentTime;
      this.ambientBus.gain.cancelScheduledValues(now);
      this.bossBus.gain.cancelScheduledValues(now);
      if (nowBoss) {
        // Hard-duck lingering cozy/catacomb lullaby so boss orchestra punches through instantly!
        this.ambientBus.gain.setTargetAtTime(0.0001, now, 0.06);
        this.bossBus.gain.setTargetAtTime(mood === 'boss_p2' ? 1.08 : 0.96, now, 0.05);
      } else {
        this.bossBus.gain.setTargetAtTime(0.0001, now, 0.14);
        this.ambientBus.gain.setTargetAtTime(0.42, now, 0.18);
      }
    }

    // Also softly trim SFX slightly during boss battles so the choir & brass breathe
    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(nowBoss ? 0.56 : 0.68, this.ctx.currentTime, 0.1);
    }

    if (nowBoss && !wasBoss) {
      this.step = 0;
      this.hasPlayedBossCue = false;
    } else if (!nowBoss) {
      this.step = 0;
      this.hasPlayedBossCue = false;
    }
    // Keep seamless rhythmic continuity when escalating boss -> boss_p2!

    // Restart timer immediately when switching mood so there's zero sluggish wait
    if (this.ctx && this.ctx.state === 'running' && this.musicTimer !== null && !(wasBoss && nowBoss)) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
      this.startMusicLoop();
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const tick = () => {
      this.scheduleMusicBeat();
      const tempoMs =
        this.mood === 'boss_p2'
          ? 128
          : this.mood === 'boss'
          ? 152
          : this.mood === 'catacomb'
          ? 520
          : this.mood === 'sacred'
          ? 440
          : this.mood === 'victory'
          ? 380
          : 410;
      this.musicTimer = window.setTimeout(tick, tempoMs);
    };
    tick();
  }

  private scheduleMusicBeat(): void {
    if (this.muted || !this.ctx || !this.ambientBus || !this.bossBus || !this.reverbSend) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const s = this.step++;

    if (this.isBossMood(this.mood)) {
      this.scheduleBossBeat(s, now, this.mood === 'boss_p2');
      return;
    }

    const scale = MOOD_SCALES[this.mood];
    if (this.mood === 'catacomb') {
      if (s % 8 === 0) {
        this.playPadChord([scale[0] * 0.5, scale[2] * 0.5], now, 3.8, 0.055);
      }
      const idx = CATACOMB_PATTERN[s % CATACOMB_PATTERN.length];
      if (idx >= 0) {
        this.playBell(scale[idx] * 2, now, 2.2, 0.032, this.ambientBus, 0.8);
      }
      if (s % 6 === 3) {
        this.waterDrip(now);
      }
    } else if (this.mood === 'sacred') {
      if (s % 8 === 0) {
        this.playPadChord([scale[0] * 0.5, scale[3] * 0.5, scale[2]], now, 3.5, 0.048);
      }
      const idx = SACRED_PATTERN[s % SACRED_PATTERN.length];
      this.playMusicNote(scale[idx % scale.length], now, 0.9, 'sine', 0.048, 1600, 0.65, this.ambientBus);
      if (s % 8 === 0) {
        this.playBell(scale[5], now, 2.8, 0.036, this.ambientBus, 0.85);
      }
    } else if (this.mood === 'victory') {
      if (s % 8 === 0) {
        this.playPadChord([scale[0], scale[1], scale[2], scale[4]], now, 3.2, 0.055);
      }
      const idx = s % scale.length;
      this.playBell(scale[idx], now, 1.9, 0.045, this.ambientBus, 0.85);
    } else {
      // Cozy / Title — melancholic Dirtmouth felt-piano / music box lullaby
      const idx = COZY_PATTERN[s % COZY_PATTERN.length];
      if (s % 8 === 0) {
        const root = s % 16 === 0 ? scale[0] * 0.5 : scale[1] * 0.5;
        this.playPadChord([root, root * 1.5, root * 2], now, 3.4, 0.042);
      }
      const freq = scale[idx % scale.length];
      this.playMusicNote(freq, now, 0.72, 'sine', 0.052, 1800, 0.58, this.ambientBus);
      if (s % 4 === 0) {
        this.playMusicNote(freq * 2, now + 0.02, 0.95, 'sine', 0.022, 2400, 0.8, this.ambientBus);
      }
    }
  }

  // ---------- ELDEN RING / SOUSBORNE ORCHESTRAL BOSS SEQUENCER ----------
  private scheduleBossBeat(s: number, now: number, p2: boolean): void {
    if (!this.bossBus || !this.bossReverbSend) return;

    const cycleStep = s % 48; // 4 chords x 12 eighth-note steps (sweeping 6/8 feel!)
    const chordIdx = Math.floor(cycleStep / 12);
    const localStep = cycleStep % 12;
    const chord = BOSS_PROGRESSION[chordIdx];
    const stepDur = p2 ? 0.128 : 0.152;
    const barDur = stepDur * 12;

    // Monumental opening announcement on boss entry!
    if (!this.hasPlayedBossCue) {
      this.hasPlayedBossCue = true;
      this.playTimpani(55, now, 0.44);
      this.playBrassChord(chord.brass, now, 1.55, 0.24);
      this.playBell(chord.bell, now, 2.8, 0.18, this.bossBus, 0.9);
    }

    // 1. THUNDEROUS WAR TIMPANI & TAIKO PULSE (3/4 + 6/8 dramatic accents!)
    if (localStep === 0) {
      this.playTimpani(chord.bass * 0.75, now, p2 ? 0.42 : 0.36);
    } else if (localStep === 6) {
      this.playTimpani(chord.bass * 0.85, now, p2 ? 0.32 : 0.26);
    } else if (localStep === 4 || localStep === 10) {
      // Iconic Soulsborne pickup thud ("DUM ... dum DUM ... dum")
      this.playTimpani(chord.fifth * 0.65, now, p2 ? 0.22 : 0.15);
    } else if (p2 && (localStep === 3 || localStep === 9)) {
      this.playTimpani(chord.bass * 1.1, now, 0.16);
    }
    // Building timpani roll heading into each new chord / phrase
    if (localStep === 11) {
      this.playTimpani(chord.bass * 0.95, now + stepDur * 0.5, 0.2);
    }

    // 2. MONUMENTAL LITURGICAL CHOIR (Vowel Formant Synthesis: AH / OH!)
    if (localStep === 0) {
      const vowel = chordIdx % 2 === 0 ? 'ah' : 'oh';
      this.playChoirChord(
        chord.choir,
        now,
        barDur * 1.04,
        p2 ? 0.26 : 0.21,
        vowel
      );
    }

    // 3. ROARING LOW BRASS HORNS (French Horns & Trombones power blasts!)
    if (localStep === 0) {
      this.playBrassChord(chord.brass, now, barDur * 0.62, p2 ? 0.22 : 0.17);
    } else if (localStep === 6) {
      // Mid-bar brass swell response
      this.playBrassChord([chord.bass, chord.fifth, chord.brass[2]], now, barDur * 0.44, p2 ? 0.18 : 0.13);
    } else if (p2 && localStep === 9) {
      this.playBrassChord([chord.fifth, chord.brass[2], chord.brass[3]], now, stepDur * 2.5, 0.14);
    }

    // 4. DEEP CATHEDRAL PIPE ORGAN PEDAL (roots the whole arena)
    if (localStep === 0) {
      this.playOrganPedal(chord.bass, now, barDur * 0.96, p2 ? 0.2 : 0.15);
    }

    // 5. URGENT SPICCATO CELLOS / STRING OSTINATO
    const ostFreq = chord.ostinato[localStep];
    const accent = localStep === 0 || localStep === 6 ? 1.25 : localStep % 3 === 0 ? 1.05 : 0.82;
    this.playSpiccatoString(
      ostFreq,
      now,
      stepDur * 0.92,
      (p2 ? 0.13 : 0.105) * accent
    );
    if (p2 && localStep % 2 === 0) {
      // Driving octave violin doublestop in Phase 2
      this.playSpiccatoString(ostFreq * 2, now, stepDur * 0.8, 0.068 * accent);
    }

    // 6. SOARING PHASE 2 SOPRANO CHOIR LAMENT MELODY
    if (p2) {
      const melFreq = BOSS_P2_CHOIR_MELODY[cycleStep];
      if (melFreq) {
        this.playSopranoChoirNote(melFreq, now, stepDur * 3.1, 0.155);
      }
    }

    // 7. TOLLING BRONZE CATHEDRAL BELLS on dramatic phrase turns
    if (cycleStep === 0 || cycleStep === 24) {
      this.playBell(chord.bell, now, 3.0, p2 ? 0.16 : 0.125, this.bossBus, 0.92);
    } else if (p2 && localStep === 0) {
      this.playBell(chord.bell * 2, now, 1.9, 0.08, this.bossBus, 0.88);
    }
  }

  private playTimpani(freq: number, when: number, vol: number): void {
    if (!this.ctx || !this.bossBus || !this.bossReverbSend) return;
    try {
      // Resonant booming kettle body
      const osc = this.ctx.createOscillator();
      const bodyGain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 1.9, when);
      osc.frequency.exponentialRampToValueAtTime(Math.max(32, freq * 0.72), when + 0.14);
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.56), when + 0.62);

      bodyGain.gain.setValueAtTime(0.0001, when);
      bodyGain.gain.linearRampToValueAtTime(vol, when + 0.006);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.68);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;

      osc.connect(lp);
      lp.connect(bodyGain);
      bodyGain.connect(this.bossBus);

      // Subtle triangle skin slap harmonic
      const skin = this.ctx.createOscillator();
      const skinGain = this.ctx.createGain();
      skin.type = 'triangle';
      skin.frequency.setValueAtTime(freq * 3.1, when);
      skin.frequency.exponentialRampToValueAtTime(freq * 1.2, when + 0.09);
      skinGain.gain.setValueAtTime(0.0001, when);
      skinGain.gain.linearRampToValueAtTime(vol * 0.32, when + 0.004);
      skinGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.11);
      skin.connect(skinGain);
      skinGain.connect(this.bossBus);

      // Soft felt mallet noise impact into cathedral reverb
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 240;
        bp.Q.value = 0.8;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, when);
        ng.gain.linearRampToValueAtTime(vol * 0.42, when + 0.004);
        ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.bossBus);
        ng.connect(this.bossReverbSend);
        src.start(when, Math.random() * 0.3, 0.15);
      }

      const send = this.ctx.createGain();
      send.gain.value = 0.45;
      bodyGain.connect(send);
      send.connect(this.bossReverbSend);

      osc.start(when);
      osc.stop(when + 0.72);
      skin.start(when);
      skin.stop(when + 0.14);
    } catch {
      // ignore
    }
  }

  private playBrassChord(freqs: number[], when: number, dur: number, vol: number): void {
    if (!this.ctx || !this.brassDrive || !this.bossReverbSend) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    // Signature brass horn flare envelope!
    filter.frequency.setValueAtTime(340, when);
    filter.frequency.exponentialRampToValueAtTime(2150, when + Math.min(0.11, dur * 0.22));
    filter.frequency.exponentialRampToValueAtTime(860, when + dur);

    const chordGain = this.ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, when);
    chordGain.gain.linearRampToValueAtTime(vol, when + Math.min(0.09, dur * 0.18));
    chordGain.gain.setValueAtTime(vol * 0.86, when + Math.min(dur * 0.65, dur - 0.05));
    chordGain.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    const send = this.ctx.createGain();
    send.gain.value = 0.46;

    filter.connect(chordGain);
    chordGain.connect(this.brassDrive);
    chordGain.connect(send);
    send.connect(this.bossReverbSend);

    const perVoice = 1 / Math.max(1, freqs.length);
    for (const f of freqs) {
      try {
        // Two detuned sawtooth oscillators per brass voice = huge cinematic horn section!
        for (const detune of [-7, 7]) {
          const osc = this.ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, when);
          osc.detune.value = detune;
          const vg = this.ctx.createGain();
          vg.gain.value = perVoice * 0.52;
          osc.connect(vg);
          vg.connect(filter);
          osc.start(when);
          osc.stop(when + dur + 0.04);
        }
      } catch {
        // ignore
      }
    }
  }

  private playChoirChord(
    freqs: number[],
    when: number,
    dur: number,
    vol: number,
    vowel: 'ah' | 'oh'
  ): void {
    if (!this.ctx || !this.bossBus || !this.bossReverbSend) return;
    // Dual parallel vowel formant filters emulate chanting gothic choir!
    const f1Hz = vowel === 'ah' ? 720 : 440;
    const f2Hz = vowel === 'ah' ? 1240 : 810;

    const sum = this.ctx.createGain();
    sum.gain.setValueAtTime(0.0001, when);
    sum.gain.linearRampToValueAtTime(vol, when + Math.min(0.28, dur * 0.25));
    sum.gain.setValueAtTime(vol * 0.9, when + Math.max(0.3, dur * 0.72));
    sum.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    const formant1 = this.ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.value = f1Hz;
    formant1.Q.value = 3.2;

    const formant2 = this.ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.value = f2Hz;
    formant2.Q.value = 3.8;

    const outMix = this.ctx.createGain();
    outMix.gain.value = 1.65;

    sum.connect(formant1);
    sum.connect(formant2);
    formant1.connect(outMix);
    formant2.connect(outMix);
    outMix.connect(this.bossBus);

    const send = this.ctx.createGain();
    send.gain.value = 0.78;
    outMix.connect(send);
    send.connect(this.bossReverbSend);

    const perVoice = 1 / Math.max(1, freqs.length);
    for (const f of freqs) {
      try {
        for (const detune of [-9, 0, 9]) {
          const osc = this.ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, when);
          osc.detune.value = detune;
          const vg = this.ctx.createGain();
          vg.gain.value = perVoice * 0.34;
          osc.connect(vg);
          vg.connect(sum);
          osc.start(when);
          osc.stop(when + dur + 0.05);
        }
      } catch {
        // ignore
      }
    }
  }

  private playSopranoChoirNote(freq: number, when: number, dur: number, vol: number): void {
    if (!this.ctx || !this.bossBus || !this.bossReverbSend) return;
    try {
      const f1 = this.ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.value = 980;
      f1.Q.value = 3.0;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(vol, when + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);

      // Gentle expressive vocal vibrato
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 5.4;
      lfoGain.gain.value = freq * 0.011;
      lfo.connect(lfoGain);

      f1.connect(gain);
      gain.connect(this.bossBus);
      const send = this.ctx.createGain();
      send.gain.value = 0.85;
      gain.connect(send);
      send.connect(this.bossReverbSend);

      for (const det of [-6, 6]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, when);
        osc.detune.value = det;
        lfoGain.connect(osc.frequency);
        osc.connect(f1);
        osc.start(when);
        osc.stop(when + dur + 0.05);
      }
      lfo.start(when);
      lfo.stop(when + dur + 0.05);
    } catch {
      // ignore
    }
  }

  private playSpiccatoString(freq: number, when: number, dur: number, vol: number): void {
    if (!this.ctx || !this.bossBus || !this.bossReverbSend) return;
    try {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      osc2.frequency.setValueAtTime(freq, when);
      osc2.detune.value = 6;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1650, when);
      filter.frequency.exponentialRampToValueAtTime(480, when + dur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(vol, when + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.bossBus);

      const send = this.ctx.createGain();
      send.gain.value = 0.25;
      gain.connect(send);
      send.connect(this.bossReverbSend);

      osc.start(when);
      osc2.start(when);
      osc.stop(when + dur + 0.03);
      osc2.stop(when + dur + 0.03);
    } catch {
      // ignore
    }
  }

  private playOrganPedal(freq: number, when: number, dur: number, vol: number): void {
    if (!this.ctx || !this.bossBus) return;
    try {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(vol, when + 0.06);
      gain.gain.setValueAtTime(vol * 0.85, when + dur * 0.78);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      lp.connect(gain);
      gain.connect(this.bossBus);

      for (const [mul, gMul] of [
        [0.5, 0.7],
        [1, 0.65],
        [1.5, 0.3],
      ]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * mul, when);
        const vg = this.ctx.createGain();
        vg.gain.value = gMul;
        osc.connect(vg);
        vg.connect(lp);
        osc.start(when);
        osc.stop(when + dur + 0.04);
      }
    } catch {
      // ignore
    }
  }

  // ---------- Ambient Biome Music Primitives ----------
  private playMusicNote(
    freq: number,
    when: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    lpHz: number,
    reverbAmt: number,
    dest?: GainNode
  ): void {
    const target = dest || this.ambientBus;
    if (!this.ctx || !target || !this.reverbSend) return;
    try {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      const send = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, when);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lpHz, when);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, lpHz * 0.35), when + dur);

      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(vol, when + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);

      send.gain.value = reverbAmt;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(target);
      gain.connect(send);
      send.connect(target === this.bossBus && this.bossReverbSend ? this.bossReverbSend : this.reverbSend);
      osc.start(when);
      osc.stop(when + dur + 0.04);
    } catch {
      // ignore
    }
  }

  private playPadChord(freqs: number[], when: number, dur: number, vol: number): void {
    if (!this.ctx || !this.ambientBus || !this.reverbSend) return;
    for (const f of freqs) {
      try {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f * (0.996 + Math.random() * 0.008), when);
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.linearRampToValueAtTime(vol / freqs.length, when + dur * 0.32);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ambientBus);
        gain.connect(this.reverbSend);
        osc.start(when);
        osc.stop(when + dur + 0.05);
      } catch {
        // ignore
      }
    }
  }

  private playBell(
    freq: number,
    when: number,
    dur: number,
    vol: number,
    dest?: GainNode,
    reverbAmt = 0.85
  ): void {
    const target = dest || this.ambientBus;
    if (!this.ctx || !target) return;
    // Inharmonic bronze cathedral bell partial ratios
    for (const [ratio, gainMul] of [
      [0.5, 0.42],
      [1, 1.0],
      [2.0, 0.35],
      [2.76, 0.16],
    ]) {
      this.playMusicNote(freq * ratio, when, dur / Math.max(0.9, ratio * 0.85), 'sine', vol * gainMul, 3200, reverbAmt, target);
    }
  }

  private waterDrip(when: number): void {
    if (!this.ctx || !this.reverbSend || !this.ambientBus) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = 780 + Math.random() * 520;
      osc.frequency.setValueAtTime(base, when);
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, when + 0.06);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(0.025, when + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
      osc.connect(gain);
      gain.connect(this.reverbSend);
      osc.start(when);
      osc.stop(when + 0.09);
    } catch {
      // ignore
    }
  }

  // ---------- Tactile Filtered SFX Primitives (ZERO harsh raw square waves!) ----------
  private sfxTone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    lpHz = 2200,
    reverbAmt = 0.18,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now);
      if (f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), now + dur);
      }
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lpHz, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(120, lpHz * 0.4), now + dur);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.01, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      if (reverbAmt > 0 && this.reverbSend) {
        const s = this.ctx.createGain();
        s.gain.value = reverbAmt;
        gain.connect(s);
        s.connect(this.reverbSend);
      }
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore
    }
  }

  private sfxNoise(
    dur: number,
    freqStart: number,
    freqEnd: number,
    Q: number,
    vol: number,
    reverbAmt = 0.12,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = Q;
      filter.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + dur);
      }
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.01, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      if (reverbAmt > 0 && this.reverbSend) {
        const s = this.ctx.createGain();
        s.gain.value = reverbAmt;
        gain.connect(s);
        s.connect(this.reverbSend);
      }
      src.start(now, Math.random() * 0.5, dur + 0.02);
    } catch {
      // ignore
    }
  }

  private jitter(val: number, amt = 0.08): number {
    return val * (1 - amt + Math.random() * amt * 2);
  }

  // ---------- Game SFX ----------
  public playJump(): void {
    this.sfxNoise(0.085, 620, 1450, 1.8, 0.09, 0.12);
    this.sfxTone(this.jitter(145), 255, 0.09, 'sine', 0.065, 900, 0.08);
  }

  public playLand(): void {
    this.sfxTone(this.jitter(95), 42, 0.085, 'sine', 0.11, 320, 0.06);
    this.sfxNoise(0.055, 340, 180, 1.0, 0.075, 0.05);
  }

  public playDash(): void {
    this.sfxNoise(0.16, 1450, 420, 1.4, 0.16, 0.25);
    this.sfxTone(190, 82, 0.13, 'triangle', 0.06, 520, 0.12);
  }

  public playSlash(): void {
    this.sfxNoise(0.095, 2900, 780, 2.2, 0.15, 0.18);
    this.sfxTone(this.jitter(680), 260, 0.07, 'triangle', 0.045, 2600, 0.22);
  }

  public playSlam(): void {
    this.sfxTone(this.jitter(118), 36, 0.26, 'sine', 0.19, 320, 0.3);
    this.sfxTone(this.jitter(220), 68, 0.14, 'triangle', 0.08, 700, 0.18);
    this.sfxNoise(0.18, 680, 160, 0.9, 0.18, 0.28);
  }

  public playHit(): void {
    this.sfxTone(this.jitter(185), 62, 0.09, 'triangle', 0.15, 820, 0.14);
    this.sfxNoise(0.05, 1950, 620, 2.6, 0.14, 0.18);
    this.sfxTone(this.jitter(920), 640, 0.05, 'sine', 0.032, 3200, 0.3);
  }

  public playKill(): void {
    this.sfxTone(this.jitter(140), 48, 0.18, 'sine', 0.18, 420, 0.25);
    this.sfxNoise(0.14, 1600, 320, 1.5, 0.14, 0.35);
    this.sfxTone(this.jitter(440), 293.66, 0.28, 'sine', 0.06, 2200, 0.55, 0.02);
  }

  public playPogo(): void {
    this.sfxTone(this.jitter(784), 784, 0.22, 'sine', 0.09, 3800, 0.52);
    this.sfxTone(this.jitter(1568), 1480, 0.14, 'sine', 0.038, 4200, 0.65);
    this.sfxNoise(0.04, 3400, 1800, 3.0, 0.08, 0.2);
  }

  public playSpring(): void {
    this.sfxTone(170, 420, 0.19, 'triangle', 0.095, 1500, 0.25);
    this.sfxTone(340, 260, 0.16, 'sine', 0.05, 1800, 0.3, 0.05);
  }

  public playPillowBounce(): void {
    this.sfxNoise(0.11, 520, 220, 0.85, 0.1, 0.12);
    this.sfxTone(this.jitter(105), 165, 0.12, 'sine', 0.09, 440, 0.1);
  }

  public playHurt(): void {
    this.sfxTone(125, 42, 0.2, 'triangle', 0.19, 360, 0.24);
    this.sfxNoise(0.12, 480, 140, 0.9, 0.15, 0.2);
  }

  public playSip(): void {
    this.sfxTone(1480, 1520, 0.1, 'sine', 0.032, 3600, 0.45);
    this.sfxNoise(0.16, 460, 1180, 2.4, 0.08, 0.12, 0.04);
    this.sfxTone(293.66, 440, 0.16, 'sine', 0.048, 1200, 0.3, 0.08);
  }

  public playLamp(): void {
    const notes = [293.66, 369.99, 440.0, 587.33];
    notes.forEach((n, i) => {
      this.sfxTone(n, n, 0.72, 'sine', 0.058, 2800, 0.75, i * 0.075);
      this.sfxTone(n * 2, n * 2, 0.45, 'sine', 0.02, 3600, 0.85, i * 0.075);
    });
  }

  public playSwitch(): void {
    this.sfxNoise(0.06, 900, 280, 1.5, 0.14, 0.15);
    this.sfxTone(165, 92, 0.1, 'triangle', 0.11, 560, 0.15);
    this.sfxTone(440, 440, 0.55, 'sine', 0.055, 2400, 0.7, 0.08);
  }

  public playMote(): void {
    const f = this.jitter(784, 0.04);
    this.sfxTone(f, f * 1.01, 0.28, 'sine', 0.048, 3200, 0.65);
  }

  public playAlarm(): void {
    this.sfxTone(220, 218, 0.46, 'sine', 0.085, 1600, 0.65);
    this.sfxTone(440, 434, 0.34, 'triangle', 0.032, 2200, 0.72);
    this.sfxNoise(0.05, 1200, 400, 1.6, 0.06, 0.3);
  }

  public playTelegraph(): void {
    this.sfxTone(180, 270, 0.22, 'triangle', 0.048, 720, 0.42);
    this.sfxNoise(0.18, 520, 1100, 2.8, 0.038, 0.35);
  }

  public playSnooze(): void {
    this.sfxTone(293.66, 220, 0.45, 'sine', 0.075, 1400, 0.65, 0);
    this.sfxTone(220, 146.83, 0.68, 'sine', 0.08, 1100, 0.75, 0.22);
  }

  public playBossDefeat(): void {
    this.sfxTone(73.42, 72, 1.8, 'sine', 0.2, 480, 0.85, 0);
    const chord = [146.83, 220.0, 293.66, 369.99, 440.0];
    chord.forEach((f, i) => {
      this.sfxTone(f, f, 1.65, 'sine', 0.07, 2800, 0.88, i * 0.09);
    });
  }

  public playVictory(): void {
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0];
    notes.forEach((f, i) => {
      this.sfxTone(f, f, 1.7, 'sine', 0.06, 3400, 0.9, i * 0.11);
    });
    this.sfxTone(146.83, 146.83, 2.2, 'triangle', 0.05, 800, 0.85, 0.2);
  }
}

export const sfx = new SoundEngine();
