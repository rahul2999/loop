# Playback and energy checks

The audio element lives in the HTML shell. React never owns it. The engine in `src/engine/` reads local file blobs and accepts transport commands independently of the screen. Zustand connects it to React. The timeline subscribes separately so a progress event does not redraw the library, cover or transport controls.

## Session recovery

Loop publishes metadata, position and state on confirmed playback and once more after the playhead advances half a second. This helps when provisional metadata gets replaced as playback starts. It also republishes on a return to the app, an audio session becoming active, a route change or the end of a crossfade. Pausing or stopping during a handoff must not restart audio.

A hidden pause or an audio session returning to inactive can leave the player waiting for a remote Play command. Loop registers the controls again and republishes the paused position for a previously playing session. A cold launch and an explicit Stop leave Now Playing empty.

Loop handles a remote Play immediately on the same audio element. If that request fails with an interruption still in progress, Loop allows one retry when the interruption ends, within five seconds of the request. This also covers the interruption ending just before the failure arrives. A new command to pause, stop, change track or turn off media controls cancels the retry. There is no polling or timer to keep the app awake.

During playback, existing time updates let Loop check for missing session state about every 30 seconds of audio. This periodic metadata check never toggles play or seeks. The player cannot inspect Dynamic Island visibility. iOS can choose to hide the session even if the browser still reports correct metadata.

## Background work

- While hidden, playback updates leave React, CSS progress and artwork animations idle. Screen changes are delivered when the page becomes visible. Automatic cover repairs wait for the page to return.
- The default path uses native audio. When the current element must be reused, Loop can hold the next local URL without running another decoder. Crossfade needs two elements and only starts in the foreground. Web Audio remains disconnected until effects are requested. Disabling effects bypasses filters and compression. Once routed, the element uses Web Audio for the rest of that session.
- A small position record is written every 30 seconds of progress and on pause, seek, interruption or hiding the page if the position changed. A forced termination can lose the latest interval. Disabling Remember position disables these checkpoints.
- Indexed lists and song or collection views with more than 200 results render the visible rows and a small buffer. Letter jumps use virtual row positions, including pairs of albums. Keyboard users can focus **Use paged list** to switch back to incremental batches.

## Transitions, recovery and history

A Play Once request saves the original queue, shuffle order, collection and position. Returning restores that snapshot. On cold launch the controller loads paused. If the selected song is unavailable it tries the interrupted queue, then the next available entry and finally the first available song. A–B playback checks the existing media time updates. Its timing depends on the browser.

Gapless transitions are optional. A prepared foreground decoder can take over at a track boundary. Crossfade takes priority if enabled. Hidden pages and wireless routes keep the active element. Test transitions with the actual device and files before relying on them.

Replay measures positive media-time deltas, adjusts for playback speed and ignores seeks and long jumps. The player reports starts, skips, checkpoints and completions without a polling timer. The journal stores one record per local day and song, plus per-track and collection bookmarks when enabled. The tests below count controller checkpoints. Journal writes for statistics and bookmarks are additional.

## Reproducible checks

`npm test` includes a deterministic hidden-playback test in `tests/power.test.ts`. It dispatches 2,400 time updates at quarter-second intervals on a simulated 15-minute local file. It measures ten minutes after startup without a track change, seek, active effect or interruption.

| Work during the simulation | Previous build addafd95 | React build |
| --- | ---: | ---: |
| Visual time callbacks | 2,400 | 0 |
| Position checkpoint writes | 120 | 20 |
| Media Session position calls | 120 | 1 |

The test measures callback and write counts. It cannot measure battery use or CPU time on an iPhone. React also increases the size of the initial download. Loop caches the compiled app for offline use.

## Device checks still needed

Use the [device checklist](feature-roadmap.md). For a power comparison, use the same device, battery health, iOS release, downloaded tracks, output, volume, network conditions and starting charge. Compare equal-length locked sessions, ideally an hour or longer. Repeat the run with effects off and on. Record charge change and any interrupts. Separately try a song change with AirPods, a call and a return from the Home Screen app. Record whether the Island and Lock Screen show the correct title without a manual pause. Avoid sharing personal track names.

