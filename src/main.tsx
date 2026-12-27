import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { Panels, previousPanel } from "./components/Panel.tsx";
import { PlaylistPrompt } from "./components/PlaylistPrompt.tsx";
import { Library, Tabs } from "./screens/Library.tsx";
import { Mini } from "./screens/NowPlaying.tsx";
import { Sheets } from "./screens/Sheets.tsx";
import { Settings } from "./screens/Settings.tsx";
import { gestures } from "./gestures/gestures.ts";
import { engine } from "./stores/playback.ts";
import {
  player,
  settings,
  back,
  playerBack,
  settingsBack,
  show,
} from "./stores/navigation.ts";
import { connectTransport } from "./services/transport.ts";
import { offline } from "./services/offline.ts";
import { $ } from "./services/dom.ts";

function App() {
  return (
    <>
      <PlaylistPrompt />
      <Panels />
      {createPortal(<Tabs />, $("nav"))}
      {createPortal(<Mini />, $("#mini"))}
      {createPortal(<Sheets />, player)}
      <Library />
      <Settings />
    </>
  );
}
createRoot($("main")).render(<App />);
// Measure only on layout changes, including larger text and mini-player
// visibility. The footer includes the safe area and space above its controls.
const dock = $("footer");
new ResizeObserver(() => {
  document.documentElement.style.setProperty(
    "--dock-space",
    dock.offsetHeight + "px",
  );
}).observe(dock, { box: "border-box" });
for (const root of [player, $("#mini")])
  connectTransport(root, () => engine.audio);
gestures({
  player,
  settings,
  libraryBack: back,
  toolBack: previousPanel,
  playerBack,
  settingsBack,
  expand: () => show("playing"),
  skip: (direction) => engine.step(direction),
});
offline(
  () =>
    engine.audio.paused &&
    !document.querySelector<HTMLButtonElement>("#add")!.disabled,
);
