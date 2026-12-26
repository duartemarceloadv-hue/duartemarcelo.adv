/* Teste do novo layout (26/12/2026), versão 2: os mesmos 23 campos da lista de Pedidos de hoje, as ações ("O que fazer"), a validação,
   as notas e entregas de cada pedido, e os mesmos filtros. Só leitura: usa a sessão do sistema e as ações "pedidos" (pedidos-api) e "colunas" (datas-api).
   Clicar num pedido abre a ficha de sempre. Nada é gravado. */
(function(){
"use strict";
var SUPA_URL='https://xqxjmeioodmdhxhivyqu.supabase.co';
var SUPA_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxeGptZWlvb2RtZGh4aGl2eXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEyOTYwODYsImV4cCI6MjEwNjg3MjA4Nn0.0-Qpbo1xBIeh5vrfBiOe3vcCybuRrTclfNEKJ2VCa6M';
var API=SUPA_URL+'/functions/v1/pedidos-api', DATAS=SUPA_URL+'/functions/v1/datas-api';
var sb=window.supabase.createClient(SUPA_URL,SUPA_KEY,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'dh-pedidos-novo'}});
var $=function(s){return document.querySelector(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var R=function(v){return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})};
var D=function(iso){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||'');return m?m[3]+'/'+m[2]+'/'+m[1]:''};
var DM=function(t){var d=new Date(t);return ('0'+d.getUTCDate()).slice(-2)+'/'+('0'+(d.getUTCMonth()+1)).slice(-2)};
var DIA=86400000, T=function(iso){return Date.parse((iso||'').slice(0,10)+'T00:00:00Z')};
var plural=function(n,a,b){return n+' '+(n===1?a:b)};
// nomes e cores: iguais aos da lista de hoje (app.js)
var SIT_CURTA={E:'No laboratório',L:'Confirmado pelo lab.',C:'A caminho',R:'Recebido',X:'Cancelado',D:'Rascunho'};
var SIT_COR={E:'a',L:'a',C:'a',R:'s',X:'n',D:'n'};
var SIT_PAG_COL={bonificacao:['Bonificação','n'],pago:['Pago','s'],pago_planilha:['Pago pela planilha','a'],confirmar_pagamento:['Confirmar pagamento','a'],em_dia:['Em dia','s'],atrasado:['Atrasado','d'],sem_parcela:['Sem parcela','n'],cancelado:['Cancelado','n']};
var COLUNAS={E:{n:'No laboratório',c:'#b45309'},L:{n:'Confirmados pelo laboratório',c:'#b45309'},C:{n:'A caminho da unidade',c:'#1f6feb'},R:{n:'Recebidos',c:'#15803d'},X:{n:'Cancelados',c:'#6b7280'},D:{n:'Rascunhos',c:'#6b7280'}};
var etapaTxt=function(e){e=String(e||'').toLowerCase();return e.charAt(0).toUpperCase()+e.slice(1)};
var limpa=function(t){return String(t||'').replace(/\s+/g,' ').trim()};
var tag=function(t,txt){return '<span class="lt-tag '+({s:'o',a:'w',d:'b',i:'i',n:''}[t]||'')+'">'+esc(txt)+'</span>'};
var est={dados:null,ex:{},vista:'q',busca:'',sit:'',lab:'',un:'',etapa:'',pag:'',parc:'',nf:'',atr:'',de:'',ate:'',ordem:'urgencia',acao:false,nbate:false,filtros:true,mais:{},abre:{},todos:false,qtd:0,total:0};
var POR=24;

