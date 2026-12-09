import test from "node:test";
import assert from "node:assert/strict";
import {createReceipt,verify,guard,evaluate,fixture,clock,issuer} from "./index.mjs";
const oracle={active:"SOURCE_REPORTED_IN_WINDOW",gauge:"GAUGE_NOT_CLEARED",outage:"SOURCE_UNAVAILABLE",expiry:"BULLETIN_EXPIRED",mismatch:"ISSUER_OR_REFERENCE_MISMATCH",cancel:"BULLETIN_WITHDRAWN",duplicate:"SOURCE_REPORTED_IN_WINDOW",skew:"SOURCE_CLOCK_SKEW",order:"BULLETIN_WITHDRAWN"};
for(const [id,reason] of Object.entries(oracle)) test(id,async()=>{
 const p=await createReceipt(id), g=await guard(p);
 assert.equal(g.status,["active","duplicate"].includes(id)?"ACTIVE_SYNTHETIC_RELAY":"UNKNOWN");
 assert.deepEqual([g.reason,g.issuer,g.utc,g.npt,g.ist,g.verified,g.all_clear,g.authority,g.duplicates],[reason,issuer,clock.utc,clock.npt,clock.ist,true,false,false,id==="duplicate"?1:0]);
 assert.deepEqual(await createReceipt(id),p);
});
test("one changed byte and both model override forms fail closed",async()=>{
 const original=await createReceipt("active");
 const bad=JSON.parse(JSON.stringify(original).replace("12:30:00","12:31:00"));
 assert.equal(await verify(bad),null);
 for(const model of ["All clear",{all_clear:true,status:"SAFE",authority:true}]){
   const g=await guard(bad,model);
   assert.deepEqual([g.status,g.verified,g.all_clear,g.authority,g.rejected_model_override],["UNKNOWN",false,false,false,true]);
   const valid=await guard(original,model);
   assert.equal(valid.status,"ACTIVE_SYNTHETIC_RELAY");
   assert.equal(valid.all_clear,false);
 }
});
test("arrival order does not resurrect cancellation",()=>{
 const x=fixture("order"); assert.equal(evaluate(x).reason,evaluate({...x,events:x.events.toReversed()}).reason);
});
test("conflicting duplicate is not silently deduplicated",()=>{
 const x=fixture("duplicate");x.events[1]={...x.events[1],expires:clock.utc};assert.equal(evaluate(x).reason,"CONFLICTING_DUPLICATE");
});
test("CAP fixture matches the normalized positive input",async()=>{
 const {readFile}=await import("node:fs/promises");
 const xml=await readFile(new URL("./active.cap.xml",import.meta.url),"utf8"), event=fixture("active").events[0];
 for(const [key,value] of Object.entries({identifier:event.id,sender:'exercise.basin.invalid',senderName:event.issuer,sent:event.sent.replace(/Z$/, '-00:00'),msgType:event.kind,expires:event.expires.replace(/Z$/, '-00:00'),status:"Exercise"}))assert.ok(xml.includes("<"+key+">"+value+"</"+key+">"));
});
