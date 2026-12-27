# Pi looks

Three looks for Pi Roam, one stylesheet each, tried on Pi Roam 1.12.0. None is installed.

- `directions/calm.css`: the same layout with fainter lines, a darker sidebar and tab row, rounder corners, slightly warm greys.
- `directions/cards.css`: panes as rounded sheets on a tinted background, tabs as pills.
- `directions/ink.css`: a deep blue frame around a plain page.

To make one a plugin, copy the set-up of `pi-roam-fonts` and import the stylesheet in `web.tsx`.
They set no fonts, so they work beside that plugin.

Colours and corners are Pi's design tokens. The rules on `data-*` markers rely on names Pi doesn't document:
after an update of Pi, look at the sidebar, the tabs and the panes first.
