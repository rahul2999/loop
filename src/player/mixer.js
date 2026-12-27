import { prefs } from "../settings.js";

const profiles = {
  Flat: [0, 0, 0],
  "Bass boost": [5, 0, 0],
  Vocal: [-2, 4, -1],
  "Treble boost": [0, 0, 4],
  Warm: [3, 1, -2],
};
export const canMix = () =>
  !!(globalThis.AudioContext || globalThis.webkitAudioContext);
export function mixer() {
  let context, filters, pan, compressor;
  const gains = new Map();
  function configure() {
    if (!context) return;
    const profile = profiles[prefs.eq];
    filters.forEach((filter, i) =>
      filter.gain.setTargetAtTime(profile[i], context.currentTime, 0.02),
    );
    pan.pan.setTargetAtTime(prefs.balance / 100, context.currentTime, 0.02);
    compressor.threshold.value = prefs.level ? -22 : 0;
    compressor.ratio.value = prefs.level ? 4 : 1;
    compressor.knee.value = prefs.level ? 16 : 0;
  }
  function wake() {
    if (context && ["suspended", "interrupted"].includes(context.state))
      context.resume().catch(() => {});
  }
  function ready() {
    if (!canMix()) return false;
    if (!context) {
      if (!prefs.fade && !prefs.level && !prefs.balance && prefs.eq === "Flat")
        return false;
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      context = new Context();
      filters = ["lowshelf", "peaking", "highshelf"].map((type, i) => {
        const node = context.createBiquadFilter();
        node.type = type;
        node.frequency.value = [180, 1600, 5500][i];
        return node;
      });
      pan = context.createStereoPanner();
      compressor = context.createDynamicsCompressor();
      filters[0]
        .connect(filters[1])
        .connect(filters[2])
        .connect(compressor)
        .connect(pan)
        .connect(context.destination);
      configure();
    }
    wake();
    return true;
  }
  function route(audio) {
    if (!ready()) return null;
    if (!gains.has(audio)) {
      const gain = context.createGain();
      context.createMediaElementSource(audio).connect(gain).connect(filters[0]);
      gains.set(audio, gain.gain);
    }
    return gains.get(audio);
  }
  function ramp(audio, from, to, seconds) {
    const gain = gains.get(audio);
    if (!gain) return;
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
    get running() {
      return context?.state === "running";
    },
  };
}
