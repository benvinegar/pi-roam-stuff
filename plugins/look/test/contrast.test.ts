// The look's colours stay readable: each pair of text and what it stands on, by WCAG's contrast ratio, as
// `directions/cards.css` sets them, in light and dark. Waiting, ready and failed stay apart for people who don't tell
// red from green.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";

const css = readFileSync(new URL("../directions/cards.css", import.meta.url), "utf8");
const COLOR = String.raw`oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)`;

type Rgb = readonly [number, number, number];
const SCHEMES = { light: 1, dark: 4 } as const;

/** The last value the stylesheet gives `token`, from `after` on, as linear sRGB. */
function color(token: string, scheme: keyof typeof SCHEMES, after = ""): Rgb {
	const from = css.indexOf(after);
	assert.ok(from >= 0, `${after} is gone`);
	const values = [
		...css.slice(from).matchAll(new RegExp(`${token}: light-dark\\(\\s*${COLOR},\\s*${COLOR}\\s*\\)`, "g")),
	];
	const value = after === "" ? values.at(-1) : values[0];
	assert.ok(value, `${token} has no light-dark() value`);
	const [l = 0, c = 0, h = 0] = value.slice(SCHEMES[scheme], SCHEMES[scheme] + 3).map(Number);
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const L = (l / 100 + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const M = (l / 100 - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const S = (l / 100 - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const rgb = [
		4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
		-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
		-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
	];
	const [red = 0, green = 0, blue = 0] = rgb.map((x) => Math.min(1, Math.max(0, x)));
	return [red, green, blue];
}

/** What people without green or red cones see (Machado and others, 2009), in linear sRGB. */
const COLOR_BLIND = {
	deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
	protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
};

const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function contrast(one: Rgb, other: Rgb): number {
	const [low = 0, high = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
	return (high + 0.05) / (low + 0.05);
}

const TEXT = "--semantic-color-text";
const FILL = "--semantic-color-background-fill-secondary";
const MESSAGE = "/* Your own messages have a tint";
const STRONGER = "/* Small text a step stronger";
const SIDEBAR = "html [data-coding-sidebar] {\n\t\t--semantic-color-text-secondary";
const SOFTER = "/* Softer than Pi's own colours";

for (const scheme of ["light", "dark"] as const) {
	const card = color("--semantic-color-background-canvas", scheme);
	const desk = color("--cards-desk", scheme);
	const fill = color("--semantic-color-background-fill-secondary", scheme, SOFTER);
	const message = color("--semantic-color-background-fill-secondary", scheme, MESSAGE);
	const text = color(`${TEXT}-primary`, scheme, SOFTER);
	const small = color(`${TEXT}-secondary`, scheme, SOFTER);
	const stronger = color(`${TEXT}-secondary`, scheme, STRONGER);
	const pairs: readonly (readonly [string, Rgb, Rgb, number])[] = [
		["text on a card", text, card, 7],
		["text on the desk", text, desk, 7],
		["text in your message", text, message, 7],
		["text in code", text, fill, 7],
		["small text on a card", small, card, 4.5],
		["small text in a field", small, fill, 4.5],
		["small text in a field under the mouse", small, color(`${FILL}-hover`, scheme, SOFTER), 4.5],
		["small text on an open row", stronger, color(`${FILL}-active`, scheme), 4.5],
		["small text in the sidebar", color(`${TEXT}-secondary`, scheme, SIDEBAR), desk, 4.5],
		["small text in your message", stronger, message, 4.5],
		...["link", "warning", "positive", "negative"].map(
			(name) => [name, color(`${TEXT}-${name}`, scheme, SOFTER), card, 4.5] as const,
		),
		...["string", "number"].map(
			(name) => [`${name} in code`, color(`${TEXT}-code-${name}`, scheme, SOFTER), fill, 4.5] as const,
		),
	];
	for (const [name, front, back, least] of pairs)
		it(`${name}, ${scheme}: at least ${least}:1`, () => {
			const ratio = contrast(front, back);
			assert.ok(ratio >= least, `${ratio.toFixed(2)}:1`);
		});

	it(`waiting, ready and failed stay apart without red or green, ${scheme}`, () => {
		const states = ["warning", "positive", "negative"].map((name) => color(`${TEXT}-${name}`, scheme, SOFTER));
		for (const [kind, matrix] of Object.entries(COLOR_BLIND))
			for (const [at, one] of states.entries())
				for (const other of states.slice(at + 1)) {
					const apart = distance(seen(one, matrix), seen(other, matrix));
					assert.ok(apart >= 0.08, `${kind}: ${apart.toFixed(3)}`);
				}
	});
}

function seen([r, g, b]: Rgb, m: readonly number[]): Rgb {
	const row = (at: number) => Math.max(0, (m[at] ?? 0) * r + (m[at + 1] ?? 0) * g + (m[at + 2] ?? 0) * b);
	return [row(0), row(3), row(6)];
}

/** How far apart two colours look: their distance in OKLab, where black and white are 1 apart. */
function distance(one: Rgb, other: Rgb): number {
	const [a, b] = [one, other].map(([r, g, b]) => {
		const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
		const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
		const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
		return [
			0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
			1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
			0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
		];
	}) as [number[], number[]];
	return Math.hypot(...a.map((x, at) => x - (b[at] ?? 0)));
}
