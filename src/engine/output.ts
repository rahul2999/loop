// Safari can open its picker before it reports any receivers. Discovery
// must not decide whether the control exists or move the other controls.
export function audioOutput(
  element: () => HTMLAudioElement,
  onChange: () => void,
) {
  function bind(el: HTMLAudioElement) {
    el.addEventListener("webkitcurrentplaybacktargetiswirelesschanged", () => {
      if (element() === el) onChange();
    });
  }
  function status() {
    const el = element();
    return {
      supported: typeof el.webkitShowPlaybackTargetPicker === "function",
      wireless: !!el.webkitCurrentPlaybackTargetIsWireless,
    };
  }
  function show() {
    const el = element();
    if (typeof el.webkitShowPlaybackTargetPicker !== "function") return false;
    try {
      el.webkitShowPlaybackTargetPicker();
      return true;
    } catch {
      return false;
    }
  }
  return { bind, status, show };
}
