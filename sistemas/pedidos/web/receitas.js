/* Laboratórios › Receitas do mês e Termos (módulo em arquivo próprio, carregado pela casca).
   Receitas: média dos últimos 1, 2 ou 3 pedidos de cada unidade no laboratório (0025); só por botão "Gerar receitas do mês", sem rotina agendada.
   Fluxo: Rascunho → Gerada → Enviada ao RT (só marca; o sistema não envia e-mail). */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s,r){return (r||document).querySelector(s)}, esc=D.esc;
var ST={rascunho:['Rascunho','n'],gerada:['Gerada','i'],enviada_rt:['Enviada ao RT','s'],cancelada:['Cancelada','n']};
var MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function nomeMes(m){var p=String(m||'').split('-');return p.length<2?m:MESES[+p[1]-1]+'/'+p[0]}
function somaMes(m,n){var p=m.split('-'),d=new Date(Date.UTC(+p[0],+p[1]-1+n,1));return d.toISOString().slice(0,7)}
function qtd(v){return v==null?'—':Number(v).toLocaleString('pt-BR')}
function mesCurto(m){return MESES[+String(m).split('-')[1]-1].slice(0,3)}
// "set–nov" a partir do período do cálculo (datas AAAA-MM-DD)
function perCurto(p){if(!p||!p.de)return '';var a=p.de.slice(0,7),b=p.ate.slice(0,7);return a===b?mesCurto(a):mesCurto(a)+'–'+mesCurto(b)}
function labNome(id){var ls=(est.dados&&est.dados.labs)||[],l=ls.filter(function(x){return x.id===id})[0];return id==='CP'?'Centro Paulista':(l?l.nome:id==='INJ'?'Injemed':id)}
function labsLista(){var ls=(est.dados&&est.dados.labs)||[];return ls.length?ls:[{id:'CP',nome:'Centro Paulista'},{id:'INJ',nome:'Injemed'}]}
function optsLab(cur){return labsLista().map(function(l){return D.opt(l.id,labNome(l.id),cur)}).join('')}
var ARRED='Arredondamento sempre para cima: Centro Paulista de 50 em 50; Injemed até o inteiro (não existe fração de ampola).';
var est={lab:'CP',mes:'',sit:'',orig:'',ass:'',marc:{},dados:null,ficha:null,termos:null,gerar:null,gOpc:null,tLab:'',tReg:''};
// quem assina: definido na receita, RT do termo (definido ao gerar) ou sem termo
var ASS={definido:'Definido na receita',rt:'RT do termo (ao gerar)',semtermo:'Sem termo com o laboratório'};
function assDe(r){return r.prescritor?'definido':(r.rt_termo?'rt':'semtermo')}
function podeGerar(){var d=est.dados,eu=D.eu()||{};return !!(d&&(d.pode_gerar!==undefined?d.pode_gerar:(eu.receitas_gravar&&eu.todas!==false)))}
// linhas da lista: receitas do mês + unidades ativas ainda sem receita no mês
function linhas(){
  var d=est.dados; if(!d) return [];
  return d.receitas.concat((d.sem_receita||[]).map(function(u){return {sem:true,id:'',unidade_id:u.unidade_id,unidade:u.unidade,status:'sem',rt_termo:u.rt_termo,prescritor:null}}));
}
// só rascunho ou unidade sem receita pode ser gerada de novo; gerada/enviada ao RT não muda
function marcavel(r){return podeGerar()&&(r.sem||r.status==='rascunho')}
function marcadas(){return linhas().filter(function(r){return marcavel(r)&&est.marc[r.unidade_id]})}

