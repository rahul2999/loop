import test from "node:test";
import assert from "node:assert/strict";
import { direction, completes } from "../src/gestures/gestures.ts";
import {
  enter,
  drag,
  settle,
  dismiss,
  finishBack,
  slideOut,
} from "../src/gestures/motion.ts";

test("tiny movement and diagonal scrolling cannot select a directional gesture", () => {
  assert.equal(direction(4, 7), null);
  assert.equal(direction(44, 40), "diagonal");
  assert.equal(direction(-58, 11), "left");
  assert.equal(direction(66, -7), "right");
  assert.equal(direction(12, 98), "down");
  assert.equal(direction(0, -68), "up");
});
test("slow gestures need distance, a deliberate flick can complete early and reversing cancels", () => {
  assert.equal(completes("down", 80, 500, 850), false);
  assert.equal(completes("down", 167, 500, 850), true);
  assert.equal(completes("back", 50, 55, 390), true);
  assert.equal(completes("back", 26, 10, 390), false);
  assert.equal(completes("back", 120, 900, 390), true);
  assert.equal(completes("skip", -120, 60, 320), false);
  assert.equal(completes("up", 70, 500, 70), true);
});
test("reduced motion keeps actions working without transforms or waiting for animation", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  globalThis.getComputedStyle = () => ({ borderRadius: "0px" });
  const node = {
    open: true,
    dataset: { mode: "playing" },
    style: { removeProperty() {} },
    animate: assert.fail,
    close() {
      this.open = false;
    },
  };
  enter(node, "sheet");
  drag(node, "Y", 180);
  assert.equal(node.style.transform, undefined);
  settle(node);
  let count = 0;
  finishBack(node, () => count++);
  assert.equal(count, 1);
  dismiss(node);
  assert.equal(node.open, false);
});
test("an interrupted dismissal never closes the next screen", () => {
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  const animations = [];
  const node = {
    open: true,
    dataset: { mode: "playing" },
    style: { removeProperty() {} },
    animate() {
      const a = { cancel() {} };
      animations.push(a);
      return a;
    },
    close() {
      this.open = false;
    },
  };
  dismiss(node);
  enter(node, "forward");
  animations[0].onfinish();
  assert.equal(node.open, true);
  dismiss(node);
  node.dataset.mode = "queue";
  animations.at(-1).onfinish();
  assert.equal(node.open, true);
});

test("right dismissal continues from the exact drag offset, preserves corners and cancels on a new view", () => {
  globalThis.window = {
    innerWidth: 390,
    matchMedia: () => ({ matches: false }),
  };
  const animations = [];
  const dialog = {
    open: true,
    offsetWidth: 370,
    dataset: { mode: "options" },
    style: {
      removeProperty(key) {
        delete this[key];
      },
    },
    removeAttribute(name) {
      if (name === "data-exiting") delete this.dataset.exiting;
    },
    animate(frames, options) {
      const animation = {
        frames,
        options,
        cancel() {
          this.cancelled = true;
        },
      };
      animations.push(animation);
      return animation;
    },
  };
  let count = 0;
  const close = () => count++;
  drag(dialog, "X", 124);
  const initial = dialog.style.transform;
  slideOut(dialog, close, 124, 350);
  const outgoing = animations[0];
  assert.deepEqual(outgoing.frames[0], { transform: initial });
  assert.match(outgoing.frames[1].transform, /400px/);
  assert.equal(outgoing.options.fill, "forwards");
  assert.equal(dialog.dataset.exiting, "");
  enter(dialog, "forward");
  assert.ok(outgoing.cancelled);
  outgoing.onfinish();
  assert.equal(count, 0);
  assert.equal(dialog.dataset.exiting, undefined);
  drag(dialog, "X", 278);
  slideOut(dialog, close, 278, 120);
  assert.ok(animations.at(-1).options.duration < outgoing.options.duration);
  animations.at(-1).onfinish();
  assert.equal(count, 1);
  assert.equal(dialog.dataset.exiting, undefined);
});
