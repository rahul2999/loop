import test from "node:test";
import assert from "node:assert/strict";
import {
  clock,
  seek,
  transport,
  connectTransport,
} from "../src/ui/transport.js";
test("long tracks, seek bounds and repeat-one indicator", () => {
  assert.equal(clock(3661), "1:01:01");
  const audio = { currentTime: 2, duration: 10 };
  seek(audio, -5);
  assert.equal(audio.currentTime, 0);
  seek(audio, 20);
  assert.ok(audio.currentTime < 10 && audio.currentTime > 9);
  assert.match(transport({ repeat: 2, shuffled: true }, "Pause"), /Repeat one/);
});
test("a hold scans without also skipping and a short press still clicks", async () => {
  globalThis.window = globalThis.document = new EventTarget();
  const handlers = {};
  const root = { addEventListener: (type, fn) => (handlers[type] = fn) };
  const audio = { currentTime: 15, duration: 120, src: "test" };
  const button = {
    isConnected: true,
    dataset: { do: "next" },
    closest: () => button,
    contains: (t) => t === button,
  };
  let prevented = 0;
  const event = {
    target: button,
    isPrimary: true,
    pointerId: 1,
    button: 0,
    detail: 1,
    preventDefault() {
      prevented++;
    },
    stopPropagation() {},
  };
  connectTransport(root, audio);
  handlers.pointerdown(event);
  await new Promise((resolve) => setTimeout(resolve, 500));
  handlers.pointerup(event);
  handlers.click(event);
  assert.equal(audio.currentTime, 20);
  assert.equal(prevented, 1);
  handlers.pointerdown(event);
  handlers.pointerup(event);
  handlers.click(event);
  assert.equal(prevented, 1);
});
