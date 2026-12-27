import assert from "node:assert/strict";
import test from "node:test";
import { mixer } from "../src/engine/mixer.ts";
import { prefs, defaults } from "../src/settings.ts";

// Capture audio graph connections and automation, without generating audio.
function setup(t) {
  const created = [],
    sources = new Map();
  const param = () => ({
    calls: [],
    setTargetAtTime(value) {
      this.value = value;
    },
    cancelScheduledValues(at) {
      this.calls.push(["cancel", at]);
    },
    setValueAtTime(value, at) {
      this.calls.push(["set", value, at]);
    },
    linearRampToValueAtTime(value, at) {
      this.calls.push(["ramp", value, at]);
    },
  });
  function node(type) {
    return {
      type,
      connect(next) {
        this.next = next;
        return next;
      },
      disconnect() {
        this.next = undefined;
      },
    };
  }
  const before = globalThis.AudioContext;
  t.after(() => {
    if (before) globalThis.AudioContext = before;
    else delete globalThis.AudioContext;
    Object.assign(prefs, defaults);
  });
  globalThis.AudioContext = class {
    currentTime = 7;
    state = "running";
    destination = node("output");
    constructor() {
      created.push(this);
    }
    createGain() {
      return { ...node("gain"), gain: param() };
    }
    createBiquadFilter() {
      return { ...node(), frequency: param(), gain: param() };
    }
    createStereoPanner() {
      return { ...node("balance"), pan: param() };
    }
    createDynamicsCompressor() {
      return {
        ...node("level"),
        threshold: param(),
        ratio: param(),
        knee: param(),
      };
    }
    createMediaElementSource(audio) {
      assert.ok(!sources.has(audio), "source attached twice");
      const source = node("input");
      sources.set(audio, source);
      return source;
    }
    async resume() {
      this.state = "running";
    }
    async suspend() {
      this.state = "suspended";
    }
  };
  function chain(audio) {
    const result = [];
    for (let n = sources.get(audio); n; n = n.next) result.push(n);
    return result;
  }
  return { chain, created, mix: mixer() };
}

test("flat playback avoids Web Audio, changing EQ reuses the source and disabling effects bypasses filters", (t) => {
  const { mix, chain, created } = setup(t);
  const audio = {};
  mix.route(audio);
  assert.equal(created.length, 0);
  Object.assign(prefs, {
    eq: "Custom",
    bass: 3,
    mid: 0,
    treble: -2,
    balance: -25,
    level: true,
  });
  mix.route(audio);
  const nodes = chain(audio);
  assert.deepEqual(
    nodes.slice(4).map((n) => n.type),
    ["lowshelf", "highshelf", "level", "balance", "output"],
  );
  assert.equal(nodes[4].gain.value, 3);
  assert.equal(nodes[5].gain.value, -2);
  assert.equal(nodes[7].pan.value, -0.25);
  Object.assign(prefs, defaults);
  mix.configure();
  mix.route(audio);
  assert.equal(created.length, 1);
  assert.equal(chain(audio)[4].type, "output");
});
test("ReplayGain is per track and crossfade ramps cancel stale schedules on each element", (t) => {
  const { mix, chain } = setup(t);
  const a = {},
    b = {};
  prefs.replayGain = true;
  prefs.fade = 4;
  mix.route(a, { gain: 9, peak: 2 });
  mix.route(b);
  assert.equal(chain(a)[1].gain.value, 0.5);
  assert.equal(chain(b)[1].gain.value, 1);
  mix.ramp(a, 1, 0, 4);
  mix.ramp(b, 0, 1, 4);
  assert.deepEqual(chain(a)[2].gain.calls, [
    ["cancel", 7],
    ["set", 1, 7],
    ["ramp", 0, 11],
  ]);
  assert.deepEqual(chain(b)[2].gain.calls, [
    ["cancel", 7],
    ["set", 0, 7],
    ["ramp", 1, 11],
  ]);
  mix.route(a);
  assert.equal(chain(a)[1].gain.value, 1);
  mix.ramp(a, 1, 1, 0);
  assert.deepEqual(chain(a)[2].gain.calls.slice(-2), [
    ["cancel", 7],
    ["set", 1, 7],
  ]);
});
test("pausing suspends the effects graph and interrupted and suspended contexts can be resumed", (t) => {
  const { mix, created } = setup(t);
  prefs.eq = "Warm";
  mix.route({});
  mix.rest();
  assert.equal(created[0].state, "suspended");
  mix.wake();
  assert.ok(mix.running);
  created[0].state = "interrupted";
  mix.wake();
  assert.ok(mix.running);
});
