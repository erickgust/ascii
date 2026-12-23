import { afterEach, expect, test, vi } from "vite-plus/test";
import { latestOnly } from "./latestOnly";

const settle = () => new Promise((resolve) => setTimeout(resolve));

function controlled() {
  const finish: (() => void)[] = [];
  const run = vi.fn(() => new Promise<void>((resolve) => finish.push(resolve)));
  return { run, finish };
}

afterEach(() => {
  vi.restoreAllMocks();
});

test("runs immediately when idle", () => {
  const { run } = controlled();
  latestOnly()(run);
  expect(run).toHaveBeenCalledTimes(1);
});

test("keeps only the newest call made during a run", async () => {
  const first = controlled();
  const skipped = controlled();
  const newest = controlled();
  const schedule = latestOnly();
  schedule(first.run);
  schedule(skipped.run);
  schedule(newest.run);
  expect(newest.run).not.toHaveBeenCalled();
  first.finish[0]();
  await settle();
  expect(skipped.run).not.toHaveBeenCalled();
  expect(newest.run).toHaveBeenCalledTimes(1);
});

test("keeps working after a run fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const run = vi.fn(() => Promise.reject(new Error("render failed")));
  const schedule = latestOnly();
  schedule(run);
  await settle();
  schedule(run);
  await settle();
  expect(run).toHaveBeenCalledTimes(2);
});
