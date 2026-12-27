// Inject touch sequences into the running app, including interrupted gestures.
// Playwright injects this helper only into the test page.
export async function checkGestures(wait) {
  const $ = (s) => document.querySelector(s);
  const click = async (selector) => {
    const el = $(selector);
    if (!el) throw Error("Missing " + selector);
    el.click();
    await Promise.resolve();
  };
  function swipe(selector, dx, dy, cancel = false) {
    const node = $(selector);
    const point = (x, y) =>
      new Touch({ target: node, identifier: 1, clientX: x, clientY: y });
    const start = point(38, 110),
      end = point(38 + dx, 110 + dy);
    function send(type, touch, active) {
      const event = new TouchEvent(type, {
        touches: active ? [touch] : [],
        changedTouches: [touch],
        cancelable: true,
        bubbles: true,
      });
      node.dispatchEvent(event);
      return event.defaultPrevented;
    }
    send("touchstart", start, true);
    const handled = send("touchmove", end, true);
    send(cancel ? "touchcancel" : "touchend", end, false);
    return handled;
  }
  const closed = () => !$("#player").open;
  await click("#menu");
  await click('[data-section="0"]');
  if (swipe('[data-key="theme"]', 185, 1)) throw Error("Select intercepted");
  swipe("#settings-title", 162, 3);
  await wait(() => !$("#sections").hidden, "Settings back");
  if (document.activeElement !== $("#settings-title"))
    throw Error("Settings swipe focused a row");
  swipe("#settings-title", 165, 0);
  await wait(() => $("#settings").hidden, "Dismiss Settings");
  await click("[data-do=Albums]");
  await click(".album");
  swipe("main h1", 170, 2);
  await wait(() => $(".album"), "Album detail back");
  swipe(".album", 158, 0);
  await wait(() => $(".categories"), "Library back");
  await click("[data-do=Songs]");
  const beforePlay = $("audio").src;
  await click("[data-do=song0]");
  await wait(
    () =>
      $("audio").src !== beforePlay &&
      !$("audio").paused &&
      $("audio").currentTime > 0,
    "Playing before swipe",
  );
  swipe("#mini [data-do=open]", 3, -98);
  await wait(() => $("#player").open, "Mini-player swipe up");
  const source = $("audio").src;
  if (swipe(".timeline input", 158, 0)) throw Error("Timeline intercepted");
  swipe(".hero", 0, 22);
  swipe(".hero", 0, 215, true);
  if (closed() || $("audio").src !== source) throw Error("Cancelled gesture");
  await click("[data-do=queue]");
  swipe("#player h1", 179, 4);
  await wait(() => $(".hero"), "Queue back");
  await click("[data-do=timer]");
  swipe("#player h1", 180, 5);
  await wait(() => !$(".quick") && $(".hero"), "Timer back");
  await click("[data-do=options]");
  swipe("#player h2", 3, 210);
  await wait(() => !$(".quick") && $(".hero"), "Song options back");
  swipe(".hero", -120, 1);
  await wait(
    () => $("audio").src !== source && !$("audio").paused,
    "Artwork skip",
  );
  const after = $("audio").src;
  swipe(".hero", 4, 225);
  await wait(closed, "Drag down to collapse");
  if ($("audio").src !== after || $("audio").paused)
    throw Error("Dismissal interrupted audio");
}
