// No network assets or timers for game cues. The audio clock shapes each transient
// independently of frame rate, including the instant the strand takes the load.
export function createSkylineAudio(enabled = true) {
  let muted = !enabled,
    paused = false,
    engine,
    sleep;
  const active = () => engine && !muted && !paused && engine.ctx.state !== "closed";
  function apply(gesture = false) {
    clearTimeout(sleep);
    if (!engine || engine.ctx.state === "closed") return;
    const { ctx, level } = engine;
    const playing = active();
    level.gain.setTargetAtTime(playing ? 0.73 : 0, ctx.currentTime, 0.012);
    if (!playing) {
      // Let the fader and any detached one-shots finish before freezing the clock.
      sleep = setTimeout(() => {
        if (ctx.state === "running" && !active()) ctx.suspend().catch(() => {});
      }, 950);
    }
    // A dialog's close event may run after the Resume tap loses activation.
    // Wake Web Audio in the tap itself and keep the fader down until close.
    if ((playing || gesture) && ctx.state !== "running") {
      ctx.resume().catch((e) => console.warn("Skyline audio will retry on input", e));
    }
  }

  return {
    get muted() {
      return muted;
    },
    setMuted(value) {
      muted = value;
      apply();
    },
    setPaused(value) {
      paused = value;
      apply();
    },
    unlock() {
      if (muted) return;
      if (!engine || engine.ctx.state === "closed") {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        try {
          if (navigator.audioSession) navigator.audioSession.type = "playback";
        } catch {
          /* optional */
        }
        let ctx;
        try {
          ctx = new Context({ latencyHint: "interactive" });
          engine = build(ctx);
        } catch (e) {
          ctx?.close().catch(() => {});
          console.warn("Skyline audio unavailable", e);
          return;
        }
      }
      apply(true);
    },
    update(dt, pos, vel, attached) {
      if (active()) engine.update(dt, pos, vel, attached);
    },
    cast(side) {
      if (active()) engine.cast(side);
    },
    release(perfect) {
      if (active()) engine.release(perfect);
    },
  };
}