/* ---------- lista ---------- */
function telaLista(){
  var d=est.dados, pg=podeGerar();
  var mes=est.mes||(d&&d.mes)||D.hoje().slice(0,7);
  var ac=pg||(D.eu()||{}).receitas_gravar?'<button type="button" class="btn pri" id="rec-gerar">Gerar receitas do mês</button>':'';
  var linha='';
  if(d){var c=d.contagem||{},ns=(d.sem_receita||[]).filter(function(u){return !D.estado.unidade||u.unidade_id===D.estado.unidade}).length;
    linha=D.plural(d.receitas.length,'receita','receitas')+' de '+nomeMes(mes)+' · '+labNome(est.lab)+Object.keys(ST).filter(function(k){return c[k]}).map(function(k){return ' · '+ST[k][0]+': '+c[k]}).join('')+(ns?' · '+D.plural(ns,'unidade sem receita','unidades sem receita'):'')+(D.escopoTxt()?' · '+D.escopoTxt():'')}
  var h=D.titulo('Receitas do mês',ac,linha);
  var meses=[];[somaMes(D.hoje().slice(0,7),1),D.hoje().slice(0,7)].concat((d&&d.meses)||[]).forEach(function(m){if(meses.indexOf(m)<0)meses.push(m)});
  meses.sort().reverse();
  var l=linhas().filter(function(r){
    if(D.estado.unidade&&r.unidade_id!==D.estado.unidade) return false;
    if(est.sit&&r.status!==est.sit) return false;
    if(est.orig&&(r.sem||(est.orig==='antigo')!==!!r.legado)) return false;
    if(est.ass&&assDe(r)!==est.ass) return false;
    return true});
  var lm=l.filter(marcavel), todas=lm.length&&lm.every(function(r){return est.marc[r.unidade_id]});
  h+='<div class="filtros">'+D.campo('Laboratório','<select class="sel" id="rec-lab">'+optsLab(est.lab)+'</select>')+D.campo('Mês','<select class="sel" id="rec-mes">'+meses.map(function(m){return D.opt(m,nomeMes(m),mes)}).join('')+'</select>')+
    D.campo('Situação','<select class="sel" id="rec-sit">'+D.opt('','Todas',est.sit)+Object.keys(ST).map(function(k){return D.opt(k,ST[k][0],est.sit)}).join('')+D.opt('sem','Sem receita no mês',est.sit)+'</select>')+
    D.campo('Origem','<select class="sel" id="rec-orig">'+D.opt('','Todas',est.orig)+D.opt('antigo','Sistema antigo',est.orig)+D.opt('novo','Sistema novo',est.orig)+'</select>')+
    D.campo('Quem assina','<select class="sel" id="rec-ass">'+D.opt('','Todos',est.ass)+Object.keys(ASS).map(function(k){return D.opt(k,ASS[k],est.ass)}).join('')+'</select>')+
    ((est.sit||est.orig||est.ass)?'<button type="button" class="botao sec mini" id="rec-limpar">Limpar filtros</button>':'')+
    (d&&lm.length?'<label class="campo chk"><input type="checkbox" id="rec-todas"'+(todas?' checked':'')+'><span>Marcar todas que podem ser geradas ('+lm.length+')</span></label>':'')+'</div>';
  if(!d) return h+'<div class="tabela"><div class="vazio">Carregando as receitas…</div></div>';
  h+='<div class="tabela cartoes com-sel"><table><thead><tr><th class="sel-c"></th><th>Unidade</th><th>Situação</th><th>Origem</th><th>Quem assina</th><th>Assinatura</th><th class="r">Produtos</th><th class="r">Total (unid.)</th><th>Ajustes</th>'+(pg?'<th>Gerar</th>':'')+'</tr></thead><tbody>';
  if(!l.length) h+='<tr><td colspan="'+(pg?10:9)+'" class="vazio">'+(linhas().length?'Nenhuma receita com esses filtros.':'Nenhuma receita de '+esc(nomeMes(mes))+' do '+esc(labNome(est.lab))+'. '+(pg?'Use “Gerar receitas do mês”.':''))+'</td></tr>';
  l.forEach(function(r){
    var a=assDe(r), nome=r.prescritor||r.rt_termo, mk=marcavel(r), sem=r.sem;
    h+='<tr'+(sem?'':' class="lp" data-rec="'+esc(r.id)+'" tabindex="0"')+'><td class="sel-c">'+(mk?'<input type="checkbox" data-rec-sel="'+esc(r.unidade_id)+'" aria-label="Marcar '+esc(r.unidade)+'"'+(est.marc[r.unidade_id]?' checked':'')+'>':'')+'</td>'+
      '<td class="c1"><b>'+esc(r.unidade)+'</b></td>'+
      '<td class="c2">'+(sem?D.tag(['Sem receita no mês','a']):D.tag(ST[r.status]||[r.status,'n']))+'</td>'+
      '<td class="cl'+(sem?' vz':'')+'"><span class="rot-m">Origem </span>'+(sem?'<span class="fraco">—</span>':(r.legado?'Sistema antigo':'Sistema novo'))+'</td>'+
      '<td class="cl'+(nome?'':' vz')+'"><span class="rot-m">Quem assina </span>'+(nome?esc(nome):'<span class="fraco">—</span>')+'</td>'+
      '<td class="cl"><span class="rot-m">Assinatura </span>'+(a==='semtermo'?'<span class="nao">'+ASS[a]+'</span>':(a==='rt'?'<span class="fraco">'+ASS[a]+'</span>':ASS[a]))+'</td>'+
      '<td class="cl r num'+(sem?' vz':'')+'"><span class="rot-m">Produtos </span>'+(sem?'<span class="fraco">—</span>':(r.itens||(r.sem_pedidos?'<span class="fraco">sem pedidos no período</span>':'0')))+'</td>'+
      '<td class="cl r num'+(sem?' vz':'')+'"><span class="rot-m">Total </span>'+(sem?'<span class="fraco">—</span>':qtd(r.total))+'</td>'+
      '<td class="cl'+(sem?' vz':'')+'"><span class="rot-m">Ajustes </span>'+(sem?'<span class="fraco">—</span>':(r.ajustados?D.plural(r.ajustados,'produto ajustado','produtos ajustados'):'<span class="fraco">nenhum</span>'))+'</td>'+
      (pg?'<td class="cl'+(mk?'':' vz')+'">'+(mk?(sem?'<button type="button" class="botao sec mini" data-rec-un="'+esc(r.unidade_id)+'">Gerar só esta</button>':'<button type="button" class="botao sec mini" data-rec="'+esc(r.id)+'">Abrir ficha</button>'):'<span class="fraco">—</span>')+'</td>':'')+'</tr>';
  });
  h+='</tbody></table></div>';
  var mc=marcadas();
  if(mc.length) h+='<div class="lote" id="rec-lote"><span>'+D.plural(mc.length,'unidade marcada','unidades marcadas')+' · '+esc(nomeMes(mes))+'</span><button type="button" class="botao sec mini" id="rec-desmarcar">Desmarcar</button><button type="button" class="botao mini" id="rec-gerar-marc">Gerar as marcadas</button></div>';
  return h;
}
function redesenha(){var y=window.scrollY;$('#tela').innerHTML=telaLista();window.scrollTo(0,y)}
async function carregarLista(){
  est.dados=null; if(D.estado.tela==='receitas') $('#tela').innerHTML=telaLista();
  try{var d=await D.api('receitas',{mes:est.mes||undefined,lab:est.lab});est.dados=d;if(!est.mes)est.mes=d.mes;if(d.lab)est.lab=d.lab;if(D.estado.tela==='receitas')$('#tela').innerHTML=telaLista()}
  catch(x){if(D.estado.tela==='receitas'&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}

/* ---------- ficha ---------- */
function saiTag(q){return q>0?'<span class="selo s">sai</span>':'<span class="selo n">não sai</span>'}
// linhas da ficha: todos os produtos ativos do laboratório + itens que a receita já tem de produto que saiu do catálogo
function ItensFicha(d){
  var it={}; d.itens.forEach(function(x){it[x.produto_id]=x});
  var l=d.produtos.map(function(p){var x=it[p.id]||{};delete it[p.id];return {id:p.id,descricao:p.descricao,qtd:x.qtd||0,media:x.media!=null?x.media:p.media,ajustado:x.ajustado,ajuste_justificativa:x.ajuste_justificativa,ajustado_por:x.ajustado_por}});
  Object.keys(it).forEach(function(k){var x=it[k];l.push({id:k,descricao:x.descricao,qtd:x.qtd||0,media:x.media,ajustado:x.ajustado,ajuste_justificativa:x.ajuste_justificativa,ajustado_por:x.ajustado_por})});
  return l.sort(function(a,b){return a.descricao.localeCompare(b.descricao,'pt-BR')});
}
function bDocs(d){var r=d.receita;return (d.pode_gravar&&r.status!=='cancelada'&&D.podeCriar&&D.podeCriar())?'<button type="button" class="botao sec" id="rec-doc-docx" data-fmt="docx">Gerar receita em Word</button><button type="button" class="botao sec" id="rec-doc-pdf" data-fmt="pdf">Gerar receita em PDF</button>':''}
// recalcula "sai/não sai", total e nº de produtos enquanto se digita
function atualizaRq(){
  var n=0,t=0;
  [].forEach.call(document.querySelectorAll('#rq-corpo tr[data-prod]'),function(tr){
    var i=tr.querySelector('.rq-q'),v=i?(i.value.trim()===''?0:D.numBR(i.value)):Number((tr.querySelector('td.r:nth-child(3)')||{}).textContent)||0;
    if(isNaN(v)||v<0)v=0; if(v>0){n++;t+=v}
    var c=tr.querySelector('[data-sai]'); if(c)c.innerHTML=saiTag(v);
  });
  var a=$('#rq-n'),b=$('#rq-tot'); if(a)a.textContent=D.plural(n,'produto','produtos'); if(b)b.textContent=qtd(t);
}
function ficha(d){
  var r=d.receita, pode=d.pode_gravar, edita=pode&&(r.status==='rascunho'||r.status==='gerada');
  var h='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="receitas">Receitas do mês</button><span aria-hidden="true">›</span><span>Ficha da receita</span></nav>';
  var acs='';
  if(pode&&r.status==='rascunho') acs+='<button type="button" class="btn pri" id="rec-st" data-para="gerada">Marcar como gerada</button>';
  if(pode&&r.status==='gerada') acs+='<button type="button" class="btn pri" id="rec-st" data-para="enviada_rt">Marcar como enviada ao RT</button>';
  // pedido a partir da receita: só depois de gerada (assinada pelo RT do termo); os itens vêm do saldo da receita
  if(D.podeCriar&&D.podeCriar()){
    var pronta=r.status==='gerada'||r.status==='enviada_rt';
    acs+=pronta?'<button type="button" class="btn" id="rec-pedido">Criar pedido</button>':'<button type="button" class="btn" id="rec-pedido" aria-disabled="true" title="Marque a receita como gerada antes de criar o pedido">Criar pedido</button>';
  }
  var se=r.status_em||{}, datas=['rascunho','gerada','enviada_rt'].filter(function(k){return se[k]}).map(function(k){return ST[k][0]+' '+D.dt(se[k])}).join(' · ');
  var quem=r.prescritor?esc(r.prescritor):(d.rt_termo?'<span class="fraco">ainda não definido — ao gerar, assina '+(d.rt_termo.origem==='titular'?'o RT titular da unidade':'o RT do termo')+'</span>':'<span class="nao">sem termo nem RT titular</span>');
  h+='<section class="fcab"><div class="l1"><h1>Receita de '+esc(nomeMes(r.mes))+'</h1>'+D.tag(ST[r.status]||[r.status,'n'])+'<div class="ac">'+acs+'</div></div>'+
    '<dl class="kv">'+D.kvi('Unidade',esc(r.unidade))+D.kvi('Laboratório',esc(labNome(r.lab)))+D.kvi('Quem assina',quem)+D.kvi('Protocolo',esc(r.protocolo||'—'))+'</dl>'+
    (datas?'<div><span class="nota">Situação: '+esc(datas)+(r.emitida_em&&!datas.includes(D.dt(r.emitida_em))?' · emitida '+D.dt(r.emitida_em):'')+'</span></div>':'')+'</section>';
  var falta=[];
  if(!r.prescritor&&d.rt_termo) falta.push('Ao marcar como gerada, quem assina será '+(d.rt_termo.origem==='titular'?'o RT titular da unidade (sem termo com o laboratório): '+esc(d.rt_termo.nome)+'.':'o RT do termo: '+esc(d.rt_termo.nome)+' (termo de '+D.dt(d.rt_termo.de)+').'));
  if(!r.prescritor&&!d.rt_termo) falta.push('Informe quem assina: a unidade não tem termo vigente com o laboratório nem RT titular vigente. Cadastre o termo ou o RT antes de gerar.');
  if(falta.length) h+='<section class="falta" aria-label="O que falta"><h2>O que falta</h2><ul>'+falta.map(function(t){return '<li>'+t+'</li>'}).join('')+'</ul></section>';
  // itens: TODOS os produtos ativos do laboratório; quantidade 0 ou em branco = não sai na receita
  var c=r.calculo||{}, per=c.periodo||{}, zero=!!c.doZero, antigo=c.janelaPedidos==null&&c.janelaMeses!=null, // receita antiga: calculada por meses
    jan=zero?0:(antigo?(c.janelaMeses||0):(c.janelaPedidos||0)), usados=antigo?0:(zero?0:(c.pedidosConsiderados||0)), nums=(c.pedidosNumeros||[]).filter(Boolean);
  var lin=ItensFicha(d), saem=lin.filter(function(x){return x.qtd>0}), tot=saem.reduce(function(t,x){return t+x.qtd},0);
  var qh=zero?'do zero (em branco)':(antigo?'média de '+D.plural(jan,'mês','meses')+(perCurto(per)?' ('+perCurto(per)+')':''):
    (usados?(usados===1?'último pedido':'média dos últimos '+usados+' pedidos')+(nums.length?' (nº '+nums.map(esc).join(', ')+')':''):'sem pedidos enviados para considerar'));
  var sIt='<div class="cp rq-cab"><span><span class="fraco">Quantidades</span> '+esc(qh)+'</span>'+
    (pode&&r.status==='rascunho'&&(D.eu()||{}).todas!==false?'<button type="button" class="botao sec rx" id="rec-refazer">Refazer pela média</button>':'')+'</div>'+
    '<div class="tabela cartoes"><table><thead><tr><th>Produto</th><th class="r">'+(antigo?(jan?'Média dos '+jan+(jan===1?' mês':' meses'):'Média'):(usados===1?'Média do último pedido':(usados?'Média dos '+usados+' pedidos':'Média')))+'</th><th class="r">Quantidade</th><th>Na receita</th><th>Ajuste</th></tr></thead><tbody id="rq-corpo">'+
    lin.map(function(x){
      var q=edita?'<input class="ent num rq-q" data-prod="'+esc(x.id)+'" data-orig="'+x.qtd+'" inputmode="numeric" placeholder="0" value="'+(x.qtd>0?x.qtd:'')+'" aria-label="Quantidade de '+esc(x.descricao)+'">':qtd(x.qtd);
      return '<tr data-prod="'+esc(x.id)+'"><td class="c1">'+esc(x.descricao)+'</td><td class="cl r num"><span class="rot-m">Média </span>'+(x.media==null?'<span class="fraco">—</span>':qtd(x.media))+'</td>'+
        '<td class="cl r"><span class="rot-m">Quantidade </span>'+q+'</td><td class="c2" data-sai>'+saiTag(x.qtd)+'</td>'+
        '<td class="cl'+(x.ajustado?'':' vz')+'"><span class="rot-m">Ajuste </span>'+(x.ajustado?'<span class="selo a">ajustado</span> '+esc(x.ajuste_justificativa||'')+(x.ajustado_por?' <span class="fraco">('+esc(x.ajustado_por)+')</span>':''):'<span class="fraco">—</span>')+'</td></tr>'}).join('')+
    '</tbody><tfoot><tr><td class="c1">Total da receita <span class="fraco" id="rq-n">'+D.plural(saem.length,'produto','produtos')+'</span></td><td class="so-d"></td><td class="c2 r num" id="rq-tot">'+qtd(tot)+'</td><td class="so-d"></td><td class="so-d"></td></tr></tfoot></table></div>'+
    '<div class="cp"><span class="nota">Quantidade 0 ou em branco: o produto não aparece na receita e não entra no pedido. Para incluir um produto, é só digitar a quantidade.</span>'+
    '<div class="rq-ac">'+(edita?'<button type="button" class="botao" id="rec-salvar">Salvar quantidades</button>':'')+bDocs(d)+'</div></div>';
  // cálculo
  var sCalc='<div class="cp"><dl class="kv kv3">'+D.kvi('Preenchimento',zero?'Do zero (em branco)':(antigo?'Média de '+D.plural(jan,'mês','meses'):(jan===1?'Último pedido':'Média dos últimos '+jan+' pedidos')))+D.kvi('Período',per&&per.de?(per.ate&&per.ate!==per.de?D.dt(per.de)+' a '+D.dt(per.ate):D.dt(per.de)):'—')+
    (zero?'':(antigo?D.kvi('Meses com pedido com itens',(c.mesesComDados||0)+' de '+(c.janelaMeses||'—')):D.kvi('Pedidos considerados',usados+' de '+jan)))+
    (antigo?D.kvi('Pedidos no período',String(c.pedidos||0)+((c.pedidosSemItens||[]).length?' ('+c.pedidosSemItens.length+' sem itens)':'')):'')+'</dl>'+
    '<span class="nota">'+(zero?'Receita criada sem quantidades (unidade nova): digite o que a unidade vai pedir. ':(antigo?'Soma dos itens dos pedidos enviados e não cancelados do laboratório no período, dividida pelos meses em que houve pedido com itens. ':'Soma dos itens dos últimos pedidos enviados e não cancelados da unidade neste laboratório (no máximo '+jan+'), dividida pelo número de pedidos considerados'+(usados?' ('+usados+')':'')+'. Produto que não está em um dos pedidos conta zero nele. '))+
    (c.arredonda>1||r.lab==='CP'?'Arredondada para cima em múltiplos de '+(c.arredonda||50)+'.':'Arredondada para cima até o inteiro.')+(r.lab==='CP'&&!zero?' Minoxidil 2% conta como 0,5% e Complexo como Pill food.':'')+' Ajustes feitos à mão não são sobrescritos ao recalcular.</span></div>';
  // do sistema antigo (só o que não aparece acima)
  var L=r.legado, sAnt='';
  if(L){var cam=[];var a=L.assinante;
    if(a&&(a.nome||a.crbm)&&!(r.prescritor&&a.nome===r.prescritor)) cam.push(['Assinante no sistema antigo',esc([a.nome,a.crbm].filter(Boolean).join(' · '))+(r.prescritor?'':' <span class="fraco">(não ligado: sem registro no conselho reconhecido)</span>')]);
    if(L.statusEm&&L.statusEm.Assinada) cam.push(['Assinada (sistema antigo)',D.dt(L.statusEm.Assinada)]);
    if(L.interno) cam.push(['Nº de pedido do antigo',esc(L.interno)+(L.internoEm?' em '+D.dt(L.internoEm):'')]);
    if(cam.length) sAnt='<div class="cp"><dl class="kv kv3">'+cam.map(function(x){return D.kvi(x[0],x[1])}).join('')+'</dl></div>';
  }
  var ev=d.historico||[];
  var sHist=ev.length?'<ul class="hist">'+ev.map(function(x){return '<li><span class="q">'+D.dtHora(x.em)+'</span><span class="t">'+esc(x.texto)+'</span><span class="o">'+esc(x.por)+'</span></li>'}).join('')+'</ul>':'<div class="cp"><span class="fraco">Nenhuma alteração registrada no sistema novo.</span></div>';
  if(r.legado_ref) sHist+='<div class="cp"><span class="nota">A carga vinda do sistema antigo não aparece como alteração.</span></div>';
  // documento para assinatura (Word e PDF): gerar reserva o nº do pedido, cria o rascunho e marca a receita como gerada
  h+=D.secao('rec-itens','Produtos',D.plural(saem.length,'produto','produtos')+' na receita ('+esc(labNome(r.lab))+')','',sIt);
  h+=D.secao('rec-calc','Cálculo','','',sCalc);
  var pds=d.pedidos||[];
  if(pds.length) h+=D.secao('rec-pedidos','Pedidos desta receita',D.plural(pds.length,'pedido','pedidos'),'','<ul class="arqs">'+pds.map(function(p){return '<li><span class="nm"><button type="button" class="link" data-p="'+esc(p.id)+'"'+(p.rascunho&&!p.cancelado?' data-rasc="1"':'')+'>'+esc(p.num||'Rascunho')+'</button></span><span class="mt">'+(p.cancelado?'cancelado':(p.rascunho?'rascunho, ainda não enviado':'enviado em '+D.dt(p.enviado_em)))+'</span></li>'}).join('')+'</ul>');
  if(sAnt) h+=D.secao('rec-antigo','Do sistema antigo','somente leitura','',sAnt);
  h+=D.secao('rec-hist','Histórico',D.plural(ev.length,'registro','registros'),'',sHist);
  return h;
}
async function abrirFicha(id,semHist){
  D.estado.tela='receita'; D.estado.menu='receitas'; D.marcaMenu();
  if(!semHist) D.navega('#receita/'+id);
  $('#tela').innerHTML='<p class="vazio">Carregando a receita…</p>'; window.scrollTo(0,0);
  try{est.ficha=await D.api('receita',{receita_id:id});if(D.estado.tela==='receita')$('#tela').innerHTML=ficha(est.ficha)}
  catch(x){if(x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}

/* ---------- documento da receita (Word/PDF): bibliotecas próprias em vendor/, carregadas só ao clicar ---------- */
function carregaScript(src,pronto){
  return new Promise(function(ok,no){
    if(pronto()) return ok();
    var s=document.createElement('script'); s.src=src; s.onload=function(){pronto()?ok():no(new Error('A biblioteca '+src+' não iniciou.'))};
    s.onerror=function(){no(new Error('Não consegui carregar '+src+'. Recarregue a página (Ctrl+F5) e tente de novo.'))};
    document.head.appendChild(s);
  });
}
async function carregaDoc(fmt){
  await carregaScript('receita-doc.js',function(){return !!D.receitaDoc});
  if(fmt==='pdf') await carregaScript('vendor/jspdf-2.5.1.umd.min.js',function(){return !!(window.jspdf&&window.jspdf.jsPDF)});
  else await carregaScript('vendor/docx-8.5.0.umd.js',function(){return !!window.docx});
}
var gerarPend=null;
async function gerarDocumento(b,just){
  var fmt=b.dataset.fmt, id=est.ficha.receita.id, bs=[].slice.call(document.querySelectorAll('#rec-doc-docx,#rec-doc-pdf')), rot=bs.map(function(x){return x.textContent});
  bs.forEach(function(x){x.disabled=true}); b.textContent='Gerando…';
  var dados=null;
  try{
    dados=await D.api('receita_gerar',just?{receita_id:id,justificativa:just}:{receita_id:id});
    await carregaDoc(fmt);
    if(fmt==='pdf') D.receitaDoc.baixarPdf(dados); else await D.receitaDoc.baixarDocx(dados);
    D.avisar(dados.mensagem+' Arquivo '+dados.nome_arquivo+'.'+fmt+' baixado.');
  }catch(x){
    if(!dados&&x.corpo&&x.corpo.codigo==='precisa_justificativa'){
      // o pedido anterior foi cancelado: gerar de novo gasta outro número e pede justificativa
      bs.forEach(function(y,i){y.disabled=false;y.textContent=rot[i]});
      gerarPend=b;
      D.abrirDlg('Gerar de novo com outro número','<form id="f-rec-novonum" novalidate><div class="dlg-corpo"><p style="margin:0 0 10px">'+esc(x.message)+'</p>'+
        D.campoD('Justificativa','<textarea class="ent" id="rn-just" maxlength="500" placeholder="Ex.: pedido cancelado antes do envio por erro de quantidade"></textarea>')+D.rodapeDlg('Gerar com novo número'));
      return;
    }
    D.avisar(dados?dados.mensagem+' Mas o arquivo não foi montado: '+x.message+' Clique de novo para baixar.':x.message);
  }
  if(D.estado.tela==='receita'&&est.ficha&&est.ficha.receita.id===id) abrirFicha(id,true);
  else bs.forEach(function(x,i){x.disabled=false;x.textContent=rot[i]});
}

/* ---------- gerar (janela conforme o desenho: laboratório, mês, preenchimento; tabela de todas as unidades vinda da simulação) ---------- */
// o: {mes, lab, unidades:[ids] (já marcadas), receitaId}
var JAN={3:'Média dos últimos 3 pedidos',2:'Média dos últimos 2 pedidos',1:'Último pedido',0:'Do zero (em branco)'};
// "Gerar só esta": cria a receita da unidade (média dos últimos pedidos, padrão 3) e já abre a ficha, sem janela no meio.
// Para outro preenchimento (1 ou 2, ou do zero) o botão "Refazer pela média" da ficha; em lote, a janela de gerar.
async function gerarUma(bt){
  var un=bt.dataset.recUn, rot=bt.textContent; bt.disabled=true; bt.textContent='Gerando…';
  try{
    var r=await D.api('gerar_receitas',{simular:false,mes:est.mes,lab:est.lab,pedidos:3,meses:3,unidades:[un]});
    var l=await D.api('receitas',{mes:est.mes,lab:est.lab,unidade_id:un});
    var rc=((l&&l.receitas)||[]).filter(function(x){return x.unidade_id===un})[0];
    if(rc){D.avisar(r.mensagem||'Receita criada.');abrirFicha(rc.id)}
    else{bt.disabled=false;bt.textContent=rot;D.avisar(r.mensagem||'Receita criada. Atualize a lista.');carregarLista()}
  }catch(x){bt.disabled=false;bt.textContent=rot;D.avisar(x.message)}
}
function abrirGerar(o){
  o=o||{}; est.gOpc=o;
  var mes=o.mes||est.mes||D.hoje().slice(0,7), lab=o.lab||est.lab, ms=[somaMes(D.hoje().slice(0,7),1),D.hoje().slice(0,7),somaMes(D.hoje().slice(0,7),-1)];
  if(ms.indexOf(mes)<0) ms.push(mes);
  est.gz={lab:lab,mes:mes,jan:3,sim:null,modo:{},marc:{},pre:(o.unidades&&o.unidades.length)?o.unidades.slice():null,tok:0,gravando:false};
  D.abrirDlg('Gerar receitas do mês','<form id="f-rec-gerar" novalidate><div class="dlg-corpo"><p class="fraco" style="margin:0 0 12px">Escolha o laboratório e como preencher as quantidades. A receita abre com todos os produtos do laboratório; o que ficar em 0 ou em branco não sai na receita nem no pedido. Nada é gravado antes de clicar em “Gerar receitas”.</p>'+
    '<div class="rg-campos">'+D.campoD('Laboratório','<select class="ent" id="rg-lab">'+optsLab(lab)+'</select>')+
    D.campoD('Mês da receita','<select class="ent" id="rg-mes">'+ms.map(function(m){return D.opt(m,nomeMes(m),mes)}).join('')+'</select>')+
    D.campoD('Preencher as quantidades com','<select class="ent" id="rg-jan">'+[3,2,1,0].map(function(k){return D.opt(k,JAN[k],3)}).join('')+'</select>')+'</div>'+
    '<p class="nota" style="margin:0 0 12px">A média usa os últimos pedidos enviados e não cancelados de cada unidade no mesmo laboratório, não importa o mês. '+esc(ARRED)+'</p>'+
    '<div id="rg-tab"></div><div id="rg-prev"></div><div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao" id="rg-ok" disabled>Gerar receitas</button></div></form>');
  $('#dlg .dlg').classList.add('larga');
  simulaGerar();
}
async function simulaGerar(){
  var g=est.gz; if(!g) return; var tok=++g.tok;
  g.sim=null; desenhaGerar();
  try{
    var r=await D.api('gerar_receitas',{simular:true,mes:g.mes,lab:g.lab,pedidos:g.jan,meses:g.jan});
    if(!est.gz||est.gz.tok!==tok) return;
    g.sim=r; g.marc={};
    (r.unidades||[]).forEach(function(x){
      var nova=x.acao==='criada', rasc=x.acao==='atualizada';
      g.marc[x.unidade_id]=g.pre?(g.pre.indexOf(x.unidade_id)>=0&&(nova||rasc)):nova;
    });
    desenhaGerar();
  }catch(x){if(est.gz&&est.gz.tok===tok){var t=$('#rg-tab');if(t)t.innerHTML='';D.erroDlg(x)}}
}
function modoDe(g,x){return g.jan===0?'zero':(g.modo[x.unidade_id]||((x.considerados!=null?x.considerados:x.pedidos)>0?'media':'zero'))}
function situacaoG(x){return x.acao==='criada'?['nova','s']:(x.acao==='atualizada'?['rascunho, recalcula','a']:['já existe, não é mexida','n'])}
function desenhaGerar(){
  var g=est.gz,t=$('#rg-tab'),p=$('#rg-prev'),ok=$('#rg-ok'); if(!g||!t) return;
  if(!g.sim){t.innerHTML='<div class="tabela"><div class="vazio">Calculando…</div></div>';p.innerHTML='';ok.disabled=true;return}
  var r=g.sim, l=r.unidades||[];
  var h='<div class="tabela cartoes com-sel rg-t"><table><thead><tr><th class="sel-c"></th><th>Unidade</th><th class="r">Pedidos considerados</th><th class="r">Último pedido</th><th>Preenchimento</th><th>Situação</th></tr></thead><tbody>';
  l.forEach(function(x){
    var tocavel=x.acao==='criada'||x.acao==='atualizada', m=modoDe(g,x), st=situacaoG(x);
    h+='<tr><td class="sel-c">'+(tocavel?'<input type="checkbox" data-rg-un="'+esc(x.unidade_id)+'"'+(g.marc[x.unidade_id]?' checked':'')+' aria-label="Marcar '+esc(x.unidade)+'">':'')+'</td>'+
      '<td class="c1">'+esc(x.unidade)+'</td><td class="cl r num"><span class="rot-m">Pedidos considerados </span>'+(x.considerados!=null?x.considerados:x.pedidos)+'</td>'+
      '<td class="cl r num"><span class="rot-m">Último pedido </span>'+(x.ultimoPedido?D.dt(x.ultimoPedido):'<span class="fraco">—</span>')+'</td>'+
      '<td class="cl'+(tocavel?'':' vz')+'"><span class="rot-m">Preenchimento </span>'+(tocavel?'<select class="sel rg-modo" data-rg-modo="'+esc(x.unidade_id)+'"'+(g.jan===0?' disabled':'')+' aria-label="Preenchimento de '+esc(x.unidade)+'">'+D.opt('media',g.jan===1?'Último pedido':(g.jan?'Média dos últimos '+g.jan+' pedidos':'Média'),m)+D.opt('zero','Do zero',m)+'</select>':'<span class="fraco">—</span>')+'</td>'+
      '<td class="c2">'+D.tag(st)+'</td></tr>';
  });
  t.innerHTML=h+'</tbody></table></div>';
  contaGerar();
}
function marcadasG(){var g=est.gz,r=[];if(g&&g.sim)(g.sim.unidades||[]).forEach(function(x){if(g.marc[x.unidade_id]&&(x.acao==='criada'||x.acao==='atualizada'))r.push(x)});return r}
function contaGerar(){
  var g=est.gz,p=$('#rg-prev'),ok=$('#rg-ok'); if(!g||!g.sim||!p) return;
  var l=g.sim.unidades||[], mk=marcadasG(), cri=mk.filter(function(x){return x.acao==='criada'}).length, rec=mk.length-cri,
    zer=mk.filter(function(x){return modoDe(g,x)==='zero'}).length, ex=l.filter(function(x){return x.acao!=='criada'&&x.acao!=='atualizada'}).length;
  p.innerHTML='<div class="alerta"><b>'+D.plural(cri,'receita será criada','receitas serão criadas')+'</b> em rascunho · '+zer+' do zero'+(rec?' · '+D.plural(rec,'rascunho será recalculado','rascunhos serão recalculados'):'')+' · '+ex+' já '+(ex===1?'existe e não é mexida':'existem e não são mexidas')+'</div>';
  ok.disabled=!mk.length||g.gravando;
}
async function enviarGerar(e){
  e.preventDefault();
  var g=est.gz; if(!g||!g.sim||g.gravando) return;
  var mk=marcadasG(); if(!mk.length) return D.erroDlg('Marque ao menos uma unidade.');
  var bt=$('#rg-ok'), t=bt.textContent; g.gravando=true; bt.disabled=true; bt.textContent='Gerando…'; if($('#dlg-erro'))$('#dlg-erro').innerHTML='';
  try{
    var zero=g.jan===0?[]:mk.filter(function(x){return modoDe(g,x)==='zero'}).map(function(x){return x.unidade_id});
    var res=await D.api('gerar_receitas',{simular:false,mes:g.mes,lab:g.lab,pedidos:g.jan,meses:g.jan,unidades:mk.map(function(x){return x.unidade_id}),zero:zero});
    var o=est.gOpc||{};
    D.fecharDlg(); D.avisar(res.mensagem||'Receitas geradas.'); est.marc={}; est.lab=g.lab; est.mes=g.mes; est.gz=null;
    if(o.receitaId&&D.estado.tela==='receita') abrirFicha(o.receitaId,true); else if(D.estado.tela==='receitas') carregarLista(); else D.ir('receitas');
  }catch(x){g.gravando=false;bt.disabled=false;bt.textContent=t;D.erroDlg(x)}
}

/* ---------- ficha: salvar quantidades (justificativa) e refazer pela média ---------- */
function coletaMudancas(){
  var it=[],erro='';
  [].forEach.call(document.querySelectorAll('#rq-corpo .rq-q'),function(i){
    var v=i.value.trim()===''?0:D.numBR(i.value); if(isNaN(v)||v<0){erro='Quantidade inválida em “'+i.getAttribute('aria-label').replace('Quantidade de ','')+'”.';return}
    if(v!==Number(i.dataset.orig)) it.push({produto_id:i.dataset.prod,qtd:v});
  });
  return {itens:it,erro:erro};
}
function abrirSalvar(){
  var m=coletaMudancas(); if(m.erro) return D.avisar(m.erro);
  if(!m.itens.length) return D.avisar('Nada foi alterado.');
  est.sv=m.itens;
  D.abrirDlg('Salvar quantidades — '+est.ficha.receita.unidade,'<form id="f-rec-sv" novalidate><div class="dlg-corpo"><p class="fraco" style="margin:0 0 10px">'+D.plural(m.itens.length,'produto alterado','produtos alterados')+' ('+D.plural(m.itens.filter(function(x){return x.qtd===0}).length,'sai da receita','saem da receita')+'). O ajuste fica registrado com a justificativa e o seu e-mail.</p>'+
    D.campoD('Justificativa','<textarea class="ent" id="sv-just" maxlength="500" placeholder="Ex.: unidade pediu reduzir porque o estoque está alto"></textarea>')+'<div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao">Salvar quantidades</button></div></form>');
}
function enviarSalvar(e){
  e.preventDefault();
  var j=$('#sv-just').value.trim(); if(j.length<5) return D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');
  var bt=$('#f-rec-sv button[type=submit]'); bt.disabled=true; bt.textContent='Gravando…';
  D.api('ajustar_receita',{receita_id:est.ficha.receita.id,itens:est.sv,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);abrirFicha(est.ficha.receita.id,true)})
   .catch(function(x){bt.disabled=false;bt.textContent='Salvar quantidades';D.erroDlg(x)});
}
function abrirRefazer(){
  var r=est.ficha.receita, c=r.calculo||{}, atual=c.doZero?0:(c.janelaPedidos||c.janelaMeses||3);
  D.abrirDlg('Refazer pela média — '+r.unidade,'<form id="f-rec-ref" novalidate><div class="dlg-corpo"><p class="fraco" style="margin:0 0 10px">Recria as quantidades de '+esc(nomeMes(r.mes))+' ('+esc(labNome(r.lab))+') e <b>apaga os ajustes feitos à mão</b> nesta receita. Só vale para receita em rascunho.</p>'+
    D.campoD('Preencher as quantidades com','<select class="ent" id="rf-jan">'+[3,2,1,0].map(function(k){return D.opt(k,JAN[k],atual)}).join('')+'</select>')+'<div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao">Refazer</button></div></form>');
}
function enviarRefazer(e){
  e.preventDefault();
  var r=est.ficha.receita, jan=+$('#rf-jan').value, bt=$('#f-rec-ref button[type=submit]'); bt.disabled=true; bt.textContent='Refazendo…';
  D.api('gerar_receitas',{simular:false,mes:r.mes,lab:r.lab,pedidos:jan,meses:jan,unidades:[r.unidade_id],zero:jan===0?[r.unidade_id]:[],refazer:true})
   .then(function(x){D.fecharDlg();D.avisar(x.mensagem||'Receita refeita.');abrirFicha(r.id,true)}).catch(function(x){bt.disabled=false;bt.textContent='Refazer';D.erroDlg(x)});
}

/* ---------- termos ---------- */
function nomeLab(t){return t.lab==='CP'?'Centro Paulista':t.lab_nome}
function telaTermos(){
  var d=est.termos;
  var h=D.titulo('Termos de responsabilidade','',d?D.plural(d.termos.length,'termo','termos')+' · '+D.plural(d.sem_termo.length,'unidade sem termo vigente','unidades sem termo vigente'):'');
  var labs={}; if(d) d.termos.forEach(function(t){labs[t.lab]=nomeLab(t)});
  h+='<div class="filtros">'+D.campo('Laboratório','<select class="sel" id="t-lab">'+D.opt('','Todos',est.tLab)+Object.keys(labs).map(function(k){return D.opt(k,labs[k],est.tLab)}).join('')+'</select>')+
    D.campo('Registro do RT','<select class="sel" id="t-reg">'+D.opt('','Todos',est.tReg)+D.opt('com','Com registro',est.tReg)+D.opt('sem','Sem registro',est.tReg)+'</select>')+
    ((est.tLab||est.tReg)?'<button type="button" class="botao sec mini" id="t-limpar">Limpar filtros</button>':'')+'</div>';
  if(!d) return h+'<div class="tabela"><div class="vazio">Carregando os termos…</div></div>';
  var l=d.termos.filter(function(t){return (!D.estado.unidade||t.unidade_id===D.estado.unidade)&&(!est.tLab||t.lab===est.tLab)&&(!est.tReg||(est.tReg==='com')===!!t.registro)});
  h+='<div class="tabela cartoes ter"><table><thead><tr><th>Unidade</th><th>Laboratório</th><th>RT do termo</th><th>Registro</th><th>Desde</th><th>Até</th><th>Arquivo</th><th>Onde está o arquivo</th></tr></thead><tbody>';
  if(!l.length) h+='<tr><td colspan="8" class="vazio">Nenhum termo com esses filtros.</td></tr>';
  l.forEach(function(t){h+='<tr><td class="c1"><b>'+esc(t.unidade)+'</b></td><td class="c2">'+esc(nomeLab(t))+'</td>'+
    '<td class="cl"><span class="rot-m">RT </span>'+esc(t.rt)+'</td>'+
    '<td class="cl"><span class="rot-m">Registro </span>'+(t.registro?esc(t.registro):'<span class="nao">não informado</span>')+'</td>'+
    '<td class="cl num"><span class="rot-m">Desde </span>'+D.dt(t.de)+'</td>'+
    '<td class="cl num'+(t.ate?'':' vz')+'"><span class="rot-m">Até </span>'+(t.ate?D.dt(t.ate):'<span class="fraco">—</span>')+'</td>'+
    '<td class="cl'+(t.arquivo_nome?'':' vz')+'"><span class="rot-m">Arquivo </span>'+(t.arquivo_nome?esc(t.arquivo_nome):'<span class="fraco">—</span>')+'</td>'+
    '<td class="cl'+(t.arquivo_local?'':' vz')+'"><span class="rot-m">Onde está </span>'+(t.arquivo_local==='sistema_antigo'?'Sistema antigo':(t.arquivo_local?'Sistema novo':'<span class="fraco">—</span>'))+'</td></tr>'});
  h+='</tbody></table></div>';
  var sem=d.sem_termo.filter(function(u){return !D.estado.unidade||u.id===D.estado.unidade});
  if(sem.length) h+='<section class="sec"><div class="sh"><h2>Unidades sem termo vigente</h2><span class="q">sem termo, a receita não tem quem assine</span></div><div class="cp"><span>'+sem.map(function(u){return esc(u.nome)}).join(', ')+'</span></div></section>';
  h+='<p class="nota">Os arquivos dos termos continuam no sistema antigo até a cópia dos arquivos.</p>';
  return h;
}
async function carregarTermos(){
  est.termos=null; if(D.estado.tela==='termos') $('#tela').innerHTML=telaTermos();
  try{est.termos=await D.api('termos');if(D.estado.tela==='termos')$('#tela').innerHTML=telaTermos()}
  catch(x){if(D.estado.tela==='termos'&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}

/* ---------- registro na casca ---------- */
M.telas.receitas={render:function(){$('#tela').innerHTML=telaLista()},abrir:function(){carregarLista()}};
M.telas.termos={render:function(){$('#tela').innerHTML=telaTermos()},abrir:function(){carregarTermos()}};
M.rotas.push([/^receita\/([0-9a-f-]{36})$/i,function(m,sem){abrirFicha(m[1],sem)}]);
M.cliques.push(function(b){
  if(b.dataset.rec){abrirFicha(b.dataset.rec);return true}
  if(b.dataset.recUn){gerarUma(b);return true}
  if(b.id==='rec-gerar'){abrirGerar({mes:est.mes,lab:est.lab});return true}
  if(b.id==='rec-gerar-marc'){abrirGerar({mes:est.mes,lab:est.lab,unidades:marcadas().map(function(r){return r.unidade_id})});return true}
  if(b.id==='rec-desmarcar'){est.marc={};redesenha();return true}
  if(b.id==='rec-limpar'){est.sit='';est.orig='';est.ass='';redesenha();return true}
  if(b.id==='t-limpar'){est.tLab='';est.tReg='';$('#tela').innerHTML=telaTermos();return true}
  if(b.id==='rec-recalc'){var rc=est.ficha.receita;abrirGerar({mes:rc.mes,lab:rc.lab,unidades:[rc.unidade_id],receitaId:rc.id});return true}
  if(b.id==='rec-salvar'){abrirSalvar();return true}
  if(b.id==='rec-refazer'){abrirRefazer();return true}
  if(b.id==='rec-doc-docx'||b.id==='rec-doc-pdf'){gerarDocumento(b);return true}
  if(b.id==='rec-pedido'){
    var rc=est.ficha.receita;
    if(b.getAttribute('aria-disabled')==='true'){D.avisar('A receita ainda está em rascunho: marque como gerada (assinada pelo RT do termo) antes de criar o pedido.');return true}
    b.disabled=true;
    D.api('np_criar',{unidade_id:rc.unidade_id,laboratorio_id:rc.lab,receita_id:rc.id}).then(function(x){D.avisar(x.mensagem);D.abrirRascunho(x.pedido_id)}).catch(function(x){b.disabled=false;D.avisar(x.message)});
    return true}
  if(b.id==='rec-st'){var para=b.dataset.para,txt=para==='gerada'?'Marcar a receita como gerada?':'Marcar como enviada ao RT? (o sistema não envia e-mail: só registra a data)';
    if(!confirm(txt))return true;
    b.disabled=true;D.api('receita_status',{receita_id:est.ficha.receita.id,para:para}).then(function(r){D.avisar(r.mensagem);abrirFicha(est.ficha.receita.id,true)}).catch(function(x){b.disabled=false;D.avisar(x.message)});return true}
  return false;
});
function enviarNovoNumero(e){
  e.preventDefault();
  var j=$('#rn-just').value.trim(); if(j.length<5) return D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');
  var bt=gerarPend; D.fecharDlg(); if(bt) gerarDocumento(bt,j);
}
M.envios.push(function(e){if(e.target.id==='f-rec-novonum'){enviarNovoNumero(e);return true}if(e.target.id==='f-rec-gerar'){enviarGerar(e);return true}if(e.target.id==='f-rec-sv'){enviarSalvar(e);return true}if(e.target.id==='f-rec-ref'){enviarRefazer(e);return true}return false});
M.mudancas.push(function(t){
  if(t.id==='rec-lab'){est.lab=t.value;est.marc={};est.sit='';est.dados=null;carregarLista()}
  else if(t.id==='rec-mes'){est.mes=t.value;est.marc={};carregarLista()}
  else if(t.id==='rec-sit'){est.sit=t.value;redesenha()}
  else if(t.id==='rec-orig'){est.orig=t.value;redesenha()}
  else if(t.id==='rec-ass'){est.ass=t.value;redesenha()}
  else if(t.dataset&&t.dataset.recSel){est.marc[t.dataset.recSel]=t.checked;redesenha()}
  else if(t.id==='rec-todas'){var mk=t.checked;[].forEach.call(document.querySelectorAll('input[data-rec-sel]'),function(i){est.marc[i.dataset.recSel]=mk});redesenha()}
  else if(t.id==='t-lab'){est.tLab=t.value;$('#tela').innerHTML=telaTermos()}
  else if(t.id==='t-reg'){est.tReg=t.value;$('#tela').innerHTML=telaTermos()}
  else if(t.id==='rg-lab'||t.id==='rg-mes'){if(est.gz){est.gz[t.id==='rg-lab'?'lab':'mes']=t.value;est.gz.modo={};est.gz.pre=null;simulaGerar()}}
  else if(t.id==='rg-jan'){if(est.gz){est.gz.jan=+t.value;simulaGerar()}}
  else if(t.dataset&&t.dataset.rgUn){if(est.gz){est.gz.marc[t.dataset.rgUn]=t.checked;contaGerar()}}
  else if(t.dataset&&t.dataset.rgModo){if(est.gz){est.gz.modo[t.dataset.rgModo]=t.value;desenhaGerar()}}
});
document.addEventListener('input',function(e){if(e.target.classList&&e.target.classList.contains('rq-q'))atualizaRq()});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-rec]')){e.preventDefault();abrirFicha(e.target.dataset.rec)}});
})();
