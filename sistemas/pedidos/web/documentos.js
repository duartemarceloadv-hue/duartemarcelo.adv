/* Módulo Documentos regulatórios (15/12/2026). Mesmo funcionamento do módulo Laboratórios:
   clicar no módulo abre a página inicial dele (cartões "o que fazer"); telas Unidades, Conferência, Vencimentos e Consulta;
   ficha da unidade (#doc/<id>) e documento (#doc/<id>/<chave>). As telas mudam pelo perfil e pelas unidades da pessoa
   (permissões doc_* na tela Perfis e cargos; "Ver como" do sistema).
   Lê as mesmas tabelas do site atual de documentos pela função documentos-api.
   Todos os botões do módulo estão ligados e gravam em todas as unidades (22/12/2026, etapa 5 da troca). */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc;
function api(a,d){return D.api(a,d,D.docApi)}
var ITENS=window.DOC_ITENS||[], ITEM={}, ITENS_U=ITENS.filter(function(i){return !i.interno});
ITENS.forEach(function(i){ITEM[i.key]=i});
var CAT=[['Imóvel',['contrato','seguro_imovel','iptu','habite_se','viabilidade','certidao_imovel','planta','pendencias','providencias']],
  ['Licenças e alvarás',['alvara_func','inscricao_municipal','licenca_sanitaria','cnes','avcb','licenca_ambiental']],
  ['Responsabilidade técnica',['crt','carteira_crbm','termo_mesclas']],
  ['Saúde, segurança e resíduos',['pgr','pcmso','pgrss','coleta_residuos']],
  ['Manutenção e serviços',['dedetizacao','caixa_dagua','equipamentos','manut_equip','pmoc','limpeza']],
  ['Empresa',['cartao_cnpj','contrato_social','outros']]];
var CAT_DE={};CAT.forEach(function(c){c[1].forEach(function(k){CAT_DE[k]=c[0]})});
var CONSULTA=[['contrato_social','Contrato social e alterações'],['alvara_func','Alvará de funcionamento'],['inscricao_municipal','Inscrição municipal'],['licenca_sanitaria','Alvará / licença sanitária'],['contrato','Contrato de locação']];
var est={cob:null,cobSt:'rascunho',cobAb:null,p:null,cons:null,f:null,fid:null,item:'',busca:'',uf:'',sit:'',cat:'',vFaixa:'',cBusca:'',cUf:'',cSit:'',cOrd:'',ci:0,cf:'',carregando:false,arqSel:{}};
var TESTE_MSG='Esta função ainda não está disponível.';

// ---------- permissões (as do catálogo do sistema; na versão de teste, sem doc_*, quem gere os acessos vê tudo) ----------
function perm(){
  var pm=(D.eu()&&D.eu().permissoes)||[], teste=!pm.some(function(x){return /^doc_/.test(x)}), g=teste&&pm.indexOf('usr_gerir')>=0, t=function(c){return g||pm.indexOf(c)>=0};
  return {ver:t('doc_ver'),enviar:t('doc_enviar'),conferir:t('doc_conferir'),gerir:t('doc_gerir'),consulta:t('doc_consulta')||t('doc_conferir'),acrescentar:pm.indexOf('doc_acrescentar')>=0&&!t('doc_conferir')};
}
function teste(){D.avisar(TESTE_MSG)}

