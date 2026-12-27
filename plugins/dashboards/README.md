# Dashboards

Dashboards in the sidebar of [Pi Roam](https://pi.dev). A dashboard shows one artifact large, a widget, a document or a
board, with the agent that makes and changes it in a panel beside it.

## What it adds

- **Dashboards in the sidebar.** A section above your projects and sessions, by name. **+** makes one and opens it. A
  row's ⋯ is the sidebar's own: **Rename**, **Archive** and **Delete…**.
- **A dashboard's page.** Say in the chat what you want to see. The agent makes it, shows it and gives the dashboard a
  name. Ask for a change and it updates in place. The button at the end of the top row hides the chat and brings it back.
- **Show something else** puts any widget, document or board you can see on the dashboard. It stays where it lives.
- **On a phone** or in a narrow window the artifact or the chat shows, and a button switches between them.

## For agents

`benv__dashboards__dashboard__show({ artifact })` puts an artifact of the session on its dashboard. It exists only in a
dashboard's session, whose agents are also told what the dashboard shows.

## Good to know

- A dashboard is a session holding a dashboard thing. **Open as a session** shows that session with its usual tabs:
  terminals, files, subagents. With this plugin off, dashboards are ordinary sessions and nothing is lost.
- Search and the Inbox open that session, not the dashboard. Its row in the sidebar leads back.
- The list is yours: someone else in your Pi doesn't see your dashboards under Dashboards.
- An artifact picked from another session stays there. The dashboard's agent may need access to change it.
- The sidebar has no way for a plugin to leave a row out of its tree, so a dashboard's second row is hidden with a style
  rule on Pi Roam's own markers. If a later version changes them, dashboards show twice until this is updated.

## Develop

See the [repository's README](../../README.md#develop). `DASHBOARDS_SHOTS=<folder> npm test` keeps a screenshot of each
step of the end-to-end test. `DASHBOARDS_BESIDE=<folder>` loads another plugin with it, such as a copy of Projects.
