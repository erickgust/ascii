export interface ColorRun {
  x: number;
  text: string;
  color: string;
}

export const SEPARATE_GLYPHS = "font-variant-ligatures:none;font-feature-settings:'ccmp' 0";

export function escapeMarkup(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
}

export function colorRuns(chars: string[], colors: string[]): ColorRun[] {
  const runs: ColorRun[] = [];
  let run: ColorRun | undefined;
  chars.forEach((char, x) => {
    if (!run || (char !== " " && colors[x] !== run.color)) {
      run = { x, text: "", color: char === " " ? "" : colors[x] };
      runs.push(run);
    }
    run.text += char;
  });
  return runs;
}
