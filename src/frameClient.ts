import type { CropFractions } from "./engine/types";
import {
  type FrameReply,
  type FrameRequest,
  type Look,
  messageOf,
  type RenderedFrame,
  type StillFormat,
  type VideoControl,
  type VideoJob,
} from "./frameProtocol";

const worker = new Worker(new URL("./frameWorker.ts", import.meta.url), { type: "module" });

const crashed = new Promise<never>((_, reject) => {
  worker.addEventListener("error", () =>
    reject(new Error("The converter stopped working. Reload the page and try again.")),
  );
});

type OnUpdate = (reply: FrameReply, port: MessagePort) => void;

function call<T>(
  request: FrameRequest,
  transfer: Transferable[] = [],
  onUpdate?: OnUpdate,
): Promise<T> {
  const { port1: port, port2 } = new MessageChannel();
  const reply = new Promise<T>((resolve, reject) => {
    port.onmessage = ({ data }: MessageEvent<FrameReply>) => {
      if (data.type === "done") resolve(data.value as T);
      else if (data.type === "failed") reject(new Error(data.message));
      else onUpdate?.(data, port);
    };
  });
  worker.postMessage(request, [port2, ...transfer]);
  return Promise.race([reply, crashed]).finally(() => port.close());
}

export const engineReady = () => call<void>({ type: "ready" });

export const setSource = (source: ImageBitmap | null) =>
  call<void>({ type: "source", source }, source ? [source] : []);

export const renderFrame = (look: Look, source: ImageBitmap | null) =>
  call<RenderedFrame | null>({ type: "render", source, look }, source ? [source] : []);

export const exportStill = (format: StillFormat, crop: CropFractions) =>
  call<Blob>({ type: "still", format, crop });

export interface VideoExport {
  finished: Promise<Blob | null>;
  cancel: () => void;
}

export function startVideoExport(
  job: VideoJob,
  seek: (time: number) => Promise<ImageBitmap>,
  onProgress: (done: number) => void,
): VideoExport {
  let cancelled = false;
  let control: MessagePort | undefined;
  const send = (message: VideoControl, transfer: Transferable[] = []) =>
    control?.postMessage(message, transfer);
  const finished = call<Blob | null>({ type: "video", job }, [], (reply, port) => {
    control = port;
    if (cancelled) send({ type: "cancel" });
    if (reply.type === "progress") onProgress(reply.done);
    else if (reply.type === "seek")
      seek(reply.time).then(
        (source) => send({ type: "frame", source }, [source]),
        (e) => send({ type: "failed", message: messageOf(e) }),
      );
  });
  return {
    finished,
    cancel: () => {
      cancelled = true;
      send({ type: "cancel" });
    },
  };
}
