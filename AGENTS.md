# pi-roam-stuff

Ben's plugins for Pi Roam, in one repository. [README.md](README.md) says how to install, check, add and release one.

- `plugins/<name>` is one self-contained plugin. A plugin never imports another plugin's files; the root's tests may.
- The root holds what serves all of them: `biome.json`, `package-lock.json`, the scripts and `test/`. Don't give a plugin
  its own copy of those. Something only one plugin needs stays in that plugin.
- The Projects plugin (`benv.projects`) lives in [pi-roam-projects](https://github.com/benvinegar/pi-roam-projects), a public
  repository. Change it there. Its history up to the move is in this one too, under `plugins/projects`.
- Plugin ids (`benv.<name>`) are what Pi stores data and settings under. Never change one.
- Node must be 26.15.1 or newer. Pi's own works: `~/Library/Application Support/Pi/runtime/<id>/node/bin`. With an older
  Node the page tests hang.
- Before you commit: `npm run format`, `npm run check`, and `npm test`, or for a change to one plugin
  `npm test -w plugins/<name>` and `npm run test:repo`.
- Ben's Pi may run the plugins straight from his checkout. Work in a git worktree, not in his checkout: **Apply** takes
  every edit there, finished or not.
- Commit messages start with the plugin: `look 0.2.2: …`, `dashboards: …`.
