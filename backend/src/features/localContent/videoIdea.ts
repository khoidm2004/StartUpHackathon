const SECTIONS = ["Hook", "Shots", "On-screen text", "Caption", "Offer", "Call to Action", "Length"];
const TREND_LINE = /^\s*[#*]*\s*Trend[*:\s]*T(\d+)\b.*$/im;

/** The listed trend named on the "Trend: T<n>" line, or null (R7.6). */
export function chosenTrend<T>(text: string, trends: T[]): T | null {
  const n = Number(TREND_LINE.exec(text)?.[1]);
  return Number.isInteger(n) && n >= 1 && n <= trends.length ? trends[n - 1] : null;
}

export function stripTrendLine(text: string): string {
  return text.replace(TREND_LINE, "").trim();
}

/** Problems in a generated Video Idea text; [] = valid (R5.4). */
export function videoIdeaProblems(text: string, trends: unknown[]): string[] {
  const problems = SECTIONS.filter((s) => !new RegExp(`^\\s*[#*]*\\s*${s}\\b`, "im").test(text)).map(
    (s) => `missing ${s}`,
  );
  const shots = text.match(/^\s*[1-9][.)]\s/gm)?.length ?? 0;
  if (shots < 3 || shots > 5) problems.push(`shots ${shots} (need 3-5)`);
  const len = Number(/^\s*[#*]*\s*Length[*:\s]*(\d+)/im.exec(text)?.[1]);
  if (!(len >= 15 && len <= 60)) problems.push("length outside 15-60 s");
  if (!chosenTrend(text, trends)) problems.push("trend");
  return problems;
}
