import { Zip, ZipDeflate, strToU8 } from "fflate";

export interface ZipWriter {
  add: (name: string, text: string) => void;
  finish: () => Blob;
}

export function openZip(): ZipWriter {
  const chunks: BlobPart[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    chunks.push(new Uint8Array(chunk));
  });
  return {
    add: (name, text) => {
      const entry = new ZipDeflate(name);
      zip.add(entry);
      entry.push(strToU8(text), true);
    },
    finish: () => {
      zip.end();
      return new Blob(chunks, { type: "application/zip" });
    },
  };
}
