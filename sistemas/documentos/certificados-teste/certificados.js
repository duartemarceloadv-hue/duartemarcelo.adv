/* Documentos regulatórios — Certificados digitais, documentos da empresa e Acessos.
   ETAPA 3 (prévia de teste, 24/12/2026): telas com DADOS FICTÍCIOS. Nada é gravado; nenhum dado real de certificado,
   senha ou acesso é lido. As unidades vêm da lista real (só nome, cidade e UF) para as telas ficarem parecidas com o uso real.
   Nas próximas etapas os dados fictícios são trocados pela área de teste do banco (documentos_teste) e pela função de teste. */
(function(){
'use strict';
var D=window.DH, M=D.MOD, esc=D.esc, $=function(s){return document.querySelector(s)};
var A=function(){return window.DOC_API||{}};
var est={uf:'',sit:'',socio:'',busca:'',aUf:'',aSit:'',vistas:[],mostrar:{}};

// ---------- dados fictícios (determinísticos por unidade, para não mudar a cada clique) ----------
function hash(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function addDias(iso,n){var d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)}
function digitos(h,n){var s='';for(var i=0;i<n;i++){s+=String((h>>>(i%28))%10);h=Math.imul(h^i,2654435761)>>>0}return s}
var SOCIOS=['Sócio exemplo A','Sócio exemplo B','Sócio exemplo C','Sócio exemplo D'];
var CACHE={};
function ficticio(u,hoje){
  if(CACHE[u.id]) return CACHE[u.id];
  var h=hash(u.id), r=h%100, base=String(u.nome||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  var cn=digitos(h,8), cnpj=cn.slice(0,2)+'.'+cn.slice(2,5)+'.'+cn.slice(5,8)+'/0001-'+digitos(h>>>3,2);
  // distribuição: 8% sem certificado, 10% vencidos ou até 30 dias, 15% de 31 a 90 dias, resto acima de 90
  var val=null;
  if(r>=8){var d=r<18?(-20+(h%50)):r<33?(31+(h%60)):(91+(h%300));val=addDias(hoje,d)}
  var hist=[];
  if(val){hist.push({titular:'EMPRESA EXEMPLO '+base+' LTDA',cnpj:cnpj,emissao:addDias(val,-365),validade:val,arquivo:'CERT DIGITAL - EMPRESA EXEMPLO '+base+' - CNPJ '+cnpj.replace(/\D/g,'')+'.pfx',sit:'vigente'});
    if(h%3===0) hist.push({titular:'EMPRESA EXEMPLO '+base+' LTDA',cnpj:cnpj,emissao:addDias(val,-730),validade:addDias(val,-365),arquivo:'CERT DIGITAL - EMPRESA EXEMPLO '+base+' - ANTERIOR.pfx',sit:'substituido'})}
  var nf=['funcionando','funcionando','funcionando','problema','sem_acesso'][h%5];
  var o={razao:'EMPRESA EXEMPLO '+base+' LTDA',cnpj:cnpj,socio:SOCIOS[h%SOCIOS.length],cert:hist,
    cartao:r%11===0?null:{emissao:addDias(hoje,-(30+h%400)),arquivo:'CARTAO CNPJ - EMPRESA EXEMPLO '+base+'.pdf'},
    contrato:r%13===0?[]:[{emissao:addDias(hoje,-(900+h%500)),rot:'Constituição',arquivo:'CONTRATO SOCIAL - EMPRESA EXEMPLO '+base+'.pdf'}].concat(h%2?[{emissao:addDias(hoje,-(100+h%300)),rot:'1ª alteração',arquivo:'CONTRATO SOCIAL - EMPRESA EXEMPLO '+base+' - 1A ALTERACAO.pdf'}]:[]),
    acessos:{nfse:{portal:'https://nfse.exemplo-prefeitura.gov.br/'+base.toLowerCase().replace(/\W+/g,''),login:'usuario.exemplo',sit:nf},
      cert_senha:true, ecac:{login:'código de acesso de exemplo',obs:h%4===0?'Procuração eletrônica a renovar (exemplo).':''},
      lic:{sit:['em dia','em dia','com pendência','em análise'][h%4],portais:[{nome:'Portal da Vigilância Sanitária (exemplo)',url:'https://visa.exemplo.gov.br',login:'usuario.visa'},{nome:'Portal do Corpo de Bombeiros (exemplo)',url:'https://bombeiros.exemplo.gov.br',login:'usuario.cb'}],servicos:'Alvará sanitário, licença dos bombeiros (exemplo).',obs:''},
      contab:{nome:'Escritório Contábil Exemplo '+(1+h%4),email:'contato@escritorio-exemplo.com.br',tel:'(31) 0000-'+digitos(h>>>5,4)}}};
  CACHE[u.id]=o; return o;
}

// ---------- ETAPA 4: dados carregados na área de teste (empresas, cartões, contratos e certificados reais do ZIP) ----------
// Acessos e senhas continuam fictícios até a etapa 5.
var TAPI=D.SUPA_FILTROS?D.SUPA_FILTROS.replace('filtros-api','documentos-teste-api'):'';
var T=null, tCarregando=false;
function fmtDoc(d){d=String(d||'').replace(/\D/g,'');return d.length===14?d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):d.length===11?'CPF final '+d.slice(-2):(d||'—')}
function carregaT(){if(T||tCarregando||!TAPI)return;tCarregando=true;D.api('painel',{},TAPI).then(function(r){T=r;tCarregando=false;CACHE={};render();if(A().render&&/^doc-(inicio|painel|ficha)$/.test(D.estado.tela))A().render()}).catch(function(){tCarregando=false})}
function real(e,u,hoje){
  var ds=T.documentos.filter(function(d){return d.empresa_id===e.id}), base=ficticio(u||{id:e.id,nome:e.razao_social},hoje);
  var cert=ds.filter(function(d){return d.tipo==='certificado'}).map(function(d){return {id:d.id,titular:d.titular||e.razao_social,cnpj:fmtDoc(d.cnpj_certificado||e.cnpj_cpf),emissao:d.emissao,validade:d.validade,arquivo:d.sem_arquivo?'(sem arquivo — datas da planilha)':d.arquivo_nome,sit:d.situacao==='vigente'?'vigente':'substituido',semArq:d.sem_arquivo}});
  var car=ds.filter(function(d){return d.tipo==='cartao_cnpj'}).sort(function(a,b){return (a.emissao||'')<(b.emissao||'')?1:-1});
  var con=ds.filter(function(d){return d.tipo==='contrato_social'}).sort(function(a,b){return (a.emissao||'')<(b.emissao||'')?-1:1}).map(function(d){return {id:d.id,emissao:d.emissao,rot:d.rotulo||'Contrato social',arquivo:d.arquivo_nome}});
  return {real:true,empresaId:e.id,tipo:e.tipo,razao:e.razao_social,cnpj:fmtDoc(e.cnpj_cpf),socio:e.socio||'—',cert:cert,
    cartao:car[0]?{id:car[0].id,emissao:car[0].emissao,arquivo:car[0].arquivo_nome}:null,cartaoAnt:car.slice(1),contrato:con,acessos:base.acessos};
}
var TIPO={holding:'Holding',outra:'Empresa sem unidade',socio:'Sócio (pessoa física)'};

// ---------- regras (iguais para todas as telas) ----------
function dias(hoje,iso){return Math.round((new Date(String(iso).slice(0,10)+'T00:00:00')-new Date(hoje+'T00:00:00'))/864e5)}
function vigente(o){return o.cert.filter(function(c){return c.sit==='vigente'})[0]||null}
function faixa(o,hoje){var c=vigente(o);if(!c)return {k:'sem',rot:'Sem certificado',cls:'d',dias:null,val:null};
  var d=dias(hoje,c.validade);
  if(d<0) return {k:'30',rot:'Vencido há '+(-d)+(d===-1?' dia':' dias'),cls:'d',dias:d,val:c.validade};
  if(d<=30) return {k:'30',rot:d===0?'Vence hoje':'Vence em '+d+(d===1?' dia':' dias'),cls:'d',dias:d,val:c.validade};
  if(d<=90) return {k:'90',rot:'Vence em '+d+' dias',cls:'a',dias:d,val:c.validade};
  return {k:'ok',rot:'Em dia',cls:'s',dias:d,val:c.validade};
}
function pend(o){var p=[];if(!vigente(o))p.push('Sem certificado');else if(vigente(o).semArq)p.push('Certificado sem arquivo');if(o.tipo==='socio')return p;if(!o.cartao)p.push('Sem cartão CNPJ');if(!o.contrato.length)p.push('Sem contrato social');return p}
function realDaUnidade(u,hoje){if(!T)return null;var e=T.empresas.filter(function(x){return x.unidade_id===u.id})[0];return e?real(e,u,hoje):null}
function linhasCert(){var L=(A().linhas&&A().linhas())||null;if(!L)return null;var hoje=A().est.p.hoje;carregaT();
  if(!T) return L.map(function(l){var o=ficticio(l.u,hoje);return {u:l.u,o:o,f:faixa(o,hoje),p:pend(o)}});
  var porU={};L.forEach(function(l){porU[l.u.id]=l.u});
  return T.empresas.filter(function(e){return !D.estado.unidade||e.unidade_id===D.estado.unidade}).map(function(e){var u=porU[e.unidade_id]||{id:e.unidade_id||'',nome:e.unidade_nova||TIPO[e.tipo]||'Sem unidade',cidade:e.cidade,uf:e.uf,semFicha:!porU[e.unidade_id]};var o=real(e,u,T.hoje||hoje);return {u:u,o:o,f:faixa(o,T.hoje||hoje),p:pend(o)}})}
function perm(){return A().perm?A().perm():{}}
function AVISOf(){return T?'<p class="doc-ficticio">Prévia de teste: empresas, cartões CNPJ, contratos e certificados são os da carga de teste (planilha e ZIP de 24/12/2026). Acessos e senhas ainda são exemplos. Nada é gravado no sistema real.</p>':'<p class="doc-ficticio">Prévia de teste com dados fictícios: razão social, CNPJ, certificados, acessos e senhas são exemplos. Nada é gravado.</p>'}
function tagF(f){return D.tag([f.rot,f.cls])}

// ---------- integrações com as telas que já existem (chamadas pelo documentos.js) ----------
window.DOC_CERT={
  // tela inicial: dois cartões do certificado e, só para Operações, "Acessos com problema"
  inicio:function(P){var L=linhasCert();if(!L||!P.conferir)return [];
    var n30=L.filter(function(x){return x.f.k==='30'}).length, n90=L.filter(function(x){return x.f.k==='90'}).length, sem=L.filter(function(x){return x.f.k==='sem'}).length,
        ap=(carregaAc(),L.filter(comProblema).length);
    return [{g:'Certificado digital',itens:[{acao:'Renovar certificado digital – até 30 dias',det:'Vencidos ou que vencem nos próximos 30 dias.',c:'--red',n:n30,ir:'doc-certificados:30',u:'empresas'},
      {acao:'Acompanhar certificado – 31 a 90 dias',det:'Programar a renovação com o escritório contábil.',c:'--amber',n:n90,ir:'doc-certificados:90',u:'empresas'},
      {acao:'Sem certificado cadastrado',det:'Empresas sem certificado digital no sistema.',c:'--gray',n:sem,ir:'doc-certificados:sem',u:'empresas'}]},
      {g:'Acessos',itens:[{acao:'Acessos com problema',det:'Portal da NFS-e com problema ou sem acesso.',c:'--red',n:ap,ir:'doc-acessos:prob',u:'empresas'}]}];
  },
  // lista de Unidades: coluna "Certificado"
  th:function(){return '<th>Certificado</th>'},
  td:function(u){var p=A().est.p;if(!p)return '<td class="cl">—</td>';carregaT();var o=realDaUnidade(u,p.hoje);if(T&&!o)return '<td class="cl num"><span class="rot-m">Certificado: </span><span class="fraco">sem empresa</span></td>';var f=faixa(o||ficticio(u,p.hoje),p.hoje);
    return '<td class="cl num"><span class="rot-m">Certificado: </span>'+(f.val?D.dt(f.val)+' ':'')+tagF(f)+'</td>'},
  // ficha da unidade: cartão "Certificado digital e documentos da empresa" e, para Operações, o bloco "Acessos"
  ficha:function(u,P,hoje){carregaT();var o=realDaUnidade(u,hoje)||ficticio(u,hoje),f=faixa(o,hoje),c=vigente(o);if(T&&!o.real)return '<section class="sec"><div class="sh"><h2>Certificado digital e documentos da empresa</h2></div><p class="vazio">Esta unidade ainda não tem empresa (CNPJ) no cadastro.</p></section>';
    var lin=function(doc,sit,em,va,arq,bt){return '<tr><td class="c1">'+doc+'</td><td class="cl">'+sit+'</td><td class="cl num"><span class="rot-m">Emissão: </span>'+(em?D.dt(em):'—')+'</td><td class="cl num"><span class="rot-m">Validade: </span>'+(va?D.dt(va):'—')+'</td><td class="cl fraco">'+esc(arq||'—')+'</td><td class="cl r">'+(bt||'')+'</td></tr>'};
    var bt=function(x,t){return x&&x.id&&!x.semArq&&P.conferir?'<button type="button" class="botao sec mini" data-cert-arq="'+esc(x.id)+'">'+t+'</button>':''}, verB='', baixB='';
    var h='<section class="sec" id="doc-empresa"><div class="sh"><h2>Certificado digital e documentos da empresa</h2><span class="q">'+esc(o.razao)+' · CNPJ '+esc(o.cnpj)+'</span></div>'+AVISOf()+
      '<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Documento</th><th>Situação</th><th>Emissão</th><th>Validade</th><th>Arquivo</th><th></th></tr></thead><tbody>'+
      lin('Certificado digital'+(c?'<span class="fraco doc-sub">Titular: '+esc(c.titular)+' · CNPJ '+esc(c.cnpj)+'</span>':''),tagF(f),c&&c.emissao,c&&c.validade,c&&c.arquivo,c?bt(c,'Baixar'):(P.conferir&&o.real?'<button type="button" class="botao mini" data-cert-anx="certificado" data-emp="'+esc(o.empresaId)+'">Anexar</button>':''))+
      o.cert.filter(function(x){return x.sit!=='vigente'}).map(function(x){return lin('<span class="fraco">Certificado anterior</span>',D.tag(['Vencido/Substituído','n']),x.emissao,x.validade,x.arquivo,bt(x,'Baixar'))}).join('')+
      lin('Cartão CNPJ',o.cartao?D.tag(['Enviado','s']):D.tag(['Pendente','d']),o.cartao&&o.cartao.emissao,null,o.cartao&&o.cartao.arquivo,o.cartao?bt(o.cartao,'Ver'):(P.conferir&&o.real?'<button type="button" class="botao mini" data-cert-anx="cartao_cnpj" data-emp="'+esc(o.empresaId)+'">Anexar</button>':''))+
      (o.contrato.length?o.contrato.slice().reverse().map(function(x,i){return lin('Contrato social – '+esc(x.rot),i===0?D.tag(['Vigente','s']):D.tag(['Histórico','n']),x.emissao,null,x.arquivo,bt(x,'Ver'))}).join(''):lin('Contrato social e alterações',D.tag(['Pendente','d']),null,null,null,P.conferir&&o.real?'<button type="button" class="botao mini" data-cert-anx="contrato_social" data-emp="'+esc(o.empresaId)+'">Anexar</button>':''))+
      '</tbody></table></div>'+(P.conferir&&o.real?'<div class="doc-pe"><span class="fraco">Ao anexar um documento novo, o atual passa para o histórico (certificado: “Vencido/Substituído”). Nada é apagado.</span><span><button type="button" class="botao sec" data-cert-anx="cartao_cnpj" data-emp="'+esc(o.empresaId)+'">Novo cartão CNPJ</button> <button type="button" class="botao sec" data-cert-anx="contrato_social" data-emp="'+esc(o.empresaId)+'">Nova alteração do contrato</button> <button type="button" class="botao" data-cert-anx="certificado" data-emp="'+esc(o.empresaId)+'">Anexar certificado novo</button></span></div>':'')+'</section>';
    if(P.conferir) h+=blocoAcessos(u,o);
    return h;
  }
};

// ---------- bloco "Acessos" (somente Operações) — ETAPA 5: dados do cofre de teste; senha nunca vem na lista ----------
var SITN={funcionando:['Funcionando','s'],problema:['Com problema','a'],sem_acesso:['Sem acesso','d']};
var TIPN={nfse:'NFS-e (prefeitura)',certificado:'Senha do certificado digital',ecac:'eCAC / Receita Federal',des:'DES (ISS)',crbm:'CRBM',visa:'Vigilância Sanitária',licenciamento:'Licenciamento',outro:'Outro acesso'};
var AC=null, acCarregando=false;
function carregaAc(){if(AC||acCarregando||!TAPI||!perm().conferir)return;acCarregando=true;D.api('acessos_lista',{},TAPI).then(function(r){AC=r;acCarregando=false;render();if(A().render&&D.estado.tela==='doc-ficha')A().render()}).catch(function(){acCarregando=false})}
function acDe(eid){return AC?AC.acessos.filter(function(a){return a.empresa_id===eid}):[]}
function senhaCel(a){if(!a.tem_senha)return '<span class="fraco">sem senha guardada</span>';var v=est.mostrar[a.id];return v?'<code class="doc-senha">'+esc(v)+'</code> <span class="fraco">(some em 30 s)</span>':'<code class="doc-senha">••••••••</code> <button type="button" class="link" data-cert-ver="'+esc(a.id)+'">Mostrar por 30 segundos</button>'}
function blocoAcessos(u,o){carregaAc();var L=o.real?acDe(o.empresaId):[];
  var h='<details class="sec doc-cat" open><summary class="sh"><h2>Acessos</h2><span class="q">Somente Operações · senhas mascaradas</span></summary>';
  if(!AC) return h+'<p class="vazio">Carregando…</p></details>';
  if(!L.length) return h+'<p class="vazio">Nenhum acesso cadastrado para esta empresa. Use “Importar senhas (planilha)” na tela Acessos.</p></details>';
  return h+'<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Acesso</th><th>Situação</th><th>Endereço / login</th><th>Senha</th><th></th></tr></thead><tbody>'+
    L.map(function(a){return '<tr><td class="c1">'+esc(TIPN[a.tipo]||a.tipo)+(a.nome?'<span class="fraco doc-sub">'+esc(a.nome)+'</span>':'')+'</td><td class="cl">'+(a.situacao?D.tag(SITN[a.situacao]):'—')+'</td><td class="cl">'+(a.url?'<span class="doc-sub">'+esc(a.url)+'</span>':'')+(a.login?'Login: '+esc(a.login):'')+(a.obs?'<span class="fraco doc-sub">'+esc(a.obs)+'</span>':'')+(!a.url&&!a.login&&!a.obs?'—':'')+'</td><td class="cl">'+senhaCel(a)+'</td><td class="cl r"><button type="button" class="botao sec mini" data-cert-alt="'+esc(a.id)+'">Alterar</button></td></tr>'}).join('')+
    '</tbody></table></div></details>';
}

// ---------- tela "Certificados" ----------
function filtra(L){var q=est.busca.toLowerCase();return L.filter(function(x){
  if(q&&[x.u.nome,x.o.razao,x.o.cnpj].join(' ').toLowerCase().indexOf(q)<0)return false;
  if(est.uf&&x.u.uf!==est.uf)return false; if(est.socio&&x.o.socio!==est.socio)return false;
  if(est.sit&&x.f.k!==est.sit&&!(est.sit==='pend'&&x.p.length))return false; return true})}
function telaCert(){
  var P=perm(), L=linhasCert();
  var h=D.titulo('Certificados',L?'<button type="button" class="botao sec" id="cert-csv">Exportar</button>'+(P.conferir?' <button type="button" class="botao sec" data-cert-t="zip">Baixar certificados válidos (ZIP)</button>':''):'','Certificado digital, cartão CNPJ e contrato social de cada empresa. Clique na linha para abrir a ficha da unidade.')+AVISOf();
  if(!L) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var s0=est.sit,conta=function(k){est.sit=k;var n=filtra(L).length;est.sit=s0;return n};
  var CS=[['','Empresas','--gray'],['30','Vencido ou até 30 dias','--red'],['90','De 31 a 90 dias','--amber'],['ok','Acima de 90 dias','--green'],['sem','Sem certificado','--gray'],['pend','Com pendência','--red']];
  h+='<div class="cards">'+CS.map(function(k){var n=conta(k[0]),on=k[0]&&est.sit===k[0];return '<button type="button" class="card'+(n?'':' zero')+(on?' doc-on':'')+'" style="--c:var('+k[2]+')" data-cert-sit="'+(on?'':k[0])+'"><span class="ac">'+k[1]+'</span><span class="nums"><span class="v">'+n+'</span><span class="val">'+(n===1?'empresa':'empresas')+'</span></span></button>'}).join('')+'</div>';
  var ufs=[];L.forEach(function(x){if(x.u.uf&&ufs.indexOf(x.u.uf)<0)ufs.push(x.u.uf)});ufs.sort();
  var V=filtra(L).sort(function(a,b){return (a.f.dias===null?-1e9:a.f.dias)-(b.f.dias===null?-1e9:b.f.dias)}); est.vis=V;
  h+='<div class="filtros"><label class="campo c-busca"><span>Buscar</span><input class="busca" id="cert-busca" type="search" placeholder="Unidade, razão social, CNPJ" value="'+esc(est.busca)+'"></label>'+
    D.campo('UF','<select class="sel" id="cert-uf">'+D.opt('','Todas',est.uf)+ufs.map(function(u){return D.opt(u,u,est.uf)}).join('')+'</select>')+
    D.campo('Situação','<select class="sel" id="cert-sit">'+D.opt('','Todas',est.sit)+D.opt('30','Vencido ou até 30 dias',est.sit)+D.opt('90','De 31 a 90 dias',est.sit)+D.opt('ok','Acima de 90 dias',est.sit)+D.opt('sem','Sem certificado',est.sit)+D.opt('pend','Com pendência',est.sit)+'</select>')+
    D.campo('Sócio','<select class="sel" id="cert-socio">'+D.opt('','Todos',est.socio)+(T?L.map(function(x){return x.o.socio}).filter(function(v,i,a){return v&&v!=='—'&&a.indexOf(v)===i}).sort():SOCIOS).map(function(s){return D.opt(s,s,est.socio)}).join('')+'</select>')+
    '<span class="contagem">'+D.plural(V.length,'empresa','empresas')+'</span></div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Empresa</th><th>CNPJ</th><th>Validade do certificado</th><th class="r">Dias</th><th>Situação</th><th>Cartão CNPJ</th><th>Contrato social</th><th>Pendências</th></tr></thead><tbody>'+
    V.map(function(x){var ct=x.o.contrato[x.o.contrato.length-1];return '<tr'+(x.u.semFicha?'':' class="lp" data-doc-u="'+esc(x.u.id)+'" tabindex="0"')+'><td class="c1"><b>'+esc(x.o.razao)+'</b><span class="fraco doc-sub">'+esc(x.u.nome+' · '+(x.u.cidade||'')+(x.u.uf?'/'+x.u.uf:''))+'</span></td>'+
      '<td class="cl num"><span class="rot-m">CNPJ: </span>'+esc(x.o.cnpj)+'</td><td class="cl num"><span class="rot-m">Validade: </span>'+(x.f.val?D.dt(x.f.val):'—')+'</td><td class="cl r num"><span class="rot-m">Dias: </span>'+(x.f.dias===null?'—':x.f.dias)+'</td><td class="cl">'+tagF(x.f)+'</td>'+
      '<td class="cl num"><span class="rot-m">Cartão CNPJ: </span>'+(x.o.tipo==='socio'?'<span class="fraco">não se aplica</span>':x.o.cartao?D.dt(x.o.cartao.emissao):'<span class="nd">falta</span>')+'</td><td class="cl num"><span class="rot-m">Contrato social: </span>'+(x.o.tipo==='socio'?'<span class="fraco">não se aplica</span>':ct?D.dt(ct.emissao):'<span class="nd">falta</span>')+'</td>'+
      '<td class="cl">'+(x.p.length?'<span class="nd">'+esc(x.p.join(', '))+'</span>':'<span class="fraco">nenhuma</span>')+'</td></tr>'}).join('')+
    (V.length?'':'<tr><td colspan="8" class="vazio">Nenhuma empresa com esse filtro.</td></tr>')+'</tbody></table></div>';
  return h;
}

// ---------- tela "Acessos" (somente Operações) ----------
function nfseDe(x){var n=x.o.real?acDe(x.o.empresaId).filter(function(a){return a.tipo==='nfse'})[0]:null;return n}
function comProblema(x){var n=nfseDe(x);return !!(n&&(n.situacao==='problema'||n.situacao==='sem_acesso'))}
function telaAcessos(){
  var P=perm(); if(!P.conferir) return D.titulo('Acessos','','')+'<p class="vazio">Esta tela é só do Departamento de Operações.</p>';
  carregaAc();
  var L=linhasCert(), h=D.titulo('Acessos','<button type="button" class="botao" data-cert-imp="1">Importar senhas (planilha)</button>','Portais, logins e senhas de cada empresa. Senhas sempre mascaradas; mostrar ou alterar uma senha pede o código do aplicativo autenticador e fica registrado.')+
    '<p class="doc-ficticio">Prévia de teste: os acessos ficam na área de teste. As senhas são guardadas embaralhadas e nunca aparecem em lista, exportação ou link.</p>';
  if(!L||!AC) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var V=L.filter(function(x){if(est.aSit==='prob'&&!comProblema(x))return false;if(est.aUf&&x.u.uf!==est.aUf)return false;return true});
  var ufs=[];L.forEach(function(x){if(x.u.uf&&ufs.indexOf(x.u.uf)<0)ufs.push(x.u.uf)});ufs.sort();
  var np=L.filter(comProblema).length, nSen=AC.acessos.filter(function(a){return a.tem_senha}).length;
  h+='<div class="cards"><button type="button" class="card'+(est.aSit?'':' doc-on')+'" style="--c:var(--gray)" data-cert-asit=""><span class="ac">Empresas</span><span class="nums"><span class="v">'+L.length+'</span><span class="val">empresas</span></span></button>'+
    '<button type="button" class="card'+(np?'':' zero')+(est.aSit==='prob'?' doc-on':'')+'" style="--c:var(--red)" data-cert-asit="prob"><span class="ac">Acessos com problema</span><span class="nums"><span class="v">'+np+'</span><span class="val">empresas</span></span></button>'+
    '<div class="card'+(nSen?'':' zero')+'" style="--c:var(--blue)"><span class="ac">Senhas guardadas no cofre</span><span class="nums"><span class="v">'+nSen+'</span><span class="val">senhas</span></span></div></div>';
  h+='<div class="filtros">'+D.campo('UF','<select class="sel" id="cert-auf">'+D.opt('','Todas',est.aUf)+ufs.map(function(u){return D.opt(u,u,est.aUf)}).join('')+'</select>')+D.campo('Situação','<select class="sel" id="cert-asit">'+D.opt('','Todas',est.aSit)+D.opt('prob','NFS-e com problema ou sem acesso',est.aSit)+'</select>')+'<span class="contagem">'+D.plural(V.length,'empresa','empresas')+'</span></div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Empresa</th><th>NFS-e</th><th>Portal da NFS-e</th><th class="r">Acessos</th><th class="r">Senhas</th><th></th></tr></thead><tbody>'+
    V.map(function(x){var n=nfseDe(x),la=x.o.real?acDe(x.o.empresaId):[];return '<tr'+(x.u.semFicha?'':' class="lp" data-doc-u="'+esc(x.u.id)+'" tabindex="0"')+'><td class="c1"><b>'+esc(x.u.nome)+'</b><span class="fraco doc-sub">'+esc(x.o.razao)+'</span></td><td class="cl">'+(n&&n.situacao?D.tag(SITN[n.situacao]):'<span class="fraco">—</span>')+'</td><td class="cl fraco">'+esc(n&&n.url||'—')+'</td><td class="cl r num"><span class="rot-m">Acessos: </span>'+la.length+'</td><td class="cl r num"><span class="rot-m">Senhas: </span>'+la.filter(function(a){return a.tem_senha}).length+'</td><td class="cl r">'+(x.u.semFicha?'':'<button type="button" class="botao sec mini" data-doc-u="'+esc(x.u.id)+'">Abrir</button>')+'</td></tr>'}).join('')+'</tbody></table></div>';
  var VI=AC.vistas||[], nomeE={};(T?T.empresas:[]).forEach(function(e){nomeE[e.id]=e.razao_social});
  h+='<details class="sec doc-cat"><summary class="sh"><h2>Registro de senhas mostradas</h2><span class="q">'+D.plural(VI.length,'registro','registros')+'</span></summary>'+(VI.length?'<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Quando</th><th>Quem</th><th>Empresa</th><th>Acesso</th></tr></thead><tbody>'+VI.map(function(v){return '<tr><td class="c1 num">'+D.dtHora(v.em)+'</td><td class="cl">'+esc(v.quem)+'</td><td class="cl">'+esc(nomeE[v.empresa_id]||'')+'</td><td class="cl">'+esc((TIPN[v.tipo]||v.tipo)+(v.nome?' – '+v.nome:''))+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="vazio">Nenhuma senha mostrada ainda.</p>')+'</details>';
  return h;
}

// ---------- cofre: código do autenticador (só para abrir o cofre; o login continua igual para todos) ----------
var SB=function(){return window.DH_SB};
function svgQr(q){var svg=q;for(var i=0;i<3;i++){if(svg.indexOf('data:')===0)svg=svg.slice(svg.indexOf(',')+1);else if(/^%/.test(svg)){try{svg=decodeURIComponent(svg)}catch(e){break}}else break}return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}
var mfa={fator:null,depois:null};
async function pedeCodigo(depois){
  mfa.depois=depois; var sb=SB(); if(!sb){D.avisar('Recarregue a página e tente de novo.');return}
  D.abrirDlg('Código do autenticador','<div class="dlg-corpo"><p class="fraco">Preparando…</p></div>');
  var l=await sb.auth.mfa.listFactors(); if(l.error){D.erroDlg('Não foi possível consultar o autenticador. Saia e entre de novo.');return}
  var ok=(l.data.totp||[]).filter(function(f){return f.status==='verified'});
  var form='<label class="campo"><span>Código de 6 números</span><input class="ent codigo" id="cf-cod" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>';
  if(ok.length){mfa.fator=ok[0].id;
    D.abrirDlg('Código do autenticador','<form id="f-cofre-mfa" novalidate><div class="dlg-corpo"><p>Para abrir o cofre, digite o código de 6 números que aparece no aplicativo autenticador do celular. Vale para esta sessão.</p>'+form+D.rodapeDlg('Confirmar'));return}
  var pend=(l.data.all||[]).filter(function(f){return f.status!=='verified'});for(var i=0;i<pend.length;i++){await sb.auth.mfa.unenroll({factorId:pend[i].id})}
  var en=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'Cofre Dr. Hair'}); if(en.error){D.erroDlg('Não foi possível iniciar o cadastro do autenticador ('+en.error.message+').');return}
  mfa.fator=en.data.id;
  D.abrirDlg('Cadastre o autenticador (uma vez só)','<form id="f-cofre-mfa" novalidate><div class="dlg-corpo"><ol class="passos"><li>Instale no celular um aplicativo autenticador (Google Authenticator ou Microsoft Authenticator).</li><li>No aplicativo, toque em “adicionar” e leia o código abaixo com a câmera.</li><li>Digite o código de 6 números que aparecer.</li></ol>'+
    '<div class="qr"><img alt="Código QR para cadastrar o autenticador" src="'+esc(svgQr(en.data.totp.qr_code||''))+'"></div>'+form+D.rodapeDlg('Confirmar'));
}
function cofre(acao,dados,ok){return D.api(acao,dados,TAPI).then(ok).catch(function(x){if((x.corpo&&x.corpo.codigo==='precisa_mfa')||/autenticador/.test(x.message||''))pedeCodigo(function(){cofre(acao,dados,ok)});else D.avisar(x.message)})}

// ---------- importação segura: a planilha é lida aqui no navegador; cada senha vai direto para o cofre ----------
function lerXlsx(f){return (window.JSZip?Promise.resolve(window.JSZip):new Promise(function(ok,no){var sc=document.createElement('script');sc.src='vendor/jszip/jszip.min.js';sc.onload=function(){ok(window.JSZip)};sc.onerror=no;document.head.appendChild(sc)})).then(function(Z){return Z.loadAsync(f)}).then(async function(z){
  var px=function(t){return new DOMParser().parseFromString(t,'application/xml')};
  var wb=px(await z.file('xl/workbook.xml').async('string')), rel=px(await z.file('xl/_rels/workbook.xml.rels').async('string'));
  var ss=z.file('xl/sharedStrings.xml')?[].map.call(px(await z.file('xl/sharedStrings.xml').async('string')).getElementsByTagName('si'),function(si){return [].map.call(si.getElementsByTagName('t'),function(t){return t.textContent}).join('')}):[];
  var sh=[].filter.call(wb.getElementsByTagName('sheet'),function(x){return x.getAttribute('name')==='Acessos'})[0]; if(!sh) throw new Error('A planilha não tem a aba “Acessos”.');
  var rid=sh.getAttribute('r:id')||sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  var alvo=[].filter.call(rel.getElementsByTagName('Relationship'),function(r){return r.getAttribute('Id')===rid})[0].getAttribute('Target').replace(/^\/?(xl\/)?/,'');
  var xs=px(await z.file('xl/'+alvo).async('string')), linhas=[];
  [].forEach.call(xs.getElementsByTagName('row'),function(r){var o={};[].forEach.call(r.getElementsByTagName('c'),function(c){var ref=c.getAttribute('r').replace(/\d+/g,''),v=c.getElementsByTagName('v')[0],t=c.getAttribute('t');var val=t==='s'&&v?ss[+v.textContent]:t==='inlineStr'?(c.getElementsByTagName('t')[0]||{}).textContent:v?v.textContent:'';o[ref]=val});linhas.push(o)});
  return linhas})}
function mapaAcessos(linhas){
  var hi=-1;for(var i=0;i<Math.min(linhas.length,15);i++){if(Object.values(linhas[i]).indexOf('CNPJ CPF')>=0){hi=i;break}} if(hi<0) throw new Error('Não achei o cabeçalho “CNPJ CPF” na aba Acessos.');
  var col={};Object.keys(linhas[hi]).forEach(function(k){col[String(linhas[hi][k]).trim()]=k});var g=function(r,n){var k=col[n];return k?String(r[k]||'').trim():''};
  var sit=function(t){t=t.toLowerCase();return !t?null:/sem/.test(t)?'sem_acesso':/problem|erro|bloque/.test(t)?'problema':'funcionando'};
  var out=[];linhas.slice(hi+1).forEach(function(r){var doc=g(r,'CNPJ CPF').replace(/\D/g,'');if(!doc)return;
    var add=function(o){if(o.url||o.login||o.senha||o.obs||o.situacao)out.push(Object.assign({doc:doc,nome:''},o))};
    add({tipo:'nfse',url:g(r,'NFSe portal da prefeitura'),login:g(r,'NFSe login'),senha:g(r,'NFSe senha'),situacao:sit(g(r,'Situação NFSe'))});
    add({tipo:'certificado',senha:g(r,'Senha do certificado digital')});
    add({tipo:'ecac',obs:g(r,'eCAC Receita')});
    add({tipo:'des',senha:g(r,'Senha DES')});
    add({tipo:'crbm',login:g(r,'Login CRBM'),senha:g(r,'Senha CRBM')});
    add({tipo:'visa',url:g(r,'Portal VISA'),login:g(r,'Login VISA'),senha:g(r,'Senha VISA')});
    add({tipo:'licenciamento',url:g(r,'Licenciamento portais'),login:g(r,'Licenciamento login'),senha:g(r,'Licenciamento senha'),obs:[g(r,'Licenciamento situação'),g(r,'Licenciamento serviços')].filter(Boolean).join(' · ')});
  });return out}
async function importar(f){
  try{var L=mapaAcessos(await lerXlsx(f));}catch(x){D.erroDlg(x.message);return}
  if(!L.length){D.erroDlg('Nenhum acesso encontrado na aba Acessos.');return}
  var tot={gravados:0,comSenha:0,semEmpresa:0,porTipo:{}}, lote=40;
  var envia=async function(i){if(i>=L.length){fim();return}
    try{var r=await D.api('senhas_importar',{linhas:L.slice(i,i+lote)},TAPI);tot.gravados+=r.gravados;tot.comSenha+=r.comSenha;tot.semEmpresa+=r.semEmpresa;Object.keys(r.porTipo||{}).forEach(function(k){tot.porTipo[k]=(tot.porTipo[k]||0)+r.porTipo[k]});
      var p=document.getElementById('cf-prog');if(p)p.textContent='Importando… '+Math.min(i+lote,L.length)+' de '+L.length;await envia(i+lote)}
    catch(x){if((x.corpo&&x.corpo.codigo==='precisa_mfa')||/autenticador/.test(x.message||'')){pedeCodigo(function(){importarDe(f)});return}D.erroDlg(x.message)}};
  var fim=function(){AC=null;carregaAc();D.abrirDlg('Importação concluída','<div class="dlg-corpo"><p><b>'+tot.gravados+'</b> acessos gravados e <b>'+tot.comSenha+'</b> senhas guardadas embaralhadas no cofre.</p><p class="fraco">'+Object.keys(tot.porTipo).map(function(k){return esc((TIPN[k]||k)+': '+tot.porTipo[k])}).join(' · ')+'</p>'+(tot.semEmpresa?'<p class="nd">'+tot.semEmpresa+' linha(s) sem empresa no cadastro de teste ficaram de fora.</p>':'')+'<p class="fraco">Nenhuma senha foi mostrada nem guardada no navegador.</p></div><div class="dlg-pe"><button type="button" class="botao" id="dlg-cancela">Fechar</button></div>')};
  D.abrirDlg('Importar senhas (planilha)','<div class="dlg-corpo"><p id="cf-prog">Importando… 0 de '+L.length+'</p></div>');await envia(0)}
var ultimoArq=null; function importarDe(f){importar(f||ultimoArq)}

// ---------- ZIP dos certificados válidos (sem nenhuma senha), para enviar ao departamento fiscal ----------
async function baixaZip(){
  var L=(est.vis||linhasCert()||[]).filter(function(x){var c=vigente(x.o);return x.o.real&&c&&!c.semArq&&x.f.dias!==null&&x.f.dias>=0});
  if(!L.length){D.avisar('Nenhum certificado válido com arquivo nesta lista.');return}
  D.avisar('Montando o ZIP com '+L.length+' certificados…');
  try{var Z=window.JSZip||await new Promise(function(ok,no){var sc=document.createElement('script');sc.src='vendor/jszip/jszip.min.js';sc.onload=function(){ok(window.JSZip)};sc.onerror=no;document.head.appendChild(sc)});var z=new Z();
    for(var i=0;i<L.length;i++){var c=vigente(L[i].o),r=await D.api('arquivo',{documento_id:c.id},TAPI),buf=await (await fetch(r.url)).arrayBuffer();z.file(r.nome||('certificado_'+i+'.pfx'),buf)}
    z.file('LEIA-ME.txt','Certificados digitais válidos em '+D.dt(T.hoje)+' ('+L.length+' empresas). As senhas não estão neste arquivo: peça ao Departamento de Operações.');
    var blob=await z.generateAsync({type:'blob'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='certificados_validos_'+T.hoje+'.zip';document.body.appendChild(a);a.click();a.remove();D.avisar('ZIP baixado: '+L.length+' certificados, sem senhas.')}
  catch(x){D.avisar(x.message||'Não foi possível montar o ZIP.')}}

// ---------- registro no sistema ----------
var TELAS={'doc-certificados':telaCert,'doc-acessos':telaAcessos};
var tEspera=null;
function render(){var t=D.estado.tela,f=TELAS[t];if(f){$('#tela').innerHTML=f();
  // os dados vêm de duas funções; enquanto faltar uma, tenta de novo (a ordem de chegada varia)
  clearTimeout(tEspera);if(!linhasCert()||(t==='doc-acessos'&&!AC))tEspera=setTimeout(function(){if(D.estado.tela===t)render()},400)}else if(A().render)A().render()}
Object.keys(TELAS).forEach(function(t){M.telas[t]={render:render,abrir:function(rec){render();if(!A().est.p&&A().carregaPainel)A().carregaPainel().then(render)}}});
var ROT={nfse:'NFS-e',cert:'Senha do certificado',ecac:'eCAC',lic0:'Portal da Vigilância (exemplo)',lic1:'Portal dos Bombeiros (exemplo)'};
M.cliques.push(function(b){
  if(b.dataset.certIr!==undefined){return false}
  if(b.dataset.certSit!==undefined){est.sit=b.dataset.certSit;render();return true}
  if(b.dataset.certAsit!==undefined){est.aSit=b.dataset.certAsit;render();return true}
  if(b.id==='cert-csv'){var q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
    var t='Unidade;Razão social;CNPJ;UF;Validade do certificado;Dias;Situação;Cartão CNPJ;Contrato social;Pendências\n'+(est.vis||[]).map(function(x){var ct=x.o.contrato[x.o.contrato.length-1];return [x.u.nome,x.o.razao,x.o.cnpj,x.u.uf,x.f.val?D.dt(x.f.val):'',x.f.dias===null?'':x.f.dias,x.f.rot,x.o.cartao?D.dt(x.o.cartao.emissao):'',ct?D.dt(ct.emissao):'',x.p.join(', ')].map(q).join(';')}).join('\n');
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'}));a.download='certificados.csv';document.body.appendChild(a);a.click();a.remove();return true}
  if(b.dataset.certArq){D.api('arquivo',{documento_id:b.dataset.certArq},TAPI).then(function(r){var a=document.createElement('a');a.href=r.url;a.download=r.nome||'';document.body.appendChild(a);a.click();a.remove()}).catch(function(x){D.avisar(x.message)});return true}
  if(b.dataset.certT==='zip'){baixaZip();return true}
  if(b.dataset.certAnx){var tp=b.dataset.certAnx,eid=b.dataset.emp,e0=T&&T.empresas.filter(function(x){return x.id===eid})[0]||{};
    var TT={certificado:'Anexar certificado digital',cartao_cnpj:'Anexar cartão CNPJ',contrato_social:'Anexar contrato social ou alteração'}[tp];
    var dt=function(id){return '<input class="ent" type="date" id="'+id+'">'};
    D.abrirDlg(TT+' – '+(e0.razao_social||''),'<form id="f-cert-anx" data-emp="'+esc(eid)+'" data-tipo="'+tp+'" novalidate><div class="dlg-corpo">'+
      D.campo('Arquivo','<input class="ent" type="file" id="ax-arq" accept="'+(tp==='certificado'?'.pfx,.p12':'.pdf,application/pdf')+'">')+D.campo('Data de emissão',dt('ax-em'))+
      (tp==='certificado'?D.campo('Validade',dt('ax-va'))+D.campo('Titular','<input class="ent" id="ax-tit" maxlength="200" value="'+esc(e0.razao_social||'')+'">')+D.campo('CNPJ do certificado','<input class="ent" id="ax-cnpj" maxlength="20" value="'+esc(fmtDoc(e0.cnpj_cpf))+'">'):'')+
      (tp==='contrato_social'?D.campo('Qual documento','<input class="ent" id="ax-rot" maxlength="60" placeholder="Ex.: 2ª alteração">'):'')+
      '<p class="fraco">O documento atual vai para o histórico'+(tp==='certificado'?' como “Vencido/Substituído”':'')+'. Nada é apagado.</p>'+D.rodapeDlg('Anexar'));return true}
  if(b.dataset.certT){D.avisar(b.dataset.certT==='zip'?'Prévia de teste: o ZIP terá só os arquivos .pfx dos certificados válidos, sem nenhuma senha.':'Prévia de teste: nada é gravado nem baixado.');return true}
  if(b.dataset.certVer){var id=b.dataset.certVer;cofre('senha_mostrar',{acesso_id:id},function(r){est.mostrar[id]=r.senha;AC&&(AC.vistas=null);var re=function(){render();if(A().render&&D.estado.tela==='doc-ficha')A().render()};re();
      setTimeout(function(){delete est.mostrar[id];re()},30000);D.api('acessos_lista',{},TAPI).then(function(x){if(AC)AC.vistas=x.vistas})});return true}
  if(b.dataset.certAlt){var a2=AC&&AC.acessos.filter(function(x){return x.id===b.dataset.certAlt})[0];if(!a2)return true;
    D.abrirDlg('Alterar acesso – '+(TIPN[a2.tipo]||a2.tipo)+(a2.nome?' – '+a2.nome:''),'<form id="f-cofre-alt" data-id="'+esc(a2.id)+'" novalidate><div class="dlg-corpo">'+
      D.campo('Endereço do portal','<input class="ent" id="cf-url" maxlength="500" value="'+esc(a2.url||'')+'">')+D.campo('Login','<input class="ent" id="cf-login" maxlength="200" value="'+esc(a2.login||'')+'" autocomplete="off">')+
      D.campo('Situação','<select class="ent" id="cf-sit">'+D.opt('','—',a2.situacao||'')+D.opt('funcionando','Funcionando',a2.situacao||'')+D.opt('problema','Com problema',a2.situacao||'')+D.opt('sem_acesso','Sem acesso',a2.situacao||'')+'</select>')+
      D.campo('Observação','<input class="ent" id="cf-obs" maxlength="500" value="'+esc(a2.obs||'')+'">')+
      D.campo('Senha nova (deixe em branco para manter)','<input class="ent" id="cf-senha" type="password" maxlength="200" autocomplete="new-password">')+
      D.campo('Justificativa','<textarea class="ent" id="cf-just" maxlength="500" placeholder="Por que esta alteração? Vai para o histórico (sem a senha)."></textarea>')+D.rodapeDlg('Salvar'));return true}
  if(b.dataset.certImp){D.abrirDlg('Importar senhas (planilha)','<div class="dlg-corpo"><p>Escolha a planilha de controle (aba “Acessos”). Ela é lida aqui no seu computador; cada senha vai embaralhada direto para o cofre. No fim aparece só o resumo, sem nenhuma senha.</p>'+D.campo('Planilha (.xlsx)','<input class="ent" type="file" id="cf-xlsx" accept=".xlsx">')+'</div>');return true}
  return false;
});
// o cartão do Início usa data-doc-ir; os filtros da tela Certificados e Acessos são lidos aqui
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-doc-ir^="doc-certificados"],[data-doc-ir^="doc-acessos"]');if(!b)return;
  var q=b.dataset.docIr.split(':');if(q[0]==='doc-certificados')est.sit=q[1]||'';else est.aSit=q[1]||''},true);
M.mudancas.push(function(t){
  if(t.id==='cf-xlsx'&&t.files&&t.files[0]){ultimoArq=t.files[0];importar(t.files[0]);return true}
  if(t.id==='cert-uf'){est.uf=t.value;render();return true} if(t.id==='cert-sit'){est.sit=t.value;render();return true} if(t.id==='cert-socio'){est.socio=t.value;render();return true}
  if(t.id==='cert-auf'){est.aUf=t.value;render();return true} if(t.id==='cert-asit'){est.aSit=t.value;render();return true}
});
M.envios.push(function(e){var id=e.target.id,v=function(x){var el=document.getElementById(x);return el?el.value:''};
  if(id==='f-cert-anx'){e.preventDefault();var f=(document.getElementById('ax-arq').files||[])[0],tp=e.target.dataset.tipo,eid=e.target.dataset.emp;
    if(!f){D.erroDlg('Escolha o arquivo.');return true} if(!v('ax-em')){D.erroDlg('Informe a data de emissão.');return true} if(tp==='certificado'&&!v('ax-va')){D.erroDlg('Informe a validade do certificado.');return true}
    var bt=e.target.querySelector('button[type=submit]');if(bt){bt.disabled=true;bt.textContent='Enviando…'}
    D.api('carga_url',{empresa_id:eid,tipo:tp,nome:f.name},TAPI).then(function(u){return fetch(u.url,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream'},body:f}).then(function(r){if(!r.ok)throw new Error('Falha no envio do arquivo.');return u})})
      .then(function(u){return D.api('documento_anexar',{empresa_id:eid,tipo:tp,path:u.path,nome:f.name,tamanho:f.size,emissao:v('ax-em'),validade:v('ax-va'),titular:v('ax-tit'),cnpj_certificado:v('ax-cnpj'),rotulo:tp==='cartao_cnpj'?'Cartão CNPJ':tp==='certificado'?'Certificado atual':(v('ax-rot')||'Contrato social')},TAPI)})
      .then(function(r){D.fecharDlg();D.avisar(r.mensagem);T=null;CACHE={};carregaT()}).catch(function(x){if(bt){bt.disabled=false;bt.textContent='Anexar'}D.erroDlg(x.message)});return true}
  if(id==='f-cofre-mfa'){e.preventDefault();var c=v('cf-cod').replace(/\D/g,'');if(c.length!==6){D.erroDlg('Digite os 6 números do aplicativo.');return true}
    SB().auth.mfa.challengeAndVerify({factorId:mfa.fator,code:c}).then(function(r){if(r.error){D.erroDlg('Código não confere. Espere o próximo código e tente de novo.');return}D.fecharDlg();var d=mfa.depois;mfa.depois=null;if(d)d()});return true}
  if(id==='f-cofre-alt'){e.preventDefault();var just=v('cf-just').trim();if(just.length<5){D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');return true}
    var dados={acesso_id:e.target.dataset.id,url:v('cf-url').trim()||null,login:v('cf-login').trim()||null,situacao:v('cf-sit')||null,obs:v('cf-obs').trim()||null,senha:v('cf-senha'),justificativa:just};
    cofre('acesso_salvar',dados,function(r){D.fecharDlg();D.avisar(r.mensagem);AC=null;carregaAc()});return true}
  return false});
var tB;document.addEventListener('input',function(e){if(e.target.id!=='cert-busca')return;est.busca=e.target.value;clearTimeout(tB);tB=setTimeout(function(){var pos=e.target.selectionStart;render();var i=$('#cert-busca');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)});
})();
