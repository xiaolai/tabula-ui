export * from "./color-parser.js";
export * from "./static-check.js";
export * from "./dom-check.js";

export function formatReport(report: Record<string, unknown>, options?: { json?: boolean }): string;
