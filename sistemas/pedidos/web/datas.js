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
// ficha: completa o quadro de andamento desenhado pelo app.js
async function ficha(id){
  if(!podeLer()) return;
  var r; try{r=await api({ids:[id],historico:true})}catch(e){return}
  var x=r.itens[id], quadro=document.getElementById('sec-pedido'), ol=document.getElementById('lt-passos');
  if(!x||!quadro||!ol||D.estado.fichaId!==id||ol.dataset.pronto) return;
  ol.dataset.pronto='1';
  if(x.parecido) quadro.insertAdjacentHTML('beforebegin','<div class="alerta">'+esc(textoDup(x.parecido))+'</div>');
  var en=(x.envios||[]).filter(function(e){return e.entrada||e.programada});
  var prog=en.map(function(e){return e.programada}).filter(Boolean).sort().pop();
  var li=ol.children;
  // saída: de onde vem a data e se a planilha diz outra coisa
  if(x.saida){var s=li[2].querySelector('small');s.innerHTML=[s.innerHTML,x.rast_saida?'entrada na transportadora':'informada pelo laboratório',x.informada&&x.informada!==x.saida?'planilha: '+v(x.informada):''].filter(Boolean).join(' · ')}
  if(x.nova) li[1].insertAdjacentHTML('afterend',passo('Nova previsão',x.nova,'depto. técnico','prev'));
  if(prog) ol.insertAdjacentHTML('beforeend',passo('Programada',prog,'transportadora','prev'));
  var t=document.getElementById('lt-transp');
  if(en.length&&t) t.innerHTML='<div class="lt-rol"><table class="lt-tab"><thead><tr><th>NF</th><th>Entrada</th><th>Programada</th><th>Entrega</th><th>Situação</th></tr></thead><tbody>'+
    en.map(function(e){return '<tr><td><b>'+esc(e.nf)+'</b></td><td>'+v(e.entrada)+'</td><td>'+v(e.programada)+'</td><td>'+v(e.entrega)+'</td><td>'+(atrasoTransp(e)?'<span class="vermelho">transporte atrasou</span>':(e.programada&&e.entrega?'no prazo':(e.entrega?'entregue':'a caminho')))+'</td></tr>'}).join('')+'</tbody></table></div>';
  var al=document.getElementById('lt-alerta');
  if(al&&en.some(atrasoTransp)) al.innerHTML=' <span class="vermelho">· transporte atrasou</span>';
  var hi=r.historico||[], h=document.getElementById('lt-hist');
  if(hi.length&&h) h.className='lt-bloco', h.innerHTML='<div class="lt-cab"><h3>Mudanças nas datas</h3></div><ul class="arqs">'+hi.map(function(e){return '<li><span class="nm">'+esc(CAMPO[e.campo]||e.campo)+': '+v(e.de)+' → '+v(e.para)+' <small class="fraco">'+D.dtHora(e.em)+' · '+esc(D.porHist(e.por)||e.por||'—')+(e.justificativa?' · '+esc(e.justificativa):'')+'</small></span></li>'}).join('')+'</ul>';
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
