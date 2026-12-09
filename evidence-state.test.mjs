import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateEvidenceState} from './index.mjs';
const classify = (data, requiredFields, withdrawnStatuses = []) =>
 evaluateEvidenceState(data, {requiredFields, withdrawnStatuses});

test('valid 0 and false count as present without inferring safety', () => {
 assert.deepEqual(classify({reading: 0, inspected: false, status: 'active', all_clear: true}, ['reading', 'inspected']), {
  status: 'FIELDS_PRESENT', reason: 'REQUIRED_FIELDS_PRESENT', missingFields: [], authority: false, all_clear: false,
 });
});
test('nulls, missing, blank, nonfinite, and nonscalar values abstain', () => {
 const necessary = ['nullish', 'absent', 'blank', 'nonfinite', 'object', 'absent'];
 const output = classify({nullish: null, blank: '  ', nonfinite: NaN, object: {}}, necessary);
 assert.equal(output.status, 'UNKNOWN');
 assert.deepEqual(output.missingFields, necessary.slice(0, -1));
});
test('withdrawal takes precedence even if every required field is present', () => {
 for (const [status, labels] of [[' Cancelled ', []], [' withdrawn ', []], ['RETRACTED', [' retracted ']]]) {
  const output = classify({status, reading: 5}, ['reading'], labels);
  assert.equal(output.status, 'UNKNOWN');
  assert.equal(output.reason, 'EVIDENCE_WITHDRAWN');
  assert.equal(output.all_clear, false);
 }
});
test('malformed records and options fail closed without calling payload getters', () => {
 assert.equal(evaluateEvidenceState({reading: 5}).reason, 'REQUIRED_FIELDS_UNSPECIFIED');
 assert.equal(classify({reading: 5}, [undefined]).reason, 'INVALID_OPTIONS');
 assert.equal(classify(null, ['reading']).reason, 'INVALID_PAYLOAD');
 const data = {status: 'active'};
 let touched = false;
 Object.defineProperty(data, 'reading', {get() { touched = true; return 5; }});
 assert.deepEqual(classify(data, ['reading']).missingFields, ['reading']);
 assert.equal(touched, false);
});
