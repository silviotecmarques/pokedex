const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=fs.readFileSync(require('node:path').join(__dirname,'../js/script.js'),'utf8');
class Element {
 constructor(){this.textContent='';this.children=[];this.dataset={};this.style={};this.attributes={};this.events={};this.hidden=false;this.value='';}
 setAttribute(k,v){this.attributes[k]=v}
 removeAttribute(k){delete this.attributes[k];if(k==='src')delete this.src}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(k,fn){this.events[k]=fn}
 click(){return this.events.click?.()}
}
const fixture=(id=25,name='pikachu')=>({id,name,height:4,weight:60,base_experience:112,sprites:{front_default:null},types:[{type:{name:'electric'}}],stats:[{stat:{name:'hp'},base_stat:35},{stat:{name:'attack'},base_stat:55}],abilities:[{ability:{name:'static'},is_hidden:false}]});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function boot({fetcher,storage={}}={}){
 const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const chips=[1,4,7,25].map(id=>{const e=new Element();e.dataset.query=String(id);return e});
 const calls=[];
 const f=fetcher||((url)=>{
  const query=url.split('/').pop();if(query==='404')return Promise.resolve({ok:false,status:404});
  if(query==='network')return Promise.resolve({ok:false,status:503});
  const id=query==='pikachu'?25:Number(query);return Promise.resolve({ok:true,status:200,json:async()=>fixture(id,id===25?'pikachu':id===26?'raichu':'bulbasaur')});
 });
 const ctx=vm.createContext({document:{getElementById:id=>elements[id]||null,querySelectorAll:()=>chips,createElement:()=>new Element()},localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v},fetch:(...args)=>{calls.push(args[0]);return f(...args)},URL,AbortController,setTimeout,clearTimeout,console});
 vm.runInContext(source,ctx);
 return {ctx,els:elements,chips,calls,storage,run:code=>vm.runInContext(code,ctx)};
}
test('initial load, stats, types and units',async()=>{const {els}=boot();await tick();assert.equal(els['poke-name'].textContent,'pikachu');assert.equal(els.total.textContent,'90');assert.equal(els.types.children[0].textContent,'Elétrico');assert.equal(els.height.textContent,'0,4 m');assert.equal(els.weight.textContent,'6 kg');assert.equal(els.result.hidden,false)});
test('normalization, invalid input and safe numeric IDs',async()=>{const {run}=boot();await tick();assert.equal(run('normalizeQuery("  PIKACHU  ")'),'pikachu');assert.equal(run('normalizeQuery("00025")'),'25');assert.equal(run('normalizeQuery("../x")'),null);assert.equal(run('normalizeQuery("99999999999999999999")'),null)});
test('cached search does not repeat network call',async()=>{const {run,calls}=boot();await tick();await run('search("pikachu")');assert.equal(calls.length,1)});
test('next and previous work; first entry disables previous',async()=>{const {els,run}=boot();await tick();els.next.click();await tick();assert.equal(els['poke-name'].textContent,'raichu');els.previous.click();await tick();assert.equal(els['poke-name'].textContent,'pikachu');await run('lookup(1)');assert.equal(els.previous.disabled,true)});
test('favorites persist and can be removed',async()=>{const storage={};let app=boot({storage});await tick();app.els.favorite.click();assert.equal(app.els['favorite-count'].textContent,'1 salvo');assert.equal(app.els.favorite.attributes['aria-pressed'],'true');app=boot({storage});await tick();assert.equal(app.els.favorite.attributes['aria-pressed'],'true');app.els.favorites.children[0].children[1].click();assert.equal(app.els['favorite-count'].textContent,'0 salvos');assert.equal(app.els.favorite.attributes['aria-pressed'],'false')});
test('404 preserves previous valid result',async()=>{const {run,els}=boot();await tick();await run('search(404)');assert.match(els.status.textContent,/não encontrado/);assert.equal(els['poke-name'].textContent,'pikachu')});
test('server failure is not confused with 404',async()=>{const {run,els}=boot();await tick();await run('search("network")');assert.match(els.status.textContent,/Não foi possível/);assert.equal(els.result.attributes['aria-busy'],'false')});
test('missing image fallback and untrusted image URL rejected',async()=>{const {run,els}=boot();await tick();assert.equal(els['image-placeholder'].hidden,false);assert.equal(run('spriteUrl({sprites:{front_default:"https://example.com/a.png"}})'),null)});
test('malformed API payload is handled',async()=>{const {run,els}=boot({fetcher:async()=>({ok:true,json:async()=>({})})});await tick();assert.match(els.status.textContent,/Não foi possível/);assert.equal(els.result.attributes['aria-busy'],'false')});
test('slow earlier response cannot override newer search',async()=>{let resolveOld;const {run,els}=boot({fetcher:url=>url.endsWith('/4')?new Promise(resolve=>{resolveOld=resolve}):Promise.resolve({ok:true,json:async()=>fixture(25,'pikachu')})});await tick();const old=run('search(4)');await run('search(25)');resolveOld({ok:true,json:async()=>fixture(4,'charmander')});await old;assert.equal(els['poke-name'].textContent,'pikachu')});
test('invalid search cancels older response',async()=>{let resolveOld;const {run,els}=boot({fetcher:url=>url.endsWith('/4')?new Promise(resolve=>{resolveOld=resolve}):Promise.resolve({ok:true,json:async()=>fixture()})});await tick();const old=run('search(4)');await run('search("<script>")');resolveOld({ok:true,json:async()=>fixture(4,'charmander')});await old;assert.match(els.status.textContent,/válido/);assert.equal(els['poke-name'].textContent,'pikachu')});
