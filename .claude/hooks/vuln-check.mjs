// PreToolUse hook: runs `npm audit` before every git commit / git push that
// Claude makes. High or critical = blocked (exit 2, reason goes back to
// Claude). Moderate or low = allowed, with a warning. If npm can't be
// reached the check can't run, so it warns rather than blocking.
//
// Wired up in .claude/settings.json here and in the folder above (Claude
// Code can be opened from either). Only covers commits made through Claude
// Code, not ones typed in a separate terminal.

import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// git, any global options (-C path, -c key=value, --no-pager), then commit/push.
// Not `git stash push` or `git commit-tree`.
const COMMIT_OR_PUSH =
  /\bgit(?:\.exe)?(?:\s+-[cC]\s+(?:"[^"]*"|'[^']*'|\S+)|\s+--?[\w-]+(?:=\S+)?)*\s+(?:commit|push)(?![\w-])/;

const say = (message) => console.log(JSON.stringify({ systemMessage: message }));

let command = "";
try {
  command = JSON.parse(readFileSync(0, "utf8")).tool_input?.command ?? "";
} catch {
  process.exit(0);
}
if (!COMMIT_OR_PUSH.test(command)) process.exit(0);

// The app folder: two up from .claude/hooks, wherever Claude was started.
const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

let output;
try {
  output = execSync("npm audit --json", { cwd: appDir, encoding: "utf8", timeout: 45000, stdio: ["ignore", "pipe", "ignore"] });
} catch (error) {
  // npm audit exits 1 when it finds something; the report is still on stdout.
  output = error.stdout ?? "";
}

let report;
try {
  report = JSON.parse(output);
} catch {
  report = {};
}
const counts = report.metadata?.vulnerabilities;
if (!counts) {
  say("⚠️ Vulnerability check couldn't run (npm not reachable?). Carrying on without it.");
  process.exit(0);
}

const summary = ["critical", "high", "moderate", "low"]
  .filter((level) => counts[level] > 0)
  .map((level) => `${counts[level]} ${level}`)
  .join(", ");

if (counts.critical + counts.high > 0) {
  const packages = Object.values(report.vulnerabilities ?? {})
    .filter((v) => v.severity === "critical" || v.severity === "high")
    .map((v) => `  - ${v.name} (${v.severity})`)
    .join("\n");
  console.error(
    `🚫 Blocked by .claude/hooks/vuln-check.mjs: npm audit found ${summary}.\n${packages}\n` +
      "Tell the user, fix it (try `npm audit fix`, never --force without asking), run `npm run verify`, then commit again."
  );
  process.exit(2);
}

say(summary ? `⚠️ Vulnerability check: ${summary}. Not blocking; run npm audit for details.` : "✅ Vulnerability check: 0 found.");
