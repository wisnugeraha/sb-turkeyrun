// All sound is synthesized with WebAudio: no audio files, no network. The context is created
// lazily on the first user gesture (browsers block audio before that) and every effect is a
// short oscillator/noise envelope. A quiet plucky music loop runs while playing.
export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let melodyStep = 0;

  function ensure() {
    if (ctx !== null) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(master);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, when = 0, lowpass = 1200) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  // A gobble: three quick descending square blips.
  function gobble() {
    tone(520, 0.09, 'square', 0.22, 0, 380);
    tone(520, 0.09, 'square', 0.22, 0.11, 360);
    tone(460, 0.16, 'square', 0.24, 0.22, 300);
  }

  // Banjo-ish pluck loop: a cheerful pentatonic walk over a root bass note.
  const MELODY = [392, 440, 523, 587, 659, 587, 523, 440, 392, 330, 392, 440, 523, 440, 392, 330];
  const BASS = [131, 131, 175, 196, 131, 175, 196, 175];
  function musicTick() {
    if (!ctx || muted) return;
    const note = MELODY[melodyStep % MELODY.length];
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = note;
    gain.gain.setValueAtTime(0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
    osc.connect(gain);
    gain.connect(musicGain);
    osc.start(t0);
    osc.stop(t0 + 0.25);
    if (melodyStep % 4 === 0) {
      const bass = ctx.createOscillator();
      const bgain = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.value = BASS[(melodyStep / 4) % BASS.length];
      bgain.gain.setValueAtTime(0.6, t0);
      bgain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.5);
      bass.connect(bgain);
      bgain.connect(musicGain);
      bass.start(t0);
      bass.stop(t0 + 0.55);
    }
    melodyStep += 1;
  }

  return {
    unlock() {
      ensure();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master !== null) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    start() {
      gobble();
      tone(392, 0.12, 'triangle', 0.2, 0.05);
      tone(523, 0.2, 'triangle', 0.2, 0.16);
    },
    jump() {
      tone(280, 0.16, 'sine', 0.28, 0, 560);
    },
    doubleJump() {
      tone(420, 0.14, 'sine', 0.24, 0, 760);
    },
    pickup() {
      tone(880, 0.09, 'triangle', 0.22);
      tone(1318, 0.14, 'triangle', 0.2, 0.07);
    },
    hit() {
      noise(0.22, 0.5, 0, 900);
      tone(220, 0.3, 'sawtooth', 0.25, 0, 90);
      tone(520, 0.1, 'square', 0.2, 0.02, 300);
    },
    levelUp() {
      tone(523, 0.1, 'triangle', 0.22);
      tone(659, 0.1, 'triangle', 0.22, 0.09);
      tone(784, 0.18, 'triangle', 0.24, 0.18);
    },
    win() {
      const seq = [523, 659, 784, 1047, 784, 1047];
      seq.forEach((f, i) => tone(f, 0.22, 'triangle', 0.24, i * 0.13));
      gobble();
    },
    lose() {
      const seq = [392, 370, 349, 311];
      seq.forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.18, i * 0.16));
    },
    startMusic() {
      if (!ensure() || musicTimer !== null) return;
      melodyStep = 0;
      musicTimer = window.setInterval(musicTick, 210);
    },
    stopMusic() {
      if (musicTimer !== null) {
        window.clearInterval(musicTimer);
        musicTimer = null;
      }
    },
  };
}
