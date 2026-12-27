import test from "node:test";
import assert from "node:assert/strict";
import { mediaControls } from "../src/engine/media.ts";
import { audioOutput } from "../src/engine/output.ts";

function harness(unsupported = []) {
  const handlers = new Map(),
    positions = [],
    calls = [];
  const mediaSession = {
    setActionHandler(key, value) {
      if (unsupported.includes(key)) throw new TypeError("Unsupported");
      handlers.set(key, value);
    },
    setPositionState(value) {
      positions.push(value);
    },
  };
  const audioSession = Object.assign(new EventTarget(), {
    type: "auto",
    state: "active",
  });
  const state = {
    audio: { paused: false, duration: 90, currentTime: 8, playbackRate: 1.25 },
    track: {
      title: "Track 1",
      artist: "Artist",
      album: "Album",
      art: "blob:local",
      picture: { type: "image/jpeg" },
    },
  };
  class Metadata {
    constructor(data) {
      if (unsupported.includes("art") && data.artwork)
        throw new TypeError("Invalid artwork");
      Object.assign(this, data);
    }
  }
  const controls = mediaControls({
    platform: { mediaSession, audioSession },
    Metadata,
    element: () => state.audio,
    track: () => state.track,
    commands: {
      play: () => calls.push("play"),
      pause: () => calls.push("pause"),
      stop: () => calls.push("stop"),
      step: (n) => calls.push(n),
    },
    interrupt: () => calls.push("interruption"),
  });
  controls.configure(true);
  return {
    controls,
    handlers,
    positions,
    mediaSession,
    audioSession,
    state,
    calls,
  };
}
test("remote controls and Now Playing follow the active track, including album artwork and speed", () => {
  const {
    controls,
    handlers,
    positions,
    mediaSession,
    audioSession,
    state,
    calls,
  } = harness();
  controls.begin();
  assert.equal(audioSession.type, "playback");
  assert.equal(mediaSession.playbackState, "playing");
  assert.equal(mediaSession.metadata.title, "Track 1");
  assert.equal(mediaSession.metadata.artwork[0].src, "blob:local");
  assert.deepEqual(positions.at(-1), {
    duration: 90,
    position: 8,
    playbackRate: 1.25,
  });
  for (const key of ["play", "pause", "nexttrack", "previoustrack", "stop"])
    handlers.get(key)();
  assert.deepEqual(calls, ["play", "pause", 1, -1, "stop"]);
  assert.equal(controls.status.lastCommand, "stop");
  state.track = {
    title: "Track 2",
    artist: "Artist",
    album: "Album",
    coverSource: state.track,
  };
  state.audio = { paused: true, currentTime: 1, playbackRate: 1, duration: 30 };
  controls.refresh();
  assert.equal(mediaSession.metadata.title, "Track 2");
  assert.equal(mediaSession.metadata.artwork[0].src, "blob:local");
  assert.equal(mediaSession.playbackState, "paused");
  assert.equal(positions.at(-1).duration, 30);
});
test("Previous and Next keep their slots across track changes, recovery and re-enabling controls", () => {
  const { controls, handlers, state, calls } = harness();
  function check() {
    for (const key of ["seekbackward", "seekforward"]) {
      assert.equal(handlers.get(key), null, key + " must be cleared");
      assert.ok(!controls.status.actions.includes(key));
    }
    const position = state.audio.currentTime;
    handlers.get("previoustrack")();
    handlers.get("nexttrack")();
    assert.deepEqual(calls.splice(0), [-1, 1]);
    assert.equal(state.audio.currentTime, position);
  }
  check();
  state.track = { title: "Next song" };
  controls.playing();
  controls.refresh();
  check();
  controls.configure(false);
  assert.ok([...handlers.values()].every((v) => v === null));
  controls.configure(true);
  check();
});
test("scrubbing clamps positions and falls back if fast seek fails", () => {
  const { handlers, state, controls, positions } = harness();
  handlers.get("seekto")({ seekTime: -7 });
  assert.equal(state.audio.currentTime, 0);
  state.audio.fastSeek = (value) => {
    state.audio.currentTime = value - 1;
  };
  handlers.get("seekto")({ fastSeek: true, seekTime: 42 });
  assert.equal(state.audio.currentTime, 41);
  state.audio.fastSeek = () => {
    throw Error();
  };
  handlers.get("seekto")({ fastSeek: true, seekTime: 120 });
  assert.equal(state.audio.currentTime, 90);
  handlers.get("seekto")({ seekTime: NaN });
  assert.equal(state.audio.currentTime, 90);
  state.audio.duration = Infinity;
  handlers.get("seekto")({ seekTime: 2 });
  assert.equal(state.audio.currentTime, 90);
  controls.sync();
  assert.equal(positions.at(-1), undefined);
});
test("interruption updates playback state without forcing a restart", () => {
  const { mediaSession, audioSession, calls, state } = harness();
  audioSession.state = "interrupted";
  audioSession.dispatchEvent(new Event("statechange"));
  assert.equal(mediaSession.playbackState, "paused");
  state.audio.paused = true;
  audioSession.state = "active";
  audioSession.dispatchEvent(new Event("statechange"));
  assert.equal(mediaSession.playbackState, "paused");
  assert.deepEqual(calls, ["interruption"]);
});
test("missing APIs and unsupported actions do not prevent other controls, disabling clears state", () => {
  const { controls, handlers, mediaSession, positions, calls } = harness([
    "seekbackward",
    "stop",
    "seekto",
    "art",
  ]);
  assert.equal(mediaSession.metadata.title, "Track 1");
  assert.ok(!controls.status.actions.includes("stop"));
  const previous = handlers.get("previoustrack");
  previous();
  controls.configure(false);
  previous();
  assert.deepEqual(calls, [-1]);
  assert.ok([...handlers.values()].every((val) => val === null));
  assert.equal(mediaSession.metadata, null);
  assert.equal(mediaSession.playbackState, "none");
  assert.equal(positions.at(-1), undefined);
  controls.configure(true);
  assert.equal(mediaSession.playbackState, "playing");
  const empty = mediaControls({
    platform: {},
    commands: {},
    track: () => null,
    element: () => ({}),
  });
  empty.configure(true);
  empty.begin();
  empty.playing();
  empty.sync();
  empty.refresh();
  empty.reset();
  assert.equal(empty.status.supported, false);
});
test("AirPlay opens on the current element before, during and after discovery", () => {
  const picked = [];
  let changes = 0;
  const make = () =>
    Object.assign(new EventTarget(), {
      webkitShowPlaybackTargetPicker() {
        picked.push(this);
      },
    });
  const first = make(),
    next = make();
  let active = first;
  const output = audioOutput(
    () => active,
    () => changes++,
  );
  output.bind(first);
  output.bind(next);
  assert.ok(output.status().supported);
  assert.ok(output.show());
  for (const availability of ["not-available", "available", "not-available"]) {
    first.dispatchEvent(
      Object.assign(new Event("webkitplaybacktargetavailabilitychanged"), {
        availability,
      }),
    );
    assert.ok(output.show());
  }
  assert.equal(changes, 0);
  active = next;
  assert.ok(output.show());
  assert.deepEqual(picked, [first, first, first, first, next]);
  const route = "webkitcurrentplaybacktargetiswirelesschanged";
  first.webkitCurrentPlaybackTargetIsWireless = true;
  first.dispatchEvent(new Event(route));
  assert.equal(changes, 0);
  assert.equal(output.status().wireless, false);
  for (const wireless of [true, false]) {
    next.webkitCurrentPlaybackTargetIsWireless = wireless;
    next.dispatchEvent(new Event(route));
    assert.equal(output.status().wireless, wireless);
  }
  assert.equal(changes, 2);
});
test("AirPlay handles missing, blocked and subsequently restored pickers", () => {
  const element = new EventTarget();
  const output = audioOutput(() => element, assert.fail);
  assert.equal(output.show(), false);
  element.webkitShowPlaybackTargetPicker = () => {
    throw new DOMException("Blocked", "NotAllowedError");
  };
  assert.equal(output.show(), false);
  element.webkitShowPlaybackTargetPicker = () => {};
  assert.equal(output.show(), true);
});

test("an interrupted session can return inactive with working remote controls while still paused", () => {
  const {
    controls,
    handlers,
    mediaSession,
    audioSession,
    state,
    calls,
    positions,
  } = harness();
  const change = (s) => {
    audioSession.state = s;
    audioSession.dispatchEvent(new Event("statechange"));
  };
  change("interrupted");
  state.audio.paused = true;
  state.audio.currentTime = 27;
  handlers.clear();
  mediaSession.metadata = null;
  mediaSession.playbackState = "none";
  change("inactive");
  assert.equal(mediaSession.metadata?.title, "Track 1");
  assert.equal(mediaSession.playbackState, "paused");
  assert.equal(positions.at(-1).position, 27);
  assert.deepEqual(calls, ["interruption"]);
  for (const action of ["seekforward", "seekbackward"])
    assert.equal(handlers.get(action), null);
  handlers.get("play")();
  assert.deepEqual(calls, ["interruption", "play"]);
  assert.equal(controls.status.lastCommand, "play");
  controls.configure(false);
  change("interrupted");
  change("inactive");
  assert.equal(mediaSession.metadata, null);
  assert.ok([...handlers.values()].every((v) => v === null));
});
