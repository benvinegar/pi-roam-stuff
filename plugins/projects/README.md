# Projects

Projects with an orchestrator, for [Pi Roam](https://pi.dev). A project is one long-running session. You talk to its
orchestrator, which splits the work into threads. The threads are the session's subagents.

## What it adds

- **Projects in the sidebar.** A section above your sessions, the newest activity first. An amber dot means a question
  is waiting for you. **+** makes a project with a name and a folder. A row's ⋯ has **Remove from Projects**, which
  only takes it off this list.
- **The Threads panel**, beside the orchestrator's conversation. It opens by itself the first time you see a project on
  a device; later it is in the **+** menu after the tabs. It lists:
  - **Artifacts**: the documents, widgets and boards made in the session.
  - **Threads**, grouped as Needs you, Failed, Working, Idle and Resolved. Press one to read it and reply in it.
    **Resolve** puts a thread away, and Reopen brings it back.
  - **Context**: the project's goal, which the orchestrator and all threads see, and the folder it works in.
- **Instructions for the agents.** The orchestrator is told to give work to threads and stay free to talk, and calls
  that would make it wait for a thread are refused. Threads are
  told to keep their line in the list current and to ask you when only you can decide.

To turn an existing session into a project, open **Threads** from its **+** menu and choose **Make it a project**.

## For agents

`benv__projects__project__note({ line })` sets the line the calling thread shows in the list. It exists only in a
project's session.

## Good to know

- Threads share their session's worker and budget.
- This is separate from Pi's own projects, which are folders that sessions start in.
- The sidebar has no way for a plugin to leave a row out of its tree, so a listed project's second row is hidden with a
  style rule on Pi Roam's own markers. If a later version changes them, projects show twice until this is updated.

## Develop

See the [repository's README](../../README.md#develop). `PROJECTS_SHOTS=<folder> npm test` keeps a screenshot of each
step of the end-to-end test.
