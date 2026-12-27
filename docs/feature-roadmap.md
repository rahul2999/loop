# Roadmap

The web app is ready for another round of iPhone testing. See the [Loop specification](design.md).

## 1. Prove playback on iPhone

Follow the [installation steps](../README.md) and import a small test library. Test three short, distinct, rights-cleared recordings. Run each case in Safari and from the Home Screen. Record device model, OS version, build, mode, expected result and actual result. The current release has automated Chromium coverage. These physical device cases still need verification.

| Test | What to observe |
| --- | --- |
| Lock halfway through track one | Two automatic transitions without unlocking, gaps or duplicate playback |
| Lock Screen and Control Centre | Correct title, artwork, time, pause, resume and skip |
| Dynamic Island on compatible hardware | Record whether iOS shows the active session and updates it after a skip |
| AirPlay | Open Now Playing before a receiver is available. Check the button stays in place as a receiver appears, connect, skip a track and disconnect. Test the Control Centre fallback and check for uninterrupted local playback after cancelling. |
| AirPods | Play, pause, next and previous each deliver one command. Check disconnection |
| Interruptions | Check a call, a ten-minute pause and switching apps. Confirm the UI matches audible state |
| Other apps taking audio | Play a video with sound in another app, pause it, then use Control Centre Play. Record the selected title, resumed position and last command time in Loop |
| Airplane mode | Cold launch after installation, seek within an imported file and finish the queue |

If a transition fails, record the last successful event, preserve the queue and offer resume on return. Publish observed limitations with the tested versions.

## 2. Exercise the library and player

Open Now Playing from the mini-player, then visit Queue, Sleep, Song options, Library tools and Add music. Check that no action looks selected on entry. Tab through the controls with a keyboard and verify the focus indicator. Test cancelled and completed right swipes, a slow drag and a flick. Repeat with Reduce Motion and check that editing text and dragging a queue handle still work.

Use a copy of a small library. Check the [library tools](library.md) with large text and VoiceOver. Move a file in Files, select its folder again and reconnect the missing entry. Check that edits, pins, lyrics, custom covers and collection resume positions survive an offline restart. Compare transitions with effects disabled, gapless enabled and a crossfade enabled. Check a temporary Play Once request while shuffling.

## 3. Validate storage and updates

Exercise interrupted imports, storage exhaustion, offline restarts and upgrades. Check that only app assets cross the network. Verify a full backup, add a song and export changes. Restore both on another device and compare the tracks, queue, edits, settings and Replay totals.
