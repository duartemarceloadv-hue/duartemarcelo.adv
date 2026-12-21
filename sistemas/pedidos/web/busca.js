/* Busca completa nas telas Pagamentos, Notas e Cadastros (pedido do dono, 05/12/2026): procura em qualquer dado do registro
   e no texto extra do servidor (sócio, responsável, prescritor, produto, arquivos…). Várias palavras juntas restringem. */
(function(){
"use strict";
var D=window.DH, dados={ped:null,cad:null}, pedindo={}, falhou={}, guardado=new WeakMap();
function limpo(t){return String(t==null?'':t).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
function junta(v,l){
  if(v==null||typeof v==='boolean') return l;
  if(typeof v==='object'){for(var k in v) junta(v[k],l);return l}
  var s=String(v); l.push(s);
  if(/^\d{4}-\d{2}-\d{2}/.test(s)) l.push(s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4));
  else if(typeof v==='number') l.push(v.toLocaleString('pt-BR',{minimumFractionDigits:2}));
  return l;
}
// carrega o texto extra uma vez e redesenha a tela quando chegar, devolvendo o cursor à busca
function carrega(tipo){
  if(dados[tipo]||pedindo[tipo]) return;
  pedindo[tipo]=true;
  D.api('busca',tipo==='cad'?{cadastro:true}:{},D.SUPA_BUSCA).then(function(r){
    dados[tipo]=r; falhou[tipo]=false; var f=document.activeElement;
    if(f&&f.type==='search'&&f.id) f.dispatchEvent(new Event('input',{bubbles:true}));
  }).catch(function(){ // falha passageira: não marca como carregado; tenta de novo na próxima busca, após 10 s
    if(D.avisar&&!falhou[tipo]) D.avisar('Busca incompleta: não foi possível carregar sócio, responsável, produto e arquivos. Tentando de novo.');
    falhou[tipo]=true; setTimeout(function(){pedindo[tipo]=false},10000);
  });
}
function casa(q,reg,tipo,chave){
  var alt=String(q||'').split(/;|\s+ou\s+/i).map(limpo).filter(Boolean); if(!alt.length) return true;
  var grupo=tipo==='ped'?'ped':'cad'; carrega(grupo);
  var base=guardado.get(reg); if(base===undefined){base=limpo(junta(reg,[]).join(' | '));guardado.set(reg,base)}
  var d=dados[grupo]||{}, mapa=tipo==='ped'?d.itens:(tipo==='unidade'?d.unidades:d.pessoas);
  var t=base+' | '+limpo(mapa&&mapa[chave]);
  return alt.some(function(x){return x.split(' ').every(function(p){return t.indexOf(p)>=0||(/^[\d.,\/-]+$/.test(p)&&t.replace(/[.\/-]/g,'').indexOf(p.replace(/[.\/-]/g,''))>=0)})});
}
D.acha=casa;
})();
