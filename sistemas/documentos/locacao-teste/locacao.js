/* Documentos regulatórios — Locação (PRÉVIA DE TESTE, 31/12/2026).
   Pedido do dono: a planilha de acompanhamento contratual dentro do sistema. O financeiro lança os pagamentos mês a mês
   com comprovante; a contabilidade consulta e informa IR retido e EFD-Reinf; Operações corrige os dados do contrato.
   Lê e grava só a área de teste (função locacao-teste-api). Telas: doc-locacao (lista) e doc-locacao-u (ficha). */
(function(){
'use strict';
var D=window.DH, M=D.MOD, esc=D.esc, $=function(s){return document.querySelector(s)};
var LAPI=D.docApi.replace('documentos-api','locacao-teste-api');
var est={busca:'',sit:'',pend:'',P:null,U:null,uid:null,carregando:false};
var PAPEL={operacoes:'Operações',financeiro:'Financeiro',contabilidade:'Contabilidade'};
var hoje=function(){return (est.P&&est.P.hoje)||new Date().toISOString().slice(0,10)};
var brl=function(v){if(v===null||v===undefined||v==='')return '—';var n=Number(v);return 'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})};
var mes=function(iso){if(!iso)return '—';var s=String(iso).slice(0,7).split('-');return s[1]+'/'+s[0]};
var dt=function(v){return v?D.dt(String(v).slice(0,10)):'—'};
// primeiro valor em R$ de um texto da planilha (ex.: "R$ 0.000,00 – ...")
function valorTexto(t){var m=/R\$\s*([\d.]+,\d{2})/.exec(String(t||''));return m?D.numBR(m[1]):null}
function selContrato(t){t=String(t||'');if(/^Não temos|^Não –|abertura/i.test(t))return [t.indexOf('abertura')>=0?'Em abertura':'Sem contrato','d'];if(/INCOMPLETO|ERRO/.test(t))return ['Incompleto','a'];return ['Completo','s']}
function selAditivo(t){t=String(t||'');var r=t.split(' –')[0];if(/^Sim/.test(t))return [/já feito/.test(t)?'Aditivo em assinatura':/já autorizado/.test(t)?'Aditivo já autorizado':'Precisa de aditivo','d'];if(/^Basta/.test(t))return ['Basta comunicação','a'];if(/^Correção/.test(t))return [r,'a'];if(/^Pedir/.test(t))return ['Pedir contrato','d'];if(/^Não se aplica/.test(t))return ['Não se aplica','n'];return [r||'—','s']}

function carregaP(){if(est.carregando)return;est.carregando=true;D.api('painel',{},LAPI).then(function(r){est.P=r;est.carregando=false;render()}).catch(function(x){est.carregando=false;est.erro=x.message;render()})}
function carregaU(id){est.uid=id;est.U=null;render();D.api('unidade',{unidade_id:id},LAPI).then(function(r){if(est.uid===id){est.U=r;render()}}).catch(function(x){est.erro=x.message;render()})}

function linhas(){
  var P=est.P,fin={},pag={},loc={},arq={};P.financeiro.forEach(function(f){fin[f.unidade_id]=f});P.pagamentos.forEach(function(p){pag[p.unidade_id]=p});P.locadores.forEach(function(l){loc[l.unidade_id]=l.n});P.arquivos.forEach(function(a){(arq[a.unidade_id]=arq[a.unidade_id]||[]).push(a)});
  return P.contratos.filter(function(c){return !D.estado.unidade||c.unidade_id===D.estado.unidade}).map(function(c){var d=c.dados||{},p=pag[c.unidade_id]||null,f=fin[c.unidade_id]||null;
    var reaj=valorTexto(d['Aluguel reajustado (cálculo)']),ult=p&&p.ultimo_aluguel!=null?Number(p.ultimo_aluguel):null,pend=[];
    var semContrato=/^Não temos|^Não –/.test(d['Temos o contrato?']||'');
    if(!semContrato){if(!p)pend.push('sem pagamento lançado');else if(p.com_comp<p.n)pend.push((p.n-p.com_comp)+' sem comprovante');
      if(p&&p.com_fiscal<p.n)pend.push((p.n-p.com_fiscal)+' sem IR/Reinf');
      if(reaj&&ult!==null&&ult+1<reaj)pend.push('pago abaixo do reajustado');
      if(!f)pend.push('dados de pagamento em branco')}
    return {c:c,d:d,p:p,f:f,loc:loc[c.unidade_id]||0,arq:arq[c.unidade_id]||[],reaj:reaj,ult:ult,pend:pend,semContrato:semContrato}});
}

function telaLista(){
  var P=est.P,h=D.titulo('Locação',P?'<button type="button" class="botao sec" id="loc-csv">Exportar planilha</button>':'','Acompanhamento dos contratos de locação: o que cada contrato prevê, os pagamentos lançados pelo financeiro e o IR/EFD-Reinf informado pela contabilidade.'+(P?' Você entra como <b>'+esc(PAPEL[P.papel]||'')+'</b>.':''));
  if(est.erro&&!P)return h+'<p class="vazio">'+esc(est.erro)+'</p>';
  if(!P){carregaP();return h+'<p class="vazio">Carregando…</p>'}
  var L=linhas(),q=est.busca.toLowerCase();
  var n=function(f){return L.filter(f).length};
  h+='<div class="cards">'+[
    ['Precisam de aditivo','--red',n(function(l){return /^Sim/.test(l.d['Precisa de aditivo?']||'')}),'pend:aditivo','Contrato em nome do sócio ou de outra unidade'],
    ['Basta comunicação','--amber',n(function(l){return /^Basta/.test(l.d['Precisa de aditivo?']||'')}),'pend:comunicacao','O contrato já autoriza; falta comunicar o locador'],
    ['Sem pagamento lançado','--amber',n(function(l){return !l.semContrato&&!l.p}),'pend:sempag','O financeiro ainda não lançou nenhum mês'],
    ['Pago abaixo do reajustado','--red',n(function(l){return l.pend.indexOf('pago abaixo do reajustado')>=0}),'pend:reaj','Último aluguel pago menor que o calculado'],
    ['Sem contrato no sistema','--gray',n(function(l){return l.semContrato}),'pend:semcont','Pedir o contrato à unidade']
  ].map(function(k){return '<button type="button" class="card" style="--c:var('+k[1]+')" data-loc-f="'+k[3]+'"><span class="ac">'+esc(k[0])+'</span><span class="nums"><span class="v">'+k[2]+'</span></span><span class="det">'+esc(k[4])+'</span></button>'}).join('')+'</div>';
  var V=L.filter(function(l){
    if(q&&[l.c.unidade_nome,l.d['Razão social'],l.d['CNPJ'],l.d['Locador']].join(' ').toLowerCase().indexOf(q)<0)return false;
    var a=l.d['Precisa de aditivo?']||'';
    if(est.pend==='aditivo')return /^Sim/.test(a); if(est.pend==='comunicacao')return /^Basta/.test(a);
    if(est.pend==='sempag')return !l.semContrato&&!l.p; if(est.pend==='reaj')return l.pend.indexOf('pago abaixo do reajustado')>=0;
    if(est.pend==='semcont')return l.semContrato; if(est.pend==='qualquer')return l.pend.length>0;
    return true});
  est.vis=V;
  h+='<div class="filtros"><label class="campo c-busca"><span>Buscar</span><input class="busca" id="loc-busca" type="search" placeholder="Unidade, razão social, CNPJ, locador" value="'+esc(est.busca)+'"></label>'+
    D.campo('Mostrar','<select class="sel" id="loc-pend">'+D.opt('','Todas',est.pend)+D.opt('qualquer','Com alguma pendência',est.pend)+D.opt('aditivo','Precisam de aditivo',est.pend)+D.opt('comunicacao','Basta comunicação',est.pend)+D.opt('sempag','Sem pagamento lançado',est.pend)+D.opt('reaj','Pago abaixo do reajustado',est.pend)+D.opt('semcont','Sem contrato no sistema',est.pend)+'</select>')+
    '<span class="contagem">'+D.plural(V.length,'unidade','unidades')+'</span></div>';
  h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Unidade</th><th>Contrato</th><th>Aditivo</th><th>Aluguel no contrato</th><th>Reajustado (cálculo)</th><th>Último pago</th><th>Pagamentos</th><th>Próximo reajuste</th><th>Pendências</th></tr></thead><tbody>'+
    V.map(function(l){var sc=selContrato(l.d['Temos o contrato?']),sa=selAditivo(l.d['Precisa de aditivo?']),p=l.p;
      return '<tr class="lp" data-loc-u="'+esc(l.c.unidade_id)+'" tabindex="0"><td class="c1"><b>'+esc(l.c.unidade_nome)+'</b><span class="fraco doc-sub">'+esc(l.d['Razão social']||'')+'</span></td>'+
        '<td class="cl">'+D.tag(sc)+'</td><td class="cl">'+D.tag(sa)+'</td>'+
        '<td class="cl"><span class="rot-m">Aluguel: </span>'+esc(String(l.d['Aluguel mensal']||'—').split(';')[0].slice(0,60))+'</td>'+
        '<td class="cl num"><span class="rot-m">Reajustado: </span>'+(l.reaj?brl(l.reaj):'<span class="fraco">sem reajuste</span>')+'</td>'+
        '<td class="cl num"><span class="rot-m">Último pago: </span>'+(p?brl(p.ultimo_total)+'<span class="fraco doc-sub">'+mes(p.ultima)+'</span>':'<span class="fraco">—</span>')+'</td>'+
        '<td class="cl num"><span class="rot-m">Pagamentos: </span>'+(p?p.n+' '+(p.n===1?'mês':'meses')+'<span class="fraco doc-sub">'+p.com_comp+' com comprovante</span>':'<span class="fraco">nenhum</span>')+'</td>'+
        '<td class="cl"><span class="rot-m">Próximo reajuste: </span>'+esc(String(l.d['Próximo reajuste']||'—').split(' –')[0])+'</td>'+
        '<td class="cl">'+(l.pend.length?l.pend.map(function(x){return '<span class="selo '+(/abaixo|sem pagamento/.test(x)?'d':'a')+'">'+esc(x)+'</span>'}).join(' '):D.tag(['ok','s']))+'</td></tr>'}).join('')+
    (V.length?'':'<tr><td colspan="9" class="vazio">Nenhuma unidade com esse filtro.</td></tr>')+'</tbody></table></div>';
  return h;
}

// meses esperados: do 1º pagamento (informado pelo financeiro ou o 1º lançado) até o mês atual
function mesesEsperados(U){
  var ini=(U.financeiro&&U.financeiro.primeiro_pagamento)||null,lanc=U.pagamentos.map(function(p){return String(p.competencia).slice(0,7)});
  if(!ini&&lanc.length)ini=lanc[lanc.length-1]+'-01'; if(!ini)return lanc;
  var out=[],y=+String(ini).slice(0,4),m=+String(ini).slice(5,7),h=hoje(),fy=+h.slice(0,4),fm=+h.slice(5,7);
  while(y<fy||(y===fy&&m<=fm)){out.push(y+'-'+String(m).padStart(2,'0'));m++;if(m>12){m=1;y++}if(out.length>120)break}
  lanc.forEach(function(x){if(out.indexOf(x)<0)out.push(x)});return out.sort().reverse();
}
var GRUPOS=[['Situação do contrato',['Temos o contrato?','Assinaturas que faltam','Precisa de aditivo?','Locatário hoje','Como está no contrato','Locador','Locador PF ou PJ','Cláusula de cessão / transferência','O que pedir','Andamento']],
  ['Valores e prazos',['Aluguel mensal','Carência','Data do 1º pagamento','Vencimento e forma de pagamento','Reajuste','Reajustes que já deveriam ter sido aplicados (até 30/12/2026)','Aluguel reajustado (cálculo)','Próximo reajuste','Garantia','Encargos (IPTU, condomínio, seguro, contas)','Multa','Observações sobre valores','Onde está no contrato']],
  ['Empresa',['Razão social','CNPJ','Nome fantasia']]];

function telaFicha(){
  var U=est.U;
  if(!U)return D.titulo('Locação','','Carregando…')+'<p class="vazio">'+(est.erro?esc(est.erro):'Carregando…')+'</p>';
  var d=U.contrato.dados||{},pap=U.papel,op=pap==='operacoes',fi=pap==='financeiro'||op,ct=pap==='contabilidade'||op,f=U.financeiro;
  var h=D.titulo(U.contrato.unidade_nome,'<button type="button" class="botao sec" data-loc-voltar="1">Voltar à lista</button>','Locação · '+esc(d['Razão social']||'')+(d['CNPJ']?' · CNPJ '+esc(d['CNPJ']):'')+' · você entra como <b>'+esc(PAPEL[pap])+'</b>');
  h+='<div class="cards">'+[['Contrato',selContrato(d['Temos o contrato?'])],['Aditivo ou comunicação',selAditivo(d['Precisa de aditivo?'])]].map(function(k){return '<div class="card" style="--c:var(--blue);cursor:default"><span class="ac">'+esc(k[0])+'</span><span class="det">'+D.tag(k[1])+'</span></div>'}).join('')+
    '<div class="card" style="--c:var(--blue);cursor:default"><span class="ac">Aluguel reajustado (cálculo)</span><span class="nums"><span class="v" style="font-size:var(--f1)">'+esc(valorTexto(d['Aluguel reajustado (cálculo)'])?brl(valorTexto(d['Aluguel reajustado (cálculo)'])):'Sem reajuste')+'</span></span><span class="det">Próximo: '+esc(String(d['Próximo reajuste']||'—').split(' –')[0])+'</span></div></div>';
  // pagamentos
  var porMes={},comp={};U.pagamentos.forEach(function(p){porMes[String(p.competencia).slice(0,7)]=p});U.comprovantes.forEach(function(c){(comp[c.pagamento_id]=comp[c.pagamento_id]||[]).push(c)});
  var ME=mesesEsperados(U),reaj=valorTexto(d['Aluguel reajustado (cálculo)']);
  var tb='<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Competência</th><th>Pago em</th><th>Total pago</th><th>Aluguel / IPTU / cond. / taxa / outros</th><th>Pago por · para qual conta</th><th>Comprovantes</th><th>IR retido · DARF · EFD-Reinf</th><th></th></tr></thead><tbody>'+
    ME.map(function(m){var p=porMes[m];
      if(!p)return '<tr><td class="c1"><b>'+mes(m)+'</b></td><td class="cl" colspan="6"><span class="selo d">sem lançamento</span></td><td class="cl r">'+(fi?'<button type="button" class="botao mini" data-loc-pag="'+m+'">Lançar</button>':'')+'</td></tr>';
      var cs=comp[p.id]||[],temC=cs.some(function(c){return c.tipo==='comprovante'}),abaixo=reaj&&p.valor_aluguel!=null&&Number(p.valor_aluguel)+1<reaj;
      return '<tr><td class="c1"><b>'+mes(m)+'</b></td><td class="cl num"><span class="rot-m">Pago em: </span>'+dt(p.data_pagamento)+'</td><td class="cl num"><span class="rot-m">Total: </span><b>'+brl(p.valor_total)+'</b>'+(abaixo?'<span class="doc-sub"><span class="selo d">aluguel abaixo do reajustado</span></span>':'')+'</td>'+
        '<td class="cl num fraco">'+[p.valor_aluguel,p.valor_iptu,p.valor_condominio,p.valor_taxa_adm,p.valor_outros].map(brl).join(' / ')+'</td>'+
        '<td class="cl">'+esc(p.pago_por||'—')+'<span class="fraco doc-sub">'+esc(p.conta_destino||'')+'</span></td>'+
        '<td class="cl">'+(cs.length?cs.map(function(c){return '<button type="button" class="link" data-loc-arqc="'+esc(c.id)+'" title="'+esc(c.nome)+'">'+esc(c.tipo==='comprovante'?'Comprovante':c.tipo==='boleto'?'Boleto':c.tipo==='darf'?'DARF':'Arquivo')+'</button>'}).join(' · '):'')+(temC?'':' <span class="selo a">sem comprovante</span>')+
          ((fi||ct)?'<span class="doc-sub"><button type="button" class="link" data-loc-anx="'+esc(p.id)+'">Anexar</button></span>':'')+'</td>'+
        '<td class="cl">'+(p.ir_retido!=null||p.reinf_enviado!=null?brl(p.ir_retido)+' · '+dt(p.ir_darf_data)+' · '+(p.reinf_enviado===true?'enviado':p.reinf_enviado===false?'não enviado':'—'):'<span class="selo a">a informar</span>')+(ct?'<span class="doc-sub"><button type="button" class="link" data-loc-fis="'+esc(p.id)+'">Informar</button></span>':'')+'</td>'+
        '<td class="cl r">'+(fi?'<button type="button" class="botao sec mini" data-loc-pag="'+m+'">Corrigir</button>':'')+'</td></tr>'}).join('')+
    (ME.length?'':'<tr><td colspan="8" class="vazio">Nenhum pagamento lançado. '+(fi?'Informe a data do 1º pagamento em “Dados de pagamento” para o sistema mostrar todos os meses, ou lance o primeiro mês.':'')+'</td></tr>')+'</tbody></table></div>';
  h+=D.secao('loc-pag','Pagamentos mês a mês',D.plural(U.pagamentos.length,'lançado','lançados')+' · '+ME.filter(function(m){return !porMes[m]}).length+' sem lançamento',fi?'<button type="button" class="botao mini" data-loc-pag="novo">Lançar pagamento</button>':'',tb);
  // dados de pagamento
  var kv='<dl class="kv">'+D.kvi('1º pagamento (real)',dt(f&&f.primeiro_pagamento))+D.kvi('Comunicação ao locador',f&&f.comunicacao_feita!=null?(f.comunicacao_feita?'Feita em '+dt(f.comunicacao_data)+(f.comunicacao_por?' por '+esc(f.comunicacao_por):''):'Não feita'):'—')+
    D.kvi('Boleto em nome de',esc(f&&f.boleto_em_nome||'—'))+D.kvi('Pago para qual conta',esc(f&&f.conta_destino||'—'))+(f&&f.obs?D.kvi('Observação',esc(f.obs)):'')+'</dl>';
  h+=D.secao('loc-fin','Dados de pagamento (financeiro)',f?'atualizado por '+esc(f.atualizado_por||'')+' em '+dt(f.atualizado_em):'em branco',fi?'<button type="button" class="botao sec mini" data-loc-fin="1">'+(f?'Alterar':'Preencher')+'</button>':'','<div style="padding:10px 12px">'+kv+'</div>');
  // locadores
  h+=D.secao('loc-loc','Locadores',U.locadores.length?D.plural(U.locadores.length,'locador','locadores'):'a levantar nos contratos',op?'<button type="button" class="botao sec mini" data-loc-locn="1">Cadastrar locador</button>':'',
    U.locadores.length?'<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Nome</th><th>CPF/CNPJ</th><th>PF/PJ</th><th>Parte</th><th>Recebe por</th></tr></thead><tbody>'+U.locadores.map(function(l){return '<tr><td class="c1">'+esc(l.nome)+'</td><td class="cl num">'+esc(l.documento||'—')+'</td><td class="cl">'+esc(l.tipo||'—')+'</td><td class="cl num">'+(l.parte!=null?String(l.parte).replace('.',',')+'%':'—')+'</td><td class="cl">'+esc(l.recebe_por||'—')+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="vazio">Pelo contrato: '+esc(d['Locador']||'—')+' ('+esc(d['Locador PF ou PJ']||'—')+'). CPF/CNPJ e parte de cada um ainda a cadastrar.</p>');
  // contrato
  h+=D.secao('loc-arq','Arquivos do contrato',D.plural(U.arquivos.length,'arquivo','arquivos'),'',U.arquivos.length?'<ul class="lista-simples" style="margin:0;padding:10px 12px 10px 30px">'+U.arquivos.map(function(a){return '<li><button type="button" class="link" data-loc-arqk="'+esc(a.id)+'">'+esc(a.nome)+'</button></li>'}).join('')+'</ul>':'<p class="vazio">Nenhum contrato no sistema.</p>');
  GRUPOS.forEach(function(g,i){h+=D.secao('loc-g'+i,g[0],'',op&&i<2?'<button type="button" class="botao sec mini" data-loc-cor="'+i+'">Corrigir um dado</button>':'','<div style="padding:10px 12px"><dl class="kv" style="grid-template-columns:repeat(2,minmax(0,1fr))">'+g[1].map(function(k){return D.kvi(k,esc(d[k]||'—'))}).join('')+'</dl></div>')});
  h+=D.secao('loc-hist','Histórico',D.plural(U.historico.length,'registro','registros'),'',U.historico.length?'<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th></tr></thead><tbody>'+U.historico.map(function(x){return '<tr><td class="c1 num">'+D.dtHora(x.em)+'</td><td class="cl">'+esc(x.quem)+'</td><td class="cl"><b>'+esc(x.acao)+'</b><span class="fraco doc-sub">'+esc(x.detalhe||'')+'</span></td></tr>'}).join('')+'</tbody></table></div>':'<p class="vazio">Sem registros.</p>');
  return h;
}

// ---------- diálogos ----------
var ent=function(id,v,extra){return '<input class="ent" id="'+id+'" value="'+esc(v==null?'':v)+'" '+(extra||'')+'>'};
var dinheiro=function(id,v){return ent(id,v==null?'':Number(v).toFixed(2).replace('.',','),'inputmode="decimal" placeholder="0,00"')};
function dlgPag(m){var U=est.U,p=m&&m!=='novo'?U.pagamentos.filter(function(x){return String(x.competencia).slice(0,7)===m})[0]:null;
  D.abrirDlg((p?'Corrigir pagamento – ':'Lançar pagamento – ')+U.contrato.unidade_nome,'<form id="f-loc-pag" novalidate><div class="dlg-corpo">'+
    D.campo('Mês de competência (mês do aluguel)','<input class="ent" type="month" id="lp-comp" value="'+esc(m&&m!=='novo'?m:hoje().slice(0,7))+'"'+(p?' disabled':'')+'>')+
    D.campo('Data do pagamento','<input class="ent" type="date" id="lp-data" value="'+esc(p&&p.data_pagamento?String(p.data_pagamento).slice(0,10):'')+'">')+
    D.campo('Valor total pago (R$)',dinheiro('lp-total',p&&p.valor_total))+
    '<p class="fraco">Separe o que veio no boleto (para a contabilidade calcular o IR só sobre o aluguel):</p>'+
    D.campo('Aluguel',dinheiro('lp-alu',p&&p.valor_aluguel))+D.campo('IPTU',dinheiro('lp-iptu',p&&p.valor_iptu))+D.campo('Condomínio',dinheiro('lp-cond',p&&p.valor_condominio))+D.campo('Taxa de administração',dinheiro('lp-taxa',p&&p.valor_taxa_adm))+D.campo('Outros',dinheiro('lp-out',p&&p.valor_outros))+
    D.campo('Pago por (CNPJ da clínica, outra unidade ou sócio)',ent('lp-por',p?p.pago_por:(est.U.financeiro?'':''),'maxlength="200"'))+
    D.campo('Pago para qual conta (banco, agência, conta e titular)',ent('lp-conta',p?p.conta_destino:(U.financeiro&&U.financeiro.conta_destino||''),'maxlength="300"'))+
    D.campo('Boleto em nome de',ent('lp-bol',p?p.boleto_em_nome:(U.financeiro&&U.financeiro.boleto_em_nome||''),'maxlength="200"'))+
    D.campo('Observação',ent('lp-obs',p&&p.obs,'maxlength="1000"'))+
    (p?D.campo('Justificativa da correção','<textarea class="ent" id="lp-just" maxlength="500" placeholder="Por que está corrigindo? Vai para o histórico."></textarea>'):'<p class="fraco">Depois de salvar, anexe o comprovante na linha do mês.</p>')+D.rodapeDlg('Salvar'))}
function dlgFin(){var U=est.U,f=U.financeiro||{};
  D.abrirDlg('Dados de pagamento – '+U.contrato.unidade_nome,'<form id="f-loc-fin" novalidate><div class="dlg-corpo">'+
    D.campo('Data real do 1º pagamento','<input class="ent" type="date" id="lf-pri" value="'+esc(f.primeiro_pagamento?String(f.primeiro_pagamento).slice(0,10):'')+'">')+
    D.campo('Comunicação ao locador já foi feita?','<select class="ent" id="lf-com">'+D.opt('','Não informado',f.comunicacao_feita==null?'':f.comunicacao_feita?'sim':'nao')+D.opt('sim','Sim',f.comunicacao_feita==null?'':f.comunicacao_feita?'sim':'nao')+D.opt('nao','Não',f.comunicacao_feita==null?'':f.comunicacao_feita?'sim':'nao')+'</select>')+
    D.campo('Data da comunicação','<input class="ent" type="date" id="lf-comd" value="'+esc(f.comunicacao_data?String(f.comunicacao_data).slice(0,10):'')+'">')+D.campo('Comunicação feita por',ent('lf-comp',f.comunicacao_por,'maxlength="200"'))+
    D.campo('Boleto emitido em nome de',ent('lf-bol',f.boleto_em_nome,'maxlength="200"'))+D.campo('Pago para qual conta (banco, agência, conta e titular)',ent('lf-conta',f.conta_destino,'maxlength="300"'))+
    D.campo('Observação',ent('lf-obs',f.obs,'maxlength="1000"'))+(U.financeiro?D.campo('Justificativa da alteração','<textarea class="ent" id="lf-just" maxlength="500"></textarea>'):'')+D.rodapeDlg('Salvar'))}
function dlgFis(pid){var p=est.U.pagamentos.filter(function(x){return x.id===pid})[0];if(!p)return;var ja=p.ir_retido!=null||p.reinf_enviado!=null||p.ir_darf_data||p.fiscal_obs;
  D.abrirDlg('IR retido e EFD-Reinf – '+mes(p.competencia),'<form id="f-loc-fis" data-id="'+esc(pid)+'" novalidate><div class="dlg-corpo">'+
    '<p class="fraco">Pagamento de '+brl(p.valor_total)+' em '+dt(p.data_pagamento)+' (aluguel '+brl(p.valor_aluguel)+').</p>'+
    D.campo('IR retido (R$)',dinheiro('lx-ir',p.ir_retido))+D.campo('Data de pagamento do DARF','<input class="ent" type="date" id="lx-darf" value="'+esc(p.ir_darf_data?String(p.ir_darf_data).slice(0,10):'')+'">')+
    D.campo('Informado na EFD-Reinf?','<select class="ent" id="lx-reinf">'+['','sim','nao'].map(function(v){return D.opt(v,v===''?'Não informado':v==='sim'?'Sim':'Não',p.reinf_enviado==null?'':p.reinf_enviado?'sim':'nao')}).join('')+'</select>')+
    D.campo('Observação da contabilidade',ent('lx-obs',p.fiscal_obs,'maxlength="1000"'))+(ja?D.campo('Justificativa da alteração','<textarea class="ent" id="lx-just" maxlength="500"></textarea>'):'')+D.rodapeDlg('Salvar'))}
function dlgAnx(pid){var pap=est.U.papel;var tipos=pap==='contabilidade'?[['darf','DARF']]:pap==='financeiro'?[['comprovante','Comprovante de pagamento'],['boleto','Boleto'],['outro','Outro']]:[['comprovante','Comprovante de pagamento'],['boleto','Boleto'],['darf','DARF'],['outro','Outro']];
  D.abrirDlg('Anexar arquivo ao pagamento','<form id="f-loc-anx" data-id="'+esc(pid)+'" novalidate><div class="dlg-corpo">'+D.campo('Tipo','<select class="ent" id="la-tipo">'+tipos.map(function(t){return D.opt(t[0],t[1],tipos[0][0])}).join('')+'</select>')+
    D.campo('Arquivo (PDF ou imagem)','<input class="ent" type="file" id="la-arq" accept=".pdf,image/*">')+'<p class="fraco">Nada é apagado: um arquivo novo fica junto dos anteriores.</p>'+D.rodapeDlg('Anexar'))}
function dlgCor(g){var d=est.U.contrato.dados||{},ks=GRUPOS[g][1];
  D.abrirDlg('Corrigir dado do contrato – '+est.U.contrato.unidade_nome,'<form id="f-loc-cor" novalidate><div class="dlg-corpo">'+D.campo('Campo','<select class="ent" id="lc-campo">'+ks.map(function(k){return D.opt(k,k,ks[0])}).join('')+'</select>')+
    D.campo('Valor novo','<textarea class="ent" id="lc-valor" maxlength="4000">'+esc(d[ks[0]]||'')+'</textarea>')+D.campo('Justificativa','<textarea class="ent" id="lc-just" maxlength="500" placeholder="Por que está corrigindo? Vai para o histórico."></textarea>')+D.rodapeDlg('Salvar'))}
function dlgLoc(){D.abrirDlg('Cadastrar locador – '+est.U.contrato.unidade_nome,'<form id="f-loc-locn" novalidate><div class="dlg-corpo">'+D.campo('Nome',ent('ll-nome','','maxlength="200"'))+D.campo('CPF ou CNPJ',ent('ll-doc','','maxlength="30"'))+
  D.campo('Pessoa','<select class="ent" id="ll-tipo">'+D.opt('','—','')+D.opt('PF','Física (PF)','')+D.opt('PJ','Jurídica (PJ)','')+'</select>')+D.campo('Parte no imóvel (%)',ent('ll-parte','','inputmode="decimal"'))+D.campo('Recebe por (ele mesmo ou imobiliária)',ent('ll-rec','','maxlength="200"'))+D.rodapeDlg('Salvar'))}

function abrir(id){D.api('arquivo',id,LAPI).then(function(r){var a=document.createElement('a');a.href=r.url;a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove()}).catch(function(x){D.avisar(x.message)})}
function exportar(){var V=est.vis||[],q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  var K=[];GRUPOS.forEach(function(g){g[1].forEach(function(k){if(K.indexOf(k)<0)K.push(k)})});
  var head=['Unidade'].concat(K).concat(['Último pagamento (competência)','Último total pago','Meses lançados','Meses com comprovante','1º pagamento (real)','Comunicação ao locador','Boleto em nome de','Pago para qual conta','Pendências']);
  var rows=V.map(function(l){var f=l.f||{},p=l.p;return [l.c.unidade_nome].concat(K.map(function(k){return l.d[k]||''})).concat([p?mes(p.ultima):'',p?brl(p.ultimo_total):'',p?p.n:0,p?p.com_comp:0,f.primeiro_pagamento?dt(f.primeiro_pagamento):'',f.comunicacao_feita==null?'':f.comunicacao_feita?'Sim'+(f.comunicacao_data?' em '+dt(f.comunicacao_data):''):'Não',f.boleto_em_nome||'',f.conta_destino||'',l.pend.join(', ')])});
  var csv='\ufeff'+[head].concat(rows).map(function(r){return r.map(q).join(';')}).join('\r\n');
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='locacao_'+hoje()+'.csv';document.body.appendChild(a);a.click();a.remove()}

// ---------- registro no sistema ----------
var TELAS={'doc-locacao':telaLista,'doc-locacao-u':telaFicha};
function render(){var f=TELAS[D.estado.tela];if(f)$('#tela').innerHTML=f()}
M.telas['doc-locacao']={render:render,abrir:function(rec){if(rec)est.P=null;render()}};
M.telas['doc-locacao-u']={render:render,abrir:function(){render()}};
function irFicha(id){D.ir('doc-locacao-u');carregaU(id)}
function recarrega(){var id=est.uid;est.P=null;if(id)carregaU(id)}
M.cliques.push(function(b){
  if(b.dataset.locF){est.pend=b.dataset.locF.split(':')[1];render();return true}
  if(b.dataset.locVoltar){D.ir('doc-locacao');return true}
  if(b.id==='loc-csv'){exportar();return true}
  if(b.dataset.locPag){dlgPag(b.dataset.locPag);return true}
  if(b.dataset.locFin){dlgFin();return true}
  if(b.dataset.locFis){dlgFis(b.dataset.locFis);return true}
  if(b.dataset.locAnx){dlgAnx(b.dataset.locAnx);return true}
  if(b.dataset.locCor){dlgCor(+b.dataset.locCor);return true}
  if(b.dataset.locLocn){dlgLoc();return true}
  if(b.dataset.locArqc){abrir({comprovante_id:b.dataset.locArqc});return true}
  if(b.dataset.locArqk){abrir({arquivo_id:b.dataset.locArqk});return true}
  return false});
document.addEventListener('click',function(e){var tr=e.target.closest&&e.target.closest('tr[data-loc-u]');if(!tr||e.target.closest('button,a'))return;irFicha(tr.dataset.locU)});
document.addEventListener('keydown',function(e){if(e.key!=='Enter')return;var tr=e.target.closest&&e.target.closest('tr[data-loc-u]');if(tr)irFicha(tr.dataset.locU)});
var tB;document.addEventListener('input',function(e){if(e.target.id!=='loc-busca')return;est.busca=e.target.value;clearTimeout(tB);tB=setTimeout(function(){var pos=e.target.selectionStart;render();var i=$('#loc-busca');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)});
M.mudancas.push(function(t){if(t.id==='loc-pend'){est.pend=t.value;render();return true}
  if(t.id==='lc-campo'){var v=document.getElementById('lc-valor');if(v)v.value=(est.U.contrato.dados||{})[t.value]||'';return true}return false});
M.envios.push(function(e){var id=e.target.id,v=function(x){var el=document.getElementById(x);return el?el.value:''},U=est.U;
  var grava=function(acao,dados,ok){var bt=e.target.querySelector('button[type=submit]');if(bt)bt.disabled=true;D.api(acao,dados,LAPI).then(function(r){D.fecharDlg();D.avisar(r.mensagem||'Salvo.');if(ok)ok(r);recarrega()}).catch(function(x){if(bt)bt.disabled=false;D.erroDlg(x.message)})};
  if(id==='f-loc-pag'){e.preventDefault();grava('pag_salvar',{unidade_id:U.contrato.unidade_id,competencia:v('lp-comp'),data_pagamento:v('lp-data'),valor_total:v('lp-total'),valor_aluguel:v('lp-alu'),valor_iptu:v('lp-iptu'),valor_condominio:v('lp-cond'),valor_taxa_adm:v('lp-taxa'),valor_outros:v('lp-out'),pago_por:v('lp-por'),conta_destino:v('lp-conta'),boleto_em_nome:v('lp-bol'),obs:v('lp-obs'),justificativa:v('lp-just')});return true}
  if(id==='f-loc-fin'){e.preventDefault();grava('fin_salvar',{unidade_id:U.contrato.unidade_id,primeiro_pagamento:v('lf-pri'),comunicacao_feita:v('lf-com'),comunicacao_data:v('lf-comd'),comunicacao_por:v('lf-comp'),boleto_em_nome:v('lf-bol'),conta_destino:v('lf-conta'),obs:v('lf-obs'),justificativa:v('lf-just')});return true}
  if(id==='f-loc-fis'){e.preventDefault();grava('pag_fiscal',{pagamento_id:e.target.dataset.id,ir_retido:v('lx-ir'),ir_darf_data:v('lx-darf'),reinf_enviado:v('lx-reinf'),fiscal_obs:v('lx-obs'),justificativa:v('lx-just')});return true}
  if(id==='f-loc-cor'){e.preventDefault();grava('dados_salvar',{unidade_id:U.contrato.unidade_id,campo:v('lc-campo'),valor:v('lc-valor'),justificativa:v('lc-just')});return true}
  if(id==='f-loc-locn'){e.preventDefault();grava('locador_salvar',{unidade_id:U.contrato.unidade_id,nome:v('ll-nome'),documento:v('ll-doc'),tipo:v('ll-tipo'),parte:v('ll-parte'),recebe_por:v('ll-rec')});return true}
  if(id==='f-loc-anx'){e.preventDefault();var f=(document.getElementById('la-arq').files||[])[0],pid=e.target.dataset.id,tp=v('la-tipo');if(!f){D.erroDlg('Escolha o arquivo.');return true}
    var bt=e.target.querySelector('button[type=submit]');if(bt){bt.disabled=true;bt.textContent='Enviando…'}
    D.api('comp_url',{pagamento_id:pid,tipo:tp,nome:f.name},LAPI).then(function(u){return fetch(u.url,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream'},body:f}).then(function(r){if(!r.ok)throw new Error('Falha no envio do arquivo.');return u})})
      .then(function(u){return D.api('comp_confirmar',{pagamento_id:pid,tipo:tp,path:u.path,nome:f.name,tamanho:f.size},LAPI)}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);recarrega()})
      .catch(function(x){if(bt){bt.disabled=false;bt.textContent='Anexar'}D.erroDlg(x.message)});return true}
  return false});
window.DOC_LOC={est:est,render:render};
})();
