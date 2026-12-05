/* Datas do pedido (decisão do dono, 05/12/2026): pedido em, prazo oficial de entrega, nova previsão de envio, saída informada,
   saída pelo rastreio (a que vale) e entrega. Preenche as colunas da aba Pedidos e monta a linha do tempo da ficha. Só leitura. */
(function(){
"use strict";
var D=window.DH, esc=D.esc, cache={};
function api(d){return D.api('datas',d,D.datasApi)}
function v(s){return s?D.dt(String(s).slice(0,10)):'—'}
// atraso da transportadora: envio que chegou depois da Data Programada (ou ainda não chegou e ela já passou)
function atrasoTransp(e){return !!e.programada&&(e.entrega?e.entrega>e.programada:!!e.entrada&&e.programada<D.hoje())}
function podeLer(){var e=D.eu();return !!e&&!e.ver_como}

function textoDup(d){return 'Pode já ter sido enviado: a planilha tem o pedido '+d.lab+' ('+d.dh+', '+v(d.enviado)+') da mesma unidade e quantidade. Confira antes de enviar.'}

// aba Pedidos: completa as células marcadas, sem redesenhar a tela (não tira o foco da busca)
function preenche(){
  document.querySelectorAll('tr[data-p]').forEach(function(tr){
    var x=cache[tr.dataset.p], c=tr.querySelector('.c1 .c2l')||tr.querySelector('.c1'); if(!x||!x.parecido||!c||c.querySelector('.dup')) return;
    c.insertAdjacentHTML('beforeend',' <span class="vermelho dup" title="'+esc(textoDup(x.parecido))+'">dup.?</span>');
  });
  // coluna Saída: enquanto não saiu, mostra a nova previsão de envio em cinza
  document.querySelectorAll('[data-ds]').forEach(function(s){
    var x=cache[s.dataset.ds]; if(!x) return;
    if(x.saida) s.textContent=v(x.saida);
    else if(x.nova) s.innerHTML='<span class="fraco" title="Nova previsão de envio (departamento técnico)">prev. '+v(x.nova).slice(0,5)+'</span>';
  });
}
async function lista(ids){
  if(!podeLer()||!ids.length) return;
  try{var r=await api({ids:ids});for(var k in r.itens) cache[k]=r.itens[k];preenche()}catch(e){}
}

var CAMPO={enviado_em:'Pedido em',previsao_envio:'Prazo de entrega',expedido_em:'Saída do laboratório',saida_informada_em:'Saída informada pelo laboratório',recebido_em:'Entrega'};
function passo(nome,data,nota,classe){
  return '<li class="'+(classe||'')+(data?'':' sem')+'"><span class="n">'+nome+'</span><b>'+v(data)+'</b><small>'+nota+'</small></li>';
}
async function ficha(id){
  if(!podeLer()) return;
  var r; try{r=await api({ids:[id],historico:true})}catch(e){return}
  var x=r.itens[id], alvo=document.getElementById('sec-pedido');
  if(!x||!alvo||D.estado.fichaId!==id||document.getElementById('sec-datas')) return;
  var atrasou=x.prazo&&(x.entrega?x.entrega>x.prazo:x.prazo<D.hoje());
  var dias=atrasou?Math.round((Date.parse(x.entrega||D.hoje())-Date.parse(x.prazo))/864e5):0;
  var en=(x.envios||[]).filter(function(e){return e.entrada||e.programada});
  var diverge=x.informada&&x.informada!==x.saida;
  var passos=[
    [x.pedido,passo('Pedido',x.pedido,'ao laboratório','feito')],
    [x.prazo,passo('Prazo oficial',x.prazo,x.prazo?(atrasou?'venceu':'do laboratório'):'não informado',atrasou?'ruim':'')],
    [x.saida,passo('Saída',x.saida,x.saida?(x.rast_saida?'entrada na transportadora':'informada pelo laboratório')+(diverge?'<br>planilha: '+v(x.informada):''):'ainda não saiu',x.saida?'feito':'')],
    [x.entrega,passo('Entrega',x.entrega,x.entrega?esc(x.recebido_por||'registrada'):(en.length===1&&en[0].programada?'programada '+v(en[0].programada):'ainda não confirmada'),x.entrega?'bom':'')]];
  if(x.nova) passos.splice(2,0,[x.nova,passo('Nova previsão',x.nova,'departamento técnico','prev')]);
  // em ordem de data; etapas sem data ficam no fim
  passos.sort(function(a,b){return !a[0]&&!b[0]?0:!a[0]?1:!b[0]?-1:a[0]<b[0]?-1:a[0]>b[0]?1:0});
  var h='<section class="sec" id="sec-datas"><div class="sh"><h2>Datas do pedido</h2>'+(atrasou?'<span class="vermelho">'+(x.entrega?'Entregue ':'Atrasado ')+D.plural(dias,'dia','dias')+(x.entrega?' depois do prazo':' além do prazo')+'</span>':'')+'</div>'+
    '<ol class="linha-tempo">'+passos.map(function(p){return p[1]}).join('')+'</ol>';
  if(en.length) h+='<ul class="lt-envios">'+en.map(function(e){return '<li><b>NF '+esc(e.nf)+'</b> entrada '+v(e.entrada)+' · programada '+v(e.programada)+' · entrega '+v(e.entrega)+(atrasoTransp(e)?' · <span class="vermelho">transporte atrasou</span>':(e.programada&&e.entrega?' · transporte no prazo':''))+'</li>'}).join('')+'</ul>';
  var hi=r.historico||[];
  if(hi.length) h+='<details class="lt-hist"><summary>Mudanças nas datas ('+hi.length+')</summary><ul class="arqs">'+hi.map(function(e){return '<li><span class="nm">'+esc(CAMPO[e.campo]||e.campo)+': '+v(e.de)+' → '+v(e.para)+' <small class="fraco">'+D.dtHora(e.em)+' · '+esc(D.porHist(e.por)||e.por||'—')+(e.justificativa?' · '+esc(e.justificativa):'')+'</small></span></li>'}).join('')+'</ul></details>';
  alvo.insertAdjacentHTML('afterend',h+'</section>');
}
// rascunho aberto na tela de pedido: o aviso de possível duplicidade aparece no topo (novo-pedido.js chama ao desenhar)
async function avisaRascunho(){
  var m=location.hash.match(/^#novo-pedido\/([0-9a-f-]{36})$/i); if(!m||!podeLer()) return;
  var x=cache[m[1]];
  if(!x){try{x=(await api({ids:[m[1]]})).itens[m[1]]}catch(e){return}}
  var alvo=document.getElementById('tela');
  if(x&&x.parecido&&alvo&&location.hash===m[0]&&!alvo.querySelector('.dup-av')) alvo.insertAdjacentHTML('afterbegin','<div class="alerta dup-av">'+esc(textoDup(x.parecido))+'</div>');
}
D.datas={avisaRascunho:avisaRascunho,lista:lista,ficha:ficha,preenche:preenche};
})();
