# Loop

Loop is an offline-first iPhone web app with a light, monochrome interface. This specification describes the target experience. See the [release notes](../CHANGELOG.md) for implemented features. The main design test is simple. Can someone start an album, put their phone away, then find the next song without losing their place?

## Screen structure

| Library | Now Playing | Playlists |
| --- | --- | --- |
| Loop and Add music | Collapse, centred title, More | Loop and New playlist |
| Large Library heading | Square cover | Large Playlists heading |
| Six compact navigation rows | Title, artist and heart | Favourites pinned first |
| Recently Played shelf | Seek bar and times | Cover, name, count and disclosure arrow |
| Mini-player above tabs | Five transport controls, then queue and available output controls | Mini-player above tabs |

Keep four tabs in order, Library, Playlists, Search and Settings. The mini-player and tabs remain available while browsing Settings. Opening Settings or returning to its list focuses the heading. Focus each named dialog as it opens, including Now Playing, without highlighting the first action. Focus the name field when creating or renaming a playlist. Show a focus ring when a keyboard user tabs to a control. Selecting the previous tab restores its view and scroll position. Keep one sticky header. On detail screens the Back button replaces the Loop mark. As the large title scrolls away, show the same title in the centre of the bar. Now Playing opens over any tab and replaces the bottom bars. Collapse returns to the invoking control. Back closes the topmost sheet first. Navigation never restarts audio.

## Visual system

The app icon uses a graphite infinity mark on a pearl-white field. Keep this silhouette legible at small sizes. Use these starting values in CSS pixels at a 390 px viewport. Scale type with user preferences. The phone frame, system status bar and home indicator belong to the device.

| Element | Specification |
| --- | --- |
| Canvas and surfaces | White canvas, #F4F4F6 grouped rows, thin inset dividers |
| Text and controls | #151516 primary, #686870 secondary, black transport button with white glyph |
| Type | System sans-serif. Page 34/38 bold, section 22/25 bold, track 24/28 bold, Loop 20/24 bold, row 17/22 regular, metadata 14/19, tabs 11/13 |
| Rhythm | 4 px base, 20 px page gutters, 12 px item gaps, 32 px between sections |
| Geometry | 10 px thumbnail corners, 18–20 px grouped list, 22 px mini-player, 22 px full cover |
| Icons | Consistent 22–24 px outlines. Filled transport glyphs. Selected tab uses a rounded highlight and heavier label |
| Motion | Short press feedback, 190 ms tab transitions, 340 ms player expansion. Skip motion when Reduce Motion is on |

Use a monochrome canvas with a floating translucent tab bar, a blue selection accent and a separate mini-player. Give each tab equal width. Use a solid bar when transparency is reduced or contrast is increased. Match the full width and 16 px label inset of grouped rows for standalone Clear and Remove actions. Support light, dark and system themes. Limit adaptive colours to the mini-player and Now Playing. Sample a small copy of the active cover once, keep text legible in both themes and use the base palette for missing or neutral artwork and increased contrast. A missing cover gets a neutral tile with a vinyl record. Show actual art uncropped in the player.

Respect safe-area insets. Reserve the actual height of both bottom bars in scrolling content. On short screens shrink the cover first, then allow scrolling. Keep controls reachable at 320 px width and 200% text. Centre the player within 480 px on wider displays.

## Library and import

**First visit.** Show a Loop record sleeve and “Bring your music to Loop”. Offer **Open folder** when supported and keep **Import files** available. Explain how to keep music offline before copying a folder. Hide history and the mini-player until they have content. Cancelling the picker leaves the screen unchanged.

**Populated library.** Place one light group of 48 px rows beneath the heading. Each has a leading icon, text and a trailing chevron. Make the whole row tappable.

1. **Songs** opens a sortable list with title, artist and thumbnail. Tap a song to play from that point in the displayed order.
2. **Albums** opens a two-column grid. Album detail follows disc and track order, with Play and Shuffle above the list.
3. **Artists** groups albums and individual tracks by artist.
4. **Genres** opens filtered song lists. Untagged songs remain available under Songs.
5. **Recently Added** orders tracks by import time, newest first.
6. **Favourites** gives direct access to liked songs.

For alphabetically sorted songs, search results, artists, albums and genres with at least 20 entries and more than one initial, show a right-edge letter index. Point to the first match in the current sort direction. Keep manual playlist order, album track order and chronological views intact. Reserve space for the mini-player and the row controls.

Below the group, show **Recently Played** as a horizontal shelf of square covers. Keep the song title and artist above the mini-player on standard iPhones. Tap a cover to play or the heading to open the full list. Show **Recently Added** if listening history is disabled or empty.

The [Settings](settings.md) screen groups folder selection, file imports and backups under Storage & backup. During import show completed and total counts, allow cancellation between files and keep completed items. Place the result above the dock with an accessible close button and an expiry. Allow successful summaries to be muted separately from warnings. Summarise duplicates, unsupported files and storage errors separately. Offer retry for failed items. Use the filename stem for missing titles and “Unknown artist” for missing artists.

## Mini-player and Now Playing

The mini-player sits 15 px from each edge above the tabs. Use a 60 px translucent surface, thin border, 44 px cover, title over artist, Pause or Play, then Next. Keep transport buttons separate from the cover and text button that opens Now Playing. A paused track stays visible.

