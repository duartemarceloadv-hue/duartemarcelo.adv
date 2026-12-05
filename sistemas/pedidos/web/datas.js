/* Datas do pedido (decisão do dono, 05/12/2026): pedido em, prazo oficial de entrega, nova previsão de envio, saída informada,
   saída pelo rastreio (a que vale) e entrega. Preenche as colunas da aba Pedidos e monta a linha do tempo da ficha. Só leitura. */
(function(){
"use strict";
var D=window.DH, esc=D.esc, cache={};
function api(d){return D.api('datas',d,D.datasApi)}
function v(s){return s?D.dt(String(s).slice(0,10)):'—'}
function podeLer(){var e=D.eu();return !!e&&!e.ver_como}

// aba Pedidos: completa as células marcadas, sem redesenhar a tela (não tira o foco da busca)
function preenche(){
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
  var h='<section class="sec" id="sec-datas"><div class="sh"><h2>Datas do pedido</h2></div><div class="tabela cartoes sem-borda"><table class="ft"><thead><tr><th>Etapa</th><th>Data</th><th>De onde vem</th></tr></thead><tbody>'+
    linha('Pedido em',v(x.pedido),'data do pedido ao laboratório')+
    linha('Prazo oficial de entrega',v(x.prazo),x.prazo?'previsão de entrega informada na planilha':'sem previsão: conta o prazo do fornecedor',atrasou?(x.entrega?'entregue depois do prazo':'prazo vencido'):'')+
    linha('Nova previsão de envio',v(x.nova),'previsão nova do laboratório na planilha; não muda o prazo')+
    linha('Saída informada',v(x.informada||(x.rast_saida?null:x.saida)),'“Data envio” da planilha')+
    linha('Saída que vale',v(x.saida),x.rast_saida?'rastreio: entrada na transportadora':(x.saida?'informada pelo laboratório (sem rastreio)':'ainda não saiu'),x.informada&&x.informada!==x.saida?'diverge da informada':'')+
    linha('Entrega',v(x.entrega),x.entrega?esc(x.recebido_por||'registrada'):'ainda não confirmada')+
    '</tbody></table></div>';
  var hi=r.historico||[];
  h+='<p class="nota">'+(hi.length?'Mudanças nas datas:':'Nenhuma data foi alterada depois de registrada.')+'</p>';
  if(hi.length) h+='<ul class="arqs">'+hi.map(function(e){return '<li><span class="nm">'+esc(CAMPO[e.campo]||e.campo)+': '+v(e.de)+' → '+v(e.para)+' <small class="fraco">'+D.dtHora(e.em)+' · '+esc(D.porHist(e.por)||e.por||'—')+(e.justificativa?' · '+esc(e.justificativa):'')+'</small></span></li>'}).join('')+'</ul>';
  alvo.insertAdjacentHTML('afterend',h+'</section>');
}
D.datas={lista:lista,ficha:ficha,preenche:preenche};
})();
