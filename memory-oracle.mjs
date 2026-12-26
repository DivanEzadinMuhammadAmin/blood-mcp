// Interactive stdio driver for the original @modelcontextprotocol/server-memory.
//
// Piped stdin (write everything, close) makes the Node server drop responses to
// async tool calls: it closes the transport on stdin end before an async
// handler's response is written. This driver keeps stdin open and sends one
// JSON-RPC line at a time, forwarding the server's stdout verbatim, so the
// recorded output is complete and deterministic. Every invocation gets a fresh
// temporary MEMORY_FILE_PATH so graph state never leaks between runs.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const server = path.join(here, "original", "dist", "index.js");
const input = fs.readFileSync(0, "utf8");
const lines = input.split("\n");
if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
for (let i = 0; i < lines.length; i++) {
  if (lines[i].endsWith("\r")) lines[i] = lines[i].slice(0, -1);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcp-memory-oracle-"));
const memPath = path.join(dir, "memory.jsonl");

const child = spawn(process.execPath, [server], {
  env: { ...process.env, MEMORY_FILE_PATH: memPath },
  stdio: ["pipe", "pipe", "pipe"],
});

const out = [];
let buffer = "";
let waiter = null;
let closed = false;

child.stdout.setEncoding("utf8");
child.stdout.on("data", (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, nl);
    buffer = buffer.slice(nl + 1);
    if (waiter) {
      const resolve = waiter;
      waiter = null;
      resolve(line);
    } else {
      out.push(line);
    }
  }
});
child.stderr.on("data", () => {});
child.stdin.on("error", () => {});
const exited = new Promise((resolve) => {
  child.on("close", (code) => {
    closed = true;
    resolve(code);
  });
});

function nextLine(ms) {
  if (out.length > 0) return Promise.resolve(out.shift());
  if (closed) return Promise.resolve(null);
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      if (waiter === finish) waiter = null;
      finish(null);
    }, ms);
    waiter = finish;
  });
}

function expectsNoReply(line) {
  try {
    const msg = JSON.parse(line);
    return (
      msg !== null &&
      typeof msg === "object" &&
      !Array.isArray(msg) &&
      !Object.prototype.hasOwnProperty.call(msg, "id") &&
      typeof msg.method === "string"
    );
  } catch {
    return false;
  }
}

for (const line of lines) {
  if (closed) break;
  child.stdin.write(line + "\n");
  const replyMax = expectsNoReply(line) ? 40 : 1500;
  const first = await nextLine(replyMax);
  if (first !== null) {
    process.stdout.write(first + "\n");
    // Drain any additional lines the same request produced (e.g. notifications).
    for (;;) {
      const extra = await nextLine(12);
      if (extra === null) break;
      process.stdout.write(extra + "\n");
    }
  }
}

if (!closed) {
  try {
    child.stdin.end();
  } catch {}
  const code = await Promise.race([
    exited,
    new Promise((resolve) => setTimeout(() => resolve("timeout"), 4000)),
  ]);
  if (code === "timeout") {
    try {
      child.kill();
    } catch {}
    await exited;
  }
}
// Anything still buffered after the child closed.
for (;;) {
  const rest = await nextLine(1);
  if (rest === null) break;
  process.stdout.write(rest + "\n");
}
try {
  fs.rmSync(dir, { recursive: true, force: true });
} catch {}
process.exit(0);
