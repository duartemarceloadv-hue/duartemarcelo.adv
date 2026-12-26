/* Teste do novo layout (26/12/2026). Só leitura: chama a ação "pedidos" do pedidos-api com o login do sistema (mesma sessão do index.html).
   Quadro, Lista e Linha do tempo sobre os pedidos reais. Clicar num pedido abre a ficha de sempre. Nenhuma gravação. */
(function(){
"use strict";
var SUPA_URL='https://xqxjmeioodmdhxhivyqu.supabase.co';
var SUPA_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxeGptZWlvb2RtZGh4aGl2eXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEyOTYwODYsImV4cCI6MjEwNjg3MjA4Nn0.0-Qpbo1xBIeh5vrfBiOe3vcCybuRrTclfNEKJ2VCa6M';
var API=SUPA_URL+'/functions/v1/pedidos-api';
var sb=window.supabase.createClient(SUPA_URL,SUPA_KEY,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'dh-pedidos-novo'}});
var $=function(s){return document.querySelector(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var R=function(v){return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})};
var D=function(iso){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||'');return m?m[3]+'/'+m[2]+'/'+m[1]:''};
var DM=function(t){var d=new Date(t);return ('0'+d.getUTCDate()).slice(-2)+'/'+('0'+(d.getUTCMonth()+1)).slice(-2)};
var DIA=86400000, T=function(iso){return Date.parse((iso||'').slice(0,10)+'T00:00:00Z')};
var COL=[{s:'E',n:'Enviados ao laboratório',c:'#b45309'},{s:'L',n:'Confirmados pelo laboratório',c:'#b45309'},{s:'C',n:'A caminho da unidade',c:'#1f6feb'},{s:'R',n:'Recebidos (últimos 30 dias)',c:'#15803d'}];
var SITN={E:'Enviado',L:'Confirmado',C:'A caminho',R:'Recebido'};
var est={dados:null,vista:'q',busca:'',lab:'',un:'',atr:false,mais:{}};
var POR_COLUNA=30;

async function carregar(){
  var s=(await sb.auth.getSession()).data.session;
  if(!s){$('#lt').innerHTML='<p class="lt-vazio">Entre primeiro no sistema: <a href="index.html">abrir o sistema</a>. Depois volte a esta página.</p>';return}
  var r;
  try{r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+s.access_token,'apikey':SUPA_KEY},body:JSON.stringify({acao:'pedidos',limite:2000})})}
  catch(e){$('#lt').innerHTML='<div class="lt-erro">Sem conexão com o servidor.</div>';return}
  var j=await r.json().catch(function(){return null});
  if(!r.ok||!j){$('#lt').innerHTML='<div class="lt-erro">'+esc((j&&j.erro)||'Não foi possível carregar os pedidos.')+' <a href="index.html">Abrir o sistema</a></div>';return}
  var hoje=j.hoje||new Date().toISOString().slice(0,10), lim=T(hoje)-30*DIA;
  est.hoje=hoje;
  est.dados=(j.itens||[]).filter(function(p){
    if(p.teste||!SITN[p.sit])return false;
    if(p.sit==='R')return p.rec&&T(p.rec)>=lim;
    return true;
  });
  desenha();
}

function filtrados(){
  var b=est.busca.trim().toLowerCase();
  return est.dados.filter(function(p){
    if(est.lab&&p.labNome!==est.lab)return false;
    if(est.un&&p.unidade_id!==est.un)return false;
    if(est.atr&&!(p.atraso>0))return false;
    if(b&&(p.num+' '+(p.numLab||'')+' '+p.un+' '+(p.nf||[]).join(' ')+' '+(p.rast||'')).toLowerCase().indexOf(b)<0)return false;
    return true;
  });
}
function ordena(a){return a.slice().sort(function(x,y){return (y.atraso||0)-(x.atraso||0)||(x.env||'').localeCompare(y.env||'')})}
function tags(p){
  var t='<span class="lt-tag">'+esc(p.labNome)+'</span>';
  if(p.atraso>0)t+='<span class="lt-tag b">Atrasado '+p.atraso+(p.atraso===1?' dia':' dias')+'</span>';
  else if(p.sit==='C'&&p.diasCaminho>7)t+='<span class="lt-tag w">'+p.diasCaminho+' dias a caminho</span>';
  if(p.sit==='R')t+='<span class="lt-tag o">Recebido</span>';
  return t;
}
function dataRef(p){
  if(p.sit==='R')return 'Recebido em '+D(p.rec);
  if(p.sit==='C')return p.exp?'Saiu em '+D(p.exp):'A caminho';
  return p.prazo?'Prazo '+D(p.prazo):'Sem prazo';
}
function link(p){return 'index.html#pedido/'+encodeURIComponent(p.id)}

