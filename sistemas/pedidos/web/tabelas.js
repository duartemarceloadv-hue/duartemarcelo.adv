/* Todas as tabelas do sistema: clicar no título da coluna ordena (1º clique crescente, 2º decrescente, 3º volta à ordem original);
   a escolha vale enquanto a tela estiver aberta, mesmo ao filtrar; vazios ficam sempre no fim; no computador o cabeçalho das tabelas
   longas fica fixo ao rolar a página. Funciona sozinho em qualquer tabela .tabela com <thead> e sem células mescladas. */
(function(){
'use strict';
var salvo={}; // tela|posição|títulos -> {c: coluna, d: 1 crescente / -1 decrescente}
var cmp=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
var ocupado=false, pend=0;
var VAZIO=/^(—|-|–|\.\.\.|sem itens|nada a fazer|sem etapa|n\/d)?$/i;

function tela(){var t=document.getElementById('tela');return t}
// a linha de filtros fica abaixo dos títulos e não ordena
function titulos(t){var l=[].filter.call(t.tHead.rows,function(r){return !r.classList.contains('filtro')});return l[l.length-1]}
function chave(t,i){
  var ths=[].map.call(titulos(t).cells,function(c){return c.textContent.trim()}).join('|');
  return (location.hash.split('/')[0]||'#')+'|'+i+'|'+ths;
}
function textoCelula(td){
  var c=td.cloneNode(true);
  [].forEach.call(c.querySelectorAll('.rot-m,.rt,.so-d'),function(x){x.remove()});
  return c.textContent.replace(/\s+/g,' ').trim();
}
function valor(txt){
  if(VAZIO.test(txt)) return null;
  var m;
  if((m=/^(\d{2})\/(\d{2})\/(\d{4})(?:[ ,]+(\d{2}):(\d{2}))?$/.exec(txt))) return {n:Date.UTC(+m[3],+m[2]-1,+m[1],+(m[4]||0),+(m[5]||0))};
  if((m=/^(?:R\$\s*)?(-?[\d.]+,\d{1,2})(?:\s*\(.*\))?$/.exec(txt))&&/\d/.test(txt)) return {n:parseFloat(m[1].replace(/\./g,'').replace(',','.'))};
  if(/^-?\d{1,3}(\.\d{3})+$|^-?\d+$/.test(txt)) return {n:parseFloat(txt.replace(/\./g,''))};
  return {s:txt};
}
// col: posição da coluna ou, na lista de Pedidos agrupada, 'k12' = o campo 12 (da visão de 23 colunas) dentro da célula agrupada
function celulaDe(tr,col){return typeof col==='string'?tr.querySelector('[data-k="'+col.slice(1)+'"]'):tr.cells[col]}
function ordena(t,col,dir){
  var tb=t.tBodies[0]; if(!tb) return;
  var linhas=[].slice.call(tb.rows), itens=linhas.map(function(tr){var c=celulaDe(tr,col);return {tr:tr,v:c?valor(textoCelula(c)):null,i:+tr.dataset.i0}});
  itens.sort(function(a,b){
    var x=a.v,y=b.v;
    if(dir===0) return a.i-b.i;
    if(!x&&!y) return a.i-b.i;
    if(!x) return 1; if(!y) return -1;               // vazios sempre no fim
    var r;
    if(x.n!==undefined&&y.n!==undefined) r=x.n-y.n;
    else r=cmp.compare(x.s!==undefined?x.s:String(x.n),y.s!==undefined?y.s:String(y.n));
    return r?r*dir:a.i-b.i;
  });
  itens.forEach(function(o){tb.appendChild(o.tr)});
}
function marca(t,col,dir){
  document.dispatchEvent(new CustomEvent('dh-ordem',{detail:{t:t}}));
  [].forEach.call(titulos(t).cells,function(th,i){
    if(!th.classList.contains('ord')) return;
    if(i===col&&dir) th.setAttribute('aria-sort',dir>0?'ascending':'descending'); else th.removeAttribute('aria-sort');
  });
}
function melhora(t,i){
  if(t.dataset.ord==='1'||!t.tHead||!t.tBodies[0]) return;
  var hr=titulos(t), n=hr.cells.length;
  var linhas=[].slice.call(t.tBodies[0].rows);
  if(linhas.length<2) return;
  // só tabelas "retas": toda linha com o mesmo nº de células do cabeçalho (sem colspan nem linhas de detalhe)
  if(!linhas.every(function(tr){return tr.cells.length===n})) return;
  t.dataset.ord='1';
  linhas.forEach(function(tr,k){tr.dataset.i0=k});
  [].forEach.call(hr.cells,function(th){
    if(th.textContent.trim()===''||th.classList.contains('sel-c')||th.classList.contains('gm')||th.colSpan>1) return;
    th.classList.add('ord'); th.tabIndex=0; th.setAttribute('role','columnheader');
    th.title=(th.title?th.title+' · ':'')+'Clique para ordenar';
  });
  if(linhas.length>=8) t.parentElement.classList.add('fixa');
  var k=chave(t,i), s=salvo[k];
  t.dataset.k=k;
  if(s){ordena(t,s.c,s.d);marca(t,s.c,s.d)}
}
// o bloco do alto de toda tela (aviso, título, contagem, botões, faixa de atenção, filtros) fica fixo ao rolar a página,
// junto com o título das colunas (computador). Se o bloco ficar alto demais (ex.: aviso aberto), ele volta a rolar com a página.
var TOPO=['tit','atual','filtros','faixa-atencao','aviso-termos','acoes-f','barra-marcados'];
function eTopo(el){return !!el&&(el.id==='cont-filtro'||TOPO.some(function(c){return el.classList.contains(c)}))}
function mede(w){
  var r=tela(); if(!r||!w.isConnected) return;
  var h=Math.ceil(w.getBoundingClientRect().height), solto=h>window.innerHeight*0.45;
  w.classList.toggle('solto',solto);
  r.style.setProperty('--fh',(solto?0:h)+'px');
}
var roTopo=window.ResizeObserver?new ResizeObserver(function(es){es.forEach(function(e){mede(e.target)})}):null;
function fixaTopo(r){
  var el=r.firstElementChild, lista=[];
  while(eTopo(el)||(el&&el.classList.contains('fx-topo'))){lista.push(el);el=el.nextElementSibling}
  var w=lista.filter(function(x){return x.classList.contains('fx-topo')})[0];
  var soltos=lista.filter(function(x){return !x.classList.contains('fx-topo')});
  if(!w){
    // tela sem bloco do alto (ex.: ficha da receita): zera a altura herdada da tela anterior, senão o título das colunas para no meio da lista
    if(!soltos.some(function(x){return x.classList.contains('tit')})){r.style.setProperty('--fh','0px');return}
    w=document.createElement('div'); w.className='fx-topo'; r.insertBefore(w,soltos[0]);
    if(roTopo) roTopo.observe(w);
  }
  if(!soltos.length) return;
  // o que entrou depois (ex.: aviso acima, contagem do filtro abaixo) vai para dentro do bloco, na mesma ordem
  var antes=soltos.filter(function(x){return x.compareDocumentPosition(w)&Node.DOCUMENT_POSITION_FOLLOWING});
  antes.reverse().forEach(function(x){w.insertBefore(x,w.firstChild)});
  soltos.forEach(function(x){if(antes.indexOf(x)<0) w.appendChild(x)});
  mede(w);
}
function varre(){
  var r=tela(); if(!r) return;
  ocupado=true;
  try{[].forEach.call(r.querySelectorAll('.tabela > table'),function(t,i){melhora(t,i)});fixaTopo(r)}finally{ocupado=false}
}
function agenda(){if(pend) return; pend=requestAnimationFrame(function(){pend=0;varre()})}
function clique(th){
  var t=th.closest('table'); if(!t||!t.dataset.k) return;
  var col=th.cellIndex, k=t.dataset.k, s=salvo[k], dir;
  if(!s||s.c!==col) dir=1; else dir=s.d===1?-1:(s.d===-1?0:1);
  if(dir===0) delete salvo[k]; else salvo[k]={c:col,d:dir};
  ocupado=true; try{ordena(t,col,dir);marca(t,col,dir)}finally{ocupado=false}
}
// lista de Pedidos agrupada: o menu do título escolhe o campo e o sentido (1 crescente, -1 decrescente; o mesmo de novo desfaz)
window.DHTab={
  estado:function(t){var s=t&&t.dataset.k?salvo[t.dataset.k]:null;return s?{c:s.c,d:s.d}:null},
  ordenaCampo:function(t,k,dir){
    if(!t||!t.dataset.k) return;
    var kk=t.dataset.k, s=salvo[kk], c='k'+k;
    if(s&&s.c===c&&s.d===dir) dir=0;
    if(dir===0) delete salvo[kk]; else salvo[kk]={c:c,d:dir};
    ocupado=true; try{ordena(t,c,dir);marca(t,c,dir)}finally{ocupado=false}
  }
};
document.addEventListener('click',function(e){
  var th=e.target.closest&&e.target.closest('th.ord'); if(th) clique(th);
});
document.addEventListener('keydown',function(e){
  if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('th.ord')){e.preventDefault();clique(e.target)}
});
// escolher a "Ordem" do filtro de Pedidos desfaz a ordem feita pelo título
document.addEventListener('change',function(e){
  if(e.target&&e.target.dataset&&e.target.dataset.pf==='pOrdem'){Object.keys(salvo).forEach(function(k){if(k.indexOf('#pedidos')===0)delete salvo[k]})}
},true);
var alvo=document.getElementById('tela');
function liga(){
  alvo=document.getElementById('tela'); if(!alvo) return;
  new MutationObserver(function(){if(!ocupado)agenda()}).observe(alvo,{childList:true,subtree:true});
  agenda();
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',liga); else liga();
})();
