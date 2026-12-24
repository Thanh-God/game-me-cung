export const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function samples(ctx: AudioContext) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = rand(-1, 1);
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * .85), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const channel = impulse.getChannelData(c);
    for (let i = 0; i < channel.length; i++) {
      const t = i / ctx.sampleRate;
      if (t > .025) channel[i] = rand(-1, 1) * Math.exp(-8 * t);
    }
    channel[Math.floor(ctx.sampleRate * (.102 + c * .023))] = 12;
  }
  return { noise, impulse };
}

interface Shape {
  delay?: number;
  attack?: number;
  end?: number;
  pan?: number;
  to?: number;
  wet?: number;
  q?: number;
  low?: boolean;
  wave?: OscillatorType;
  cutoff?: number;
}

export class Layer {
  readonly bus: GainNode;
  private room?: ConvolverNode;
  private ceiling?: WaveShaperNode;
  private sources = new Set<AudioScheduledSourceNode>();
  constructor(readonly ctx: AudioContext, private buffers: ReturnType<typeof samples>, output: AudioNode) {
    this.bus = ctx.createGain();
    this.bus.connect(output);
  }

  get now() { return this.ctx.currentTime; }
  cap(peak: number) {
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) curve[i] = peak * Math.tanh((i / 1024 - 1) / peak);
    this.ceiling = this.ctx.createWaveShaper();
    this.ceiling.curve = curve;
    this.ceiling.connect(this.bus);
  }
  fade(level: number, tau = .04) { this.bus.gain.setTargetAtTime(level, this.now, tau); }

  tone(hz: number, volume: number, duration: number, shape: Shape = {}) {
    return this.voice(false, hz, volume, duration, shape);
  }
  noise(hz: number, volume: number, duration: number, shape: Shape = {}) {
    return this.voice(true, hz, volume, duration, shape);
  }

  // Thời lượng bằng 0 để lặp đến khi đóng lớp âm.
  private voice(noise: boolean, hz: number, volume: number, duration: number, s: Shape) {
    const ctx = this.ctx, start = this.now + (s.delay ?? 0);
    const gain = ctx.createGain(), stereo = ctx.createStereoPanner();
    const nodes: AudioNode[] = [gain, stereo];
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator();
    let frequency: AudioParam;
    let tail: AudioNode = source;
    if ('buffer' in source) {
      source.buffer = this.buffers.noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = s.low ? 'lowpass' : 'bandpass';
      filter.Q.value = s.q ?? .8;
      frequency = filter.frequency;
      tail = source.connect(filter);
      nodes.push(filter);
    } else {
      source.type = s.wave ?? 'sine';
      frequency = source.frequency;
    }
    if (s.cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = s.cutoff;
      tail = tail.connect(filter);
      nodes.push(filter);
    }
    frequency.setValueAtTime(hz, start);
    if (s.end) frequency.exponentialRampToValueAtTime(s.end, start + duration);
    stereo.pan.setValueAtTime(s.pan ?? 0, start);
    if (s.to !== undefined) stereo.pan.linearRampToValueAtTime(s.to, start + duration);
    tail.connect(gain).connect(stereo).connect(this.ceiling ?? this.bus);
    if (s.wet) {
      if (!this.room) {
        this.room = ctx.createConvolver();
        this.room.buffer = this.buffers.impulse;
        this.room.connect(this.ceiling ?? this.bus);
      }
      const send = ctx.createGain();
      send.gain.value = s.wet;
      stereo.connect(send).connect(this.room);
      nodes.push(send);
    }
    const amplitude = gain.gain;
    amplitude.setValueAtTime(0, start);
    amplitude.linearRampToValueAtTime(volume, start + (s.attack ?? (duration ? Math.min(.012, duration / 4) : .25)));
    if (duration) amplitude.exponentialRampToValueAtTime(.00001, start + duration);
    this.sources.add(source);
    source.onended = () => {
      source.disconnect();
      nodes.forEach(n => n.disconnect());
      this.sources.delete(source);
    };
    if ('buffer' in source) source.start(start, rand(0, 6));
    else source.start(start);
    if (duration) source.stop(start + duration + .01);
    return { amplitude, frequency, pan: stereo.pan };
  }

  retire(seconds: number) {
    // Dùng đồng hồ âm thanh để chờ hết đuôi vang.
    const clock = this.ctx.createConstantSource();
    clock.offset.value = 0;
    clock.connect(this.bus);
    clock.onended = () => {
      clock.disconnect();
      this.bus.disconnect();
      this.ceiling?.disconnect();
      this.room?.disconnect();
    };
    clock.start();
    clock.stop(this.now + seconds);
  }

  close(seconds = .09) {
    this.fade(0, seconds / 7);
    for (const source of this.sources) source.stop(this.now + seconds);
    this.retire(seconds);
  }
}
