# Roadmap

All milestones are planned. See the [Pure specification](design.md).

## 1. Prove playback on iPhone

Build a minimal HTTPS install with a file picker, local storage and one persistent audio element. Test three short, distinct, rights-cleared recordings. Run each case in Safari and from the Home Screen. Record device model, OS version, build, mode, expected result and actual result. All cases are currently untested.

| Test | What to observe |
| --- | --- |
| Lock halfway through track one | Two automatic transitions without unlocking, gaps or duplicate playback |
| Lock Screen and Control Centre | Correct title, artwork, time, pause, resume and skip |
| Dynamic Island on compatible hardware | Record whether iOS shows the active session and updates it after a skip |
| AirPods | Play, pause, next and previous each deliver one command. Check disconnection |
| Interruptions | Check a call, a ten-minute pause and switching apps. Confirm the UI matches audible state |
| Airplane mode | Cold launch after installation, seek within an imported file and finish the queue |

If a transition fails, record the last successful event, preserve the queue and offer resume on return. Publish observed limitations with the tested versions.

## 2. Build the Pure interface

Implement the library, mini-player and expanded player first. Add playlist editing, favourites and search. Check the design at narrow widths, large type and with VoiceOver.

## 3. Prepare a public build

Exercise interrupted imports, storage exhaustion, offline restarts and upgrades. Check that only app assets cross the network. Document installation, backup, removal and tested file formats before announcing a release.
