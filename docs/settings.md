# Settings and backups

Tap **Settings** at the right end of the bottom bar. You can keep using the mini-player while you browse. Changes are saved on this device as you make them. Tap **Settings** again to return to the list. Tap your previous tab to pick up where you left off, even partway down a long list.

| Section | Controls |
| --- | --- |
| Appearance | Follow the system or choose light or dark. Use compact library rows, adjust cover size and choose adaptive colours or interactive artwork. |
| Playback | Remember position, change speed, set up listening modes, use intelligent shuffle, preload, try gapless transitions or crossfade for 2–12 seconds. |
| Sound | Choose or save a three-band EQ preset, apply ReplayGain tags, compress loud passages or adjust stereo balance. |
| Controls | Swipe the cover, set Previous behaviour, change seek steps and enable Media Session commands where available. Choose **View local log** to start or stop recording local events. |
| Library | Choose a song sort order, skip matching imports, hide import summaries, pause history or clear both Recently Played and Replay. |
| Storage & backup | Import, reconnect folders, rescan tags, check storage by album, artist or format, run Library health, save, verify or restore backups and remove imported copies. |
| About Loop | Check offline status, look for an update, inspect the running commit or reset preferences. |

## Personalise the player

Under **Appearance → Now Playing**, **Adaptive colours** picks up tones from the current cover for the player background, play button and progress indicators. Sampling happens on the device. Missing and monochrome covers use the standard theme, as does Increase Contrast. Loop keeps your previous **Artwork colours** choice.

**Interactive artwork** gently shrinks the cover on pause, adds depth to a sideways swipe and animates the change to cover-only view. Reduce Motion suppresses these effects. You can always tap the cover to hide or show controls. Set **Controls → Swipe artwork to skip** separately.

## Dismiss a message

Tap the × above the bottom bar or let the message disappear on its own. Successful imports appear for 4.5 seconds. Turn off **Library → Import summaries** to hide them. Import progress, **Stop import**, session-only warnings and failures stay available.

## Move music to another device

1. Connect any session-only folders you want to include. Only songs currently available to Loop can be packed.
2. Open **Settings → Storage & backup → Back up entire library**. Keep Loop open. If prompted, tap **Save library JSON** and save the file to Files.
3. On the other device, open **Restore JSON** and select that file. Folder tracks become offline copies. Existing copies with matching IDs stay in place. Playlist entries merge by name and favourites merge by track ID. A restored queue opens paused if no queue is active.
4. Check the restored song count and play a few tracks offline before removing any copies. Keep your originals.

The full JSON contains the original bytes, including embedded artwork and tags, along with Loop's track information, import dates, queue, favourites, playlists, preferences and enabled history. Base64 increases audio size by about a third. Browsers may run out of temporary storage or memory for large downloads. Keep the file private. Playback and export do not send your library to a server.

**Export playlists & settings** creates a smaller file with references only. It also includes favourites and enabled history. Restore accepts earlier version 1 exports. Reconnect matching folders or import the original files to resolve references.

Full archives use a version 2 envelope with a library object and a songs array. Each song has an audioBase64 array of separately encoded chunks. Keep the generated line breaks intact so the reader can process the archive incrementally. A stopped restore keeps completed songs and can be retried. Settings and playlists merge only after reading the complete archive.

## Verify and back up changes

1. Save a full archive. Open **Verify backup** and select the saved JSON. Loop reads it without importing songs. A successful check sets this file as the baseline. Cancelling a download leaves the previous baseline intact.
2. Choose **Back up changes** after adding music or editing your library. It includes current preferences, edits, covers, pins, presets, modes, playlists, favourites, queue, enabled bookmarks and listening data. Audio is included for newly added songs and songs whose size, modification time, import date or main tags differ from the verified copy. Reconnect any session-only folders first.
3. Verify the changes file too. Keep the full file and the newest changes file based on it together. Verifying another full archive changes the baseline.
4. On a new device, restore the full backup first and then the changes file. Loop checks required song IDs, sizes and modification times before applying changes. You must confirm replacement of matching Loop copies and playlist contents. Other songs and lists stay in place and favourites merge. Removing a song on one device never deletes it on another.