function build(ctx) {
  const mix = ctx.createDynamicsCompressor();
  mix.threshold.value = -9;
  mix.knee.value = 7;
  mix.ratio.value = 5;
  mix.attack.value = 0.003;
  mix.release.value = 0.15;
  const level = ctx.createGain();
  level.gain.value = 0;
  // A fast double tap can overlap two attacks inside the compressor's attack time.
  // Leave normal transients unchanged and round only peaks above -6 dBFS.
  const headroom = ctx.createGain();
  headroom.gain.value = 0.5;
  const safety = ctx.createWaveShaper();
  safety.curve = Float32Array.from({ length: 1025 }, (_, i) => {
    const amplitude = (i - 512) / 256;
    const edge = Math.abs(amplitude) - 0.5;
    return edge <= 0 ? amplitude : Math.sign(amplitude) * (0.5 + 0.23 * Math.tanh(edge / 0.23));
  });
  mix.connect(level).connect(headroom).connect(safety).connect(ctx.destination);

  // Different loop lengths and playback rates keep the rushing layers out of phase.
  const noise = [2.37, 3.13].map((seconds) => {
    const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    return b;
  });
  function output(node, pan) {
    const volume = ctx.createGain();
    volume.gain.value = 0;
    node.connect(volume);
    if (!ctx.createStereoPanner) {
      volume.connect(mix);
      return { gain: volume.gain };
    }
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    volume.connect(stereo).connect(mix);
    return { gain: volume.gain, pan: stereo.pan };
  }
  function air(index, pan, q, rate) {
    const source = ctx.createBufferSource();
    source.buffer = noise[index];
    source.loop = true;
    source.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    source.connect(filter);
    return { source, hz: filter.frequency, ...output(filter, pan) };
  }
  function bed(index, pan, q, rate) {
    const voice = air(index, pan, q, rate);
    voice.source.start(0, Math.random());
    return voice;
  }
  const rush = bed(0, 0, 0.59, 1);
  const left = bed(1, -0.79, 1.1, 0.84);
  const right = bed(0, 0.79, 1.1, 0.93);
  const fiber = bed(1, 0, 11, 1.07);

  // Two source types use the same short attack and damped tail. One-shots
  // always have a stop time and are left unreferenced after scheduling.
  function sweep(at, duration, from, to, amplitude, attack, pan, q = 0) {
    let source, gain, hz;
    if (q) {
      ({ source, gain, hz } = air(1, pan, q, 1));
      source.start(at, Math.random());
    } else {
      source = ctx.createOscillator();
      hz = source.frequency;
      gain = output(source, pan).gain;
      source.start(at);
    }
    hz.setValueAtTime(from, at);
    hz.exponentialRampToValueAtTime(to, at + duration * 0.8);
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(amplitude, at + attack);
    gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.stop(at + duration);
  }
  let elapsed = 0,
    hand = -0.44,
    lastCue = -1,
    lastCast = -1,
    lastRelease = -1;
  function steer(voice, hz, gain, at) {
    voice.hz.setTargetAtTime(hz, at, 0.048);
    voice.gain.setTargetAtTime(gain, at, 0.035);
  }
  return {
    ctx,
    level,
    update(dt, pos, vel, attached) {
      elapsed += dt;
      const t = ctx.currentTime;
      const speed = Math.min(1.13, Math.hypot(vel.x, vel.y, vel.z) / 83);
      const pressure = speed * speed;
      const near = Math.max(0, 1 - pos.y / 86);
      const duck = 1 - 0.48 * Math.exp(-9 * (t - lastCue));
      // Low body in the dive, an airy top at the crest. The outside ear
      // hears gaps between blocks as the player skims the avenue.
      const breeze = 1 + Math.sin(elapsed * 2.6) * 0.08 + Math.sin(elapsed * 4.3) * 0.045;
      steer(rush, 125 + 205 * pressure, (0.115 + 0.39 * pressure) * duck * breeze, t);
      const side = pos.x / 15;
      const passage = near * (0.63 + 0.37 * Math.cos((pos.z * Math.PI) / 13));
      const airLevel = 0.056 + 0.072 * pressure;
      steer(left, 1040 - 580 * passage, (airLevel + passage * (1 - side) * 0.18) * duck, t);
      steer(right, 890 - 360 * passage, (airLevel + passage * (1 + side) * 0.18) * duck, t);
      const load = Math.max(0, 1 - Math.abs(vel.y) / 60);
      const grain = 0.68 + 0.22 * Math.sin(54 * elapsed) + 0.1 * Math.sin(79 * elapsed);
      steer(
        fiber,
        435 + 300 * load + 12 * Math.sin(17 * elapsed),
        attached ? grain * (0.17 + 0.62 * load) : 0,
        t,
      );
    },
    cast(side) {
      hand = side ? 0.44 : -0.44;
      const t = ctx.currentTime;
      fiber.pan?.setTargetAtTime(hand, t, 0.015);
      if (t - lastCast < 0.09) return;
      lastCast = lastCue = t;
      const pitch = 0.95 + Math.random() * 0.1;
      // Wrist snap, line unspooling, then the catch at the tip's arrival.
      sweep(t, 0.105, 325 * pitch, 88, 0.22, 0.003, hand);
      sweep(t, 0.19, 3000 * pitch, 670, 1.35, 0.007, hand, 1.35);
      sweep(t + 0.045, 0.19, 1250, 2450 * pitch, 0.79, 0.039, hand, 3.5);
      sweep(t + 0.095, 0.23, 172 * pitch, 74, 0.27, 0.006, hand);
      sweep(t + 0.099, 0.26, 405 * pitch, 295, 0.09, 0.009, hand);
    },
    release(perfect) {
      const t = ctx.currentTime;
      if (t - lastRelease < 0.09) return;
      lastRelease = lastCue = t;
      const pitch = 0.94 + Math.random() * 0.12;
      sweep(t, 0.19, 520 * pitch, 132, 0.176, 0.004, hand);
      sweep(t, 0.35, 1600 * pitch, 345, 1.24, 0.034, -hand, 0.95);
      for (let i = 0; i < 3; i++)
        sweep(t + i * 0.038, 0.08, 2500 - i * 430, 610, 0.72 - i * 0.12, 0.007, hand, 2);
      if (perfect) {
        // Open fifth resolving to an octave, with a faint glass overtone.
        for (const [i, hz] of [440, 660, 880].entries()) {
          const onset = t + 0.026 + i * 0.058;
          sweep(onset, 0.69, hz * 1.006, hz, 0.153 - i * 0.017, 0.008, i * 0.23 - 0.23);
          sweep(onset, 0.3, hz * 2.01, hz * 2, 0.026, 0.006, i * 0.23 - 0.23);
        }
      }
    },
  };
}
