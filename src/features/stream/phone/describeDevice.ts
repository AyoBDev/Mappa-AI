const PLATFORMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android phone"],
];

// Order matters: Chrome on iOS and Edge also say "Safari" or "Chrome" in the string.
const BROWSERS: [RegExp, string][] = [
  [/Edg\//, "Edge"],
  [/Firefox|FxiOS/, "Firefox"],
  [/CriOS|Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const UNKNOWN_PLATFORM = "Phone";
const UNKNOWN_BROWSER = "Browser";

function firstMatch(table: [RegExp, string][], userAgent: string, fallback: string): string {
  return table.find(([pattern]) => pattern.test(userAgent))?.[1] ?? fallback;
}

/** A short label such as "Android phone · Chrome". It leaves out the model, version and anything personal. */
export function describeDevice(userAgent: string): string {
  return `${firstMatch(PLATFORMS, userAgent, UNKNOWN_PLATFORM)} · ${firstMatch(BROWSERS, userAgent, UNKNOWN_BROWSER)}`;
}
