import { create } from "zustand";
import type { Track } from "../types/index.ts";
import { $ } from "../services/dom.ts";
import { dismiss } from "../gestures/motion.ts";

export const tabs = ["Library", "Playlists", "Search"] as const;
export type Tab = (typeof tabs)[number];
type Route = {
  tab: Tab;
  section: string;
  group: string;
  rows: number;
  y: number;
  motion: "tab" | "forward" | "back";
};
type Sheet = "playing" | "edit" | "options" | "queue" | "timer" | "addMusic";
type UI = {
  route: Route;
  query: string;
  sheet: Sheet | null;
  selected?: Track;
  fromPlayer: boolean;
  settings: number;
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
  settings: -1,
}));
const { getState, setState } = useUI;
const stack: Route[] = [];
export const player = $("#player"),
  settings = $("#settings");
export function switchTab(tab: Tab) {
  stack.length = 0;
  setState({ route: home(tab) });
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
export function settingsBack() {
  if (getState().settings === -1) settings.close();
  else setState({ settings: -1 });
}
settings.oncancel = (e) => {
  if (getState().settings !== -1) {
    e.preventDefault();
    settingsBack();
  }
};
settings.onclose = () => {
  if (!settings.open) {
    setState({ settings: -1 });
    $("#menu").focus({ preventScroll: true });
  }
};