async function chamar(url,corpo){
  var s=(await sb.auth.getSession()).data.session; if(!s)return {semSessao:true};
  var r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+s.access_token,'apikey':SUPA_KEY},body:JSON.stringify(corpo)});
  var j=await r.json().catch(function(){return null}); if(!r.ok||!j)throw new Error((j&&j.erro)||'Falha ao carregar.'); return j;
}
async function carregar(){
  var j;
  try{j=await chamar(API,{acao:'pedidos',limite:2000})}catch(e){$('#lt').innerHTML='<div class="lt-erro">'+esc(e.message)+' <a href="index.html">Abrir o sistema</a></div>';return}
  if(j.semSessao){$('#lt').innerHTML='<p class="lt-vazio">Entre primeiro no sistema: <a href="index.html">abrir o sistema</a>. Depois volte a esta página.</p>';return}
  est.hoje=j.hoje||new Date().toISOString().slice(0,10); est.qtd=j.qtd||0; est.total=j.total||0; est.rasc=j.rascunhos||0;
  est.dados=(j.itens||[]).filter(function(p){return !p.teste});
  desenha();
  // modalidade, nova previsão e data de criação vêm da API de datas, em segundo plano (como na lista de hoje)
  try{var ids=est.dados.map(function(p){return p.id});var x=await chamar(DATAS,{ids:ids,colunas:true});if(x&&x.itens){est.ex=x.itens;desenha()}}catch(e){}
}