// ---------- regras de situação (iguais às do site atual, core.js e admin.html) ----------
function ehIncompleto(it){return /^INCOMPLETO:/i.test((it&&it.revisao_obs)||'')}
function obsRev(o){return String(o||'').replace(/^INCOMPLETO:\s*/i,'')}
function situacao(def,it,nArq){
  it=it||{};
  if(def.interno) return nArq>0?{cod:'ok',rot:'Anexado por Operações',c:'s',res:true}:{cod:'nd',rot:'Não anexado',c:'n',res:true};
  if(it.revisao==='recusado') return ehIncompleto(it)?{cod:'incompleto',rot:'Incompleto – complementar',c:'a',res:false}:{cod:'recusado',rot:'Não aceito – reenviar',c:'d',res:false};
  if(def.tipo==='info') return (it.texto||'').trim()?{cod:'ok',rot:'Informado',c:'s',res:true}:{cod:'pendente',rot:'Pendente',c:'d',res:false};
  var st=it.status||'pendente';
  if(st==='enviado') return nArq>0?{cod:'ok',rot:it.revisao==='aprovado'?'Aprovado':'Enviado',c:it.revisao==='aprovado'?'s':'i',res:true}:{cod:'pendente',rot:'Falta anexar',c:'d',res:false};
  if(st==='protocolo') return it.protocolo_num&&it.protocolo_data?{cod:'protocolo',rot:'Protocolo',c:'a',res:true}:{cod:'pendente',rot:'Protocolo incompleto',c:'d',res:false};
  if(st==='nao_possui'){
    if(!def.obrig) return {cod:'nd',rot:'Não disponível',c:'n',res:true};
    return (it.justificativa||'').trim().length>=10?{cod:'justificado',rot:'Não possui (justificado)',c:'a',res:true}:{cod:'pendente',rot:'Falta justificativa',c:'d',res:false};
  }
  if(st==='nao_se_aplica') return {cod:'nd',rot:'Não se aplica',c:'n',res:true};
  return {cod:'pendente',rot:def.obrig?'Pendente':'Opcional – pendente',c:def.obrig?'d':'n',res:false};
}
function dias(hoje,iso){return Math.round((new Date(String(iso).slice(0,10)+'T00:00:00')-new Date(hoje+'T00:00:00'))/864e5)}
// "para conferir": enviado (com arquivo), protocolo, não possui ou texto informado, ainda sem revisão
function aguarda(d,it,n){return !d.interno&&!it.revisao&&((it.status==='enviado'&&n>0)||it.status==='protocolo'||it.status==='nao_possui'||(d.tipo==='info'&&(it.texto||'').trim()))}
// "para você decidir": observação que começa com ATENÇÃO ou com "Marcelo decidir" (esta sai da lista quando o documento já foi devolvido à unidade)
function aDecidir(it){return !!it&&it.revisao!=='recusado'&&/^⚠️?\s*Marcelo decidir/i.test(it.obs_interna||'')}
function atencao(it){return /^⚠️ ATENÇÃO|^ATENÇÃO/.test((it&&it.obs_interna)||'')||aDecidir(it)}
// dois números (combinado em 26/11/2026), sobre os mesmos 29 documentos: Entregue = a unidade já respondeu;
// Regular = a parte do entregue que Operações aprovou e está dentro da validade, mais o que não se aplica à unidade.
// Protocolo, "não possuo", vencido e o que ainda espera conferência contam como entregue, mas não como regular.
function ehRegular(d,it,s,hoje){return s.res&&(s.cod==='nd'||d.tipo==='info'||(it.status==='enviado'&&it.revisao==='aprovado'&&!(d.validade&&it.validade&&dias(hoje,it.validade)<0)))}
function resumo(itens,arqs,hoje){
  var by={},cnt={};itens.forEach(function(r){by[r.item_key]=r});arqs.forEach(function(a){cnt[a.item_key]=(cnt[a.item_key]||0)+1});
  var R={resolvidos:0,regulares:0,criticos:[],protocolos:[],vencidos:[],vencendo:[],recusados:[],opcionais:[],conferir:[],atencao:[],sits:{},by:by,cnt:cnt};
  ITENS.forEach(function(d){
    var it=by[d.key]||{}, n=cnt[d.key]||0, s=situacao(d,it,n); R.sits[d.key]=s;
    if(atencao(it)) R.atencao.push(d);
    if(d.interno) return;
    if(ehRegular(d,it,s,hoje)) R.regulares++;
    if(s.res) R.resolvidos++;
    else if(s.cod==='recusado'||s.cod==='incompleto') R.recusados.push(d);
    else if(d.obrig) R.criticos.push(d);
    else R.opcionais.push(d);
    if(s.cod==='protocolo') R.protocolos.push(d);
    if(aguarda(d,it,n)&&s.res) R.conferir.push(d);
    if(d.validade&&it.validade&&it.status==='enviado'){var x=dias(hoje,it.validade);
      if(x<0) R.vencidos.push({d:d,dias:x,data:it.validade}); else if(x<=60) R.vencendo.push({d:d,dias:x,data:it.validade})}
  });
  R.pct=Math.round(R.resolvidos/ITENS_U.length*100);
  R.pctReg=Math.round(R.regulares/ITENS_U.length*100);
  return R;
}
function cnpj(v){var d=String(v||'').replace(/\D/g,'');return d.length===14?d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):(v||'—')}
function tam(n){return !n?'':n>1048576?(n/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB'}
function barraPct(p){return '<span class="doc-pct"><span class="trilho"><span class="ench" style="width:'+p+'%"></span></span><b>'+p+'%</b></span>'}
function doisPct(R){return '<span class="doc-2p"><span title="O que a unidade já respondeu: enviado, em protocolo, justificado ou dispensado"><em>Entregue</em>'+barraPct(R.pct)+'</span><span class="reg" title="Aprovado por Operações e dentro da validade, ou não se aplica: '+R.regulares+' de '+ITENS_U.length+'"><em>Regular</em>'+barraPct(R.pctReg)+'</span></span>'}
function n0(n,c){return n?'<span class="'+c+'">'+n+'</span>':'<span class="fraco">0</span>'}
function vencTag(x){return x<0?D.tag(['Vencido há '+(-x)+(x===-1?' dia':' dias'),'d']):D.tag([x===0?'Vence hoje':'Vence em '+x+(x===1?' dia':' dias'),x<=30?'a':'i'])}

// ---------- dados (uma busca para a página inicial, Unidades, Conferência e Vencimentos) ----------
function linhas(){
  var p=est.p; if(!p) return null;
  var it={},ar={};
  p.itens.forEach(function(i){(it[i.unidade_id]=it[i.unidade_id]||[]).push(i)});
  p.arquivos.forEach(function(a){(ar[a.unidade_id]=ar[a.unidade_id]||[]).push(a)});
  var un=(D.estado.unidade?p.unidades.filter(function(u){return u.id===D.estado.unidade}):p.unidades).filter(function(u){return !u.teste});
  return un.map(function(u){var I=it[u.id]||[],A=ar[u.id]||[];return {u:u,I:I,A:A,R:resumo(I,A,p.hoje)}});
}
async function carregaPainel(){
  if(est.carregando) return; est.carregando=true;
  try{est.p=await api('painel')}catch(x){est.carregando=false;if(/^doc-/.test(D.estado.tela))$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>';return}
  est.carregando=false; render();
}
function carregando(t){return D.titulo(t,'','')+'<p class="vazio">Carregando…</p>'}

// ---------- página inicial do módulo (como a dos Laboratórios) ----------
function cartao(c){return '<button type="button" class="card'+(c.n?'':' zero')+'" style="--c:var('+c.c+')" data-doc-ir="'+c.ir+'"><span class="ac">'+esc(c.acao)+'</span><span class="nums"><span class="v">'+c.n+'</span><span class="val">'+esc(c.u||'')+'</span></span><span class="det">'+esc(c.det)+'</span></button>'}
function telaInicio(){
  var P=perm(), L=linhas(), h=D.titulo('Documentos regulatórios — o que fazer','','Cada cartão mostra quantos documentos pedem ação'+(D.escopoTxt()?' ('+D.escopoTxt()+')':'')+'. Clique para ver a lista.')+(D.atalhos?D.atalhos('doc'):'');
  if(!L) return h+'<p class="vazio">Carregando os números…</p>';
  var s=function(f){return L.reduce(function(a,l){return a+f(l)},0)}, u=function(f){return L.filter(f).length}, hoje=est.p.hoje;
  var conf=s(function(l){return l.R.conferir.length}), at=s(function(l){return l.R.atencao.length}), rec=s(function(l){return l.R.recusados.length}),
      crit=s(function(l){return l.R.criticos.length}), venc=s(function(l){return l.R.vencidos.length}), v30=s(function(l){return l.R.vencendo.filter(function(v){return v.dias<=30}).length}),
      v60=s(function(l){return l.R.vencendo.filter(function(v){return v.dias>30}).length}),
      prazo=u(function(l){return l.u.prazo&&dias(hoje,l.u.prazo)<0&&l.R.criticos.length+l.R.recusados.length}), nunca=u(function(l){return !l.u.ultimo_acesso});
  var G=[];
  if(P.conferir){
    G.push({g:'Conferência',itens:[{acao:'Conferir documentos enviados',det:'Enviados pelas unidades (arquivo, protocolo, não possui ou texto) e ainda sem revisão.',c:'--blue',n:conf,ir:'doc-conferencia:',u:'documentos'},
      {acao:'Para você decidir',det:'Observação interna que começa com ATENÇÃO ou com “Marcelo decidir”.',c:'--red',n:at,ir:'doc-conferencia:atencao',u:'documentos'}]});
    G.push({g:'Vencimentos',itens:[{acao:'Pedir a renovação — vencidos',det:'Documento enviado com validade já vencida.',c:'--red',n:venc,ir:'doc-vencimentos:venc',u:'documentos'},
      {acao:'Avisar a unidade — vencem em 30 dias',det:'Pedir a renovação antes de vencer.',c:'--amber',n:v30,ir:'doc-vencimentos:30',u:'documentos'},
      {acao:'Acompanhar — vencem de 31 a 60 dias',det:'Ainda dá tempo; entram na próxima cobrança.',c:'--gray',n:v60,ir:'doc-vencimentos:60',u:'documentos'}]});
    G.push({g:'Unidades',itens:[{acao:'Cobrar a unidade — obrigatórios pendentes',det:'Documentos obrigatórios não enviados ou não aceitos.',c:'--red',n:u(function(l){return l.R.criticos.length+l.R.recusados.length}),ir:'doc-painel:pend',u:'unidades'},
      {acao:'Cobrar a unidade — prazo de envio vencido',det:'Passou do prazo e ainda há obrigatórios pendentes.',c:'--amber',n:prazo,ir:'doc-painel:prazo',u:'unidades'},
      {acao:'Unidades que nunca acessaram',det:'Mandar o convite de novo.',c:'--gray',n:nunca,ir:'doc-painel:nao',u:'unidades'}]});
  } else if(P.acrescentar&&!P.enviar){
    // setor fiscal: consulta os documentos das unidades e acrescenta arquivos
    var arqs=s(function(l){return l.A.length}), fis=s(function(l){return l.A.filter(function(a){return /^FISCAL - /.test(a.nome)}).length});
    G.push({g:'Documentos das unidades',itens:[{acao:'Ver e baixar os documentos',det:'Escolha a unidade para ver, baixar ou acrescentar arquivos.',c:'--blue',n:arqs,ir:'doc-painel:',u:'arquivos'},
      {acao:'Acrescentados pelo setor fiscal',det:'Arquivos que o setor fiscal já colocou no sistema.',c:'--teal',n:fis,ir:'doc-painel:fiscal',u:'arquivos'}]});
    G.push({g:'Validade',itens:[{acao:'Vencidos',det:'Documentos com a validade vencida.',c:'--red',n:venc,ir:'doc-vencimentos:venc',u:'documentos'},
      {acao:'Vencem em 30 dias',det:'Operações pede a renovação à unidade.',c:'--amber',n:v30,ir:'doc-vencimentos:30',u:'documentos'}]});
  } else {
    G.push({g:'O que falta fazer',itens:[{acao:'Reenviar — não aceitos ou incompletos',det:'Veja o motivo em cada documento e envie de novo.',c:'--red',n:rec,ir:'doc-painel:pend',u:'documentos'},
      {acao:'Enviar — obrigatórios que faltam',det:'Documentos obrigatórios ainda não enviados.',c:'--red',n:crit,ir:'doc-painel:pend',u:'documentos'},
      {acao:'Enviar a renovação — vencidos',det:'Documentos com a validade vencida.',c:'--red',n:venc,ir:'doc-vencimentos:venc',u:'documentos'},
      {acao:'Enviar a renovação — vencem em 30 dias',det:'Envie antes de vencer.',c:'--amber',n:v30,ir:'doc-vencimentos:30',u:'documentos'}]});
    G.push({g:'Em análise',itens:[{acao:'Aguardando o Departamento de Operações',det:'Documentos enviados que ainda não foram conferidos.',c:'--gray',n:conf,ir:'doc-painel:conf',u:'documentos'}]});
  }
  if(window.DOC_PROC)G=G.concat(DOC_PROC.inicio());
  if(window.DOC_CERT)G=G.concat(DOC_CERT.inicio(P));
  G.forEach(function(g){h+='<section class="grupo"><h2>'+esc(g.g)+'</h2><div class="cards">'+g.itens.map(cartao).join('')+'</div></section>'});
  // situação por categoria (como "Onde estão os pedidos em aberto" dos Laboratórios)
  h+='<section class="grupo"><h2>Situação por categoria</h2><div class="painel"><div class="barras">'+CAT.map(function(c){
    var ks=c[1].filter(function(k){return !ITEM[k].interno}), n=0, t=ks.length*L.length;
    L.forEach(function(l){ks.forEach(function(k){if(l.R.sits[k].res)n++})});
    var pc=t?Math.round(n/t*100):100;
    return '<button type="button" class="barra" data-doc-ir="doc-painel:cat:'+esc(c[0])+'" style="--c:var('+(pc>=80?'--green':pc>=50?'--blue':'--amber')+')"><span>'+esc(c[0])+'</span><span class="trilho"><span class="ench" style="width:'+pc+'%"></span></span><span class="n">'+pc+'%</span></button>'}).join('')+
    '</div><p class="nota-rodape">Documentos resolvidos (enviados, em protocolo, justificados ou dispensados) sobre o total de '+D.plural(L.length,'unidade','unidades')+'. Clique para ver as unidades com pendência na categoria.</p></div></section>';
  return h;
}

// ---------- Unidades ----------
function filtraUn(L){
  var q=est.busca.toLowerCase(), hoje=est.p.hoje;
  return L.filter(function(l){var u=l.u,R=l.R;
    if(q&&[u.nome,u.cidade,u.responsavel,u.razao_social].join(' ').toLowerCase().indexOf(q)<0) return false;
    if(est.uf&&u.uf!==est.uf) return false;
    if(est.cat&&!CAT.filter(function(c){return c[0]===est.cat})[0][1].some(function(k){return !R.sits[k].res})) return false;
    switch(est.sit){case 'pend':return R.criticos.length+R.recusados.length>0;case 'ok':return R.pct===100;case 'nao':return !u.ultimo_acesso;
      case 'conf':return R.conferir.length>0;case 'env':return !!u.enviado_em;case 'fiscal':return l.A.some(function(a){return /^FISCAL - /.test(a.nome)});case 'venc':return R.vencidos.length>0;case 'prazo':return !!(u.prazo&&dias(hoje,u.prazo)<0&&R.criticos.length+R.recusados.length>0)}
    return true});
}
function telaUnidades(){
  var P=perm(), L=linhas(), op=P.conferir, tit=op||P.acrescentar?'Unidades':'Minhas unidades';
  var h=D.titulo(tit,L&&op?'<button type="button" class="botao sec" data-doc-msg="cobgeral">Cobrança geral</button> <button type="button" class="botao sec" data-doc-msg="geral">Mensagem geral</button> <button type="button" class="botao sec" data-doc-g="prazo_geral">Prazo geral</button> <button type="button" class="botao sec" data-doc-zip="lista">Baixar (ZIP)</button> <button type="button" class="botao sec" id="doc-csv">Exportar</button>':L&&P.acrescentar?'<button type="button" class="botao sec" data-doc-zip="lista">Baixar (ZIP)</button> <button type="button" class="botao sec" id="doc-csv">Exportar</button>':'',
    op||P.acrescentar?'Situação de cada unidade. Clique na unidade para abrir a ficha.':'Situação dos documentos das suas unidades. Clique na unidade para ver o que falta.');
  if(!L) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var ufs=[];L.forEach(function(l){if(l.u.uf&&ufs.indexOf(l.u.uf)<0)ufs.push(l.u.uf)});ufs.sort();
  var vis=filtraUn(L); est.vis=vis;
    // cartões que filtram (como o painel antigo: unidades, 100% completas, pendência obrigatória, enviaram, não acessaram)
  var s0=est.sit, conta=function(k){est.sit=k;var n=filtraUn(L).length;est.sit=s0;return n};
  var CS=op?[['','Unidades','--gray'],['conf','Com documento para conferir','--blue'],['pend','Com obrigatório pendente','--red'],['venc','Com documento vencido','--red'],['env','Enviaram para análise','--teal'],['nao','Nunca acessaram','--amber'],['ok','100% resolvidas','--green']]
    :[['','Unidades','--gray'],['conf','Com documento em análise','--blue'],['pend','Com obrigatório pendente','--red'],['venc','Com documento vencido','--red'],['ok','100% resolvidas','--green']];
  h+='<div class="cards">'+CS.map(function(k){var n=conta(k[0]),on=k[0]&&est.sit===k[0];return '<button type="button" class="card'+(n?'':' zero')+(on?' doc-on':'')+'" aria-pressed="'+!!on+'" style="--c:var('+k[2]+')" data-doc-sitc="'+(on?'':k[0])+'"><span class="ac">'+k[1]+'</span><span class="nums"><span class="v">'+n+'</span><span class="val">'+(n===1?'unidade':'unidades')+'</span></span></button>'}).join('')+'</div>';
  h+='<div class="filtros"><label class="campo c-busca"><span>Buscar</span><input class="busca" id="doc-busca" type="search" placeholder="Unidade, cidade, responsável" value="'+esc(est.busca)+'"></label>'+
    (ufs.length>1?D.campo('UF','<select class="sel" id="doc-uf">'+D.opt('','Todas',est.uf)+ufs.map(function(u){return D.opt(u,u,est.uf)}).join('')+'</select>'):'')+
    D.campo('Situação','<select class="sel" id="doc-sit">'+D.opt('','Todas',est.sit)+D.opt('pend','Com obrigatório pendente',est.sit)+D.opt('conf',op?'Com documento para conferir':'Com documento em análise',est.sit)+(op?D.opt('env','Enviaram para análise',est.sit):'')+D.opt('venc','Com documento vencido',est.sit)+(P.acrescentar?D.opt('fiscal','Com arquivo do setor fiscal',est.sit):'')+(op?D.opt('prazo','Prazo de envio vencido',est.sit)+D.opt('nao','Nunca acessaram',est.sit):'')+D.opt('ok','100% resolvidas',est.sit)+'</select>')+
    D.campo('Categoria','<select class="sel" id="doc-cat">'+D.opt('','Todas',est.cat)+CAT.map(function(c){return D.opt(c[0],c[0],est.cat)}).join('')+'</select>')+'<span class="contagem">'+D.plural(vis.length,'unidade','unidades')+'</span></div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Unidade</th><th>Entregue e regular</th><th class="r">'+(op?'Para conferir':'Em análise')+'</th><th class="r">Pendentes</th><th class="r">Vencidos</th><th class="r">Vencem em 60 dias</th>'+(window.DOC_CERT?DOC_CERT.th():'')+'<th>Prazo</th><th>'+(op?'Último acesso':'Enviado para análise')+'</th>'+(op?'<th></th>':'')+'</tr></thead><tbody>'+
    vis.map(function(l){var u=l.u,R=l.R,hoje=est.p.hoje,dp=u.prazo?dias(hoje,u.prazo):null;
      return '<tr class="lp" data-doc-u="'+esc(u.id)+'" tabindex="0"><td class="c1"><b>'+esc(u.nome)+'</b><span class="fraco doc-sub">'+esc((u.cidade||'')+(u.uf?'/'+u.uf:''))+(u.responsavel?' · '+esc(u.responsavel):'')+'</span></td>'+
      '<td class="cl">'+doisPct(R)+(op?'<span class="fraco doc-sub">'+(u.enviado_em?'enviado em '+D.dt(u.enviado_em):'não enviado')+'</span>':'')+'</td><td class="cl r num"><span class="rot-m">'+(op?'Para conferir':'Em análise')+': </span>'+n0(R.conferir.length,'na')+'</td><td class="cl r num"><span class="rot-m">Pendentes: </span>'+n0(R.criticos.length+R.recusados.length,'nd')+'</td><td class="cl r num"><span class="rot-m">Vencidos: </span>'+n0(R.vencidos.length,'nd')+'</td><td class="cl r num"><span class="rot-m">Vencem em 60 dias: </span>'+n0(R.vencendo.length,'na')+'</td>'+
      (window.DOC_CERT?DOC_CERT.td(u):'')+'<td class="cl num"><span class="rot-m">Prazo: </span>'+(u.prazo?D.dt(u.prazo)+(dp<0&&R.criticos.length+R.recusados.length?' <span class="nd">vencido</span>':''):'—')+'</td>'+
      '<td class="cl num"><span class="rot-m">'+(op?'Último acesso':'Enviado para análise')+': </span>'+(op?(u.ultimo_acesso?D.dt(u.ultimo_acesso):'<span class="fraco">nunca</span>'):(u.enviado_em?D.dt(u.enviado_em):'—'))+'</td>'+
      (op?'<td class="cl r"><button type="button" class="botao sec mini" data-doc-msg="unidade" data-doc-mu="'+esc(u.id)+'">Cobrar</button></td>':'')+'</tr>'}).join('')+
    (vis.length?'':'<tr><td colspan="9" class="vazio">Nenhuma unidade com esse filtro.</td></tr>')+'</tbody></table></div>';
  return h;
}
function exportar(){
  var L=est.vis||[], q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  var head=['Unidade','Cidade','UF','Responsável','Razão social','CNPJ','Entregue (%)','Regular (%)','Prazo','Enviado para análise','Último acesso'].concat(ITENS.map(function(d){return d.curto}));
  var rows=L.map(function(l){var u=l.u;return [u.nome,u.cidade,u.uf,u.responsavel,u.razao_social,cnpj(u.cnpj),l.R.pct,l.R.pctReg,u.prazo?D.dt(u.prazo):'',u.enviado_em?D.dt(u.enviado_em):'',u.ultimo_acesso?D.dtHora(u.ultimo_acesso):''].concat(ITENS.map(function(d){return l.R.sits[d.key].rot}))});
  var csv='﻿'+[head].concat(rows).map(function(r){return r.map(q).join(';')}).join('\r\n');
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='documentos_regulatorios_'+D.hoje()+'.csv';a.click();
}

// ---------- Conferência: fila, com o documento aberto ao lado ----------
function fila(){
  var L=linhas()||[], F=[];
  L.forEach(function(l){ITENS.forEach(function(d){var it=l.R.by[d.key]||{},n=l.R.cnt[d.key]||0;
    var at=atencao(it), ag=aguarda(d,it,n)&&situacao(d,it,n).res; if(est.cf==='atencao'?at:est.cf==='todos'?(at||ag):ag) F.push({l:l,d:d,it:it,n:n,at:at,ag:ag})})});
  F.sort(function(a,b){return (b.at-a.at)||String(a.it.updated_at||'').localeCompare(String(b.it.updated_at||''))});
  return F;
}
function telaConf(){
  var h=D.titulo('Conferência','','Documentos que esperam decisão. O documento abre ao lado; ao decidir, o sistema passa para o próximo.');
  if(!est.p) return h+'<p class="vazio">Carregando…</p>';
  var F=fila(); est.fila=F; if(est.ci>=F.length) est.ci=0;
  var cf0=est.cf; est.cf='';var nAg=fila().length; est.cf='atencao';var nAt=fila().length; est.cf='todos';var nTo=fila().length; est.cf=cf0; F=fila(); est.fila=F; if(est.ci>=F.length) est.ci=0;
  h+='<div class="filtros">'+D.campo('Mostrar','<select class="sel" id="doc-cf">'+D.opt('','Esperando decisão ('+nAg+')',est.cf)+D.opt('atencao','Para você decidir ('+nAt+')',est.cf)+D.opt('todos','Os dois ('+nTo+')',est.cf)+'</select>')+'</div>';
  if(!F.length) return h+'<p class="vazio">'+(est.cf==='atencao'?'Nada esperando a sua decisão.':'Nada esperando conferência.')+'</p>';
  var x=F[est.ci];
  h+='<p class="atual">Documento '+(est.ci+1)+' de '+F.length+'</p>';
  h+=decisao(x.l.u,x.d,x.it,x.l.A.filter(function(a){return a.item_key===x.d.key}),(est.p.avisos||[]).filter(function(a){return a.unidade_id===x.l.u.id&&a.item_key===x.d.key}),true);
  h+=D.secao('doc-fila','Na fila',D.plural(F.length,'documento','documentos'),'','<div class="tabela sem-borda cartoes"><table><thead><tr><th>Unidade</th><th>Documento</th><th>Situação</th><th class="r">Arquivos</th><th>Atualizado em</th><th>Por que está na fila</th></tr></thead><tbody>'+
    F.slice(0,est.todos?F.length:15).map(function(y,i){var s=situacao(y.d,y.it,y.n);return '<tr class="lp'+(i===est.ci?' doc-atual':'')+'" data-doc-ci="'+i+'" tabindex="0"><td class="c1"><b>'+esc(y.l.u.nome)+'</b></td><td class="cl">'+esc(y.d.titulo)+'</td><td class="cl">'+D.tag([s.rot,s.c])+'</td><td class="cl r num"><span class="rot-m">Arquivos: </span>'+y.n+'</td><td class="cl num"><span class="rot-m">Atualizado em </span>'+(y.it.updated_at?D.dt(y.it.updated_at):'—')+'</td><td class="cl">'+(y.ag?'<span class="fraco">Esperando decisão</span>':'')+(y.at?(y.ag?' ':'')+D.tag([aDecidir(y.it)?'Marcelo decidir':'Observação com ATENÇÃO','d']):'')+'</td></tr>'}).join('')+'</tbody></table></div>'+(F.length>15&&!est.todos?'<div class="cp"><button type="button" class="botao sec" id="doc-todos">Mostrar todos ('+F.length+')</button></div>':''));
  return h;
}
// a mesma tela de decisão serve à Conferência e ao documento aberto pela ficha (Operações)
function decisao(u,d,it,arqs,avisos,naFila){
  var s=situacao(d,it,arqs.length), sel=est.arqSel[u.id+d.key]||(arqs.length?arqs[arqs.length-1].id:'');
  var vis='<div class="doc-visor" data-doc-solta="op"><div class="doc-vcab">'+(arqs.length?arqs.map(function(a){return '<button type="button" class="botao '+(a.id===sel?'':'sec ')+'mini" data-doc-sel="'+esc(a.id)+'" data-doc-k="'+esc(u.id+d.key)+'" title="'+esc(a.nome)+'">'+esc(a.nome.length>34?a.nome.slice(0,32)+'…':a.nome)+'</button>'}).join(' '):'<span class="fraco">Nenhum arquivo enviado.</span>')+
    '<span class="doc-vac">'+(arqs.length?'<button type="button" class="botao sec mini" data-doc-arq="'+esc(sel)+'">Abrir em nova aba</button> <button type="button" class="botao sec mini" data-doc-baixar="'+esc(sel)+'">Baixar</button> <button type="button" class="botao sec mini" data-doc-g="renomear" data-doc-arqid="'+esc(sel)+'">Renomear</button> <button type="button" class="botao sec mini" data-doc-g="mover" data-doc-arqid="'+esc(sel)+'">Mover</button> ':'')+'<button type="button" class="botao sec mini" data-doc-g="anexar">Anexar</button><input type="file" id="doc-anexo" multiple hidden accept=".pdf,.png,.jpg,.jpeg,image/*,application/pdf"></span></div>'+
    '<div class="doc-vcorpo" id="doc-visor" data-arq="'+esc(sel)+'">'+(sel?'<p class="vazio">Abrindo o arquivo…</p>':'<p class="vazio">'+(d.tipo==='info'?'Documento de texto: veja ao lado.':'Sem arquivo para mostrar. Arraste o arquivo para cá ou use Anexar.')+'</p>')+'</div></div>';
  var c='<div class="doc-dec"><div><span class="fraco">'+esc(u.nome)+' · '+esc(CAT_DE[d.key]||'')+'</span><h2>'+esc(d.titulo)+'</h2><div>'+D.tag([s.rot,s.c])+'</div></div>';
  if(it.obs_interna) c+='<div class="doc-obs'+(atencao(it)?' at':'')+'"><b>Observação de Operações</b> (a unidade não vê)<p>'+esc(it.obs_interna)+'</p></div>';
  if(it.status==='protocolo') c+='<p>Protocolo nº '+esc(it.protocolo_num||'—')+(it.protocolo_data?' de '+D.dt(it.protocolo_data):'')+'</p>';
  if(it.status==='nao_possui'&&it.justificativa) c+='<p><b>Justificativa da unidade:</b> '+esc(it.justificativa)+'</p>';
  if(d.tipo==='info') c+=it.texto?'<p class="doc-texto">'+esc(it.texto)+'</p>':'<p class="fraco">Não informado.</p>';
  if(it.revisao==='recusado') c+=ehIncompleto(it)?'<p class="doc-inc"><b>Incompleto:</b> '+esc(obsRev(it.revisao_obs))+'</p>':'<p class="doc-rec"><b>Não aceito:</b> '+esc(it.revisao_obs||'')+'</p>';
  if(d.tipo!=='info') c+='<div class="doc-g2">'+D.campoD('Emissão','<input class="ent" type="date" id="doc-em" value="'+esc(it.emissao||'')+'">')+(d.validade?D.campoD(d.validade,'<input class="ent" type="date" id="doc-va" value="'+esc(it.validade||'')+'">'):'')+'</div><div class="doc-lin">'+(d.validade&&it.validade?vencTag(dias(est.p?est.p.hoje:D.hoje(),it.validade)):'')+'<button type="button" class="botao sec mini" data-doc-g="salvar_datas">Salvar datas</button></div>';
  if(avisos&&avisos.length) c+='<div class="doc-avisos"><b>Avisos à unidade</b>'+avisos.map(function(a){return '<p><span class="fraco">'+D.dtHora(a.created_at)+'</span> '+esc(a.texto)+' <button type="button" class="link" data-doc-g="aviso_remover" data-doc-avid="'+esc(a.id)+'">remover</button></p>'}).join('')+'</div>';
  c+=D.campoD('Mensagem à unidade','<textarea class="ent" rows="2" id="doc-msg" placeholder="Obrigatória em Incompleto e Não aceitar: a unidade vê no documento. Ao aprovar, vai como aviso."></textarea>')+'<div class="doc-lin"><button type="button" class="botao sec mini" data-doc-g="aviso_enviar">Enviar só o aviso, sem decidir</button></div>';
  c+=D.campoD('Observação interna','<textarea class="ent" rows="2" id="doc-obsi">'+esc(it.obs_interna||'')+'</textarea>','a unidade não vê')+'<div class="doc-lin"><button type="button" class="botao sec mini" data-doc-g="salvar_obs">Salvar observação</button></div>';
  c+='<div class="doc-acoes"><button type="button" class="botao" data-doc-g="revisar" data-doc-rev="aprovado">'+(naFila?'Aprovar e próximo':'Aprovar')+'</button><button type="button" class="botao sec" data-doc-g="revisar" data-doc-rev="incompleto">Incompleto</button><button type="button" class="botao sec doc-dan" data-doc-g="revisar" data-doc-rev="recusado">Não aceitar</button>'+(it.revisao?'<button type="button" class="botao sec" data-doc-g="revisar" data-doc-rev="">Limpar revisão</button>':'')+(naFila?'<button type="button" class="botao sec" id="doc-pular">Pular</button>':'')+'</div></div>';
  return '<div class="doc-split" data-doc-ctx="'+esc(u.id)+'|'+esc(d.key)+'|'+(naFila?'1':'')+'">'+vis+c+'</div>';
}
// ---------- PDF na tela do celular (o quadro de PDF do navegador do iPhone fica em branco) ----------
function movel(){return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/i.test(navigator.platform))||window.innerWidth<=860}
var pdfLib=null;
function pdfLeitor(){
  if(window.pdfjsLib&&window.pdfjsLib.GlobalWorkerOptions.workerSrc) return Promise.resolve(window.pdfjsLib);
  if(!pdfLib) pdfLib=new Promise(function(ok,no){var s=document.createElement('script');s.src='vendor/pdfjs/pdf.min.js';
    s.onload=function(){window.pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdfjs/pdf.worker.min.js';ok(window.pdfjsLib)};s.onerror=function(){pdfLib=null;no(new Error('leitor'))};document.head.appendChild(s)});
  return pdfLib;
}
async function pdfEmTela(buf,v,id){
  var L=await pdfLeitor(), doc=await L.getDocument({data:buf}).promise;
  if(!v.isConnected||v.dataset.arq!==id) return;
  v.innerHTML='<div class="doc-pdfp"></div>'; var col=v.firstChild, larg=Math.max(280,col.clientWidth||v.clientWidth||320), dpr=Math.min(window.devicePixelRatio||1,2);
  for(var n=1;n<=doc.numPages;n++){
    var pg=await doc.getPage(n); if(!v.isConnected||v.dataset.arq!==id) return;
    var vp0=pg.getViewport({scale:1}), esc1=larg/vp0.width, vp=pg.getViewport({scale:esc1*dpr});
    var cv=document.createElement('canvas'); cv.width=Math.floor(vp.width); cv.height=Math.floor(vp.height); cv.setAttribute('aria-label','Página '+n+' de '+doc.numPages);
    col.appendChild(cv); await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
  }
}
D.pdfEmTela=pdfEmTela;
async function pintaVisor(){
  var v=$('#doc-visor'); if(!v||!v.dataset.arq) return; var id=v.dataset.arq;
  try{var r=await api('arquivo',{arquivo_id:id});var resp=await fetch(r.url);if(!resp.ok)throw new Error('Não consegui ler o arquivo.');
    var b=await resp.blob(); if(!v.isConnected||v.dataset.arq!==id) return;
    var ext=(String(r.nome||'').split('.').pop()||'').toLowerCase(), tipo=ext==='pdf'?'application/pdf':/^(png|jpe?g)$/.test(ext)?'image/'+(ext==='png'?'png':'jpeg'):b.type;
    var u=URL.createObjectURL(new Blob([b],{type:tipo}));
    if(tipo==='application/pdf'&&movel()){
      // celular e tablet (iPhone em especial) não mostram PDF dentro de quadro: desenha as páginas na tela com o leitor de PDF do sistema
      v.innerHTML='<p class="vazio">Abrindo o documento…</p>';
      try{await pdfEmTela(await b.arrayBuffer(),v,id)}
      catch(e2){if(v.isConnected&&v.dataset.arq===id)v.innerHTML='<p class="vazio">Não consegui mostrar este PDF aqui. Use <b>Abrir em nova aba</b> ou <b>Baixar</b>.</p>'}
      return}
    v.innerHTML=tipo==='application/pdf'?'<iframe title="'+esc(r.nome)+'" src="'+u+'"></iframe>':/^image\//.test(tipo)?'<img alt="'+esc(r.nome)+'" src="'+u+'">':'<p class="vazio">Este tipo de arquivo não abre na tela. Use Baixar.</p>';
  }catch(x){v.innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}

// ---------- Vencimentos ----------
function telaVenc(){
  var P=perm(), op=P.conferir, L=linhas();
  var h=D.titulo('Vencimentos',L&&op?'<button type="button" class="botao sec" data-doc-msg="renovar">Cobrar marcadas</button>':'',op?'Documentos enviados com validade, por data. Cobre a renovação de um documento ou marque vários da mesma unidade.':'Documentos das suas unidades que venceram ou vão vencer. Envie a renovação antes do vencimento.');
  if(!L) return h+'<p class="vazio">Carregando…</p>';
  var all=[];L.forEach(function(l){l.R.vencidos.concat(l.R.vencendo).forEach(function(v){all.push({l:l,v:v})})});
  var faixa=function(x){return x<0?'venc':x<=30?'30':'60'}, rows=all.filter(function(r){return !est.vFaixa||faixa(r.v.dias)===est.vFaixa}).sort(function(a,b){return a.v.dias-b.v.dias});
  var c=function(f){return all.filter(function(r){return f(r.v.dias)}).length};
  h+='<div class="cards">'+[['Vencidos',c(function(x){return x<0}),'--red','venc'],['Vencem em até 30 dias',c(function(x){return x>=0&&x<=30}),'--amber','30'],['Vencem de 31 a 60 dias',c(function(x){return x>30}),'--blue','60']].map(function(k){
    return '<button type="button" class="card'+(k[1]?'':' zero')+(est.vFaixa===k[3]?' doc-on':'')+'" aria-pressed="'+(est.vFaixa===k[3])+'" style="--c:var('+k[2]+')" data-doc-vf="'+(est.vFaixa===k[3]?'':k[3])+'"><span class="ac">'+k[0]+'</span><span class="nums"><span class="v">'+k[1]+'</span><span class="val">documentos</span></span></button>'}).join('')+'</div>';
  h+='<div class="filtros">'+D.campo('Mostrar','<select class="sel" id="doc-vf">'+D.opt('','Todos ('+all.length+')',est.vFaixa)+D.opt('venc','Vencidos',est.vFaixa)+D.opt('30','Vencem em até 30 dias',est.vFaixa)+D.opt('60','Vencem de 31 a 60 dias',est.vFaixa)+'</select>')+'<span class="contagem">'+D.plural(rows.length,'documento','documentos')+'</span></div>';
  h+='<div class="tabela cartoes"><table><thead><tr>'+(op?'<th></th>':'')+'<th>Unidade</th><th>Documento</th><th>Categoria</th><th>Validade</th><th>Situação</th><th></th></tr></thead><tbody>'+
    rows.map(function(r){var v=r.v;return '<tr class="lp" data-doc-abrir="'+esc(r.l.u.id)+'/'+esc(v.d.key)+'" tabindex="0">'+(op?'<td class="cl"><input type="checkbox" class="doc-vm" data-u="'+esc(r.l.u.id)+'" data-k="'+esc(v.d.key)+'" aria-label="Marcar"></td>':'')+'<td class="c1"><b>'+esc(r.l.u.nome)+'</b></td><td class="cl">'+esc(v.d.titulo)+'</td><td class="cl"><span class="rot-m">Categoria: </span>'+esc(CAT_DE[v.d.key])+'</td><td class="cl num"><span class="rot-m">Validade: </span>'+D.dt(v.data)+'</td><td class="cl">'+vencTag(v.dias)+'</td>'+
      '<td class="cl r">'+(op?'<button type="button" class="botao sec mini" data-doc-msg="renovar" data-doc-mu="'+esc(r.l.u.id)+'" data-doc-mk="'+esc(v.d.key)+'">Cobrar renovação</button>':P.enviar?'<button type="button" class="botao mini" data-doc-abrir="'+esc(r.l.u.id)+'/'+esc(v.d.key)+'">Enviar renovação</button>':'')+'</td></tr>'}).join('')+
    (rows.length?'':'<tr><td colspan="7" class="vazio">Nenhum documento nesta faixa.</td></tr>')+'</tbody></table></div>';
  return h;
}

// ---------- Cobranças (o sistema prepara; só saem depois da aprovação de quem confere) ----------
var COBST={rascunho:'Para revisar',aprovada:'Aprovada',enviando:'Enviando',enviada:'Enviada',descartada:'Descartada',falha:'Falhou'};
var COBTIPO={pendencias:'Documentos que faltam',vencimento:'Vencimentos'};
function carregaCob(){return api('cobrancas_lista',{status:est.cobSt}).then(function(r){est.cob=r;if(D.estado.tela==='doc-cobrancas')render()}).catch(function(x){D.avisar(x.message)})}
var COBAC={sem_login:['Sem login no sistema','d'],nunca_entrou:['Nunca entrou','a']};
function telaCob(){
  var h=D.titulo('Cobranças','<button type="button" class="botao sec" data-doc-cob="gerar">Preparar agora</button>','O sistema prepara as cobranças sozinho nos dias úteis: documentos que faltam, não aceitos e vencimentos. Leia, edite se quiser e aprove. Nada sai sem a sua aprovação.');
  var c=est.cob; if(!c) return h+'<p class="vazio">Carregando…</p>';
  var n=c.contagem||{}, ligado=!!c.email_ligado;
  h+='<div class="cards">'+[['Para revisar',n.rascunho,'--amber','rascunho'],['Aprovadas',n.aprovada,'--blue','aprovada'],['Falharam',n.falha,'--red','falha'],['Enviadas',n.enviada,'--green','enviada'],['Descartadas',null,'--gray','descartada']].map(function(k){
    return '<button type="button" class="card'+(k[1]?'':' zero')+(est.cobSt===k[3]?' doc-on':'')+'" aria-pressed="'+(est.cobSt===k[3])+'" style="--c:var('+k[2]+')" data-doc-cobf="'+k[3]+'"><span class="ac">'+k[0]+'</span><span class="nums"><span class="v">'+(k[1]===null||k[1]===undefined?'':k[1])+'</span><span class="val">cobranças</span></span></button>'}).join('')+'</div>';
  if(!ligado) h+='<p class="nota">O envio por e-mail ainda não está ligado ao sistema. Ao aprovar, a cobrança fica como "Aprovada": copie o texto, envie pelo seu e-mail ou WhatsApp e depois marque como enviada.</p>';
  var L=c.itens||[], ab=est.cobSt==='rascunho'||est.cobSt==='aprovada', sem=L.filter(function(x){return x.acesso==='sem_login'}), nun=L.filter(function(x){return x.acesso==='nunca_entrou'}), pess=function(l){var o={};l.forEach(function(x){o[String(x.destinatario).toLowerCase()]=1});return Object.keys(o).length};
  if(ab&&(sem.length||nun.length)) h+='<div class="alerta"><b>Antes de aprovar:</b> '+[sem.length?D.plural(sem.length,'cobrança vai','cobranças vão')+' para '+D.plural(pess(sem),'pessoa','pessoas')+' sem login no sistema':'',nun.length?D.plural(nun.length,'cobrança vai','cobranças vão')+' para '+D.plural(pess(nun),'pessoa que nunca entrou','pessoas que nunca entraram'):''].filter(Boolean).join(' e ')+'. Crie o login em Cadastros › Pessoas e passe a senha temporária antes de cobrar.</div>';
  h+='<div class="filtros"><span class="contagem">'+D.plural(L.length,'cobrança','cobranças')+' · '+esc(COBST[est.cobSt])+'</span>'+(est.cobSt==='rascunho'&&L.length?'<button type="button" class="botao" data-doc-cob="aprovarmarcadas">'+(ligado?'Aprovar e enviar marcadas':'Aprovar marcadas')+'</button> <button type="button" class="botao sec" data-doc-cob="marcartodas">Marcar todas</button>':'')+'</div>';
  h+='<div class="tabela cartoes"><table><thead><tr>'+(est.cobSt==='rascunho'?'<th></th>':'')+'<th>Unidade</th><th>Assunto</th><th>Para</th><th>Preparada em</th><th>Situação</th><th></th></tr></thead><tbody>'+
    L.map(function(x){return '<tr class="lp" data-doc-cob="ver" data-id="'+esc(x.id)+'" tabindex="0">'+(est.cobSt==='rascunho'?'<td class="cl"><input type="checkbox" class="doc-cm" data-id="'+esc(x.id)+'" aria-label="Marcar"></td>':'')+
      '<td class="c1"><b>'+esc(x.unidade)+'</b></td><td class="cl"><span class="rot-m">Assunto: </span>'+esc(COBTIPO[x.tipo]||x.tipo)+'<br><span class="fraco">'+esc(x.itens&&x.itens.length?D.plural(x.itens.length,'item','itens'):'')+'</span></td><td class="cl"><span class="rot-m">Para: </span>'+(x.destinatario?esc(x.destinatario):'<span class="fraco">sem endereço</span>')+(COBAC[x.acesso]?'<br>'+D.tag(COBAC[x.acesso]):'')+'</td><td class="cl num"><span class="rot-m">Preparada em: </span>'+D.dt(String(x.gerada_em).slice(0,10))+'</td><td class="cl">'+esc(COBST[x.status]||x.status)+(x.erro?'<br><span class="fraco">'+esc(x.erro)+'</span>':'')+'</td>'+
      '<td class="cl r"><button type="button" class="botao sec mini" data-doc-cob="ver" data-id="'+esc(x.id)+'">'+(x.status==='rascunho'||x.status==='falha'?'Ler e aprovar':'Ver')+'</button></td></tr>'}).join('')+
    (L.length?'':'<tr><td colspan="7" class="vazio">Nenhuma cobrança nesta situação.</td></tr>')+'</tbody></table></div>';
  return h;
}
function abreCob(id){
  var x=((est.cob&&est.cob.itens)||[]).filter(function(i){return i.id===id})[0]; if(!x) return; est.cobAb=x;
  var ed=x.status==='rascunho'||x.status==='falha', ro=ed?'':' readonly', ligado=!!est.cob.email_ligado;
  var pe='<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button>'+
    '<button type="button" class="botao sec" data-doc-cob="copiar">Copiar texto</button>'+
    (ed?'<button type="button" class="botao sec" data-doc-cob="descartar" data-id="'+esc(x.id)+'">Descartar</button><button type="button" class="botao sec" data-doc-cob="salvar" data-id="'+esc(x.id)+'">Salvar edição</button><button type="button" class="botao" data-doc-cob="aprovar" data-id="'+esc(x.id)+'">'+(ligado?'Aprovar e enviar':'Aprovar')+'</button>':'')+
    (x.status==='aprovada'?'<button type="button" class="botao sec" data-doc-cob="descartar" data-id="'+esc(x.id)+'">Descartar</button><button type="button" class="botao" data-doc-cob="enviada" data-id="'+esc(x.id)+'">Marcar como enviada</button>':'')+'</div>';
  D.abrirDlg('Cobrança — '+x.unidade,'<div class="dlg-corpo">'+(x.status!=='rascunho'?'<p class="nota">Situação: '+esc(COBST[x.status]||x.status)+(x.aprovada_por?' · aprovada por '+esc(x.aprovada_por):'')+'</p>':'')+
    D.campoD('Para','<input class="ent" id="cob-dest" maxlength="200" value="'+esc(x.destinatario||'')+'"'+ro+'>')+D.campoD('Assunto','<input class="ent" id="cob-ass" maxlength="200" value="'+esc(x.assunto)+'"'+ro+'>')+
    D.campoD('Texto','<textarea class="ent txt-cob" id="cob-tx" rows="16"'+ro+'>'+esc(x.texto)+'</textarea>')+'</div>'+pe);
  if(D.ajustaTextos) D.ajustaTextos();
}
function cobAcao(b){
  var a=b.dataset.docCob, id=b.dataset.id||(est.cobAb&&est.cobAb.id);
  var ok=function(r){D.avisar(r.mensagem);D.fecharDlg();return carregaCob()}, er=function(x){D.avisar(x.message)};
  if(a==='ver'){abreCob(id);return}
  if(a==='gerar'){api('cobranca_gerar').then(ok).catch(er);return}
  if(a==='marcartodas'){[].forEach.call(document.querySelectorAll('.doc-cm'),function(c){c.checked=true});return}
  if(a==='aprovarmarcadas'){var ids=[].map.call(document.querySelectorAll('.doc-cm:checked'),function(c){return c.dataset.id});
    if(!ids.length){D.avisar('Marque as cobranças que quer aprovar.');return}
    D.confirma('Aprovar cobranças','Aprovar '+ids.length+' cobrança(s)? '+(est.cob.email_ligado?'Elas serão enviadas agora.':'Elas ficam aprovadas para você enviar.'),'Aprovar',function(){api('cobranca_aprovar',{ids:ids}).then(ok).catch(er)});return}
  if(a==='copiar'){var t=$('#cob-tx');if(t&&navigator.clipboard)navigator.clipboard.writeText(t.value).then(function(){D.avisar('Texto copiado.')});return}
  var dados=function(){return {id:id,assunto:($('#cob-ass')||{}).value,texto:($('#cob-tx')||{}).value,destinatario:($('#cob-dest')||{}).value}};
  if(a==='salvar'){api('cobranca_salvar',dados()).then(ok).catch(er);return}
  if(a==='aprovar'){api('cobranca_salvar',dados()).then(function(){return api('cobranca_aprovar',{id:id})}).then(ok).catch(er);return}
  if(a==='descartar'){api('cobranca_descartar',{id:id}).then(ok).catch(er);return}
  if(a==='enviada'){api('cobranca_marcar_enviada',{id:id}).then(ok).catch(er);return}
}

// ---------- Consulta (consultor externo; Operações também vê) ----------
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
  if(!c) return h+'<p class="vazio">Carregando…</p>';
  var it={},ar={};c.itens.forEach(function(i){it[i.unidade_id+'|'+i.item_key]=i});c.arquivos.forEach(function(a){var k=a.unidade_id+'|'+a.item_key;(ar[k]=ar[k]||[]).push(a)});
  var un=D.estado.unidade?c.unidades.filter(function(u){return u.id===D.estado.unidade}):c.unidades;
  var L=un.map(function(u){var cel={},pend=0,prot=0,atu='';CONSULTA.forEach(function(k){var i=it[u.id+'|'+k[0]],a=ar[u.id+'|'+k[0]]||[],s=sitCons(k[0],i,a.length,c.hoje);cel[k[0]]={i:i,a:a,s:s};
    if(s[2]==='pend'||s[2]==='venc')pend++;else if(s[2]==='prot')prot++;
    [i&&i.updated_at,a.length&&a[a.length-1].created_at].forEach(function(x){if(x&&x>atu)atu=x})});return {u:u,cel:cel,pend:pend,prot:prot,atu:atu}});
  // cartões: sempre sobre todas as unidades (como no site antigo); filtros e ordem só na tabela
  var ufs=[];L.forEach(function(l){if(l.u.uf&&ufs.indexOf(l.u.uf)<0)ufs.push(l.u.uf)});ufs.sort();
  var q=est.cBusca.toLowerCase(), V=L.filter(function(l){var u=l.u;
    if(q&&[u.nome,u.cidade,u.razao_social,u.cnpj].join(' ').toLowerCase().indexOf(q)<0)return false;
    if(est.cUf&&u.uf!==est.cUf)return false;
    if(est.cSit==='pend')return l.pend>0; if(est.cSit==='prot')return l.prot>0; if(est.cSit==='ok')return l.pend===0&&l.prot===0;
    return true});
  if(est.cOrd==='pend')V.sort(function(a,b){return b.pend-a.pend||a.u.nome.localeCompare(b.u.nome)});
  else if(est.cOrd==='atu')V.sort(function(a,b){return String(b.atu).localeCompare(String(a.atu))});
  else V.sort(function(a,b){return a.u.nome.localeCompare(b.u.nome)});
  est.consVis=V;
  h+='<div class="cards">'+CONSULTA.map(function(k){var ok=0,pr=0;L.forEach(function(l){var s=l.cel[k[0]].s[2];if(s==='ok')ok++;else if(s==='prot')pr++});
    return '<div class="card" style="--c:var(--blue);cursor:default"><span class="ac">'+esc(k[1])+'</span><span class="nums"><span class="v">'+ok+'</span><span class="val">de '+L.length+' regulares</span></span><span class="det">'+pr+' em protocolo · '+(L.length-ok-pr)+' pendentes</span></div>'}).join('')+'</div>';
  h+='<div class="filtros"><label class="campo c-busca"><span>Buscar</span><input class="busca" id="doc-cbusca" type="search" placeholder="Unidade, cidade, razão social, CNPJ" value="'+esc(est.cBusca)+'"></label>'+
    (ufs.length>1?D.campo('UF','<select class="sel" id="doc-cuf">'+D.opt('','Todas',est.cUf)+ufs.map(function(u){return D.opt(u,u,est.cUf)}).join('')+'</select>'):'')+
    D.campo('Situação','<select class="sel" id="doc-csit">'+D.opt('','Todas',est.cSit)+D.opt('pend','Com pendência',est.cSit)+D.opt('prot','Com protocolo em andamento',est.cSit)+D.opt('ok','Tudo regular',est.cSit)+'</select>')+
    D.campo('Ordenar','<select class="sel" id="doc-cord">'+D.opt('','Por nome',est.cOrd)+D.opt('pend','Mais pendências primeiro',est.cOrd)+D.opt('atu','Atualizadas recentemente',est.cOrd)+'</select>')+
    '<span class="contagem">'+D.plural(V.length,'unidade','unidades')+'</span></div>';
  h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Unidade</th>'+CONSULTA.map(function(k){return '<th>'+esc(k[1])+'</th>'}).join('')+'<th>Atualizada em</th></tr></thead><tbody>'+
    V.map(function(l){return '<tr><td class="c1" title="'+esc(l.u.razao_social||'')+'"><b>'+esc(l.u.nome)+'</b><span class="fraco doc-sub">'+esc((l.u.cidade||'')+(l.u.uf?'/'+l.u.uf:''))+(l.u.cnpj?' · CNPJ '+esc(cnpj(l.u.cnpj)):'')+'</span></td>'+CONSULTA.map(function(k){var x=l.cel[k[0]],s=x.s,sub='';
      if(k[0]==='contrato_social')sub='';else if(s[2]==='prot')sub=x.i&&x.i.protocolo_data?'desde '+D.dt(x.i.protocolo_data):'';else if(x.i&&x.i.validade&&(s[2]==='ok'||s[2]==='venc'))sub='val. '+D.dt(x.i.validade);else if(s[2]==='ok')sub='sem vencimento';
      var ult=x.a.length?x.a[x.a.length-1]:null;
      return '<td class="cl">'+D.tag([s[0],s[1]])+((sub||ult)?'<span class="doc-sub">'+(sub?'<span class="fraco">'+esc(sub)+'</span>'+(ult?' · ':''):'')+(ult?'<button type="button" class="link" data-doc-arq="'+esc(ult.id)+'" title="'+esc(ult.nome)+(x.a.length>1?' (mais recente de '+x.a.length+' arquivos)':'')+'">Ver</button> · <button type="button" class="link" data-doc-baixar="'+esc(ult.id)+'">Baixar</button>':'')+'</span>':'')+'</td>'}).join('')+'<td class="cl num">'+(l.atu?D.dt(l.atu):'—')+'</td></tr>'}).join('')+(V.length?'':'<tr><td colspan="7" class="vazio">Nenhuma unidade com esse filtro.</td></tr>')+'</tbody></table></div>';
  return h;
}
function exportarCons(){
  var L=est.consVis||[], q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  var head=['Unidade','Cidade','UF','Razão social','CNPJ'].concat(CONSULTA.map(function(k){return k[1]}));
  var rows=L.map(function(l){return [l.u.nome,l.u.cidade,l.u.uf,l.u.razao_social,cnpj(l.u.cnpj)].concat(CONSULTA.map(function(k){var x=l.cel[k[0]];return x.s[0]+(x.i&&x.i.validade?' (val. '+D.dt(x.i.validade)+')':'')}))});
  var csv='﻿'+[head].concat(rows).map(function(r){return r.map(q).join(';')}).join('\r\n');
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='consulta_documentos_'+D.hoje()+'.csv';a.click();
}

// ---------- Ficha da unidade ----------
function cabecalho(u,R,P){
  var hoje=est.f.hoje, dp=u.prazo?dias(hoje,u.prazo):null, op=P.conferir;
  return '<dl class="kv kv3">'+D.kvi('Cidade',esc((u.cidade||'')+(u.uf?'/'+u.uf:'')))+D.kvi('CNPJ',esc(cnpj(u.cnpj)))+D.kvi('Responsável',esc(u.responsavel||'—'))+
    D.kvi('Prazo de envio',(u.prazo?D.dt(u.prazo)+(dp<0&&R.criticos.length+R.recusados.length?' <span class="nd">vencido há '+(-dp)+' dias</span>':''):'—')+(op?' <button type="button" class="link" data-doc-g="prazo">alterar</button>':''))+D.kvi('Enviado para análise',u.enviado_em?D.dtHora(u.enviado_em):'não')+
    (op?D.kvi('Último acesso',u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'nunca')+D.kvi('E-mail',esc(u.email||'—'))+D.kvi('WhatsApp',esc(u.whatsapp||'—')):'')+D.kvi('Telefone de contato',esc(u.telefone||'—')+((P.enviar||op)?' <button type="button" class="link" data-doc-g="telefone">alterar</button>':''))+D.kvi('Entregue e regular',doisPct(R))+'</dl>';
}
function linhaDoc(u,d,R,P,motivo){
  var it=R.by[d.key]||{}, s=R.sits[d.key], n=R.cnt[d.key]||0, op=P.conferir, venc=it.validade&&it.status==='enviado'?dias(est.f.hoje,it.validade):null, cf=R.conferir.indexOf(d)>=0;
  var st=cf?D.tag([op?'Para conferir':'Em análise','i'])+(s.rot!=='Enviado'?' <span class="fraco">'+esc(s.rot)+'</span>':''):D.tag([s.rot,s.c]), alvo=esc(u.id)+'/'+esc(d.key);
  var bt=op?'<button type="button" class="botao sec mini" data-doc-abrir="'+alvo+'">'+(cf?'Conferir':'Abrir')+'</button>'
    :P.enviar&&!d.interno?'<button type="button" class="botao '+(motivo?'':'sec ')+'mini" data-doc-abrir="'+alvo+'">'+(motivo?'Enviar':'Abrir')+'</button>':'<button type="button" class="botao sec mini" data-doc-abrir="'+alvo+'">'+(P.acrescentar?'Abrir':'Ver')+'</button>';
  return '<tr class="lp" data-doc-abrir="'+alvo+'" tabindex="0"><td class="c1">'+esc(d.titulo)+(atencao(it)&&op?' '+D.tag([aDecidir(it)?'DECIDIR':'ATENÇÃO','d']):'')+(!op&&est.f.avisos.some(function(a){return a.item_key===d.key})?' '+D.tag(['Aviso de Operações','a']):'')+'</td><td class="cl">'+st+'</td>'+
    (motivo!==undefined?'<td class="cl fraco">'+esc(motivo)+'</td>':'<td class="cl num"><span class="rot-m">Emissão: </span>'+(it.emissao?D.dt(it.emissao):'—')+'</td>')+
    '<td class="cl num"><span class="rot-m">Validade: </span>'+(it.validade?D.dt(it.validade)+(venc!==null&&venc<=60?' '+vencTag(venc):''):'—')+'</td><td class="cl r num"><span class="rot-m">Arquivos: </span>'+n+'</td><td class="cl r">'+bt+'</td></tr>';
}
function telaFicha(){
  var f=est.f, P=perm(), op=P.conferir;
  if(!f) return carregando('Documentos da unidade');
  var u=f.unidade, R=resumo(f.itens,f.arquivos,f.hoje);
  var ac=op?'<button type="button" class="botao sec" data-doc-msg="unidade" data-doc-mu="'+esc(u.id)+'" data-doc-mt="convite">Convite</button> <button type="button" class="botao" data-doc-msg="unidade" data-doc-mu="'+esc(u.id)+'" data-doc-mt="cobranca">Cobrar pendências</button> <button type="button" class="botao sec" data-doc-zip="ficha">Baixar todos (ZIP)</button>':'<button type="button" class="botao sec" data-doc-zip="ficha">Baixar todos (ZIP)</button>';
  var h=D.titulo(u.nome,ac,'Documentos regulatórios'+(op?' · dados cadastrais em Cadastros › Unidades':''));
  h+=D.secao('doc-cab','Unidade','','',cabecalho(u,R,P));
  if(window.DOC_CERT)h+=DOC_CERT.ficha(u,P,f.hoje);
  var lista=[];
  ITENS.forEach(function(d){var it=R.by[d.key]||{}, s=R.sits[d.key];if(d.interno)return;
    var v=R.vencidos.concat(R.vencendo).filter(function(x){return x.d===d})[0];
    if(op&&(R.conferir.indexOf(d)>=0||atencao(it))) lista.push([d,atencao(it)?(aDecidir(it)?'Você precisa decidir: veja a observação':'Observação com ATENÇÃO: decidir'):'Conferir o que a unidade enviou',atencao(it)?0:1]);
    else if(s.cod==='recusado'||s.cod==='incompleto') lista.push([d,obsRev(it.revisao_obs)||'Envie de novo.',3]);
    else if(v&&v.dias<0) lista.push([d,'Venceu em '+D.dt(v.data)+'. Envie o documento renovado.',2]);
    else if(!s.res&&d.obrig) lista.push([d,'Obrigatório, ainda não enviado.',4]);
    else if(v&&v.dias<=30) lista.push([d,'Vence em '+D.dt(v.data)+'. Envie a renovação antes do vencimento.',5]);
  });
  // ordem: ATENÇÃO, para conferir, vencidos, não aceitos/incompletos, obrigatórios pendentes, vencem em 30 dias
  lista.sort(function(a,b){return a[2]-b[2]});
  var tit=op?'Precisa de ação':P.enviar?'O que falta fazer':'Pendências';
  h+='<section class="sec doc-acao" id="doc-falta"><div class="sh"><h2>'+tit+'</h2><span class="q">'+D.plural(lista.length,'documento','documentos')+'</span></div>'+(lista.length?'<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Documento</th><th>Situação</th><th>O que fazer</th><th>Validade</th><th class="r">Arquivos</th><th></th></tr></thead><tbody>'+lista.map(function(x){return linhaDoc(u,x[0],R,P,x[1])}).join('')+'</tbody></table></div>':'<p class="vazio">Nada pendente.</p>')+'</section>';
  CAT.forEach(function(c){
    var ks=c[1], res=ks.filter(function(k){return R.sits[k].res}).length, cf=ks.filter(function(k){return R.conferir.indexOf(ITEM[k])>=0}).length, vc=R.vencidos.filter(function(v){return ks.indexOf(v.d.key)>=0}).length;
    h+='<details class="sec doc-cat"><summary class="sh"><h2>'+esc(c[0])+'</h2><span class="q">'+res+' de '+ks.length+' resolvidos'+(cf?' · '+cf+(op?' para conferir':' em análise'):'')+(vc?' · '+vc+(vc>1?' vencidos':' vencido'):'')+'</span></summary>'+
      '<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Documento</th><th>Situação</th><th>Emissão</th><th>Validade</th><th class="r">Arquivos</th><th></th></tr></thead><tbody>'+ks.map(function(k){return linhaDoc(u,ITEM[k],R,P)}).join('')+'</tbody></table></div></details>';
  });
  if(op) h+='<details class="sec doc-cat"><summary class="sh"><h2>Histórico</h2><span class="q">'+D.plural(f.historico.length,'registro','registros')+'</span></summary>'+(f.historico.length?'<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>O quê</th><th>Quando</th><th>Quem</th><th>Detalhe</th></tr></thead><tbody>'+f.historico.map(function(x){return '<tr><td class="c1"><b>'+esc(x.acao)+'</b></td><td class="c2 num">'+D.dtHora(x.created_at)+'</td><td class="cl">'+esc(x.autor)+'</td><td class="cl">'+esc(x.detalhe||'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="vazio">Sem registros.</p>')+'</details>';
  if(P.enviar&&!op) h+='<div class="doc-pe"><span class="fraco">'+(u.enviado_em?'Último envio para análise: '+D.dtHora(u.enviado_em)+'.':'Ainda não enviado para análise.')+' Envie quando terminar de anexar.</span><button type="button" class="botao" data-doc-g="unidade_enviar">'+(u.enviado_em?'Enviar atualização':'Enviar para análise')+'</button></div>';
  return h;
}
// documento aberto pela ficha: Operações decide; a unidade envia; quem só vê, vê
function telaItem(){
  var f=est.f, P=perm(); if(!f) return carregando('Documento');
  var u=f.unidade, d=ITEM[est.item]; if(!d) return '<p class="vazio">Documento não encontrado.</p>';
  var it=f.itens.filter(function(i){return i.item_key===d.key})[0]||{}, arqs=f.arquivos.filter(function(a){return a.item_key===d.key}), av=f.avisos.filter(function(a){return a.item_key===d.key});
  var h=D.titulo(d.titulo,'<button type="button" class="botao sec" data-doc-u="'+esc(u.id)+'">Voltar à unidade</button>',esc(u.nome)+' · '+esc(CAT_DE[d.key])+' · '+(d.interno?'anexado pelo Departamento de Operações':(d.obrig?'Obrigatório':'Se disponível')+(d.protocolo?' · aceita protocolo':'')));
  if(P.conferir) return h+decisao(u,d,it,arqs,av,false);
  var s=situacao(d,it,arqs.length), c='<div class="cp doc-envio"><p class="nota">'+esc(d.ajuda||'')+'</p><div>'+D.tag([s.rot,s.c])+'</div>';
  if(it.revisao==='recusado') c+='<div class="doc-recusa"><b>'+(ehIncompleto(it)?'Incompleto – falta complementar':'Não aceito pelo Departamento de Operações')+'</b><p>'+esc(obsRev(it.revisao_obs))+'</p></div>';
  av.forEach(function(a){c+='<div class="doc-avisos"><b>Aviso de Operações</b> · '+D.dtHora(a.created_at)+'<p>'+esc(a.texto)+'</p></div>'});
  if(arqs.length) c+='<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Já enviado</th><th></th><th></th></tr></thead><tbody>'+arqs.map(function(a){return '<tr><td class="c1">'+esc(a.nome)+'</td><td class="cl num fraco">'+tam(a.tamanho)+' · '+D.dt(a.created_at)+'</td><td class="cl r"><button type="button" class="botao sec mini" data-doc-arq="'+esc(a.id)+'">Ver</button> <button type="button" class="botao sec mini" data-doc-baixar="'+esc(a.id)+'">Baixar</button></td></tr>'}).join('')+'</tbody></table></div><p class="nota">Arquivo enviado não pode ser excluído. Se estiver errado ou desatualizado, envie a versão correta.</p>';
  if(P.enviar&&!d.interno){
    // mesmas opções e campos do site atual (index.html: opcoes, renderCard); a opção escolhida fica em est.op até salvar
    if(!est.op||est.op.k!==u.id+d.key) est.op={k:u.id+d.key,v:it.status==='protocolo'?'protocolo':it.status==='nao_possui'?'nao_possui':'enviado'};
    var op=est.op.v;
    if(d.tipo==='info') c+=D.campoD('Texto','<textarea class="ent" rows="5" id="doc-u-texto" placeholder="Escreva aqui…">'+esc(it.texto||'')+'</textarea>');
    else {
      var ops=[['enviado','Anexar documento'],['protocolo','Tenho apenas o protocolo'],['nao_possui',d.obrig?'Não possuo':'Não disponível']].filter(function(o){return o[0]!=='protocolo'||d.protocolo});
      c+='<div class="doc-opts">'+ops.map(function(o){return '<label class="'+(o[0]===op?'on':'')+'"><input type="radio" name="doc-op" value="'+o[0]+'"'+(o[0]===op?' checked':'')+'> '+o[1]+'</label>'}).join('')+'</div>';
      if(op==='enviado') c+='<div class="doc-g2">'+D.campoD('Data de emissão','<input class="ent" type="date" id="doc-u-em" value="'+esc(it.emissao||'')+'">')+(d.validade?D.campoD(d.validade+' (se houver)','<input class="ent" type="date" id="doc-u-va" value="'+esc(it.validade||'')+'">'):'')+'</div>';
      if(op==='protocolo') c+='<div class="doc-g2">'+D.campoD('Número do protocolo','<input class="ent" id="doc-u-pn" maxlength="200" value="'+esc(it.protocolo_num||'')+'">')+D.campoD('Data do protocolo','<input class="ent" type="date" id="doc-u-pd" value="'+esc(it.protocolo_data||'')+'">')+'</div>';
      if(op==='nao_possui') c+=D.campoD(d.obrig?'Justificativa (por que não possui e qual a providência)':'Observação (opcional)','<textarea class="ent" rows="3" id="doc-u-just" placeholder="'+(d.key==='contrato'?'Ex.: imóvel próprio; contrato em renovação com a imobiliária…':'Ex.: solicitado ao proprietário em 01/10, aguardando…')+'">'+esc(it.justificativa||'')+'</textarea>');
      if(op!=='nao_possui') c+='<label class="doc-drop" data-doc-solta="un">'+(op==='protocolo'?'Arraste o comprovante do protocolo para cá ou clique para escolher (recomendado)':'Arraste os arquivos para cá ou clique para escolher (PDF, foto ou imagem, até 25 MB cada)')+'<input type="file" id="doc-u-arq" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.doc,.docx,application/pdf,image/*"></label>';
    }
    c+='<div class="doc-acoes"><button type="button" class="botao" data-doc-g="unidade_salvar">Salvar</button><button type="button" class="botao sec" data-doc-u="'+esc(u.id)+'">Voltar</button></div>';
  } else if(P.acrescentar&&d.tipo!=='info'){
    c+='<h3 class="doc-h3">Acrescentar arquivo</h3><label class="doc-drop" data-doc-solta="fiscal">Arraste os arquivos para cá ou clique para escolher (até 50 MB cada)<input type="file" id="doc-f-arq" multiple hidden></label>'+
      '<p class="nota">O arquivo entra com “FISCAL - ” no nome, junto dos que já existem. Nada é substituído nem apagado, e o Departamento de Operações é avisado para analisar.</p><div class="doc-acoes"><button type="button" class="botao sec" data-doc-u="'+esc(u.id)+'">Voltar</button></div>';
  } else if(d.tipo==='info') c+=it.texto?'<p class="doc-texto">'+esc(it.texto)+'</p>':'<p class="fraco">Não informado.</p>';
  return h+'<section class="sec">'+c+'</div></section>';
}
async function abrirFicha(id,item,doEndereco){
  D.estado.tela=item?'doc-item':'doc-ficha'; D.estado.menu='doc-painel'; est.item=item||'';
  if(est.fid!==id){est.f=null;est.fid=id}
  if(!doEndereco) D.navega('#doc/'+id+(item?'/'+item:''));
  D.marcaMenu(); render(); window.scrollTo(0,0);
  try{var r=await api('ficha',{unidade_id:id});if(est.fid!==id)return;est.f=r;render()}
  catch(x){$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}

// ---------- mensagens: os mesmos textos do site atual (admin.html: msgGeral, msgConvite, msgCobranca, dlgCobrancaGeral) ----------
// Desde a troca (etapa 5), o link das mensagens é o do sistema de operações.
var LINK_ENVIO='https://pedidos-novo-drhair.netlify.app/';
var ASSIN='Atenciosamente,\nDepartamento de Operações – Dr. Hair';
// o mesmo texto está no banco (cobrancas_texto_acesso), para as cobranças preparadas pelo sistema
var PRIMEIRO='Primeiro acesso: clique em “Escolha a sua senha”, use a senha temporária que o Departamento de Operações passou para você e peça a liberação. Se ainda não recebeu a senha temporária, responda a esta mensagem.';
function acessoTxt(){return LINK_ENVIO+'\n(Entre com o seu e-mail e senha. '+PRIMEIRO+')'}
function saud(u){return 'Prezado(a)'+(u.responsavel?' '+u.responsavel.split(' ')[0]:'')+','}
function msgConvite(u){return saud(u)+'\n\nPara atualizar a documentação da unidade '+u.nome+' e realizar a análise da viabilidade de utilização do imóvel na área da Saúde, solicito o envio dos documentos pelo sistema abaixo:\n\n'+acessoTxt()+
  '\n\nNo link estão os itens solicitados: contrato de locação vigente e aditivos; Alvará de Funcionamento; Alvará/Licença Sanitária; AVCB/CLCB; IPTU atualizado; termo de fornecimento de mesclas assinado com o laboratório Centro Paulista; planta/layout e Habite-se (se disponíveis); além das pendências ou restrições do imóvel e das providências necessárias. Quando não houver o documento, basta informar o protocolo ou justificar.\n\nPeço, por gentileza, que o envio seja realizado até '+D.dt(u.prazo)+'.\n\n'+ASSIN}
function msgCobranca(u,R,hoje){
  var L=[];
  R.recusados.forEach(function(d){var it=R.by[d.key];L.push('• '+d.titulo+' – '+(ehIncompleto(it)?'INCOMPLETO':'NÃO ACEITO')+(it&&it.revisao_obs?': '+obsRev(it.revisao_obs):''))});
  R.criticos.forEach(function(d){L.push('• '+d.titulo+' – '+R.sits[d.key].rot.toLowerCase())});
  R.vencidos.forEach(function(v){L.push('• '+v.d.titulo+' – documento vencido em '+D.dt(v.data))});
  var opc=R.opcionais.map(function(d){return d.titulo});
  if(!L.length&&!opc.length) return saud(u)+'\n\nA documentação da unidade '+u.nome+' está completa. Obrigado pelo envio!\n\n'+ASSIN;
  var dp=u.prazo?dias(hoje,u.prazo):0;
  return saud(u)+'\n\nConstam pendências na documentação da unidade '+u.nome+(dp<0?' (prazo encerrado em '+D.dt(u.prazo)+')':' (prazo: '+D.dt(u.prazo)+')')+':\n\n'+(L.join('\n')||'• Nenhum item obrigatório pendente.')+(opc.length?'\n\nSe disponíveis, envie também: '+opc.join('; ')+'.':'')+'\n\nPara completar, acesse:\n'+acessoTxt()+'\n\n'+ASSIN}
function msgRenovar(u,lista){return saud(u)+'\n\n'+(lista.length>1?'Os documentos abaixo da unidade '+u.nome+' venceram ou vão vencer':'O documento abaixo da unidade '+u.nome+' venceu ou vai vencer')+':\n\n'+
  lista.map(function(v){return '• '+v.d.titulo+' – '+(v.dias<0?'vencido em ':'vence em ')+D.dt(v.data)}).join('\n')+'\n\nPor favor, envie a versão renovada pelo sistema:\n'+acessoTxt()+'\n\n'+ASSIN}
function msgGeral(prazo){return 'Prezados,\n\nTendo em vista a necessidade de coleta de documentos para atualização da regularidade das unidades, bem como para envio à contabilidade para apuração dos tributos retidos, e considerando ainda a alteração das empresas para obtenção dos benefícios aplicáveis à área da Saúde, solicito o envio dos documentos a seguir até '+D.dt(prazo||'2026-10-15')+'.\n\nCOMO ENVIAR\n\nOs documentos devem ser enviados, preferencialmente, por e-mail para operacoesdrhair@gmail.com, informando no assunto o nome da unidade (ex.: "Documentação – Unidade Batel"). Quando não houver algum documento, informe no próprio e-mail o número e a data do protocolo ou o motivo e a providência em andamento.\n\nSe preferir, também é possível enviar pelo sistema:\n1. Acesse: '+LINK_ENVIO+'\n2. Entre com o seu e-mail e senha. '+PRIMEIRO+' Você verá as unidades liberadas para o seu e-mail.\n3. Em cada item, escolha uma opção:\n   • Anexar documento – envie o arquivo (PDF ou foto legível);\n   • Tenho apenas o protocolo – informe número e data (e anexe o comprovante, se tiver);\n   • Não possuo – explique o motivo e a providência em andamento.\n4. Preencha os campos de pendências/restrições do imóvel e de providências necessárias.\n5. Ao final, clique em "Enviar para análise".\n\nTudo é salvo automaticamente e é possível voltar ao sistema quantas vezes for necessário. O cartão CNPJ e o contrato social da unidade já constam no sistema e não precisam ser enviados.\n\nDOCUMENTOS SOLICITADOS\n\n'+
  ['Contrato de locação vigente e eventuais aditivos','Seguro do imóvel (apólice vigente)','Alvará de Funcionamento ou protocolo','Inscrição municipal (cadastro mobiliário/CCM) ou protocolo','Alvará/Licença Sanitária ou protocolo','Ficha do CNES ou protocolo','AVCB, CLCB ou protocolo','IPTU atualizado','Termo de fornecimento de mesclas assinado com o laboratório Centro Paulista','CRT – Certificado de Responsabilidade Técnica (conselho de classe)','Carteira profissional do responsável técnico (CRBM ou outro conselho) – frente e verso','PGR – Programa de Gerenciamento de Riscos','PCMSO – Programa de Controle Médico de Saúde Ocupacional','PGRSS – Plano de Gerenciamento de Resíduos de Serviços de Saúde','Contrato de coleta de resíduos de saúde (com licença ambiental/sanitária e CNPJ da empresa coletora)','Licença ambiental ou dispensa, se a Prefeitura exigir','Dedetização/controle de pragas: contrato com a empresa, último certificado e licença/responsável técnico da empresa',"Limpeza da caixa d'água: contrato com a empresa, último certificado e licença/responsável técnico da empresa",'Planta ou layout atualizado da unidade, se disponível','Habite-se ou documento equivalente, se disponível','Notas fiscais de compra dos equipamentos (laser, LED, capacete, tricoscópio etc.) em nome da unidade','Manutenção preventiva e calibração dos equipamentos (último relatório/certificado)','PMOC do ar-condicionado, com ART e registro da última manutenção','Contrato de prestação de serviços de limpeza, se a limpeza for terceirizada','Consulta de viabilidade / uso do solo emitida pela prefeitura para o endereço da unidade, para as atividades de saúde','Certidão de matrícula atualizada do imóvel (Registro de Imóveis), se houver','Informações sobre eventuais pendências ou restrições do imóvel'].map(function(x){return '• '+x+';'}).join('\n')+'\n• Providências necessárias e documentos pendentes.\n\nEm caso de dúvida, fico à disposição.\n\n'+ASSIN}
function msgCobGeral(L){
  var pend=L.filter(function(l){return l.R.criticos.length+l.R.recusados.length});
  return 'Pendências de documentação dos imóveis – posição em '+D.dt(D.hoje())+'\n\n'+(pend.length?pend.map(function(l){var u=l.u,R=l.R;return u.nome+' ('+[u.cidade,u.uf].filter(Boolean).join('/')+') – '+R.pct+'%\n   Falta: '+R.recusados.map(function(d){return d.curto+(ehIncompleto(R.by[d.key])?' (incompleto)':' (não aceito)')}).concat(R.criticos.map(function(d){return d.curto})).join(', ')}).join('\n\n'):'Nenhuma unidade com pendência obrigatória.')}
// janela com o texto pronto: Copiar, WhatsApp e E-mail (o sistema não envia nada sozinho)
var MSG=null;
function janelaMsg(t){MSG=t;
  D.abrirDlg(t.titulo,'<div class="dlg-corpo">'+(t.nota?'<p class="nota">'+esc(t.nota)+'</p>':'')+(t.tipos?'<div class="doc-opts">'+t.tipos.map(function(x){return '<label class="'+(x[0]===t.tipo?'on':'')+'"><input type="radio" name="doc-mtipo" value="'+x[0]+'"'+(x[0]===t.tipo?' checked':'')+'> '+x[1]+'</label>'}).join('')+'</div>':'')+
    '<textarea class="ent txt-cob" id="doc-mtx" rows="14"></textarea><p class="nota" id="doc-mdica"></p></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button>'+(t.semEnvio?'':'<a class="botao sec" id="doc-mwa" target="_blank" rel="noopener">WhatsApp</a><a class="botao sec" id="doc-mem">E-mail</a>')+'<button type="button" class="botao" id="doc-mcp">Copiar texto</button></div>');
  pintaMsg();
}
function pintaMsg(){var t=MSG,x=$('#doc-mtx');if(!x)return;x.value=t.texto(t.tipo);D.ajustaTextos?D.ajustaTextos():0;linksMsg()}
function linksMsg(){var t=MSG,x=$('#doc-mtx');if(!x||t.semEnvio)return;var tx=x.value,w=String(t.whats||'').replace(/\D/g,'');if(w&&w.length<=11)w='55'+w;
  $('#doc-mwa').href='https://wa.me/'+w+'?text='+encodeURIComponent(tx);
  $('#doc-mem').href='mailto:'+(t.bcc?'?bcc='+encodeURIComponent(t.bcc)+'&':encodeURIComponent(t.email||'')+'?')+'subject='+encodeURIComponent(t.assunto(t.tipo))+'&body='+encodeURIComponent(tx);
  var d=$('#doc-mdica');if(d)d.textContent=t.bcc!==undefined?'':[!t.whats&&'Sem WhatsApp cadastrado (o WhatsApp abre para escolher o contato).',!t.email&&'Sem e-mail cadastrado.'].filter(Boolean).join(' ')}
async function copiarMsg(bt){var x=$('#doc-mtx'),ok=false;try{await navigator.clipboard.writeText(x.value);ok=true}catch(e){try{x.focus();x.select();ok=document.execCommand('copy')}catch(e2){}}bt.textContent=ok?'Copiado':'Selecione e copie (Ctrl+C)';setTimeout(function(){if(bt.isConnected)bt.textContent='Copiar texto'},2500)}
async function abrirMsg(b){
  var q=b.dataset.docMsg;
  if(q==='geral'){var un=est.p.unidades.filter(function(u){return !u.teste});
    janelaMsg({titulo:'Mensagem geral para as unidades',nota:'Um único link para todos. Cada pessoa entra com o próprio e-mail e senha.',texto:function(){return msgGeral(un[0]&&un[0].prazo)},bcc:Array.from(new Set(un.map(function(u){return u.email}).filter(Boolean))).join(','),assunto:function(){return 'Documentação das unidades – análise de viabilidade dos imóveis'}});return}
  if(q==='cobgeral'){var L=linhas()||[];var n=L.filter(function(l){return l.R.criticos.length+l.R.recusados.length}).length;
    janelaMsg({titulo:'Resumo geral de pendências',nota:D.plural(n,'unidade','unidades')+' com pendência obrigatória. Use para repassar à diretoria ou ao grupo dos sócios.',texto:function(){return msgCobGeral(L)},semEnvio:true});return}
  // de uma unidade: dados de contato e documentos vêm da ficha
  var id=b.dataset.docMu, f=(est.f&&est.f.unidade.id===id)?est.f:null;
  if(!f){try{f=await api('ficha',{unidade_id:id})}catch(x){D.avisar(x.message);return}}
  var u=f.unidade, R=resumo(f.itens,f.arquivos,f.hoje);
  if(q==='renovar'){
    var marc=b.dataset.docMk?[b.dataset.docMk]:[].map.call(document.querySelectorAll('.doc-vm:checked'),function(c){return c})
      .filter(function(c){return c.dataset.u===id}).map(function(c){return c.dataset.k});
    var lista=R.vencidos.concat(R.vencendo).filter(function(v){return marc.indexOf(v.d.key)>=0});
    if(!lista.length){D.avisar('Marque os documentos.');return}
    janelaMsg({titulo:'Cobrar renovação · '+u.nome,texto:function(){return msgRenovar(u,lista)},whats:u.whatsapp,email:u.email,assunto:function(){return 'Renovação de documento – unidade '+u.nome}});return}
  janelaMsg({titulo:'Mensagem · '+u.nome,tipos:[['convite','Convite (1º envio)'],['cobranca','Cobrança de pendências']],tipo:b.dataset.docMt||(R.pct===0&&!u.ultimo_acesso?'convite':'cobranca'),
    texto:function(t){return t==='convite'?msgConvite(u):msgCobranca(u,R,f.hoje)},whats:u.whatsapp,email:u.email,
    assunto:function(t){return t==='convite'?'Documentação da unidade '+u.nome+' – envio até '+D.dt(u.prazo):'Pendências na documentação – unidade '+u.nome}});
}

// nome padronizado do arquivo enviado pela unidade (igual ao site atual, core.js nomePadrao)
var SIGLA={contrato:'CONTRATO LOCACAO',alvara_func:'ALVARA FUNC',inscricao_municipal:'INSCRICAO MUNICIPAL',licenca_sanitaria:'LIC SANITARIA',avcb:'AVCB-CLCB',iptu:'IPTU',termo_mesclas:'TERMO MESCLAS',crt:'CRT',carteira_crbm:'CARTEIRA RT',pgr:'PGR',pcmso:'PCMSO',pgrss:'PGRSS',coleta_residuos:'COLETA RESIDUOS',dedetizacao:'DEDETIZACAO',caixa_dagua:'LIMPEZA CX AGUA',equipamentos:'NF EQUIPAMENTO',limpeza:'CONTRATO LIMPEZA',seguro_imovel:'SEGURO IMOVEL',cnes:'CNES',licenca_ambiental:'LIC AMBIENTAL',manut_equip:'MANUTENCAO EQUIP',pmoc:'PMOC',planta:'PLANTA LAYOUT',viabilidade:'VIABILIDADE',certidao_imovel:'MATRICULA IMOVEL',outros:'OUTROS',habite_se:'HABITE-SE',cartao_cnpj:'CARTAO CNPJ',contrato_social:'CONTRATO SOCIAL'};
function semAcento(x){return String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[\\/:*?"<>|]+/g,'-').trim()}
function dCurta(iso){return iso?iso.slice(8,10)+'-'+iso.slice(5,7)+'-'+iso.slice(2,4):''}
function nomePadrao(k,un,em,va,orig,seq){var ext=(String(orig||'').match(/\.[a-z0-9]{2,5}$/i)||['.pdf'])[0].toLowerCase(),p=[(SIGLA[k]||semAcento(k))+(seq?' '+seq:''),semAcento(un)];if(em)p.push('EM '+dCurta(em));if(va)p.push('VAL '+dCurta(va));return p.join(' - ')+ext}

// leitura das datas do PDF ao anexar (igual ao site atual, core.js extrairDatas/lerDatasPdf); usa o leitor de PDF que o sistema já tem (leitor.js, pdf.js 3.11.174)
var MESES={janeiro:1,fevereiro:2,marco:3,'março':3,abril:4,maio:5,junho:6,julho:7,agosto:8,setembro:9,outubro:10,novembro:11,dezembro:12};
var DT='(\\d{1,2})[\\/.\\-](\\d{1,2})[\\/.\\-](\\d{4})|(\\d{1,2})\\s+de\\s+([a-zçã]+)\\s+de\\s+(\\d{4})';
function isoDe(m){var d,mo,y;if(m[1]){d=+m[1];mo=+m[2];y=+m[3]}else{d=+m[4];mo=MESES[(m[5]||'').toLowerCase()];y=+m[6]}
  if(!d||!mo||!y||d>31||mo>12||y<1990||y>2100)return null;return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0')}
function extrairDatas(texto){var t=texto.replace(/\s+/g,' ');
  var achar=function(rot){var m=t.match(new RegExp(rot+'[^0-9]{0,40}?(?:'+DT+')','i'));return m?isoDe(m):null};
  var venc=achar('(?:v[áa]lid[ao]?\\s*(?:at[ée])?|validade|vencimento|v[áa]lida at[ée]|data (?:de )?t[ée]rmino|t[ée]rmino)');
  var emis=achar('(?:emiss[ãa]o|emitid[oa]|expedi[çc][ãa]o|expedid[oa]|data (?:de )?in[íi]cio|in[íi]cio|elabora[çc][ãa]o)');
  if(!emis){var m=t.match(/[A-ZÁ-Ú][A-Za-zÁ-úçã ]{2,30},\s*(\d{1,2})\s+de\s+([a-zçã]+)\s+de\s+(\d{4})/i);if(m)emis=isoDe([null,null,null,null,m[1],m[2],m[3]])}
  return {emissao:emis,validade:venc&&venc!==emis?venc:null}}
async function lerDatasPdf(f){
  try{if(!/pdf$/i.test(f.type)&&!/\.pdf$/i.test(f.name))return null;if(!D.leitor||!D.leitor.texto)return null;
    var txt=await D.leitor.texto(await f.arrayBuffer());if(String(txt).trim().length<20)return null; // PDF escaneado (imagem): sem texto
    var r=extrairDatas(txt);return r.emissao||r.validade?r:null}catch(x){return null}}

// ---------- Baixar (ZIP): igual ao site atual (admin.html baixarZip): uma pasta por unidade e uma por documento, nomes padronizados,
// lista das falhas dentro do ZIP. Monta no próprio navegador; nada é gravado. Biblioteca: vendor/jszip (JSZip 3.10.1, MIT). ----------
var zipLib=null;
function carregaZip(){if(window.JSZip)return Promise.resolve(window.JSZip);if(!zipLib)zipLib=new Promise(function(ok,no){var sc=document.createElement('script');sc.src='vendor/jszip/jszip.min.js';sc.onload=function(){ok(window.JSZip)};sc.onerror=function(){zipLib=null;no(new Error('Não foi possível carregar o compactador. Recarregue a página.'))};document.head.appendChild(sc)});return zipLib}
function limpaNome(x){return String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\\/:*?"<>|]+/g,'-').trim().slice(0,90)}
async function baixarZip(unidades,itens,arquivos,nomeZip){
  var lista=[];unidades.forEach(function(u){arquivos.filter(function(a){return (a.unidade_id||u.id)===u.id}).forEach(function(f){lista.push({u:u,f:f})})});
  if(!lista.length){D.avisar('Nenhum documento enviado nessas unidades ainda.');return}
  var JSZip;try{JSZip=await carregaZip()}catch(x){D.avisar(x.message);return}
  D.abrirDlg('Preparando o ZIP','<div class="dlg-corpo"><p id="doc-zst">0 de '+lista.length+' arquivos…</p><div class="doc-zbar"><i id="doc-zb"></i></div><p class="nota">Os arquivos são juntados aqui no seu navegador. Pode levar alguns minutos.</p></div>');
  var zip=new JSZip(),feitos=0,falhas=[],usados={},fila=lista.slice();
  var trab=async function(){while(fila.length){var x=fila.shift(),u=x.u,f=x.f;
    try{var r=await api('arquivo',{arquivo_id:f.id});var resp=await fetch(r.url);if(!resp.ok)throw new Error();var blob=await resp.blob();
      var idx=ITENS.findIndex(function(d){return d.key===f.item_key}),def=ITEM[f.item_key];
      var pasta=limpaNome(u.nome)+' - '+(u.uf||'')+'/'+String(idx+1).padStart(2,'0')+' '+limpaNome(def?def.curto:f.item_key);
      var itz=itens.filter(function(i){return (i.unidade_id||u.id)===u.id&&i.item_key===f.item_key})[0]||{};
      var irmaos=arquivos.filter(function(a){return (a.unidade_id||u.id)===u.id&&a.item_key===f.item_key}),seq=irmaos.length>1?irmaos.indexOf(f)+1:0;
      var base=(def&&def.interno)||/^[A-Z0-9 -]+ - [A-Z]/.test(f.nome)?f.nome:nomePadrao(f.item_key,u.nome,itz.emissao,def&&def.validade?itz.validade:'',f.nome,seq);
      var nome=pasta+'/'+limpaNome(base),n=2;while(usados[nome])nome=pasta+'/('+(n++)+') '+limpaNome(f.nome);usados[nome]=1;
      zip.file(nome,blob)}catch(e){falhas.push(u.nome+': '+f.nome)}
    feitos++;var st=$('#doc-zst');if(st)st.textContent=feitos+' de '+lista.length+' arquivos…';var zb=$('#doc-zb');if(zb)zb.style.width=Math.round(feitos/lista.length*100)+'%'}};
  await Promise.all([1,2,3,4].map(trab));
  if(falhas.length)zip.file('_FALHAS_NO_DOWNLOAD.txt',falhas.join('\r\n'));
  var st=$('#doc-zst');if(st)st.textContent='Compactando…';
  var out=await zip.generateAsync({type:'blob'}),a=document.createElement('a');a.href=URL.createObjectURL(out);a.download=limpaNome(nomeZip)+'_'+D.hoje()+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},5000);
  D.fecharDlg();D.avisar(falhas.length?'ZIP gerado ('+falhas.length+' arquivo(s) falharam: veja a lista dentro do ZIP).':'ZIP gerado.');
}

// ---------- gravações ----------
function ctx(){var e=$('[data-doc-ctx]'); if(!e) return est.f?{u:est.f.unidade.id}:{}; var p=e.dataset.docCtx.split('|'); return {u:p[0],k:p[1],fila:!!p[2]}}
function val(id){var e=$('#'+id);return e?e.value.trim():''}
async function aposGravar(fila){
  if(D.estado.tela==='doc-conferencia'){est.p=null;await carregaPainel();window.scrollTo(0,0);return}
  est.p=null; if(est.fid){try{var r=await api('ficha',{unidade_id:est.fid});est.f=r;render()}catch(x){D.avisar(x.message)}}
}
async function grava(acao,dados,bt){
  var t=bt&&bt.textContent; if(bt){bt.disabled=true;bt.textContent='Gravando…'}
  try{var r=await api(acao,dados);D.avisar(r.mensagem||'Gravado.');await aposGravar();return true}
  catch(x){D.avisar(x.message);if(bt&&bt.isConnected){bt.disabled=false;bt.textContent=t}return false}
}
function dlgGrava(form,acao,dados,okTxt){
  var bt=$('#'+form+' button[type=submit]'),t=bt.textContent;bt.disabled=true;bt.textContent='Gravando…';
  api(acao,dados).then(function(r){D.fecharDlg();D.avisar(r.mensagem||okTxt);aposGravar()}).catch(function(x){bt.disabled=false;bt.textContent=t;D.erroDlg(x)});
}
var JUST='<textarea class="ent" id="doc-just" maxlength="500" placeholder="Por que esta correção? Vai para o histórico da unidade."></textarea>';
function gravaClique(b){
  var g=b.dataset.docG, c=ctx();
  if(g==='revisar'){var rv=b.dataset.docRev,m=val('doc-msg');
    if((rv==='incompleto'||rv==='recusado')&&!m){D.avisar(rv==='incompleto'?'Escreva na Mensagem à unidade o que falta.':'Escreva na Mensagem à unidade o motivo.');var e=$('#doc-msg');if(e)e.focus();return}
    grava('revisar',{unidade_id:c.u,item_key:c.k,revisao:rv,mensagem:m},b);return}
  if(g==='aviso_enviar'){var t=val('doc-msg');if(!t){D.avisar('Escreva o aviso na Mensagem à unidade.');return}grava('aviso_enviar',{unidade_id:c.u,item_key:c.k,texto:t},b);return}
  if(g==='aviso_remover'){grava('aviso_remover',{aviso_id:b.dataset.docAvid},b);return}
  if(g==='salvar_datas'){grava('salvar_datas',{unidade_id:c.u,item_key:c.k,emissao:val('doc-em'),validade:val('doc-va')},b);return}
  if(g==='salvar_obs'){grava('salvar_obs',{unidade_id:c.u,item_key:c.k,obs:val('doc-obsi')},b);return}
  if(g==='anexar'){var f=$('#doc-anexo');if(f)f.click();return}
  if(g==='unidade_salvar'){var it2=(est.f.itens.filter(function(i){return i.item_key===est.item})[0])||{},dd=ITEM[est.item],op=est.op?est.op.v:'enviado';
    var dados={unidade_id:est.fid,item_key:est.item,status:dd.tipo==='info'?(val('doc-u-texto')?'enviado':'pendente'):op,texto:dd.tipo==='info'?val('doc-u-texto'):(it2.texto||''),
      emissao:op==='enviado'?val('doc-u-em'):(it2.emissao||''),validade:op==='enviado'?val('doc-u-va'):(it2.validade||''),protocolo_num:op==='protocolo'?val('doc-u-pn'):'',protocolo_data:op==='protocolo'?val('doc-u-pd'):'',justificativa:op==='nao_possui'?val('doc-u-just'):''};
    if(op==='protocolo'&&(!dados.protocolo_num||!dados.protocolo_data)){D.avisar('Informe o número e a data do protocolo.');return}
    if(op==='nao_possui'&&dd.obrig&&dados.justificativa.length<10){D.avisar('Escreva a justificativa (pelo menos 10 letras): por que não possui e qual a providência.');return}
    grava('unidade_salvar',dados,b);return}
  if(g==='unidade_enviar'){grava('unidade_enviar',{unidade_id:est.fid},b);return}
  if(g==='renomear'){var a=arqPorId(b.dataset.docArqid);if(!a)return;
    D.abrirDlg('Renomear arquivo','<form id="f-doc-ren" novalidate><div class="dlg-corpo">'+D.campoD('Novo nome','<input class="ent" id="doc-ren" maxlength="200" value="'+esc(a.nome)+'">')+D.campoD('Justificativa',JUST)+D.rodapeDlg('Renomear'));return}
  if(g==='mover'){var a2=arqPorId(b.dataset.docArqid);if(!a2)return;
    D.abrirDlg('Mover arquivo','<form id="f-doc-mov" novalidate><div class="dlg-corpo"><p class="nota">'+esc(a2.nome)+'</p><p class="nota"><b>A unidade é avisada</b> no documento de onde o arquivo sai, com o motivo que você escrever abaixo.</p>'+D.campoD('Para o documento','<select class="sel" id="doc-mov">'+ITENS.filter(function(d){return d.key!==c.k}).map(function(d){return D.opt(d.key,d.titulo,'')}).join('')+'</select>')+D.campoD('Motivo (a unidade lê)','<textarea class="ent" id="doc-just" maxlength="500" placeholder="Ex.: este arquivo é o IPTU, e não o contrato."></textarea>')+D.rodapeDlg('Mover e avisar a unidade'));return}
  if(g==='prazo_geral'){
    D.abrirDlg('Prazo geral de envio','<form id="f-doc-pgeral" novalidate><div class="dlg-corpo"><p class="nota">Define o mesmo prazo de envio para todas as unidades. Cada unidade recebe um registro no histórico com a justificativa.</p>'+D.campoD('Novo prazo','<input class="ent" type="date" id="doc-prz">')+D.campoD('Justificativa',JUST)+D.rodapeDlg('Aplicar prazo'));return}
  if(g==='telefone'){var ut=est.f&&est.f.unidade;if(!ut)return;
    D.abrirDlg('Telefone de contato','<form id="f-doc-tel" novalidate><div class="dlg-corpo">'+D.campoD('Telefone com DDD','<input class="ent" id="doc-tel" maxlength="30" inputmode="tel" placeholder="(44) 99999-9999" value="'+esc(ut.telefone||'')+'">','deixe em branco para remover')+D.rodapeDlg('Salvar telefone'));return}
  if(g==='prazo'){var u=est.f&&est.f.unidade;if(!u)return;
    D.abrirDlg('Prazo de envio','<form id="f-doc-prazo" novalidate><div class="dlg-corpo">'+D.campoD('Novo prazo','<input class="ent" type="date" id="doc-prz" value="'+esc(u.prazo||'')+'">')+D.campoD('Justificativa',JUST)+D.rodapeDlg('Salvar prazo'));return}
}
function arqPorId(id){var L=(est.f&&est.f.arquivos)||(est.p&&est.p.arquivos)||[];return L.filter(function(a){return a.id===id})[0]}
async function acrescentar(files){
  var u=est.fid,k=est.item; if(!u||!k||!files.length) return;
  for(var i=0;i<files.length;i++){var f=files[i];
    try{if(f.size>50*1048576)throw new Error(f.name+': passa de 50 MB.');
      D.avisar('Enviando '+f.name+'…');
      var r=await api('acrescentar_url',{unidade_id:u,item_key:k,nome:f.name,tamanho:f.size});
      var put=await fetch(r.url,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream'},body:f}); if(!put.ok) throw new Error('Falha no envio do arquivo.');
      await api('acrescentar_confirmar',{unidade_id:u,item_key:k,path:r.path,nome:f.name,tamanho:f.size});
    }catch(x){D.avisar(x.message);if(i>0) await aposGravar();return}}
  D.avisar(files.length>1?'Arquivos acrescentados. Operações foi avisada.':'Arquivo acrescentado. Operações foi avisada.'); await aposGravar();
}
// arrastar e soltar (como no site antigo): vale na área de envio da unidade, na do setor fiscal e no visor da Conferência
function alvoSolta(e){return e.target.closest&&e.target.closest('[data-doc-solta]')}
function temArquivo(e){return !!(e.dataTransfer&&[].indexOf.call(e.dataTransfer.types||[],'Files')>=0)}
document.addEventListener('dragover',function(e){if(!/^doc-/.test(D.estado.tela)||!temArquivo(e))return;e.preventDefault();
  var a=alvoSolta(e);[].forEach.call(document.querySelectorAll('.doc-solta'),function(x){if(x!==a)x.classList.remove('doc-solta')});if(a)a.classList.add('doc-solta');e.dataTransfer.dropEffect=a?'copy':'none'});
document.addEventListener('dragleave',function(e){var a=alvoSolta(e);if(a&&!a.contains(e.relatedTarget))a.classList.remove('doc-solta')});
document.addEventListener('drop',function(e){if(!/^doc-/.test(D.estado.tela)||!temArquivo(e))return;e.preventDefault(); // solto fora da área: o navegador não sai do sistema
  var a=alvoSolta(e);if(!a)return;a.classList.remove('doc-solta');var l=[].slice.call(e.dataTransfer.files||[]),t=a.dataset.docSolta;
  if(D.eu()&&D.eu().ver_como){D.avisar('No modo Ver como nada é gravado.');return}
  if(t==='fiscal')acrescentar(l);else anexar(l,t==='un')});
async function anexar(files,daUnidade){
  var c=daUnidade?{u:est.fid,k:est.item}:ctx(); if(!c.u||!c.k||!files.length) return;
  var A=daUnidade?'unidade_anexar_':'anexar_';
  for(var i=0;i<files.length;i++){var f=files[i];
    try{D.avisar('Enviando '+f.name+'…');
      var datas=await lerDatasPdf(f), dd=ITEM[c.k], itx=((est.f&&est.f.itens)||(est.p&&est.p.itens.filter(function(i){return i.unidade_id===c.u}))||[]).filter(function(i){return i.item_key===c.k})[0]||{};
      var em0=daUnidade?val('doc-u-em'):(val('doc-em')||itx.emissao||''), va0=daUnidade?val('doc-u-va'):(val('doc-va')||itx.validade||'');
      var em=em0||(datas&&datas.emissao)||'', va=va0||(dd.validade&&datas&&datas.validade)||'';
      var nome=dd.interno?f.name:nomePadrao(c.k,(est.f?est.f.unidade.nome:((est.p.unidades.filter(function(u){return u.id===c.u})[0])||{}).nome),em,dd.validade?va:'',f.name);
      var r=await api(A+'url',{unidade_id:c.u,item_key:c.k,nome:nome,tamanho:f.size});
      var put=await fetch(r.url,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream'},body:f}); if(!put.ok) throw new Error('Falha no envio do arquivo.');
      await api(A+'confirmar',{unidade_id:c.u,item_key:c.k,path:r.path,nome:nome,tamanho:f.size});
      if(datas&&!dd.interno&&(em!==em0||va!==va0)){
        if(daUnidade){var e1=$('#doc-u-em'),v1=$('#doc-u-va');if(e1)e1.value=em;if(v1)v1.value=va;
          await api('unidade_salvar',{unidade_id:c.u,item_key:c.k,status:itx.status==='protocolo'?'protocolo':'enviado',emissao:em,validade:va,protocolo_num:itx.protocolo_num||'',protocolo_data:itx.protocolo_data||'',justificativa:itx.justificativa||'',texto:itx.texto||''})}
        else await api('salvar_datas',{unidade_id:c.u,item_key:c.k,emissao:em,validade:va});
        D.avisar('Datas lidas do documento: confira.');await new Promise(function(ok){setTimeout(ok,1500)})}
    }catch(x){D.avisar(x.message);if(i>0) await aposGravar();return}}
  D.avisar(files.length>1?'Arquivos anexados.':'Arquivo anexado.'); await aposGravar();
}

// ---------- registro no sistema ----------
var TELAS={'doc-inicio':telaInicio,'doc-painel':telaUnidades,'doc-conferencia':telaConf,'doc-vencimentos':telaVenc,'doc-cobrancas':telaCob,'doc-consulta':telaCons,'doc-ficha':telaFicha,'doc-item':telaItem};
// as caixas de texto da decisão crescem com o texto (a observação interna aparece inteira)
function ajustaObs(){[].forEach.call(document.querySelectorAll('.doc-dec textarea.ent'),function(t){t.style.height='auto';t.style.height=Math.max(72,t.scrollHeight+4)+'px'})}
function render(){var t=D.estado.tela,f=TELAS[t];if(!f)return;$('#tela').innerHTML=f();if(t==='doc-conferencia'||t==='doc-item'){pintaVisor();ajustaObs()}}
function umaSo(){return est.p&&est.p.unidades.length===1&&!perm().conferir}
['doc-inicio','doc-painel','doc-conferencia','doc-vencimentos'].forEach(function(t){
  M.telas[t]={render:render,abrir:function(rec){
    // consultor externo: o módulo dele é a Consulta
    if(!perm().ver&&perm().consulta){D.ir('doc-consulta');return}
    // gestor ou sócio com uma unidade só: "Unidades" abre direto a ficha dela
    if(t==='doc-painel'&&umaSo()){abrirFicha(est.p.unidades[0].id,'',false);return}
    if(rec)est.p=null; render(); if(!est.p) carregaPainel().then(function(){if(D.estado.tela==='doc-painel'&&umaSo())abrirFicha(est.p.unidades[0].id,'',false)})}};
});
M.telas['doc-cobrancas']={render:render,abrir:function(rec){render();carregaCob()}};
M.telas['doc-consulta']={render:render,abrir:function(rec){if(rec)est.cons=null;render();if(!est.cons)api('consulta').then(function(r){est.cons=r;render()}).catch(function(x){$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'})}};
M.telas['doc-ficha']={render:render,abrir:function(){if(est.fid)abrirFicha(est.fid,'',true);else D.ir('doc-painel')}};
M.telas['doc-item']={render:render,abrir:function(){if(est.fid)abrirFicha(est.fid,est.item,true);else D.ir('doc-painel')}};
M.rotas.push([/^doc\/([0-9a-f-]{36})(?:\/([a-z_]+))?$/i,function(m,s){abrirFicha(m[1].toLowerCase(),m[2]||'',s)}]);
M.cliques.push(function(b){
  if(b.dataset.docCobf){est.cobSt=b.dataset.docCobf;est.cob=null;render();carregaCob();return true}
  if(b.dataset.docCob){cobAcao(b);return true}
  if(b.id==='doc-csv'){exportar();return true}
  if(b.id==='doc-cons-csv'){exportarCons();return true}
  if(b.id==='doc-todos'){est.todos=true;render();return true}
  if(b.id==='doc-pular'){est.ci++;render();window.scrollTo(0,0);return true}
  if(b.dataset.docT){teste();return true}
  if(b.dataset.docG){gravaClique(b);return true}
  if(b.dataset.docMsg!==undefined){if(b.dataset.docMsg==='renovar'&&!b.dataset.docMu){var m=document.querySelectorAll('.doc-vm:checked'),us={};[].forEach.call(m,function(c){us[c.dataset.u]=1});var k=Object.keys(us);
      if(!k.length){D.avisar('Marque os documentos que quer cobrar.');return true} if(k.length>1){D.avisar('Marque documentos de uma unidade só: a mensagem vai para o responsável dela.');return true} b.dataset.docMu=k[0];abrirMsg(b).then(function(){delete b.dataset.docMu});return true}
    abrirMsg(b);return true}
  if(b.id==='doc-mcp'){copiarMsg(b);return true}
  if(b.dataset.docZip==='lista'){var V=est.vis||[];baixarZip(V.map(function(l){return l.u}),est.p.itens,est.p.arquivos,'documentos_imoveis');return true}
  if(b.dataset.docZip==='ficha'&&est.f){var uf=est.f.unidade;baixarZip([uf],est.f.itens,est.f.arquivos,uf.nome);return true}
  if(b.dataset.docSitc!==undefined){est.sit=b.dataset.docSitc;render();return true}
  if(b.dataset.docVf!==undefined){est.vFaixa=b.dataset.docVf;render();return true}
  if(b.dataset.docSel){est.arqSel[b.dataset.docK]=b.dataset.docSel;render();return true}
  if(b.dataset.docArq){D.abrirArquivo(b.dataset.docArq,function(i){return api('arquivo',{arquivo_id:i})});return true}
  if(b.dataset.docBaixar){api('arquivo',{arquivo_id:b.dataset.docBaixar}).then(function(r){var a=document.createElement('a');a.href=r.url;a.download=r.nome||'';document.body.appendChild(a);a.click();a.remove()}).catch(function(x){D.avisar(x.message)});return true}
  if(b.dataset.docAbrir){var p=b.dataset.docAbrir.split('/');abrirFicha(p[0],p[1],false);return true}
  if(b.dataset.docU){abrirFicha(b.dataset.docU,'',false);return true}
  if(b.dataset.docIr){var q=b.dataset.docIr.split(':'),t=q[0];
    if(window.DOC_PROC&&DOC_PROC.ir(q))return true;
    if(t==='doc-painel'){est.sit=q[1]==='cat'?'':q[1];est.cat=q[1]==='cat'?q.slice(2).join(':'):''}
    if(t==='doc-vencimentos') est.vFaixa=q[1]||'';
    if(t==='doc-conferencia'){est.cf=q[1]||'';est.ci=0}
    D.ir(t);return true}
  return false;
});
// "Limpar filtros" comum do sistema (datas.js) também volta a Conferência e os Vencimentos ao normal
document.addEventListener('click',function(e){if(!(e.target.closest&&e.target.closest('#limpa-tudo')))return;
  if(D.estado.tela==='doc-conferencia'&&est.cf){est.cf='';est.ci=0;est.todos=false;setTimeout(render,0)}
  if(D.estado.tela==='doc-vencimentos'&&est.vFaixa){est.vFaixa='';setTimeout(render,0)}
  if(D.estado.tela==='doc-painel'&&(est.sit||est.uf||est.cat)){est.sit='';est.uf='';est.cat='';setTimeout(render,0)}
  if(D.estado.tela==='doc-consulta'&&(est.cSit||est.cUf||est.cOrd||est.cBusca)){est.cSit='';est.cUf='';est.cOrd='';est.cBusca='';setTimeout(render,0)}},true);
// linhas clicáveis (não são botões)
document.addEventListener('click',function(e){
  var tr=e.target.closest&&e.target.closest('tr[data-doc-u],tr[data-doc-abrir],tr[data-doc-ci]'); if(!tr||e.target.closest('button,a,input,label')) return;
  if(tr.dataset.docCi){est.ci=+tr.dataset.docCi;render();window.scrollTo(0,0);return}
  if(tr.dataset.docAbrir){var p=tr.dataset.docAbrir.split('/');abrirFicha(p[0],p[1],false);return}
  abrirFicha(tr.dataset.docU,'',false);
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-doc-u],tr.lp[data-doc-abrir],tr.lp[data-doc-ci]')){e.preventDefault();e.target.click()}});
M.mudancas.push(function(t){
  if(t.id==='doc-uf'){est.uf=t.value;render()}
  else if(t.id==='doc-sit'){est.sit=t.value;render()}
  else if(t.id==='doc-cat'){est.cat=t.value;render()}
  else if(t.id==='doc-vf'){est.vFaixa=t.value;render()}
  else if(t.id==='doc-cuf'){est.cUf=t.value;render()}
  else if(t.id==='doc-csit'){est.cSit=t.value;render()}
  else if(t.id==='doc-cord'){est.cOrd=t.value;render()}
  else if(t.id==='doc-cf'){est.cf=t.value;est.ci=0;est.todos=false;render()}
  else if(t.name==='doc-mtipo'){MSG.tipo=t.value;[].forEach.call(document.querySelectorAll('#dlg .doc-opts label'),function(l){l.classList.toggle('on',l.contains(t))});pintaMsg()}
  else if(t.id==='doc-anexo'){anexar([].slice.call(t.files||[]))}
  else if(t.id==='doc-f-arq'){acrescentar([].slice.call(t.files||[]))}
  else if(t.id==='doc-u-arq'){anexar([].slice.call(t.files||[]),true)}
  else if(t.name==='doc-op'){est.op={k:est.fid+est.item,v:t.value};render()}
});
var tBusca;
document.addEventListener('input',function(e){var id=e.target.id;if(id==='doc-msg'||id==='doc-obsi'){ajustaObs();return}if(id==='doc-mtx'){linksMsg();return}if(id==='doc-busca'||id==='doc-cbusca'){if(id==='doc-busca')est.busca=e.target.value;else est.cBusca=e.target.value;clearTimeout(tBusca);tBusca=setTimeout(function(){var pos=e.target.selectionStart;render();var i=$('#'+id);if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)}});
window.DOC_API={linhas:linhas,est:est,perm:perm,render:render,carregaPainel:carregaPainel};
M.envios.push(function(e){var id=e.target.id,c=ctx();
  if(id==='f-doc-ren'){e.preventDefault();dlgGrava(id,'renomear',{arquivo_id:$('[data-doc-g=renomear]').dataset.docArqid,nome:val('doc-ren'),justificativa:val('doc-just')},'Arquivo renomeado.');return true}
  if(id==='f-doc-mov'){e.preventDefault();dlgGrava(id,'mover',{arquivo_id:$('[data-doc-g=mover]').dataset.docArqid,item_key:val('doc-mov'),justificativa:val('doc-just')},'Arquivo movido.');return true}
  if(id==='f-doc-pgeral'){e.preventDefault();dlgGrava(id,'prazo_geral',{prazo:val('doc-prz'),justificativa:val('doc-just')},'Prazo geral aplicado.');return true}
  if(id==='f-doc-tel'){e.preventDefault();dlgGrava(id,'telefone',{unidade_id:est.fid,telefone:val('doc-tel')},'Telefone salvo.');return true}
  if(id==='f-doc-prazo'){e.preventDefault();dlgGrava(id,'prazo',{unidade_id:est.fid,prazo:val('doc-prz'),justificativa:val('doc-just')},'Prazo alterado.');return true}
  return false});
})();

