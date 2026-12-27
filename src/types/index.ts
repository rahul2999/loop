export type Track = {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  added: number;
  size: number;
  modified?: number;
  picture?: Blob | null;
  artworkVersion?: number;
  disc?: number | null;
  number?: number | null;
  liked?: boolean;
  art?: string | null;
  coverKey?: number;
  readonly coverSource?: Track;
};
export type TextField = "title" | "artist" | "album" | "genre";
export type Find = (id: string) => Track | undefined;
export type Entry = { track: Track };
export type Snapshot = {
  ids: string[];
  index: number;
  repeat: number;
  position: number;
  order?: number[] | null;
};
export type Lists = Record<string, string[]>;
export type LibraryState = {
  historyIds: string[];
  lists: Lists;
  favourites: string[];
};
export type Backup = {
  version: number;
  settings: typeof import("../settings.ts").defaults;
  historyIds: string[];
  playlists: { name: string; tracks: string[] }[];
  favourites: string[];
  queue?: Snapshot;
};
export type Selected = { id?: string; file: File };
export type Engine = ReturnType<
  typeof import("../engine/controller.ts").createPlayer
>;
export interface Services {
  engine: Engine;
  catalog: import("../library/catalog.ts").Catalog;
  busy: (b: boolean) => void;
  notice: (s: string) => void;
  render: () => void;
  snapshot: () => Backup;
}
declare global {
  interface Navigator {
    audioSession?: EventTarget & { type: string; state: string };
  }
  interface Window {
    showDirectoryPicker?: (opts: {
      id: string;
      mode: string;
    }) => Promise<FileSystemDirectoryHandle>;
    showSaveFilePicker?: (opts: {
      suggestedName: string;
    }) => Promise<FileSystemFileHandle>;
    webkitAudioContext?: typeof AudioContext;
    WebKitPlaybackTargetAvailabilityEvent?: unknown;
  }
  interface HTMLAudioElement {
    webkitShowPlaybackTargetPicker?: () => void;
    webkitCurrentPlaybackTargetIsWireless?: boolean;
  }
  interface FileSystemDirectoryHandle {
    queryPermission(opts: { mode: string }): Promise<PermissionState>;
    requestPermission(opts: { mode: string }): Promise<PermissionState>;
  }
}
