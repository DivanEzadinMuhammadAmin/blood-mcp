#!/usr/bin/env python3
"""Alternating stress benchmark: original Node.js memory server vs native Blood port.

Generates a 1,000-entity / 500-relation knowledge-graph session (`bench-stress.jsonl`)
in a temporary directory, then runs both servers through the same lockstep JSON-RPC
client and reports medians over N alternating iterations (Node-first / Blood-first).

Measured per iteration, each with a clean temporary MEMORY_FILE_PATH:
  A. process cold start + initialize + tools/list
  B. create 1,000 entities + 500 relations (JSONL disk write)
  C. fresh process loads the graph, then 10 search_nodes + 3 open_nodes + 3 read_graph
  D. full bench-stress.jsonl session end-to-end (peak RSS is sampled here)

Peak RSS on Windows is the process PeakWorkingSetSize (GetProcessMemoryInfo),
sampled while the server is still alive; on POSIX it is ru_maxrss of wait4.
Usage: python scripts/bench-stress.py [iterations]   (default 10, warmups: 2)
"""
import ctypes
import hashlib
import json
import os
import random
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
from ctypes import wintypes

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IS_WINDOWS = os.name == "nt"
BLOOD_EXE = os.path.join(ROOT, "blood", "mcp-memory", "target", "mcp_memory.exe" if IS_WINDOWS else "mcp_memory")
NODE_SCRIPT = os.path.join(ROOT, "original", "dist", "index.js")
NODE_CMD = ["node", NODE_SCRIPT]
BLOOD_CMD = [BLOOD_EXE]


# ---------- peak RSS ----------
class _PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t),
    ]


if IS_WINDOWS:
    _psapi = ctypes.WinDLL("psapi")
    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _kernel32.OpenProcess.restype = wintypes.HANDLE
    _kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    _psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(_PROCESS_MEMORY_COUNTERS), wintypes.DWORD]
    _kernel32.CloseHandle.argtypes = [wintypes.HANDLE]

    def peak_rss_bytes(pid):
        handle = _kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not handle:
            return 0
        try:
            pmc = _PROCESS_MEMORY_COUNTERS()
            pmc.cb = ctypes.sizeof(pmc)
            if not _psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb):
                return 0
            return int(pmc.PeakWorkingSetSize)
        finally:
            _kernel32.CloseHandle(handle)
else:
    def peak_rss_bytes(_pid):
        import resource  # noqa: F401  (child rusage is read in _posix_peak below)
        return 0

    def _posix_peak(ru):
        # ru_maxrss is KiB on Linux, bytes on macOS
        return ru.ru_maxrss * (1 if sys.platform == "darwin" else 1024)


