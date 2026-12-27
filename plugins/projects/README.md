# Projects

Projects with an orchestrator, for [Pi Roam](https://pi.dev). A project is one long-running session. You talk to its
orchestrator, which splits the work into threads. The threads are the session's subagents.

## What it adds

- **Projects in the sidebar.** A section above your sessions, the newest activity first. An amber dot means a question
  is waiting for you. **+** makes a project with a name and a folder. A row's ⋯ has **Remove from Projects**, which
  only takes it off this list.
- **The Threads panel**, beside the orchestrator's conversation. It opens by itself the first time you see a project on
  a device; later it is in the **+** menu after the tabs. It lists:
  - **Artifacts**: the documents, widgets and boards made in the session, as small previews.
  - **Threads**, grouped as Ready for review, Waiting on you, Failed, Working, On hold (waiting for another thread or
    something outside), Idle and Resolved. A blue dot means something new since you last opened it. Press a thread to
    read it and reply in it. **Resolve** puts it away, and Reopen brings it back.
  - Under a thread, **what it made**: pull requests with their state and checks, files, and small pictures.
- **Ways to begin**, under a new project's empty chat. Each puts a first message in the composer for you to change.
- **Context**, the panel's other tab:
  - **Instructions** the orchestrator and all threads follow.
  - **Memory**, which the orchestrator and all threads read and add to: decisions, requirements, pitfalls. You can edit
    it too.
  - **Where threads run**: the machines threads may start on, each with a folder and, if you like, Boxery VMs for builds
    and tests. With none ticked, threads run where the project does. With some ticked, starting one anywhere else is
    refused. A thread on another machine shows that machine in the list.
  - **Follow up on pull requests**, on at first (below).
  - **Pinned** files and artifacts, which they are told to read first. Drag a row or a file from your computer there, or
    press a row's pin.
  - **All files**: the project's folder, artifacts, files agents added, and what you add with **+** or by dropping it.
    A folder Pi made for the project lists its files; any other folder, such as a repository, is one row.
- **Threads that follow up on their pull requests.** Every two minutes Pi looks at the open pull requests that threads
  opened with `gh pr create`. When checks fail, the branch conflicts, or someone who can write to the repository reviews
  or comments, the thread that opened it is told and goes on working.
- **A worktree per thread.** A thread that changes code makes a branch and folder of its own under `~/.pi-projects` on
  its machine, cloning the repository there first if needed, so threads never write over each other.
- **Instructions for the agents.** The orchestrator is told to give work to threads and stay free to talk, and calls
  that would make it wait for a thread are refused. Threads are
  told to keep their line in the list current and to ask you when only you can decide.

To turn an existing session into a project, open **Threads** from its **+** menu and choose **Make it a project**.

## For agents

`benv__projects__project__note({ line, status?, pull_request? })` sets the line the calling thread shows in the list, and
`benv__projects__project__add_files({ paths })` puts files into Context. `remember` and `edit_memory` change the shared memory;
`make_worktree` and `remove_worktree` give a thread a branch and folder of its own. They exist only in a project's session.

## Good to know

- Threads share their session's worker and budget.
- Pull requests are found when a thread runs `gh pr create`, or named by the thread. Their state is read with the GitHub
  CLI (`gh`) signed in on the machine Pi runs on, at most once a minute while the panel is open. Without `gh`, only the
  number shows.
- Failed checks and conflicts of one pull request wake its thread at most five times. Comments by the pull request's
  author, by bots and by people who can't write to the repository never do: anyone may write on a public repository, and
  a thread has your machine's tools. To steer a thread yourself, write to it in Pi.
- On another machine run a thread's commands, files and VMs. The agent itself is part of Pi and stays where Pi runs, so
  Pi has to keep running. It is light: the model runs elsewhere.
- Threads are told to use a Boxery VM, not forced to. Boxery and `gh` must be set up on that machine.
- Pull requests are followed only while Pi is running.
- Adding a file doesn't copy it. Removing it from the project leaves the file where it is.
- An artifact shows when it was created: Pi doesn't say when one was last edited.
- This is separate from Pi's own projects, which are folders that sessions start in.
- The sidebar has no way for a plugin to leave a row out of its tree, so a listed project's second row is hidden with a
  style rule on Pi Roam's own markers. If a later version changes them, projects show twice until this is updated.

## Develop

See the [repository's README](../../README.md#develop). `PROJECTS_SHOTS=<folder> npm test` keeps a screenshot of each
step of the end-to-end test.
