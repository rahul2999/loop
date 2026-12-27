import { prefs } from "../settings.ts";
import { gainScale } from "../library/discovery.ts";
import type { Track } from "../types/index.ts";
const profiles: Record<string, number[]> = {
  Flat: [0, 0, 0],
  "Bass boost": [5, 0, 0],
  Vocal: [-2, 4, -1],
  "Treble boost": [0, 0, 4],
  Warm: [3, 1, -2],
};
export const canMix = () =>
  !!(globalThis.AudioContext || window.webkitAudioContext);

export function mixer() {
  let context: AudioContext | undefined;
  let bus: GainNode,
    pan: StereoPannerNode,
    compressor: DynamicsCompressorNode,
    filters: BiquadFilterNode[];
  const trims = new Map<HTMLAudioElement, GainNode>();
  const gains = new Map<HTMLAudioElement, AudioParam>();
  // Once an element has a Web Audio source it cannot return to native routing.
  // Keep a direct bus to the destination when all effects are switched off.
  function configure() {
    if (!context) return;
    const ctx = context;
    const profile =
      prefs.eq === "Custom"
        ? [prefs.bass, prefs.mid, prefs.treble]
        : profiles[prefs.eq];
    for (const node of [bus, ...filters, pan, compressor]) node.disconnect();
    let output: AudioNode = bus;
    filters.forEach((filter, i) => {
      if (profile[i]) {
        filter.gain.setTargetAtTime(profile[i], ctx.currentTime, 0.02);
        output = output.connect(filter);
      }
    });
    if (prefs.level) output = output.connect(compressor);
    if (prefs.balance) {
      pan.pan.setTargetAtTime(prefs.balance / 100, ctx.currentTime, 0.02);
      output = output.connect(pan);
    }
    output.connect(ctx.destination);
  }
  function wake() {
    if (context && ["suspended", "interrupted"].includes(context.state))
      context.resume().catch(() => {});
  }
  function rest() {
    if (context?.state === "running") context.suspend().catch(() => {});
  }
  function route(audio: HTMLAudioElement, track?: Track) {
    if (!context) {
      if (
        !prefs.replayGain &&
        !prefs.fade &&
        !prefs.level &&
        !prefs.balance &&
        prefs.eq === "Flat"
      )
        return;
      const Context = globalThis.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      const ctx = (context = new Context());
      bus = ctx.createGain();
      filters = (["lowshelf", "peaking", "highshelf"] as const).map(
        (type, i) => {
          const node = ctx.createBiquadFilter();
          node.type = type;
          node.frequency.value = [180, 1600, 5500][i];
          return node;
        },
      );
      pan = ctx.createStereoPanner();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -22;
      compressor.ratio.value = 4;
      compressor.knee.value = 16;
      configure();
    }
    wake();
    if (!gains.has(audio)) {
      const gain = context.createGain();
      const trim = context.createGain();
      trims.set(audio, trim);
      context
        .createMediaElementSource(audio)
        .connect(trim)
        .connect(gain)
        .connect(bus);
      gains.set(audio, gain.gain);
    }
    trims
      .get(audio)!
      .gain.setTargetAtTime(
        prefs.replayGain ? gainScale(track) : 1,
        context.currentTime,
        0.012,
      );
  }
  function ramp(
    audio: HTMLAudioElement,
    from: number,
    to: number,
    seconds: number,
  ) {
    const gain = gains.get(audio);
    if (!gain || !context) return;
    const now = context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(from, now);
    if (seconds) gain.linearRampToValueAtTime(to, now + seconds);
  }
  return {
    route,
    configure,
    ramp,
    wake,
    rest,
    get running() {
      return context?.state === "running";
    },
  };
}
