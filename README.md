# Loop

Play music from Files on your iPhone. Loop stores a copy in your browser so you can listen offline without an account.

**[Open Loop](https://rahul2999.github.io/loop/)** · [Design](docs/design.md) · [iPhone test plan](docs/feature-roadmap.md) · [Changes](CHANGELOG.md)

## Try the preview on iPhone

1. Open Loop in Safari. Tap Share → Add to Home Screen. Enable Open as Web App if offered.
2. Launch Loop from the new icon while online. Import a few short MP3 files from Files. Wait for the import count.
3. Open **Songs** and tap the first song. Tap the mini-player title to expand it. The heart saves a favourite. The three dots on a song let you create a playlist.
4. Lock the phone before the song ends. Check whether the next track starts. Try your AirPods controls and check the Lock Screen.
5. Switch to airplane mode, close Loop and reopen it from the icon. Try a track again.

## What to expect

This early build reads common MP3 ID3v2.3 and v2.4 tags and embedded JPEG or PNG artwork. Other playable files may appear under their filename. Playback depends on the browser codec. If playback is blocked, tap Play again. For a missing offline launch, reconnect and reload before trying again.

Background transitions, remote controls and Dynamic Island presentation need real-device testing. iOS controls the system interface. [Report a result](https://github.com/rahul2999/loop/issues) with your iOS version, launch mode, file format and what happened. Omit private files and song names.

## Storage and privacy

Import copies files without uploading them or modifying originals. Keep backups. Clearing website data or storage eviction can erase the collection. Import in the Home Screen app because a Safari tab may have separate storage. Loop has no folder monitoring or individual track deletion in this preview.

GitHub Pages serves the static assets. Browser storage is shared by origin, so other code hosted on the same origin could access it. Use a dedicated HTTPS origin for isolation.

## Run locally

```sh
git clone https://github.com/rahul2999/loop.git
cd loop
python3 -m http.server 8000 --bind 127.0.0.1
```

Visit [localhost](http://localhost:8000/). No package installation or build is required. Use HTTPS for device testing. Bump the cache version in `sw.js` when changing cached files and close existing tabs to activate the update.

[Contributing](CONTRIBUTING.md) · [MIT licence](LICENSE)
