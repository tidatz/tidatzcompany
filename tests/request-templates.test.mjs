import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildRequestTemplates,templatesSQL} from '../src/request-templates.mjs';
import {optionalServiceTasks} from '../src/service-planner.mjs';
test('all 29 approved services have unique, ordered, versioned persistent workflow templates',()=>{
 const t=buildRequestTemplates();assert.equal(t.length,29);assert.equal(t.reduce((n,x)=>n+x.tasks.length,0),248);assert.ok(!t.some(s=>s.serviceId==='BC10'));
 for(const p of t){assert.match(p.version,/^[a-f0-9]{64}$/);assert.equal(new Set(p.tasks.map(s=>s.key)).size,p.tasks.length);assert.deepEqual(p.tasks.map(s=>s.position),p.tasks.map((_,i)=>i+1));assert.deepEqual(p.tasks.filter(s=>s.optional).map(s=>s.key),optionalServiceTasks(p.serviceId));assert.ok(p.tasks.every(s=>s.requiredEvidence.length));}
});
test('committed SQL template seed exactly matches planner, no fabricated readiness',()=>{
 const sql=readFileSync(new URL('../db/request-workflows.sql',import.meta.url),'utf8');assert.ok(sql.includes(templatesSQL()));
 assert.ok(sql.includes("check(status='planned')"));assert.ok(!sql.includes("set operational_status='enabled'"));
});
