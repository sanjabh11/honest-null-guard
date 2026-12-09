import {createReceipt} from "../index.mjs";
export function registerActions(actions) {
  actions.register({name:"example_missing_gauge",effect:"read",availability:"local-only",description:"Read a synthetic missing-gauge receipt.",
    inputSchema:{type:"object",properties:{},additionalProperties:false},outputSchema:{type:"string"},execute:async()=>JSON.stringify(await createReceipt("gauge"))});
}
