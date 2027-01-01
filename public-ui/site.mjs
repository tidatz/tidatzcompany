const here=new URL(location.href);
const legacy={'#academy':'/courses/','#courses':'/courses/','#programs':'/courses/','#mentorship':'/courses/','#digital-marketing':'/services/#digital-marketing','#website-development':'/services/#technology','#branding':'/services/#branding','#automation':'/services/#automation','#business-management':'/services/#automation','#get-started':'/#services'};
if(here.pathname==='/'&&legacy[here.hash]){const dest=new URL(legacy[here.hash],here.origin);dest.search=here.search;location.replace(dest.pathname+dest.search+dest.hash);}
let lang=here.searchParams.get('lang');
try{if(!['sw','en'].includes(lang))lang=localStorage.getItem('lang');}catch{}
if(!['sw','en'].includes(lang))lang='en';
function render(){document.documentElement.lang=lang;document.querySelectorAll('[data-en][data-sw]').forEach(el=>{el.textContent=el.dataset[lang];});document.getElementById('language').textContent=lang==='en'?'SW':'EN';for(const a of document.querySelectorAll('a[href^="/"]')){const target=new URL(a.getAttribute('href'),location.origin);if(target.origin!==location.origin)continue;target.searchParams.set('lang',lang);a.href=target.pathname+target.search+target.hash;}}
const button=document.getElementById('language');button.addEventListener('click',()=>{lang=lang==='en'?'sw':'en';try{localStorage.setItem('lang',lang);}catch{}here.searchParams.set('lang',lang);history.replaceState(null,'',here.pathname+here.search+here.hash);render();});
const menu=document.getElementById('menu-toggle'),nav=document.getElementById('site-nav');menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});nav.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false');});document.getElementById('year').textContent=String(new Date().getFullYear());render();

document.addEventListener('keydown',e=>{const b=document.getElementById('menu-toggle');if(e.key==='Escape'&&b.getAttribute('aria-expanded')==='true'){b.click();b.focus()}})
