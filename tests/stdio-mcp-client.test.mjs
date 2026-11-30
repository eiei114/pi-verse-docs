import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const { FALLBACK_CLIENT_VERSION, McpClientError, getDefaultClientInfo, resolveClientVersion, runOneShotMcpRequest, runOneShotMcpRequests } =
  await import("../lib/stdio-mcp-client.ts");

const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const fakeServer = String.raw`
const readline = require("node:readline");
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  const message = JSON.parse(line);
  if (message.method === "initialize") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fake", version: "0.0.0" } } }));
    return;
  }
  if (message.method === "tools/list") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { tools: [{ name: "search_verse_docs", description: "Search Verse docs" }] } }));
    return;
  }
  if (message.method === "tools/call" && message.params?.name === "search_verse_docs") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: "docs=" + message.params.arguments.query }] } }));
    return;
  }
  if (message.method === "tools/call" && message.params?.name === "search_verse_api") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: "api=" + message.params.arguments.query }] } }));
    return;
  }
  if (message.id !== undefined) {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, error: { code: -32601, message: "Method not found" } }));
  }
});
`;

const splitUtf8Server = String.raw`
const readline = require("node:readline");
const rl = readline.createInterface({ input: process.stdin });
let suffix;
rl.on("line", (line) => {
  const message = JSON.parse(line);
  if (message.method === "initialize") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: {} }));
  } else if (message.method === "tools/call") {
    const result = { content: [{ type: "text", text: message.params.text }] };
    const response = Buffer.from(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }) + "\n");
    const split = response.indexOf(Buffer.from(message.params.text)) + 1;
    suffix = response.subarray(split);
    process.stdout.write(response.subarray(0, split));
  } else if (message.method === "test/ack-stdout-prefix") {
    process.stdout.write(suffix);
  }
});
`;

const noisyStderrServer = String.raw`
const readline = require("node:readline");
const rl = readline.createInterface({ input: process.stdin });
const stderrPayload = "DISCARDED_STDERR_PREFIX_" + "x".repeat(25000) + "UNIQUE_STDERR_TAIL_MARKER";
let waitingForStderrAck = false;
let pendingToolsListId;
rl.on("line", (line) => {
  const message = JSON.parse(line);
  if (message.method === "initialize") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "noisy", version: "0.0.0" } } }));
    return;
  }
  if (message.method === "tools/list") {
    pendingToolsListId = message.id;
    waitingForStderrAck = true;
    process.stderr.write(stderrPayload);
    return;
  }
  if (message.method === "test/ack-stderr" && waitingForStderrAck) {
    waitingForStderrAck = false;
    console.log(JSON.stringify({ jsonrpc: "2.0", id: pendingToolsListId, result: { tools: [{ name: "search_verse_docs" }] } }));
  }
});
`;

const malformedResponseServer = String.raw`
const readline = require("node:readline");
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const message = JSON.parse(line);
  if (message.method === "initialize") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: {}, serverInfo: { name: "malformed", version: "0.0.0" } } }));
    return;
  }
  if (message.method === "tools/list") process.stdout.write("{malformed-json}\n");
});
`;

const clientInfoEchoServer = String.raw`
const readline = require("node:readline");
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const message = JSON.parse(line);
  if (message.method === "initialize") {
    process.stderr.write("CLIENT_INFO " + JSON.stringify(message.params.clientInfo) + "\n");
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: {} }));
    return;
  }
  if (message.method === "tools/list") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { tools: [] } }));
  }
});
`;

const waitingServer = String.raw`
const readline = require("node:readline");
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const message = JSON.parse(line);
  if (message.method === "initialize") {
    console.log(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: message.params.protocolVersion, capabilities: {}, serverInfo: { name: "waiting", version: "0.0.0" } } }));
    return;
  }
  if (message.method === "tools/call") process.stderr.write("TOOLS_CALL_RECEIVED");
});
`;

test("runOneShotMcpRequest initializes, calls one method, and returns the result", async () => {
  const result = await runOneShotMcpRequest(
    { command: process.execPath, args: ["-e", fakeServer], source: "node fake server" },
    "tools/list",
    undefined,
    { timeoutMs: 2000 },
  );

  assert.deepEqual(result.response.result, { tools: [{ name: "search_verse_docs", description: "Search Verse docs" }] });
});

test("runOneShotMcpRequest reports the package manifest version as clientInfo", async () => {
  const clientInfo = { name: "pi-verse-docs", version: packageJson.version };
  const result = await runOneShotMcpRequest(
    { command: process.execPath, args: ["-e", clientInfoEchoServer], source: "clientInfo fake server" },
    "tools/list",
    undefined,
    { timeoutMs: 2000 },
  );

  const reported = parseClientInfoFromStderr(result.stderr);
  assert.deepEqual(reported, clientInfo);
  assert.equal(reported.version, packageJson.version, "clientInfo version must match package.json");
});

