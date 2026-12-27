# Working on Loop

Read [the design](docs/design.md) before changing the interface. Keep playback independent of navigation. Treat imported files and metadata as untrusted. Keep listener data local and out of version control.

Keep Previous Track and Next Track as the system navigation buttons. Register `previoustrack`, `nexttrack` and absolute `seekto` scrubbing. Always clear `seekbackward` and `seekforward` because iOS can display time jumps in place of track buttons. Keep relative seeking inside Loop. Preserve this behaviour and the regression checks in `tests/media.mjs` and `tests/controller.mjs` across future changes.

Follow [the contribution guide](CONTRIBUTING.md). Distinguish device observations from planned behaviour and record untested cases.
