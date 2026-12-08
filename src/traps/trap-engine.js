const SCENARIOS = {
  "launch-rush": { label: "Launch rush", delay: [0, 450], attempts: [1, 2], sybil: false },
  staggered: { label: "Staggered arrivals", delay: [150, 2600], attempts: [1, 3], sybil: false },
  "multi-wallet": { label: "Multi-wallet cluster", delay: [0, 1200], attempts: [2, 4], sybil: true },
  adaptive: { label: "Adaptive timing", delay: [100, 4200], attempts: [1, 4], sybil: true }
};
function makeRandom(seed) {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 0x1_0000_0000; };
}
const integer = (r,min,max) => min + Math.floor(r() * (max-min+1));
function validate({seed,botCount,launchGuardMs,maxBuysPerOwner,cooldownMs,maxBuySize}) {
  if (!Number.isInteger(seed)) throw new RangeError("seed must be an integer");
  if (!Number.isInteger(botCount) || botCount < 1 || botCount > 10000) throw new RangeError("botCount must be 1..10000");
  if (!Number.isFinite(launchGuardMs) || launchGuardMs < 0 || launchGuardMs > 10000) throw new RangeError("launchGuardMs must be 0..10000");
  if (!Number.isInteger(maxBuysPerOwner) || maxBuysPerOwner < 1 || maxBuysPerOwner > 20) throw new RangeError("maxBuysPerOwner must be 1..20");
  if (!Number.isFinite(cooldownMs) || cooldownMs < 0 || cooldownMs > 10000) throw new RangeError("cooldownMs must be 0..10000");
  if (!Number.isFinite(maxBuySize) || maxBuySize <= 0) throw new RangeError("maxBuySize must be positive");
}
function runScenario({name,seed,botCount,policy}) {
  const profile=SCENARIOS[name], random=makeRandom(seed), queue=[];
  let sequence=0;
  for(let i=0;i<botCount;i++){
    const organic=random()<0.14, walletId=`wallet-${i+1}`;
    const ownerId=profile.sybil?`owner-${Math.floor(i/5)+1}`:walletId;
    const count=organic?1:integer(random,profile.attempts[0],profile.attempts[1]);
    for(let j=0;j<count;j++){
      const arrivalMs=organic?integer(random,900,6500)+j*800:integer(random,profile.delay[0],profile.delay[1])+j*integer(random,120,700);
      const amount=organic?0.2+random()*1.8:0.5+random()*9.5;
      queue.push({id:sequence++,walletId,ownerId,kind:organic?"organic":"sniper",arrivalMs,amount});
    }
  }
  queue.sort((a,b)=>a.arrivalMs-b.arrivalMs||a.id-b.id);
  const acceptedByOwner=new Map(), lastAcceptedByOwner=new Map(), counts={accepted:0,launchGuard:0,ownerLimit:0,cooldown:0,sizeLimit:0};
  let organicAccepted=0,organicBlocked=0;
  const events=[];
  for(const tx of queue){
    let reason=null;
    const ownerCount=acceptedByOwner.get(tx.ownerId)||0, last=lastAcceptedByOwner.get(tx.ownerId);
    if(tx.arrivalMs<policy.launchGuardMs) reason="launchGuard";
    else if(tx.amount>policy.maxBuySize) reason="sizeLimit";
    else if(ownerCount>=policy.maxBuysPerOwner) reason="ownerLimit";
    else if(last!==undefined&&tx.arrivalMs-last<policy.cooldownMs) reason="cooldown";
    if(reason){counts[reason]++;if(tx.kind==="organic")organicBlocked++;}
    else{counts.accepted++;if(tx.kind==="organic")organicAccepted++;acceptedByOwner.set(tx.ownerId,ownerCount+1);lastAcceptedByOwner.set(tx.ownerId,tx.arrivalMs);}
    events.push({...tx,status:reason?"blocked":"accepted",reason});
  }
  const organicTotal=organicAccepted+organicBlocked, sniper=events.filter(e=>e.kind==="sniper");
  const sniperBlocked=sniper.filter(e=>e.status==="blocked").length, blocked=queue.length-counts.accepted;
  return {name,label:profile.label,attempted:queue.length,...counts,blocked,blockRatePct:queue.length?blocked/queue.length*100:0,sniperBlockRatePct:sniper.length?sniperBlocked/sniper.length*100:0,organicFalsePositivePct:organicTotal?organicBlocked/organicTotal*100:0,events:events.slice(0,250)};
}
export const TRAP_SCENARIOS=Object.keys(SCENARIOS);
export function runTrapTournament({seed=42,botCount=500,policy={launchGuardMs:250,maxBuysPerOwner:2,cooldownMs:350,maxBuySize:5}}={}){
  validate({seed,botCount,...policy});
  const scenarios=TRAP_SCENARIOS.map((name,i)=>runScenario({name,seed:seed+i*997,botCount,policy}));
  return {seed,botCount,policy,totals:{attempted:scenarios.reduce((s,r)=>s+r.attempted,0),blocked:scenarios.reduce((s,r)=>s+r.blocked,0),accepted:scenarios.reduce((s,r)=>s+r.accepted,0),averageSniperBlockRatePct:scenarios.reduce((s,r)=>s+r.sniperBlockRatePct,0)/scenarios.length,averageOrganicFalsePositivePct:scenarios.reduce((s,r)=>s+r.organicFalsePositivePct,0)/scenarios.length},scenarios};
}
