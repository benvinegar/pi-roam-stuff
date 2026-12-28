# Changelog

## [Unreleased]

- The conversation shows where work goes to a thread and which thread a reply comes from: a line with the thread's name,
  which opens it. Pointing at it shows the thread's steps and state.
- Threads started or given more work together are one line, whose card lists them all with their state. Only the line of a
  thread's report has a curve, down to the reply it led to.
- A line above the composer names the threads that work now, on a chip of its own that the conversation scrolls under.
- Threads can give their steps and tick them off, with the note they write already.
- A thread starts on a ticked machine given by its name too, not only by its id.
- **Changed:** the ticks in Machines count from the start. A new project's threads run only on its own machine, the one
  shown ticked, until you tick others. Before, they could start on any machine until you changed a tick. Projects with
  ticks you set stay as they are, and threads that run elsewhere already go on.
- Agents can't move a thread to a machine that isn't ticked either, nor can a thread move itself there. One that already
  runs on such a machine goes on.
- **Add to Projects**, in the ⋯ of a project you removed from the list, puts it back with everything in it.
- Pi's **New** lists call it Project with threads, apart from Pi's own Project, and make one only in a session.
- An artifact is no longer New once a custom view showed it.
- A thread's picture that isn't there says so by its name, in place of an empty box.
- A session is one project: a second can't be made in it. One that has two already uses the first everywhere, where
  agents used the last and so missed its instructions, memory and ticks. Nothing is deleted.
- A project made with Pi's **New here** in a session is under Projects at once.
- The only ticked machine says why it can't be unticked: threads need at least one.
- On a phone, the dot of a project that needs you no longer touches its name.

## [0.7.0]

- The panel beside the conversation is called Project, as it holds more than the threads.
- The machines threads run on have their own tab, Machines, beside Threads and Context. The gear keeps the other settings.
- Custom views: **+** after the tabs adds a tab that shows one artifact, whole. Pin one yourself or ask Pi to make it.
- Context and Machines show everything again: Instructions, Memory, the place to pin and each machine's settings are open,
  and only a long text is cut, with **Show more**.
- A tall picture's thumbnail shows its top, not its middle, which on a phone's screenshot was often empty.

## [0.6.0]

- A quieter Context: Instructions and Memory are a line each until opened, and pinned files show once.
- The project's settings moved behind a gear, with one line per machine.

## [0.5.1]

- The ways to begin a project show in the empty conversation instead of under the composer.

## [0.5.0]

- Choose which machines threads run on, and have their builds and tests run in Boxery VMs there. Threads show the machine
  they run on.
- Threads make their own worktree, on any machine, from a folder or a GitHub address.
- Files and pictures made on any machine show in the project.

## [0.4.0]

- Threads follow up on the pull requests they open: failed checks, conflicts and reviews wake them. Switch it off in
  Context.
- Projects have a shared memory that agents and people add to.
- Threads that change code get a git worktree and branch of their own.

## [0.3.0]

- Threads are grouped by what they need: Ready for review, Waiting on you, Working, On hold, Idle. Groups fold.
- Threads show their pull requests with live state and checks, their files and pictures, and a dot for new activity.
- Artifacts show as previews.
- New projects suggest ways to begin, and the empty Threads list says what will show there.

## [0.2.0]

- Context lists the project's files and artifacts, with picture thumbnails, search and sorting. Add files by upload, drop
  or from the machine, and pin what threads should read first.
- Agents add files they make to the project.
- The goal is now called Instructions and saves as you type.
- The Threads tab counts the threads that need you.

## [0.1.0]

- Projects in the sidebar, the Threads panel, and instructions for a project's orchestrator and threads.
- An orchestrator never waits for a thread, so your messages reach it while threads run.