function atrasoDe(p){
  var canc=p.sit==='X', aberto=!canc&&!p.rec;
  return canc?0:(aberto?p.atraso:(p.rec&&p.prazo?Math.round((T(p.rec)-T(p.prazo))/DIA):0));
}
/* Todos os campos de um pedido, na ordem da lista de hoje; só entram os que têm valor. Cada item: [rótulo, html, grupo] */
function campos(p){
  var ex=est.ex[p.id]||{}, canc=p.sit==='X', aberto=!canc&&!p.rec, atr=atrasoDe(p), q=p.parc||{}, c=[];
  var add=function(g,r,v){if(v!==''&&v!=null&&v!==false)c.push([r,v,g])};
  add('ped','Nº do laboratório',p.numLab?esc(p.numLab):(p.entregas?plural(p.entregas.length,'entrega','entregas'):''));
  add('ped','NF',(p.nf||[]).length?esc(p.nf.slice(0,3).join(', '))+(p.nf.length>3?' +'+(p.nf.length-3):''):'');
  add('val','Valor total',p.bonif?tag('n','Bonificação'):((p.sub===0||p.semItens)&&!canc?tag('d','Sem itens'):'<b>'+R(p.total)+'</b>'));
  add('val','Parcelas pagas',!canc&&q.n?(q.ok+(q.pend||0))+' de '+q.n:'');
  add('val','Valor pago',!canc&&q.n&&q.valor-q.falta>0.009?R(q.valor-q.falta):'');
  add('val','Falta pagar',!canc&&q.n&&q.falta>0?R(q.falta):'');
  var sp=SIT_PAG_COL[p.pagSit];
  add('pag','Pagamento',sp?tag(sp[1],sp[0]):'');
  add('pag','Pago em',(p.pagSit==='pago'||p.pagSit==='pago_planilha')&&p.pagSitEm?D(p.pagSitEm):'');
  add('pag','Próximo vencimento',!canc&&q.prox?(q.venc?'<b class="verm">'+D(q.prox)+'</b>':D(q.prox)):'');
  add('pag','Modalidade',ex.forma?esc(ex.forma):'');
  add('dat',p.sit==='D'&&!p.env?'Pedido criado em':'Pedido em',p.env?D(p.env):(p.sit==='D'&&ex.criado?D(ex.criado):''));
  add('dat','Prazo',p.prazo&&!canc?(aberto&&p.atraso>0?'<b class="verm">'+D(p.prazo)+'</b>':D(p.prazo)):'');
  add('dat','Nova previsão',ex.nova?D(ex.nova):'');
  add('dat','Saída',p.exp?D(p.exp):'');
  add('dat','Entrega',p.rec?D(p.rec):'');
  add('dat','Dias de atraso',atr>0?(aberto?'<b class="verm">'+atr+'</b>':atr+' (chegou depois do prazo)'):'');
  add('sit','Situação',p.parcial?tag('a','Recebimento parcial'):tag(SIT_COR[p.sit]||'a',SIT_CURTA[p.sit]||'—'));
  add('sit','Validação',p.naoBate?'<span class="lt-nb">'+p.naoBate+(p.naoBate>1?' não batem':' não bate')+'</span>':'');
  add('sit','Etapa no laboratório',p.etapa?esc(etapaTxt(p.etapa)):'');
  add('sit','Observação do laboratório',p.obsLab?'<span class="lt-obs" title="'+esc(limpa(p.obsLab))+'">'+esc(limpa(p.obsLab))+'</span>':'');
  return c;
}
function acoesHtml(p){
  if(!p.acoes||!p.acoes.length)return '<span class="lt-fr">nada a fazer</span>';
  return p.acoes.slice(0,3).map(function(z){return '<span class="lt-ac" style="--c:var('+esc(z.cor||'--gray')+')" title="'+esc(z.txt)+'">'+esc(z.txt)+'</span>'}).join('')+(p.acoes.length>3?'<span class="lt-fr"> +'+(p.acoes.length-3)+'</span>':'');
}
function subitens(p){
  var h='';
  if(p.nfDet&&p.nfDet.length){
    h+='<details class="lt-det"><summary>'+plural(p.nfDet.length,'nota','notas')+'</summary>'+p.nfDet.map(function(x){var q=x.parc||{};
      return '<div class="lt-sub2"><b>NF '+esc(x.nf)+'</b> · '+(x.total?R(x.total):'')+(x.saida?' · saída '+D(x.saida):'')+(x.entrega?' · entrega '+D(x.entrega):'')+(q.n?' · parcelas '+q.ok+' de '+q.n:'')+(q.falta>0?' · falta '+R(q.falta):'')+(q.prox?' · próx. venc. '+D(q.prox):'')+(q.forma?' · '+esc(q.forma):'')+'</div>'}).join('')+'</details>';
  }
  if(p.entregas&&p.entregas.length){
    h+='<details class="lt-det"><summary>'+plural(p.entregas.length,'entrega','entregas')+'</summary>'+p.entregas.map(function(x){
      return '<a class="lt-sub2" href="index.html#pedido/'+encodeURIComponent(x.id)+'"><b>Entrega '+esc(x.num)+'</b>'+(x.numLab?' · espelho '+esc(x.numLab):'')+' · '+esc(SIT_CURTA[x.sit]||'')+(x.env?' · pedido '+D(x.env):'')+(x.exp?' · saída '+D(x.exp):'')+(x.rec?' · entrega '+D(x.rec):'')+(x.etapa?' · '+esc(etapaTxt(x.etapa)):'')+'</a>'}).join('')+'</details>';
  }
  return h;
}
var link=function(p){return 'index.html#pedido/'+encodeURIComponent(p.id)};