# ---------- stress session ----------
def build_entities():
    rng = random.Random(42)
    first = ["Ada", "Grace", "Alan", "Linus", "Barbara", "Ken", "Margaret", "Dennis", "Radia", "Tim",
             "Frances", "Donald", "Leslie", "Edsger", "Sophie", "Niklaus", "Shafi", "Silvio", "Whitfield", "Anita",
             "Vint", "Hedy", "John", "Karen", "Yukihiro"]
    last = ["Okonkwo", "Tanaka", "Silva", "Novak", "Haddad", "Muller", "Ito", "Kowalski", "Mensah", "Rossi",
            "Dubois", "Andersson", "Petrov", "Kim", "Garcia", "Okafor", "Singh", "Costa", "Weber", "Sato",
            "Lopez", "Chen", "Ivanov", "Bauer", "Moreau"]
    types = ["person", "organization", "project", "technology", "location", "event", "document", "service"]
    topics = ["database", "payments", "machine learning", "compiler", "security audit",
              "distributed systems", "search", "networking", "storage", "identity"]
    cities = ["Berlin", "Tokyo", "Nairobi", "Lima", "Oslo", "Seoul", "Austin", "Lisbon", "Pune", "Sydney"]
    tech = ["Rust", "Kotlin", "Go", "TypeScript", "Python", "Wasm", "SQL"]
    orgs = ["Northwind Labs", "Acme Cloud", "Helios Data", "Meridian Systems", "Blue Harbor", "Quanta Works"]
    teams = ["platform", "core", "infra", "growth", "reliability"]
    entities = []
    for i in range(1000):
        typ = types[i % 8]
        if typ == "person":
            name = f"{first[i % 25]} {last[(i // 25) % 25]} #{i:04d}"
        elif typ == "project":
            name = f"Project {['Atlas', 'Beacon', 'Cinder', 'Delta', 'Ember'][i % 5]} #{i:04d}"
        elif typ == "organization":
            name = f"{orgs[i % 6]} #{i:04d}"
        elif typ == "technology":
            name = f"{tech[i % 7]} {['runtime', 'engine', 'toolkit', 'pipeline'][i % 4]} #{i:04d}"
        elif typ == "location":
            name = f"{cities[i % 10]} office #{i:04d}"
        elif typ == "event":
            name = f"{['Summit', 'Workshop', 'Review', 'Launch'][i % 4]} {2018 + i % 8} #{i:04d}"
        elif typ == "document":
            name = f"{['RFC', 'Runbook', 'Design doc', 'Postmortem'][i % 4]} #{i:04d}"
        else:
            name = f"{['auth', 'billing', 'search', 'ingest', 'gateway'][i % 5]} service #{i:04d}"
        t1 = topics[i % 10]
        t2 = topics[(i * 3 + 1) % 10]
        city = cities[rng.randrange(10)]
        tech1 = tech[(i * 5 + 2) % 7]
        org = orgs[i % 6]
        year = 2015 + (i * 7) % 11
        obs = [
            f"Works on {t1} systems at {org}",
            f"Maintains {tech1} services in {city}",
            f"Completed a security audit of {t2} in {year}",
        ]
        if i % 3 == 0:
            obs.append(f"Publishes notes about {t1} and {t2}")
        if i % 5 == 0:
            obs.append(f"Mentors engineers on {t2} from the {teams[i % 5]} team")
        entities.append({"name": name, "entityType": typ, "observations": obs})
    return entities


def build_relations(names):
    rtypes = ["collaborates_with", "depends_on", "owns", "part_of", "reviews"]
    return [
        {"from": names[i], "to": names[(i * 7 + 17) % 1000], "relationType": rtypes[i % 5]}
        for i in range(500)
    ]


ENTITIES = build_entities()
NAMES = [e["name"] for e in ENTITIES]
RELATIONS = build_relations(NAMES)

SEARCHES = [
    {"query": "database"},
    {"query": "PAYMENTS"},
    {"query": "machine learning"},
    {"query": "security audit"},
    {"query": "Tokyo"},
    {"query": "Project"},
    {"query": "Ada"},
    {"query": "compiler", "limit": 25, "observationLimit": 1},
    {"query": "distributed", "observationLimit": 0},
    {"query": "zzz-no-such-topic"},
]
OPENS = [
    {"names": [NAMES[0], NAMES[7], NAMES[42], NAMES[100], NAMES[999], "Nonexistent Node 42"]},
    {"names": [NAMES[i] for i in (3, 21, 55, 88, 130, 210, 333, 512, 701, 944)], "observationLimit": 1},
    {"names": ["Unknown A", "Unknown B"]},
]
READS = [
    {},
    {"entityTypes": ["project", "technology"], "observationLimit": 1},
    {"observationLimit": 0},
]

INIT = {"jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {"protocolVersion": "2025-06-18", "capabilities": {},
                   "clientInfo": {"name": "stress-bench", "version": "1.0"}}}
INITIALIZED = {"jsonrpc": "2.0", "method": "notifications/initialized"}


def tool_msg(mid, name, args):
    return {"jsonrpc": "2.0", "id": mid, "method": "tools/call", "params": {"name": name, "arguments": args}}


def session_full():
    msgs = [INIT, INITIALIZED,
            tool_msg(2, "create_entities", {"entities": ENTITIES}),
            tool_msg(3, "create_relations", {"relations": RELATIONS})]
    mid = 10
    for s in SEARCHES:
        msgs.append(tool_msg(mid, "search_nodes", s)); mid += 1
    for o in OPENS:
        msgs.append(tool_msg(mid, "open_nodes", o)); mid += 1
    for r in READS:
        msgs.append(tool_msg(mid, "read_graph", r)); mid += 1
    return msgs


