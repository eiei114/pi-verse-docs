import assert from "node:assert/strict";
import test from "node:test";

const { probePythonRuntime } = await import("../lib/python-runtime.ts");

test("probePythonRuntime reports supported Python 3.12 on Windows", async () => {
  const status = await probePythonRuntime({
    platform: "win32",
    env: {
      PATH: "C:\\Windows;C:\\Python312",
      PATHEXT: ".EXE;.CMD",
    },
    exists: async (path) => path === "C:\\Windows\\py.exe",
    getVersion: async () => "Python 3.12.4",
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, true);
  assert.equal(status.version, "3.12.4");
  assert.equal(status.command?.command, "C:\\Windows\\py.exe");
  assert.deepEqual(status.command?.args, ["-3"]);
});

test("probePythonRuntime reports unsupported Python 3.9", async () => {
  const status = await probePythonRuntime({
    platform: "darwin",
    env: {
      PATH: "/usr/bin:/opt/homebrew/bin",
    },
    exists: async (path) => path === "/usr/bin/python3",
    getVersion: async () => "Python 3.9.6",
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, false);
  assert.match(status.message, /requires Python 3.10\+/i);
});

test("probePythonRuntime reports missing Python with install guidance", async () => {
  const status = await probePythonRuntime({
    platform: "linux",
    env: {
      PATH: "/usr/bin:/bin",
    },
    exists: async () => false,
  });

  assert.equal(status.found, false);
  assert.equal(status.supported, false);
  assert.match(status.message, /python\.org\/downloads/i);
});

test("probePythonRuntime keeps probing when a launcher cannot report a version", async () => {
  const status = await probePythonRuntime({
    platform: "win32",
    env: {
      PATH: "C:\\Windows;C:\\Python312",
      PATHEXT: ".EXE;.CMD",
    },
    exists: async (path) => path === "C:\\Windows\\py.exe" || path === "C:\\Python312\\python3.exe",
    getVersion: async (command) =>
      command.command === "C:\\Windows\\py.exe" ? "conda 24.9.2 wrapper banner" : "Python 3.12.4",
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, true);
  assert.equal(status.version, "3.12.4");
  assert.equal(status.command?.command, "C:\\Python312\\python3.exe");
  assert.deepEqual(status.command?.args, []);
  assert.equal(status.command?.source, "PATH:python3");
  assert.match(status.message, /Python 3\.12\.4/i);
  assert.doesNotMatch(status.message, /Also probed/i);
});

test("probePythonRuntime names the launcher when no candidate reports a version", async () => {
  const status = await probePythonRuntime({
    platform: "linux",
    env: {
      PATH: "/usr/bin:/usr/local/bin",
    },
    exists: async (path) => path === "/usr/bin/python3",
    getVersion: async () => undefined,
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, false);
  assert.equal(status.command?.command, "/usr/bin/python3");
  assert.equal(status.version, undefined);
  assert.match(status.message, /\/usr\/bin\/python3/);
  assert.match(status.message, /could not determine the version/i);
  assert.match(status.message, /python\.org\/downloads/i);
  assert.doesNotMatch(status.message, /Also probed/i);
});

test("probePythonRuntime accepts a two-component version line", async () => {
  const status = await probePythonRuntime({
    platform: "darwin",
    env: {
      PATH: "/usr/bin",
    },
    exists: async (path) => path === "/usr/bin/python3",
    getVersion: async () => "Python 3.13",
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, true);
  assert.equal(status.version, "3.13.0");
});

test("probePythonRuntime prefers a later candidate that meets the minimum", async () => {
  const status = await probePythonRuntime({
    platform: "linux",
    env: {
      PATH: "/usr/bin:/opt/py312/bin",
    },
    exists: async (path) => path === "/usr/bin/python3" || path === "/opt/py312/bin/python3",
    getVersion: async (command) => (command.command === "/usr/bin/python3" ? "Python 3.9.6" : "Python 3.12.1"),
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, true);
  assert.equal(status.version, "3.12.1");
  assert.equal(status.command?.command, "/opt/py312/bin/python3");
  assert.match(status.message, /\/opt\/py312\/bin\/python3/);
});

test("probePythonRuntime lists every launcher when no candidate reports a version", async () => {
  const status = await probePythonRuntime({
    platform: "win32",
    env: {
      PATH: "C:\\Windows;C:\\Python312",
      PATHEXT: ".EXE",
    },
    exists: async (path) =>
      path === "C:\\Windows\\py.exe" ||
      path === "C:\\Python312\\python.exe" ||
      path === "C:\\Python312\\python3.exe",
    getVersion: async () => undefined,
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, false);
  assert.equal(status.version, undefined);
  assert.equal(status.command?.command, "C:\\Windows\\py.exe");
  assert.deepEqual(status.command?.args, ["-3"]);
  assert.equal(
    status.message,
    "Found Python launcher at C:\\Windows\\py.exe, but could not determine the version. Install Python 3.10+ from https://www.python.org/downloads/ Also probed without a version: C:\\Python312\\python.exe, C:\\Python312\\python3.exe",
  );
  assert.deepEqual(status.checked, [
    "C:\\Windows\\py",
    "C:\\Windows\\py.exe",
    "C:\\Python312\\py",
    "C:\\Python312\\py.exe",
    "C:\\Windows\\python",
    "C:\\Windows\\python.exe",
    "C:\\Python312\\python",
    "C:\\Python312\\python.exe",
    "C:\\Windows\\python3",
    "C:\\Windows\\python3.exe",
    "C:\\Python312\\python3",
    "C:\\Python312\\python3.exe",
  ]);
});

test("probePythonRuntime still reports an outdated launcher ahead of unversioned ones", async () => {
  const status = await probePythonRuntime({
    platform: "linux",
    env: {
      PATH: "/usr/bin:/usr/local/bin",
    },
    exists: async (path) => path === "/usr/bin/python" || path === "/usr/local/bin/python3",
    getVersion: async (command) => (command.command === "/usr/bin/python" ? "Python 3.9.6" : undefined),
  });

  assert.equal(status.found, true);
  assert.equal(status.supported, false);
  assert.equal(status.version, "3.9.6");
  assert.equal(status.command?.command, "/usr/bin/python");
  assert.equal(status.message, "Found Python 3.9.6 at /usr/bin/python, but verse-mcp requires Python 3.10+");
  assert.doesNotMatch(status.message, /Also probed/i);
});