In the expanded player, place the square cover between 24 px gutters. Show queue position under Now Playing. Align the track title, artist and album left, with a heart on the right. Toggling it updates Favourites everywhere. Show elapsed and negative remaining time beneath a 5 px seek rail with a 44 px touch target. Use tabular digits. Preview the target while dragging. Commit once on release and hold that position through stale time updates until the seek finishes. Cancel without seeking. Disable seeking until duration is known.

| Control, left to right | Behaviour |
| --- | --- |
| Shuffle | Keep the current track and shuffle upcoming items. Restore their original order when switched off |
| Previous | Restart after three seconds. Otherwise return to the previous item or restart the first |
| Play or Pause | Use a 66–82 px high-contrast circle. Reflect actual audio events and offer retry on failure |
| Next | Advance once. At the end stop unless repeat-all is enabled |
| Repeat | Cycle off, all and one. Show a 1 for repeat-one. Manual Next still advances |

Song options and the sleep timer appear as short bottom sheets over the player. Keep the underlying player mounted. Drag the sheet heading down, swipe right, tap outside or use the close button to return. Sheets with a close button follow a horizontal drag and continue from the release point. A cancelled swipe restores the same sheet. Ignore swipes over inputs, scrollers and reorder handles. Respect Reduce Motion.

Keep Previous and Next available to system controls and AirPods. Support absolute timeline scrubbing while keeping relative time jumps in the app. Check the Lock Screen, Control Centre and expanded Dynamic Island after playback changes.

Tap the artwork to switch between the full controls and a centred cover-only view. Make depth on swipe, play and pause scaling and the zoom animation optional. Respect Reduce Motion and avoid idle animation. Allow the listener to follow artist and album links directly. The timeline becomes more precise as the finger moves down. Replace the queue count with the A–B points or Play Once status while those features are active.

Queue opens a sheet with the current item and Up Next. Support Play Next, Add to End, remove and reorder with accessible move buttons. Queue edits leave saved playlists unchanged. Show AirPlay between Sleep and Queue on iPhone and iPad and when the browser supports the picker. Keep its position stable as receivers appear and disappear. If the picker is unavailable, show Control Centre guidance inside the player. Hide unsupported output controls on other platforms.

## Playlists and Search

Place Add in the Playlists header. Ask for a unique, nonblank name in a small dialog. Show a vertical list with 68 px covers, bold names and secondary song counts. For four or more tracks use a two-by-two cover collage. Favourites is automatic. User playlists support rename, reorder, add and remove. Name the playlist when confirming deletion and explain that songs stay in Library.

Search filters local titles, artists, albums, playlists and genres as the listener types. Show collection shortcuts above the songs. Clear restores the initial view. For zero results keep the query editable. Keep the last result reachable above the keyboard.

## Library tools

Keep the song menu header to two lines with a labelled storage icon beside the title. Show full status, format, duration and size in Song information. Group technical and library details and collapse long paths under File details.

Keep the four bottom tabs. Place pinned collections above the library categories and quick access to Folders, Smart mixes and Replay below the recent shelf. Put secondary tasks in the header menu and collection menus. Long press provides a shortcut to the same options. Keep move buttons alongside drag handles and offer Undo for removals. Use a single modal sheet with a visible close or back button for editing, library checks and insights.

## Playback and storage architecture

Keep audio outside the view lifecycle. Use a second reusable audio element for preloading and optional crossfade. Route on-screen commands and supported Media Session actions through one queue controller. Publish metadata and valid position updates on track changes and seeks. Guard each action registration independently. Restore the last track and position paused after a cold launch.

Open folder reads a user-selected hierarchy into a session map keyed by relative path. Persist playlist references and favourites separately. Remember the last directory handle where available and check permission before reconnecting. Offer offline copies as an alternative to session access, preserving relative IDs. Only write a settings snapshot after explicit confirmation. Offer a compact reference export and a full JSON backup with original audio and metadata. Import files follows a separate persistent path. Use separate IndexedDB stores for audio blobs, track records and user state. Write each blob and its track record in one transaction. Reconcile incomplete writes on startup. If a copy disappears, mark it unavailable and offer re-import. Never modify originals. Cache the app shell separately with a service worker. An app update must preserve the library and wait for playback to finish before reloading.

Browser storage can be evicted. Show estimated usage when available and explain that clearing site data can remove the library. Avoid promising automatic folder sync. Render imported tags as text and ignore external artwork URLs.

## Acceptance checks

- At 320, 390 and 430 px, the last row clears both bars. All controls have 44 × 44 px minimum targets, visible keyboard focus and accessible names. Verify VoiceOver announces shuffle, repeat, favourite and seek values.
- Import three playable files, a duplicate and an invalid file. Verify counts, metadata fallbacks and recovery after closing during import.
- Start a song from Search, change tabs, open and collapse the player. Audio continues once and the query survives.
- Reopen offline from the Home Screen and play an imported album. Verify no metadata or media leaves the device.
- Follow the [device test plan](feature-roadmap.md) before claiming background or accessory support.

## Platform references

[WebKit file storage](https://webkit.org/blog/12257/the-file-system-access-api-with-origin-private-file-system/) · [Storage eviction](https://webkit.org/blog/14403/updates-to-storage-policy/) · [Media Session position](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/setPositionState)
