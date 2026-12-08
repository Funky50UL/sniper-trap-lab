import test from "node:test";
import assert from "node:assert/strict";
import { VirtualMempool } from "../src/engine/mempool.js";

test("mempool orders priority, arrival, and sequence deterministically", () => {
  const pool = new VirtualMempool();
  pool.submit({ id: "late", priority: 1, arrival: 10 });
  pool.submit({ id: "fast", priority: 2, arrival: 20 });
  pool.submit({ id: "first", priority: 1, arrival: 5 });
  assert.deepEqual(pool.drain().map(x => x.id), ["fast", "first", "late"]);
});

test("drain limit retains remaining entries", () => {
  const pool = new VirtualMempool();
  pool.submit({ id: 1 }); pool.submit({ id: 2 });
  assert.equal(pool.drain(1).length, 1);
  assert.equal(pool.size, 1);
});
