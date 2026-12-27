// Safari exposes AirPlay availability for each element separately. Bluetooth
// pairing and the choice of individual AirPods stay in iOS Control Centre.
export function audioOutput(element, onChange) {
  const available = new WeakMap();
  function bind(el) {
    if (typeof el.webkitShowPlaybackTargetPicker !== "function") return;
    el.addEventListener("webkitplaybacktargetavailabilitychanged", (event) => {
      available.set(el, event.availability === "available");
      if (element() === el) onChange();
    });
    el.addEventListener("webkitcurrentplaybacktargetiswirelesschanged", () => {
      if (element() === el) onChange();
    });
  }
  function status() {
    const el = element();
    const supported = typeof el.webkitShowPlaybackTargetPicker === "function";
    const wireless = !!el.webkitCurrentPlaybackTargetIsWireless;
    const visible =
      supported &&
      (wireless ||
        (available.get(el) ??
          !globalThis.WebKitPlaybackTargetAvailabilityEvent));
    return { supported, visible, wireless };
  }
  function show() {
    if (!status().visible) return false;
    try {
      element().webkitShowPlaybackTargetPicker();
      return true;
    } catch {
      return false;
    }
  }
  return { bind, status, show };
}
