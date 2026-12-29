# Dashboards

Dashboards in the sidebar of [Pi Roam](https://pi.dev). A dashboard shows one artifact large, a widget, a document or a
board, with a panel of tabs beside it: the chat with the agent that makes and changes it, terminals, files and more.

![A dashboard with numbers, a chart and two lists, and a chat beside it](docs/images/dashboards-listening-light.png)

_A dashboard beside the chat with the agent that made it._

![Another dashboard in dark, with a document open beside it](docs/images/dashboards-support-dark.png)

_Documents, files and terminals open as tabs beside the chat._

<img src="docs/images/dashboards-sidebar.png" alt="Dashboards listed above Projects in the sidebar" width="295">

_Dashboards have their own section in the sidebar._

## What it adds

- **Dashboards in the sidebar.** A section above your projects and sessions, by name. **+** makes one and opens it. A
  row's ⋯ is the sidebar's own: **Rename**, **Archive** and **Delete…**.
- **A dashboard's page.** Say in the chat what you want to see. The agent makes it, shows it and gives the dashboard a
  name. Ask for a change and it updates in place.
- **A panel of tabs** beside it. Chat is the first and can't be closed. **+** adds what Pi Roam and your plugins offer for a
  session: terminals, files, changes, and the session's own documents, widgets and boards. Drag a tab to reorder or split,
  drag the divider to resize. What you open from the chat, or the agent opens for you, becomes a tab there. Your tabs are
  kept per dashboard on this device. The last button beside the dashboard's name hides the panel and brings it back.
- **Show something else** puts any widget, document or board you can see on the dashboard. It stays where it lives.
- **On a phone** the dashboard and its tabs share one strip. A desktop window too narrow for both shows one at a time.

## For agents

`benv__dashboards__dashboard__show({ artifact })` puts an artifact of the session on its dashboard. It exists only in a
dashboard's session, whose agents are also told what the dashboard shows.

## Good to know

- A dashboard is a session holding a dashboard thing. **Open as a session** shows that session as usual. With this plugin off,
  dashboards are ordinary sessions and nothing is lost.
- Search and the Inbox open that session, not the dashboard. Its row in the sidebar leads back.
- The list is yours: someone else in your Pi doesn't see your dashboards under Dashboards.
- An artifact picked from another session stays there. The dashboard's agent may need access to change it.
- The sidebar has no way for a plugin to leave a row out of its tree, so a dashboard's second row is hidden with a style
  rule on Pi Roam's own markers. If a later version changes them, dashboards show twice until this is updated.

- Pi Roam draws a plugin's page inside a margin and offers no way out of it, so a dashboard lays itself over the page's
  main area (`fill-main.ts`). It finds that area by its `<main>` element and measures it. Without one, the margin is back.
- With the **Cards look** plugin, use its 0.2.1 or later: before that it draws a card round the dashboard's own two.

### How the panel differs from a session's own

The tabs, drags, splits and dividers are Pi Roam's own tab layout, and each tab's content is Pi Roam's or its plugin's.
Pi Roam doesn't let a plugin place its whole side panel with the chat as one tab among others, so these parts are this
plugin's, in `panel.tsx` and `panel-rules.ts`:

- The **+** menu on a desktop, and where a new tab goes: always beside the chat, never in a split.
- Which tabs are open is separate from the session's own screen, and not in the address: Back leaves the dashboard, and a
  copied link opens it with the tabs of whoever opens it.
- There is no tab for the session's settings. They are in the ⋯ of its sidebar row, which opens the session.

## Develop

See the [repository's README](../../README.md#develop). `DASHBOARDS_SHOTS=<folder> npm test` keeps a screenshot of each
step of the end-to-end test. `DASHBOARDS_BESIDE=<folder>` loads another plugin with it, such as a copy of
[Projects](https://github.com/benvinegar/pi-roam-projects) without its `node_modules`.
