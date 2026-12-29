# pi-roam-stuff

Plugins for [Pi Roam](https://pi.dev).

| Plugin | What it does |
| --- | --- |
| [Dashboards](plugins/dashboards) | Dashboards in the sidebar: one artifact large, with the agent that makes and changes it beside it |
| [Cards look](plugins/look) | Panes as rounded sheets on a tinted background, with pill tabs and soft shadows |
| [System fonts](plugins/fonts) | Pi's pages in the Mac's own fonts: the system font, and SF Mono for code |
| [Projects](https://github.com/benvinegar/pi-roam-projects) | Projects with an orchestrator that splits work into threads, listed in a panel beside the chat. In its own repository, installed separately |

## Install

On Pi's Plugins page choose **Add plugin** and enter:

```text
git:github.com/benvinegar/pi-roam-stuff
```

This installs every plugin in `plugins/`. You can switch each one off on the same page. Pi installs a repository whole, so
to have only one plugin, turn the others off.

[Projects](https://github.com/benvinegar/pi-roam-projects) has its own repository. Add it the same way:

```text
git:github.com/benvinegar/pi-roam-projects
```

## Develop

You need Node 26.15.1 or newer, and Chrome for the end-to-end tests.

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

`npm run check` and `npm test` cover the whole repository: `test/` at the root checks that every plugin is set up alike
and loads all of them together in one Pi, then each plugin's own checks and tests run.

- One plugin only: `npm run check -w plugins/dashboards`, `npm test -w plugins/dashboards`.
- The root's tests only: `npm run test:repo`. A plugin that is just a stylesheet has no others.
- With Projects beside them: `PROJECTS_FOLDER=<checkout of pi-roam-projects> npm run test:repo`. Worth it after a change to
  Dashboards or Cards look, which are drawn next to it.

To try changes in your own Pi, add this folder as a plugin source and press **Apply** after each edit.

### Add a plugin

Each folder in `plugins/` is one plugin and one npm package, with its own `plugin.json`, `package.json`, README, changelog
and license. Pi, npm and the checks find it there by themselves.

1. Copy the plugin nearest to yours: `plugins/fonts` for a stylesheet, `plugins/dashboards` for one with code.
2. In `plugin.json` and `package.json`, change the names (`benv.<folder>` and `@benvinegar/pi-roam-<folder>`), title,
   description and `repository.directory`, and start at version 0.1.0. Write its README and changelog anew.
3. Add it to the table above and run `npm install --ignore-scripts`.
4. Run `npm run check` and `npm run test:repo`, which say what is still missing.

### Publish a plugin

Each plugin has its own version. To release one:

1. Set the same version in its `package.json` and `plugin.json`, and add it to its changelog.
2. Run `npm install --ignore-scripts`, `npm run check` and `npm test`.
3. Commit as `<name> <version>: <what changed>` and push to `main`. Pi's **Check for updates** finds it there.

Nothing here is on npm yet. `npm publish -w plugins/<name>` would put one plugin there.
