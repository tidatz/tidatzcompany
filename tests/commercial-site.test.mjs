import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
for(const path of ['index.html','services/index.html','courses/index.html'])test(path+' has the shared two-offering navigation, real destinations and safe contact routes',()=>{
 const html=read(path);assert.match(html,/href="\/services\/"/);assert.match(html,/href="\/courses\/"/);assert.match(html,/href="\/dashboard\/\?view=account&amp;section=sign-in"/);assert.match(html,/href="https:\/\/wa.me\/255740703069"/);assert.match(html,/data-en="[^"]+" data-sw="[^"]+"/);assert.match(html,/script-src 'self'/);assert.doesNotMatch(html,/<form|<input|fake testimonial|placeholder price/i);
 for(const [,href] of html.matchAll(/(?:href|src)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)){const file=href==='/'?'index.html':href.slice(1)+(href.endsWith('/')?'index.html':'');assert.ok(existsSync(new URL(file,root)),href+' in '+path);}
});
test('course topics do not imply active classes, enrollment or payment',()=>{
 const html=read('courses/index.html');assert.match(html,/Course enrollment and pricing are not open yet/);assert.doesNotMatch(html,/Buy now|Pay now|Enroll now|enrolled students|course rating/i);
});
test('existing account gate remains disabled; site has no database mutations',()=>{
 const config=read('dashboard/config.mjs');assert.match(config,/smsOnboardingEnabled:false/);const js=read('public-ui/site.mjs');assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|supabase|service_role/i);
});
