// Edge to edge, as a session's own screen: Pi Roam's coding app draws a thing's page inside a margin, under an empty title
// row, and offers a page no way to say it brings its own tabs and edges. So the element is laid over the whole main
// area instead, the page's nearest `<main>`: placed by that element's measured box, never by Pi's margins or class
// names. Outside a `<main>` it stays where it is drawn.

import { type RefObject, useLayoutEffect } from "react";

/** Lays the element at `box` over the nearest `<main>` around it and keeps it there. */
export function useFillMain(box: RefObject<HTMLElement | null>): void {
	useLayoutEffect(() => {
		const element = box.current;
		const main = element?.closest("main");
		if (element === null || main === null || main === undefined) return;
		element.style.position = "absolute";
		const place = () => {
			const to = main.getBoundingClientRect();
			const parent = element.offsetParent;
			const from = parent?.getBoundingClientRect();
			element.style.left = `${to.left - (from?.left ?? 0) - (parent?.clientLeft ?? 0) + (parent?.scrollLeft ?? 0)}px`;
			element.style.top = `${to.top - (from?.top ?? 0) - (parent?.clientTop ?? 0) + (parent?.scrollTop ?? 0)}px`;
			element.style.width = `${to.width}px`;
			element.style.height = `${to.height}px`;
		};
		// The sidebar, the title bar and the window all change the main area's size with its place.
		const observer = new ResizeObserver(place);
		observer.observe(main);
		place();
		return () => {
			observer.disconnect();
			element.removeAttribute("style");
		};
	}, [box]);
}
