import test from "node:test";
import assert from "node:assert/strict";
import { runTrapTournament, TRAP_SCENARIOS } from "../src/traps/trap-engine.js";

test("tournament runs four deterministic scenarios",()=>{
 const a=runTrapTournament({seed:13,botCount:120}),b=runTrapTournament({seed:13,botCount:120});
 assert.deepEqual(a,b);assert.deepEqual(a.scenarios.map(s=>s.name),TRAP_SCENARIOS);assert.equal(a.scenarios.length,4);
});
test("every attempt is accepted or blocked exactly once",()=>{
 const r=runTrapTournament({seed:99,botCount:250});
 for(const s of r.scenarios){assert.equal(s.attempted,s.accepted+s.blocked);assert.equal(s.blocked,s.launchGuard+s.ownerLimit+s.cooldown+s.sizeLimit);assert.ok(s.blockRatePct>=0&&s.blockRatePct<=100);}
});
test("launch guard blocks additional early attempts",()=>{
 const open=runTrapTournament({seed:4,botCount:200,policy:{launchGuardMs:0,maxBuysPerOwner:20,cooldownMs:0,maxBuySize:100}});
 const guarded=runTrapTournament({seed:4,botCount:200,policy:{launchGuardMs:1000,maxBuysPerOwner:20,cooldownMs:0,maxBuySize:100}});
 assert.ok(guarded.totals.accepted<open.totals.accepted);
});
test("rejects invalid policy parameters",()=>{
 assert.throws(()=>runTrapTournament({botCount:0}),RangeError);
 assert.throws(()=>runTrapTournament({policy:{launchGuardMs:-1,maxBuysPerOwner:2,cooldownMs:0,maxBuySize:5}}),RangeError);
});
