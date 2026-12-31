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
function carregaP(){if(est.carregando)return;est.carregando=true;D.api('painel',{},LAPI).then(function(r){est.P=r;est.carregando=false;render()}).catch(function(x){est.carregando=false;est.erro=x.message;render()})}
function carregaU(id){est.uid=id;est.U=null;render();D.api('unidade',{unidade_id:id},LAPI).then(function(r){if(est.uid===id){est.U=r;render()}}).catch(function(x){est.erro=x.message;render()})}

// texto que não traz informação ("—", "nada", "Sem novidade…") não aparece
function util(t){t=String(t==null?'':t).trim();return !t||/^(—|-|nada|não se aplica)\.?$/i.test(t)||/^Sem novidade/i.test(t)?'':t}
// "Nada…" em O que pedir não é pendência: a observação, quando existe, vai para Mais detalhes
function pedido(d){var t=util(d['O que pedir']);return /^nada\b/i.test(t)?'':t}
// só o nome de quem aluga (CNPJ, representante e o resto ficam na ficha)
function nomeLoc(t){t=util(t).replace(/\s*\((?:CNPJ|pessoas? físicas?|representante)[^)]*\)/gi,'');return /aditivo/i.test(t)?t:t.replace(/(,\s*representad|,?\s+por (sua|seu|meio|procura)|,\s*p(ela|or) |,\s*sóci[oa]|,\s*pessoas? físicas?).*$/i,'')}
function curto(t){return util(t).split(';')[0]}
var RE_DESC=/desconto|bonifica|bônus|a partir do \d/i;
function aluguel(d){var t=util(d['Aluguel mensal']),v=valorTexto(t),r=valorTexto(d['Aluguel reajustado (cálculo)']);return {txt:t,v:v,reaj:r&&v&&Math.abs(r-v)>0.009?r:null,desc:!!v&&RE_DESC.test(t)}}
// a única coisa a resolver no contrato, em poucas palavras: [chave do filtro, texto, cor]
function resolver(d){var c=String(d['Temos o contrato?']||''),a=String(d['Precisa de aditivo?']||'');
  if(/^Não temos|^Não –/.test(c))return ['semcont','Pedir o contrato','d'];
  if(/^Sim/.test(a))return ['aditivo',/aditivo já feito|sem assinaturas/i.test(a)?'Assinar o aditivo':/quando a empresa tiver CNPJ/i.test(a)?'Aditivo após o CNPJ':'Fazer aditivo','d'];
  if(/^Basta/.test(a))return ['comunicacao','Comunicar o locador','a'];
  if(/INCOMPLETO/.test(c))return ['assinar','Faltam assinaturas','a'];
  if(/ERRO/.test(c)||/^Correção/.test(a))return ['corrigir','Corrigir o contrato','a'];
  if(pedido(d))return ['conferir','Pedir documentos','a'];
  return ['','Em ordem','s']}
var FILTROS=[['aditivo','Aditivo a resolver','--red'],['comunicacao','Comunicar o locador','--amber'],['assinar','Faltam assinaturas','--amber'],['corrigir','Corrigir o contrato','--amber'],['conferir','Pedir documentos','--amber'],['semcont','Pedir o contrato','--red'],['reaj','Pago abaixo do reajustado','--red']];

function linhas(){
  var P=est.P,pag={},fin={};P.pagamentos.forEach(function(p){pag[p.unidade_id]=p});P.financeiro.forEach(function(f){fin[f.unidade_id]=f});
  return P.contratos.filter(function(c){return !D.estado.unidade||c.unidade_id===D.estado.unidade}).map(function(c){var d=c.dados||{},p=pag[c.unidade_id]||null,al=aluguel(d),alvo=al.reaj||al.v;
    return {c:c,d:d,p:p,f:fin[c.unidade_id]||null,al:al,res:resolver(d),abaixo:!!(al.reaj&&!al.desc&&p&&p.ultimo_aluguel!=null&&Number(p.ultimo_aluguel)+1<alvo)}});
}

