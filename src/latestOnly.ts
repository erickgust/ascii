type Run = () => Promise<void>;

export function latestOnly(): (run: Run) => void {
  let next: Run | undefined;
  let running = false;

  const drain = async () => {
    running = true;
    while (next) {
      const run = next;
      next = undefined;
      await run().catch(console.error);
    }
    running = false;
  };

  return (run) => {
    next = run;
    if (!running) void drain();
  };
}
