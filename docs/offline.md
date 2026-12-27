# Offline listening

Open Loop online from its Home Screen icon. Check **Settings → About Loop** for offline readiness. This checks the interface files, not the availability of cloud downloads.

- For reliable replay after closing Loop, use Import files. The database holds the selected audio locally.
- Choose **Open folder → Keep offline** to save a copy, or **This session only** to avoid extra storage. Where directory handles are supported, Loop can reconnect the last folder with permission. In Files, ensure cloud items are downloaded before leaving the network.
- Use [Storage & backup](settings.md) to export a full archive including audio or a compact reference file. Keep your originals separately.

To test, enable airplane mode, close and reopen Loop and play two imported tracks. Test locked playback separately. Include the commit shown under **Settings → About Loop**, device, iOS version, source type and the step that failed.

## Updates

The Pages build embeds the source commit and UTC commit time in the menu. It uses that same revision for module paths and the service worker cache. The running app never queries GitHub to determine its version. An update waits until existing windows have closed. The library and playlists live separately in IndexedDB.

When adding a new runtime asset, update the precache list in `sw.js` and the checks in `src/offline.js`. The build generates cache names automatically.
