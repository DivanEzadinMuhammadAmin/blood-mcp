import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const init = (version = "2025-06-18", id = 1) => ({ jsonrpc: "2.0", id, method: "initialize", params: { protocolVersion: version, capabilities: {}, clientInfo: { name: "mcp-cases", version: "1.0" } } });
const initialized = { jsonrpc: "2.0", method: "notifications/initialized" };
const call = (id, name, args) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
const req = (id, method, params = {}) => ({ jsonrpc: "2.0", id, method, params });
const S = (m) => (typeof m === "string" ? m : JSON.stringify(m));

const cases = [];
const add = (id, msgs) => cases.push({ id, input: msgs.map(S).join("\n") + "\n" });

// 1. initialize + tools/list + ping
add("init-tools-list", [init(), initialized, req(2, "tools/list"), req(3, "ping")]);

// 2. full knowledge-graph lifecycle across all nine tools
add("graph-lifecycle", [
  init(), initialized,
  call(2, "create_entities", { entities: [
    { name: "Ada Lovelace", entityType: "person", observations: ["Wrote the first algorithm", "Daughter of Byron", "Wrote the first algorithm"] },
    { name: "Analytical Engine", entityType: "machine", observations: ["Mechanical general-purpose computer"] },
    { name: "Charles Babbage", entityType: "person", observations: ["Designed the Analytical Engine"] },
    { name: "Ada Lovelace", entityType: "person", observations: ["duplicate name in batch"] },
  ] }),
  call(3, "create_relations", { relations: [
    { from: "Ada Lovelace", to: "Analytical Engine", relationType: "wrote_programs_for" },
    { from: "Charles Babbage", to: "Analytical Engine", relationType: "designed" },
    { from: "Ada Lovelace", to: "Analytical Engine", relationType: "wrote_programs_for" },
    { from: "Ada Lovelace", to: "Charles Babbage", relationType: "admired" },
  ] }),
  call(4, "add_observations", { observations: [
    { entityName: "Ada Lovelace", contents: ["Countess of Lovelace", "Wrote the first algorithm", "Countess of Lovelace", "Pioneer of computing"] },
    { entityName: "Analytical Engine", contents: ["Never completed"] },
    { entityName: "Ada Lovelace", contents: ["Pioneer of computing", "Lived 1815-1852"] },
  ] }),
  call(5, "read_graph", {}),
  req(6, "resources/read", { uri: "memory://knowledge-graph" }),
  call(7, "search_nodes", { query: "engine" }),
  call(8, "search_nodes", { query: "COMPUTING", observationLimit: 1 }),
  call(9, "search_nodes", { query: "person", limit: 1 }),
  call(10, "open_nodes", { names: ["Ada Lovelace", "Missing Node", "Analytical Engine"] }),
  call(11, "open_nodes", { names: ["Charles Babbage"], observationLimit: 0 }),
  call(12, "read_graph", { entityTypes: ["person"] }),
  call(13, "read_graph", { observationLimit: 1 }),
  call(14, "delete_observations", { deletions: [
    { entityName: "Ada Lovelace", observations: ["Lived 1815-1852", "Nonexistent observation", "Lived 1815-1852"] },
    { entityName: "Ghost", observations: ["boo"] },
  ] }),
  call(15, "delete_observations", { deletions: [{ entityName: "Analytical Engine", observations: ["Never completed"] }] }),
  call(16, "delete_relations", { relations: [
    { from: "Ada Lovelace", to: "Charles Babbage", relationType: "admired" },
    { from: "Ada Lovelace", to: "Charles Babbage", relationType: "admired" },
    { from: "Ada Lovelace", to: "Charles Babbage", relationType: "nope" },
  ] }),
  call(17, "delete_relations", { relations: [{ from: "Charles Babbage", to: "Analytical Engine", relationType: "designed" }] }),
  call(18, "delete_entities", { entityNames: ["Analytical Engine", "Ghost", "Analytical Engine"] }),
  call(19, "delete_entities", { entityNames: ["Charles Babbage"] }),
  call(20, "read_graph", {}),
  call(21, "search_nodes", { query: "zzz-no-match" }),
  call(22, "open_nodes", { names: ["No such entity"] }),
]);

