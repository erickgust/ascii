import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "vite-plus/test";
import { openZip } from "./zipFrames";

const entries = async (blob: Blob) =>
  Object.entries(unzipSync(new Uint8Array(await blob.arrayBuffer()))).map(([name, data]) => [
    name,
    strFromU8(data),
  ]);

test("zipped frames unzip to the same text in order", async () => {
  const frames = Array.from({ length: 20 }, (_, i) => [`frame_${i}.txt`, `█▓ ${i}\n`.repeat(500)]);
  const zip = openZip();
  for (const [name, text] of frames) zip.add(name, text);
  const blob = zip.finish();
  expect(blob.type).toBe("application/zip");
  expect(await entries(blob)).toEqual(frames);
});

test("an empty archive is still readable", async () => {
  expect(await entries(openZip().finish())).toEqual([]);
});