/* ---------- filtros ---------- */
function haystack(p){return limpa([p.num,p.ant,p.numLab,p.un,p.labNome,(p.nf||[]).join(' '),p.rast,p.etapa,p.obsLab,(p.entregas||[]).map(function(e){return e.num+' '+(e.numLab||'')}).join(' ')].join(' ')).toLowerCase()}
function passa(p){
  if(est.sit?p.sit!==est.sit:(p.sit==='X'||p.sit==='D'))return false;
  if(est.lab&&p.labNome!==est.lab)return false;
  if(est.un&&p.unidade_id!==est.un)return false;
  if(est.etapa&&(est.etapa==='sem'?!!p.etapa:p.etapa!==est.etapa))return false;
  if(est.pag&&p.pagSit!==est.pag)return false;
  var q=p.parc||{};
  if(est.parc==='V'&&!(q.venc>0))return false;
  if(est.parc==='aberto'&&!(q.falta>0))return false;
  if(est.parc==='sem'&&q.n)return false;
  if(est.nf&&((est.nf==='com')!==((p.nf||[]).length>0)))return false;
  if(est.atr==='sim'&&!(p.atraso>0))return false;
  if(est.atr==='nao'&&p.atraso>0)return false;
  if(est.de&&(!p.env||p.env<est.de))return false;
  if(est.ate&&(!p.env||p.env>est.ate))return false;
  if(est.acao&&!(p.acoes&&p.acoes.length))return false;
  if(est.nbate&&!p.naoBate)return false;
  var b=est.busca.trim().toLowerCase();
  if(b){var h=haystack(p);if(!b.split(';').some(function(g){g=g.trim();return g&&g.split(/\s+/).every(function(w){return h.indexOf(w)>=0})}))return false}
  return true;
}
var ORDENS={
  urgencia:null,
  recentes:function(a,b){return (b.env||'').localeCompare(a.env||'')},
  antigos:function(a,b){return (a.env||'9999').localeCompare(b.env||'9999')},
  atraso:function(a,b){return (b.atraso||0)-(a.atraso||0)},
  valor:function(a,b){return (b.total||0)-(a.total||0)},
  unidade:function(a,b){return String(a.un).localeCompare(String(b.un),'pt-BR')}
};
function ordenados(l){var f=ORDENS[est.ordem];return f?l.slice().sort(f):l}  // "urgência" é a ordem que o servidor já entrega
function nFiltros(){return ['sit','lab','un','etapa','pag','parc','nf','atr','de','ate','busca'].filter(function(k){return est[k]}).length+(est.acao?1:0)+(est.nbate?1:0)}

