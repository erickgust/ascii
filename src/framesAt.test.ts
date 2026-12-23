import { afterEach, expect, test, vi } from "vite-plus/test";
import { framesAt } from "./framesAt";

const seek = (t: number) => Promise.resolve(`seek ${t}`);

async function* decodeUntil(times: number[], failAt: number) {
  for (const t of times) {
    if (t === failAt) throw new Error("decode failed");
    yield await Promise.resolve(`decode ${t}`);
  }
}

const collect = async (failAt: number) => {
  const out: string[] = [];
  for await (const f of framesAt([1, 2, 3], (t) => decodeUntil(t, failAt), seek)) out.push(f);
  return out;
};

afterEach(() => {
  vi.restoreAllMocks();
});

test("uses decoded frames when decoding works", async () => {
  expect(await collect(-1)).toEqual(["decode 1", "decode 2", "decode 3"]);
});

test("seeks every frame when decoding cannot start", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(await collect(1)).toEqual(["seek 1", "seek 2", "seek 3"]);
});

test("seeks only the remaining frames when decoding fails midway", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(await collect(3)).toEqual(["decode 1", "decode 2", "seek 3"]);
});

test("a consumer error closes the decoder and does not fall back to seeking", async () => {
  const closed = vi.fn();
  const seekSpy = vi.fn(seek);
  async function* decode(times: number[]) {
    try {
      for (const t of times) yield await Promise.resolve(`decode ${t}`);
    } finally {
      closed();
    }
  }
  const consume = async () => {
    for await (const _ of framesAt([1, 2], decode, seekSpy)) throw new Error("cancelled");
  };
  await expect(consume()).rejects.toThrow("cancelled");
  expect(closed).toHaveBeenCalledOnce();
  expect(seekSpy).not.toHaveBeenCalled();
});
