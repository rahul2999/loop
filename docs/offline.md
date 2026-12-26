# Offline listening

Open Loop online from its Home Screen icon. Check the menu for offline readiness. This checks the interface files, not the availability of cloud downloads.

- For reliable replay after closing Loop, use Import files. The database holds the selected audio locally.
- For a large collection already on the phone, use Open folder. Reselect the folder after a restart. In Files, ensure cloud items are downloaded before leaving the network.
- Export JSON after playlist changes. The backup contains references only. Keep the originals separately.

To test, enable airplane mode, close and reopen Loop and play two imported tracks. Test locked playback separately. Report the device, iOS version, source type and which step failed.

## Implementation

JavaScript modules run directly in the browser. The audio element handles decoding. The service worker caches the interface under a versioned name, while IndexedDB stores imported files. Folder references only last for the page session. When updating the app shell, change the cache version in both sw.js and src/offline.js.