/* ---------- visões ---------- */
// Dois níveis: o cartão/linha mostra o essencial; clicar abre o detalhe com os 23 campos agrupados (ou "Expandir todos").
function resumo(p){
  var q=p.parc||{}, canc=p.sit==='X', sp=SIT_PAG_COL[p.pagSit];
  var data=p.sit==='R'?'Recebido em '+D(p.rec):p.sit==='C'?(p.exp?'Saiu em '+D(p.exp):'A caminho'):p.sit==='D'?(p.env?'Pedido em '+D(p.env):'Rascunho'):p.prazo?'Prazo '+(p.atraso>0?'<b class="verm">'+D(p.prazo)+'</b>':D(p.prazo)):'Sem prazo';
  var pagto=(sp?tag(sp[1],sp[0]):'<span class="lt-fr">Sem pagamento</span>')+(!canc&&q.n&&q.falta>0?' <span class="lt-fr">falta '+R(q.falta)+'</span>':'');
  var valor=p.bonif?tag('n','Bonificação'):((p.sub===0||p.semItens)&&!canc?tag('d','Sem itens'):R(p.total));
  var a=p.acoes&&p.acoes[0];
  var acao=a?'<span class="lt-ac" style="--c:var('+esc(a.cor||'--gray')+')" title="'+esc(p.acoes.map(function(z){return z.txt}).join(' | '))+'">'+esc(a.txt)+'</span>'+(p.acoes.length>1?'<span class="lt-fr"> +'+(p.acoes.length-1)+'</span>':''):'<span class="lt-fr">nada a fazer</span>';
  return {data:data,pagto:pagto,valor:valor,acao:acao};
}
function tagsTopo(p){
  return '<span class="lt-tag">'+esc(p.labNome)+'</span>'+tag(SIT_COR[p.sit]||'a',p.parcial?'Recebimento parcial':(SIT_CURTA[p.sit]||'—'))+
    (p.atraso>0&&p.sit!=='R'&&p.sit!=='X'?'<span class="lt-tag b">Atrasado '+p.atraso+(p.atraso===1?' dia':' dias')+'</span>':'')+
    (p.naoBate?'<span class="lt-nb">'+p.naoBate+(p.naoBate>1?' não batem':' não bate')+'</span>':'');
}
var GRUPOS=[['Valores e pagamento',['val','pag']],['Datas',['dat']],['Pedido e laboratório',['ped','sit']]];
function detalhe(p){
  var c=campos(p);
  var h='<div class="lt-dt">'+GRUPOS.map(function(g){
    var l=c.filter(function(x){return g[1].indexOf(x[2])>=0});
    return '<section><h4>'+g[0]+'</h4>'+(l.length?'<dl>'+l.map(function(x){return '<dt>'+esc(x[0])+'</dt><dd>'+x[1]+'</dd>'}).join('')+'</dl>':'<p class="lt-fr">Sem dados.</p>')+'</section>';
  }).join('')+
  '<section><h4>O que fazer</h4>'+((p.acoes&&p.acoes.length)?p.acoes.map(function(z){return '<span class="lt-ac" style="--c:var('+esc(z.cor||'--gray')+')">'+esc(z.txt)+'</span>'}).join(''):'<p class="lt-fr">Nada a fazer.</p>')+
  '<a class="lt-abrir" href="'+link(p)+'">Abrir a ficha do pedido</a></section></div>'+subitens(p);
  return h;
}
var aberto=function(p){return est.todos||est.abre[p.id]};
function cartao(p){
  var r=resumo(p), ab=aberto(p);
  return '<article class="lt-cd'+(ab?' ab':'')+'" data-abre="'+esc(p.id)+'">'+
    '<div class="lt-t">'+tagsTopo(p)+'</div>'+
    '<div class="lt-lin"><b>Pedido '+esc(p.num)+'</b><span class="lt-v">'+r.valor+'</span></div>'+
    '<div class="lt-mut">'+esc(p.un)+((p.nf||[]).length?' · NF '+esc(p.nf.slice(0,2).join(', '))+(p.nf.length>2?' +'+(p.nf.length-2):''):'')+'</div>'+
    '<div class="lt-res"><span>'+r.data+'</span><span>'+r.pagto+'</span></div>'+
    '<div class="lt-aca">'+r.acao+'</div>'+
    '<div class="lt-mais2">'+(ab?'Ocultar detalhes':'Ver detalhes')+'</div>'+(ab?detalhe(p):'')+'</article>';
}
function quadro(l){
  var cols=est.sit?[est.sit]:['E','L','C','R'];
  var h='<div class="lt-board'+(cols.length===1?' um':'')+'">';
  cols.forEach(function(s){
    var ps=ordenados(l.filter(function(p){return p.sit===s})), n=est.mais[s]||POR;
    h+='<div class="lt-col"><h3><i class="lt-dot" style="background:'+COLUNAS[s].c+'"></i>'+esc(COLUNAS[s].n)+' <span>'+ps.length+'</span></h3>';
    ps.slice(0,n).forEach(function(p){h+=cartao(p)});
    if(ps.length>n)h+='<button type="button" class="lt-mais" data-mais="'+s+'">Mostrar mais ('+(ps.length-n)+')</button>';
    if(!ps.length)h+='<p class="lt-vazio">Nenhum pedido.</p>';
    h+='</div>';
  });
  return h+'</div>';
}
function lista(l){
  var cols=est.sit?[est.sit]:['E','L','C','R'];
  var h='<table class="lt-tab"><thead><tr><th>Pedido</th><th>Unidade</th><th>NF</th><th class="r">Valor</th><th>Pagamento</th><th>Data</th><th>Situação</th><th>O que fazer</th></tr></thead><tbody>';
  cols.forEach(function(s){
    var ps=ordenados(l.filter(function(p){return p.sit===s})), n=est.mais[s]||POR*2;
    if(!ps.length)return;
    h+='<tr class="g"><td colspan="8">'+esc(COLUNAS[s].n)+' · '+ps.length+'</td></tr>';
    ps.slice(0,n).forEach(function(p){
      var r=resumo(p), ab=aberto(p);
      h+='<tr class="l'+(ab?' ab':'')+'" data-abre="'+esc(p.id)+'"><td><b>'+esc(p.num)+'</b><div class="lt-mut">'+esc(p.labNome)+(p.numLab?' · '+esc(p.numLab):'')+'</div></td><td>'+esc(p.un)+'</td>'+
        '<td>'+esc((p.nf||[]).slice(0,2).join(', '))+((p.nf||[]).length>2?' +'+(p.nf.length-2):'')+'</td><td class="r">'+r.valor+'</td><td>'+r.pagto+'</td><td>'+r.data+'</td>'+
        '<td>'+tag(SIT_COR[p.sit]||'a',p.parcial?'Recebimento parcial':(SIT_CURTA[p.sit]||'—'))+(p.atraso>0&&p.sit!=='R'&&p.sit!=='X'?' <span class="lt-tag b">'+p.atraso+'d</span>':'')+(p.naoBate?' <span class="lt-nb">'+p.naoBate+'</span>':'')+'</td>'+
        '<td>'+r.acao+'</td></tr>';
      if(ab)h+='<tr class="det"><td colspan="8">'+detalhe(p)+'</td></tr>';
    });
    if(ps.length>n)h+='<tr class="g"><td colspan="8"><button type="button" class="lt-mais" data-mais="'+s+'">Mostrar mais ('+(ps.length-n)+')</button></td></tr>';
  });
  return h+'</tbody></table>';
}
function linha(l){
  var ab=ordenados(l.filter(function(p){return p.sit!=='R'&&p.sit!=='X'&&p.sit!=='D'&&p.env})).slice(0,40);
  if(!ab.length)return '<p class="lt-vazio">Nenhum pedido em andamento com data de envio.</p>';
  var hoje=T(est.hoje), ini=hoje-45*DIA, fim=hoje+30*DIA, span=fim-ini;
  var pc=function(t){return Math.max(0,Math.min(100,(t-ini)/span*100))};
  var h='<div class="lt-tl"><div class="hd"><span>Pedido</span><div class="ticks">';
  for(var i=0;i<6;i++)h+='<span>'+DM(ini+span*i/6)+'</span>';
  h+='</div></div>';
  ab.forEach(function(p){
    var a=T(p.env), z=p.prazo?T(p.prazo):hoje+7*DIA; if(z<a)z=a+DIA;
    var cor=p.atraso>0?'#b91c1c':p.sit==='C'?'#1f6feb':p.sit==='L'?'#b45309':'#6b7280';
    var rot=(p.atraso>0?'Atrasado '+p.atraso+'d · ':'')+(SIT_CURTA[p.sit]||'');
    var tip='Pedido '+p.num+' · enviado '+D(p.env)+' · prazo '+D(p.prazo)+(p.exp?' · saída '+D(p.exp):'')+(p.rec?' · entrega '+D(p.rec):'');
    h+='<a class="row" href="'+link(p)+'"><span><b>'+esc(p.num)+'</b> · '+esc(p.un)+'<small>'+esc(p.labNome)+' · '+R(p.total)+(p.etapa?' · '+esc(etapaTxt(p.etapa)):'')+'</small></span><div class="lt-trk"><i class="lt-hoje" style="left:'+pc(hoje)+'%"></i>'+
      '<div class="lt-barra" style="left:'+pc(a)+'%;width:'+Math.max(1,pc(z)-pc(a))+'%;background:'+cor+'" title="'+esc(tip)+'">'+esc(rot)+'</div>'+
      (p.exp?'<i class="lt-marca" style="left:'+pc(T(p.exp))+'%" title="Saída '+esc(D(p.exp))+'"></i>':'')+'</div></a>';
  });
  return h+'</div><p class="lt-sub" style="margin-top:10px">Barra: do envio ao prazo. Linha azul: hoje. Ponto escuro: saída do laboratório. Mostrando os 40 mais urgentes da ordem escolhida.</p>';
}

