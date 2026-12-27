import { create } from "zustand";
import type { Track } from "../types/index.ts";
import { $ } from "../services/dom.ts";
import { dismiss, enter } from "../gestures/motion.ts";

export const tabs = ["Library", "Playlists", "Search"] as const;
export type Tab = (typeof tabs)[number];
type Route = {
  tab: Tab;
  section: string;
  group: string;
  rows: number;
  y: number;
  motion: "tab" | "tabBack" | "forward" | "back";
};
type Sheet = "playing" | "edit" | "options" | "queue" | "timer" | "addMusic";
type UI = {
  route: Route;
  query: string;
  sheet: Sheet | null;
  selected?: Track;
  fromPlayer: boolean;
  ready: boolean;
  // null keeps the current library route mounted. -1 is the Settings list.
  settings: number | null;
};
const home = (tab: Tab): Route => ({
  tab,
  section: "",
  group: "",
  rows: 60,
  y: 0,
  motion: "tab",
});
export const useUI = create<UI>(() => ({
  route: home("Library"),
  sheet: null,
  query: "",
  fromPlayer: false,
  ready: false,
  settings: null,
}));
const { getState, setState } = useUI;
const stack: Route[] = [];
export const player = $("#player"),
  settings = $("#settings");
export function switchTab(tab: Tab) {
  const previous = getState().route.tab;
  const fromSettings = settings.open;
  if (fromSettings) {
    closeSettings();
    if (previous === tab) {
      enter($("main"), "tabBack");
      return;
    }
  }
  stack.length = 0;
  const route = home(tab);
  if (fromSettings || tabs.indexOf(tab) < tabs.indexOf(previous))
    route.motion = "tabBack";
  setState({ route });
}
export function push(section: string, group = "") {
  const { route } = getState();
  stack.push({
    ...route,
    y: scrollY,
    rows: Math.max(
      60,
      document.querySelectorAll('main [data-do^="group"]').length,
    ),
  });
  setState({
    route: { ...home(route.tab), section, group, motion: "forward" },
  });
}
export function back() {
  const previous = stack.pop();
  if (previous) setState({ route: { ...previous, motion: "back" } });
}
export function show(sheet: Sheet, selected?: Track) {
  setState({ sheet, selected, fromPlayer: getState().sheet === "playing" });
}
export function playerBack(swiped = false) {
  const { sheet, fromPlayer } = getState();
  if (
    sheet === "timer" ||
    sheet === "queue" ||
    (sheet === "options" && fromPlayer)
  )
    show("playing");
  else if (swiped) player.close();
  else dismiss(player);
}
player.oncancel = (e) => {
  e.preventDefault();
  playerBack();
};
player.onclose = () => {
  if (!player.open) setState({ sheet: null, selected: undefined });
};
// Settings is a tab over the current route. Keep the dock interactive and
// let the player own the modal layer, including its native focus handling.
const behindSettings = [$("header"), $("#stage"), $("#cancel-import")];
export function openSettings() {
  if (!settings.open) {
    settings.show();
    for (const node of behindSettings) node.inert = true;
  } else if (getState().settings === -1) {
    $("#settings-body").scrollTop = 0;
  }
  setState({ settings: -1 });
}
function closeSettings() {
  if (settings.open) settings.close();
  if (getState().settings === null) return;
  for (const node of behindSettings) node.inert = false;
  setState({ settings: null });
}
export function settingsBack() {
  if (getState().settings === -1) closeSettings();
  else if (settings.open) setState({ settings: -1 });
}
settings.onclose = () => {
  if (settings.open) return;
  if (getState().settings !== null) {
    closeSettings();
    enter($("main"), "tabBack");
  }
  if (document.activeElement === document.body)
    $("#menu").focus({ preventScroll: true });
};
document.addEventListener("keydown", (event) => {
  if (
    event.key !== "Escape" ||
    !settings.open ||
    document.querySelector("dialog:modal")
  )
    return;
  event.preventDefault();
  settingsBack();
});
