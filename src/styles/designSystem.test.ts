import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../..");
const SOURCE_DIR = join(ROOT, "src");

/** Hosts the founder's design loads from. The demo runs with no internet, so none may be used. */
const FORBIDDEN_HOSTS = ["fonts.googleapis", "fonts.gstatic", "cdn.tailwindcss", "googleusercontent", "material-symbols"];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    const isTest = /\.test\.(ts|tsx)$/.test(name);
    return isTest ? [] : [path];
  });
}

describe("semantic colours (founder design, CORE section 8)", () => {
  const tokens = readFileSync(join(SOURCE_DIR, "styles/tokens.css"), "utf8");

  it.each([
    ["success", "#15803d"],
    ["success-soft", "#dcfce7"],
    ["warning", "#b45309"],
    ["warning-soft", "#fef3c7"],
    ["error", "#b91c1c"],
    ["error-soft", "#fee2e2"],
  ])("defines --color-%s as %s", (name, hex) => {
    expect(tokens).toContain(`--color-${name}: ${hex}`);
  });

  it("defines the mono font family used for ids, scores and the health chip", () => {
    expect(tokens).toMatch(/--font-mono:\s*"JetBrains Mono"/);
  });
});

describe("product name", () => {
  it("is Mappa AI in the page title before any script runs", () => {
    expect(readFileSync(join(ROOT, "index.html"), "utf8")).toContain("<title>Mappa AI</title>");
  });
});

describe("works with no internet", () => {
  it("loads JetBrains Mono from the installed package, not from a font service", () => {
    const stylesheet = readFileSync(join(SOURCE_DIR, "index.css"), "utf8");
    expect(stylesheet).toContain("@fontsource/jetbrains-mono/500.css");
  });

  it("has no external font, icon, CDN or image host in the app source or index.html", () => {
    const files = [join(ROOT, "index.html"), ...sourceFiles(SOURCE_DIR)];
    const offenders = files.flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return FORBIDDEN_HOSTS.filter((host) => text.includes(host)).map((host) => `${file}: ${host}`);
    });
    expect(offenders).toEqual([]);
  });
});