// 3. tool validation and JSON-RPC error paths
add("tool-errors", [
  init(), initialized,
  call(2, "no_such_tool", {}),
  call(3, "create_entities", {}),
  call(4, "create_entities", { entities: "nope" }),
  call(5, "create_entities", { entities: [{ name: "X", entityType: "t", observations: "not-array" }] }),
  call(6, "create_relations", { relations: [{ from: "X", to: "Y", relationType: "r" }] }),
  call(7, "add_observations", { observations: [{ entityName: "Nope", contents: ["a"] }] }),
  call(8, "read_graph", { observationLimit: -1 }),
  call(9, "read_graph", { observationLimit: 1.5 }),
  call(10, "read_graph", { entityTypes: [] }),
  call(11, "search_nodes", { query: "ok", limit: 0 }),
  call(12, "search_nodes", {}),
  call(13, "open_nodes", { names: ["x"], observationLimit: "many" }),
  call(14, "delete_entities", {}),
  call(15, "delete_observations", { deletions: [{ entityName: "x" }] }),
  call(16, "delete_relations", { relations: [{ from: "a", to: "b" }] }),
  "not json at all",
  "123",
  "[]",
  { jsonrpc: "2.0", id: 17, method: "bogus/method", params: {} },
  { jsonrpc: "2.0", id: 18, method: "tools/list" },
  { jsonrpc: "2.0", id: 19, method: "tools/call", params: { name: "read_graph" } },
  call(20, "create_entities", { entities: [] }),
  call(21, "create_relations", { relations: [] }),
  call(22, "add_observations", { observations: [] }),
  call(23, "delete_entities", { entityNames: [] }),
  call(24, "delete_observations", { deletions: [] }),
  call(25, "delete_relations", { relations: [] }),
]);

// 4. resources, subscriptions, pings, notifications
add("resources-and-notifications", [
  req(1, "resources/list"),
  req(2, "resources/templates/list"),
  req(3, "resources/subscribe", { uri: "memory://knowledge-graph" }),
  req(4, "ping"),
  init(),
  initialized,
  req(5, "resources/list"),
  req(6, "resources/templates/list"),
  req(7, "resources/read", { uri: "memory://knowledge-graph" }),
  req(8, "resources/read", { uri: "memory://other" }),
  req(9, "prompts/list"),
  req(10, "resources/subscribe", { uri: "memory://knowledge-graph" }),
  call(11, "create_entities", { entities: [{ name: "Sub", entityType: "t", observations: ["o"] }] }),
  req(12, "resources/unsubscribe", { uri: "memory://knowledge-graph" }),
  call(13, "create_entities", { entities: [{ name: "Unsub", entityType: "t", observations: ["o"] }] }),
  call(14, "read_graph", {}),
]);

// 5. unicode, escaping and case-insensitive search
const special = "quote\" back\\slash newline\n tab\t ctrl\u0001 ctrl\u001f del\u007f café 中文 🚀 u2028\u2028 end";
const names = ["Éclair", "éclair", "ÜBER", "über", "ΣΟΦΙΑ", "σοφια", "İstanbul", "istanbul"];
add("unicode-and-escaping", [
  init(), initialized,
  call(2, "create_entities", { entities: [
    { name: special, entityType: "weird \"type\"", observations: [special, "snowman ☃", "line1\nline2"] },
    { name: names[0], entityType: "Dessert", observations: ["CAFÉ \u2028 \u2029"] },
    { name: names[2], entityType: "city", observations: ["Straße"] },
    { name: names[4], entityType: "greek", observations: ["ΑΘΗΝΑ"] },
    ...names.map((n, i) => ({ name: n, entityType: "dup", observations: ["name " + i] })),
  ] }),
  call(3, "create_relations", { relations: [
    { from: special, to: names[0], relationType: "weird \"rel\" \\ \n" },
    { from: names[0], to: names[2], relationType: "links" },
  ] }),
  call(4, "search_nodes", { query: "CAFÉ" }),
  call(5, "search_nodes", { query: "café" }),
  call(6, "search_nodes", { query: "übe" }),
  call(7, "search_nodes", { query: "ÜBE" }),
  call(8, "search_nodes", { query: "σοφ" }),
  call(9, "search_nodes", { query: "ΣΟΦ" }),
  call(10, "search_nodes", { query: "i̇stan" }),
  call(11, "search_nodes", { query: "İSTAN" }),
  call(12, "search_nodes", { query: "straße" }),
  call(13, "search_nodes", { query: "STRASSE" }),
  call(14, "read_graph", {}),
  call(15, "delete_observations", { deletions: [{ entityName: special, observations: ["snowman ☃"] }] }),
  call(16, "open_nodes", { names: [special, names[0]] }),
  req(17, "resources/read", { uri: "memory://knowledge-graph" }),
]);

