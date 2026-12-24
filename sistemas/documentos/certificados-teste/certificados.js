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
        ap=L.filter(function(x){return x.o.acessos.nfse.sit!=='funcionando'}).length;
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
      lin('Certificado digital'+(c?'<span class="fraco doc-sub">Titular: '+esc(c.titular)+' · CNPJ '+esc(c.cnpj)+'</span>':''),tagF(f),c&&c.emissao,c&&c.validade,c&&c.arquivo,c?bt(c,'Baixar'):(P.conferir?'<button type="button" class="botao mini" data-cert-t="1">Anexar</button>':''))+
      o.cert.filter(function(x){return x.sit!=='vigente'}).map(function(x){return lin('<span class="fraco">Certificado anterior</span>',D.tag(['Vencido/Substituído','n']),x.emissao,x.validade,x.arquivo,bt(x,'Baixar'))}).join('')+
      lin('Cartão CNPJ',o.cartao?D.tag(['Enviado','s']):D.tag(['Pendente','d']),o.cartao&&o.cartao.emissao,null,o.cartao&&o.cartao.arquivo,o.cartao?bt(o.cartao,'Ver'):(P.conferir?'<button type="button" class="botao mini" data-cert-t="1">Anexar</button>':''))+
      (o.contrato.length?o.contrato.slice().reverse().map(function(x,i){return lin('Contrato social – '+esc(x.rot),i===0?D.tag(['Vigente','s']):D.tag(['Histórico','n']),x.emissao,null,x.arquivo,bt(x,'Ver'))}).join(''):lin('Contrato social e alterações',D.tag(['Pendente','d']),null,null,null,P.conferir?'<button type="button" class="botao mini" data-cert-t="1">Anexar</button>':''))+
      '</tbody></table></div>'+(P.conferir?'<div class="doc-pe"><span class="fraco">Ao anexar um certificado novo, o atual passa para o histórico como “Vencido/Substituído”. Nada é apagado.</span><button type="button" class="botao sec" data-cert-t="1">Anexar certificado novo</button></div>':'')+'</section>';
    if(P.conferir) h+=blocoAcessos(u,o);
    return h;
  }
};