function opt(v,t,sel){return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(t)+'</option>'}
function desenha(){
  var l=est.dados.filter(passa);
  var labs={},uns={},etapas={},pags={};
  est.dados.forEach(function(p){labs[p.labNome]=1;uns[p.unidade_id]=p.un;if(p.etapa)etapas[p.etapa]=1;if(SIT_PAG_COL[p.pagSit])pags[p.pagSit]=1});
  var ul=Object.keys(uns).sort(function(a,b){return uns[a].localeCompare(uns[b],'pt-BR')});
  var tot=l.reduce(function(t,p){return t+(p.total||0)},0), nf=nFiltros();
  var h='<div class="lt-topo"><div><span class="lt-crumb">Laboratórios <span>/</span> <b>Pedidos</b></span><h1>Pedidos</h1>'+
    '<p class="lt-sub">'+plural(l.length,'pedido','pedidos')+' · total '+R(tot)+(est.qtd>est.dados.length?' · carregados os '+est.dados.length+' mais urgentes de '+est.qtd:'')+(est.rasc?' · '+plural(est.rasc,'rascunho aguardando envio','rascunhos aguardando envio'):'')+'</p></div>'+
    '<div class="lt-bt"><a class="lt-btn" href="index.html#pedidos">Novo pedido</a><a class="lt-btn" href="index.html#pedidos">Planilha do laboratório</a><a class="lt-btn" href="index.html#pedidos">Rastreio da Quality</a><a class="lt-btn" href="index.html#pedidos">Selecionar vários</a></div></div>'+
    '<div class="lt-bar"><div class="lt-seg" id="lt-seg"><button data-v="q" class="'+(est.vista==='q'?'on':'')+'">Quadro</button><button data-v="l" class="'+(est.vista==='l'?'on':'')+'">Lista</button><button data-v="t" class="'+(est.vista==='t'?'on':'')+'">Linha do tempo</button></div>'+
    '<input class="lt-in" id="lt-busca" type="search" placeholder="Buscar (use ; para vários: 76908; 75250)" title="Procura em todos os campos; várias palavras juntas restringem" value="'+esc(est.busca)+'">'+
    '<button type="button" class="lt-fil" id="lt-fil">Filtros'+(nf?' ('+nf+')':'')+'</button>'+
    '<button type="button" class="lt-fil" id="lt-todos">'+(est.todos?'Recolher todos':'Expandir todos')+'</button>'+
    '<select class="lt-sel" id="lt-ordem" title="Ordem">'+opt('urgencia','Mais urgente primeiro',est.ordem)+opt('recentes','Envio mais recente',est.ordem)+opt('antigos','Envio mais antigo',est.ordem)+opt('atraso','Mais dias de atraso',est.ordem)+opt('valor','Maior valor',est.ordem)+opt('unidade','Unidade (A–Z)',est.ordem)+'</select></div>';
  if(est.filtros)h+='<div class="lt-painel">'+
    camp('Situação','<select id="lt-sit">'+opt('','Em andamento e recebidos',est.sit)+opt('E','No laboratório',est.sit)+opt('L','Confirmado pelo lab.',est.sit)+opt('C','A caminho',est.sit)+opt('R','Recebidos',est.sit)+opt('X','Cancelados',est.sit)+opt('D','Rascunhos',est.sit)+'</select>')+
    camp('Laboratório','<select id="lt-lab">'+opt('','Todos',est.lab)+Object.keys(labs).sort().map(function(x){return opt(x,x,est.lab)}).join('')+'</select>')+
    camp('Unidade','<select id="lt-un">'+opt('','Todas',est.un)+ul.map(function(x){return opt(x,uns[x],est.un)}).join('')+'</select>')+
    camp('Etapa no laboratório','<select id="lt-etapa">'+opt('','Todas',est.etapa)+opt('sem','Sem etapa informada',est.etapa)+Object.keys(etapas).sort().map(function(x){return opt(x,etapaTxt(x),est.etapa)}).join('')+'</select>')+
    camp('Pagamento','<select id="lt-pag">'+opt('','Todos',est.pag)+Object.keys(pags).map(function(x){return opt(x,SIT_PAG_COL[x][0],est.pag)}).join('')+'</select>')+
    camp('Parcelas','<select id="lt-parc">'+opt('','Todas',est.parc)+opt('V','Com parcela vencida',est.parc)+opt('aberto','Com valor a pagar',est.parc)+opt('sem','Sem parcelas',est.parc)+'</select>')+
    camp('NF','<select id="lt-nf">'+opt('','Todos',est.nf)+opt('com','Com NF',est.nf)+opt('sem','Sem NF',est.nf)+'</select>')+
    camp('Atraso','<select id="lt-atr">'+opt('','Todos',est.atr)+opt('sim','Atrasados',est.atr)+opt('nao','Sem atraso',est.atr)+'</select>')+
    camp('Pedido de','<input type="date" id="lt-de" value="'+esc(est.de)+'">')+camp('até','<input type="date" id="lt-ate" value="'+esc(est.ate)+'">')+
    '<label class="lt-ck"><input type="checkbox" id="lt-acao"'+(est.acao?' checked':'')+'> Só com ação</label>'+
    '<label class="lt-ck" title="Pedidos com alguma verificação do quadro de validação que não bate"><input type="checkbox" id="lt-nbate"'+(est.nbate?' checked':'')+'> Só o que não bate</label>'+
    (nf?'<button type="button" class="lt-fil" id="lt-limpa">Limpar filtros</button>':'')+'</div>';
  h+=(est.vista==='q'?quadro(l):est.vista==='l'?lista(l):linha(l));
  var foco=document.activeElement&&document.activeElement.id==='lt-busca';
  $('#lt').innerHTML=h;
  if(foco){var i=$('#lt-busca');i.focus();i.setSelectionRange(i.value.length,i.value.length)}
}
function camp(r,c){return '<label class="lt-cp"><span>'+esc(r)+'</span>'+c+'</label>'}