// 6. field-level validation matrix
add("validation-matrix", [
  init(), initialized,
  call(2, "create_entities", { entities: [{ name: 1, entityType: true, observations: [1, null] }, { name: "ok" }] }),
  call(3, "create_entities", { entities: [{ name: "a", entityType: "t", observations: ["x"] }], extra: 123 }),
  call(4, "create_entities", { entities: [{ name: "a", entityType: "t", observations: ["x"], extraField: true }] }),
  call(5, "create_relations", { relations: [{ from: 1, to: 2, relationType: 3 }] }),
  call(6, "add_observations", { observations: [{ entityName: 5, contents: "nope" }] }),
  call(7, "read_graph", { observationLimit: 9007199254740992 }),
  call(8, "read_graph", { observationLimit: 9007199254740991, entityTypes: ["t"] }),
  call(9, "read_graph", { entityTypes: "t" }),
  call(10, "read_graph", { entityTypes: [1] }),
  call(11, "search_nodes", { query: 5 }),
  call(12, "search_nodes", { query: "x".repeat(2049) }),
  call(13, "search_nodes", { query: "x".repeat(2048) }),
  call(14, "search_nodes", { query: "a", limit: 9007199254740992 }),
  call(15, "search_nodes", { query: "a", observationLimit: 1.5 }),
  call(16, "open_nodes", { names: "a" }),
  call(17, "open_nodes", { names: [1, 2] }),
  call(18, "delete_entities", { entityNames: [1] }),
  call(19, "delete_observations", { deletions: [{ entityName: "a", observations: [1] }] }),
  call(20, "delete_relations", { relations: "no" }),
  call(21, "read_graph", { observationLimit: null }),
  call(22, "read_graph", { entityTypes: null }),
  call(23, "search_nodes", { query: "a", limit: null, observationLimit: null }),
  call(24, "create_entities", { entities: [{}] }),
  call(25, "search_nodes", { query: "" }),
  call(26, "read_graph", { observationLimit: 1e2 }),
  call(27, "create_entities", {}),
  call(28, "read_graph", { observationLimit: "5" }),
]);

// 7. request id shapes
add("request-ids", [
  { jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "p", version: "1" } } },
  req("str-id", "ping"),
  req(-7, "ping"),
  req(9007199254740991, "ping"),
  req(9007199254740992, "ping"),
  req(1.0, "ping"),
  req(1e3, "ping"),
  req("", "ping"),
  req("with \"quotes\" \\ é", "ping"),
  { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "read_graph", arguments: {}, _meta: { progressToken: 1 }, extra: true } },
  { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "read_graph", arguments: { observationLimit: 5 }, extra: "x" } },
]);

// 8. subscriptions: write tools notify even on no-op, reads never notify
add("subscriptions", [
  init(), initialized,
  req(2, "resources/subscribe", { uri: "memory://other" }),
  call(3, "create_entities", { entities: [{ name: "A", entityType: "t", observations: [] }] }),
  req(4, "resources/unsubscribe", { uri: "memory://other" }),
  req(5, "resources/subscribe", { uri: "memory://knowledge-graph" }),
  call(6, "delete_entities", { entityNames: ["Missing"] }),
  call(7, "create_entities", { entities: [{ name: "A", entityType: "t", observations: [] }] }),
  call(8, "delete_observations", { deletions: [{ entityName: "A", observations: ["nope"] }] }),
  call(9, "delete_relations", { relations: [{ from: "A", to: "B", relationType: "r" }] }),
  call(10, "search_nodes", { query: "A" }),
  req(11, "resources/read", { uri: "memory://knowledge-graph" }),
  req(12, "resources/subscribe", { uri: "memory://knowledge-graph" }),
  req(13, "resources/subscribe", { uri: "memory://knowledge-graph" }),
  call(14, "delete_entities", { entityNames: ["A"] }),
]);

