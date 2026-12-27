import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { Icon } from "./components/Shared.tsx";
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
      {createPortal(
        <>
          <Icon name="Mark" />
          Loop
        </>,
        $("header strong"),
      )}
      {createPortal(<Tabs />, $("nav"))}
      {createPortal(<Mini />, $("#mini"))}
      {createPortal(<Sheets />, player)}
      <Library />
      <Settings />
    </>
  );
}
createRoot($("main")).render(<App />);
for (const root of [player, $("#mini")])
  connectTransport(root, () => engine.audio);
gestures({
  player,
  settings,
  libraryBack: back,
  playerBack,
  settingsBack,
  expand: () => show("playing"),
  skip: (direction) => engine.step(direction),
});
offline();
