import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function boot(saved='en'){
 const ids=Object.fromEntries(['language','menu','nav','home','get-started','continue','year'].map(id=>[id,{textContent:'',hidden:false,disabled:id==='continue',setAttribute(){},querySelectorAll(){return []},classList:{toggle(){return true},remove(){}}}]));
 const translations=JSON.parse(script.match(/(?:const|let|var) translations\s*=\s*(\{[\s\S]*?\});/)[1]);
 const nodes=Object.keys(translations).map(k=>({dataset:{t:k},textContent:''}));
 const radios=Array.from({length:5},(_,i)=>({closest(){return {querySelector(){return nodes.find(n=>n.dataset.t===String(74+i))}}}}));
 let selected=null;
 const location={hash:'#get-started',href:''};
 const document={documentElement:{},getElementById:id=>ids[id],querySelectorAll:q=>q==='[data-t]'?nodes:q==='[name=need]'?radios:[],querySelector:()=>selected};
 vm.runInNewContext(script,{document,location,window:{location,scrollTo(){},addEventListener(){}},localStorage:{getItem:()=>saved,setItem(){}},Date,encodeURIComponent});
 return {ids,location,document,radios,select(i){selected=radios[i];selected.onchange()}};
}
test('script syntax',()=>assert.doesNotThrow(()=>new vm.Script(script)));
test('all translation keys exist',()=>{const map=JSON.parse(script.match(/(?:const|let|var) translations\s*=\s*(\{[\s\S]*?\});/)[1]);for(const [,key] of html.matchAll(/data-t="(\d+)"/g))assert.equal(map[key].length,2)});
test('invalid stored language falls back',()=>assert.equal(boot('invalid').document.documentElement.lang,'en'));
test('no selection does not navigate',()=>{const x=boot();x.ids.continue.onclick();assert.equal(x.location.href,'')});
for(const lang of ['en','sw'])for(let i=0;i<5;i++)test('inquiry '+lang+' '+i,()=>{const x=boot(lang);x.select(i);assert.equal(x.ids.continue.disabled,false);x.ids.continue.onclick();const url=new URL(x.location.href);assert.equal(url.origin,'https://wa.me');assert.equal(url.pathname,'/255740703069');assert.ok(url.searchParams.get('text').startsWith(lang==='sw'?'Habari TIDA TZ. ':'Hello TIDA TZ. '));assert.ok(url.searchParams.get('text').length>20)});
test('assessment route visible',()=>{const x=boot();assert.equal(x.ids.home.hidden,true);assert.equal(x.ids['get-started'].hidden,false)});
test('menu association',()=>assert.match(html,/id="menu" aria-controls="nav"/));
test('eight inquiry CTAs',()=>{for(const id of [21,23,25,27,29,34,36,38])assert.ok(html.includes('href="#get-started"><span data-t="'+id+'"'))});
