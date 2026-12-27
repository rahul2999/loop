import { $ } from "./dom.ts";

export async function offline() {
  const label = $("#offline"),
    update = $("#update");
  if (import.meta.env.DEV) {
    label.textContent =
      "Offline installation is available in production builds.";
    return;
  }
  label.textContent = "Reconnect and reopen Loop to finish offline setup.";
  if (!navigator.serviceWorker || !window.caches) return;
  try {
    const registration = await navigator.serviceWorker.register("./sw.js");
    const notify = () => {
      if (registration.active && registration.waiting)
        update.textContent =
          "Update ready. Close all Loop windows and reopen to switch versions.";
    };
    notify();
    registration.addEventListener("updatefound", () =>
      registration.installing?.addEventListener("statechange", notify),
    );
    $("#check").onclick = async () => {
      try {
        await registration.update();
        update.textContent = registration.waiting
          ? "Update ready. Close all Loop windows and reopen."
          : registration.installing
            ? "Downloading update…"
            : "Loop is up to date.";
      } catch {
        update.textContent = "Unable to check. Try again while online.";
      }
    };
    await navigator.serviceWorker.ready;
    const cache = await caches.open(
      "loop-shell-" + import.meta.env.VITE_LOOP_VERSION,
    );
    const keys = new Set((await cache.keys()).map((req) => req.url));
    const required = [
      "./index.html",
      "./icon.png?v=4",
      "./manifest.webmanifest",
      ...Array.from(
        document.querySelectorAll<HTMLScriptElement>("script[src]"),
        (s) => s.src,
      ),
      ...Array.from(
        document.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]"),
        (s) => s.href,
      ),
    ];
    label.textContent = required.every((path) =>
      keys.has(new URL(path, location.href).href),
    )
      ? "Loop is ready offline. Imported files stay on this device."
      : "Close all Loop windows and reopen to finish updating.";
  } catch {
    label.textContent = "Offline launch unavailable. Reopen while connected.";
  }
}
