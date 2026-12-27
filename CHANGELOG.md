# Changelog

## Preview updates

- Fixed the highlighted collapse button when opening Now Playing. Menus, tools, folder choices and confirmations open with neutral focus. Keyboard navigation and playlist text entry keep visible focus. Rapidly reopening Now Playing after a close no longer loses the second tap.
- Right swipes on sheets with a close button follow the finger through release. Nested tools return one level and cancelled gestures settle back.
- Restored a stable AirPlay control on iPhone and iPad. A missing or blocked picker shows Control Centre guidance without closing Now Playing.
- Expanded automated checks for touch gestures, keyboard navigation, simulated AirPlay discovery, playback effects, search, queue recovery, imports, backup validation, accessibility and offline updates. Physical iPhone and receiver checks are still pending.

- Added separate Adaptive colours and Interactive artwork controls in Appearance. Player accents follow the active cover, and cover motion respects Reduce Motion.
- Fixed the timeline jumping back after a short scrub. Dragging previews a time and releasing commits one seek.
- Made import results dismissible and temporary. Library settings can hide successful import summaries while preserving warnings.
- Replaced the long song menu description with a storage icon and a short subtitle. Song information groups format, duration and size and folds away file details.
- Kept Storage breakdown in Storage & backup and put the diagnostic switch inside View local log.

- Added [Library tools](docs/library.md) for folder browsing, pinning, multi-select, local tag and artwork edits, playlist covers, duplicate checks, missing references and offline storage.
- Added Play Once, A–B repeat, intelligent shuffle, queue saving and reordering, song and collection resume, precision scrubbing, cover-only mode and local timed lyrics.
- Added five configurable listening modes, Perfect Length mixes, smart playlists, Time Capsule and private Loop Replay statistics.
- Added custom EQ presets, ReplayGain, optional foreground gapless transitions and a local playback diagnostics log. Physical iPhone audio routing and interruption recovery still need device testing.
- Added audio checksums, backup verification and incremental exports. Full archives include the new library data. Existing backups and offline copies remain readable.

- Fixed the unwanted highlight on Appearance when opening Settings or returning to the list. Removed Done from Settings. Tap your previous tab or swipe right from the list to return.

- Reconnect background playback controls after another app interrupts Loop. Keep the song and paused position available when a remote Play request is blocked. Settings shows the local time of the last remote command.

- Moved Settings to the bottom bar and kept the mini-player available there.
- Aligned Clear listening history, Remove imported music and playlist actions with their surrounding rows. Adjusted the playlist Rename button and the queue’s Clear button.
- Made the bottom controls more translucent. Added directional transitions, animated tab selection and lighter feedback for switches and sheets. Respect reduced motion, reduced transparency and increased contrast.

- Added manual updates in About Loop. Checking or declining an update preserves the installed version. Installing keeps music playing until you choose to restart.
- Replaced the large rosette with a compact version badge and the system font for the date and time.

- Restored Previous and Next as the requested system buttons. Kept timeline scrubbing and in-app press-and-hold seeking. Added regression checks for track changes and re-enabling controls.
- Added a touch and keyboard letter index for long alphabetical lists, with a live letter preview and support for reverse sorting.
- Added a silver commit rosette and UTC timestamp to About Loop. Fixed an update message that could appear during first installation.

- Refined the iPhone layout with collapsing titles, a floating mini-player and tabs, and a new empty library. Added a tappable recent shelf and playlist cover collages.
- Updated Now Playing with queue position, a larger seek target and album details. Song options and the sleep timer open over the artwork. Swipe down on the menu heading to return to the player.
- Added in-app playlist naming, validation and deletion confirmation. Added browser checks for menu dismissal, navigation and phone safe areas.

- Migrated the interface to React, strict TypeScript, Zustand and Vite. Kept the existing storage keys, offline copies, queue format and backup compatibility.
- Refresh system playback information when audio starts, after handoffs and when returning to the app. Added regression checks for lost session state.
- Skip visual progress work while hidden, reduce position writes and render a smaller window of large song lists. See [measurements and iPhone checks](docs/playback.md).

- Added swipe-back navigation, mini-player expansion, drag-to-dismiss in Now Playing and transitions that respect Reduce Motion. Going back from an album or playlist restores your place in the list.

- Integrated system playback sessions, interruption handling, Safari’s AirPlay picker and remote command diagnostics. Keep the existing playback element for hidden-page and wireless transitions.

- Fixed Done actions and kept Settings controls above the scrolling content.
- Rebuild older artwork caches from local files, retry failed covers and reuse matching album art. Added support for more MP3, MP4, FLAC, AIFF and WAV picture tags.

- Added offline folder copies, remembered connections and optional settings snapshots on supported browsers.
- Added inline sorting, album artwork grid, disc and track order, Favourites shortcut and multi-field search.
- Indexed the library, batched long lists and reduced playback checkpoint writes.

- Added settings for appearance, playback, sound, controls, storage and history, plus floating navigation and a separate mini-player.
- Added full library JSON backup and restore alongside compact playlist exports.
- Expanded file handling, including MP4 tags and PCM AIFF conversion. Playback still depends on the device and codec.

- Added the running commit and UTC timestamp to the menu, with per-commit offline assets.
- Refined transport buttons, seeking, queue count, repeat indicators and mini-player progress.

- Added a light app icon, editable Up Next queue, Play and Shuffle actions, playlist editing, sleep timer and paused playback restoration.

- Documented the Loop interface, offline library design and iPhone playback test plan.

- Added local imports, library browsing, search, favourites, playlist creation, queue selection, shuffle, repeat, Media Session handlers and an offline app shell.

- Added session folder playback, JSON backups and a refreshed library with custom icons.
