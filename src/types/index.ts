export type Track = {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  added: number;
  size: number;
  modified?: number;
  albumArtist?: string;
  duration?: number;
  gain?: number;
  peak?: number;
  lyrics?: string;
  codec?: string;
  sampleRate?: number;
  bitDepth?: number;
  bitrate?: number;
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
  context?: string;
  once?: Snapshot;
};
export type Lists = Record<string, string[]>;
export type Pin = { section: string; group: string };
export type Annotation = Partial<
  Pick<Track, "title" | "artist" | "album" | "genre" | "albumArtist" | "lyrics">
> & { image?: string };
export type Daily = {
  day: string;
  id: string;
  seconds: number;
  plays: number;
  skips: number;
  last: number;
};
export type Bookmark = { id: string; position: number };
export type Extras = {
  pins: Pin[];
  covers: [string, string][];
  edits: [string, Annotation][];
  stats: Daily[];
  places: [string, Bookmark][];
  presets: [string, number[]][];
  modes: [string, Mode][];
};
export type Mode = {
  playlist: string;
  shuffle: boolean;
  offline: boolean;
  timer: number;
  theme: string;
  fade: number;
  eq: string;
  speed: number;
  preload: boolean;
  level: boolean;
  balance: number;
};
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
  extras?: Extras;
  delta?: string;
  requires?: [string, number, number | null][];
  checksum?: "crc32";
};
export type Selected = { id?: string; file: File };
export type Engine = ReturnType<
  typeof import("../engine/controller.ts").createPlayer
>;
export interface Services {
  engine: Engine;
  catalog: import("../library/catalog.ts").Catalog;
  busy: (b: boolean) => void;
  notice: typeof import("../services/notices.ts").notice;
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
