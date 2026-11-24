/**
 * Pure configuration and helpers for the BraceExpander workbench.
 * Kept free of React / Ant Design imports so logic stays easy to reuse and test.
 */

export interface SyntaxSnippet {
  key: "syntaxRange" | "syntaxPad" | "syntaxStep" | "syntaxAlpha" | "syntaxList";
  snippet: string;
  preview: string;
}

export const SYNTAX_SNIPPETS: readonly SyntaxSnippet[] = [
  { key: "syntaxRange", snippet: "{1..10}", preview: "1, 2, …, 10" },
  { key: "syntaxPad", snippet: "{001..010}", preview: "001, 002, …, 010" },
  { key: "syntaxStep", snippet: "{1..10..2}", preview: "1, 3, 5, 7, 9" },
  { key: "syntaxAlpha", snippet: "{a..z}", preview: "a, b, …, z" },
  { key: "syntaxList", snippet: "{a,b}", preview: "a, b" },
];

export interface AssemblyPreset {
  key: "formatLines" | "formatComma" | "formatSqlIn" | "formatJsonArray";
  lineSeparator: string;
  prefix: string;
  suffix: string;
}

export const ASSEMBLY_PRESETS: readonly AssemblyPreset[] = [
  { key: "formatLines", lineSeparator: "\\n", prefix: "", suffix: "" },
  { key: "formatComma", lineSeparator: ", ", prefix: "", suffix: "" },
  { key: "formatSqlIn", lineSeparator: "', '", prefix: "('", suffix: "')" },
  { key: "formatJsonArray", lineSeparator: '", "', prefix: '["', suffix: '"]' },
];

export const matchAssemblyPreset = (lineSeparator: string, prefix: string, suffix: string): string =>
  ASSEMBLY_PRESETS.find((p) => p.lineSeparator === lineSeparator && p.prefix === prefix && p.suffix === suffix)?.key ?? "";

export interface ExampleTemplate {
  key: "examplePad" | "exampleFields" | "exampleUrls" | "exampleStep";
  template: string;
}

export const EXAMPLE_TEMPLATES: readonly ExampleTemplate[] = [
  { key: "examplePad", template: "img_{001..004}.png" },
  { key: "exampleFields", template: "f{1..3}pd_{tag,bal}" },
  { key: "exampleUrls", template: "https://cdn.example.com/v{1..2}/{zh,en}.json" },
  { key: "exampleStep", template: "room_{A..B}{101..105..2}" },
];

export const LIMIT_EXAMPLE = "f{1..4}pd_ever_od30_{tag,bal}";

/**
 * Returns true if any line has an unclosed `{` (ignoring backslash-escaped characters).
 * Used only as a non-blocking hint; bash-compatible expansion still treats unclosed `{` as literal.
 */
export const hasUnclosedBrace = (template: string): boolean => {
  for (const line of template.split(/\r?\n/)) {
    let depth = 0;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === "{") depth++;
      else if (c === "}" && depth > 0) depth--;
    }
    if (depth > 0) return true;
  }
  return false;
};
