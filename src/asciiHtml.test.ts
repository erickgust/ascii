import { expect, test } from "vite-plus/test";
import { asciiHtml } from "./asciiHtml";
import type { AsciiResult } from "./engine/types";

function result(lines: string[], colors: string[][] | null): AsciiResult {
  return {
    chars: lines.map((line) => Array.from(line)),
    colors,
    text: lines.map((line) => line + "\n").join(""),
    cols: lines[0].length,
    rows: lines.length,
    lineHeight: 12,
  };
}

function art(html: string): string | undefined {
  return /<pre[^>]*>([^]*)<\/pre>/.exec(html)?.[1];
}

test("single ink escapes markup and colors the whole block", () => {
  const html = asciiHtml(result(["<&", "a>"], null), "#ffffff", "#000000");
  expect(art(html)).toBe("&lt;&amp;\na>\n");
  expect(html).toContain("color:#ffffff");
  expect(html).toContain("background:#000000");
});

test("neighbors with the same color share a span, including spaces between them", () => {
  const html = asciiHtml(
    result(
      [" <& a", "bb  "],
      [
        ["blue", "red", "red", "blue", "red"],
        ["red", "blue", "red", "red"],
      ],
    ),
    null,
    "#000000",
  );
  expect(art(html)).toBe(
    ' <span style="color:red">&lt;&amp; a</span>\n' +
      '<span style="color:red">b</span><span style="color:blue">b  </span>\n',
  );
});

test("line height follows the result", () => {
  const html = asciiHtml({ ...result(["a"], null), lineHeight: 16 }, "#ffffff", "#000000");
  expect(html).toContain("font:700 12px/16px ");
});