function quadro(l){
  var h='<div class="lt-board">';
  COL.forEach(function(c){
    var ps=ordena(l.filter(function(p){return p.sit===c.s})), n=est.mais[c.s]||POR_COLUNA;
    h+='<div class="lt-col"><h3><i class="lt-dot" style="background:'+c.c+'"></i>'+esc(c.n)+' <span>'+ps.length+'</span></h3>';
    ps.slice(0,n).forEach(function(p){
      h+='<a class="lt-cd" href="'+link(p)+'"><div class="lt-t">'+tags(p)+'</div><b>Pedido '+esc(p.num)+'</b><p>'+esc(p.un)+((p.nf||[]).length?' · NF '+esc(p.nf.join(', ')):'')+'</p>'+
        '<div class="lt-f"><span class="lt-val">'+R(p.total)+'</span><span>'+esc(dataRef(p))+'</span></div></a>';
    });
    if(ps.length>n)h+='<button type="button" class="lt-mais" data-mais="'+c.s+'">Mostrar mais ('+(ps.length-n)+')</button>';
    if(!ps.length)h+='<p class="lt-vazio">Nenhum pedido.</p>';
    h+='</div>';
  });
  return h+'</div>';
}
function lista(l){
  var h='<table class="lt-tab"><thead><tr><th>Pedido</th><th>Laboratório</th><th>Unidade</th><th>Situação</th><th class="r">Valor</th><th>Data</th><th>NF</th></tr></thead><tbody>';
  COL.forEach(function(c){
    var ps=ordena(l.filter(function(p){return p.sit===c.s})), n=est.mais[c.s]||POR_COLUNA*2;
    if(!ps.length)return;
    h+='<tr class="g"><td colspan="7">'+esc(c.n)+' · '+ps.length+'</td></tr>';
    ps.slice(0,n).forEach(function(p){
      var st=p.atraso>0?'<span class="lt-tag b">Atrasado '+p.atraso+'d</span>':'<span class="lt-tag'+(p.sit==='R'?' o':'')+'">'+SITN[p.sit]+'</span>';
      h+='<tr class="l" data-ir="'+esc(link(p))+'"><td><b>'+esc(p.num)+'</b></td><td>'+esc(p.labNome)+'</td><td>'+esc(p.un)+'</td><td>'+st+'</td><td class="r">'+R(p.total)+'</td><td>'+esc(dataRef(p))+'</td><td>'+esc((p.nf||[]).join(', '))+'</td></tr>';
    });
    if(ps.length>n)h+='<tr class="g"><td colspan="7"><button type="button" class="lt-mais" data-mais="'+c.s+'">Mostrar mais ('+(ps.length-n)+')</button></td></tr>';
  });
  return h+'</tbody></table>';
}
function linha(l){
  var ab=ordena(l.filter(function(p){return p.sit!=='R'&&p.env})).slice(0,40);
  if(!ab.length)return '<p class="lt-vazio">Nenhum pedido em andamento com data de envio.</p>';
  var hoje=T(est.hoje), ini=hoje-45*DIA, fim=hoje+30*DIA, span=fim-ini;
  var pc=function(t){return Math.max(0,Math.min(100,(t-ini)/span*100))};
  var h='<div class="lt-tl"><div class="hd"><span>Pedido</span><div class="ticks">';
  for(var i=0;i<6;i++)h+='<span>'+DM(ini+span*i/6)+'</span>';
  h+='</div></div>';
  ab.forEach(function(p){
    var a=T(p.env), z=p.prazo?T(p.prazo):hoje+7*DIA; if(z<a)z=a+DIA;
    var cor=p.atraso>0?'#b91c1c':p.sit==='C'?'#1f6feb':p.sit==='L'?'#b45309':'#6b7280';
    var rot=p.atraso>0?'Atrasado '+p.atraso+'d':SITN[p.sit];
    h+='<a class="row" href="'+link(p)+'"><span><b>'+esc(p.num)+'</b> · '+esc(p.un)+'</span><div class="lt-trk"><i class="lt-hoje" style="left:'+pc(hoje)+'%"></i><div class="lt-barra" style="left:'+pc(a)+'%;width:'+Math.max(1,pc(z)-pc(a))+'%;background:'+cor+'" title="Enviado '+esc(D(p.env))+' · prazo '+esc(D(p.prazo))+'">'+esc(rot)+'</div></div></a>';
  });
  return h+'</div><p class="lt-sub" style="margin-top:10px">Barra: do envio ao prazo. Linha azul: hoje. Mostrando os 40 mais urgentes.</p>';
}

