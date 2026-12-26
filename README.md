# Loop

A music player for people who keep their own files. Loop is designed for iPhone, with offline playback, a searchable library and three tabs.

**Design stage.** There is no installable build yet. The first milestone is testing continuous playback on a locked iPhone.

[Pure design](docs/design.md) · [Roadmap](docs/feature-roadmap.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## How it will work

1. Add the web app to the Home Screen and open it there.
2. Choose **Import music** and select files. Loop will keep local copies. Keep the originals as a backup.
3. Pick a song. Browse your collection while the mini-player stays in reach.

The design excludes accounts, music uploads, analytics and remote artwork lookups. A static host serves the app. Each listener supplies their own music.

## Repository

Read the Markdown directly on GitHub or clone with `git clone https://github.com/rahul2999/loop.git`. No dependencies are needed to review the design.

[MIT licence](LICENSE) for the project. Listeners retain their own rights in imported media.
