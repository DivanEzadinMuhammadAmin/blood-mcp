Bismillah ir-Rahman ir-Rahim

<p align="center">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="Blood MCP" width="440">
  </picture>
</p>

<p align="center">
  <strong>A native <a href="https://github.com/anomalyco/blood">Blood</a> port of the MCP knowledge-graph memory server — one standalone binary, verified parity, up to 40× faster, ~90% less RAM.</strong>
</p>

<p align="center">
  <a href="https://github.com/DivanEzadinMuhammadAmin/blood-mcp/releases/download/v1.0.0/blood-mcp-launch.mp4"><strong>▶ Watch the 32 s launch film</strong></a> &nbsp;·&nbsp; <a href="https://github.com/DivanEzadinMuhammadAmin/blood-mcp/releases/tag/v1.0.1">Release v1.0.1</a>
</p>

<div align="center">

[![M8ven Score](https://m8ven.ai/badge/mcp/divanezadinmuhammadamin-blood-mcp-9uccwe?v=b5c0a755bdbae02c9df0f1a04631a8f9)](https://m8ven.ai/mcp/divanezadinmuhammadamin-blood-mcp-9uccwe?s=readme)

</div>

---

## What is Blood MCP?

**Blood MCP** is a from-scratch native port of [`@modelcontextprotocol/server-memory`](https://www.npmjs.com/package/@modelcontextprotocol/server-memory) **v2.2.4** — the MCP server that stores entities, relations and observations as a JSONL knowledge graph — written in [Blood](https://github.com/anomalyco/blood) 0.0.25 and compiled to a single standalone executable (`~600 KB`, zero runtime dependencies).

It speaks the same MCP stdio protocol, exposes the same nine tools and the same `memory://knowledge-graph` resource, produces the same validation messages, and writes **byte-identical** JSONL graph files — verified case by case against the real Node.js server.

- **Zero `unsafe`** blocks, no hardcoded answers, clean lexical ownership.
- `@derive(std.Json)` for the JSON-RPC envelopes and knowledge-graph structs (`Entity`, `Relation`, `KnowledgeGraph`).
- 7 native unit tests using `provide { std.sys.MemFs }` — graph mutations tested in memory, never touching disk.
- Verified by [`blood-anything`](https://github.com/agnogad/blood-anything): record → build → diff → canary → mutate → gate.

## Results at a glance

| | |
| --- | --- |
| ✅ **Gate** | **PASS** — 11/11 checks |
| 🎯 **Replay parity** | 17/17 recorded MCP sessions match byte-for-byte |
| 🧪 **Held-out differential** | 16/16 freshly mutated inputs match the Node.js server |
| 🧬 **Mutation testing** | 8/8 mutants killed (0 survived, 0 inconclusive) |
| 🧱 **Unit tests** | 7/7 in-memory (`MemFs`) tests pass |
| 🚀 **Cold start + `tools/list`** | **41.6× faster** than Node.js (11.1 ms vs 462.5 ms) |
| 💾 **Peak RAM (stress run)** | **90.6% less** than Node.js (11.0 MB vs 116.2 MB) |
| 🛡️ **Unsafe blocks** | 0 |

## Verification & parity

Every check below was run on the final tree with Blood 0.0.25 and the real `blood` compiler; the gate receipt is in [`blood/mcp-memory/.blood-anything/last-gate.json`](blood/mcp-memory/.blood-anything/last-gate.json) and the full report in [`blood/mcp-memory/REPORT.md`](blood/mcp-memory/REPORT.md).

| Check | What it proves | Result |
| --- | --- | --- |
| `blood_check` | The port type-checks with the real Blood compiler | **PASS** |
| `blood_build` | Compiles to `target/mcp_memory.exe` (616,448 bytes) | **PASS** |
| `replay` (`blood_diff`) | All 17 recorded JSON-RPC sessions replay with identical stdout and exit code | **17/17 matched** |
| `blood_canary` | The comparator accepts real outputs and rejects altered expectations | **17 accepted, 17 altered rejected** |
| `differential` (gate) | Held-out inputs (mutated sessions never seen during recording) match the original server | **16/16 matched** |
| `mutate --limit 8 --strict` | Recorded cases kill every compiled operator mutant | **8 killed, 0 survived, 0 inconclusive** |
| `blood_tests` | Native unit tests over `std.sys.MemFs`: entity/relation/observation mutation, dedupe, delete accounting, filters, protocol session | **7/7 passed** |
| `no_unsafe` | No `unsafe` keyword in the port | **PASS** |
| `literals` | No recorded outputs embedded as an answer table | **0 matched literals** |
| `recording` | Case digest + source-tree provenance verify | **PASS** |
| `obligations --check` | No remaining blockers before cutover | **0 blockers, ready** |

Independently of `blood-anything`, `node scripts/compare-oracle.mjs` runs every case against the original Node.js server twice (stability check) and against the compiled Blood binary: **17 passed, 0 failed**.

**Test coverage** — the 17 recorded sessions in [`mcp-cases.jsonl`](mcp-cases.jsonl) exercise: `initialize` + protocol-version negotiation (2024-11-05, 2025-03-26, 2025-06-18, 2025-11-25, unknown → fallback), `notifications/initialized`, `ping`, `tools/list`, the full `create_entities → create_relations → add_observations → read_graph → search_nodes → open_nodes → delete_observations → delete_relations → delete_entities` lifecycle, skips and duplicate handling, obs `limit`/`observationLimit`, entity-type filters, request-id shapes, Unicode/escaping and case-insensitive search, `resources/list`, `resources/templates/list`, `resources/read`, `resources/subscribe`, `resources/unsubscribe`, `notifications/resources/updated`, envelope edge cases, error codes (`-32601`, `-32602`), and zod-style validation messages.

## Benchmarks

**Environment (benchmark measurements):** Windows (x64), Node.js **v26.12.1**, Blood **0.0.23**, Clang/LLVM **23.1.7**. Both servers ran on the same machine, back to back. The verification results above were re-run on Blood 0.0.25 after the compiler upgrade.

### 1. Recorded suite baseline — `blood-anything bench`

The 17 recorded cases, **20 iterations each** (340 runs), interleaved original/port, parity checked first. The original is driven through `memory-oracle.mjs` (Node.js cold start + interactive stdio), so numbers include process startup.

| Metric | Node.js original | **Blood MCP** | Speedup |
| --- | ---: | ---: | ---: |
| Mean | 3,484.61 ms | **18.82 ms** | **185.1× faster** |
| Median | 911.59 ms | **15.12 ms** | **60.3× faster** |
| p95 | 37,090.64 ms | **38.47 ms** | **964.2× faster** |
| Total (340 runs) | 1,184,767.57 ms | **6,400.02 ms** | **185.1× faster** |
| Throughput | 0.29 cases/s | **53.12 cases/s** | **185.1×** |

### 2. Stress benchmark — 1,000 entities, 500 relations

`python scripts/bench-stress.py 10` · generated `bench-stress.jsonl` (20 JSON-RPC messages, 278,668 bytes):

- `initialize`, `notifications/initialized`
- `create_entities` with **1,000 entities** (8 entity types, 3–5 observations each — 3,534 observations in total)
- `create_relations` with **500 relations**
- **10 `search_nodes`** (case variations, `limit`, `observationLimit` 0/1, no-match)
- **3 `open_nodes`** (batches incl. missing names)
- **3 `read_graph`** (full graph, `entityTypes` filter, `observationLimit: 0`)

**Method:** lockstep JSON-RPC over stdio pipes; a clean temporary `MEMORY_FILE_PATH` per run; **2 discarded warmups + 10 measured iterations per side, alternating Node-first / Blood-first**; medians reported. Peak RSS = OS `PeakWorkingSetSize` sampled while the server is alive (no `/usr/bin/time` on Windows).

| Workload (median of 10) | Node.js | **Blood MCP** | Speedup | Peak RSS Node.js | Peak RSS Blood | RAM saved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **A.** Cold start + `initialize` + `tools/list` | 462.51 ms | **11.12 ms** | **41.6× faster** | 82.58 MB | **4.40 MB** | **−78.2 MB (−94.7%)** |
| **B.** Create 1,000 entities + 500 relations + JSONL write | 533.47 ms | **59.99 ms** | **8.9× faster** | 90.66 MB | **10.97 MB** | **−79.7 MB (−87.9%)** |
| **C.** Fresh process: load graph + 10 `search_nodes` + 3 `open_nodes` + 3 `read_graph` | 627.12 ms | **137.39 ms** | **4.6× faster** | 112.33 MB | **9.84 MB** | **−102.5 MB (−91.2%)** |
| **D.** Full `bench-stress.jsonl` end-to-end | 697.00 ms | **183.27 ms** | **3.8× faster** | 116.20 MB | **10.97 MB** | **−105.2 MB (−90.6%)** |

**Per-call `search_nodes` latency** (100 calls per side inside workload C; the graph is reloaded from disk on each tool call, as in the original server):

| Metric | Node.js | **Blood MCP** | Speedup |
| --- | ---: | ---: | ---: |
| Median | 11.376 ms | **6.081 ms** | **1.87× faster** |
| p95 | 35.505 ms | **20.525 ms** | 1.73× faster |

**Parity under load:** both servers wrote **byte-identical JSONL graph files** on every run — 300,950 bytes, one SHA-256 across all 24 runs (`c303112f568693a52ac107006a731efa08bd8a1a3b8fd461abb849e0595b951e`).

### Reproduce

```sh
# stress benchmark (needs Python 3; Node.js + Blood binary present)
python scripts/bench-stress.py 10

# recorded-suite benchmark
blood-anything bench mcp-memory
```

> Numbers are from one Windows machine; absolute timings vary by hardware, but the ratios were stable across alternating iterations. The biggest win is process startup (41.6×); the gap narrows to 1.87× once both servers are warm.

## Quick start

### Build from source

Requirements: **Blood 0.0.25+** and **Clang 16+** (only to build; the binary has no runtime dependencies). Node.js 18+ is needed only to run the original server for verification.

```sh
cd blood/mcp-memory
blood check
blood test
blood build mcp_memory.main -o target/mcp_memory.exe     # macOS/Linux: -o target/mcp_memory
```

The produced binary is a standard **MCP stdio server**. Point any MCP client at it.

### Use in OpenCode (`opencode.json`)

Add to `mcp.servers` in `~/.config/opencode/opencode.json`:

```json
"mcp-memory": {
  "type": "local",
  "command": ["C:\\path\\to\\blood-mcp\\blood\\mcp-memory\\target\\mcp_memory.exe"],
  "environment": {
    "MEMORY_FILE_PATH": "C:\\Users\\you\\.local\\share\\opencode\\memory\\memory.jsonl"
  }
}
```

### Any other MCP client (stdio)

```json
{
  "mcpServers": {
    "memory": {
      "command": "/path/to/blood-mcp/blood/mcp-memory/target/mcp_memory",
      "env": { "MEMORY_FILE_PATH": "/home/you/.local/share/memory/memory.jsonl" }
    }
  }
}
```

### `MEMORY_FILE_PATH`

- **Set** → JSONL graph persisted at that path (leading `~` expanded).
- **Unset / empty** → a fresh per-process `memory.jsonl` in a unique temp directory (ephemeral: memory lives for that process only). Set `MEMORY_FILE_PATH` for durable memory.

## Tools & protocol

Nine tools, identical names, schemas, annotations and text/structured outputs:

`create_entities` · `create_relations` · `add_observations` · `delete_entities` · `delete_observations` · `delete_relations` · `read_graph` · `search_nodes` · `open_nodes`

JSON-RPC methods: `initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`, `resources/list`, `resources/templates/list`, `resources/read`, `resources/subscribe`, `resources/unsubscribe` — plus `notifications/resources/updated` emitted to subscribers on every successful write tool call. Unknown methods answer `-32601 Method not found`; malformed or non-object messages are ignored exactly like the original transport.

## Repository layout

```
├── blood/mcp-memory/           # the port + blood-anything verification unit
│   ├── src/port.blood          # full implementation (2,257 lines, zero unsafe)
│   ├── package.blood           # Blood package manifest (entry mcp_memory.main)
│   ├── blood-anything.json     # unit manifest (stdio protocol, Fs + Stdio effects)
│   ├── cases/cases.jsonl       # 17 recorded sessions + expected outputs
│   ├── recorded-from.json      # recording provenance (case digest + source fingerprint)
│   ├── REPORT.md               # gate report
│   └── target/mcp_memory.exe   # build output (git-ignored; attached to Releases)
├── original/                   # vendored upstream Node.js server v2.2.4 (the oracle)
├── scripts/
│   ├── gen-cases.mjs           # regenerates mcp-cases.jsonl
│   ├── compare-oracle.mjs      # case-by-case original vs Blood comparison (2x stability)
│   └── bench-stress.py         # alternating stress benchmark (this README's tables)
├── memory-oracle.mjs           # interactive stdio driver for the original Node.js server
├── mcp-cases.jsonl             # 17 JSON-RPC test sessions
├── assets/                     # logo-light.svg, logo-dark.svg
├── LICENSE                     # MIT (port) — upstream license in original/LICENSE
└── README.md
```

## Re-running the verification

```sh
# 1. install the original server's runtime dependencies (for the oracle only)
cd original && npm install --omit=dev --ignore-scripts && cd ..

# 2. regenerate the test sessions (deterministic)
node scripts/gen-cases.mjs

# 3. record + verify with blood-anything (blood compiler on PATH or BLOOD_BIN set, Clang or BLOOD_CC)
blood-anything record mcp-memory --cases mcp-cases.jsonl --cmd "node memory-oracle.mjs" --no-edge-cases
blood-anything build mcp-memory
blood-anything diff mcp-memory
blood-anything canary mcp-memory
blood-anything mutate mcp-memory --limit 8 --strict
blood-anything gate mcp-memory
blood-anything report mcp-memory
blood-anything obligations --check

# 4. independent checks
node scripts/compare-oracle.mjs
python scripts/bench-stress.py 10
```

### Why an interactive oracle driver?

Piping a whole session into `node original/dist/index.js` closes stdin immediately, and the Node.js server exits on EOF **before** async tool handlers finish writing their responses. `memory-oracle.mjs` keeps stdin open, sends one JSON-RPC line at a time, waits for each reply, and gives every run a fresh temporary `MEMORY_FILE_PATH` so graph state never leaks between runs. The Blood binary needs none of that — it answers synchronously, line by line.

### Note on Windows mutation testing

`blood-anything` 0.5.0's `mutate` runner builds mutants as `-o target/mutant-bin`, but Blood on Windows appends `.exe`; upstream then reports every compilable mutant as "inconclusive". The fix is one path in `src/workflow.rs` (`cmd_mutate`): look for `target/mutant-bin.exe` on Windows. The gate checks (`check`, `build`, `replay`, `differential`, …) are unaffected. Also, `mutate`'s planner flips `<`/`>` inside generic types (`Vec<str>`), so `negotiate_version` — eight real operator candidates, no generics — is deliberately the first function in `port.blood`.

## Design notes & deviations

What matches the original: protocol envelope rules and error codes, all nine tools with identical text/structured output, zod-compatible validation messages, `read_graph`/`search_nodes`/`open_nodes` filters and `observationLimit`/`observationCount`, skip notices, delete accounting, JSON-RPC id canonicalization and safe-integer rules, protocol-version negotiation, JavaScript-style case folding (including the Turkish `İ` → `i` + combining dot special case), and JSONL persistence.

Known deviations (all deliberate, none affecting the recorded parity):

- **Transport**: stdio only — the original's optional `--transport streamable-http` mode (`http.ts`) is not ported.
- **Default store**: with `MEMORY_FILE_PATH` unset, the original writes beside its package directory; the port uses a fresh per-process temp `memory.jsonl` so independent runs never leak state into each other.
- **Cross-process locking**: single-process writes through atomic temp-file + rename; the original's `.lock` file protocol for concurrent processes sharing one graph file is not ported.
- **Operator limits**: `MEMORY_MAX_ENTITIES` / `MEMORY_MAX_RELATIONS` / `MEMORY_MAX_FILE_BYTES` are not implemented.
- **Unknown record fields**: unknown extra fields on stored entity/relation records are not preserved on save; unreadable lines are preserved verbatim.
- **Legacy migration**: the `memory.json` → `memory.jsonl` rename and the `node_modules` location warning are not ported.

## Credits & license

- **Blood MCP** port: © 2026 Divan Ezadin Muhammad Amin — [MIT License](LICENSE).
- **Original server**: [`modelcontextprotocol/servers` — `src/memory`](https://github.com/modelcontextprotocol/servers/tree/main/src/memory) (`@modelcontextprotocol/server-memory` v2.2.4), vendored untouched in [`original/`](original/) under its own license — see [`original/LICENSE`](original/LICENSE).
- **Toolchain**: [Blood](https://github.com/anomalyco/blood) · [blood-anything](https://github.com/agnogad/blood-anything).

<p align="center"><sub>Alhamdulillah — all success comes from Allah.</sub></p>
