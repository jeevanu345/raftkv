// The new appearance arrives as a stack of bands, like log entries replicating:
// the band under the switch fills first, outward from the switch, and its
// neighbours follow one after another up and down the screen.
const BANDS = 9;
const BAND_MS = 460;
const STAGGER_MS = 34;
const FRAMES = 48;

const ease = t => t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
const clamp01 = value => Math.min(1, Math.max(0, value));

export function bandKeyframes(originX, originY, width = innerWidth, height = innerHeight) {
	const x0 = clamp01(originX / width) * 100;
	const originBand = Math.min(BANDS - 1, Math.max(0, Math.floor(originY / height * BANDS)));
	const delays = Array.from({ length: BANDS }, (_, band) => Math.abs(band - originBand) * STAGGER_MS);
	const total = BAND_MS + Math.max(...delays);
	const frames = [];
	for (let f = 0; f <= FRAMES; f++) {
		const now = f / FRAMES * total;
		const edges = delays.map(delay => {
			const p = ease(clamp01((now - delay) / BAND_MS));
			return [x0 * (1 - p), x0 + (100 - x0) * p];
		});
		const right = edges.flatMap(([, r], band) => [`${r}% ${band / BANDS * 100}%`, `${r}% ${(band + 1) / BANDS * 100}%`]);
		const left = edges.map(([l], band) => [`${l}% ${(band + 1) / BANDS * 100}%`, `${l}% ${band / BANDS * 100}%`]).reverse().flat();
		frames.push({ clipPath: `polygon(${[...right, ...left].join(", ")})`, offset: f / FRAMES });
	}
	return { frames, duration: total };
}

