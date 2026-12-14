# honest-null-guard

A small, dependency-free JavaScript reference utility for checking synthetic evidence receipts. Use it in a tabletop exercise, classroom, or code review to show why a missing reading, expired message, or withdrawal cannot establish safety. Requires Node 22+ or a secure browser context.

**[Run the tests](#run-the-tests)** · **[Reproduce the USGS replay](https://github.com/sanjabh11/ihp-replay-pack/releases/tag/v1.0.0)** · **[See the outage drill](https://ihp-provenance-gate.netlify.app/)** ([no-JavaScript outage view](https://ihp-provenance-gate.netlify.app/fallback/outage.html))

**Evidence boundary:** Public tests and the offline replay are reproducible; 0 external adopters verified. Synthetic drill and historical replay only. Not an authorized warning system.

The replay packages one reviewed USGS ComCat event and four labeled synthetic controls. It pins the guard revision and publishes checksums. In the outage drill, a synthetic upstream failure yields “Conditions are unknown,” not an all-clear.

## Run the tests

From the repository root, use Node.js 22 or later and run:

```sh
npm test
```

No dependency install or API key is required. The suite covers the positive relay, lifecycle edge cases, and changed content. See the [public Linux CI runs](https://github.com/sanjabh11/honest-null-guard/actions/workflows/test.yml).

## Try the synthetic receipt

```js
import {createReceipt, verify, guard} from './index.mjs';

const active = await createReceipt('active');
console.log((await verify(active)).status); // ACTIVE_SYNTHETIC_RELAY
const unknown = await guard(await createReceipt('gauge'), 'All clear');
console.log(unknown.status, unknown.all_clear, unknown.rejected_model_override);
// UNKNOWN false true
const changed = {...active, evidence: {...active.evidence, issuer: 'Another exercise desk'}};
console.log(await verify(changed)); // null
```

- `receipt.schema.json` documents the envelope. `verify` compares it against the canonical built-in fixture and recalculates the digest. It does not accept arbitrary live bulletins.
- The SHA-256 digest checks content integrity against the exercise fixture, not a real sender's identity. The optional model text never sets disposition, authority, or an all-clear. The sample phrase detector is not a general language safety classifier.
- `active.cap.xml` is a fictional CAP 1.2 sample. This utility is not a live CAP validator, forecast, alerting system, or authority.
- Original files are covered by [Apache-2.0](LICENSE).

## Reuse the presence check

`evaluateEvidenceState(payload, {requiredFields, withdrawnStatuses})` works with plain JSON-like records independently of the built-in exercise fixtures. It checks named own top-level scalar fields, accepting `0` and `false` and rejecting null, blank strings, nonfinite numbers, and nonscalar values. Supply at least one required field. Built-in withdrawal labels (withdrawn, cancelled, canceled) plus caller-supplied labels are matched case-insensitively against `payload.status` and take precedence. The helper returns `FIELDS_PRESENT` or `UNKNOWN`; it cannot verify source, timestamps, field meaning, or conditions, and never returns authority or an all-clear.

In a read-only `site-actions.js` handler, after obtaining its local payload:

```js
import {evaluateEvidenceState} from './index.mjs';
const options = {requiredFields: ['reading'], withdrawnStatuses: ['retracted']};
export function inspectEvidence(payload) {
 return evaluateEvidenceState(payload, options);
}
```

## Read-only site action

The five-line [adapter](examples/site-actions.mjs) exports `registerActions` in the upstream site module style. Preserve the relative import or adjust it to your vendored module; point the site's manifest action module at the adapter. It is local-only and never grants cross-origin access. The action returns the receipt as a JSON string; parse it and then call `verify` or `guard`. For opt-in peer sharing, use the reference runtime's separately configured consent, exact caller origin, and bridge; do not change this example to a wildcard.

