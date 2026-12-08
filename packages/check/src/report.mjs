/**
 * Shared JSON and Human-Readable Reporting Formatter for @tabula-ui/check.
 */

/**
 * Format check result(s) as either JSON or a concise human summary.
 * @param {object} report
 * @param {{ json?: boolean }} [options]
 */
export function formatReport(report, options = {}) {
  if (options.json) {
    return JSON.stringify(report, null, 2);
  }

  const lines = [];
  const verdict = report.ok ? "PASS" : "FAIL";
  lines.push(`tabula-check [${report.command ?? "check"}]: ${verdict}`);

  if (report.static) {
    const s = report.static;
    lines.push(
      `  static: ${s.ok ? "PASS" : "FAIL"} ` +
        `(ts=${s.stats.tsFilesChecked}, css=${s.stats.cssFilesChecked}, ` +
        `components=${s.stats.componentsChecked}, violations=${s.violations.length})`
    );
    for (const v of s.violations) {
      const loc = v.line ? `${v.file}:${v.line}${v.column ? `:${v.column}` : ""}` : v.file;
      lines.push(`    - [${v.rule}] ${loc} — ${v.message}`);
    }
  }

  if (report.dom) {
    const d = report.dom;
    lines.push(
      `  dom: ${d.ok ? "PASS" : "FAIL"} ` +
        `(runs=${d.stats.runs}, controls=${d.stats.controlsChecked}, ` +
        `probes=${d.stats.probesExecuted}, violations=${d.violations.length})`
    );
    for (const v of d.violations) {
      const scope = [v.url, v.theme, v.viewport].filter(Boolean).join(" | ");
      lines.push(`    - [${v.rule}] (${scope}) ${v.selector ? `${v.selector}: ` : ""}${v.message}`);
    }
    if (d.snapshots?.length) {
      lines.push(`  snapshots (${d.snapshots.length}): ${d.snapshots.join(", ")}`);
    }
  } else if (report.domError) {
    lines.push(`  dom: ERROR — ${report.domError}`);
  }

  if (!report.static && !report.dom && Array.isArray(report.violations)) {
    for (const v of report.violations) {
      const loc = v.file
        ? `${v.file}${v.line ? `:${v.line}` : ""}`
        : [v.url, v.theme, v.viewport].filter(Boolean).join(" | ");
      lines.push(`  - [${v.rule}] ${loc} — ${v.message}`);
    }
  }

  return lines.join("\n");
}
