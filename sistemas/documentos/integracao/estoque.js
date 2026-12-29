/* Compras e estoque › Inventário e Estoque (Fase 2, 17/12/2026). Servidor: estoque-api; formulário público: inventario.html.
   Inventário: contagens recebidas pelo link único (a conferir / conferido / descartado), unidades que faltam no mês e o link.
   Conferir = o saldo do sistema passa a ser o contado. Estoque: saldo por unidade e item. Mesmo visual das outras listas. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc, dt=D.dt;
var URL_API=D.SUPA_FILTROS.replace('filtros-api','estoque-api');
function api(a,d){return D.api(a,d,URL_API)}
var est={mes:'',sit:'',lista:null,ficha:null,estoque:null,un:''};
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
  var h=D.titulo('Inventário mensal',r.pode_conferir?'<button type="button" class="btn" id="iv-link">Copiar link do inventário</button>':'','Contagem do estoque de cada unidade pelo link único (sem login). Cada contagem fica a conferir até o Compras conferir; aí o saldo do sistema passa a ser o contado.');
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
  try{var r=await api('estoque',{unidade_id:est.un||null});if(D.estado.tela!=='compras-estoque')return;est.estoque=r;pintaEstoque()}catch(x){erroTela(x)}
}
function pintaEstoque(){
  var r=est.estoque, s={}; r.saldos.forEach(function(x){s[x.unidade_id+'|'+x.produto_id]=x.saldo});
  var ult={}; r.ultimo.forEach(function(x){ult[x.unidade_id]=x});
  var h=D.titulo('Estoque','','Saldo de cada unidade: último inventário conferido, mais o que chegou nos recebimentos depois dele.');
  h+='<div class="filtros">'+D.campo('Unidade','<select class="sel" id="es-un">'+D.opt('','Todas',est.un)+(est.unAll||r.unidades).map(function(u){return D.opt(u.id,u.nome,est.un)}).join('')+'</select>')+'</div>';
  if(!est.un) est.unAll=r.unidades;
  if(!r.itens.length){$('#tela').innerHTML=h+'<div class="tabela"><div class="vazio">Nenhum item marcado como "fica em estoque" em Itens do Compras.</div></div>';return}
  if(est.un){var u=r.unidades[0];
    h+='<p class="nota">'+(ult[u.id]?'Último inventário conferido: '+esc(mesNome(ult[u.id].mes))+'.':'Esta unidade ainda não tem inventário conferido.')+'</p>';
    h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Item</th><th>Categoria</th><th class="r">Saldo</th></tr></thead><tbody>'+r.itens.map(function(p){var v=s[u.id+'|'+p.id];
      return '<tr><td class="c1">'+esc(p.descricao)+(p.apresentacao?' <small class="fraco">'+esc(p.apresentacao)+'</small>':'')+(p.regularizado?'':' '+D.tag(['Compra bloqueada','d']))+'</td><td class="cl">'+esc(p.categoria||'—')+'</td><td class="cl r num">'+(v==null?'—':num(v))+'</td></tr>'}).join('')+'</tbody></table></div>';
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
      D.abrirDlg('Link do inventário mensal','<div class="dlg-corpo"><p class="nota">Um link só, para todas as unidades. Quem abrir escolhe a unidade e digita o nome; não precisa de login. Mande pelo WhatsApp ou e-mail das unidades.</p><input class="ent" id="iv-url" readonly value="'+esc(url)+'"><div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button><button type="button" class="botao" id="iv-copiar">Copiar</button></div>')}).catch(function(x){D.avisar(x.message)});return true}
  if(b.id==='iv-copiar'){var i=$('#iv-url');i.select();(navigator.clipboard?navigator.clipboard.writeText(i.value):Promise.reject()).then(function(){D.avisar('Link copiado.')}).catch(function(){document.execCommand&&document.execCommand('copy');D.avisar('Link copiado.')});return true}
  if(b.id==='iv-aceitar'){var f=est.ficha;D.abrirDlg('Conferir inventário','<form id="f-iv-conf" data-dec="aceitar" novalidate><div class="dlg-corpo"><p>'+esc(f.inventario.unidade)+' · '+esc(mesNome(f.inventario.mes))+'</p><p class="nota">'+(f.mais_nova?'Já existe contagem mais nova desta unidade conferida ('+esc(f.mais_nova.contada_em)+'): esta será descartada automaticamente, sem ajustar o estoque.':'O saldo do sistema de cada item passa a ser o contado. A diferença fica registrada no histórico.')+'</p>'+D.campoD('Observação (opcional)','<textarea class="ent" id="iv-obs" maxlength="500"></textarea>')+D.rodapeDlg('Conferir'));return true}
  if(b.id==='iv-descartar'){D.abrirDlg('Descartar contagem','<form id="f-iv-conf" data-dec="descartar" novalidate><div class="dlg-corpo"><p class="nota">A contagem fica guardada como descartada e não muda o estoque.</p>'+D.campoD('Motivo','<textarea class="ent" id="iv-obs" maxlength="500"></textarea>')+D.rodapeDlg('Descartar'));return true}
  if(b.matches&&b.matches('tr.lp[data-iv]')){abrirFichaInv(b.dataset.iv);return true}
  return false;
});
M.envios.push(function(e){
  var f=e.target; if(f.id!=='f-iv-conf') return false; e.preventDefault();
  var bt=f.querySelector('button[type=submit]'); if(bt.disabled) return true; bt.disabled=true;
  api('conferir',{id:est.ficha.inventario.id,decisao:f.dataset.dec,obs:$('#iv-obs').value}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);est.lista=null;abrirFichaInv(est.ficha.inventario.id,true)}).catch(function(x){bt.disabled=false;D.erroDlg(x)});
  return true;
});
document.addEventListener('change',function(e){var t=e.target;if(!t)return;
  if(t.id==='iv-mes'||t.id==='iv-sit'){est.mes=$('#iv-mes').value;est.sit=$('#iv-sit').value;abrirInv();return}
  if(t.id==='es-un'){est.un=t.value;abrirEstoque();return}});
document.addEventListener('click',function(e){var tr=e.target.closest&&e.target.closest('tr.lp[data-iv]');if(tr&&!e.target.closest('button,a,input')){abrirFichaInv(tr.dataset.iv)}});

/* liberação em etapas, igual ao resto do Compras */
function g(fn){return function(){if(!pode('comp_cadastrar')){$('#tela').innerHTML=D.titulo('Compras e estoque')+'<p class="vazio">Módulo em teste. Em breve disponível.</p>';return}return fn.apply(this,arguments)}}
abrirInv=g(abrirInv);abrirFichaInv=g(abrirFichaInv);abrirEstoque=g(abrirEstoque);
M.telas['compras-inv']={render:function(){if(est.lista)pintaInv()},abrir:abrirInv};
M.telas['compras-estoque']={render:function(){if(est.estoque)pintaEstoque()},abrir:abrirEstoque};
M.rotas.push([/^inventario\/([0-9a-f-]{36})$/i,function(m,s){abrirFichaInv(m[1],s)}]);
})();