// 9. tool semantics: skips, duplicates, accounting, filters
add("tool-semantics", [
  init(), initialized,
  call(2, "create_entities", { entities: [
    { name: "A", entityType: "t1", observations: ["o1", "o2", "o3"] },
    { name: "B", entityType: "t2", observations: ["o1"] },
    { name: "C", entityType: "t1", observations: [] },
  ] }),
  call(3, "create_relations", { relations: [
    { from: "A", to: "B", relationType: "r1" },
    { from: "B", to: "C", relationType: "r2" },
    { from: "C", to: "Z", relationType: "r3" },
  ] }),
  call(4, "create_relations", { relations: [
    { from: "A", to: "B", relationType: "r1" },
    { from: "A", to: "B", relationType: "r1" },
    { from: "A", to: "B", relationType: "r1" },
  ] }),
  call(5, "create_entities", { entities: [{ name: "A", entityType: "t1", observations: [] }, { name: "D", entityType: "t3", observations: ["d"] }, { name: "D", entityType: "t3", observations: [] }, { name: "A", entityType: "t1", observations: [] }] }),
  call(6, "add_observations", { observations: [
    { entityName: "A", contents: ["o1", "new1", "new1", "o2"] },
    { entityName: "A", contents: ["new1", "new2"] },
    { entityName: "C", contents: [] },
  ] }),
  call(7, "search_nodes", { query: "o1", limit: 1, observationLimit: 1 }),
  call(8, "search_nodes", { query: "t1", observationLimit: 0 }),
  call(9, "read_graph", { entityTypes: ["t2", "t3"] }),
  call(10, "read_graph", { entityTypes: ["nope"] }),
  call(11, "open_nodes", { names: [] }),
  call(12, "open_nodes", { names: ["A", "A", "Z", "C"], observationLimit: 2 }),
  call(13, "delete_entities", { entityNames: ["C", "C", "Z", "Z"] }),
  call(14, "delete_entities", { entityNames: ["Z"] }),
  call(15, "delete_relations", { relations: [{ from: "A", to: "B", relationType: "r1" }, { from: "A", to: "B", relationType: "r1" }] }),
  call(16, "delete_observations", { deletions: [{ entityName: "A", observations: ["o3"] }, { entityName: "Z", observations: ["x"] }, { entityName: "Z", observations: ["y", "x"] }] }),
  call(17, "read_graph", {}),
  call(18, "delete_observations", { deletions: [{ entityName: "A", observations: ["nope"] }] }),
  call(19, "read_graph", {}),
]);

// 10-13. protocol version negotiation
add("version-2024-11-05", [init("2024-11-05"), initialized, req(2, "ping")]);
add("version-2025-03-26", [init("2025-03-26"), initialized, req(2, "ping")]);
add("version-2025-11-25", [init("2025-11-25"), initialized, req(2, "ping")]);
add("version-2026-07-28-fallback", [init("2026-07-28"), initialized, req(2, "ping")]);
add("version-unknown-fallback", [init("1999-01-01"), initialized, req(2, "ping")]);

