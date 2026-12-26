import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

class MissingWorker extends Worker {
  constructor() {
    super("data:text/plain,", { type: "module" });
  }
}

test("a converter that cannot start asks for a reload", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("Worker", MissingWorker);
  const { default: App } = await import("./App");
  const host = document.createElement("div");
  document.body.append(host);
  createRoot(host).render(<App />);
  await expect
    .element(page.getByRole("alert"), { timeout: 3000 })
    .toMatchTextContent("The converter stopped working. Reload the page");
});
