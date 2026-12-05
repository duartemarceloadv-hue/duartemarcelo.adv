/* Datas do pedido (decisão do dono, 05/12/2026): pedido em, prazo oficial de entrega, nova previsão de envio, saída informada,
   saída pelo rastreio (a que vale) e entrega. Preenche as colunas da aba Pedidos e monta a linha do tempo da ficha. Só leitura. */
(function(){
"use strict";
var D=window.DH, esc=D.esc, cache={}, cols={};
var traco='<span class="fraco">—</span>';
function baixa(n,t){if(!t) return traco; return n>=t?'<span class="verde">baixado</span>':(n?n+' de '+t:'<span class="vermelho">falta</span>')}
var CEL={
  nova:function(x){return x.nova?v(x.nova):traco},
  forma:function(x){return x.forma?esc(x.forma):traco},
  plan:function(x){return baixa(x.plan_n,x.plan_t)}, plan_d:function(x){return x.plan_d?v(x.plan_d):traco},
  omie:function(x){return baixa(x.omie_n,x.omie_t)}, omie_d:function(x){return x.omie_d?v(x.omie_d):traco},
  dh:function(x){return baixa(x.dh_n,x.total)}, dh_d:function(x){return x.dh_d?v(x.dh_d):traco},
  parc:function(x){return x.total?x.pagas+' de '+x.total+' pagas':traco},
  prox:function(x){return x.prox?(x.prox<D.hoje()?'<b class="vermelho">'+v(x.prox)+'</b>':v(x.prox)):traco},
  nf_omie:function(x){return !x.nfs?traco:(x.nf_omie>=x.nfs?'sim':(x.nf_omie?x.nf_omie+' de '+x.nfs:'<span class="vermelho">não</span>'))},
  nf_arq:function(x){return !x.nfs?traco:(x.nf_arq>=x.nfs?'sim':(x.nf_arq?x.nf_arq+' de '+x.nfs:'<span class="vermelho">não</span>'))},
  conf:function(x){if(!x.nfs) return 'sem nota'; if(x.conf===true||x.decisao==='aceita') return '<span class="verde">'+(x.conf===true?'bate':'aceita')+'</span>'; if(x.conf===false) return '<span class="vermelho">não bate</span>'; return 'não conferida'}
};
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
  // colunas completadas depois (lista por coluna)
  document.querySelectorAll('[data-c]').forEach(function(el){var x=cols[el.dataset.id];if(x)el.innerHTML=CEL[el.dataset.c](x)});
}
async function lista(ids){
  if(!podeLer()||!ids.length) return;
  api({ids:ids,colunas:true}).then(function(c){for(var k in c.itens) cols[k]=c.itens[k];preenche()}).catch(function(){document.querySelectorAll('[data-c]').forEach(function(el){if(el.textContent==='…')el.textContent='—'})});
  try{var r=await api({ids:ids});for(var k in r.itens) cache[k]=r.itens[k];preenche()}catch(e){}
}

var CAMPO={enviado_em:'Pedido em',previsao_envio:'Prazo de entrega',expedido_em:'Saída do laboratório',saida_informada_em:'Saída informada pelo laboratório',recebido_em:'Entrega'};
function passo(nome,data,nota,classe){
  return '<li class="'+(classe||'')+(data?'':' sem')+'"><span class="n">'+nome+'</span><b>'+v(data)+'</b><small>'+nota+'</small></li>';
}
// ficha: completa o quadro de andamento desenhado pelo app.js
async function ficha(id){
  if(!podeLer()) return;
  var r; try{r=await api({ids:[id]})}catch(e){return}
  var x=r.itens[id], quadro=document.getElementById('sec-pedido'), ol=document.getElementById('lt-passos');
  if(!x||!quadro||!ol||D.estado.fichaId!==id||ol.dataset.pronto) return;
  ol.dataset.pronto='1';
  if(x.parecido) quadro.insertAdjacentHTML('beforebegin','<div class="alerta">'+esc(textoDup(x.parecido))+'</div>');
  var en=(x.envios||[]).filter(function(e){return e.entrada||e.programada});
  var prog=en.map(function(e){return e.programada}).filter(Boolean).sort().pop();
  var li=ol.children;
  // saída: de onde vem a data e se a planilha diz outra coisa
  if(x.saida){var s=li[2].querySelector('small');s.innerHTML=[s.innerHTML,x.rast_saida?'data em que a transportadora recebeu':'data informada pelo laboratório',x.informada&&x.informada!==x.saida?'o laboratório informou '+v(x.informada):''].filter(Boolean).join(' · ')}
  if(x.nova) li[1].insertAdjacentHTML('afterend',passo('Nova previsão de envio',x.nova,'informada pelo departamento técnico','prev'));
  if(prog){var atr=en.some(atrasoTransp);ol.lastElementChild.insertAdjacentHTML('beforebegin',passo('Entrega programada pela transportadora',prog,atr?'a transportadora não cumpriu esta data':(x.saida&&prog>=x.saida?D.plural(Math.round((Date.parse(prog)-Date.parse(x.saida))/864e5),'dia','dias')+' depois da saída do laboratório':''),atr?'ruim':'prev'))}
}
// rascunho aberto na tela de pedido: o aviso de possível duplicidade aparece no topo (novo-pedido.js chama ao desenhar)
async function avisaRascunho(){
  var m=location.hash.match(/^#novo-pedido\/([0-9a-f-]{36})$/i); if(!m||!podeLer()) return;
  var x=cache[m[1]];
  if(!x){try{x=(await api({ids:[m[1]]})).itens[m[1]]}catch(e){return}}
  var alvo=document.getElementById('tela');
  if(x&&x.parecido&&alvo&&location.hash===m[0]&&!alvo.querySelector('.dup-av')) alvo.insertAdjacentHTML('afterbegin','<div class="alerta dup-av">'+esc(textoDup(x.parecido))+'</div>');
}
// Início: cartão "Diferenças com a planilha"
var NOME={pedido:'Data do pedido',prazo:'Prazo de entrega',saida:'Data de saída',nf:'Nota fiscal',valor:'Valor'};
async function inicio(){
  if(!podeLer()) return;
  var r; try{r=await api({planilha:true})}catch(e){return}
  var tela=document.getElementById('tela');
  if(!tela||D.estado.tela!=='inicio'||document.getElementById('dif-plan')||!r.itens||!r.itens.length) return;
  var decidir=function(x){return !x.decisao&&!x.nf_confirma};
  var l=r.itens.slice().sort(function(a,b){return (decidir(b)?1:0)-(decidir(a)?1:0)}), n=l.filter(decidir).length;
  var val=function(c,s){if(s==null||s==='') return '—'; if(c==='valor') return Number(s).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); return c==='nf'?esc(s):v(s)};
  var sit=function(x){return decidir(x)?'<span class="vermelho">falta decidir</span>':(x.decisao==='aceita'?'diferença já aceita':(x.decisao==='cobrar_lab'?'marcada para cobrar o laboratório':'a nota fiscal confirma o sistema'))};
  tela.insertAdjacentHTML('beforeend','<details id="dif-plan" class="dif-plan"><summary><b>Diferenças com a planilha do laboratório</b> — '+D.plural(n,'pedido a decidir','pedidos a decidir')+' · '+(l.length-n)+' já resolvidas</summary>'+
    '<div class="lt-rol"><table class="lt-tab"><thead><tr><th>Nº DH</th><th>Unidade</th><th>O que difere</th><th>No sistema</th><th>Na planilha</th><th>Situação</th></tr></thead><tbody>'+
    l.map(function(x){return '<tr class="lp" data-p="'+esc(x.id)+'" tabindex="0"><td><b>'+esc(x.num)+'</b></td><td>'+esc(x.un)+'</td><td>'+(NOME[x.campo]||esc(x.campo))+'</td><td>'+val(x.campo,x.sistema)+'</td><td>'+val(x.campo,x.planilha)+'</td><td>'+sit(x)+'</td></tr>'}).join('')+
    '</tbody></table></div><p class="nota">Conferência feita em '+D.dtHora(l[0].em)+'; repete todo dia às 07:05. Clique no pedido para abrir.</p></details>');
}
D.datas={inicio:inicio,avisaRascunho:avisaRascunho,lista:lista,ficha:ficha,preenche:preenche};
})();
