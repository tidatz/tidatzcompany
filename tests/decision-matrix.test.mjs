import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildMatrix,toTSV} from '../src/decision-matrix.mjs';
test('traceability preserves every recorded decision with unique stable IDs',()=>{
 const rows=buildMatrix();assert.equal(rows.length,981);assert.equal(new Set(rows.map(r=>r.id)).size,981);
 assert.ok(rows.every(r=>r.status&&r.acceptance));
 assert.equal(rows.find(r=>r.id==='DM03.payment').value,'direct');
 assert.equal(rows.find(r=>r.id==='DM04.payment').value,'both');
 assert.equal(rows.find(r=>r.id==='BC04.foundationReview').value,'approved');
 assert.equal(rows.find(r=>r.id==='BC10.designApproval').status,'awaiting-approval');
 assert.equal(rows.find(r=>r.id==='D002.authenticationAmendment').status,'blocked');
});
test('committed matrix matches source decisions and evidence mappings',()=>assert.equal(readFileSync(new URL('../docs/decision-matrix.tsv',import.meta.url),'utf8'),toTSV()));
