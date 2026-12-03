import assert from "node:assert/strict";
import test from "node:test";

const { promptForQuery } = await import("../lib/verse-docs.ts");

function fakeContext(answer) {
  const calls = [];
  return {
    calls,
    ctx: {
      ui: {
        input: async (title, placeholder) => {
          calls.push({ title, placeholder });
          return answer;
        },
      },
    },
  };
}

test("promptForQuery returns trimmed args without calling ui.input", async () => {
  const { calls, ctx } = fakeContext("should not be used");

  const query = await promptForQuery(ctx, "Search Verse docs", "e.g. decides", "  failure  ");

  assert.equal(query, "failure");
  assert.deepEqual(calls, []);
});

test("promptForQuery prompts for empty args and trims the answer", async () => {
  const { calls, ctx } = fakeContext("  decides  ");

  const query = await promptForQuery(ctx, "Search Verse docs", "e.g. decides", "");

  assert.equal(query, "decides");
  assert.deepEqual(calls, [{ title: "Search Verse docs", placeholder: "e.g. decides" }]);
});

test("promptForQuery prompts for whitespace-only args and trims the answer", async () => {
  const { calls, ctx } = fakeContext(" concurrency ");

  const query = await promptForQuery(ctx, "Search Verse docs", "e.g. decides", "   ");

  assert.equal(query, "concurrency");
  assert.deepEqual(calls, [{ title: "Search Verse docs", placeholder: "e.g. decides" }]);
});

test("promptForQuery returns undefined when the prompt is cancelled", async () => {
  const { calls, ctx } = fakeContext(undefined);

  const query = await promptForQuery(ctx, "Search Verse docs", "e.g. decides", "");

  assert.equal(query, undefined);
  assert.equal(calls.length, 1);
});

test("promptForQuery returns undefined for an empty answer", async () => {
  const { ctx } = fakeContext("");

  const query = await promptForQuery(ctx, "Search Verse docs", "e.g. decides", "");

  assert.equal(query, undefined);
});

test("promptForQuery returns undefined for a whitespace-only answer", async () => {
  const { ctx } = fakeContext("   ");

  const query = await promptForQuery(ctx, "Search Verse docs", "e.g. decides", "");

  assert.equal(query, undefined);
});
