# Cards look

Shows Pi's panes as rounded sheets on a tinted background, with pill tabs and soft shadows, in light and dark.
Its text is softer than Pi's own, and your messages have a blue tint. With several panes open, the one with the keyboard
has a blue tab.

| Pi's own look | Cards |
| --- | --- |
| ![A document beside the chat in Pi's own look](docs/images/look-before-light.png) | ![The same session with Cards](docs/images/look-split-light.png) |

_The same session without and with Cards._

![The session with Cards in dark](docs/images/look-split-dark.png)

_Cards in dark._

| Light | Dark |
| --- | --- |
| ![Settings with Cards, light](docs/images/look-settings-light.png) | ![Settings with Cards, dark](docs/images/look-settings-dark.png) |

_Settings is one card beside the sidebar._

The look is `directions/cards.css`; its spacing is set by the variables at the top (`--cards-space-1` to `-4` and
what uses them), its softer colours by the block after them. After an edit, press **Apply** on Pi's Plugins page.
To get Pi's own look back, turn off **Cards look** on the Plugins page. It sets no fonts.

If your device asks for more contrast, Cards keeps stronger colours. `test/contrast.test.ts` holds the softer ones to at
least 7:1 for text and 4.5:1 for small text, in light and dark.

`directions/calm.css` and `directions/ink.css` are two other looks, not loaded. To use one, import it in `web.tsx`
in place of `cards.css`.

## After an update of Pi

Colours and corners are Pi's design tokens. The rules on `data-*` markers rely on names Pi doesn't document
(tried on Pi Roam 1.12.0): look at the sidebar, the tabs, the panes and the settings page first.

## Develop

See the [repository's README](../../README.md#develop).
