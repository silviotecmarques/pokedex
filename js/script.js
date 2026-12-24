'use strict';
const API = 'https://pokeapi.co/api/v2/pokemon/';
const typeLabels = {normal:'Normal',fire:'Fogo',water:'Água',electric:'Elétrico',grass:'Planta',ice:'Gelo',fighting:'Lutador',poison:'Venenoso',ground:'Terra',flying:'Voador',psychic:'Psíquico',bug:'Inseto',rock:'Pedra',ghost:'Fantasma',dragon:'Dragão',dark:'Sombrio',steel:'Aço',fairy:'Fada'};
const statLabels = {hp:'HP',attack:'Ataque',defense:'Defesa','special-attack':'Ataque especial','special-defense':'Defesa especial',speed:'Velocidade'};
const $ = (id) => document.getElementById(id);
const cache = new Map();
let current = null, requestId = 0, controller = null;
let favorites = readFavorites();
function normalizeQuery(value) {
  const query = String(value).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'-');
  if (!query || query.length > 80 || !/^[a-z0-9-]+$/.test(query) || ( /^\d+$/.test(query) && Number(query) < 1)) return null;
  if (/^\d+$/.test(query)) return Number.isSafeInteger(Number(query)) ? String(Number(query)) : null;
  return query;
}
function readFavorites() {
  try {
    const data = JSON.parse(localStorage.getItem('pokedex-favorites-v2') || '[]');
    return Array.isArray(data) ? data.filter(x => Number.isInteger(x?.id) && x.id > 0 && typeof x.name === 'string').slice(0,100) : [];
  } catch { return []; }
}
function persistFavorites() { try {localStorage.setItem('pokedex-favorites-v2',JSON.stringify(favorites));} catch {} }
function setStatus(message,error=false) { $('status').textContent=message; $('status').dataset.error=String(error); }
function node(tag,text,className) {const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function formatName(name) {return name.replace(/-/g,' ');}
function formatMetric(n) {return (n/10).toLocaleString('pt-BR',{maximumFractionDigits:1});}
function spriteUrl(data) {
  const source=data.sprites?.other?.['official-artwork']?.front_default || data.sprites?.front_default;
  try {const url=new URL(source);return url.protocol==='https:' && ['raw.githubusercontent.com','raw.github.com'].includes(url.hostname)?url.href:null;} catch {return null;}
}
function validData(d) {return d && Number.isInteger(d.id) && d.id>0 && typeof d.name==='string' && Array.isArray(d.types) && d.types.every(t=>typeof t?.type?.name==='string') && Array.isArray(d.stats) && d.stats.every(s=>typeof s?.stat?.name==='string' && Number.isFinite(s.base_stat)) && Array.isArray(d.abilities) && d.abilities.every(a=>typeof a?.ability?.name==='string');}
async function search(value) {
  const query=normalizeQuery(value);
  const id=++requestId;
  if(controller)controller.abort();
  if(!query){controller=null;$('result').setAttribute('aria-busy','false');setStatus('Informe um nome ou número válido.',true);return;}
  controller=new AbortController();
  const active=controller;
  setStatus('Consultando a PokéAPI…');
  $('result').setAttribute('aria-busy','true');
  const timer=setTimeout(()=>active.abort(),12000);
  try {
    let data=cache.get(query);
    if(!data){
      const response=await fetch(API+encodeURIComponent(query),{signal:active.signal});
      if(response.status===404)throw new Error('not-found');
      if(!response.ok)throw new Error('network');
      data=await response.json();
      if(!validData(data))throw new Error('invalid');
      cache.set(String(data.id),data);cache.set(data.name,data);cache.set(query,data);
      while(cache.size>300)cache.delete(cache.keys().next().value);
    }
    if(id!==requestId)return;
    render(data);
    setStatus('Pokémon encontrado.');
  }catch(error){
    if(id!==requestId)return;
    setStatus(error.message==='not-found'?'Pokémon não encontrado. Confira o nome ou número.':error.name==='AbortError'?'A consulta demorou demais. Tente novamente.':'Não foi possível consultar a PokéAPI. Verifique sua conexão e tente novamente.',true);
  }finally{
    clearTimeout(timer);
    if(id===requestId){$('result').setAttribute('aria-busy','false');controller=null;}
  }
}
function render(data) {
  current=data;
  $('result').hidden=false;
  $('poke-id').textContent='#'+String(data.id).padStart(4,'0');
  $('poke-name').textContent=formatName(data.name);
  $('height').textContent=Number.isFinite(data.height)?formatMetric(data.height)+' m':'—';
  $('weight').textContent=Number.isFinite(data.weight)?formatMetric(data.weight)+' kg':'—';
  $('experience').textContent=Number.isFinite(data.base_experience)?String(data.base_experience):'—';
  const img=$('poke-image'), placeholder=$('image-placeholder'), url=spriteUrl(data);
  img.alt='Ilustração de '+formatName(data.name);
  img.onload=null;img.onerror=null;img.hidden=true;placeholder.hidden=false;img.removeAttribute('src');
  if(url){img.onload=()=>{img.hidden=false;placeholder.hidden=true;};img.onerror=()=>{img.hidden=true;placeholder.hidden=false;};img.src=url;}
  $('types').replaceChildren(...data.types.map(t=>{const key=t.type.name;const el=node('span',typeLabels[key]||formatName(key),'type');el.dataset.type=key;return el;}));
  $('stats').replaceChildren(...data.stats.map(s=>{
    const row=node('div',undefined,'stat'),bar=node('div',undefined,'bar'),fill=node('span');
    bar.setAttribute('aria-hidden','true');fill.style.width=Math.min(100,Math.max(0,s.base_stat/255*100))+'%';bar.append(fill);
    row.append(node('span',statLabels[s.stat.name]||formatName(s.stat.name)),bar,node('strong',String(s.base_stat)));return row;
  }));
  $('total').textContent=String(data.stats.reduce((sum,s)=>sum+s.base_stat,0));
  $('abilities').replaceChildren(...data.abilities.map(a=>node('li',formatName(a.ability.name)+(a.is_hidden?' (oculta)':''))));
  $('previous').disabled=data.id<=1;
  syncFavorite();
}
function syncFavorite() {
  const saved=!!current&&favorites.some(f=>f.id===current.id);
  $('favorite').setAttribute('aria-pressed',String(saved));
  $('favorite').textContent=saved?'★ Favoritado':'☆ Favoritar';
}
function renderFavorites() {
  $('favorite-count').textContent=favorites.length+' '+(favorites.length===1?'salvo':'salvos');
  if(!favorites.length){$('favorites').replaceChildren(node('p','Nenhum favorito ainda. Salve um Pokémon na ficha.','muted'));return;}
  $('favorites').replaceChildren(...favorites.map(f=>{
    const item=node('div',undefined,'favorite-item'),select=node('button','#'+f.id+' '+formatName(f.name)),remove=node('button','×','remove');
    select.type=remove.type='button';select.addEventListener('click',()=>lookup(f.id));remove.setAttribute('aria-label','Remover '+formatName(f.name));
    remove.addEventListener('click',()=>{favorites=favorites.filter(x=>x.id!==f.id);persistFavorites();renderFavorites();syncFavorite();});item.append(select,remove);return item;
  }));
}
function lookup(id){$('pokemon').value=String(id);return search(id);}
$('search-form').addEventListener('submit',event=>{event.preventDefault();search($('pokemon').value);});
document.querySelectorAll('[data-query]').forEach(button=>button.addEventListener('click',()=>lookup(button.dataset.query)));
$('previous').addEventListener('click',()=>{if(current&&current.id>1)lookup(current.id-1);});
$('next').addEventListener('click',()=>{if(current)lookup(current.id+1);});
$('favorite').addEventListener('click',()=>{
  if(!current)return;
  if(favorites.some(f=>f.id===current.id))favorites=favorites.filter(f=>f.id!==current.id);
  else if(favorites.length<100)favorites.push({id:current.id,name:current.name});
  else{setStatus('Sua coleção atingiu 100 favoritos. Remova um para adicionar outro.',true);return;}
  persistFavorites();renderFavorites();syncFavorite();
});
renderFavorites();
lookup(25);