// ---------- bloco "Acessos" (somente Operações) ----------
var SITN={funcionando:['Funcionando','s'],problema:['Com problema','a'],sem_acesso:['Sem acesso','d']};
function senha(chave){var v=est.mostrar[chave];return v?'<code class="doc-senha">'+esc(v)+'</code> <span class="fraco">(some em 30 s)</span>':'<code class="doc-senha">••••••••</code> <button type="button" class="link" data-cert-ver="'+esc(chave)+'">Mostrar por 30 segundos</button>'}
function blocoAcessos(u,o){var a=o.acessos,k=function(s){return u.id+'|'+s};
  return '<details class="sec doc-cat" open><summary class="sh"><h2>Acessos</h2><span class="q">Somente Operações · senhas mascaradas</span></summary>'+
    '<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Acesso</th><th>Situação</th><th>Endereço / login</th><th>Senha</th><th></th></tr></thead><tbody>'+
    '<tr><td class="c1">NFS-e (prefeitura)</td><td class="cl">'+D.tag(SITN[a.nfse.sit])+'</td><td class="cl"><span class="doc-sub">'+esc(a.nfse.portal)+'</span>Login: '+esc(a.nfse.login)+'</td><td class="cl">'+senha(k('nfse'))+'</td><td class="cl r"><button type="button" class="botao sec mini" data-cert-alt="'+esc(u.id)+'|nfse">Alterar</button></td></tr>'+
    '<tr><td class="c1">Senha do certificado digital</td><td class="cl">—</td><td class="cl">—</td><td class="cl">'+senha(k('cert'))+'</td><td class="cl r"><button type="button" class="botao sec mini" data-cert-alt="'+esc(u.id)+'|cert">Alterar</button></td></tr>'+
    '<tr><td class="c1">eCAC / Receita Federal</td><td class="cl">—</td><td class="cl">Login: '+esc(a.ecac.login)+(a.ecac.obs?'<span class="fraco doc-sub">'+esc(a.ecac.obs)+'</span>':'')+'</td><td class="cl">'+senha(k('ecac'))+'</td><td class="cl r"><button type="button" class="botao sec mini" data-cert-alt="'+esc(u.id)+'|ecac">Alterar</button></td></tr>'+
    a.lic.portais.map(function(p,i){return '<tr><td class="c1">Licenciamento – '+esc(p.nome)+'</td><td class="cl">'+(i===0?esc(a.lic.sit):'')+'</td><td class="cl"><span class="doc-sub">'+esc(p.url)+'</span>Login: '+esc(p.login)+'</td><td class="cl">'+senha(k('lic'+i))+'</td><td class="cl r"><button type="button" class="botao sec mini" data-cert-alt="'+esc(u.id)+'|lic'+i+'">Alterar</button></td></tr>'}).join('')+
    '</tbody></table></div><dl class="kv kv3">'+D.kvi('Serviços de licenciamento',esc(a.lic.servicos))+D.kvi('Escritório contábil',esc(a.contab.nome))+D.kvi('Contato do escritório',esc(a.contab.email)+' · '+esc(a.contab.tel))+'</dl></details>';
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
function telaAcessos(){
  var P=perm(); if(!P.conferir) return D.titulo('Acessos','','')+'<p class="vazio">Esta tela é só do Departamento de Operações.</p>';
  var L=linhasCert(), h=D.titulo('Acessos','','Portais, logins e senhas de cada empresa. Senhas sempre mascaradas; cada vez que uma senha é mostrada fica registrado quem, quando e de qual empresa.')+AVISOf();
  if(!L) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var V=L.filter(function(x){if(est.aSit==='prob'&&x.o.acessos.nfse.sit==='funcionando')return false;if(est.aUf&&x.u.uf!==est.aUf)return false;return true});
  var ufs=[];L.forEach(function(x){if(x.u.uf&&ufs.indexOf(x.u.uf)<0)ufs.push(x.u.uf)});ufs.sort();
  var np=L.filter(function(x){return x.o.acessos.nfse.sit!=='funcionando'}).length;
  h+='<div class="cards"><button type="button" class="card'+(est.aSit?'':' doc-on')+'" style="--c:var(--gray)" data-cert-asit=""><span class="ac">Empresas</span><span class="nums"><span class="v">'+L.length+'</span><span class="val">empresas</span></span></button>'+
    '<button type="button" class="card'+(np?'':' zero')+(est.aSit==='prob'?' doc-on':'')+'" style="--c:var(--red)" data-cert-asit="prob"><span class="ac">Acessos com problema</span><span class="nums"><span class="v">'+np+'</span><span class="val">empresas</span></span></button></div>';
  h+='<div class="filtros">'+D.campo('UF','<select class="sel" id="cert-auf">'+D.opt('','Todas',est.aUf)+ufs.map(function(u){return D.opt(u,u,est.aUf)}).join('')+'</select>')+D.campo('Situação','<select class="sel" id="cert-asit">'+D.opt('','Todas',est.aSit)+D.opt('prob','Com problema ou sem acesso',est.aSit)+'</select>')+'<span class="contagem">'+D.plural(V.length,'empresa','empresas')+'</span></div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Empresa</th><th>NFS-e</th><th>Portal da NFS-e</th><th>Licenciamento</th><th>Escritório contábil</th><th></th></tr></thead><tbody>'+
    V.map(function(x){var a=x.o.acessos;return '<tr class="lp" data-doc-u="'+esc(x.u.id)+'" tabindex="0"><td class="c1"><b>'+esc(x.u.nome)+'</b><span class="fraco doc-sub">'+esc(x.o.razao)+'</span></td><td class="cl">'+D.tag(SITN[a.nfse.sit])+'</td><td class="cl fraco">'+esc(a.nfse.portal)+'</td><td class="cl">'+esc(a.lic.sit)+'</td><td class="cl">'+esc(a.contab.nome)+'</td><td class="cl r"><button type="button" class="botao sec mini" data-doc-u="'+esc(x.u.id)+'">Abrir</button></td></tr>'}).join('')+'</tbody></table></div>';
  h+='<details class="sec doc-cat"><summary class="sh"><h2>Registro de senhas mostradas</h2><span class="q">'+D.plural(est.vistas.length,'registro','registros')+' nesta prévia</span></summary>'+(est.vistas.length?'<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Quando</th><th>Quem</th><th>Empresa</th><th>Acesso</th></tr></thead><tbody>'+est.vistas.map(function(v){return '<tr><td class="c1 num">'+esc(v.q)+'</td><td class="cl">'+esc(v.quem)+'</td><td class="cl">'+esc(v.emp)+'</td><td class="cl">'+esc(v.ac)+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="vazio">Nenhuma senha mostrada ainda.</p>')+'</details>';
  return h;
}

// ---------- registro no sistema ----------
var TELAS={'doc-certificados':telaCert,'doc-acessos':telaAcessos};
function render(){var t=D.estado.tela,f=TELAS[t];if(f)$('#tela').innerHTML=f();else if(A().render)A().render()}
Object.keys(TELAS).forEach(function(t){M.telas[t]={render:render,abrir:function(rec){render();if(!A().est.p&&A().carregaPainel)A().carregaPainel().then(render)}}});
var ROT={nfse:'NFS-e',cert:'Senha do certificado',ecac:'eCAC',lic0:'Portal da Vigilância (exemplo)',lic1:'Portal dos Bombeiros (exemplo)'};
M.cliques.push(function(b){
  if(b.dataset.certIr!==undefined){return false}
  if(b.dataset.certSit!==undefined){est.sit=b.dataset.certSit;render();return true}
  if(b.dataset.certAsit!==undefined){est.aSit=b.dataset.certAsit;render();return true}
  if(b.id==='cert-csv'){var q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
    var t='Unidade;Razão social;CNPJ;UF;Validade do certificado;Dias;Situação;Cartão CNPJ;Contrato social;Pendências\n'+(est.vis||[]).map(function(x){var ct=x.o.contrato[x.o.contrato.length-1];return [x.u.nome,x.o.razao,x.o.cnpj,x.u.uf,x.f.val?D.dt(x.f.val):'',x.f.dias===null?'':x.f.dias,x.f.rot,x.o.cartao?D.dt(x.o.cartao.emissao):'',ct?D.dt(ct.emissao):'',x.p.join(', ')].map(q).join(';')}).join('\n');
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/csv'}));a.download='certificados_ficticio.csv';document.body.appendChild(a);a.click();a.remove();return true}
  if(b.dataset.certArq){D.api('arquivo',{documento_id:b.dataset.certArq},TAPI).then(function(r){var a=document.createElement('a');a.href=r.url;a.download=r.nome||'';document.body.appendChild(a);a.click();a.remove()}).catch(function(x){D.avisar(x.message)});return true}
  if(b.dataset.certT){D.avisar(b.dataset.certT==='zip'?'Prévia de teste: o ZIP terá só os arquivos .pfx dos certificados válidos, sem nenhuma senha.':'Prévia de teste: nada é gravado nem baixado.');return true}
  if(b.dataset.certVer){var c=b.dataset.certVer,p=c.split('|'),u=(A().est.f&&A().est.f.unidade)||{};
    est.mostrar[c]='senha-ficticia-'+String(hash(c)%9000+1000);
    var eu=(D.eu&&D.eu())||{};est.vistas.unshift({q:new Date().toLocaleString('pt-BR'),quem:eu.nome||'Operações',emp:u.nome||'',ac:ROT[p[1]]||p[1]});
    if(A().render)A().render();setTimeout(function(){delete est.mostrar[c];if(A().render&&D.estado.tela==='doc-ficha')A().render()},30000);return true}
  if(b.dataset.certAlt){D.dialogo?0:0;var p2=b.dataset.certAlt.split('|');
    var dlg=document.getElementById('dlg');if(!dlg){D.avisar('Prévia de teste: alterar exige justificativa; a senha nova não vai para o histórico.');return true}
    D.avisar('Prévia de teste: para alterar ('+(ROT[p2[1]]||p2[1])+') será pedida a senha nova e uma justificativa. O histórico registra quem e quando, sem a senha.');return true}
  return false;
});
// o cartão do Início usa data-doc-ir; os filtros da tela Certificados e Acessos são lidos aqui
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-doc-ir^="doc-certificados"],[data-doc-ir^="doc-acessos"]');if(!b)return;
  var q=b.dataset.docIr.split(':');if(q[0]==='doc-certificados')est.sit=q[1]||'';else est.aSit=q[1]||''},true);
M.mudancas.push(function(t){
  if(t.id==='cert-uf'){est.uf=t.value;render();return true} if(t.id==='cert-sit'){est.sit=t.value;render();return true} if(t.id==='cert-socio'){est.socio=t.value;render();return true}
  if(t.id==='cert-auf'){est.aUf=t.value;render();return true} if(t.id==='cert-asit'){est.aSit=t.value;render();return true}
});
var tB;document.addEventListener('input',function(e){if(e.target.id!=='cert-busca')return;est.busca=e.target.value;clearTimeout(tB);tB=setTimeout(function(){var pos=e.target.selectionStart;render();var i=$('#cert-busca');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)});
})();
