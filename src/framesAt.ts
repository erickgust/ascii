export async function* framesAt<T>(
  times: number[],
  decode: (times: number[]) => AsyncIterable<T>,
  seek: (time: number) => Promise<T>,
): AsyncGenerator<T> {
  let done = 0;
  try {
    for await (const frame of decode(times)) {
      done++;
      yield frame;
    }
  } catch (e) {
    console.warn("Could not decode the video directly, seeking instead.", e);
  }
  for (const time of times.slice(done)) yield await seek(time);
}
