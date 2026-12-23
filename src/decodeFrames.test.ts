import { expect, test } from "vite-plus/test";
import { matchesPreviewColors } from "./decodeFrames";

test.each([
  ["avc", 360, "bt709", true],
  ["vp9", 1080, "bt709", true],
  ["avc", 720, undefined, true],
  ["avc", 718, undefined, false],
  ["vp9", 1080, undefined, false],
  ["av1", 720, undefined, false],
  ["hevc", 1080, undefined, false],
  [null, 1080, undefined, false],
])("matchesPreviewColors(%s, %i, %s) is %s", (codec, codedHeight, matrix, expected) => {
  expect(matchesPreviewColors(codec, codedHeight, matrix)).toBe(expected);
});
