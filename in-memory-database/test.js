import test from "node:test";
import assert from "node:assert/strict";
import { Cache, replay } from "./public/engine.js";
test("expiry at boundary", () => {
  const c = new Cache();
  c.set("x", "1", 1, 10);
  assert.equal(c.get("x", 1009), "1");
  assert.equal(c.get("x", 1010), null);
});
test("eviction and LFU ties", () => {
  const trace = "aaabcd".split("");
  assert(!replay(trace, 3, "LRU").map.has("a"));
  assert(!replay(trace, 3, "LFU").map.has("b"));
});
test("reject malformed input", () => {
  assert.throws(() => new Cache(0));
  assert.throws(() => new Cache().run("SET k v -1"));
});

test("FIFO ignores hits while LRU refreshes recency", () => {
  const trace = ["a", "b", "a", "c"];
  assert(!replay(trace, 2, "FIFO").map.has("a"));
  assert(replay(trace, 2, "LRU").map.has("a"));
});
