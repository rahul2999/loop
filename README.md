# Loop

Play music from Files on your iPhone. Loop stores a copy in your browser so you can listen offline without an account.

**[Open Loop](https://rahul2999.github.io/loop/)** · [Settings and backups](docs/settings.md) · [Design](docs/design.md) · [iPhone test plan](docs/feature-roadmap.md) · [Changes](CHANGELOG.md)

## Try the preview on iPhone

1. Open Loop in Safari. Tap Share → Add to Home Screen. Enable Open as Web App if offered.
2. Launch Loop from the new icon while online. Tap **Open folder** and select a music folder in Files. Choose **Keep offline** when offered to avoid reselecting it at launch. If folder selection is unavailable, tap **Import files** to keep local copies.
3. Open **Songs** and tap the first song. Tap the mini-player title to expand it. The heart saves a favourite. The three dots on a song let you create a playlist.
4. Lock the phone before the song ends. Check whether the next track starts. Try your AirPods controls and check the Lock Screen.
5. Open **Settings → About Loop** and check for “Loop is ready offline”. Switch to airplane mode, close Loop and reopen it from the icon. Try a track again.

## Which version is running?

Open **Settings → About Loop**. Tap the silver rosette to open the exact source commit on GitHub. The eight characters beside the badge identify the running version. The commit date and time are shown in UTC. The version and timestamp are available offline. The link requires a connection.

Updates are manual after initial setup. Open **Settings → About Loop → Check for updates**. Choose **Not now** to stay on your version, even after reopening, or **Install update** to save the new release. Use **Restart Loop** when paused, or keep listening and open the new version next time. Your imported music stays in place.

## Explore your library

The **•••** beside **+** in Library opens [Library tools](docs/library.md). Browse the folders you imported, build a mix for a journey with Perfect Length or choose a listening mode. **Loop Replay** shows your listening time and favourites by day, week, month or year. It starts collecting local statistics with this release when listening history is on.

Press and hold a song. The icon beside its title shows whether Loop has an offline copy, a linked folder or an unavailable file. Open **Song info & edit** for a labelled status, audio details and cover editing. You can also load lyrics from Files. Open a collection’s **•••** menu to pin it, check it for offline use or select multiple songs.

## Player controls

Swipe up on the mini-player’s cover or title to open **Now Playing**. Drag down from the top or cover to collapse it while music keeps playing. Swipe right to go back one screen in Library, Playlists or Settings. On the cover, sideways swipes control the track instead.

Tap **•••** or **Sleep** in Now Playing to open a menu over the cover. Swipe right, drag the menu header down or tap outside it to return to the player. A short swipe springs back.

On iPhone, tap **AirPlay** between **Sleep** and **Queue** to choose an output. If the web app cannot open the system picker, Loop shows how to choose an output in Control Centre and keeps Now Playing open.

In **Settings → Appearance → Now Playing**, choose the cover size and switch **Adaptive colours** and **Interactive artwork** on or off separately. To silence successful import messages, turn off **Settings → Library → Import summaries**. See [Settings](docs/settings.md) for all controls.

- Tap Previous or Next to change tracks. After three seconds, Previous restarts the current song. Hold either button to scan in five-second steps by default. Drag the timeline to preview a time and release to seek.
- Drag down while scrubbing for finer control. Tap the cover to hide controls, then tap again to bring them back. Tap the artist or album to browse it.
- Choose **Play once & return** on a different song to interrupt the queue temporarily. Set A and B from the current song’s menu to repeat part of it.
- The numbers under **Now Playing** show the current position in the queue and its total length. Repeat cycles through off, all and one. Active controls have a dot beneath the icon.

- Open Songs, an album or a playlist and choose **Play** or **Shuffle**. Tap a track to start from that row.
- Use **•••** on a song to play it next or add it to the end. In **Now Playing → Queue**, move, remove or clear upcoming entries. Drag a handle or use the arrows. Edits keep shuffle active. Tap **Save as playlist** to keep the queue.
- Tap **Sleep** in Now Playing to stop after the current song or choose 15, 30, 45 or 60 minutes. Timed stops can be delayed when iOS suspends the page. Closing Loop cancels the timer.
- Open a custom playlist and tap **Edit playlist** to rename, reorder, remove tracks or delete the list. Library files stay intact.
- Loop periodically saves your queue and position locally. Reopening loads the last available track paused. Reopen its folder if needed. Unavailable queue entries are skipped.

## Choose how to store music

| Option | What happens when Loop reopens |
| --- | --- |
| Keep offline | Loop copies the music once. Open the folder again to pick up changes. |
| This session only | Pick the folder again at the next launch. No second audio copy is stored. |
| Linked folder | On supported browsers Loop remembers the last folder and reconnects when read access is still granted. |
| Import files | Copies stay in browser storage until removed or evicted. |

Tap **+ → Open folder** in Library to add more songs. Download cloud files before going offline. Under **Settings → Storage & backup**, you can keep linked tracks offline, reconnect a saved folder or forget it. Where write access is available, **Save settings in folder** writes a private snapshot to `Loop/settings.json`. [Learn how folder connections work](docs/settings.md#keep-a-folder-available).

## Find your music

In alphabetically sorted lists with at least 20 entries and multiple initials, tap or slide along the letters on the right to jump. Only populated initials appear. The index follows the selected sort field and direction. Use **#** for numbers and other initials outside A–Z. On a keyboard, focus the index and type a letter or use the arrow keys.

Tap the **Recently Played** heading in Library to browse your listening history. If history is off or empty, the shelf shows **Recently Added**.

In Songs, tap the sort label or direction arrow. Choose title, artist, album, genre, date added or file size. Albums follow disc and track tags. Run **Refresh metadata** once for older imports. Search ignores accents and can combine words from different fields. A playing queue retains its order.

## Back up your library

Open **Settings → Storage & backup** and choose **Back up entire library**. Reconnect folders first. Save the JSON in Files when prompted. It includes audio files, embedded tags and artwork, playlists, favourites, enabled listening history, settings and queue. Allow roughly a third more space than your music. Keep this file private.

Use **Verify backup** on the saved file before relying on it. **Back up changes** produces a smaller file to keep alongside that verified full backup. Restore the full file first, then the latest changes made against it.

Use **Restore JSON** to import it on another device. Loop keeps existing songs with matching IDs. For a smaller file choose **Export playlists & settings**, which leaves out audio and the queue. See the [restore guide](docs/settings.md) for details.

For references without audio, reopen the same root folder to reconnect entries. Moving tracks, changing the folder name or using Import files separately changes their identifiers. Keep offline preserves folder IDs. Two folders with the same root name and identical paths share IDs. Imported copies match by filename, size and modification time.

## What to expect

Loop reads MP3 ID3v2.2–2.4 and MP4-family tags, as well as embedded covers in FLAC and ID3-tagged WAV and AIFF files. [Older imports are checked for missing covers](docs/settings.md#missing-covers). It accepts MP3, MP4, AAC, M4A, WAV, AIFF, FLAC, Ogg, Opus and more. Files must contain an audio track that the device can decode. Other playable files may appear under their filename. Playback depends on the browser codec. If playback is blocked, tap Play again. For a missing offline launch, reconnect and reload before trying again.

Loop sends Now Playing details and playback controls to the system. Check **Settings → Controls → System playback** for supported commands and the last remote action. iOS controls background execution and Dynamic Island presentation. See the [AirPods and Lock Screen test guide](docs/settings.md#airpods-lock-screen-and-dynamic-island). [Report a result](https://github.com/rahul2999/loop/issues) with your iOS version, launch mode, file format and what happened. Omit private files and song names.

## Storage and privacy

The **Import files** action copies files without uploading them or modifying originals. Keep backups. Clearing website data or storage eviction can erase the collection. Import in the Home Screen app because a Safari tab may have separate storage. **Remove from Loop** removes only the selected copies and leaves references available to reconnect. Folder scans start when you open a folder or reconnect it.

GitHub Pages serves the static assets. Browser storage is shared by origin, so other code hosted on the same origin could access it. Use a dedicated HTTPS origin for isolation.

## Development

Loop uses React and strict TypeScript, with Zustand for UI updates and Vite for the production bundle. The audio engine lives outside React. See [playback and energy checks](docs/playback.md) for measurements and remaining device tests.

Use Node.js 24 in a Git checkout.

```sh
git clone https://github.com/rahul2999/loop.git
cd loop
npm ci
npm run dev
```

Visit the local address printed by Vite. Development mode does not install the offline cache. Run `npm run build` then `npx vite preview` for the offline build. Use HTTPS for device testing. The Pages workflow runs strict type checks, unit tests and browser tests before publishing.

[Contributing](CONTRIBUTING.md) · [MIT licence](LICENSE)