test("runOneShotMcpRequest still honours an explicit clientInfo override", async () => {
  const override = { name: "pi-verse-docs", version: "9.9.9-test" };
  const result = await runOneShotMcpRequest(
    { command: process.execPath, args: ["-e", clientInfoEchoServer], source: "clientInfo fake server" },
    "tools/list",
    undefined,
    { timeoutMs: 2000, clientInfo: override },
  );

  assert.deepEqual(parseClientInfoFromStderr(result.stderr), override);
});

test("getDefaultClientInfo pins the client name and reads the package version", () => {
  const info = getDefaultClientInfo();
  assert.deepEqual(info, { name: "pi-verse-docs", version: packageJson.version });
});

test("resolveClientVersion reads a version from a manifest path", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-verse-docs-"));
  try {
    const manifestPath = join(dir, "package.json");
    writeFileSync(manifestPath, JSON.stringify({ name: "pi-verse-docs", version: "1.2.3" }));
    assert.equal(resolveClientVersion(manifestPath), "1.2.3");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("resolveClientVersion falls back to a safe version when the manifest is unusable", () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-verse-docs-"));
  try {
    const missing = join(dir, "missing", "package.json");
    const malformed = join(dir, "malformed.json");
    writeFileSync(malformed, "{ not json");
    const noVersion = join(dir, "no-version.json");
    writeFileSync(noVersion, JSON.stringify({ name: "pi-verse-docs" }));
    const invalidVersion = join(dir, "invalid-version.json");
    writeFileSync(invalidVersion, JSON.stringify({ name: "pi-verse-docs", version: "01.2.3" }));

    for (const manifestPath of [missing, malformed, noVersion, invalidVersion]) {
      assert.equal(resolveClientVersion(manifestPath), FALLBACK_CLIENT_VERSION);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a fallback client version still lets the initialize request succeed", async () => {
  const result = await runOneShotMcpRequest(
    { command: process.execPath, args: ["-e", clientInfoEchoServer], source: "clientInfo fake server" },
    "tools/list",
    undefined,
    { timeoutMs: 2000, clientInfo: { name: "pi-verse-docs", version: FALLBACK_CLIENT_VERSION } },
  );

  assert.deepEqual(parseClientInfoFromStderr(result.stderr), {
    name: "pi-verse-docs",
    version: FALLBACK_CLIENT_VERSION,
  });
  assert.ok(result.response.result);
  assert.equal(FALLBACK_CLIENT_VERSION, "0.0.0");
});

function parseClientInfoFromStderr(stderr) {
  const line = stderr.split("\n").find((candidate) => candidate.startsWith("CLIENT_INFO "));
  assert.ok(line, `expected a CLIENT_INFO line in stderr, got: ${stderr}`);
  return JSON.parse(line.slice("CLIENT_INFO ".length));
}

test("runOneShotMcpRequest preserves UTF-8 split across stdout chunks", async () => {
  const text = "📚 Verse 日本語";
  const firstByte = Buffer.from(text)[0];
  let acknowledged = false;

  const { response } = await runOneShotMcpRequest(
    { command: process.execPath, args: ["-e", splitUtf8Server], source: "split UTF-8 fake server" },
    "tools/call",
    { text },
    {
      timeoutMs: 2000,
      onProcess: (child) => {
        child.stdout.on("data", (chunk) => {
          if (acknowledged || !chunk.includes(firstByte)) return;

          // The server sends the remaining bytes only after the client has received the first emoji byte.
          acknowledged = true;
          child.stdin.write(`${JSON.stringify({ method: "test/ack-stdout-prefix" })}\n`);
        });
      },
    },
  );

  assert.ok(acknowledged);
  assert.deepEqual(response.result, { content: [{ type: "text", text }] });
});

test("runOneShotMcpRequest keeps only the final 20,000 stderr characters", async () => {
  const expectedStderr = "DISCARDED_STDERR_PREFIX_" + "x".repeat(25000) + "UNIQUE_STDERR_TAIL_MARKER";
  let observedStderr = "";
  let stderrAckSent = false;
  const result = await runOneShotMcpRequest(
    { command: process.execPath, args: ["-e", noisyStderrServer], source: "noisy node fake server" },
    "tools/list",
    undefined,
    {
      timeoutMs: 2000,
      onProcess: (child) => {
        // Hold the valid response until the parent has received the entire stderr payload.
        child.stderr.on("data", (chunk) => {
          observedStderr += chunk.toString("utf8");
          if (!stderrAckSent && observedStderr.length === expectedStderr.length) {
            stderrAckSent = true;
            child.stdin.write(`${JSON.stringify({ method: "test/ack-stderr" })}\n`);
          }
        });
      },
    },
  );
  const expectedTail = expectedStderr.slice(-20_000);

  assert.equal(observedStderr, expectedStderr);
  assert.deepEqual(result.response.result, { tools: [{ name: "search_verse_docs" }] });
  assert.equal(result.stderr.length, 20_000);
  assert.equal(result.stderr, expectedTail);
  assert.ok(result.stderr.includes("UNIQUE_STDERR_TAIL_MARKER"));
  assert.ok(!result.stderr.includes("DISCARDED_STDERR_PREFIX_"));
});

test("runOneShotMcpRequests supports multiple requests in one process", async () => {
  const result = await runOneShotMcpRequests(
    { command: process.execPath, args: ["-e", fakeServer], source: "node fake server" },
    [
      { method: "tools/call", params: { name: "search_verse_docs", arguments: { query: "array" } } },
      { method: "tools/call", params: { name: "search_verse_api", arguments: { query: "creative_device" } } },
    ],
    { timeoutMs: 2000 },
  );

  assert.equal(result.responses.length, 2);
  assert.deepEqual(result.responses[0].result, { content: [{ type: "text", text: "docs=array" }] });
  assert.deepEqual(result.responses[1].result, { content: [{ type: "text", text: "api=creative_device" }] });
});

test("runOneShotMcpRequest leaves no child process running after completion", async () => {
  let child;

  await runOneShotMcpRequest(
    { command: process.execPath, args: ["-e", fakeServer], source: "node fake server" },
    "tools/list",
    undefined,
    {
      timeoutMs: 2000,
      onProcess: (processChild) => {
        child = processChild;
      },
    },
  );

  assert.ok(child);
  assert.notEqual(child.exitCode, null);
});

test("runOneShotMcpRequest surfaces structured MCP errors", async () => {
  await assert.rejects(
    () =>
      runOneShotMcpRequest(
        { command: process.execPath, args: ["-e", fakeServer], source: "node fake server" },
        "missing/method",
        undefined,
        { timeoutMs: 2000 },
      ),
    (error) => {
      assert.ok(error instanceof McpClientError);
      assert.equal(error.code, "mcp_error");
      assert.equal(error.details.method, "missing/method");
      assert.match(error.message, /Method not found/);
      return true;
    },
  );
});

test("runOneShotMcpRequest rejects malformed JSON responses and cleans up", async () => {
  let child;

  await assert.rejects(
    () =>
      runOneShotMcpRequest(
        { command: process.execPath, args: ["-e", malformedResponseServer], source: "malformed JSON fake server" },
        "tools/list",
        undefined,
        {
          timeoutMs: 2000,
          onProcess: (processChild) => {
            child = processChild;
          },
        },
      ),
    (error) => {
      assert.ok(error instanceof McpClientError);
      assert.equal(error.code, "invalid_json");
      assert.equal(error.details.line, "{malformed-json}");
      return true;
    },
  );

  assert.ok(child);
  assert.notEqual(child.exitCode, null);
});

test("runOneShotMcpRequest times out and stops a non-responding server", async () => {
  const timeoutMs = 500;
  let child;
  let requestedMethodReceived = false;

  await assert.rejects(
    () =>
      runOneShotMcpRequest(
        { command: process.execPath, args: ["-e", waitingServer], source: "waiting fake server" },
        "tools/call",
        { name: "search_verse_docs", arguments: { query: "timeout" } },
        {
          timeoutMs,
          onProcess: (processChild) => {
            child = processChild;
            processChild.stderr.on("data", (chunk) => {
              if (chunk.toString().includes("TOOLS_CALL_RECEIVED")) requestedMethodReceived = true;
            });
          },
        },
      ),
    (error) => {
      assert.ok(error instanceof McpClientError);
      assert.equal(error.code, "timeout");
      assert.equal(error.details.method, "tools/call");
      assert.equal(error.details.timeoutMs, timeoutMs);
      return true;
    },
  );

  assert.ok(requestedMethodReceived, "the fake server should receive the requested method");
  assert.ok(child);
  assert.ok(child.exitCode !== null || child.signalCode !== null, "timed-out fake-server child should have exited");
});

test("runOneShotMcpRequest aborts an in-flight call and waits for the child to exit", async () => {
  const controller = new AbortController();
  let child;

  await assert.rejects(
    () =>
      runOneShotMcpRequest(
        { command: process.execPath, args: ["-e", waitingServer], source: "waiting fake server" },
        "tools/call",
        { name: "search_verse_docs", arguments: { query: "cancel me" } },
        {
          timeoutMs: 2000,
          signal: controller.signal,
          onProcess: (processChild) => {
            child = processChild;
            processChild.stderr.on("data", (chunk) => {
              if (chunk.toString().includes("TOOLS_CALL_RECEIVED")) controller.abort();
            });
          },
        },
      ),
    (error) => {
      assert.ok(error instanceof McpClientError);
      assert.equal(error.code, "aborted");
      return true;
    },
  );

  assert.ok(child);
  assert.ok(child.exitCode !== null || child.signalCode !== null, "aborted fake-server child should have exited");
});

test("runOneShotMcpRequest rejects a pre-aborted signal without spawning a child", async () => {
  const controller = new AbortController();
  controller.abort();
  let child;

  await assert.rejects(
    () =>
      runOneShotMcpRequest(
        { command: process.execPath, args: ["-e", waitingServer], source: "waiting fake server" },
        "tools/call",
        undefined,
        {
          signal: controller.signal,
          onProcess: (processChild) => {
            child = processChild;
          },
        },
      ),
    (error) => {
      assert.ok(error instanceof McpClientError);
      assert.equal(error.code, "aborted");
      return true;
    },
  );

  assert.equal(child, undefined, "pre-aborted request should not spawn a child");
});
