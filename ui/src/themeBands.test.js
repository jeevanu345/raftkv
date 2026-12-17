import { test } from "node:test";
import assert from "node:assert/strict";
import { bandKeyframes } from "./themeBands.js";

const points = frame => frame.clipPath.slice(8, -1).split(", ").map(pair => pair.split(" ").map(parseFloat));

test("bands start closed at the click and end covering the screen", () => {
	const { frames, duration } = bandKeyframes(200, 800, 1000, 900);
	assert.ok(duration > 460 && duration < 900);
	const first = points(frames[0]), last = points(frames.at(-1));
	assert.ok(first.every(([x]) => x === 20), "every edge starts at the click's x");
	const xs = last.map(([x]) => x);
	assert.equal(Math.min(...xs), 0);
	assert.equal(Math.max(...xs), 100);
});

test("every frame has the same number of points, so the polygon can be interpolated", () => {
	const { frames } = bandKeyframes(500, 10, 1000, 900);
	assert.ok(new Set(frames.map(frame => points(frame).length)).size === 1);
	assert.equal(frames[0].offset, 0);
	assert.equal(frames.at(-1).offset, 1);
});

test("the band under the click opens first", () => {
	const { frames } = bandKeyframes(500, 850, 1000, 900);
	const mid = points(frames[Math.floor(frames.length / 4)]);
	const width = band => mid[band * 2][0] - mid[mid.length - 1 - band * 2][0];
	assert.ok(width(8) > width(0), "bottom band is wider than the top band early on");
});