// 14. envelope edge cases: ignored messages and request-shape errors
add("envelope-edges", [
  init(), initialized,
  "",
  "   ",
  { foo: "bar" },
  { jsonrpc: "2.0", id: 5 },
  { id: 6, method: "ping" },
  { jsonrpc: "1.0", id: 7, method: "ping" },
  { jsonrpc: "2.0", id: null, method: "ping" },
  { jsonrpc: "2.0", id: 1.5, method: "ping" },
  { jsonrpc: "2.0", id: true, method: "ping" },
  { jsonrpc: "2.0", id: {}, method: "ping" },
  { jsonrpc: "2.0", id: [1], method: "ping" },
  { jsonrpc: "2.0", id: 8, method: 123 },
  { jsonrpc: "2.0", id: 9, method: "tools/call", params: 123 },
  { jsonrpc: "2.0", id: 10, method: "tools/call", params: null },
  { jsonrpc: "2.0", id: 11, method: "tools/call", params: { name: 123 } },
  { jsonrpc: "2.0", id: 12, method: "tools/call", params: { name: "create_entities", arguments: [] } },
  { jsonrpc: "2.0", id: 13, method: "tools/call", params: { name: "read_graph", arguments: null } },
  { jsonrpc: "2.0", id: 14, method: "tools/call", params: { name: "read_graph", arguments: "x" } },
  { jsonrpc: "2.0", id: 15, method: "tools/call" },
  { jsonrpc: "2.0", id: 16, method: "tools/call", params: {} },
  { jsonrpc: "2.0", id: 17, method: "tools/call", params: { name: "" } },
  { jsonrpc: "2.0", id: 18, method: "tools/call", params: { name: null } },
  { jsonrpc: "2.0", id: 19, method: "tools/call", params: { name: "read_graph", arguments: true } },
  { jsonrpc: "2.0", id: 20, method: "tools/list", params: 123 },
  { jsonrpc: "2.0", id: 21, method: "ping", params: 123 },
  { jsonrpc: "2.0", id: 22, method: "ping", params: [] },
  { jsonrpc: "2.0", id: 23, method: "resources/list", params: 5 },
  { jsonrpc: "2.0", id: 24, method: "resources/read", params: 5 },
  { jsonrpc: "2.0", id: 25, method: "resources/read", params: { uri: 5 } },
  { jsonrpc: "2.0", id: 26, method: "resources/read", params: { uri: "" } },
  { jsonrpc: "2.0", id: 27, method: "resources/read", params: { uri: "foo" } },
  { jsonrpc: "2.0", id: 28, method: "resources/read", params: { uri: "mailto:x@y" } },
  { jsonrpc: "2.0", id: 29, method: "resources/read", params: { uri: "memory://" } },
  { jsonrpc: "2.0", id: 30, method: "resources/read", params: { uri: "memory://knowledge graph" } },
  { jsonrpc: "2.0", id: 31, method: "resources/read", params: { uri: "/knowledge-graph" } },
  { jsonrpc: "2.0", id: 32, method: "resources/read", params: { uri: "memory://knowledge-graph?x=1" } },
  { jsonrpc: "2.0", id: 33, method: "resources/read", params: { uri: "MEMORY://knowledge-graph" } },
  { jsonrpc: "2.0", id: 34, method: "resources/read" },
  { jsonrpc: "2.0", id: 35, method: "resources/subscribe", params: { uri: 5 } },
  { jsonrpc: "2.0", id: 36, method: "resources/subscribe" },
  { jsonrpc: "2.0", id: 37, method: "resources/subscribe", params: { uri: "" } },
  { jsonrpc: "2.0", id: 38, method: "resources/unsubscribe" },
  { jsonrpc: "2.0", id: 39, method: "resources/unsubscribe", params: {} },
  { jsonrpc: "2.0", id: 40, method: "notifications/initialized", params: {} },
  { jsonrpc: "2.0", id: 41, method: "logging/setLevel", params: { level: "debug" } },
  { jsonrpc: "2.0", id: 42, method: "completion/complete", params: {} },
  { jsonrpc: "2.0", id: 43, method: "prompts/list" },
  { jsonrpc: "2.0", method: "notifications/whatever", params: {} },
  "[{\"jsonrpc\":\"2.0\",\"id\":44,\"method\":\"ping\"}]",
  "{\"JSONRPC\":\"2.0\",\"ID\":1,\"METHOD\":\"INITIALIZE\",\"PARAMS\":{\"PROTOCOLVERSION\":\"2025-06-18\"}}",
  "true",
  "\"hello\"",
  "null",
  { jsonrpc: "2.0", id: 45, method: "ping", params: {} },
]);

// 15. initialize validation
add("initialize-validation", [
  { jsonrpc: "2.0", id: 1, method: "initialize" },
  { jsonrpc: "2.0", id: 2, method: "initialize", params: {} },
  { jsonrpc: "2.0", id: 3, method: "initialize", params: [] },
  { jsonrpc: "2.0", id: 4, method: "initialize", params: null },
  { jsonrpc: "2.0", id: 5, method: "initialize", params: { protocolVersion: 5 } },
  { jsonrpc: "2.0", id: 6, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: "x", clientInfo: { name: "n", version: "v" } } },
  { jsonrpc: "2.0", id: 7, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: "x" } },
  { jsonrpc: "2.0", id: 8, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: {} } },
  { jsonrpc: "2.0", id: 9, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } } },
  req(10, "ping"),
]);

// 16. nested validation shapes and duplicate keys
add("validation-shapes", [
  init(), initialized,
  call(2, "create_entities", { entities: [1, "x", null, { name: "ok", entityType: "t", observations: [] }] }),
  call(3, "create_entities", { entities: [{ name: "ok", entityType: "t", observations: null }] }),
  call(4, "create_entities", { entities: [{ name: "ok", entityType: "t", observations: {} }] }),
  call(5, "add_observations", { observations: [[]] }),
  call(6, "delete_observations", { deletions: [{ entityName: "a", observations: "x" }] }),
  call(7, "delete_relations", { relations: [null] }),
  call(8, "read_graph", { entityTypes: ["a", "b"], observationLimit: "x" }),
  call(9, "search_nodes", { query: "x".repeat(2049), limit: 0 }),
  '{"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"create_entities","arguments":{"entities":[{"name":"first","name":"second","entityType":"t","observations":[]}]}}}',
  call(11, "read_graph", { observationLimit: 0, unknown: true }),
  call(12, "search_nodes", { query: "SECOND" }),
  call(13, "read_graph", {}),
]);

fs.writeFileSync(path.join(root, "mcp-cases.jsonl"), cases.map((c) => JSON.stringify(c)).join("\n") + "\n");
console.log("cases:", cases.length, "bytes:", fs.statSync(path.join(root, "mcp-cases.jsonl")).size);
