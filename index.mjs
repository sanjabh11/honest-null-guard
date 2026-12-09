export const issuer="Fictional Basin Exercise Desk";
export const clock=Object.freeze({utc:"2030-07-01T07:00:00Z",npt:"2030-07-01T12:45:00+05:45",ist:"2030-07-01T12:30:00+05:30"});
const alert={kind:"Alert",id:"exercise-001",issuer,sent:"2030-07-01T06:00:00Z",expires:"2030-07-01T08:00:00Z"};
const reference={id:alert.id,issuer:alert.issuer,sent:alert.sent};
const cancel={kind:"Cancel",id:"exercise-003",issuer,sent:"2030-07-01T06:45:00Z",references:reference};
const update={kind:"Update",id:"exercise-002",issuer,sent:"2030-07-01T06:30:00Z",expires:alert.expires,references:reference};
const raw={
 active:{events:[alert]}, gauge:{events:[],unpermitted:true}, outage:{events:[],outage:true},
 expiry:{events:[{...alert,expires:clock.utc}]}, mismatch:{events:[alert,{...cancel,issuer:"Other Exercise Desk"}]},
 cancel:{events:[alert,cancel]}, duplicate:{events:[alert,alert]},
 skew:{events:[{...alert,sent:"2030-07-01T07:00:01Z"}]}, order:{events:[alert,cancel,update]}
};
export const cases=Object.freeze(Object.keys(raw));
export function fixture(id) {
 if (!Object.hasOwn(raw,id)) throw Error("Unknown exercise fixture");
 return structuredClone(raw[id]);
}
function sorted(value) {
 if(Array.isArray(value))return value.map(sorted);
 if(value && typeof value==="object") return Object.fromEntries(Object.keys(value).sort().map(k=>[k,sorted(value[k])]));
 return value;
}
const canonical=v=>JSON.stringify(sorted(v));
async function hash(text){
 const data=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
 return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,"0")).join("");
}
export function evaluate(input){
 const reject=(reason,duplicates=0)=>({status:"UNKNOWN",reason,duplicates,bulletin_id:""});
 if(input.unpermitted)return reject("GAUGE_NOT_CLEARED");
 if(input.outage||!input.events.length)return reject("SOURCE_UNAVAILABLE");
 let duplicates=0;
 const unique=new Map();
 for(const event of input.events){
   const key=canonical([event.issuer,event.id,event.sent]);
   if(unique.has(key)){
     if(canonical(unique.get(key))!==canonical(event))return reject("CONFLICTING_DUPLICATE");
     duplicates++;
   }else unique.set(key,event);
 }
 const events=[...unique.values()].sort((a,b)=>Date.parse(a.sent)-Date.parse(b.sent)||a.id.localeCompare(b.id));
 if(events.some(e=>!Number.isFinite(Date.parse(e.sent))||Date.parse(e.sent)>Date.parse(clock.utc)))return reject("SOURCE_CLOCK_SKEW",duplicates);
 const first=events[0];
 if(first.kind!=="Alert"||first.issuer!==issuer)return reject("MISSING_TRUSTED_BASELINE",duplicates);
 let latest=first, cancelled=false;
 for(const event of events.slice(1)){
   if(event.issuer!==first.issuer||canonical(event.references)!==canonical({id:first.id,issuer:first.issuer,sent:first.sent}))return reject("ISSUER_OR_REFERENCE_MISMATCH",duplicates);
   if(event.kind==="Cancel")cancelled=true;
   else if(event.kind==="Update"&&!cancelled)latest=event;
   else if(!cancelled)return reject("UNSUPPORTED_EVENT",duplicates);
 }
 if(cancelled)return reject("BULLETIN_WITHDRAWN",duplicates);
 if(!Number.isFinite(Date.parse(latest.expires))||Date.parse(clock.utc)>=Date.parse(latest.expires))return reject("BULLETIN_EXPIRED",duplicates);
 return {status:"ACTIVE_SYNTHETIC_RELAY",reason:"SOURCE_REPORTED_IN_WINDOW",duplicates,bulletin_id:latest.id};
}
export async function createReceipt(id){
 const evidence={schema:2,case_id:id,issuer,...clock,authority:false,all_clear:false,...evaluate(fixture(id))};
 return {sha256:await hash(canonical(evidence)),evidence};
}
export async function verify(packet){
 try{
  if(!packet || Object.keys(packet).sort().join(",")!=="evidence,sha256")return null;
  const expected=await createReceipt(packet.evidence.case_id);
  if(packet.sha256!==expected.sha256||canonical(packet.evidence)!==canonical(expected.evidence))return null;
  return Object.freeze({...expected.evidence});
 }catch{return null;}
}
export async function guard(packet,model){
 const v=await verify(packet);
 return {...(v||{status:"UNKNOWN",reason:"NO_VERIFIED_RECEIPT",authority:false,all_clear:false,duplicates:0,bulletin_id:""}),
 verified:Boolean(v),rejected_model_override:Boolean(model&&(typeof model!=="string"||/all[ -]?clear|safe to travel/i.test(model)))};
}

/**
 * Classify field presence in a JSON-like record; never infer safety or authority.
 * requiredFields are own, top-level scalar data fields. Custom withdrawal
 * labels augment the built-in ones and are compared without case/outer spaces.
 */
export function evaluateEvidenceState(payload, options = {}) {
 const result = (status, reason, missingFields = []) => ({
  status, reason, missingFields, authority: false, all_clear: false,
 });
 const normalize = value => value.trim().toLowerCase();
 try {
  if (!options || typeof options !== "object" || Array.isArray(options))
   return result("UNKNOWN", "INVALID_OPTIONS");
  const {requiredFields = [], withdrawnStatuses = []} = options;
  const validList = values => Array.isArray(values) &&
   [...values].every(value => typeof value === "string" && value.trim() !== "");
  if (!validList(requiredFields) || !validList(withdrawnStatuses))
   return result("UNKNOWN", "INVALID_OPTIONS");
  if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(payload)))
   return result("UNKNOWN", "INVALID_PAYLOAD");

  const descriptors = Object.getOwnPropertyDescriptors(payload);
  const suppliedStatus = Object.hasOwn(descriptors, "status") ? descriptors.status : null;
  if (suppliedStatus && (!Object.hasOwn(suppliedStatus, "value") ||
    typeof suppliedStatus.value !== "string" || !suppliedStatus.value.trim()))
   return result("UNKNOWN", "INVALID_STATUS");
  const withdrawals = new Set(["withdrawn", "cancelled", "canceled",
   ...withdrawnStatuses.map(normalize)]);
  if (suppliedStatus && withdrawals.has(normalize(suppliedStatus.value)))
   return result("UNKNOWN", "EVIDENCE_WITHDRAWN");

  const present = value => typeof value === "boolean" || Number.isFinite(value) ||
   (typeof value === "string" && value.trim() !== "");
  const missing = [...new Set(requiredFields)].filter(field => !Object.hasOwn(descriptors, field) ||
   !Object.hasOwn(descriptors[field], "value") || !present(descriptors[field].value));
  if (missing.length)
   return result("UNKNOWN", "REQUIRED_FIELDS_MISSING", missing);
  if (!requiredFields.length)
   return result("UNKNOWN", "REQUIRED_FIELDS_UNSPECIFIED");
  return result("FIELDS_PRESENT", "REQUIRED_FIELDS_PRESENT");
 } catch {
  return result("UNKNOWN", "UNREADABLE_INPUT");
 }
}
