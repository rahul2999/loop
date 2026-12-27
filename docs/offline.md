# Offline listening

Open Loop online from its Home Screen icon. Check **Settings → About Loop** for offline readiness. This checks the interface files, not the availability of cloud downloads.

- For reliable replay after closing Loop, use Import files. The database holds the selected audio locally.
- Choose **Open folder → Keep offline** to save a copy, or **This session only** to avoid extra storage. Where directory handles are supported, Loop can reconnect the last folder with permission. In Files, ensure cloud items are downloaded before leaving the network.
- Use [Storage & backup](settings.md) to export a full archive including audio or a compact reference file. Keep your originals separately.

To test, enable airplane mode, close and reopen Loop and play two imported tracks. Test locked playback separately. Include the commit shown under **Settings → About Loop**, device, iOS version, source type and the step that failed.

## Updates

The app caches its first installation. Older installations make one automatic transition to the build with manual controls. After that, closing every window or restarting the phone keeps the selected release as long as browser storage remains available.

1. Choose **Settings → About Loop → Check for updates** while online. Loop requests a small release file with the available version and UTC timestamp.
2. Select **Not now** to keep the installed version. Check again whenever you want to upgrade.
3. Select **Install update** to download that exact version. Music keeps playing. Choose **Restart Loop** while paused or reopen later to use it. Other open windows keep running until reopened.

GitHub Pages publishes the latest build. The service worker stays independent of the release and serves the installed copy. The build lists the app files and integrity values in `release.json`. A single cache operation replaces the app only when all files download successfully. Music, artwork, playlists and preferences live separately. Clearing site data or browser eviction can remove the installation and local music.
