/* Módulo Documentos regulatórios (15/12/2026). Lê as mesmas tabelas do site atual de documentos pela função documentos-api.
   Telas: Painel, Conferência, Vencimentos, Consulta e a ficha da unidade (#doc/<id>).
   VERSÃO DE TESTE: só consulta. As gravações (anexar, conferir, avisos, observação, prazo, mensagens) entram depois da aprovação. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc;
var API=D.docApi;
function api(a,d){return D.api(a,d,API)}
var ITENS=window.DOC_ITENS||[], ITEM={}, ITENS_U=ITENS.filter(function(i){return !i.interno});
ITENS.forEach(function(i){ITEM[i.key]=i});
var CONSULTA=[['contrato_social','Contrato social e alterações'],['alvara_func','Alvará de funcionamento'],['inscricao_municipal','Inscrição municipal'],['licenca_sanitaria','Alvará / licença sanitária'],['contrato','Contrato de locação']];
var est={p:null,cons:null,f:null,fid:null,busca:'',uf:'',sit:'',vFaixa:'60',cBusca:'',cUf:'',cAba:'geral',carregando:false};
var TESTE='<p class="nota doc-teste">Versão de teste: só consulta. Anexar, conferir, avisos, observações, prazo e mensagens entram depois da aprovação.</p>';

// ---------- regras copiadas do site atual (core.js e admin.html) ----------
function ehIncompleto(it){return /^INCOMPLETO:/i.test((it&&it.revisao_obs)||'')}
function obsRev(o){return String(o||'').replace(/^INCOMPLETO:\s*/i,'')}
function situacao(def,it,nArq){
  it=it||{};
  if(def.interno) return nArq>0?{cod:'ok',rot:'Anexado ('+nArq+')',c:'s',res:true}:{cod:'nd',rot:'Não anexado',c:'n',res:true};
  if(it.revisao==='recusado') return ehIncompleto(it)?{cod:'incompleto',rot:'Incompleto – complementar',c:'a',res:false}:{cod:'recusado',rot:'Não aceito – reenviar',c:'d',res:false};
  if(def.tipo==='info') return (it.texto||'').trim()?{cod:'ok',rot:'Informado',c:'s',res:true}:{cod:'pendente',rot:'Pendente',c:'d',res:false};
  var st=it.status||'pendente';
  if(st==='enviado') return nArq>0?{cod:'ok',rot:it.revisao==='aprovado'?'Aprovado':'Enviado',c:'s',res:true}:{cod:'pendente',rot:'Falta anexar',c:'d',res:false};
  if(st==='protocolo') return it.protocolo_num&&it.protocolo_data?{cod:'protocolo',rot:'Protocolo',c:'a',res:true}:{cod:'pendente',rot:'Protocolo incompleto',c:'d',res:false};
  if(st==='nao_possui'){
    if(!def.obrig) return {cod:'nd',rot:'Não disponível',c:'n',res:true};
    return (it.justificativa||'').trim().length>=10?{cod:'justificado',rot:'Não possui (justificado)',c:'a',res:true}:{cod:'pendente',rot:'Falta justificativa',c:'d',res:false};
  }
  if(st==='nao_se_aplica') return {cod:'nd',rot:'Não se aplica',c:'n',res:true};
  return {cod:'pendente',rot:def.obrig?'Pendente':'Opcional – pendente',c:def.obrig?'d':'n',res:false};
}
function dias(hoje,iso){return Math.round((new Date(iso+'T00:00:00')-new Date(hoje+'T00:00:00'))/864e5)}
function resumo(itens,arqs,hoje){
  var by={},cnt={};itens.forEach(function(r){by[r.item_key]=r});arqs.forEach(function(a){cnt[a.item_key]=(cnt[a.item_key]||0)+1});
  var R={resolvidos:0,criticos:[],opcionais:[],protocolos:[],vencidos:[],vencendo:[],recusados:[],sits:{},by:by,cnt:cnt};
  ITENS.forEach(function(d){
    var it=by[d.key], s=situacao(d,it,cnt[d.key]||0); R.sits[d.key]=s;
    if(d.interno) return;
    if(s.res) R.resolvidos++;
    else if(s.cod==='recusado'||s.cod==='incompleto') R.recusados.push(d);
    else if(d.obrig) R.criticos.push(d); else R.opcionais.push(d);
    if(s.cod==='protocolo') R.protocolos.push(d);
    if(d.validade&&it&&it.validade&&it.status==='enviado'){var n=dias(hoje,it.validade);
      if(n<0) R.vencidos.push({d:d,dias:n,data:it.validade}); else if(n<=60) R.vencendo.push({d:d,dias:n,data:it.validade})}
  });
  R.pct=Math.round(R.resolvidos/ITENS_U.length*100);
  return R;
}
function alertas(u,R,itens,hoje){
  var a=[], dp=u.prazo?dias(hoje,String(u.prazo).slice(0,10)):999, pend=R.criticos.length+R.recusados.length;
  var nAt=itens.filter(function(i){return /^⚠️ ATENÇÃO/.test(i.obs_interna||'')}).length;
  if(nAt) a.push(['d',nAt+' para você decidir']);
  if(R.recusados.length) a.push(['d',R.recusados.length+' não aceito(s)/incompleto(s)']);
  if(R.criticos.length) a.push(['d',R.criticos.length+' obrigatório(s) pendente(s)']);
  if(pend&&dp<0) a.push(['d','Prazo vencido há '+(-dp)+'d']); else if(pend&&dp<=3) a.push(['a',dp===0?'Prazo vence hoje':'Prazo em '+dp+'d']);
  R.vencidos.forEach(function(v){a.push(['d',v.d.curto+' vencido ('+D.dt(v.data)+')'])});
  R.vencendo.forEach(function(v){a.push(['a',v.d.curto+' vence em '+v.dias+'d'])});
  if(R.protocolos.length) a.push(['a','Só protocolo: '+R.protocolos.map(function(d){return d.curto}).join(', ')]);
  var nObs=itens.filter(function(i){return (i.obs_interna||'').trim()}).length;
  if(nObs) a.push(['n',nObs+' observação(ões)']);
  if(!u.ultimo_acesso) a.push(['n','Ainda não acessou']);
  return a;
}
function pontos(R){return '<span class="doc-pts">'+ITENS_U.map(function(d){var s=R.sits[d.key];return '<i class="'+s.c+'" title="'+esc(d.curto+': '+s.rot)+'"></i>'}).join('')+'</span>'}
function barraPct(p){return '<span class="doc-pct"><span class="trilho"><span class="ench" style="width:'+p+'%"></span></span><b>'+p+'%</b></span>'}
function tags(l){return l.map(function(x){return D.tag([x[1],x[0]])}).join(' ')}
function cnpj(v){var d=String(v||'').replace(/\D/g,'');return d.length===14?d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):(v||'—')}
function tam(n){return !n?'':n>1048576?(n/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB'}

// ---------- dados do painel (uma busca para Painel, Conferência e Vencimentos) ----------
function linhas(){
  var p=est.p; if(!p) return null;
  var it={},ar={};
  p.itens.forEach(function(i){(it[i.unidade_id]=it[i.unidade_id]||[]).push(i)});
  p.arquivos.forEach(function(a){(ar[a.unidade_id]=ar[a.unidade_id]||[]).push(a)});
  var un=D.estado.unidade?p.unidades.filter(function(u){return u.id===D.estado.unidade}):p.unidades;
  return un.map(function(u){var I=it[u.id]||[],A=ar[u.id]||[],R=resumo(I,A,p.hoje);return {u:u,I:I,A:A,R:R,al:alertas(u,R,I,p.hoje)}});
}
async function carregaPainel(){
  if(est.carregando) return; est.carregando=true;
  try{est.p=await api('painel');}catch(x){est.carregando=false;if(/^doc-/.test(D.estado.tela))$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>';return}
  est.carregando=false; if(/^doc-/.test(D.estado.tela)) M.telas[D.estado.tela].render();
}

// ---------- Painel ----------
function telaPainel(){
  var L=linhas(), h=D.titulo('Documentos regulatórios',L?'<button type="button" class="botao sec" id="doc-csv">Exportar relatório</button>':'','Documentos dos imóveis e das unidades: situação de cada unidade. Abra a unidade para ver os documentos.')+TESTE;
  if(!L) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var tot=L.length, comp=L.filter(function(l){return l.R.pct===100}).length, crit=L.filter(function(l){return l.R.criticos.length+l.R.recusados.length}).length,
      env=L.filter(function(l){return l.u.enviado_em}).length, nao=L.filter(function(l){return !l.u.ultimo_acesso}).length;
  function card(rot,n,c,sit,det){return '<button type="button" class="card'+(n?'':' zero')+'" style="--c:var('+c+')" data-doc-sit="'+sit+'"><span class="ac">'+esc(rot)+'</span><span class="nums"><span class="v">'+n+'</span></span>'+(det?'<span class="det">'+esc(det)+'</span>':'')+'</button>'}
  h+='<div class="cards doc-cards">'+card('Unidades',tot,'--blue','','')+card('100% completas',comp,'--green','ok','')+card('Com pendência obrigatória',crit,'--red','pend','')+card('Enviaram para análise',env,'--blue','rev','aguardando revisão: filtre abaixo')+card('Não acessaram',nao,'--gray','nao','')+'</div>';
  var ufs=[];L.forEach(function(l){if(l.u.uf&&ufs.indexOf(l.u.uf)<0)ufs.push(l.u.uf)});ufs.sort();
  h+='<div class="filtros"><label class="campo c-busca"><span>Buscar</span><input class="busca" id="doc-busca" type="search" placeholder="Unidade, cidade, responsável" value="'+esc(est.busca)+'"></label>'+
    D.campo('UF','<select class="sel" id="doc-uf">'+D.opt('','Todas',est.uf)+ufs.map(function(u){return D.opt(u,u,est.uf)}).join('')+'</select>')+
    D.campo('Situação','<select class="sel" id="doc-sit">'+D.opt('','Todas',est.sit)+D.opt('pend','Com pendência obrigatória',est.sit)+D.opt('ok','100% completas',est.sit)+D.opt('nao','Não acessaram',est.sit)+D.opt('rev','Enviadas, aguardando revisão',est.sit)+'</select>')+'<span class="contagem" id="doc-cont"></span></div>';
  var q=est.busca.toLowerCase(), vis=L.filter(function(l){var u=l.u;
    return (!q||[u.nome,u.cidade,u.responsavel,u.razao_social].join(' ').toLowerCase().indexOf(q)>=0)&&(!est.uf||u.uf===est.uf)&&
      (!est.sit||(est.sit==='pend'&&l.R.criticos.length+l.R.recusados.length)||(est.sit==='ok'&&l.R.pct===100)||(est.sit==='nao'&&!u.ultimo_acesso)||(est.sit==='rev'&&u.enviado_em&&l.I.some(function(i){return !i.revisao})))});
  est.vis=vis;
  h+='<div class="tabela cartoes"><table><thead><tr><th>Unidade</th><th>Progresso</th><th>Documentos</th><th>Alertas</th><th>Último acesso</th></tr></thead><tbody>'+
    vis.map(function(l){var u=l.u;return '<tr class="lp" data-doc-u="'+esc(u.id)+'" tabindex="0"><td class="c1"><b>'+esc(u.nome)+'</b><span class="fraco doc-sub">'+esc((u.cidade||'')+(u.uf?'/'+u.uf:''))+(u.responsavel?' · '+esc(u.responsavel):'')+'</span></td>'+
      '<td class="cl">'+barraPct(l.R.pct)+(u.enviado_em?'<span class="fraco doc-sub">enviado em '+D.dt(u.enviado_em)+'</span>':'')+'</td><td class="cl">'+pontos(l.R)+'</td><td class="cl doc-al">'+(tags(l.al)||'<span class="fraco">—</span>')+'</td><td class="cl num">'+(u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'—')+'</td></tr>'}).join('')+
    (vis.length?'':'<tr><td colspan="5" class="vazio">Nenhuma unidade com esse filtro.</td></tr>')+'</tbody></table></div>';
  h+='<p class="nota-rodape">Ordem dos documentos nos quadrinhos: '+ITENS_U.map(function(d){return esc(d.curto)}).join(' · ')+'.</p>';
  return h;
}
function exportar(){
  var L=est.vis||[], q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  var head=['Unidade','Cidade','UF','Responsável','Razão social','CNPJ','Progresso (%)','Prazo','Enviado para análise','Último acesso','Alertas'].concat(ITENS.map(function(d){return d.curto}));
  var rows=L.map(function(l){var u=l.u;return [u.nome,u.cidade,u.uf,u.responsavel,u.razao_social,cnpj(u.cnpj),l.R.pct,u.prazo?D.dt(u.prazo):'',u.enviado_em?D.dt(u.enviado_em):'',u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'',l.al.map(function(a){return a[1]}).join(' | ')].concat(ITENS.map(function(d){return l.R.sits[d.key].rot}))});
  var csv='﻿'+[head].concat(rows).map(function(r){return r.map(q).join(';')}).join('\r\n');
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='documentos_regulatorios_'+D.hoje()+'.csv';a.click();
}

// ---------- Conferência ----------
function telaConf(){
  var L=linhas(), h=D.titulo('Conferência','','O que está esperando Operações decidir: documentos enviados sem revisão e observações marcadas com ATENÇÃO.')+TESTE;
  if(!L) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var fila=[];
  L.forEach(function(l){l.I.forEach(function(i){var d=ITEM[i.item_key];if(!d||d.interno)return;
    var nA=l.R.cnt[i.item_key]||0, at=/^⚠️ ATENÇÃO/.test(i.obs_interna||'');
    var aguarda=(i.status==='enviado'&&nA>0||i.status==='protocolo'||i.status==='nao_possui'||(d.tipo==='info'&&(i.texto||'').trim()))&&!i.revisao;
    if(at||aguarda) fila.push({l:l,i:i,d:d,nA:nA,at:at})})});
  fila.sort(function(a,b){return (b.at-a.at)||String(a.i.updated_at||'').localeCompare(String(b.i.updated_at||''))});
  h+='<div class="tabela cartoes"><table><thead><tr><th>Unidade</th><th>Documento</th><th>Situação</th><th>Arquivos</th><th>Atualizado em</th><th>Motivo</th></tr></thead><tbody>'+
    fila.map(function(x){var s=situacao(x.d,x.i,x.nA);return '<tr class="lp" data-doc-u="'+esc(x.l.u.id)+'" data-doc-k="'+esc(x.d.key)+'" tabindex="0"><td class="c1"><b>'+esc(x.l.u.nome)+'</b></td><td class="cl">'+esc(x.d.titulo)+'</td><td class="cl">'+D.tag([s.rot,s.c])+'</td><td class="cl num">'+x.nA+'</td><td class="cl num">'+(x.i.updated_at?D.dt(x.i.updated_at):'—')+'</td><td class="cl">'+(x.at?D.tag(['Para você decidir','d']):'<span class="fraco">sem revisão</span>')+'</td></tr>'}).join('')+
    (fila.length?'':'<tr><td colspan="6" class="vazio">Nada esperando conferência.</td></tr>')+'</tbody></table></div><p class="nota-rodape">'+D.plural(fila.length,'item','itens')+'.</p>';
  return h;
}

// ---------- Vencimentos ----------
function telaVenc(){
  var L=linhas(), h=D.titulo('Vencimentos','','Documentos enviados com validade: vencidos e a vencer.')+TESTE;
  if(!L) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var lim=est.vFaixa==='venc'?-1:+est.vFaixa, rows=[];
  L.forEach(function(l){l.R.vencidos.concat(l.R.vencendo).forEach(function(v){if(v.dias<=lim)rows.push({l:l,v:v})})});
  rows.sort(function(a,b){return a.v.dias-b.v.dias});
  var nV=0,n7=0,n30=0,n60=0;L.forEach(function(l){l.R.vencidos.forEach(function(){nV++});l.R.vencendo.forEach(function(v){if(v.dias<=7)n7++;if(v.dias<=30)n30++;n60++})});
  function card(rot,n,c,f){return '<button type="button" class="card'+(n?'':' zero')+'" style="--c:var('+c+')" data-doc-vf="'+f+'"><span class="ac">'+esc(rot)+'</span><span class="nums"><span class="v">'+n+'</span></span></button>'}
  h+='<div class="cards doc-cards">'+card('Vencidos',nV,'--red','venc')+card('Vencem em até 7 dias',n7,'--red','7')+card('Vencem em até 30 dias',n30,'--amber','30')+card('Vencem em até 60 dias',n60,'--blue','60')+'</div>';
  h+='<div class="filtros">'+D.campo('Mostrar','<select class="sel" id="doc-vf">'+D.opt('venc','Só vencidos',est.vFaixa)+D.opt('7','Vencidos e até 7 dias',est.vFaixa)+D.opt('30','Vencidos e até 30 dias',est.vFaixa)+D.opt('60','Vencidos e até 60 dias',est.vFaixa)+'</select>')+'<span class="contagem">'+D.plural(rows.length,'documento','documentos')+'</span></div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Unidade</th><th>Documento</th><th>Validade</th><th>Situação</th></tr></thead><tbody>'+
    rows.map(function(r){var v=r.v;return '<tr class="lp" data-doc-u="'+esc(r.l.u.id)+'" data-doc-k="'+esc(v.d.key)+'" tabindex="0"><td class="c1"><b>'+esc(r.l.u.nome)+'</b></td><td class="cl">'+esc(v.d.titulo)+'</td><td class="cl num">'+D.dt(v.data)+'</td><td class="cl">'+(v.dias<0?D.tag(['Vencido há '+(-v.dias)+'d','d']):D.tag([v.dias===0?'Vence hoje':'Vence em '+v.dias+'d',v.dias<=30?'a':'i']))+'</td></tr>'}).join('')+
    (rows.length?'':'<tr><td colspan="4" class="vazio">Nenhum documento nesta faixa.</td></tr>')+'</tbody></table></div>';
  return h;
}

// ---------- Consulta (visão do consultor) ----------
function sitCons(k,it,n,hoje){
  it=it||{};
  if(it.revisao==='recusado') return ehIncompleto(it)?['Incompleto','a','pend']:['Não aceito','d','pend'];
  if(it.status==='protocolo') return ['Protocolo','a','prot'];
  if(it.status==='enviado'&&n){if(it.validade&&it.validade<hoje)return ['Vencido','d','venc'];return [k==='contrato_social'?'Anexado':'Válido','s','ok']}
  if(it.status==='nao_possui') return ['Não possui','a','pend'];
  if(it.status==='nao_se_aplica') return ['Não se aplica','n','na'];
  if(k==='contrato_social') return n?['Anexado','s','ok']:['Pendente','d','pend'];
  return ['Pendente','d','pend'];
}
function telaCons(){
  var c=est.cons, h=D.titulo('Consulta',c?'<button type="button" class="botao sec" id="doc-cons-csv">Exportar planilha</button>':'','Somente leitura: contrato social, alvará de funcionamento, inscrição municipal, licença sanitária e contrato de locação.');
  if(!c) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var it={},ar={};c.itens.forEach(function(i){it[i.unidade_id+'|'+i.item_key]=i});c.arquivos.forEach(function(a){var k=a.unidade_id+'|'+a.item_key;(ar[k]=ar[k]||[]).push(a)});
  var un=D.estado.unidade?c.unidades.filter(function(u){return u.id===D.estado.unidade}):c.unidades;
  var L=un.map(function(u){var cel={};CONSULTA.forEach(function(k){var i=it[u.id+'|'+k[0]],a=ar[u.id+'|'+k[0]]||[];cel[k[0]]={i:i,a:a,s:sitCons(k[0],i,a.length,c.hoje)}});return {u:u,cel:cel}});
  est.consVis=L;
  h+='<div class="cards doc-cards">'+CONSULTA.map(function(k){var ok=0,pr=0;L.forEach(function(l){var s=l.cel[k[0]].s[2];if(s==='ok')ok++;else if(s==='prot')pr++});
    return '<div class="card" style="--c:var(--blue);cursor:default"><span class="ac">'+esc(k[1])+'</span><span class="nums"><span class="v">'+ok+'</span><span class="val">de '+L.length+' regulares</span></span><span class="det">'+pr+' em protocolo · '+(L.length-ok-pr)+' pendentes</span></div>'}).join('')+'</div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Unidade</th>'+CONSULTA.map(function(k){return '<th>'+esc(k[1])+'</th>'}).join('')+'</tr></thead><tbody>'+
    L.map(function(l){return '<tr><td class="c1"><b>'+esc(l.u.nome)+'</b><span class="fraco doc-sub">'+esc((l.u.cidade||'')+(l.u.uf?'/'+l.u.uf:''))+'</span></td>'+CONSULTA.map(function(k){var x=l.cel[k[0]],s=x.s,sub='';
      if(k[0]==='contrato_social')sub=x.a.length?D.plural(x.a.length,'arquivo','arquivos'):'';else if(s[2]==='prot')sub=x.i&&x.i.protocolo_data?'desde '+D.dt(x.i.protocolo_data):'';else if(x.i&&x.i.validade&&(s[2]==='ok'||s[2]==='venc'))sub='val. '+D.dt(x.i.validade);else if(s[2]==='ok')sub='sem vencimento';
      return '<td class="cl">'+D.tag([s[0],s[1]])+(sub?'<span class="fraco doc-sub">'+esc(sub)+'</span>':'')+'</td>'}).join('')+'</tr>'}).join('')+'</tbody></table></div>';
  return h;
}
function exportarCons(){
  var L=est.consVis||[], q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  var head=['Unidade','Cidade','UF','Razão social','CNPJ'].concat(CONSULTA.map(function(k){return k[1]}));
  var rows=L.map(function(l){return [l.u.nome,l.u.cidade,l.u.uf,l.u.razao_social,cnpj(l.u.cnpj)].concat(CONSULTA.map(function(k){var x=l.cel[k[0]];return x.s[0]+(x.i&&x.i.validade?' (val. '+D.dt(x.i.validade)+')':'')}))});
  var csv='﻿'+[head].concat(rows).map(function(r){return r.map(q).join(';')}).join('\r\n');
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='consulta_documentos_'+D.hoje()+'.csv';a.click();
}

// ---------- Ficha da unidade › Documentos ----------
function telaFicha(){
  var f=est.f;
  if(!f) return D.titulo('Documentos da unidade','<button type="button" class="botao sec" data-ir="doc-painel">Voltar ao painel</button>','')+'<p class="vazio">Carregando…</p>';
  var u=f.unidade, R=resumo(f.itens,f.arquivos,f.hoje), al=alertas(u,R,f.itens,f.hoje);
  var h=D.titulo(u.nome,'<button type="button" class="botao sec" data-ir="doc-painel">Voltar ao painel</button>','Documentos regulatórios · '+esc((u.cidade||'')+(u.uf?'/'+u.uf:'')))+TESTE;
  h+=D.secao('doc-resumo','Situação','','',
    '<div class="cp">'+barraPct(R.pct)+'<div class="doc-al">'+(tags(al)||D.tag(['Sem alertas','s']))+'</div>'+
    '<dl class="kv kv3">'+D.kvi('Razão social',esc(u.razao_social||'—'))+D.kvi('CNPJ',esc(cnpj(u.cnpj)))+D.kvi('Responsável',esc(u.responsavel||'—'))+
      D.kvi('Prazo',u.prazo?D.dt(u.prazo):'—')+D.kvi('Enviado para análise',u.enviado_em?D.dtHora(u.enviado_em):'não')+D.kvi('Último acesso',u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'nunca')+
      D.kvi('Telefone de contato',esc(u.telefone||'—'))+D.kvi('E-mail',esc(u.email||'—'))+D.kvi('WhatsApp',esc(u.whatsapp||'—'))+'</dl></div>');
  h+=D.secao('doc-tabela','Resumo dos documentos','','','<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Documento</th><th>Situação</th><th>Emissão</th><th>Validade</th><th class="r">Arquivos</th></tr></thead><tbody>'+
    ITENS.map(function(d){var it=R.by[d.key]||{},s=R.sits[d.key];return '<tr class="lp" data-doc-ir="'+esc(d.key)+'"><td>'+esc(d.titulo)+'</td><td>'+D.tag([s.rot,s.c])+'</td><td class="num">'+(it.emissao?D.dt(it.emissao):'—')+'</td><td class="num">'+(it.validade?D.dt(it.validade):'—')+'</td><td class="r num">'+(R.cnt[d.key]||0)+'</td></tr>'}).join('')+'</tbody></table></div>');
  ITENS.forEach(function(d,n){
    var it=R.by[d.key]||{}, s=R.sits[d.key], fl=f.arquivos.filter(function(a){return a.item_key===d.key}), av=f.avisos.filter(function(a){return a.item_key===d.key});
    var tg=(n+1)+'. '+(d.interno?'Documento da empresa · anexado por Operações':(d.obrig?'Obrigatório':'Se disponível')+(d.protocolo?' · aceita protocolo':''));
    var c='<div class="cp"><p class="nota">'+esc(tg)+'</p>';
    if(d.validade||it.emissao) c+='<dl class="kv kv3">'+D.kvi('Emissão',it.emissao?D.dt(it.emissao):'—')+(d.validade?D.kvi(d.validade,it.validade?D.dt(it.validade)+(function(){var x=dias(f.hoje,it.validade);return ' '+D.tag([x<0?'Vencido há '+(-x)+'d':'Vence em '+x+'d',x<0?'d':x<=60?'a':'s'])})():'—'):'')+'</dl>';
    if(it.status==='protocolo') c+='<p>Protocolo nº '+esc(it.protocolo_num||'—')+(it.protocolo_data?' de '+D.dt(it.protocolo_data):'')+'</p>';
    if(it.status==='nao_possui'&&it.justificativa) c+='<p><b>Justificativa:</b> '+esc(it.justificativa)+'</p>';
    if(d.tipo==='info') c+=it.texto?'<p class="doc-texto">'+esc(it.texto)+'</p>':'<p class="fraco">Não informado.</p>';
    if(it.revisao==='recusado') c+=ehIncompleto(it)?'<p class="doc-inc"><b>Incompleto:</b> '+esc(obsRev(it.revisao_obs))+'</p>':'<p class="doc-rec"><b>Não aceito:</b> '+esc(it.revisao_obs||'')+'</p>';
    if(fl.length) c+='<div class="tabela sem-borda"><table data-funil="nao"><tbody>'+fl.map(function(a){return '<tr><td>'+esc(a.nome)+'</td><td class="num fraco">'+tam(a.tamanho)+' · '+D.dt(a.created_at)+'</td><td class="r"><button type="button" class="btn sm" data-doc-arq="'+esc(a.id)+'">Ver</button> <button type="button" class="btn sm" data-doc-baixar="'+esc(a.id)+'">Baixar</button></td></tr>'}).join('')+'</tbody></table></div>';
    else if(d.tipo!=='info') c+='<p class="fraco">Nenhum arquivo.</p>';
    if(av.length) c+='<div class="doc-avisos"><b>Avisos ao responsável</b> (a unidade vê neste documento)'+av.map(function(a){return '<p><span class="fraco">'+D.dtHora(a.created_at)+'</span> '+esc(a.texto)+'</p>'}).join('')+'</div>';
    if(f.conferir&&(it.obs_interna||'').trim()) c+='<div class="doc-obs'+(/^⚠️ ATENÇÃO/.test(it.obs_interna)?' at':'')+'"><b>Observação de Operações</b> (interna, a unidade não vê)<p>'+esc(it.obs_interna)+'</p></div>';
    c+='</div>';
    h+=D.secao('doc-i-'+d.key,d.titulo,'',D.tag([s.rot,s.c])+(it.revisao==='aprovado'&&s.rot!=='Aprovado'?' '+D.tag(['Aprovado','s']):''),c);
  });
  if(f.conferir) h+=D.secao('doc-hist','Histórico','',''+'',f.historico.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th><th>Detalhe</th></tr></thead><tbody>'+f.historico.map(function(x){return '<tr><td class="num">'+D.dtHora(x.created_at)+'</td><td>'+esc(x.autor)+'</td><td>'+esc(x.acao)+'</td><td>'+esc(x.detalhe||'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="vazio">Sem registros.</p>');
  return h;
}
async function abrirFicha(id,doEndereco){
  D.estado.tela='doc-ficha'; D.estado.menu='doc-painel'; est.fid=id; if(!est.f||est.f.unidade.id!==id) est.f=null;
  if(!doEndereco) D.navega('#doc/'+id);
  D.marcaMenu(); $('#tela').innerHTML=telaFicha(); window.scrollTo(0,0);
  try{var r=await api('ficha',{unidade_id:id});if(est.fid!==id)return;est.f=r;if(D.estado.tela==='doc-ficha'){$('#tela').innerHTML=telaFicha();if(est.irPara){var el=document.getElementById('doc-i-'+est.irPara);est.irPara='';if(el)el.scrollIntoView()}}}
  catch(x){$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}

// ---------- registro no sistema ----------
function telaDe(fn,dados){return {render:function(){$('#tela').innerHTML=fn()},abrir:function(rec){if(rec||!est.p)est.p=rec?null:est.p;$('#tela').innerHTML=fn();if(!est.p)carregaPainel()}}}
M.telas['doc-painel']=telaDe(telaPainel);
M.telas['doc-conferencia']=telaDe(telaConf);
M.telas['doc-vencimentos']=telaDe(telaVenc);
M.telas['doc-consulta']={render:function(){$('#tela').innerHTML=telaCons()},abrir:function(rec){if(rec)est.cons=null;$('#tela').innerHTML=telaCons();if(!est.cons)api('consulta').then(function(r){est.cons=r;if(D.estado.tela==='doc-consulta')$('#tela').innerHTML=telaCons()}).catch(function(x){$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'})}};
M.telas['doc-ficha']={render:function(){$('#tela').innerHTML=telaFicha()},abrir:function(){if(est.fid)abrirFicha(est.fid,true);else D.ir('doc-painel')}};
M.rotas.push([/^doc\/([0-9a-f-]{36})$/i,function(m,s){abrirFicha(m[1].toLowerCase(),s)}]);
M.cliques.push(function(b){
  if(b.id==='doc-csv'){exportar();return true}
  if(b.id==='doc-cons-csv'){exportarCons();return true}
  if(b.dataset.docSit!==undefined){est.sit=b.dataset.docSit;M.telas['doc-painel'].render();return true}
  if(b.dataset.docVf!==undefined){est.vFaixa=b.dataset.docVf;M.telas['doc-vencimentos'].render();return true}
  if(b.dataset.docArq){D.abrirArquivo(b.dataset.docArq,function(i){return api('arquivo',{arquivo_id:i})});return true}
  if(b.dataset.docBaixar){api('arquivo',{arquivo_id:b.dataset.docBaixar,baixar:true}).then(function(r){var a=document.createElement('a');a.href=r.url;a.download=r.nome||'';document.body.appendChild(a);a.click();a.remove()}).catch(function(x){D.avisar(x.message)});return true}
  return false;
});
// linhas clicáveis (não são botões): abrem a ficha da unidade, no documento quando houver
document.addEventListener('click',function(e){
  var tr=e.target.closest&&e.target.closest('tr[data-doc-u],tr[data-doc-ir]'); if(!tr||e.target.closest('button,a')) return;
  if(tr.dataset.docIr){var el=document.getElementById('doc-i-'+tr.dataset.docIr);if(el)el.scrollIntoView();return}
  est.irPara=tr.dataset.docK||''; abrirFicha(tr.dataset.docU);
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-doc-u]')){e.preventDefault();e.target.click()}});
M.mudancas.push(function(t){
  if(t.id==='doc-uf'){est.uf=t.value;M.telas['doc-painel'].render()}
  else if(t.id==='doc-sit'){est.sit=t.value;M.telas['doc-painel'].render()}
  else if(t.id==='doc-vf'){est.vFaixa=t.value;M.telas['doc-vencimentos'].render()}
});
var tBusca;
document.addEventListener('input',function(e){if(e.target.id==='doc-busca'){est.busca=e.target.value;clearTimeout(tBusca);tBusca=setTimeout(function(){var pos=e.target.selectionStart;M.telas['doc-painel'].render();var i=$('#doc-busca');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)}});
})();
