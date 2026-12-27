import { $, button } from "./dom.ts";

const current = import.meta.env.VITE_LOOP_VERSION;

function install(worker: ServiceWorker, version: string) {
  return new Promise<string>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = (result: string) => {
      clearTimeout(timeout);
      port1.close();
      resolve(result);
    };
    const timeout = window.setTimeout(() => finish("retry"), 60000);
    port1.onmessage = (e) => finish(e.data);
    worker.postMessage({ type: "loop-install", from: current, version }, [
      port2,
    ]);
  });
}

export async function offline(canRestart: () => boolean) {
  const label = $("#offline"),
    panel = $("#upgrade"),
    check = button("check"),
    accept = button("install"),
    later = button("later"),
    restart = button("restart");
  function show(
    title: string,
    message: string,
    action?: "install" | "restart" | "busy",
  ) {
    panel.hidden = !message;
    $("#release-title").textContent = title;
    $("#update").textContent = message;
    check.hidden = !!action;
    accept.hidden = action !== "install";
    later.hidden = action !== "install";
    restart.hidden = action !== "restart";
  }
  function ready() {
    show(
      "Update installed",
      "Restart when you’re ready, or keep listening until you next open Loop.",
      "restart",
    );
  }
  later.onclick = () => {
    show("", "");
    check.focus({ preventScroll: true });
  };
  restart.onclick = () => {
    if (!canRestart()) {
      show(
        "Update installed",
        "Pause playback and finish any file transfers before restarting.",
        "restart",
      );
      return;
    }
    location.reload();
  };
  if (import.meta.env.DEV) {
    label.textContent =
      "Offline installation is available in production builds.";
    return;
  }
  label.textContent = "Reconnect and reopen Loop to finish offline setup.";
  if (!navigator.serviceWorker || !window.caches) return;
  try {
    const registration = await navigator.serviceWorker.register("./sw.js");
    const pending = registration.installing;
    if (!registration.active && pending)
      await new Promise<void>((resolve, reject) => {
        pending.addEventListener("statechange", () => {
          if (pending.state === "activated") resolve();
          if (pending.state === "redundant") reject();
        });
      });
    const reg = await navigator.serviceWorker.ready;
    const cache = await caches.open("loop-app-v1:" + reg.scope);
    const selected = async () => {
      const response = await cache.match(new URL("./index.html", reg.scope), {
        ignoreVary: true,
      });
      return (await response?.text())?.match(
        /data-loop-version="([a-f0-9]{40})"/,
      )?.[1];
    };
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
    const version = await selected();
    if (version && version !== current) {
      label.textContent = "An update was installed in another window.";
      ready();
      return;
    }
    if (
      !version ||
      !required.every((path) => keys.has(new URL(path, reg.scope).href))
    )
      return;
    label.textContent =
      "Loop is ready offline. Imported files stay on this device.";
    check.disabled = false;
    check.onclick = async () => {
      show("", "Checking for updates…", "busy");
      try {
        if ((await selected()) !== current) return ready();
        const response = await fetch("./release.json", {
          cache: "no-store",
          redirect: "error",
        });
        if (!response.ok) throw Error();
        const { version, date } = await response.json();
        if (!/^[a-f0-9]{40}$/.test(version)) throw Error();
        if (version === current) return show("", "Loop is up to date.");
        const day = new Intl.DateTimeFormat("en-GB", {
          dateStyle: "medium",
          timeZone: "UTC",
        }).format(new Date(date));
        show("Update available", version.slice(0, 8) + " · " + day, "install");
        accept.onclick = async () => {
          show("", "Installing update…", "busy");
          try {
            if (!reg.active) throw Error();
            const result = await install(reg.active, version);
            if (result === "installed" || result === "stale") return ready();
          } catch {}
          show(
            "Update incomplete",
            "Check again when you’re online. Loop will keep running.",
          );
        };
      } catch {
        show("", "Unable to check. Try again while online.");
      }
    };
  } catch {
    label.textContent = "Offline launch unavailable. Reopen while connected.";
  }
}