document.addEventListener('click',function(e){
  var ab=e.target.closest('[data-abre]');
  if(ab&&!e.target.closest('a,button,summary,details,select,input')&&!e.target.closest('.lt-dt')){var id=ab.dataset.abre;est.abre[id]=!est.abre[id];desenha();return}
  var b=e.target.closest('button'); if(!b)return;
  if(b.id==='lt-todos'){est.todos=!est.todos;est.abre={};desenha();return}
  if(b.dataset.v){est.vista=b.dataset.v;desenha()}
  else if(b.dataset.mais){est.mais[b.dataset.mais]=(est.mais[b.dataset.mais]||POR)+POR*2;desenha()}
  else if(b.id==='lt-fil'){est.filtros=!est.filtros;desenha()}
  else if(b.id==='lt-limpa'){['sit','lab','un','etapa','pag','parc','nf','atr','de','ate','busca'].forEach(function(k){est[k]=''});est.acao=est.nbate=false;desenha()}
});
document.addEventListener('input',function(e){if(e.target.id==='lt-busca'){est.busca=e.target.value;desenha()}});
document.addEventListener('change',function(e){
  var m={'lt-sit':'sit','lt-lab':'lab','lt-un':'un','lt-etapa':'etapa','lt-pag':'pag','lt-parc':'parc','lt-nf':'nf','lt-atr':'atr','lt-de':'de','lt-ate':'ate','lt-ordem':'ordem'}[e.target.id];
  if(m){est[m]=e.target.value;est.mais={};desenha();return}
  if(e.target.id==='lt-acao'){est.acao=e.target.checked;desenha()}
  else if(e.target.id==='lt-nbate'){est.nbate=e.target.checked;desenha()}
});
carregar();
})();
