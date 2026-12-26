import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = path.join(root, "blood", "mcp-memory", "target", "mcp_memory.exe");
const cases = fs.readFileSync(path.join(root, "mcp-cases.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const only = process.argv[2];
const env = { ...process.env };
delete env.MEMORY_FILE_PATH;

function runOracle(input) {
  const r = spawnSync(process.execPath, [path.join(root, "memory-oracle.mjs")], { cwd: root, input, encoding: "utf8", timeout: 60000, env });
  return { out: r.stdout, code: r.status };
}
function runPort(input) {
  const r = spawnSync(exe, [], { cwd: root, input, encoding: "utf8", timeout: 60000, env });
  return { out: r.stdout, code: r.status };
}
function firstDiff(a, b) {
  const al = a.split("\n"), bl = b.split("\n");
  const n = Math.max(al.length, bl.length);
  for (let i = 0; i < n; i++) {
    if (al[i] !== bl[i]) {
      const x = al[i] ?? "", y = bl[i] ?? "";
      let c = 0;
      while (c < x.length && c < y.length && x[c] === y[c]) c++;
      return { line: i + 1, col: c + 1, oracle: x.slice(Math.max(0, c - 60), c + 140), port: y.slice(Math.max(0, c - 60), c + 140) };
    }
  }
  return null;
}
let pass = 0, fail = 0;
for (const c of cases) {
  if (only && c.id !== only) continue;
  const o1 = runOracle(c.input);
  const o2 = runOracle(c.input);
  if (o1.out !== o2.out || o1.code !== o2.code) {
    console.log(`UNSTABLE ${c.id}: oracle runs differ (code ${o1.code} vs ${o2.code})`);
    const d = firstDiff(o1.out, o2.out);
    if (d) console.log(`   line ${d.line} col ${d.col}\n   run1: ${JSON.stringify(d.oracle)}\n   run2: ${JSON.stringify(d.port)}`);
    fail++;
    continue;
  }
  const p = runPort(c.input);
  const d = firstDiff(o1.out, p.out);
  if (!d && o1.code === p.code) {
    pass++;
    console.log(`PASS ${c.id} (${o1.out.split("\n").filter(Boolean).length} lines, exit ${p.code})`);
  } else {
    fail++;
    console.log(`FAIL ${c.id}: oracle exit ${o1.code}, port exit ${p.code}`);
    if (d) console.log(`   line ${d.line} col ${d.col}\n   oracle: ${JSON.stringify(d.oracle)}\n   port  : ${JSON.stringify(d.port)}`);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