New archives include a CRC32 checksum per audio file to catch accidental damage. Older files can be checked for structure and sizes only. Verification cannot prove authorship or guarantee that the phone can play the codec. Change detection uses metadata, so make a new full backup after replacing files while keeping their tags, sizes and timestamps. Very large collections can exceed browser memory or the 16-million-character limit for the library record. Keep the original audio in Files.

## Playback limits

Loop accepts MP3, MP4, AAC, M4A, M4B, ALAC, WAV, AIFF, FLAC, Ogg, Opus, WebM and other audio files. An MP4 or MOV needs a playable audio track. The file extension alone cannot tell you which codec is inside. Loop uses the browser decoder and also converts common integer PCM AIFF and AIFF-C files up to 128 MiB into WAV locally for playback. Original bytes stay unchanged. Protected downloads and unsupported codecs may fail. Loop does not remove DRM.

Preloading reduces gaps but cannot guarantee sample-accurate transitions. Crossfade needs simultaneous playback and Web Audio. Compression controls peaks and dynamics without measuring track loudness. If playback stops when locking the phone, try turning effects and crossfade off and reopening Loop. Check background transitions, Bluetooth controls, large downloads and restored playback on the target iPhone. Desktop tests cannot verify these behaviours.

## Keep a folder available

On iPhone, choose **Open folder → Keep offline** when Loop offers the choice. Loop copies the selected tracks into its own browser storage. The folder is no longer needed at launch. **This session only** avoids storing a second copy. To change your mind before closing the app, use **Storage & backup → Keep linked songs offline**. If folder selection is unavailable, use **Import files**.