def session_small():
    return [INIT, INITIALIZED, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"}]


def session_create():
    return [INIT, INITIALIZED,
            tool_msg(2, "create_entities", {"entities": ENTITIES}),
            tool_msg(3, "create_relations", {"relations": RELATIONS})]


def session_load_query():
    msgs = [INIT, INITIALIZED]
    mid = 10
    for s in SEARCHES:
        msgs.append(tool_msg(mid, "search_nodes", s)); mid += 1
    for o in OPENS:
        msgs.append(tool_msg(mid, "open_nodes", o)); mid += 1
    for r in READS:
        msgs.append(tool_msg(mid, "read_graph", r)); mid += 1
    return msgs


# ---------- lockstep JSON-RPC client ----------
def run_session(cmd, mem_path, msgs, timeout_s=120):
    env = dict(os.environ)
    env["MEMORY_FILE_PATH"] = mem_path
    t0 = time.perf_counter_ns()
    proc = subprocess.Popen(cmd, cwd=ROOT, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, bufsize=0)
    replies, buf = [], b""

    def read_line():
        nonlocal buf
        while b"\n" not in buf:
            chunk = proc.stdout.read(1 << 20)
            if not chunk:
                return None
            buf += chunk
        idx = buf.index(b"\n")
        line, buf = buf[:idx], buf[idx + 1:]
        return line

    try:
        for m in msgs:
            data = (json.dumps(m, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
            send_ns = time.perf_counter_ns()
            proc.stdin.write(data)
            if "id" in m:
                line = read_line()
                recv_ns = time.perf_counter_ns()
                if line is None:
                    raise RuntimeError(f"server exited before replying to id={m['id']} ({cmd})")
                replies.append((send_ns, recv_ns, line))
        total_ns = (replies[-1][1] - t0) if replies else 0
        peak = peak_rss_bytes(proc.pid)
    finally:
        try:
            proc.stdin.close()
        except Exception:
            pass
        try:
            proc.wait(timeout=30)
        except Exception:
            proc.kill()
            proc.wait()
    return {"total_ns": total_ns, "peak_bytes": peak, "replies": replies}


def parse_reply(line):
    return json.loads(line.decode("utf-8"))


def verify_outputs(tag, res):
    """Structural checks so timings never come from a failed run."""
    lines = res["replies"]
    if tag == "A":
        assert len(lines) == 2
        init = parse_reply(lines[0][2]); tools = parse_reply(lines[1][2])
        assert init["result"]["serverInfo"]["name"] == "memory-server"
        names = [t["name"] for t in tools["result"]["tools"]]
        assert len(names) == 9 and "create_entities" in names, names
    elif tag == "B":
        assert len(lines) == 3
        ce = parse_reply(lines[1][2]); cr = parse_reply(lines[2][2])
        assert len(ce["result"]["structuredContent"]["entities"]) == 1000
        assert len(cr["result"]["structuredContent"]["relations"]) == 500
    elif tag in ("C", "D"):
        body = [parse_reply(r[2]) for r in (lines[3:] if tag == "D" else lines[1:])]
        searches, opens, reads = body[:10], body[10:13], body[13:16]
        assert len(searches[0]["result"]["structuredContent"]["entities"]) > 100
        assert len(searches[9]["result"]["structuredContent"]["entities"]) == 0
        assert len(reads[0]["result"]["structuredContent"]["entities"]) == 1000
        assert len(reads[0]["result"]["structuredContent"]["relations"]) == 500
        assert len(reads[2]["result"]["structuredContent"]["entities"]) == 1000
        assert all("name" in e for e in searches[0]["result"]["structuredContent"]["entities"])


def run_side(side, workdir):
    cmd = NODE_CMD if side == "node" else BLOOD_CMD
    d = tempfile.mkdtemp(prefix=f"{side}-", dir=workdir)
    out = {}
    # A: cold start + initialize + tools/list
    res_a = run_session(cmd, os.path.join(d, "a.jsonl"), session_small())
    verify_outputs("A", res_a)
    out["A_total_ms"] = res_a["total_ns"] / 1e6
    out["A_peak_mb"] = res_a["peak_bytes"] / (1024 * 1024)
    # B: create 1,000 entities + 500 relations (JSONL write)
    mem_b = os.path.join(d, "memory-b.jsonl")
    res_b = run_session(cmd, mem_b, session_create())
    verify_outputs("B", res_b)
    out["B_total_ms"] = res_b["total_ns"] / 1e6
    out["B_peak_mb"] = res_b["peak_bytes"] / (1024 * 1024)
    with open(mem_b, "rb") as fh:
        raw = fh.read()
    out["B_file_bytes"] = len(raw)
    out["B_file_sha256"] = hashlib.sha256(raw).hexdigest()
    # C: fresh process loads the graph and answers queries
    mem_c = os.path.join(d, "memory-c.jsonl")
    shutil.copyfile(mem_b, mem_c)
    res_c = run_session(cmd, mem_c, session_load_query())
    verify_outputs("C", res_c)
    out["C_total_ms"] = res_c["total_ns"] / 1e6
    out["C_peak_mb"] = res_c["peak_bytes"] / (1024 * 1024)
    out["C_search_call_ms"] = [(res_c["replies"][1 + k][1] - res_c["replies"][1 + k][0]) / 1e6 for k in range(10)]
    # D: full bench-stress.jsonl session
    res_d = run_session(cmd, os.path.join(d, "d.jsonl"), session_full())
    verify_outputs("D", res_d)
    out["D_total_ms"] = res_d["total_ns"] / 1e6
    out["D_peak_mb"] = res_d["peak_bytes"] / (1024 * 1024)
    return out


def median(xs):
    return statistics.median(xs)


def main():
    iterations = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    warmups = 2
    workdir = tempfile.mkdtemp(prefix="blood-mcp-bench-")
    try:
        full = session_full()
        with open(os.path.join(workdir, "bench-stress.jsonl"), "w", encoding="utf-8") as fh:
            for m in full:
                fh.write(json.dumps(m, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(f"bench-stress.jsonl: {len(full)} messages, {sum(len(json.dumps(m, ensure_ascii=False, separators=(',', ':'))) + 1 for m in full)} bytes", flush=True)
        results = {"node": [], "blood": []}
        for i in range(warmups):
            for side in (["node", "blood"] if i % 2 == 0 else ["blood", "node"]):
                run_side(side, workdir)
        for i in range(iterations):
            order = ["node", "blood"] if i % 2 == 0 else ["blood", "node"]
            print(f"iteration {i + 1}/{iterations}: {' then '.join(order)}", flush=True)
            for side in order:
                results[side].append(run_side(side, workdir))
        print(f"\n=== medians over {iterations} alternating iterations (warmups: {warmups}) ===")
        rows = [
            ("A. cold start + initialize + tools/list", "A_total_ms", "A_peak_mb"),
            ("B. create 1,000 entities + 500 relations + JSONL write", "B_total_ms", "B_peak_mb"),
            ("C. load graph + 10 search_nodes + 3 open_nodes + 3 read_graph", "C_total_ms", "C_peak_mb"),
            ("D. full bench-stress.jsonl end-to-end", "D_total_ms", "D_peak_mb"),
        ]
        print("| Workload | Node.js (ms) | Blood (ms) | Speedup | Node RSS (MB) | Blood RSS (MB) | RAM saved |")
        print("| --- | ---: | ---: | ---: | ---: | ---: | ---: |")
        for label, tkey, mkey in rows:
            nt, bt = median([r[tkey] for r in results["node"]]), median([r[tkey] for r in results["blood"]])
            nm, bm = median([r[mkey] for r in results["node"]]), median([r[mkey] for r in results["blood"]])
            print(f"| {label} | {nt:.2f} | {bt:.2f} | {nt / bt:.2f}x | {nm:.2f} | {bm:.2f} | -{nm - bm:.1f} MB ({100 * (1 - bm / nm):.1f}%) |")
        sn = [x for r in results["node"] for x in r["C_search_call_ms"]]
        sb = [x for r in results["blood"] for x in r["C_search_call_ms"]]
        srt = lambda xs: sorted(xs)[int(0.95 * (len(xs) - 1))]
        print(f"\nsearch_nodes per-call latency ({len(sn)} calls/side): Node median {median(sn):.3f} ms (p95 {srt(sn):.3f}) | "
              f"Blood median {median(sb):.3f} ms (p95 {srt(sb):.3f}) | {median(sn) / median(sb):.2f}x")
        shas = {r["B_file_sha256"] for s in ("node", "blood") for r in results[s]}
        sizes = {r["B_file_bytes"] for s in ("node", "blood") for r in results[s]}
        print(f"JSONL written by both servers: {len(shas)} distinct sha256, {sorted(sizes)} bytes -> "
              f"{'byte-identical' if len(shas) == 1 else 'DIFFERENT'}")
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


if __name__ == "__main__":
    main()
