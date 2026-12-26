# Loop

Play music from Files on your iPhone. Loop stores a copy in your browser so you can listen offline without an account.

**[Open Loop](https://rahul2999.github.io/loop/)** · [Design](docs/design.md) · [iPhone test plan](docs/feature-roadmap.md) · [Changes](CHANGELOG.md)

## Try the preview on iPhone

1. Open Loop in Safari. Tap Share → Add to Home Screen. Enable Open as Web App if offered.
2. Launch Loop from the new icon while online. Tap **Open folder** and select a music folder in Files. If unavailable, tap **Import files** to keep local copies.
3. Open **Songs** and tap the first song. Tap the mini-player title to expand it. The heart saves a favourite. The three dots on a song let you create a playlist.
4. Lock the phone before the song ends. Check whether the next track starts. Try your AirPods controls and check the Lock Screen.
5. Open **•••** and check for “Loop is ready offline”. Switch to airplane mode, close Loop and reopen it from the icon. Try a track again.

## Which version is running?

Open **•••** in the header. The eight-character link opens the exact source commit. The time beside it is the commit time in UTC. Both are saved with the app and work offline, although opening the link requires a connection.

To pick up an update, open Loop online and let the new version download. Close all Loop windows, then reopen the app. Your imported music stays in place.

## Player controls

- Tap Previous or Next to change tracks. After three seconds, Previous restarts the current song. Hold either button to scan in five-second steps. Drag the timeline to preview a time and release to seek.
- The number beside Queue counts upcoming entries. Repeat cycles through off, all and one. Active controls have a dot beneath the icon.

- Open Songs, an album or a playlist and choose **Play** or **Shuffle**. Tap a track to start from that row.
- Use **•••** on a song to play it next or add it to the end. In **Now Playing → Queue**, move, remove or clear upcoming entries. Manual queue edits end shuffle and preserve the displayed order.
- Tap **Sleep** in Now Playing to stop after the current song or choose 15, 30, 45 or 60 minutes. Timed stops can be delayed when iOS suspends the page. Closing Loop cancels the timer.
- Open a custom playlist and tap **Edit playlist** to rename, reorder, remove tracks or delete the list. Library files stay intact.
- Loop periodically saves your queue and position locally. Reopening loads the last available track paused. Reopen its folder if needed. Unavailable queue entries are skipped.

## Choose how to store music

| Option | What happens when Loop reopens |
| --- | --- |
| Open folder | Select the same folder again. Loop reads audio in subfolders without saving another audio copy in its database. |
| Import files | Copies stay in browser storage until removed or evicted. |

Use **••• → Open folder** to scan again. New files appear immediately after scanning. Restart before scanning to clear removed tracks. Download cloud files in Files before going offline. Folder selection depends on your browser and file provider.

## Back up playlists

Use **••• → Export JSON** and save the download in Files. **Load JSON** merges playlists by name and adds missing entries in order. Favourites are included. The backup contains filenames and relative paths, never audio. Keep it private.

Reopen the same root folder to reconnect entries. Moving tracks, changing the folder name or switching to imported copies changes their identifiers. Two folders with the same root name and identical paths share IDs. Imported copies match by filename, size and modification time.

## What to expect

This early build reads common MP3 ID3v2.3 and v2.4 tags and embedded JPEG or PNG artwork. Other playable files may appear under their filename. Playback depends on the browser codec. If playback is blocked, tap Play again. For a missing offline launch, reconnect and reload before trying again.

Background transitions, remote controls and Dynamic Island presentation need real-device testing. iOS controls the system interface. [Report a result](https://github.com/rahul2999/loop/issues) with your iOS version, launch mode, file format and what happened. Omit private files and song names.

## Storage and privacy

The **Import files** action copies files without uploading them or modifying originals. Keep backups. Clearing website data or storage eviction can erase the collection. Import in the Home Screen app because a Safari tab may have separate storage. Loop has no folder monitoring or individual track deletion in this preview.

GitHub Pages serves the static assets. Browser storage is shared by origin, so other code hosted on the same origin could access it. Use a dedicated HTTPS origin for isolation.

## Run locally

```sh
git clone https://github.com/rahul2999/loop.git
cd loop
python3 -m http.server 8000 --bind 127.0.0.1
```

Visit [localhost](http://localhost:8000/). No package installation or build is required. Use HTTPS for device testing. The source tree displays “Local development”. In a clean checkout, run `node scripts/build.mjs` to produce a stamped site in `dist/`. The Pages workflow runs tests and builds from the checked-out Git commit.

[Contributing](CONTRIBUTING.md) · [MIT licence](LICENSE)
