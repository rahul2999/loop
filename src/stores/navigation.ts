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
  presentation: number;
  selected?: Track;
  fromPlayer: boolean;
  ready: boolean;
  // The underlying route stays mounted. null closes Settings, -1 opens its list.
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
  presentation: 0,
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
  const { route: current, settings: page } = getState();
  const fromSettings = page !== null;
  if (fromSettings && current.tab === tab) {
    setState({ settings: null });
    enter($("main"), "tabBack");
    return;
  }
  stack.length = 0;
  const route = home(tab);
  if (fromSettings || tabs.indexOf(tab) < tabs.indexOf(current.tab))
    route.motion = "tabBack";
  setState({ route, settings: null });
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
  // Native close events are queued. A second tap can request the same sheet
  // while the previous one is already closed but still mounted in React.
  const current = getState();
  setState({
    sheet,
    selected,
    fromPlayer: player.open && current.sheet === "playing",
    presentation: player.open ? current.presentation : current.presentation + 1,
  });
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
export function openSettings() {
  if (getState().settings === -1) $("#settings-body").scrollTop = 0;
  else setState({ settings: -1 });
}
export function closeSettings() {
  const { settings: page, route } = getState();
  if (page === null) return;
  switchTab(route.tab);
  $("#menu").focus({ preventScroll: true });
}
export function settingsBack() {
  const page = getState().settings;
  if (page === -1) closeSettings();
  else if (page !== null) openSettings();
}
document.addEventListener("keydown", (event) => {
  if (
    event.key !== "Escape" ||
    settings.hidden ||
    document.querySelector("dialog:modal")
  )
    return;
  event.preventDefault();
  settingsBack();
});
