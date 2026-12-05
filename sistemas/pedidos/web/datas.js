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
  document.querySelectorAll('[data-de]').forEach(function(s){
    var x=cache[s.dataset.de]; if(!x||s.querySelector('.tr-at')||!(x.envios||[]).some(atrasoTransp)) return;
    s.insertAdjacentHTML('beforeend',' <span class="vermelho tr-at" title="A transportadora passou da data programada">transp.</span>');
  });
  document.querySelectorAll('[data-dn]').forEach(function(s){var x=cache[s.dataset.dn];if(x)s.textContent=v(x.nova)});
  document.querySelectorAll('[data-ds]').forEach(function(s){
    var x=cache[s.dataset.ds]; if(!x||!x.saida) return;
    s.innerHTML=v(x.saida)+(x.rast_saida?'':' <span class="fraco" title="Informada pelo laboratório; sem rastreio">inf.</span>')+
      (x.informada&&x.informada!==x.saida?' <span class="vermelho" title="O laboratório informou '+v(x.informada)+'; vale o rastreio">≠</span>':'');
  });
}
async function lista(ids){
  if(!podeLer()||!ids.length) return;
  try{var r=await api({ids:ids});for(var k in r.itens) cache[k]=r.itens[k];preenche()}catch(e){}
}

var CAMPO={enviado_em:'Pedido em',previsao_envio:'Prazo de entrega',expedido_em:'Saída do laboratório',saida_informada_em:'Saída informada pelo laboratório',recebido_em:'Entrega'};
function linha(nome,data,origem,alerta){
  return '<tr><td class="c1"><b>'+nome+'</b></td><td class="cl num"><span class="rot-m">Data </span>'+data+'</td><td class="cl w100"><span class="rot-m">Origem </span>'+origem+(alerta?' <span class="vermelho">'+alerta+'</span>':'')+'</td></tr>';
}
async function ficha(id){
  if(!podeLer()) return;
  var r; try{r=await api({ids:[id],historico:true})}catch(e){return}
  var x=r.itens[id], alvo=document.getElementById('sec-pedido');
  if(!x||!alvo||D.estado.fichaId!==id||document.getElementById('sec-datas')) return;
  var atrasou=x.prazo&&(x.entrega?x.entrega>x.prazo:x.prazo<D.hoje());
  if(x.parecido) alvo.insertAdjacentHTML('beforebegin','<div class="alerta">'+esc(textoDup(x.parecido))+'</div>');
  var h='<section class="sec" id="sec-datas"><div class="sh"><h2>Datas do pedido</h2></div><div class="tabela cartoes sem-borda"><table class="ft"><thead><tr><th>Etapa</th><th>Data</th><th>De onde vem</th></tr></thead><tbody>'+
    linha('Pedido em',v(x.pedido),'data do pedido ao laboratório')+
    linha('Prazo oficial de entrega',v(x.prazo),x.prazo?'previsão de entrega informada na planilha':'sem previsão: conta o prazo do fornecedor',atrasou?(x.entrega?'entregue depois do prazo':'prazo vencido'):'')+
    linha('Nova previsão de envio',v(x.nova),'previsão do departamento técnico na planilha; não muda o prazo')+
    linha('Saída informada',v(x.informada||(x.rast_saida?null:x.saida)),'“Data envio” da planilha')+
    linha('Saída que vale',v(x.saida),x.rast_saida?'rastreio: entrada na transportadora':(x.saida?'informada pelo laboratório (sem rastreio)':'ainda não saiu'),x.informada&&x.informada!==x.saida?'diverge da informada':'')+
    linha('Entrega',v(x.entrega),x.entrega?esc(x.recebido_por||'registrada'):'ainda não confirmada')+
    '</tbody></table></div>';
  var en=(x.envios||[]).filter(function(e){return e.entrada||e.programada});
  if(en.length) h+='<p class="nota">Envios pela transportadora (um por nota fiscal):</p><div class="tabela cartoes sem-borda"><table class="ft"><thead><tr><th>NF</th><th>Entrada na transportadora</th><th>Data programada</th><th>Entrega</th><th>Transporte</th></tr></thead><tbody>'+
    en.map(function(e){return '<tr><td class="c1"><b>'+esc(e.nf)+'</b></td><td class="cl num"><span class="rot-m">Entrada </span>'+v(e.entrada)+'</td><td class="cl num"><span class="rot-m">Programada </span>'+v(e.programada)+'</td><td class="cl num"><span class="rot-m">Entrega </span>'+v(e.entrega)+'</td><td class="c2">'+(atrasoTransp(e)?'<span class="vermelho">atrasou</span>':(e.programada&&e.entrega?'no prazo':'—'))+'</td></tr>'}).join('')+'</tbody></table></div>';
  var hi=r.historico||[];
  h+='<p class="nota">'+(hi.length?'Mudanças nas datas:':'Nenhuma data foi alterada depois de registrada.')+'</p>';
  if(hi.length) h+='<ul class="arqs">'+hi.map(function(e){return '<li><span class="nm">'+esc(CAMPO[e.campo]||e.campo)+': '+v(e.de)+' → '+v(e.para)+' <small class="fraco">'+D.dtHora(e.em)+' · '+esc(D.porHist(e.por)||e.por||'—')+(e.justificativa?' · '+esc(e.justificativa):'')+'</small></span></li>'}).join('')+'</ul>';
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
