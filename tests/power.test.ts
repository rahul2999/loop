import { describe, it, expect, vi, afterEach } from "vitest";
import { createPlayer } from "../src/engine/controller.ts";
import { prefs, defaults } from "../src/settings.ts";
import { write } from "../src/database/index.ts";
import type { Track } from "../src/types/index.ts";

vi.mock("../src/database/index.ts", () => ({
  write: vi.fn(async () => {}),
  read: vi.fn(),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Object.assign(prefs, defaults);
});
function fixture(hidden = true) {
  const page = Object.assign(new EventTarget(), { hidden });
  const session = {
    metadata: null as MediaMetadata | null,
    playbackState: "none",
    setPositionState: vi.fn(),
    setActionHandler: vi.fn(),
  };
  const effects = vi.fn();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { mediaSession: session });
  vi.stubGlobal("AudioContext", effects);
  vi.stubGlobal(
    "MediaMetadata",
    class {
      constructor(info: MediaMetadataInit) {
        Object.assign(this, info);
      }
    },
  );
  const audio = Object.assign(new EventTarget(), {
    paused: true,
    currentTime: 0,
    duration: 900,
    readyState: 4,
    playbackRate: 1,
    onplay: () => {},
    onplaying: () => {},
    onpause: () => {},
    onseeked: () => {},
    play: vi.fn(async () => {
      audio.paused = false;
      audio.onplay();
      audio.onplaying();
    }),
    pause: vi.fn(() => {
      audio.paused = true;
      audio.onpause();
    }),
    src: "",
    load() {},
  });
  const onTime = vi.fn(),
    onChange = vi.fn();
  const track: Track = {
    title: "Example",
    id: "x",
    artist: "Test",
    album: "One",
    genre: "Unknown",
    added: 1,
    size: 0,
  };
  const engine = createPlayer({
    audio: audio as unknown as HTMLAudioElement,
    sources: new Map([["x", new File([], "empty.wav")]]),
    onChange,
    onPlay() {},
    onTime,
    onError: (message) => {
      throw Error(message);
    },
  });
  engine.queue.start([track]);
  function advance(seconds: number) {
    audio.currentTime = seconds;
    audio.dispatchEvent(new Event("timeupdate"));
  }
  return { engine, page, session, onTime, onChange, audio, effects, advance };
}
describe("playback work and session recovery", () => {
  it("limits work during 10 simulated minutes of uninterrupted hidden playback", async () => {
    const { engine, onTime, onChange, session, effects, advance, page } =
      fixture();
    await engine.load();
    vi.clearAllMocks();
    for (let i = 1; i <= 2400; i++) advance(i / 4);
    expect(onTime).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledTimes(20);
    expect(session.setPositionState).toHaveBeenCalledTimes(1);
    expect(effects).not.toHaveBeenCalled();
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(onTime).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledOnce();
    URL.revokeObjectURL(engine.audio.src);
  });
  it("repairs a dropped session after start, mid-track and on foreground without toggling audio", async () => {
    const { engine, audio, session, page, advance } = fixture();
    await engine.load();
    session.metadata = null;
    session.playbackState = "none";
    advance(0.6);
    expect(session.metadata).toMatchObject({ title: "Example" });
    session.metadata = null;
    session.playbackState = "none";
    advance(31);
    expect(session.playbackState).toBe("playing");
    expect(session.metadata).toMatchObject({ title: "Example" });
    session.metadata = null;
    session.playbackState = "none";
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(session.playbackState).toBe("playing");
    expect(session.metadata).toMatchObject({ title: "Example" });
    expect(audio.play).toHaveBeenCalledOnce();
    expect(audio.pause).not.toHaveBeenCalled();
    expect(audio.currentTime).toBe(31);
    URL.revokeObjectURL(audio.src);
  });
  it("saves immediately on seek and pause and does not wake a paused track", async () => {
    const { engine, audio, session, page, advance } = fixture(false);
    await engine.load();
    vi.clearAllMocks();
    advance(6);
    audio.onseeked();
    advance(8);
    audio.pause();
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(write).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenLastCalledWith([
      ["state", "cursor", { id: "x", index: 0, position: 8 }],
    ]);
    expect(session.playbackState).toBe("paused");
    expect(audio.play).not.toHaveBeenCalled();
    URL.revokeObjectURL(audio.src);
  });
  it("never restores disabled system controls or checkpoints when opted out", async () => {
    const { engine, audio, session, page, advance } = fixture();
    await engine.load();
    prefs.remote = false;
    prefs.remember = false;
    engine.configure();
    vi.clearAllMocks();
    advance(60);
    page.dispatchEvent(new Event("visibilitychange"));
    expect(session.metadata).toBe(null);
    expect(write).not.toHaveBeenCalled();
    expect(session.setPositionState).not.toHaveBeenCalled();
    URL.revokeObjectURL(audio.src);
  });
});
