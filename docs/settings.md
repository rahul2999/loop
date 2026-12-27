# Settings and backups

Open the gear at the top right of Library, Playlists or Search. Settings are saved on this device. Playback continues while you browse.

| Section | Controls |
| --- | --- |
| Appearance | Follow the system or choose light or dark. Adjust cover size, tint Now Playing from artwork and switch to compact rows. |
| Playback | Remember position, change speed from 0.5× to 2×, preload the next song or crossfade for 2, 4, 6, 8 or 12 seconds. |
| Sound | Choose an EQ preset, compress loud passages or adjust stereo balance. |
| Controls | Swipe the cover, set Previous behaviour, change seek steps and enable Media Session commands where available. |
| Library | Choose a song sort order, skip matching imports, pause history or clear Recently Played. |
| Storage & backup | Import, reconnect folders, rescan tags, check estimated site storage, save or restore JSON and remove imported copies. |
| About Loop | Check offline status, look for an update, inspect the running commit or reset preferences. |

## Move music to another device

1. Connect any session-only folders you want to include. Only songs currently available to Loop can be packed.
2. Open **Settings → Storage & backup → Back up entire library**. Keep Loop open. If prompted, tap **Save library JSON** and save the file to Files.
3. On the other device, open **Restore JSON** and select that file. Folder tracks become offline copies. Existing copies with matching IDs stay in place. Playlist entries merge by name and favourites merge by track ID. A restored queue opens paused if no queue is active.
4. Check the restored song count and play a few tracks offline before removing any copies. Keep your originals.

The full JSON contains the original bytes, including embedded artwork and tags, along with Loop's track information, import dates, queue, favourites, playlists, preferences and enabled history. Base64 increases audio size by about a third. Browsers may run out of temporary storage or memory for large downloads. Keep the file private. Playback and export do not send your library to a server.

**Export playlists & settings** creates a smaller file with references only. It also includes favourites and enabled history. Restore accepts earlier version 1 exports. Reconnect matching folders or import the original files to resolve references.

Full archives use a version 2 envelope with a library object and a songs array. Each song has an audioBase64 array of separately encoded chunks. Keep the generated line breaks intact so the reader can process the archive incrementally. A stopped restore keeps completed songs and can be retried. Settings and playlists merge only after reading the complete archive.

## Playback limits

Loop accepts MP3, MP4, AAC, M4A, M4B, ALAC, WAV, AIFF, FLAC, Ogg, Opus, WebM and other audio files. An MP4 or MOV needs a playable audio track. The file extension alone cannot tell you which codec is inside. Loop uses the browser decoder and also converts common integer PCM AIFF and AIFF-C files up to 128 MiB into WAV locally for playback. Original bytes stay unchanged. Protected downloads and unsupported codecs may fail. Loop does not remove DRM.

Preloading reduces gaps but cannot guarantee sample-accurate transitions. Crossfade needs simultaneous playback and Web Audio. Compression controls peaks and dynamics without measuring track loudness. If playback stops when locking the phone, try turning effects and crossfade off and reopening Loop. Check background transitions, Bluetooth controls, large downloads and restored playback on the target iPhone. Desktop tests cannot verify these behaviours.

## Keep a folder available

On iPhone, choose **Open folder → Keep offline** when Loop offers the choice. Loop copies the selected tracks into its own browser storage. The folder is no longer needed at launch. **This session only** avoids storing a second copy. To change your mind before closing the app, use **Storage & backup → Keep linked songs offline**. If folder selection is unavailable, use **Import files**.

To pick up new files, select the folder again. Tracks with the same relative path, size and last modification time are skipped. Loop asks before replacing changed offline copies. Rescans do not delete saved songs. Two folders with the same root name and paths can share identifiers. Stop an import to keep the completed songs and resume later by selecting the folder again.

In browsers with directory handles, Loop remembers the last connected folder locally. Reopening checks existing read permission without prompting. If permission expired, use **Storage & backup → Reconnect & rescan**. **Forget connection** drops the saved handle. Linked songs stay available until this session ends. A remembered link cannot guarantee offline access to cloud files.

**Save settings in folder** is optional on browsers with write access. After confirmation, Loop writes a snapshot of preferences, playlists, favourites and enabled history to `Loop/settings.json` inside the connected folder. Use **Restore JSON** to apply that snapshot. This file contains private song references. It cannot grant access to your folder. On iPhone, **Export playlists & settings** lets you save a similar file manually in Files.

## Browse a large library

Tap **+** in Library to add music. Open **Songs** and tap the sort label to choose title, artist, album, genre, date added or file size. Tap the arrow beside it to reverse the order. The same preference applies to artist and genre song lists and Favourites. Search accepts words across several fields and ignores case and accents.

Albums use disc and track numbers when available. Choose **Refresh metadata** to read those tags and file sizes for older imports. Recently Added stays newest first. Saved playlists retain their custom order. Changing a list never reorders a playing queue.

## Missing covers

Loop checks older imports in the background when you reopen the updated app. Keep it open while the first pass finishes. You can continue listening. Loop stores a separate display copy of each supported cover and leaves the original music unchanged.

If a song has no readable picture, Loop can reuse one from another locally available song with the same named album and artist. To rescan manually, open **Settings → Storage & backup → Refresh metadata**. Reconnect session-only files first.

Loop reads embedded pictures up to 16 MiB. It does not fetch image links or use thumbnails generated separately by Files. An image shown in another app may still be unavailable if the file has no supported embedded art.
