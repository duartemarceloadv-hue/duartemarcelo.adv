/* Compras e estoque › Inventário e Estoque (Fase 2, 17/12/2026). Servidor: estoque-api; formulário público: inventario.html.
   Inventário: contagens recebidas pelo link único (a conferir / conferido / descartado), unidades que faltam no mês e o link.
   Conferir = o saldo do sistema passa a ser o contado. Estoque: saldo por unidade e item. Mesmo visual das outras listas. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc, dt=D.dt;
var URL_API=D.SUPA_FILTROS.replace('filtros-api','estoque-api');
function api(a,d){return D.api(a,d,URL_API)}
var est={mes:'',sit:'',lista:null,ficha:null,estoque:null,un:'',transf:null,trSit:'',dest:null};
var SIT={a_conferir:['A conferir','a'],conferido:['Conferido','s'],descartado:['Descartado','n']};
// mês de referência como mm/aaaa (11/2026)
function mesNome(m){var a=String(m||'').split('-');return a.length>1&&a[1]?('0'+(+a[1])).slice(-2)+'/'+a[0]:'—'}
function pode(p){var e=D.eu();return !!(e&&(e.permissoes||[]).indexOf(p)>=0)}
function num(v){return v==null?'—':Number(v).toLocaleString('pt-BR')}
function erroTela(x){$('#tela').innerHTML='<p class="vazio">'+esc(x.message||x)+'</p>'}

/* ---------- Inventário: lista ---------- */
function mesBrasilia(){try{var p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).formatToParts(new Date()),a={};p.forEach(function(x){a[x.type]=x.value});return a.year&&a.month?a.year+'-'+a.month:''}catch(e){return ''}}
async function abrirInv(){
  $('#tela').innerHTML=D.titulo('Inventário mensal')+'<p class="vazio">Carregando…</p>';
  // sem mês escolhido: pede direto o mês corrente (data de Brasília); a resposta diz o mês corrente do servidor e,
  // se for outro (virada do mês), pede esse mês, como antes. Assim a lista sai numa chamada só.
  var palpite=est.mes?'':mesBrasilia();
  try{var r=await api('inventarios',{mes:(est.mes||'').slice(0,7)||palpite||null,situacao:est.sit||null});if(D.estado.tela!=='compras-inv')return;
    if(!est.mes){est.mes=r.mes_atual;if(!palpite||est.mes.slice(0,7)!==palpite){r=await api('inventarios',{mes:est.mes.slice(0,7),situacao:est.sit||null});if(D.estado.tela!=='compras-inv')return}}
    est.lista=r;pintaInv()}catch(x){erroTela(x)}
}
function pintaInv(){
  var r=est.lista, meses=r.meses.indexOf(r.mes_atual)<0?[r.mes_atual].concat(r.meses):r.meses;
  var h=D.titulo('Inventário mensal',r.pode_conferir?'<button type="button" class="btn" id="iv-link">Mensagem e link do inventário</button>':'','Contagem do estoque de cada unidade pelo link único (sem login). Cada contagem fica a conferir até o Compras conferir; aí o saldo do sistema passa a ser o contado.');
  h+='<div class="filtros">'+D.campo('Mês','<select class="sel" id="iv-mes">'+meses.map(function(m){return D.opt(m,mesNome(m),est.mes)}).join('')+'</select>')+
    D.campo('Situação','<select class="sel" id="iv-sit">'+D.opt('','Todas',est.sit)+Object.keys(SIT).map(function(k){return D.opt(k,SIT[k][0],est.sit)}).join('')+'</select>')+
    '<span class="contagem">'+D.plural(r.itens.length,'contagem','contagens')+'</span></div>';
  if(r.faltam&&r.faltam.length) h+='<p class="nota"><b>Ainda não enviaram ('+r.faltam.length+'):</b> '+r.faltam.map(function(u){return esc(u.nome)}).join(', ')+'.</p>';
  if(!r.itens.length) h+='<div class="tabela"><div class="vazio">Nenhuma contagem neste mês.</div></div>';
  else h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Unidade</th><th>Quem contou</th><th>Recebido em</th><th class="r">Itens</th><th>Situação</th><th>Conferido por</th></tr></thead><tbody>'+r.itens.map(function(i){
    return '<tr class="lp" tabindex="0" data-iv="'+i.id+'"><td class="c1"><b>'+esc(i.unidade)+'</b>'+(i.repetido?' '+D.tag(['Repetida','a']):'')+(i.origem==='sistema_antigo'?' <span class="fraco">sistema antigo</span>':'')+'</td><td class="cl">'+esc(i.responsavel)+'</td><td class="cl num">'+D.dtHora(i.criado_em)+'</td><td class="cl r num">'+i.itens+'</td><td class="cl">'+D.tag(SIT[i.situacao])+'</td><td class="cl">'+esc(i.conferido_por||'—')+'</td></tr>'}).join('')+'</tbody></table></div>';
  $('#tela').innerHTML=h;
}
/* ---------- Inventário: ficha ---------- */
async function abrirFichaInv(id,sem){
  D.estado.tela='inventario';D.estado.menu='compras-inv';if(!sem)D.navega('#inventario/'+id);D.marcaMenu();
  $('#tela').innerHTML=D.titulo('Inventário')+'<p class="vazio">Carregando…</p>';
  try{var r=await api('inventario',{id:id});if(D.estado.tela!=='inventario')return;est.ficha=r;pintaFichaInv()}catch(x){erroTela(x)}
}
function pintaFichaInv(){
  var r=est.ficha, i=r.inventario;
  var ac=r.pode_conferir?'<button type="button" class="botao" id="iv-aceitar">Conferido: atualizar o estoque</button><button type="button" class="btn" id="iv-descartar">Descartar contagem</button>':'';
  var h='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="compras-inv">Inventário mensal</button><span aria-hidden="true">›</span><span>'+esc(i.unidade)+'</span></nav>'+
    D.titulo('Inventário · '+i.unidade,'',D.tag(SIT[i.situacao])+(i.repetido?' '+D.tag(['Repetida','a']):'')+' · '+esc(mesNome(i.mes))+' · contado por '+esc(i.responsavel)+' em '+D.dtHora(i.criado_em))+(ac?'<div class="acoes-f cp-acoes">'+ac+'</div>':'');
  if(r.outros.length) h+='<p class="nota">Esta unidade tem outra(s) contagem(ns) no mês: '+r.outros.map(function(o){return '<a href="#inventario/'+o.id+'" data-iv="'+o.id+'">'+esc(o.responsavel)+' ('+esc(SIT[o.situacao][0])+')</a>'}).join(', ')+'. Confira uma e descarte as demais.</p>';
  /* (C5) contagem mais nova desta unidade já conferida: ao conferir, esta é descartada sozinha, sem ajustar o estoque */
  if(r.mais_nova) h+='<p class="nota vermelho">Já existe contagem mais nova desta unidade conferida ('+esc(mesNome(r.mais_nova.mes))+', contada em '+esc(r.mais_nova.contada_em)+'). Ao conferir esta, ela será descartada automaticamente, sem ajustar o estoque.</p>';
  if(i.obs) h+='<p class="nota"><b>Observação de quem contou:</b> '+esc(i.obs)+'</p>';
  if(i.conferido_por) h+='<p class="nota">'+(i.situacao==='descartado'?'Descartada':'Conferida')+' por '+esc(i.conferido_por)+' em '+D.dtHora(i.conferido_em)+(i.conferencia_obs?': '+esc(i.conferencia_obs):'')+'.</p>';
  var dif=function(x){return Math.round((x.contado-x.sistema)*1000)/1000};
  h+='<section class="sec"><div class="sh"><h2>Itens</h2></div><div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Item</th><th class="r">No sistema '+(i.situacao==='a_conferir'?'(na contagem)':'')+'</th><th class="r">Contado</th><th class="r">Diferença</th></tr></thead><tbody>'+r.itens.map(function(x){var d=dif(x);
    return '<tr><td class="c1">'+esc(x.descricao)+(x.apresentacao?' <small class="fraco">'+esc(x.apresentacao)+'</small>':'')+'</td><td class="cl r num">'+(i.situacao==='a_conferir'?num(x.sistema):'—')+'</td><td class="cl r num"><b>'+num(x.contado)+'</b></td><td class="cl r num">'+(i.situacao!=='a_conferir'?'—':x.superado?'<small class="fraco">contagem mais nova já conferida, sem ajuste</small>':d===0?'—':'<span class="'+(d<0?'vermelho':'')+'">'+(d>0?'+':'')+num(d)+'</span>')+'</td></tr>'}).join('')+'</tbody></table></div></section>';
  $('#tela').innerHTML=h;
}
/* ---------- Estoque ---------- */
async function abrirEstoque(){
  $('#tela').innerHTML=D.titulo('Estoque')+'<p class="vazio">Carregando…</p>';
  try{var r=await api('estoque',{unidade_id:est.un||null});if(D.estado.tela!=='compras-estoque')return;
    if(!est.un&&r.unidades.length===1){est.unAll=r.unidades;est.un=r.unidades[0].id}
    est.estoque=r;pintaEstoque();if(est.un)abrirExtrato()}catch(x){erroTela(x)}
}
/* extrato da unidade: tudo o que entrou e saiu, com quem lançou e o saldo depois de cada lançamento */
var MOV={entrada:'Recebimento',estorno_recebimento:'Recebimento estornado',perda:'Perda ou vencido',avaria:'Avaria',ajuste:'Ajuste',estorno_baixa:'Baixa estornada',inventario:'Contagem',transferencia:'Transferência',transferencia_cancelada:'Transferência cancelada'};
async function abrirExtrato(){
  var alvo=$('#es-ext'),un=est.un; if(!alvo) return;
  try{var r=await api('extrato',{unidade_id:un});alvo=$('#es-ext');if(!alvo||est.un!==un)return;
    alvo.innerHTML='<section class="sec"><div class="sh"><h2>Entradas e saídas</h2><span class="q">'+D.plural(r.itens.length,'lançamento','lançamentos')+'</span></div>'+(r.itens.length?'<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Item</th><th>Data</th><th>O que foi</th><th class="r">Quantidade</th><th class="r">Saldo depois</th><th>Motivo</th><th>Quem lançou</th><th></th></tr></thead><tbody>'+r.itens.map(function(m){
      return '<tr><td class="c1">'+esc(m.item)+'</td><td class="cl num">'+D.dtHora(m.em)+'</td><td class="cl">'+esc(MOV[m.origem]||MOV[m.tipo]||m.tipo)+(m.pedido?' <small class="fraco">'+esc(m.pedido)+'</small>':'')+(m.estornado?' '+D.tag(['Estornado','n']):'')+'</td><td class="cl r num"><span class="rot-m">Quantidade </span><b class="'+(m.qtd<0?'vermelho':'')+'">'+(m.qtd>0?'+':'')+num(m.qtd)+'</b></td><td class="cl r num"><span class="rot-m">Saldo </span>'+num(m.saldo)+'</td><td class="cl'+(m.motivo?'':' vz')+'">'+esc(m.motivo||'—')+(m.lote?' <small class="fraco">lote '+esc(m.lote)+'</small>':'')+'</td><td class="cl">'+esc(m.por||'')+'</td><td class="cl r">'+(m.pode_estornar?'<button type="button" class="btn sm" data-es-est="'+m.id+'">Estornar</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="cp"><p class="nota">Nenhum lançamento.</p></div>')+'</section>';
  }catch(x){alvo.innerHTML='<p class="nota vermelho">'+esc(x.message)+'</p>'}
}
/* ---------- Perda, avaria e transferência ---------- */
async function dlgMov(tipo){
  var r=est.estoque, uns=(est.unAll||r.unidades), opU=function(l,s){return D.opt('','— escolha —',s||'')+l.map(function(u){return D.opt(u.id,u.nome,s||'')}).join('')};
  try{if(tipo==='transf'&&!est.dest)est.dest=(await api('destinos')).unidades}catch(x){D.avisar(x.message);return}
  var base='<div class="duas">'+D.campoD(tipo==='transf'?'Sai de':'Unidade','<select class="ent" id="mv-un">'+opU(uns,est.un||(uns.length===1?uns[0].id:''))+'</select>')+
    (tipo==='transf'?D.campoD('Vai para','<select class="ent" id="mv-para">'+opU(est.dest)+'</select>'):D.campoD('O que aconteceu','<select class="ent" id="mv-tipo">'+D.opt('','— escolha —','')+D.opt('perda','Perda (quebrou, sumiu)','')+D.opt('vencido','Vencido','')+D.opt('avaria','Avaria (chegou ou ficou danificado)','')+'</select>'))+'</div>'+
    D.campoD('Item','<select class="ent" id="mv-prod">'+D.opt('','— escolha —','')+r.itens.map(function(p){return D.opt(p.id,p.descricao+(p.apresentacao?' — '+p.apresentacao:''),'')}).join('')+'</select>')+'<p class="nota" id="mv-saldo"></p>'+
    '<div class="duas">'+D.campoD('Quantidade','<input class="ent" id="mv-qtd" inputmode="numeric">')+D.campoD('Lote','<input class="ent" id="mv-lote" maxlength="60">','opcional')+'</div><div class="duas">'+D.campoD('Validade','<input class="ent" type="date" id="mv-val">','opcional')+
    (tipo==='transf'?D.campoD('Número da nota de remessa','<input class="ent" id="mv-nota" maxlength="60">','se houver'):'<span></span>')+'</div>'+D.campoD('Motivo','<textarea class="ent" id="mv-mot" maxlength="500"></textarea>');
  D.abrirDlg(tipo==='transf'?'Transferir para outra unidade':'Registrar perda ou avaria','<form id="f-es-mov" data-mov="'+tipo+'" novalidate><div class="dlg-corpo">'+(tipo==='transf'?'<p class="nota">Sai do estoque agora e fica a caminho. Só entra no estoque da outra unidade quando ela confirmar a chegada.</p>':'')+base+D.rodapeDlg(tipo==='transf'?'Transferir':'Registrar'));
}
function mostraSaldo(){
  var a=$('#mv-saldo'),un=$('#mv-un'),p=$('#mv-prod'); if(!a) return; if(!un.value||!p.value){a.textContent='';return}
  var s=est.estoque.saldos.find(function(x){return x.unidade_id===un.value&&x.produto_id===p.value});
  a.textContent=s?'Saldo no sistema: '+num(s.saldo)+'.':'Esta unidade ainda não tem saldo deste item. Faça a contagem antes.';
}
/* ---------- Transferências ---------- */
var TRS={a_caminho:['A caminho','a'],recebida:['Recebida','s'],cancelada:['Cancelada','n']};
async function abrirTransf(){
  $('#tela').innerHTML=D.titulo('Transferências')+'<p class="vazio">Carregando…</p>';
  try{var r=await api('transferencias',{situacao:est.trSit||null});if(D.estado.tela!=='compras-transf')return;est.transf=r.itens;pintaTransf()}catch(x){erroTela(x)}
}
function pintaTransf(){
  var l=est.transf, h=D.titulo('Transferências','<button type="button" class="btn" data-ir="compras-estoque">Ir para o Estoque</button>','Item que foi de uma unidade para outra. Entra no estoque de destino quando a unidade confirma a chegada.');
  h+='<div class="filtros">'+D.campo('Situação','<select class="sel" id="tr-sit">'+D.opt('','A caminho',est.trSit)+D.opt('todas','Todas',est.trSit)+'</select>')+'<span class="contagem">'+D.plural(l.length,'transferência','transferências')+'</span></div>';
  if(!l.length) h+='<div class="tabela"><div class="vazio">'+(est.trSit?'Nenhuma transferência.':'Nenhuma transferência a caminho.')+'</div></div>';
  else h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Número</th><th>Item</th><th class="r">Quantidade</th><th>Sai de</th><th>Vai para</th><th>Enviada em</th><th>Situação</th><th></th></tr></thead><tbody>'+l.map(function(t){
    return '<tr><td class="c1"><b>'+esc(t.num)+'</b></td><td class="cl">'+esc(t.item)+(t.lote?' <small class="fraco">lote '+esc(t.lote)+'</small>':'')+'<small class="fraco cp-bl">'+esc(t.motivo)+(t.nota_remessa?' · nota '+esc(t.nota_remessa):'')+'</small></td><td class="cl r num"><span class="rot-m">Quantidade </span>'+num(t.qtd)+'</td><td class="cl"><span class="rot-m">Sai de </span>'+esc(t.de)+'</td><td class="cl"><span class="rot-m">Vai para </span>'+esc(t.para)+'</td><td class="cl num"><span class="rot-m">Enviada em </span>'+D.dtHora(t.enviada_em)+'</td><td class="cl">'+D.tag(TRS[t.situacao])+
      (t.situacao==='recebida'&&t.qtd_recebida!==t.qtd?'<small class="vermelho cp-bl">chegaram '+num(t.qtd_recebida)+': '+esc(t.recebida_obs||'')+'</small>':'')+(t.situacao==='cancelada'?'<small class="fraco cp-bl">'+esc(t.cancelada_motivo||'')+'</small>':'')+'</td><td class="cl r">'+(t.pode_receber?'<button type="button" class="botao mini" data-tr-rec="'+t.id+'">Confirmar chegada</button> ':'')+(t.pode_cancelar?'<button type="button" class="btn sm" data-tr-can="'+t.id+'">Cancelar</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>';
  $('#tela').innerHTML=h;
}
function pintaEstoque(){
  var r=est.estoque, s={}; r.saldos.forEach(function(x){s[x.unidade_id+'|'+x.produto_id]=x.saldo});
  var ult={}; r.ultimo.forEach(function(x){ult[x.unidade_id]=x});
  var tr=r.transf||{}, nT=Math.max(tr.chegando||0,tr.saindo||0), pd=r.pode||{};
  var h=D.titulo('Estoque',(pd.movimentar?'<button type="button" class="btn" data-es-mov="baixa">Registrar perda ou avaria</button><button type="button" class="btn" data-es-mov="transf">Transferir para outra unidade</button>':'')+'<button type="button" class="btn" data-ir="compras-transf">Transferências'+(nT?' ('+nT+' a caminho)':'')+'</button>','Saldo de cada unidade: última contagem conferida, mais o que entrou e menos o que saiu depois dela.');
  h+='<div class="filtros">'+D.campo('Unidade','<select class="sel" id="es-un">'+D.opt('','Todas',est.un)+(est.unAll||r.unidades).map(function(u){return D.opt(u.id,u.nome,est.un)}).join('')+'</select>')+'</div>';
  if(!est.un) est.unAll=r.unidades;
  if(!r.itens.length){$('#tela').innerHTML=h+'<div class="tabela"><div class="vazio">Nenhum item marcado como "fica em estoque" em Itens do Compras.</div></div>';return}
  if(est.un){var u=r.unidades[0];
    h+='<p class="nota">'+(ult[u.id]?'Último inventário conferido: '+esc(mesNome(ult[u.id].mes))+'.':'Esta unidade ainda não tem inventário conferido.')+'</p>';
    h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Item</th><th>Categoria</th><th class="r">Saldo</th></tr></thead><tbody>'+r.itens.map(function(p){var v=s[u.id+'|'+p.id];
      return '<tr><td class="c1">'+esc(p.descricao)+(p.apresentacao?' <small class="fraco">'+esc(p.apresentacao)+'</small>':'')+(p.regularizado?'':' '+D.tag(['Compra bloqueada','d']))+'</td><td class="cl">'+esc(p.categoria||'—')+'</td><td class="cl r num"><span class="rot-m">Saldo </span>'+(v==null?'—':num(v))+'</td></tr>'}).join('')+'</tbody></table></div><div id="es-ext"></div>';
  } else {
    h+='<div class="tabela cartoes es-c"><table data-funil="nao" class="es-t"><thead><tr><th>Unidade</th>'+r.itens.map(function(p){return '<th class="r" title="'+esc(p.descricao+(p.apresentacao?' — '+p.apresentacao:''))+'">'+esc(p.descricao)+'</th>'}).join('')+'<th>Último inventário</th></tr></thead><tbody>'+r.unidades.map(function(u){
      var vazia=r.itens.every(function(p){return s[u.id+'|'+p.id]==null});
      return '<tr><td class="c1"><a href="#" data-es-un="'+u.id+'">'+esc(u.nome)+'</a>'+(vazia?'<span class="rot-m"> · sem saldo lançado</span>':'')+'</td>'+r.itens.map(function(p){var v=s[u.id+'|'+p.id];return '<td class="cl r num'+(v==null?' vz':'')+'"><span class="rot-m">'+esc(p.descricao)+' </span>'+(v==null?'—':num(v))+'</td>'}).join('')+'<td class="cl"><span class="rot-m">Último inventário </span>'+(ult[u.id]?esc(mesNome(ult[u.id].mes)):'<span class="fraco">nenhum</span>')+'</td></tr>'}).join('')+'</tbody></table></div>';
  }
  $('#tela').innerHTML=h;
}

/* ---------- cliques ---------- */
M.cliques.push(function(b,e){
  if(b.dataset&&b.dataset.iv){if(e)e.preventDefault();abrirFichaInv(b.dataset.iv);return true}
  if(b.dataset&&b.dataset.esUn){if(e)e.preventDefault();est.un=b.dataset.esUn;abrirEstoque();return true}
  if(b.id==='iv-link'){api('link').then(function(r){var url=location.origin+location.pathname.replace(/[^/]*$/,'')+'inventario.html?k='+encodeURIComponent(r.chave);
      // 27/12/2026 (decisão do dono): mensagem pronta para copiar; o sistema não envia nada sozinho
      var hoje=new Date(), mes=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][hoje.getMonth()], ult=new Date(hoje.getFullYear(),hoje.getMonth()+1,0), pad=function(n){return ('0'+n).slice(-2)};
      var msg='Olá, pessoal! Precisamos da contagem do estoque de '+mes+' de '+hoje.getFullYear()+' de cada unidade, até '+pad(ult.getDate())+'/'+pad(ult.getMonth()+1)+'/'+ult.getFullYear()+'.\n\nComo fazer:\n1. Abra o link: '+url+'\n2. Escolha a sua unidade e digite o seu nome.\n3. Digite a quantidade de cada item. Quando não houver, digite 0.\n4. Toque em Enviar contagem.\n\nDepois de enviar, aparece o botão \u201cPedir reposição agora\u201d, para pedir ao Compras o que estiver faltando. Se for urgente, marque e explique o motivo. Se só precisar pedir um item, use \u201cPedir reposição\u201d no fim da primeira tela do mesmo link.';
      D.abrirDlg('Mensagem do inventário mensal','<div class="dlg-corpo"><p class="nota">Um link só, para todas as unidades; não precisa de login. O sistema não envia nada: confira o texto, copie e mande pelo WhatsApp ou e-mail das unidades.</p><textarea class="ent" id="iv-msg" readonly rows="14">'+esc(msg)+'</textarea><input type="hidden" id="iv-url" value="'+esc(url)+'"><div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button><button type="button" class="botao sec" id="iv-copiar">Copiar só o link</button><button type="button" class="botao" id="iv-copiar-msg">Copiar mensagem</button></div>')}).catch(function(x){D.avisar(x.message)});return true}
  if(b.id==='iv-copiar-msg'){var m=$('#iv-msg');m.select();(navigator.clipboard?navigator.clipboard.writeText(m.value):Promise.reject()).then(function(){D.avisar('Mensagem copiada.')}).catch(function(){document.execCommand&&document.execCommand('copy');D.avisar('Mensagem copiada.')});return true}
  if(b.id==='iv-copiar'){var u=$('#iv-url').value;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){D.avisar('Link copiado.')}).catch(function(){D.avisar('Selecione e copie a mensagem inteira.')});return true}
  if(b.id==='iv-aceitar'){var f=est.ficha;D.abrirDlg('Conferir inventário','<form id="f-iv-conf" data-dec="aceitar" novalidate><div class="dlg-corpo"><p>'+esc(f.inventario.unidade)+' · '+esc(mesNome(f.inventario.mes))+'</p><p class="nota">'+(f.mais_nova?'Já existe contagem mais nova desta unidade conferida ('+esc(f.mais_nova.contada_em)+'): esta será descartada automaticamente, sem ajustar o estoque.':'O saldo do sistema de cada item passa a ser o contado. A diferença fica registrada no histórico.')+'</p>'+D.campoD('Observação (opcional)','<textarea class="ent" id="iv-obs" maxlength="500"></textarea>')+D.rodapeDlg('Conferir'));return true}
  if(b.id==='iv-descartar'){D.abrirDlg('Descartar contagem','<form id="f-iv-conf" data-dec="descartar" novalidate><div class="dlg-corpo"><p class="nota">A contagem fica guardada como descartada e não muda o estoque.</p>'+D.campoD('Motivo','<textarea class="ent" id="iv-obs" maxlength="500"></textarea>')+D.rodapeDlg('Descartar'));return true}
  if(b.dataset.esMov){dlgMov(b.dataset.esMov);return true}
  if(b.dataset.esEst){D.abrirDlg('Estornar lançamento','<form id="f-es-est" data-id="'+esc(b.dataset.esEst)+'" novalidate><div class="dlg-corpo"><p class="nota">A quantidade volta ao estoque. O lançamento original continua no extrato, marcado como estornado.</p>'+D.campoD('Motivo','<textarea class="ent" id="ee-mot" maxlength="500"></textarea>')+D.rodapeDlg('Estornar'));return true}
  if(b.dataset.trRec){var t=est.transf.find(function(x){return x.id===b.dataset.trRec});D.abrirDlg('Confirmar chegada da '+t.num,'<form id="f-es-rec" data-id="'+t.id+'" novalidate><div class="dlg-corpo"><p>'+esc(t.item)+' · enviado por '+esc(t.de)+': <b>'+num(t.qtd)+'</b></p>'+D.campoD('Quantidade que chegou','<input class="ent" id="er-qtd" inputmode="numeric" value="'+t.qtd+'">')+D.campoD('Se chegou menos, o que aconteceu','<textarea class="ent" id="er-obs" maxlength="500"></textarea>')+D.rodapeDlg('Confirmar'));return true}
  if(b.dataset.trCan){var tc=est.transf.find(function(x){return x.id===b.dataset.trCan});D.abrirDlg('Cancelar a transferência '+tc.num,'<form id="f-es-can" data-id="'+tc.id+'" novalidate><div class="dlg-corpo"><p class="nota">'+num(tc.qtd)+' de '+esc(tc.item)+' volta ao estoque de '+esc(tc.de)+'.</p>'+D.campoD('Motivo','<textarea class="ent" id="ec-mot" maxlength="500"></textarea>')+D.rodapeDlg('Cancelar transferência'));return true}
  if(b.matches&&b.matches('tr.lp[data-iv]')){abrirFichaInv(b.dataset.iv);return true}
  return false;
});
M.envios.push(function(e){
  var f=e.target;
  if(/^f-es-/.test(f.id||'')){e.preventDefault();var bs=f.querySelector('button[type=submit]');if(bs.disabled)return true;bs.disabled=true;
    var v=function(s){var x=f.querySelector(s);return x?x.value:''}, a, d;
    if(f.id==='f-es-mov'){d={unidade_id:v('#mv-un'),produto_id:v('#mv-prod'),qtd:v('#mv-qtd'),lote:v('#mv-lote'),validade:v('#mv-val')||null,motivo:v('#mv-mot')};
      if(!d.unidade_id||!d.produto_id){D.erroDlg('Escolha a unidade e o item.');bs.disabled=false;return true}
      if(f.dataset.mov==='transf'){a='transferir';d.para_unidade_id=v('#mv-para');d.nota_remessa=v('#mv-nota');if(!d.para_unidade_id){D.erroDlg('Escolha para onde vai.');bs.disabled=false;return true}}else{a='baixa';d.tipo=v('#mv-tipo')}}
    else if(f.id==='f-es-est'){a='estornar_baixa';d={id:f.dataset.id,justificativa:v('#ee-mot')}}
    else if(f.id==='f-es-rec'){a='transf_receber';d={id:f.dataset.id,qtd:v('#er-qtd'),obs:v('#er-obs')}}
    else {a='transf_cancelar';d={id:f.dataset.id,motivo:v('#ec-mot')}}
    api(a,d).then(function(r){D.fecharDlg();D.avisar(r.mensagem);if(D.estado.tela==='compras-transf')abrirTransf();else abrirEstoque()}).catch(function(x){bs.disabled=false;D.erroDlg(x)});
    return true}
  if(f.id!=='f-iv-conf') return false; e.preventDefault();
  var bt=f.querySelector('button[type=submit]'); if(bt.disabled) return true; bt.disabled=true;
  api('conferir',{id:est.ficha.inventario.id,decisao:f.dataset.dec,obs:$('#iv-obs').value}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);est.lista=null;abrirFichaInv(est.ficha.inventario.id,true)}).catch(function(x){bt.disabled=false;D.erroDlg(x)});
  return true;
});
document.addEventListener('change',function(e){var t=e.target;if(!t)return;
  if(t.id==='iv-mes'||t.id==='iv-sit'){est.mes=$('#iv-mes').value;est.sit=$('#iv-sit').value;abrirInv();return}
  if(t.id==='es-un'){est.un=t.value;abrirEstoque();return}
  if(t.id==='mv-un'||t.id==='mv-prod'){mostraSaldo();return}
  if(t.id==='tr-sit'){est.trSit=t.value;abrirTransf();return}});
document.addEventListener('click',function(e){var tr=e.target.closest&&e.target.closest('tr.lp[data-iv]');if(tr&&!e.target.closest('button,a,input')){abrirFichaInv(tr.dataset.iv)}});

/* liberação em etapas, igual ao resto do Compras */
var g=D.compGate;
abrirInv=g(abrirInv);abrirFichaInv=g(abrirFichaInv);abrirEstoque=g(abrirEstoque);abrirTransf=g(abrirTransf);
M.telas['compras-inv']={render:function(){if(est.lista)pintaInv()},abrir:abrirInv};
M.telas['compras-estoque']={render:function(){if(est.estoque)pintaEstoque()},abrir:abrirEstoque};
M.telas['compras-transf']={render:function(){if(est.transf)pintaTransf()},abrir:abrirTransf};
M.rotas.push([/^inventario\/([0-9a-f-]{36})$/i,function(m,s){abrirFichaInv(m[1],s)}]);
})();