function desenha(){
  var l=filtrados(), ab=est.dados.filter(function(p){return p.sit!=='R'}).length;
  var labs=[],uns={};est.dados.forEach(function(p){if(labs.indexOf(p.labNome)<0)labs.push(p.labNome);uns[p.unidade_id]=p.un});
  labs.sort();var ulist=Object.keys(uns).sort(function(a,b){return uns[a].localeCompare(uns[b],'pt-BR')});
  var h='<span class="lt-crumb">Laboratórios <span>/</span> <b>Pedidos</b></span><h1>Pedidos</h1>'+
    '<p class="lt-sub">'+ab+' pedidos em andamento · '+(est.dados.length-ab)+' recebidos nos últimos 30 dias · hoje '+esc(D(est.hoje))+'</p>'+
    '<div class="lt-bar"><div class="lt-seg" id="lt-seg"><button data-v="q" class="'+(est.vista==='q'?'on':'')+'">Quadro</button><button data-v="l" class="'+(est.vista==='l'?'on':'')+'">Lista</button><button data-v="t" class="'+(est.vista==='t'?'on':'')+'">Linha do tempo</button></div>'+
    '<input class="lt-in" id="lt-busca" placeholder="Buscar pedido, unidade ou nota" value="'+esc(est.busca)+'">'+
    '<select class="lt-sel" id="lt-lab"><option value="">Todos os laboratórios</option>'+labs.map(function(x){return '<option'+(x===est.lab?' selected':'')+'>'+esc(x)+'</option>'}).join('')+'</select>'+
    '<select class="lt-sel" id="lt-un"><option value="">Todas as unidades</option>'+ulist.map(function(x){return '<option value="'+esc(x)+'"'+(x===est.un?' selected':'')+'>'+esc(uns[x])+'</option>'}).join('')+'</select>'+
    '<label class="lt-ck"><input type="checkbox" id="lt-atr"'+(est.atr?' checked':'')+'> Só atrasados</label>'+
    '<span class="lt-fim">'+l.length+' pedido'+(l.length===1?'':'s')+'</span></div>'+
    (est.vista==='q'?quadro(l):est.vista==='l'?lista(l):linha(l));
  var foco=document.activeElement&&document.activeElement.id==='lt-busca';
  $('#lt').innerHTML=h;
  if(foco){var i=$('#lt-busca');i.focus();i.setSelectionRange(i.value.length,i.value.length)}
}

document.addEventListener('click',function(e){
  var b=e.target.closest('button'),tr=e.target.closest('tr.l');
  if(b&&b.dataset.v){est.vista=b.dataset.v;desenha();return}
  if(b&&b.dataset.mais){est.mais[b.dataset.mais]=(est.mais[b.dataset.mais]||POR_COLUNA)+POR_COLUNA*2;desenha();return}
  if(tr&&tr.dataset.ir)location.href=tr.dataset.ir;
});
document.addEventListener('input',function(e){if(e.target.id==='lt-busca'){est.busca=e.target.value;desenha()}});
document.addEventListener('change',function(e){
  if(e.target.id==='lt-lab'){est.lab=e.target.value;desenha()}
  else if(e.target.id==='lt-un'){est.un=e.target.value;desenha()}
  else if(e.target.id==='lt-atr'){est.atr=e.target.checked;desenha()}
});
carregar();
})();
