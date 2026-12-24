import { expect, test } from "vite-plus/test";
import { asciiSvg } from "./asciiSvg";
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

const rowsOf = (svg: string) => svg.split("\n").filter((line) => line.startsWith("<text"));

test("single ink escapes everything XML forbids in text", () => {
  const svg = asciiSvg(result(["<&", "]]>"], null), "#ffffff", "#000000", "data:font");
  expect(rowsOf(svg)).toEqual([
    '<text x="0" y="9.26">&lt;&amp;</text>',
    '<text x="0" y="21.26">]]&gt;</text>',
  ]);
  expect(svg).toContain(' fill="#ffffff">');
  expect(svg).toContain("url(data:font)");
});

test("letters keep their column width and repeated spaces", () => {
  const svg = asciiSvg(result(["a  b"], null), "#ffffff", "#000000", "data:font");
  expect(svg).toContain("text{white-space:pre;text-rendering:geometricPrecision;");
});

test("each color run starts at its own column", () => {
  const svg = asciiSvg(
    result(
      ["  <a b", "      "],
      [
        ["blue", "blue", "red", "red", "red", "lime"],
        ["red", "red", "red", "red", "red", "red"],
      ],
    ),
    null,
    "#000000",
    "data:font",
  );
  expect(rowsOf(svg)).toEqual([
    '<text x="0" y="9.26"><tspan x="14.4" fill="red">&lt;a </tspan><tspan x="36" fill="lime">b</tspan></text>',
    '<text x="0" y="21.26"></text>',
  ]);
});

test("the picture is as large as the PNG canvas", () => {
  const svg = asciiSvg(result(["abcdefghij", "abcdefghij"], null), "#ffffff", "#000000", "");
  expect(svg).toContain('width="72" height="24" viewBox="0 0 72 24"');
});

test("taller lines keep each row centered", () => {
  const out = { ...result(["a", "b"], null), lineHeight: 16 };
  const svg = asciiSvg(out, "#ffffff", "#000000", "");
  expect(rowsOf(svg)).toEqual(['<text x="0" y="11.26">a</text>', '<text x="0" y="27.26">b</text>']);
  expect(svg).toContain('height="32"');
});