function telaLista(){
  var P=est.P,h=D.titulo('Locação',P?'<button type="button" class="botao sec" id="loc-csv">Exportar planilha</button>':'','');
  if(est.erro&&!P)return h+'<p class="vazio">'+esc(est.erro)+'</p>';
  if(!P){carregaP();return h+'<p class="vazio">Carregando…</p>'}
  var L=linhas(),q=est.busca.toLowerCase(),passa=function(l,f){return f==='reaj'?l.abaixo:l.res[0]===f};
  h+='<div class="cards loc-cards">'+FILTROS.map(function(k){var n=L.filter(function(l){return passa(l,k[0])}).length;if(!n&&est.pend!==k[0])return '';
    return '<button type="button" class="card'+(est.pend===k[0]?' loc-on':'')+'" aria-pressed="'+(est.pend===k[0])+'" style="--c:var('+k[2]+')" data-loc-f="'+k[0]+'"><span class="ac">'+esc(k[1])+'</span><span class="nums"><span class="v">'+n+'</span></span></button>'}).join('')+'</div>';
  var V=L.filter(function(l){if(q&&[l.c.unidade_nome,l.d['Razão social'],l.d['CNPJ'],l.d['Locador']].join(' ').toLowerCase().indexOf(q)<0)return false;return !est.pend||passa(l,est.pend)});
  est.vis=V;
  h+='<div class="filtros"><label class="campo c-busca"><span>Buscar</span><input class="busca" id="loc-busca" type="search" placeholder="Unidade, CNPJ ou locador" value="'+esc(est.busca)+'"></label>'+
    '<span class="contagem">'+D.plural(V.length,'unidade','unidades')+'</span></div>';
  h+='<div class="tabela cartoes"><table class="loc-t" data-funil="nao"><thead><tr><th>Unidade</th><th>Locador</th><th class="r">Aluguel</th><th>Próximo reajuste</th><th>Último pagamento</th><th>A resolver</th></tr></thead><tbody>'+
    V.map(function(l){var p=l.p,a=l.al,pr=util(l.d['Próximo reajuste']).split(' –')[0].replace(/\s*\(.*$/,''),lo=util(l.d['Locador']);
      return '<tr class="lp" data-loc-u="'+esc(l.c.unidade_id)+'" tabindex="0"><td class="c1"><b>'+esc(l.c.unidade_nome)+'</b></td>'+
        '<td class="cl"><span class="loc-1" title="'+esc(lo)+'">'+esc(nomeLoc(lo)||'—')+'</span></td>'+
        '<td class="cl r num"><span class="rot-m">Aluguel: </span>'+(a.v?brl(a.reaj||a.v)+(a.desc?'<span class="fraco doc-sub">tem desconto ou degrau</span>':a.reaj?'<span class="fraco doc-sub">reajuste calculado</span>':''):'<span class="fraco">'+(l.res[0]==='semcont'?'—':'não consta')+'</span>')+'</td>'+
        '<td class="cl num"><span class="rot-m">Próximo reajuste: </span>'+(pr&&/^\d/.test(pr)&&!/meses/.test(pr)?esc(pr):'<span class="fraco">—</span>')+'</td>'+
        '<td class="cl num"><span class="rot-m">Último pagamento: </span>'+(p?mes(p.ultima)+' · '+brl(p.ultimo_total)+(p.com_comp<p.n?'<span class="fraco doc-sub">'+(p.n-p.com_comp)+' sem comprovante</span>':''):'<span class="fraco">nenhum lançado</span>')+'</td>'+
        '<td class="cl">'+D.tag([l.res[1],l.res[2]])+(l.abaixo?' <span class="selo d">Pago abaixo do reajustado</span>':'')+'</td></tr>'}).join('')+
    (V.length?'':'<tr><td colspan="6" class="vazio">Nenhuma unidade encontrada.</td></tr>')+'</tbody></table></div>';
  return h;
}

// meses esperados: do 1º pagamento (informado pelo financeiro ou o 1º lançado) até o mês atual
// cronograma previsto pelo contrato (levantado dos contratos e aditivos): carência, vencimento e valor de cada mês
function cronograma(U){var h=(U.contrato.dados||{})._historico;return h&&Array.isArray(h.cronograma)?h.cronograma:[]}
function previstoDe(U,m){return cronograma(U).filter(function(c){return c.competencia===m})[0]||null}
function mesesEsperados(U){
  var cr=cronograma(U).filter(function(c){return c.situacao!=='antes_do_inicio'&&c.competencia<=hoje().slice(0,7)}).map(function(c){return c.competencia});
  if(cr.length){U.pagamentos.forEach(function(p){var x=String(p.competencia).slice(0,7);if(cr.indexOf(x)<0)cr.push(x)});return cr.sort().reverse()}
  var ini=(U.financeiro&&U.financeiro.primeiro_pagamento)||null,lanc=U.pagamentos.map(function(p){return String(p.competencia).slice(0,7)});
  if(!ini&&lanc.length)ini=lanc[lanc.length-1]+'-01'; if(!ini)return lanc;
  var out=[],y=+String(ini).slice(0,4),m=+String(ini).slice(5,7),h=hoje(),fy=+h.slice(0,4),fm=+h.slice(5,7);
  while(y<fy||(y===fy&&m<=fm)){out.push(y+'-'+String(m).padStart(2,'0'));m++;if(m>12){m=1;y++}if(out.length>120)break}
  lanc.forEach(function(x){if(out.indexOf(x)<0)out.push(x)});return out.sort().reverse();
}
var GRUPOS=[['Contrato',['Temos o contrato?','Assinaturas que faltam','Precisa de aditivo?','O que pedir','Andamento','Locatário hoje','Como está no contrato','Locador','Locador PF ou PJ','Cláusula de cessão / transferência']],
  ['Valores e prazos',['Aluguel mensal','Aluguel reajustado (cálculo)','Reajuste','Próximo reajuste','Reajustes que já deveriam ter sido aplicados (até 30/12/2026)','Vencimento e forma de pagamento','Data do 1º pagamento','Carência','Garantia','Encargos (IPTU, condomínio, seguro, contas)','Multa','Observações sobre valores','Onde está no contrato']],
  ['Empresa',['Razão social','CNPJ','Nome fantasia']]];
// o que fica recolhido em "Mais detalhes" (o resto já está à vista na ficha)
var DETALHES=['Encargos (IPTU, condomínio, seguro, contas)','Carência','Data do 1º pagamento','Garantia','Multa','Cláusula de cessão / transferência','Observações sobre valores','Onde está no contrato'];
var TIPO_ARQ={comprovante:'Comprovante',boleto:'Boleto',darf:'DARF'};

function telaFicha(){
  var U=est.U;
  if(!U)return D.titulo('Locação','','')+'<p class="vazio">'+(est.erro?esc(est.erro):'Carregando…')+'</p>';
  var d=U.contrato.dados||{},pap=U.papel,op=pap==='operacoes',fi=pap==='financeiro'||op,ct=pap==='contabilidade'||op,f=U.financeiro,res=resolver(d),al=aluguel(d),sem=res[0]==='semcont';
  var h=D.titulo(U.contrato.unidade_nome,'<button type="button" class="botao sec" data-loc-voltar="1">Voltar à lista</button>',esc(d['Razão social']||'')+(d['CNPJ']?' · '+esc(d['CNPJ']):''));

  // 1. o que falta resolver (só aparece quando há algo)
  var pedir=pedido(d),falta=util(d['Assinaturas que faltam']),anda=util(d['Andamento']);
  if(res[0]||pedir||falta){
    h+='<section class="sec loc-res" style="--c:var('+(res[2]==='d'?'--red':'--amber')+')"><div class="sh"><h2>'+esc(res[0]?res[1]:'A conferir')+'</h2></div><div class="loc-cx">'+
      (pedir?'<p>'+esc(pedir)+'</p>':res[0]&&!falta?'<p>'+esc(d['Precisa de aditivo?']||'')+'</p>':'')+(falta?'<p><b>Assinaturas:</b> '+esc(falta)+'</p>':'')+(anda?'<p class="fraco">'+esc(anda)+'</p>':'')+'</div></section>'}

  // 2. contrato: o essencial à vista; o restante recolhido
  var item=function(k,v,sub){return v?'<div><dt>'+esc(k)+'</dt><dd>'+v+(sub?'<span class="fraco doc-sub">'+sub+'</span>':'')+'</dd></div>':''};
  var HI=d._historico,naLinha={};if(!sem&&HI&&(HI.periodos||[]).length){HI.periodos.forEach(function(x){naLinha[x.documento||x.base]=1});(HI.eventos||[]).forEach(function(y){if(y.tipo==='aditivo'&&!/todos/i.test(y.assinatura||''))naLinha[y.documento]=1})}
  var AQ=U.arquivos.filter(function(a){return !naLinha[a.nome]}),temL=AQ.length<U.arquivos.length;
  var arq=AQ.length?'<div class="loc-arq"><span class="fraco">'+(temL?'Outros arquivos':AQ.length===1?'Arquivo':'Arquivos')+'</span>'+AQ.map(function(a){return '<button type="button" class="link" data-loc-arqk="'+esc(a.id)+'">'+esc(a.nome)+'</button>'}).join('')+'</div>':'';
  var corpo=sem?'<p class="vazio">O contrato desta unidade ainda não está no sistema.</p>'+arq:
    '<div class="loc-cx"><dl class="kv loc-kv">'+
      item('Locador',esc(util(d['Locador'])||'—'),/^P[FJ]$/.test(d['Locador PF ou PJ']||'')?(d['Locador PF ou PJ']==='PF'?'Pessoa física':'Pessoa jurídica'):esc(util(d['Locador PF ou PJ'])))+
      item('Locatário no contrato',esc(util(d['Como está no contrato'])||'—'))+
      item('Aluguel',al.v?'<b class="loc-v">'+brl(al.reaj||al.v)+'</b>':'Não consta no contrato',(al.reaj?'com o reajuste calculado. No contrato: '+(al.desc?esc(al.txt):brl(al.v)):al.desc?esc(al.txt):''))+
      item('Vencimento',esc(curto(d['Vencimento e forma de pagamento'])||'—'),esc(util(d['Vencimento e forma de pagamento']).split(';').slice(1).join(';').trim()))+
      item('Próximo reajuste',esc(util(d['Próximo reajuste'])||'—'),esc(curto(d['Reajuste'])))+
      item('Comunicação ao locador',(f&&f.comunicacao_feita!=null?(f.comunicacao_feita?'Feita'+(f.comunicacao_data?' em '+dt(f.comunicacao_data):''):'Ainda não feita'):'<span class="fraco">não informada</span>')+(fi?' <button type="button" class="link" data-loc-fin="1">'+(f&&f.comunicacao_feita!=null?'Alterar':'Informar')+'</button>':''),f&&f.comunicacao_por?'por '+esc(f.comunicacao_por):'')+
    '</dl>'+arq+'</div><details class="recolhe loc-mais"><summary><h2>Mais detalhes do contrato</h2></summary><dl class="loc-det">'+DETALHES.map(function(k){var v=util(d[k]);return v?'<dt>'+esc(k.replace(/ \(IPTU.*/,''))+'</dt><dd>'+esc(v)+'</dd>':''}).join('')+(!pedir&&util(d['O que pedir']).length>16?'<dt>Observação</dt><dd>'+esc(util(d['O que pedir']))+'</dd>':'')+'</dl></details>';
  // linha do tempo do contrato, dentro do bloco Contrato: quem foi locatário em cada período, o que mudou e o arquivo
  if(!sem&&HI&&(HI.periodos||[]).length){
    var ev=HI.eventos||[],arqPor=function(n){var a=U.arquivos.filter(function(x){return x.nome===n})[0];return a?'<button type="button" class="link" data-loc-arqk="'+esc(a.id)+'">'+esc(n)+'</button>':esc(n||'não consta')};
    var limpaQ=function(q){return String(q||'').replace(/\s*[—–-]\s*AINDA NÃO VALE.*$/i,'')},variosL=HI.periodos.some(function(x){return x.locador!==HI.periodos[0].locador});
    var linhas=HI.periodos.map(function(x){var doc=x.documento||x.base,e=ev.filter(function(y){return y.documento===doc})[0],oq=x.o_que||(e&&e.o_que);
        return '<tr><td class="c1 num">'+esc(x.de||'não consta')+' a '+esc(x.ate||'não consta')+'</td><td class="cl">'+esc(x.locatario||'não consta')+(variosL&&x.locador?'<span class="fraco doc-sub">locador: '+esc(x.locador)+'</span>':'')+'</td><td class="cl">'+esc(limpaQ(oq)||'não consta')+'</td><td class="cl">'+arqPor(doc)+'</td></tr>'})
      .concat(ev.filter(function(y){return y.tipo==='aditivo'&&!/todos/i.test(y.assinatura||'')&&!HI.periodos.some(function(x){return (x.documento||x.base)===y.documento})}).map(function(y){
        return '<tr><td class="c1 num">'+esc(y.data||'sem data')+'</td><td class="cl"><span class="selo a">'+(y.depende_comunicacao?'Comprovar comunicação':'Falta assinatura')+'</span></td><td class="cl">'+esc(limpaQ(y.o_que))+'<span class="fraco doc-sub">'+esc(y.assinatura||'')+'</span></td><td class="cl">'+arqPor(y.documento)+'</td></tr>'}));
    var ob=String(HI.obs||'').split(/(?<=[.;])\s+(?=[A-ZÀ-Ú0-9])/).filter(function(f){return !/\bf\d{2,}\b|\.json/i.test(f)}).join(' ');
    if(ob)corpo=corpo.replace(/<\/dl><\/details>$/,function(m){return '<dt>Observações da leitura</dt><dd>'+esc(ob)+'</dd>'+m});
    corpo=corpo.replace('<details class="recolhe loc-mais">','<div class="loc-cx"><h3 class="doc-h3">Linha do tempo do contrato</h3></div><div class="tabela sem-borda cartoes"><table class="loc-t" data-funil="nao"><thead><tr><th>Período</th><th>Locatário</th><th>O que mudou</th><th>Arquivo</th></tr></thead><tbody>'+linhas.join('')+'</tbody></table></div>'+
      '<details class="recolhe loc-mais">');
  }
  h+=D.secao('loc-contrato','Contrato','',op?'<button type="button" class="botao sec mini" data-loc-cor="1">Corrigir um dado</button>':'',corpo);

  // 3. pagamentos (uma parte só: a conta e quem pagou ficam em cada pagamento)
  var porMes={},comp={};U.pagamentos.forEach(function(p){porMes[String(p.competencia).slice(0,7)]=p});U.comprovantes.forEach(function(c){(comp[c.pagamento_id]=comp[c.pagamento_id]||[]).push(c)});
  var ME=mesesEsperados(U),semL=ME.filter(function(m){var x=previstoDe(U,m);return !porMes[m]&&!(x&&x.situacao==='carencia')}).length;
  var pg='';
  var THEAD='<div class="tabela sem-borda cartoes"><table class="loc-t" data-funil="nao"><thead><tr><th>Mês</th><th>Pago em</th><th class="r">Valor</th><th>Arquivos</th><th>IR retido e EFD-Reinf</th><th></th></tr></thead><tbody>';
  // os 6 meses mais recentes à vista; os anteriores recolhidos
  if(ME.length){var RW=ME.map(function(m){var p=porMes[m];
      var pv=previstoDe(U,m),pvTxt=pv?(pv.situacao==='carencia'?'<span class="selo n">Carência</span>':[pv.valor_previsto?'previsto '+esc(pv.valor_previsto):(pv.situacao==='parcial'?'valor proporcional a conferir':''),pv.vencimento?'vence '+esc(pv.vencimento):''].filter(Boolean).join(' · ')):'',pvDica=pv&&pv.base?' title="'+esc(pv.base)+'"':'';if(pv&&!pvTxt)pvTxt='valor e vencimento a confirmar';
      if(!p){if(pv&&pv.situacao==='carencia')return '<tr><td class="c1"><b>'+mes(m)+'</b></td><td class="cl" colspan="4"'+pvDica+'>'+pvTxt+'</td><td class="cl r"></td></tr>';
        return '<tr><td class="c1"><b>'+mes(m)+'</b></td><td class="cl" colspan="4"'+pvDica+'>'+(pvTxt||'<span class="fraco">não lançado</span>')+'</td><td class="cl r">'+(fi?'<button type="button" class="botao mini" data-loc-anxm="'+m+'">Anexar comprovante</button> <button type="button" class="link" data-loc-pag="'+m+'">Lançar com valores</button>':'')+'</td></tr>'}
      var cs=comp[p.id]||[],temC=cs.some(function(c){return c.tipo==='comprovante'}),abaixo=al.reaj&&!al.desc&&p.valor_aluguel!=null&&Number(p.valor_aluguel)+1<al.reaj;
      var partes=[['aluguel',p.valor_aluguel],['IPTU',p.valor_iptu],['condomínio',p.valor_condominio],['taxa',p.valor_taxa_adm],['outros',p.valor_outros]].filter(function(x){return x[1]!=null&&Number(x[1])!==0});
      return '<tr><td class="c1"><b>'+mes(m)+'</b>'+(pvTxt?'<span class="fraco doc-sub">'+pvTxt+'</span>':'')+'</td><td class="cl num"><span class="rot-m">Pago em: </span>'+(p.data_pagamento?dt(p.data_pagamento):'<span class="selo a">A conferir</span>')+(p.pago_por?'<span class="fraco doc-sub">por '+esc(p.pago_por)+'</span>':'')+(p.conta_destino?'<span class="fraco doc-sub">para '+esc(p.conta_destino)+'</span>':'')+'</td>'+
        '<td class="cl r num"><b>'+brl(p.valor_total)+'</b>'+(function(){var vp=pv&&pv.valor_previsto?D.numBR(String(pv.valor_previsto).replace(/[^\d.,]/g,'')):NaN;if(!p.data_pagamento||isNaN(vp)||p.valor_total==null)return p.data_pagamento?'':'<span class="fraco doc-sub">valor previsto; conferir</span>';var df=Math.round((Number(p.valor_aluguel!=null?p.valor_aluguel:p.valor_total)-vp)*100)/100; // compara só o aluguel, sem IPTU e condomínio
          return Math.abs(df)<1?'<span class="doc-sub"><span class="selo s">Aluguel igual ao previsto</span></span>':'<span class="doc-sub"><span class="selo '+(df<0?'d':'a')+'">'+brl(Math.abs(df))+(df<0?' abaixo':' acima')+' do aluguel previsto</span></span>'})()+(partes.length>1?'<span class="fraco doc-sub">'+partes.map(function(x){return x[0]+' '+brl(x[1])}).join(' · ')+'</span>':'')+(abaixo&&!(pv&&pv.valor_previsto)?'<span class="doc-sub"><span class="selo d">Abaixo do reajustado</span></span>':'')+'</td>'+
        '<td class="cl">'+cs.map(function(c){return '<button type="button" class="link" data-loc-arqc="'+esc(c.id)+'" title="'+esc(c.nome)+'">'+esc(TIPO_ARQ[c.tipo]||'Arquivo')+'</button>'}).join(' · ')+(temC?'':(cs.length?' ':'')+'<span class="selo a">Sem comprovante</span>')+' <button type="button" class="link" data-loc-anx="'+esc(p.id)+'">Anexar</button></td>'+
        '<td class="cl">'+(p.ir_retido!=null||p.reinf_enviado!=null?'IR '+brl(p.ir_retido)+(p.ir_darf_data||p.reinf_enviado!=null?'<span class="fraco doc-sub">'+[p.ir_darf_data?'DARF '+dt(p.ir_darf_data):'',p.reinf_enviado!=null?'Reinf '+(p.reinf_enviado?'informada':'não informada'):''].filter(Boolean).join(' · ')+'</span>':''):'<span class="fraco">não informado</span>')+(ct?' <button type="button" class="link" data-loc-fis="'+esc(p.id)+'">'+(p.ir_retido!=null||p.reinf_enviado!=null?'Alterar':'Informar')+'</button>':'')+'</td>'+
        '<td class="cl r">'+(fi?'<button type="button" class="botao sec mini" data-loc-pag="'+m+'">'+(p.data_pagamento?'Corrigir':'Conferir')+'</button>':'')+'</td></tr>'});
    pg+=THEAD+RW.slice(0,6).join('')+'</tbody></table></div>'+(RW.length>6?'<details class="recolhe loc-mais"><summary><h2>Meses anteriores ('+(RW.length-6)+')</h2></summary>'+THEAD+RW.slice(6).join('')+'</tbody></table></div></details>':'')}
  else pg+='<p class="vazio">Nenhum pagamento lançado.</p>';
  h+=D.secao('loc-pag','Pagamentos',U.pagamentos.length?D.plural(U.pagamentos.length,'lançado','lançados')+(semL?' · '+semL+' por lançar':''):'',fi?'<button type="button" class="botao mini" data-loc-pag="novo">Lançar pagamento</button>':'',pg);

  if(U.historico.length)h+=D.secao('loc-hist','Histórico',D.plural(U.historico.length,'registro','registros'),'','<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th></tr></thead><tbody>'+U.historico.map(function(x){return '<tr><td class="c1 num">'+D.dtHora(x.em)+'</td><td class="cl">'+esc(x.quem)+'</td><td class="cl"><b>'+esc(x.acao)+'</b><span class="fraco doc-sub">'+esc(x.detalhe||'')+'</span></td></tr>'}).join('')+'</tbody></table></div>');
  return h;
}

// ---------- diálogos ----------
var ent=function(id,v,extra){return '<input class="ent" id="'+id+'" value="'+esc(v==null?'':v)+'" '+(extra||'')+'>'};
var dinheiro=function(id,v){return ent(id,v==null?'':Number(v).toFixed(2).replace('.',','),'inputmode="decimal" placeholder="0,00"')};
function dlgPag(m){var U=est.U,p=m&&m!=='novo'?U.pagamentos.filter(function(x){return String(x.competencia).slice(0,7)===m})[0]:null,ult=U.pagamentos[0]||{},fx=U.financeiro||{};  // conta, quem pagou e boleto já vêm do último pagamento
  D.abrirDlg((p?'Corrigir pagamento – ':'Lançar pagamento – ')+U.contrato.unidade_nome,'<form id="f-loc-pag" novalidate><div class="dlg-corpo">'+
    D.campo('Mês de competência (mês do aluguel)','<input class="ent" type="month" id="lp-comp" value="'+esc(m&&m!=='novo'?m:hoje().slice(0,7))+'"'+(p?' disabled':'')+'>')+
    D.campo('Data do pagamento','<input class="ent" type="date" id="lp-data" value="'+esc(p&&p.data_pagamento?String(p.data_pagamento).slice(0,10):'')+'">')+
    D.campo('Valor total pago (R$)',dinheiro('lp-total',p&&p.valor_total))+
    '<p class="fraco">Quanto deste total é (o IR é calculado só sobre o aluguel):</p>'+
    D.campo('Aluguel',dinheiro('lp-alu',p&&p.valor_aluguel))+D.campo('IPTU',dinheiro('lp-iptu',p&&p.valor_iptu))+D.campo('Condomínio',dinheiro('lp-cond',p&&p.valor_condominio))+D.campo('Taxa de administração',dinheiro('lp-taxa',p&&p.valor_taxa_adm))+D.campo('Outros',dinheiro('lp-out',p&&p.valor_outros))+
    '<details class="loc-of"'+(p&&(p.pago_por||p.obs)?' open':'')+'><summary>Quem pagou, conta e observação</summary>'+D.campo('Pago por (CNPJ da clínica, outra unidade ou sócio)',ent('lp-por',p?p.pago_por:ult.pago_por||'','maxlength="200"'))+
    D.campo('Pago para qual conta (banco, agência, conta e titular)',ent('lp-conta',p?p.conta_destino:(ult.conta_destino||fx.conta_destino||''),'maxlength="300"'))+
    D.campo('Boleto em nome de',ent('lp-bol',p?p.boleto_em_nome:(ult.boleto_em_nome||fx.boleto_em_nome||''),'maxlength="200"'))+
    D.campo('Observação',ent('lp-obs',p&&!/^Valor previsto pelo contrato;/.test(p.obs||'')?p.obs:'','maxlength="1000"'))+'</details>'+
    (p&&p.data_pagamento?D.campo('Justificativa da correção','<textarea class="ent" id="lp-just" maxlength="500" placeholder="Por que está corrigindo? Vai para o histórico."></textarea>'):p?'':'<p class="fraco">Depois de salvar, anexe o comprovante na linha do mês.</p>')+D.rodapeDlg('Salvar'))}
function dlgFin(){var U=est.U,f=U.financeiro||{},c=f.comunicacao_feita==null?'':f.comunicacao_feita?'sim':'nao';
  D.abrirDlg('Comunicação ao locador – '+U.contrato.unidade_nome,'<form id="f-loc-fin" novalidate><div class="dlg-corpo">'+
    D.campo('Já foi feita?','<select class="ent" id="lf-com">'+D.opt('','Não informado',c)+D.opt('sim','Sim',c)+D.opt('nao','Não',c)+'</select>')+
    D.campo('Data','<input class="ent" type="date" id="lf-comd" value="'+esc(f.comunicacao_data?String(f.comunicacao_data).slice(0,10):'')+'">')+D.campo('Feita por',ent('lf-comp',f.comunicacao_por,'maxlength="200"'))+
    (U.financeiro?D.campo('Justificativa da alteração','<textarea class="ent" id="lf-just" maxlength="500"></textarea>'):'')+D.rodapeDlg('Salvar'))}
function dlgFis(pid){var p=est.U.pagamentos.filter(function(x){return x.id===pid})[0];if(!p)return;var ja=p.ir_retido!=null||p.reinf_enviado!=null||p.ir_darf_data||p.fiscal_obs;
  D.abrirDlg('IR retido e EFD-Reinf – '+mes(p.competencia),'<form id="f-loc-fis" data-id="'+esc(pid)+'" novalidate><div class="dlg-corpo">'+
    '<p class="fraco">Pagamento de '+brl(p.valor_total)+' em '+dt(p.data_pagamento)+' (aluguel '+brl(p.valor_aluguel)+').</p>'+
    D.campo('IR retido (R$)',dinheiro('lx-ir',p.ir_retido))+D.campo('Data de pagamento do DARF','<input class="ent" type="date" id="lx-darf" value="'+esc(p.ir_darf_data?String(p.ir_darf_data).slice(0,10):'')+'">')+
    D.campo('Informado na EFD-Reinf?','<select class="ent" id="lx-reinf">'+['','sim','nao'].map(function(v){return D.opt(v,v===''?'Não informado':v==='sim'?'Sim':'Não',p.reinf_enviado==null?'':p.reinf_enviado?'sim':'nao')}).join('')+'</select>')+
    D.campo('Observação da contabilidade',ent('lx-obs',p.fiscal_obs,'maxlength="1000"'))+(ja?D.campo('Justificativa da alteração','<textarea class="ent" id="lx-just" maxlength="500"></textarea>'):'')+D.rodapeDlg('Salvar'))}
function dlgAnx(pid){var pap=est.U.papel;var tipos=pap==='contabilidade'?[['darf','DARF']]:pap==='financeiro'?[['comprovante','Comprovante de pagamento'],['boleto','Boleto'],['outro','Outro']]:[['comprovante','Comprovante de pagamento'],['boleto','Boleto'],['darf','DARF'],['outro','Outro']];
  D.abrirDlg('Anexar arquivo ao pagamento','<form id="f-loc-anx" data-id="'+esc(pid)+'" novalidate><div class="dlg-corpo">'+D.campo('Tipo','<select class="ent" id="la-tipo">'+tipos.map(function(t){return D.opt(t[0],t[1],tipos[0][0])}).join('')+'</select>')+
    D.campo('Arquivo (PDF ou imagem)','<input class="ent" type="file" id="la-arq" accept=".pdf,image/*">')+'<p class="fraco">Nada é apagado: um arquivo novo fica junto dos anteriores.</p>'+D.rodapeDlg('Anexar'))}
// anexar o comprovante de um mês ainda não lançado: o mês nasce com o valor previsto e a data fica "a conferir"
function dlgAnxMes(m){var pv=previstoDe(est.U,m);
  D.abrirDlg('Anexar comprovante – '+mes(m),'<form id="f-loc-anxm" data-m="'+esc(m)+'" novalidate><div class="dlg-corpo">'+
    (pv&&pv.valor_previsto?'<p class="fraco">Previsto pelo contrato: '+esc(pv.valor_previsto)+(pv.vencimento?', vencimento '+esc(pv.vencimento):'')+'. A data e o valor pagos ficam "a conferir" e podem ser corrigidos depois.</p>':'<p class="fraco">A data e o valor pagos ficam "a conferir" e podem ser corrigidos depois.</p>')+
    D.campo('Tipo','<select class="ent" id="lm-tipo">'+D.opt('comprovante','Comprovante de pagamento','comprovante')+D.opt('boleto','Boleto','comprovante')+'</select>')+
    D.campo('Arquivo (PDF ou imagem)','<input class="ent" type="file" id="lm-arq" accept=".pdf,image/*">')+D.rodapeDlg('Anexar'))}
function dlgCor(){var d=est.U.contrato.dados||{},ks=GRUPOS[0][1].concat(GRUPOS[1][1]);
  D.abrirDlg('Corrigir dado do contrato – '+est.U.contrato.unidade_nome,'<form id="f-loc-cor" novalidate><div class="dlg-corpo">'+D.campo('Campo','<select class="ent" id="lc-campo">'+ks.map(function(k){return D.opt(k,k,ks[0])}).join('')+'</select>')+
    D.campo('Valor novo','<textarea class="ent" id="lc-valor" maxlength="4000">'+esc(d[ks[0]]||'')+'</textarea>')+D.campo('Justificativa','<textarea class="ent" id="lc-just" maxlength="500" placeholder="Por que está corrigindo? Vai para o histórico."></textarea>')+D.rodapeDlg('Salvar'))}

function abrir(id){D.api('arquivo',id,LAPI).then(function(r){var a=document.createElement('a');a.href=r.url;a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove()}).catch(function(x){D.avisar(x.message)})}
function exportar(){var V=est.vis||[],q=function(s){s=String(s==null?'':s);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  var K=[];GRUPOS.forEach(function(g){g[1].forEach(function(k){if(K.indexOf(k)<0)K.push(k)})});
  var head=['Unidade'].concat(K).concat(['Último pagamento (competência)','Último total pago','Meses lançados','Meses com comprovante','Comunicação ao locador','A resolver']);
  var rows=V.map(function(l){var f=l.f||{},p=l.p;return [l.c.unidade_nome].concat(K.map(function(k){return l.d[k]||''})).concat([p?mes(p.ultima):'',p?brl(p.ultimo_total):'',p?p.n:0,p?p.com_comp:0,f.comunicacao_feita==null?'':f.comunicacao_feita?'Sim'+(f.comunicacao_data?' em '+dt(f.comunicacao_data):''):'Não',l.res[1]+(l.abaixo?', pago abaixo do reajustado':'')])});
  var csv='\ufeff'+[head].concat(rows).map(function(r){return r.map(q).join(';')}).join('\r\n');
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='locacao_'+hoje()+'.csv';document.body.appendChild(a);a.click();a.remove()}

// ---------- estilo (só desta tela) ----------
(function(){var st=document.createElement('style');st.textContent=
  '.loc-cards>.card{flex:1 1 150px}.loc-cards .loc-on{outline:2px solid var(--c);outline-offset:1px}'+
  '.loc-1{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:46ch}'+
  '.tabela table.loc-t tbody td .c2l{display:block!important;-webkit-line-clamp:unset!important;overflow:visible!important}.loc-t .doc-sub{display:block;white-space:normal!important}.loc-t .link{margin-right:8px}'+
  '.loc-mais>summary h2{font-size:var(--f3)!important}.tabela table.loc-t tbody td.c1,.tabela table.loc-t tbody td.c1 b{white-space:nowrap!important;min-width:64px}'+
  '.loc-cx{padding:10px 14px}.loc-cx p{margin:0 0 6px;max-width:110ch}.loc-cx p:last-child{margin-bottom:0}.loc-res{border-left:4px solid var(--c)}'+
  '.loc-kv{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 28px}.loc-kv dd{margin-top:2px}.loc-v{font-size:var(--f1)}'+
  '.loc-arq{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:14px;padding-top:10px;border-top:1px solid var(--line)}.loc-arq .link{text-align:left}'+
  '.loc-mais{border-top:1px solid var(--line)}.loc-det{display:grid;grid-template-columns:200px minmax(0,1fr);gap:8px 20px;margin:0;padding:4px 14px 14px}.loc-det dt{color:var(--muted)}.loc-det dd{margin:0;overflow-wrap:anywhere;max-width:110ch}'+
  '.loc-of{margin:4px 0 8px}.loc-of>summary{cursor:pointer;padding:6px 0;font-weight:600}'+
  '@media(max-width:760px){.loc-kv,.loc-det{grid-template-columns:1fr}.loc-det{gap:2px}.loc-det dd{margin-bottom:10px}.loc-cards>.card{flex:1 1 40%}}';document.head.appendChild(st)})();

// ---------- registro no sistema ----------
var TELAS={'doc-locacao':telaLista,'doc-locacao-u':telaFicha};
function render(){var f=TELAS[D.estado.tela];if(f)$('#tela').innerHTML=f()}
M.telas['doc-locacao']={render:render,abrir:function(rec){if(rec)est.P=null;render()}};
M.telas['doc-locacao-u']={render:render,abrir:function(){render()}};
function irFicha(id){D.ir('doc-locacao-u');carregaU(id)}
function recarrega(){var id=est.uid;est.P=null;if(id)carregaU(id)}
M.cliques.push(function(b){
  if(b.dataset.locF){var fl=b.dataset.locF;est.pend=fl===est.pend?'':fl;render();return true}
  if(b.dataset.locVoltar){D.ir('doc-locacao');return true}
  if(b.id==='loc-csv'){exportar();return true}
  if(b.dataset.locPag){dlgPag(b.dataset.locPag);return true}
  if(b.dataset.locFin){dlgFin();return true}
  if(b.dataset.locFis){dlgFis(b.dataset.locFis);return true}
  if(b.dataset.locAnx){dlgAnx(b.dataset.locAnx);return true}
  if(b.dataset.locAnxm){dlgAnxMes(b.dataset.locAnxm);return true}
  if(b.dataset.locCor){dlgCor();return true}
  if(b.dataset.locArqc){abrir({comprovante_id:b.dataset.locArqc});return true}
  if(b.dataset.locArqk){abrir({arquivo_id:b.dataset.locArqk});return true}
  return false});
// "Limpar filtros" comum do sistema (datas.js) também desmarca o cartão
document.addEventListener('click',function(e){if(D.estado.tela!=='doc-locacao'||!(e.target.closest&&e.target.closest('#limpa-tudo')))return;est.pend='';est.busca='';setTimeout(render,0)},true);
document.addEventListener('click',function(e){var tr=e.target.closest&&e.target.closest('tr[data-loc-u]');if(!tr||e.target.closest('button,a'))return;irFicha(tr.dataset.locU)});
document.addEventListener('keydown',function(e){if(e.key!=='Enter')return;var tr=e.target.closest&&e.target.closest('tr[data-loc-u]');if(tr)irFicha(tr.dataset.locU)});
var tB;document.addEventListener('input',function(e){if(e.target.id!=='loc-busca')return;est.busca=e.target.value;clearTimeout(tB);tB=setTimeout(function(){var pos=e.target.selectionStart;render();var i=$('#loc-busca');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)});
M.mudancas.push(function(t){
  if(t.id==='lc-campo'){var v=document.getElementById('lc-valor');if(v)v.value=(est.U.contrato.dados||{})[t.value]||'';return true}return false});
M.envios.push(function(e){var id=e.target.id,v=function(x){var el=document.getElementById(x);return el?el.value:''},U=est.U;
  var grava=function(acao,dados,ok){var bt=e.target.querySelector('button[type=submit]');if(bt)bt.disabled=true;D.api(acao,dados,LAPI).then(function(r){D.fecharDlg();D.avisar(r.mensagem||'Salvo.');if(ok)ok(r);recarrega()}).catch(function(x){if(bt)bt.disabled=false;D.erroDlg(x.message)})};
  if(id==='f-loc-pag'){e.preventDefault();grava('pag_salvar',{unidade_id:U.contrato.unidade_id,competencia:v('lp-comp'),data_pagamento:v('lp-data'),valor_total:v('lp-total'),valor_aluguel:v('lp-alu'),valor_iptu:v('lp-iptu'),valor_condominio:v('lp-cond'),valor_taxa_adm:v('lp-taxa'),valor_outros:v('lp-out'),pago_por:v('lp-por'),conta_destino:v('lp-conta'),boleto_em_nome:v('lp-bol'),obs:v('lp-obs'),justificativa:v('lp-just')});return true}
  if(id==='f-loc-fin'){e.preventDefault();var F=U.financeiro||{};grava('fin_salvar',{unidade_id:U.contrato.unidade_id,comunicacao_feita:v('lf-com'),comunicacao_data:v('lf-comd'),comunicacao_por:v('lf-comp'),primeiro_pagamento:F.primeiro_pagamento?String(F.primeiro_pagamento).slice(0,10):'',boleto_em_nome:F.boleto_em_nome||'',conta_destino:F.conta_destino||'',obs:F.obs||'',justificativa:v('lf-just')});return true}
  if(id==='f-loc-fis'){e.preventDefault();grava('pag_fiscal',{pagamento_id:e.target.dataset.id,ir_retido:v('lx-ir'),ir_darf_data:v('lx-darf'),reinf_enviado:v('lx-reinf'),fiscal_obs:v('lx-obs'),justificativa:v('lx-just')});return true}
  if(id==='f-loc-cor'){e.preventDefault();grava('dados_salvar',{unidade_id:U.contrato.unidade_id,campo:v('lc-campo'),valor:v('lc-valor'),justificativa:v('lc-just')});return true}
  if(id==='f-loc-anxm'){e.preventDefault();var fm=(document.getElementById('lm-arq').files||[])[0],m=e.target.dataset.m,tpm=v('lm-tipo'),pv=previstoDe(U,m),vp=pv&&pv.valor_previsto?D.numBR(String(pv.valor_previsto).replace(/[^\d.,]/g,'')):null;
    if(!fm){D.erroDlg('Escolha o arquivo.');return true}
    var bm=e.target.querySelector('button[type=submit]');if(bm){bm.disabled=true;bm.textContent='Enviando…'}
    D.api('pag_salvar',{unidade_id:U.contrato.unidade_id,competencia:m,previsto:true,valor_total:isNaN(vp)?null:vp,valor_aluguel:isNaN(vp)?null:vp},LAPI)
      .then(function(r){return D.api('comp_url',{pagamento_id:r.id,tipo:tpm,nome:fm.name},LAPI).then(function(u){u.pid=r.id;return u})})
      .then(function(u){return fetch(u.url,{method:'PUT',headers:{'Content-Type':fm.type||'application/octet-stream'},body:fm}).then(function(x){if(!x.ok)throw new Error('Falha no envio do arquivo.');return u})})
      .then(function(u){return D.api('comp_confirmar',{pagamento_id:u.pid,tipo:tpm,path:u.path,nome:fm.name,tamanho:fm.size},LAPI)}).then(function(r){D.fecharDlg();D.avisar('Comprovante anexado. Data e valor ficam a conferir.');recarrega()})
      .catch(function(x){if(bm){bm.disabled=false;bm.textContent='Anexar'}D.erroDlg(x.message)});return true}
  if(id==='f-loc-anx'){e.preventDefault();var f=(document.getElementById('la-arq').files||[])[0],pid=e.target.dataset.id,tp=v('la-tipo');if(!f){D.erroDlg('Escolha o arquivo.');return true}
    var bt=e.target.querySelector('button[type=submit]');if(bt){bt.disabled=true;bt.textContent='Enviando…'}
    D.api('comp_url',{pagamento_id:pid,tipo:tp,nome:f.name},LAPI).then(function(u){return fetch(u.url,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream'},body:f}).then(function(r){if(!r.ok)throw new Error('Falha no envio do arquivo.');return u})})
      .then(function(u){return D.api('comp_confirmar',{pagamento_id:pid,tipo:tp,path:u.path,nome:f.name,tamanho:f.size},LAPI)}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);recarrega()})
      .catch(function(x){if(bt){bt.disabled=false;bt.textContent='Anexar'}D.erroDlg(x.message)});return true}
  return false});
window.DOC_LOC={est:est,render:render};
})();
