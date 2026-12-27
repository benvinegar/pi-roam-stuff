// A picture file's thumbnail: its bytes fetched once it comes into sight and drawn small on a canvas, so a list of big
// pictures keeps none of them. The file's icon until then, and for good when it can't be drawn.

import type { Context } from "@earendil-works/pi-roam/v1";
import { ImageIcon, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import styles from "./projects.module.css";

const PICTURES = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;

/** The biggest picture fetched for a thumbnail. */
const MAX_BYTES = 12 * 1024 * 1024;

/** The thumbnail's pixels: twice its size on the page, for sharp screens. */
const PIXELS = 72;

/** Whether `name`, of `size` bytes, gets a thumbnail. */
export function hasThumbnail(name: string, size: number): boolean {
	return PICTURES.test(name) && size > 0 && size <= MAX_BYTES;
}

/** The thumbnail; `version` changes with the file, `url` answers where its bytes are. */
export function Thumbnail({
	url,
	version,
}: {
	readonly url: (ctx: Context) => Promise<string>;
	readonly version: string;
}) {
	const box = useRef<HTMLSpanElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const [seen, setSeen] = useState(false);
	const [drawn, setDrawn] = useState(false);
	const { overlap } = useAction();
	useEffect(() => {
		if (box.current === null) return;
		const observer = new IntersectionObserver((entries) => {
			if (entries.some(({ isIntersecting }) => isIntersecting)) setSeen(true);
		});
		observer.observe(box.current);
		return () => observer.disconnect();
	}, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new version of the file is what asks for a new picture.
	useEffect(() => {
		if (!seen) return;
		const ended = new AbortController();
		void overlap(async (ctx) => {
			const answer = await fetch(await url(ctx), { signal: ended.signal });
			if (!answer.ok) return;
			const picture = await createImageBitmap(await answer.blob());
			const target = canvas.current?.getContext("2d");
			if (!ended.signal.aborted && target !== null && target !== undefined) {
				// Fills the square, cut at the longer side's ends.
				const side = Math.min(picture.width, picture.height);
				const left = (picture.width - side) / 2;
				const top = (picture.height - side) / 2;
				target.clearRect(0, 0, PIXELS, PIXELS);
				target.drawImage(picture, left, top, side, side, 0, 0, PIXELS, PIXELS);
				setDrawn(true);
			}
			picture.close();
		});
		return () => ended.abort();
	}, [seen, version, overlap]);
	return (
		<span className={styles.thumbnail} data-projects-thumbnail={drawn ? "drawn" : "waiting"} ref={box}>
			{drawn ? null : <ImageIcon />}
			<canvas aria-hidden className={styles.picture} height={PIXELS} hidden={!drawn} ref={canvas} width={PIXELS} />
		</span>
	);
}