To pick up new files, select the folder again. Review the new, changed and missing counts before opening. Use [Library health](library.md#repair-a-library) to reconnect a moved song. Tracks with the same relative path, size and last modification time are skipped. Loop asks before replacing changed offline copies. Rescans do not delete saved songs. Two folders with the same root name and paths can share identifiers. Stop an import to keep the completed songs and resume later by selecting the folder again.

In browsers with directory handles, Loop remembers the last connected folder locally. Reopening checks existing read permission without prompting. If permission expired, use **Storage & backup → Reconnect & rescan**. **Forget connection** drops the saved handle. Linked songs stay available until this session ends. A remembered link cannot guarantee offline access to cloud files.

**Save settings in folder** is optional on browsers with write access. After confirmation, Loop writes a snapshot of preferences, playlists, favourites and enabled history to `Loop/settings.json` inside the connected folder. Use **Restore JSON** to apply that snapshot. This file contains private song references. It cannot grant access to your folder. On iPhone, **Export playlists & settings** lets you save a similar file manually in Files.

## Browse a large library

Tap **+** in Library to add music. Open **Songs** and tap the sort label to choose title, artist, album, genre, date added or file size. Tap the arrow beside it to reverse the order. The same preference applies to artist and genre song lists and Favourites. Search accepts words across several fields and ignores case and accents.

Albums are grouped by title plus album artist, falling back to track artist. Albums use disc and track numbers when available. Choose **Refresh metadata** to read those tags and file sizes for older imports. Recently Added stays newest first. Saved playlists retain their custom order. Changing a list never reorders a playing queue.

## Missing covers

Loop checks older imports in the background when you reopen the updated app. Keep it open while the first pass finishes. You can continue listening. Loop stores a separate display copy of each supported cover and leaves the original music unchanged.

For a manual replacement, choose **Song info & edit → Edit details & artwork → Choose image**. If a song has no readable picture, Loop can reuse one from another locally available song with the same named album and artist. To rescan manually, open **Settings → Storage & backup → Refresh metadata**. Reconnect session-only files first.

Loop reads embedded pictures up to 16 MiB. It does not fetch image links or use thumbnails generated separately by Files. An image shown in another app may still be unavailable if the file has no supported embedded art.

## AirPods, Lock Screen and Dynamic Island

Launch Loop from its Home Screen icon. Start an imported song and leave **Settings → Controls → Media controls** on. Choose AirPods in Control Centre. Loop does not need microphone access or Bluetooth pairing permission.

Loop requests **Previous** and **Next** alongside Play, Pause, Stop and timeline scrubbing through the [Media Session API](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession). It clears relative skip commands because iOS can show 10-second jumps in the track button positions. The browser may accept only a subset. **Previous button** controls whether Previous restarts the song after three seconds or always goes back. **In-app seek interval** applies when you hold a transport button or use the arrow keys on Loop’s timeline.

Loop publishes the title, artist, album, available artwork, playback speed, elapsed time and duration. iOS decides whether and how to display Now Playing on the Lock Screen, in Control Centre and in the Dynamic Island. Loop is a web app. It does not create a custom native Live Activity or access AirPods sensors.

On supporting browsers Loop requests the playback [audio session](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type) when starting playback. After an interruption it follows the system's play or pause state. Loop does not force a paused song to restart. On iPhone and iPad, **AirPlay** stays between **Sleep** and **Queue** while nearby receivers change. Tapping it asks the active player to open the system picker. If no picker is exposed or it throws an error, Loop keeps the player open and shows a hint. Open Control Centre and tap AirPlay in Now Playing to choose the output manually. A visible button does not guarantee a compatible receiver. For Bluetooth, use Control Centre.

**Settings → Controls → View local log** can record the last 80 playback and system events in memory. Turn on **Record local events** before testing an interruption, then check the times when you return. The event list contains no file paths or track names. Turning recording off or reloading clears the entries.

### Check your iPhone

1. Import two local songs with different covers. Enable preloading and turn off crossfade and sound effects for the first test.
2. Play the first song, lock the screen and check its title, artist, cover and progress. Look for Previous and Next beside Play. Check for the same controls in Control Centre and the expanded Dynamic Island. Try pausing and resuming with AirPods. Use next and previous if supported by your model.
3. Scrub on the Lock Screen and compare the position in Loop. On a supported iPhone, check the Dynamic Island while another app is open.
4. Leave the screen locked through a track change. Check the new cover, duration and active audio output. Repeat in airplane mode with Bluetooth enabled and the songs stored offline.
5. While Loop plays in the background, play a video with sound in another app, then pause it. Open Control Centre and check the song title before pressing Play. If Loop is selected, check that the same song resumes at the paused position without opening Loop. Repeat with AirPods.
6. After a call, check that Loop respects the system pause state. In **Settings → Controls → System playback**, check the last remote command and its local time. This shows when Loop received the command. If Control Centre still shows another app, iOS may send Play there. The browser may also handle some commands itself.

Background execution is managed by iOS. Loop preloads the next song and uses a single playback element at hidden-page track boundaries. Crossfades are skipped while hidden or using AirPlay. Web Audio effects can still affect background playback. If audio stalls, switch off effects and relaunch. Browser tests cannot verify hardware gestures, routing or iOS system surfaces.

## Gestures and motion

- Swipe right on a tool or menu with a close button to dismiss it. Nested tools go back one level. Cancel the swipe by moving back to the starting point before releasing.
- Swipe right on a Settings page to return to the list. Swipe right again to close Settings. With a keyboard, press **Escape** to go back one level.
- Swipe right in an album, artist, genre or playlist to return to its parent list. From Queue, Sleep Timer or song options opened in Now Playing, swipe right to return to the player.
- Swipe up on the mini-player’s cover or title to expand. With Now Playing scrolled to the top, drag down on the header or cover to collapse. A short drag springs back.
- Swipe left on the large cover to skip forward or right for Previous. Turning off artwork swipes leaves vertical gestures available.
- Loop follows **iPhone Settings → Accessibility → Motion → Reduce Motion**. Gestures and buttons still work with transitions disabled.

### iPhone verification

Test in Safari and from the Home Screen. Open Settings, tap Appearance and go back. No row should look selected. Check that vertical lists scroll. Scrub a few seconds forward and back quickly, release and check for a jump to the old position. Cancel a drag and check that the song continues. Try a track change and collapse while listening, then repeat with Reduce Motion enabled. Automated browser tests simulate touches and do not verify iOS system gestures.
