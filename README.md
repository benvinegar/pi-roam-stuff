# pi-roam-stuff

Plugins for [Pi Roam](https://pi.dev).

| Plugin | What it does |
| --- | --- |
| [Dashboards](plugins/dashboards) | Dashboards in the sidebar: one artifact large, with the agent that makes and changes it beside it |
| [Projects](plugins/projects) | Projects with an orchestrator that splits work into threads, listed in a panel beside the chat |

## Install

On Pi's Plugins page choose **Add plugin** and enter:

```text
git:github.com/benvinegar/pi-roam-stuff
```

This installs every plugin here. You can switch each one off on the same page.

## Develop

You need Node 26.15.1 or newer, and Chrome for the end-to-end tests.

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

Add `-w plugins/projects` to `npm run check` or `npm test` to run one plugin only. To try changes in your own Pi, add
this folder as a plugin source and press **Apply** after each edit.

### Add a plugin

Each folder in `plugins/` is one plugin and one npm package, with its own `plugin.json`, `package.json`, README and
changelog. Copy the `package.json` of an existing plugin, then change its name, description and `repository.directory`.
Run `npm install --ignore-scripts` and add the plugin to the table above.

### Publish a plugin

Nothing here is on npm yet. To release one plugin, set the same version in its `package.json` and `plugin.json`, add it
to its changelog, and run `npm publish -w plugins/<name>`.
