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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Object.assign(prefs, defaults);
});
function fixture(
  hidden = true,
  onError: (message: string) => void = (message) => {
    throw Error(message);
  },
) {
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
  const audioSession = Object.assign(new EventTarget(), {
    type: "auto",
    state: "active",
  });
  vi.stubGlobal("navigator", { mediaSession: session, audioSession });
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
    onError,
  });
  engine.queue.start([track]);
  function advance(seconds: number) {
    audio.currentTime = seconds;
    audio.dispatchEvent(new Event("timeupdate"));
  }
  return {
    engine,
    page,
    session,
    onTime,
    onChange,
    audio,
    effects,
    advance,
    audioSession,
    onError,
  };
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

describe("Control Centre after another app takes audio", () => {
  async function interruptedPlayer() {
    const { audio, engine, session, page, audioSession, onError, advance } =
      fixture(true, vi.fn());
    const command = (action: string) => {
      const registration = session.setActionHandler.mock.calls.findLast(
        ([name]) => name === action,
      );
      registration?.[1]?.({ action });
    };
    const change = (state: string) => {
      audioSession.state = state;
      audioSession.dispatchEvent(new Event("statechange"));
    };
    await engine.load();
    advance(27);
    const src = audio.src;
    change("interrupted");
    audio.pause();
    audio.play.mockClear();
    const block = (reason = "NotAllowedError") => {
      audio.play.mockRejectedValueOnce(new DOMException("Audio busy", reason));
      command("play");
    };
    return {
      audio,
      engine,
      session,
      page,
      change,
      command,
      src,
      block,
      onError,
    };
  }

  it("a Play request during interruption can resume once on release in the background", async () => {
    const { audio, engine, session, page, change, src, block, onError } =
      await interruptedPlayer();
    block();
    await Promise.resolve();
    expect(session.playbackState).toBe("paused");
    expect(session.metadata).toMatchObject({ title: "Example" });
    expect(onError).not.toHaveBeenCalled();
    change("inactive");
    change("active");
    expect(page.hidden).toBe(true);
    expect(audio.paused).toBe(false);
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(audio.currentTime).toBe(27);
    expect(engine.audio.src).toBe(src);
    expect(session.playbackState).toBe("playing");
    URL.revokeObjectURL(src);
  });

  it("a late interruption rejection cannot erase a newer Play", async () => {
    const { audio, session, change, command, src, block, onError } =
      await interruptedPlayer();
    block();
    change("inactive");
    command("play");
    await Promise.resolve();
    expect(audio.paused).toBe(false);
    expect(session.playbackState).toBe("playing");
    expect(onError).not.toHaveBeenCalled();
    URL.revokeObjectURL(src);
  });

  it("a second refusal leaves Play available without retrying forever", async () => {
    const { audio, session, change, src, block, command } =
      await interruptedPlayer();
    block("AbortError");
    await Promise.resolve();
    audio.play.mockRejectedValueOnce(
      new DOMException("Blocked", "NotAllowedError"),
    );
    change("inactive");
    await Promise.resolve();
    change("active");
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(session.playbackState).toBe("paused");
    expect(session.metadata?.title).toBe("Example");
    command("play");
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(27);
    URL.revokeObjectURL(src);
  });

  it("handles the interruption ending before the Play promise rejects", async () => {
    const { audio, change, src, block } = await interruptedPlayer();
    block("AbortError");
    change("inactive");
    await Promise.resolve();
    expect(audio.paused).toBe(false);
    expect(audio.play).toHaveBeenCalledTimes(2);
    URL.revokeObjectURL(src);
  });

  for (const action of ["pause", "stop", "disable", "expire", "reload"]) {
    it("cancels a blocked request on " + action, async () => {
      const { audio, engine, change, command, block } =
        await interruptedPlayer();
      block("AbortError");
      await Promise.resolve();
      if (action === "disable") {
        prefs.remote = false;
        engine.configure();
      } else if (action === "reload") {
        await engine.load(false);
      } else if (action === "expire") {
        vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
      } else command(action);
      change("active");
      expect(audio.play).toHaveBeenCalledOnce();
      expect(audio.paused).toBe(true);
      URL.revokeObjectURL(engine.audio.src);
    });
  }
});
