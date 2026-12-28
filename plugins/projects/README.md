# Projects

Projects with an orchestrator, for [Pi Roam](https://pi.dev). A project is one long-running session. You talk to its
orchestrator, which splits the work into threads. The threads are the session's subagents.

![A project's conversation, with the Project panel beside it](docs/images/projects-panel.png)

_The conversation with the orchestrator, and the Project panel with every thread and what it made._

![A card with a thread's five steps, over the thread's line in the conversation](docs/images/projects-hover-card.png)

_Point at a thread's line to see its steps and how far it is._

![The line above the composer, naming two threads](docs/images/projects-working-line.png)

_The line above the composer names the threads at work._

| Context | A custom view |
| --- | --- |
| ![Instructions, memory, a pinned document and files](docs/images/projects-context.png) | ![A launch checklist in a tab of its own](docs/images/projects-custom-view.png) |
| _What every agent of the project reads and shares._ | _One artifact in a tab of its own._ |

## What it adds

- **Projects in the sidebar.** A section above your sessions, the newest activity first. An amber dot means a question
  is waiting for you. **+** makes a project with a name and a folder. A row's ⋯ has **Remove from Projects**, which
  only takes it off this list; **Add to Projects**, in the same menu below, puts it back.
- **The Project panel**, beside the orchestrator's conversation. It opens by itself the first time you see a project on
  a device; later it is in the **+** menu after the tabs. It lists:
  - **Artifacts**: the documents, widgets and boards made in the session, as small previews.
  - **Threads**, grouped as Ready for review, Waiting on you, Failed, Working, On hold (waiting for another thread or
    something outside), Idle and Resolved. A blue dot means something new since you last opened it. Press a thread to
    read it and reply in it. **Resolve** puts it away, and Reopen brings it back.
  - Under a thread, **what it made**: pull requests with their state and checks, files, and small pictures.
- **Threads in the conversation.** Where the orchestrator starts a thread or gives one more work, and where a thread's
  report leads to a reply, a small line names the thread. Press it to open the thread. Point at it, or reach it with the
  keyboard, for a card with the thread's steps, what it waits for and its state; on a touch screen a tap shows the card,
  with a button to open the thread. Threads that got their work together are one line, "6 threads": its card lists them
  all with how each stands now, each a press away. While threads work, a line above the composer names them.
- **Ways to begin**, in a new project's empty chat. Each puts a first message in the composer for you to change.
- **Context**, the panel's second tab:
  - **Instructions** for the orchestrator and all threads, and the **Memory** they share: decisions, requirements,
    pitfalls. You can edit both. A long one is cut until you press **Show more**.
  - **Pinned** files and artifacts, which agents are told to read first. Press a row's pin, or drag a row or a file from
    your computer: the place to drop it shows while you drag, and while nothing is pinned.
  - **Files**: the project's folder, artifacts, files agents added, and what you add with **+** or by dropping it.
    A folder Pi made for the project lists its files; any other folder, such as a repository, is one row.
- **Machines**, the third tab: the machines threads may start on, with the folder they start in and whether builds and
  tests run in Boxery VMs. Starting a thread on any other machine is refused. A thread on another machine shows it in the
  list.
- **Custom views**, tabs of your own: **+** after the tabs, then **Custom view**. Each shows one artifact, whole and live.
  **Pin artifact** picks one of the project's, **Ask Pi** starts a request for a new one in the composer. A view's ⋯
  renames it, changes its artifact or removes the view, which never deletes the artifact. Everyone in the project sees
  the same views.
- **Settings**, behind the gear: **Follow up on pull requests**, on at first (below).
- **Threads that follow up on their pull requests.** Every two minutes Pi looks at the open pull requests that threads
  opened with `gh pr create`. When checks fail, the branch conflicts, or someone who can write to the repository reviews
  or comments, the thread that opened it is told and goes on working.
- **A worktree per thread.** A thread that changes code makes a branch and folder of its own under `~/.pi-projects` on
  its machine, cloning the repository there first if needed, so threads never write over each other.
- **Instructions for the agents.** The orchestrator is told to give work to threads and stay free to talk, and calls
  that would make it wait for a thread are refused. Threads are
  told to keep their line in the list current and to ask you when only you can decide.

To turn an existing session into a project, open **Project** from its **+** menu and choose **Make it a project**.

## For agents

`benv__projects__project__note({ line?, status?, pull_request?, steps?, done? })` sets the line the calling thread shows in
the list, its steps, and how many of those are done (`{ done: 2 }` alone ticks one off). And
`benv__projects__project__add_files({ paths })` puts files into Context.
`show_artifact({ artifact })` shows an artifact in a custom view. `remember` and `edit_memory` change the shared memory;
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
- A thread's card shows only what the thread said: its steps once it gave some, else its line. A report's own words are in
  the thread; the conversation shows the thread's line and the orchestrator's reply.
- One line stands for the threads that one script starts or writes to, and comes as that script ends. Two scripts are two
  lines, as are calls outside a script: Pi draws each by itself, with no way for a plugin to join them. Two threads
  share a line with both their names on it, so they lose nothing by it; of more it says the first.
- The curve before a line means that the reply under it came from that thread's report. A line for work handed out has
  none.
- The threads' lines take the place of Pi's own cards of the subagent tools and of scripts, in projects only. Pi has no way
  to be told that this is meant, so it logs three "contributed twice" lines in the browser's console per page. A start's
  own row is hidden with a style rule on Pi's marker of a row; if that changes, an empty gap shows for each start.
- The sidebar has no way for a plugin to leave a row out of its tree, so a listed project's second row is hidden with a
  style rule on Pi Roam's own markers. If a later version changes them, projects show twice until this is updated.

## Develop

See the [repository's README](../../README.md#develop). `PROJECTS_SHOTS=<folder> npm test` keeps a screenshot of each
step of the end-to-end test.
