/* Documentos regulatórios — Locação (31/12/2026).
   Pedido do dono: a planilha de acompanhamento contratual dentro do sistema. O financeiro lança os pagamentos mês a mês
   com comprovante; a contabilidade consulta e informa IR retido e EFD-Reinf; Operações corrige os dados do contrato.
   Lê e grava pela função locacao-api; na prévia (LOC_TESTE), só a área de teste. Telas: doc-locacao (lista) e doc-locacao-u (ficha). */
(function(){
'use strict';
var D=window.DH, M=D.MOD, esc=D.esc, $=function(s){return document.querySelector(s)};
var LAPI=D.docApi.replace('documentos-api',window.LOC_TESTE?'locacao-teste-api':'locacao-api');
var est={busca:'',sit:'',pend:'',P:null,U:null,uid:null,carregando:false};
var PAPEL={operacoes:'Operações',financeiro:'Financeiro',contabilidade:'Contabilidade',fiscal:'Fiscal'};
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
function nomeLoc(t){t=util(t).replace(/^No contrato:\s*/i,'').replace(/[;.]\s*(?:pelo|no) aditivo.*$/i,'').replace(/^Sublocadora:\s*([^(]*).*$/i,'$1').replace(/, por sua procuradora.*$/i,'').replace(/(Ltda|S\/A)\s*\((?!CNPJ)[^)]*\)$/,'$1').trim().replace(/\s*\((?:CNPJ|pessoas? físicas?|representante)[^)]*\)/gi,'');return /aditivo/i.test(t)?t:t.replace(/(,\s*representad|,?\s+por (sua|seu|meio|procura)|,\s*p(ela|or) |,\s*sóci[oa]|,\s*pessoas? físicas?).*$/i,'')}
function curto(t){return util(t).split(';')[0]}
var RE_DESC=/desconto|bonifica|bônus|a partir do \d/i;
function aluguel(d){var t=util(d['Aluguel mensal']),v=valorTexto(t),r=valorTexto(d['Aluguel reajustado (cálculo)']);return {txt:t,v:v,reaj:r&&v&&Math.abs(r-v)>0.009?r:null,desc:!!v&&RE_DESC.test(t)}}
// ---------- leitura curta do contrato: tira dos textos os dados que viram campo (o texto completo continua na ficha) ----------
var RE_IDX=/IGP-M|IGP-DI|IPCA|INPC|INCC|IPC(?:\/FIPE|-Fipe)?\b|IGP\b/gi;
function indices(t){var o=[];(String(t).match(RE_IDX)||[]).forEach(function(x){x=x.toUpperCase();if(o.indexOf(x)<0)o.push(x)});return o}
function indice(d){var t=util(d['Reajuste']);if(!t||/^não consta/i.test(t))return '';
  var p=t.split(/;\s*(?:na falta|na extinção|sem acordo|índice negativo)|, ou índice que|\((?:ou|menor)/i)[0],x=indices(p);
  if(/^(anual )?(por )?livre negociação/i.test(t))return 'Negociação entre as partes; sem acordo, '+(indices(t)[0]||'outro índice');
  if(/maior/i.test(p)&&x.length>1)return 'O maior entre '+x.slice(0,-1).join(', ')+' e '+x[x.length-1];
  return x[0]||''}
function negativo(d){var t=util(d['Reajuste']),m=/(?:deflação|negativo|≤ 0|inferior a zero)\s*,\s*(?:aplica-se o\s*)?(IPCA|INCC|IGP|INPC)/i.exec(t);
  return m?'Usa o '+m[1].toUpperCase():/deflação|negativ|positiv/i.test(t)?'O aluguel não diminui':''}
function proximo(d){var t=util(d['Próximo reajuste']),m=/^(\d{2}\/\d{4})/.exec(t),n=/ – (.*)$/.exec(t);return {em:m?m[1]:'',nota:n?n[1]:m||/^não consta/i.test(t)?'':t}}
function vigencia(d){var ev=((d._historico||{}).eventos||[]).filter(function(e){return e.tipo==='contrato'&&/\d{4}/.test(e.vigencia||'')});if(!ev.length)return null;
  var e=ev[ev.length-1],v=e.vigencia,m=/(\d{2}\/\d{2}\/\d{4}) a (\d{2}\/\d{2}\/\d{4})/.exec(v),x=v.match(/\d{2}\/\d{2}\/\d{4}/g)||[];
  if(!m&&x.length<2)return null;return {de:m?m[1]:x[0],ate:m?m[2]:x[x.length-1],prev:!m,assinado:e.data||'',texto:e.o_que||''}}
function faltam(ate){var h=hoje(),a=ate.split('/'),n=(+a[2]-+h.slice(0,4))*12+(+a[1]-+h.slice(5,7))-(+a[0]<+h.slice(8,10)?1:0);
  if(a[2]+a[1]+a[0]<h.replace(/-/g,''))return 'prazo terminado';if(n<1)return 'termina em menos de 1 mês';var y=Math.floor(n/12),m=n%12;
  return (y===1&&!m||!y&&m===1?'falta ':'faltam ')+[y?D.plural(y,'ano','anos'):'',m?D.plural(m,'mês','meses'):''].filter(Boolean).join(' e ')}
function endereco(d){var o=[],vg=vigencia(d);((d._historico||{}).eventos||[]).filter(function(e){return e.tipo==='contrato'&&(!vg||String(e.vigencia||'').indexOf(vg.de)>=0)}).forEach(function(e){
    var m=/((?:lojas?|salas?|unidade|sala comercial)[^,;:()]{0,25},?\s*(?:da |das |\d)?[^,;:()]{0,12})?\b((?:Rua|Av\.|Avenida|Alameda|Praça)\s(?:T-\d+, qd\. \d+, lt\. \d+|[^,;:()\d]+\d[\d\/]{5,}|[^,;:()]+,\s*(?:nº\s*)?[\d][\d.\-A-Z\/]*))/.exec(e.o_que||'');if(m&&o.indexOf(m[2])<0)o.push(m[2])});return o}
function formaPg(t0){var t=t0;t=t.replace(/\([^)]*\)/g,' ').split(';').filter(function(x){return !/^\s*(vedad|proibid)|só se o boleto|parte do 1º|1º aluguel \(/i.test(x)}).join(';').replace(/(vedad|proibid|não aceita)[^;]*/gi,'');
  var o=[];[['Boleto',/boleto|cobrança bancária/i],['PIX',/\bPIX\b/i],['Transferência',/transfer|TED/i],['Depósito',/depósito/i]].forEach(function(k){if(k[1].test(t))o.push(k[0])});if(!o.length&&/diretamente à locadora/i.test(t0))return 'Direto ao locador';if(!o.length&&/\(/.test(t0)&&t0.indexOf('§')<0)return formaPg(t0.replace(/[()]/g,' ')+' ');return o.join(', ').replace(/, ([^,]*)$/,' ou $1')}
function diaVenc(d){var n={},c=((d._historico||{}).cronograma||[]),t=util(d['Vencimento e forma de pagamento']);
  if(/^não consta/i.test(t))return '';
  if(/5º dia útil/i.test(t))return 'Até o 5º dia útil';var ds=/último dia de cada mês de vigência, pago até o (\d+)º dia subsequente/.exec(t);if(ds)return 'Até '+ds[1]+' dias após o mês de vigência';
  c.forEach(function(x){if(x.vencimento){var k=x.vencimento.slice(0,2);n[k]=(n[k]||0)+1}});
  var ks=Object.keys(n).sort(function(a,b){return n[b]-n[a]}),m=/\b(?:dia|até o dia)\s+(\d{1,2})\b/i.exec(t)||/^(\d{1,2})º dia/.exec(t);
  if(ks.length&&!(ks[0]>'27'&&ks.length>1))return 'Dia '+ks[0];return /último dia/i.test(t)&&!m?'Último dia do mês':m?'Dia '+m[1].padStart(2,'0'):''}
function refere(t){return /vencido\/antecipado não|não (especifica|diz) se/i.test(t)?'Não consta no contrato':/antecipad/i.test(t)&&!/antecipada (só|vedada)|cobrança antecipada/i.test(t)?'Mês a vencer (antecipado)':/mês vencido|subsequente|mês seguinte|mês anterior/i.test(t)?'Mês vencido':''}
function administra(d){var v=util(d['Vencimento e forma de pagamento']),k=/representad[ao]s? pel[ao]s?\s+(.*)$|, pela\s+(.*)$|procuradora\s+(.*)$/i.exec(util(d['Locador'])),q=k?(k[1]||k[2]||k[3]):'';
  var a=/(?:administradora|administração|imobiliária|pago à|pela|por)\s+([A-ZÀ-Ú][^;,()]*?(?:Ltda\.?(?:\s*-?\s*ME)?|S\.A\.))/.exec(v)||/(?:administradora|administração|pago à|pela|por)\s+((?:URBS |Imobiliária )?[A-ZÀ-Ú][^;,()]*?(?:Imóveis|Imobiliários|Imobiliária))(?=[\s;,.()]|$)/.exec(v);
  if(a&&!/locadora\s*$/i.test(v.slice(0,a.index)+a[0].replace(a[1],'')))return a[1].trim();
  return /Imob|Imóveis|Corretora/i.test(q)&&!/advogad|Distribuidora/i.test(q)?q.replace(/\s*\(CNPJ[^)]*\)/g,'').trim():''}
function reajustes(d){var t=util(d['Reajustes que já deveriam ter sido aplicados (até 30/12/2026)']),o=[],re=/(\d{2}\/\d{4}): (.*?)(-?\d+,\d{2})%\s*\(([^()]*\d{4}[–-][^()]*)\)/g,m;
  while((m=re.exec(t)))o.push({em:m[1],idx:indices(m[2])[0]||'',pct:m[3],per:m[4],neg:/negativo/i.test(m[2])});return o}
function partesTexto(t){var o=[];util(t).split(/;\s*/).forEach(function(p){var m=/^([^:]{3,60}):\s+(.*)$/.exec(p);if(m)o.push([m[1].charAt(0).toUpperCase()+m[1].slice(1),m[2]]);else if(o.length)o[o.length-1][1]+='; '+p;else o.push(['',p])});return o}
// valores previstos agrupados: meses seguidos com o mesmo valor viram uma linha
// o mesmo valor em toda a tela: centavos de arredondamento do cálculo mês a mês cedem ao valor reajustado do contrato
function semCentavos(d,x){var v=valorTexto(x),r=valorTexto(d['Aluguel reajustado (cálculo)']);return v&&r&&v!==r&&Math.abs(v-r)<1?brl(r):x}
function degraus(d){var o=[];((d._historico||{}).cronograma||[]).forEach(function(c){if(c.situacao==='antes_do_inicio'||!c.competencia)return;var v=c.situacao==='carencia'?'Carência':semCentavos(d,c.valor_previsto)||'A confirmar',u=o[o.length-1];if(u&&u.v===v)u.ate=c.competencia;else o.push({de:c.competencia,ate:c.competencia,v:v,st:c.situacao,base:c.base||''})});return o}
// por que o aluguel muda em cada período, em poucas palavras
function motivos(DG,RJ,usados,al){var desc=false,ant=null;return DG.map(function(g){
  if(g.v==='Carência')return 'Não se paga aluguel';
  var r=RJ.filter(function(x){return !x.neg&&x.em===mes(g.de)})[0],q=/(?:bonificação|desconto)(?: de)? (R\$ [\d.]+,\d{2})/i.exec(g.base),o=[],era=desc;desc=!!q||(!!r&&desc);
  if(r){usados.push(r.em);o.push('Reajuste de '+r.pct+'% ('+r.idx+' de '+r.per.replace(/[–-]/,' a ')+')')}
  if(q)o.push((r?'com':'Com')+' desconto de '+q[1]);
  var v=valorTexto(g.v),meses=g.de===g.ate?'Mês proporcional':'Desconto ou proporcional';
  if(r&&!q&&era&&ant&&v>ant*(1+D.numBR(r.pct)/100)+1)o.push('fim do desconto');
  if(!o.length)o.push(g.v==='A confirmar'?meses+', valor a conferir':g.st==='parcial'?meses:era&&v>ant?'Fim do desconto':ant&&Math.abs(v-ant)>1&&!(al.v&&Math.abs(v-al.v)<1)?'Novo valor previsto no contrato':'Valor do contrato');
  if(v&&(g.st!=='parcial'||q))ant=v;return o.join(', ')})}
// quem aluga hoje: nome e tipo
function locatario(d){var pe=((d._historico||{}).periodos||[]);return lerLocatario(pe.length?String(pe[pe.length-1].locatario||''):util(d['Como está no contrato']))}
function lerLocatario(x){if(!x||/^(Sem contrato|Contrato da clínica)/i.test(x))return {nome:'',tipo:''};
  var pf=/pessoas? físicas?/i.test(x),pj=/Ltda/i.test(x),ou=/outra unidade|Vila Velha Ltda \+/i.test(x);
  return {nome:x.replace(/\s*\+\s*/g,' e ').replace(/(?:sócios? )?pessoas? físicas? \(([^)]*)\)/gi,'$1').replace(/outra unidade:\s*/gi,'').replace(/\s*\((?:solidários|Locatário \d|co-locatária[^)]*|sublocatária)\)/gi,'').replace(/, (?:solidários|nos dois contratos|Locatário \d)/g,'').trim(),
    tipo:pf&&pj?'Sócio e clínica':pf?(/sócio/i.test(x)?(/sócios/i.test(x)?'Sócios (pessoas físicas)':'Sócio (pessoa física)'):'Pessoa física'):ou?'Outra unidade':'A própria clínica'}}
// locatário e locador de cada período, com pessoa física ou jurídica (base do cálculo da contabilidade)
var RE_PJ=/Ltda|S\/A|Fundo|Sociedade|Participações|Empreendimentos/i;
function periodosLoc(d){return ((d._historico||{}).periodos||[]).map(function(x){var q=String(x.locatario||''),pf=/pessoas? físicas?/i.test(q),pj=/Ltda|S\/A/i.test(q),lo=String(x.locador||'').replace(/\s*\([^)]*\)/g,'').split(/;(?!\s*\d+:)/)[0].trim();
  return {x:x,fora:/sem a Dr\. Hair/i.test(q),nome:lerLocatario(q).nome.replace(/\s*\(contrato principal[^)]*\)/,''),pes:pf&&pj?'Pessoa jurídica e pessoa física':pj?'Pessoa jurídica':pf?'Pessoa física':'',quando:(x.de||'não consta')+(x.ate==='hoje'?' até hoje':' a '+(x.ate||'não consta')),loc:lo,locPes:lo?(RE_PJ.test(lo)?'Pessoa jurídica':'Pessoa física'):''}})}
// histórico de cada parte em separado; períodos seguidos com a mesma pessoa viram um só
function juntaPer(L,k,kp){var o=[];L.forEach(function(x){var u=o[o.length-1];if(!x[k])return;if(u&&u.nome===x[k]&&u.pes===x[kp]&&u.fora===x.fora)u.ate=x.x.ate;else o.push({de:x.x.de,ate:x.x.ate,nome:x[k],pes:x[kp],fora:x.fora,x:x.x})});
  o.forEach(function(u){u.quando=(u.de||'não consta')+(u.ate==='hoje'?' até hoje':' a '+(u.ate||'não consta'))});return o}
function daRede(x){return !x.fora}
function locadoresPer(d){return juntaPer(periodosLoc(d),'loc','locPes')}
function locatariosPer(d){return juntaPer(periodosLoc(d),'nome','pes')}
// quanto se paga neste mês pelo contrato: carência, valor com desconto ou valor com reajuste
function agora(d,al){var D1=degraus(d),m=hoje().slice(0,7),i=-1;D1.forEach(function(g,k){if(g.de<=m&&g.ate>=m)i=k});
  var g=D1[i],px=D1.slice(i+1).filter(function(x){return valorTexto(x.v)})[0],v=g?valorTexto(g.v):null,base=al.reaj||al.v;
  if(g&&g.v==='Carência')return {car:true,ate:g.ate,v:null,sub:'até '+mes(g.ate)+(px?', depois '+px.v:'')};
  if(!g&&D1.length&&D1[0].de>m)return {v:base,sub:'começa em '+mes(D1[0].de)};
  if(v&&base&&Math.abs(v-base)<1)v=base;
  if(!v)return {v:base,sub:al.reaj?'com o reajuste calculado':al.desc?'tem desconto ou aumento previsto':''};
  return {v:v,sub:al.reaj&&Math.abs(v-base)<1?'com o reajuste calculado':base&&v<base-1?'com desconto; cheio '+brl(base):px&&Math.abs(valorTexto(px.v)-v)>1?'passa a '+px.v+' em '+mes(px.de):''}}
// locadores com CPF/CNPJ lidos do contrato; só valem se o nome ainda está no campo Locador (que pode ser corrigido na tela)
function donos(lista,lo){var n=function(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()},L=n(lo),fam=/^\d+ locadores/.test(L);
  return (lista||[]).filter(function(x){return fam||L.indexOf(n(x.nome).replace(/ \(n.*$/,''))>=0}).map(function(x){var c=String(x.documento||'').replace(/\D/g,'');return {nome:x.nome,doc:x.documento?(c.length===14?'CNPJ ':'CPF ')+x.documento:''}})}
function donosHtml(o){return o.map(function(x){return '<span class="loc-dono">'+esc(x.nome)+(x.doc?'<span class="fraco doc-sub num">'+esc(x.doc)+'</span>':'')+'</span>'}).join('')}
// a única coisa a resolver no contrato, em poucas palavras: [chave do filtro, texto, cor]
function andamento(d){return util(d['Aditivo em andamento'])}
// erros do contrato, um por linha: dado | como está | como deve ficar
function erros(d){return util(d['O que corrigir']).split('\n').map(function(l){return l.split('|').map(function(x){return x.trim()})}).filter(function(x){return x[0]})}
function resolver(d){var c=String(d['Temos o contrato?']||''),a=String(d['Precisa de aditivo?']||'');
  if(/^Não temos|^Não –/.test(c))return ['semcont','Pedir o contrato','d'];
  // o aditivo já existe ou já foi pedido e só depende dos outros: não é mais "fazer aditivo"
  if(andamento(d)&&!/^Basta/.test(a)&&!/falta só o contrato/i.test(a))return ['andam','Aditivo em andamento','i'];
  if(/^Sim/.test(a))return ['aditivo',/aditivo já feito|sem assinaturas/i.test(a)?'Assinar o aditivo':/quando a empresa tiver CNPJ/i.test(a)?'Aditivo após o CNPJ':'Fazer aditivo','d'];
  if(/^Basta/.test(a))return ['comunicacao','Comunicar o locador','a'];
  if(erros(d).length&&/^Correção/.test(a))return ['corrigir','Corrigir o contrato','a'];
  if(/INCOMPLETO/.test(c))return ['assinar','Faltam assinaturas','a'];
  if(/ERRO/.test(c)||/^Correção/.test(a))return ['corrigir','Corrigir o contrato','a'];
  if(pedido(d))return ['conferir','Pedir documentos','a'];
  return ['','Em ordem','s']}
// só temos aditivo: o contrato original é citado, com data, mas o arquivo nunca entrou. Some sozinho quando o contrato for anexado
function faltaContrato(d,arqs){var e=((d._historico||{}).eventos||[]).filter(function(y){return y.tipo==='contrato'&&y.data&&/^não está/i.test(y.documento||'')})[0];return e&&!(arqs||[]).some(function(a){return /^CONTRATO/i.test(a.nome)})?e.data:''}
// outros documentos citados no contrato que não temos (dados._faltam: nome e palavras do arquivo). Some quando um arquivo do contrato tiver todas as palavras de uma das opções
function faltaDocs(d,arqs){var N=(arqs||[]).map(function(a){return String(a.nome).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()});return (d._faltam||[]).filter(function(x){return !N.some(function(n){return (x.arquivo||[]).some(function(o){return o.split(' ').every(function(w){return n.indexOf(w)>=0})})})}).map(function(x){return x.nome})}
var FILTROS=[['sol','Solicitações abertas','--blue'],['aditivo','Aditivo a resolver','--red'],['andam','Aditivo em andamento','--blue'],['comunicacao','Comunicar o locador','--amber'],['assinar','Faltam assinaturas','--amber'],['corrigir','Corrigir o contrato','--amber'],['conferir','Pedir documentos','--amber'],['semcont','Pedir o contrato','--red'],['ende','Endereço a conferir','--amber'],['reaj','Pago abaixo do previsto','--red']];

// conferência do endereço: contrato comparado com o cartão CNPJ (feita na leitura dos documentos)
var SIT_END={ok:['Confere','s'],comp:['Completar endereço','a'],dif:['Endereço diferente','d'],scn:['Ainda sem cartão CNPJ','n'],sct:['Sem contrato para comparar','n']};
function confEnd(d){return d._endereco||{}}

// meses pagos com aluguel menor que o previsto para aquele mês (carência, desconto e data de cada reajuste já entram no previsto)
function abaixoPrev(d,p){if(!p)return [];var g=degraus(d);return (p.meses||(p.ultima&&p.ultimo_aluguel!=null?[{m:String(p.ultima).slice(0,7),v:p.ultimo_aluguel}]:[])).filter(function(x){var q=g.filter(function(y){return y.de.slice(0,7)<=x.m&&y.ate.slice(0,7)>=x.m})[0],v=q&&valorTexto(q.v);return v&&Number(x.v)+1<v}).map(function(x){return x.m}).sort()}
function linhas(){
  var P=est.P,pag={},fin={},arq={};(P.arquivos||[]).forEach(function(a){(arq[a.unidade_id]=arq[a.unidade_id]||[]).push(a)});P.pagamentos.forEach(function(p){pag[p.unidade_id]=p});P.financeiro.forEach(function(f){fin[f.unidade_id]=f});var lcd={},sol={};(P.locadores||[]).forEach(function(x){(lcd[x.unidade_id]=lcd[x.unidade_id]||[]).push(x)});(P.solicitacoes||[]).forEach(function(x){(sol[x.unidade_id]=sol[x.unidade_id]||[]).push(x)});
  return P.contratos.filter(function(c){return !D.estado.unidade||c.unidade_id===D.estado.unidade}).map(function(c){var d=c.dados||{},p=pag[c.unidade_id]||null,al=aluguel(d);
    return {c:c,d:d,p:p,donos:donos(lcd[c.unidade_id],d['Locador']),lcd:lcd[c.unidade_id]||[],sol:sol[c.unidade_id]||[],f:fin[c.unidade_id]||null,al:al,res:resolver(d),falta:faltaContrato(d,arq[c.unidade_id]),fdocs:faltaDocs(d,arq[c.unidade_id]),abaixo:abaixoPrev(d,p)}});
}

function telaLista(){
  var P=est.P,h=D.titulo('Locação',P?'<button type="button" class="botao sec" id="loc-csv">Exportar planilha</button>':'','');
  if(est.erro&&!P)return h+'<p class="vazio">'+esc(est.erro)+'</p>';
  if(!P){carregaP();return h+'<p class="vazio">Carregando…</p>'}
  var L=linhas(),q=est.busca.toLowerCase(),passa=function(l,f){return f==='sol'?l.sol.length>0:f==='ende'?/dif|comp/.test(confEnd(l.d).situacao||''):f==='reaj'?l.abaixo.length>0:f==='andam'?!!andamento(l.d):f==='semcont'&&l.falta||f==='conferir'&&l.fdocs.length?true:l.res[0]===f};
  h+='<div class="cards loc-cards">'+FILTROS.map(function(k){var n=L.filter(function(l){return passa(l,k[0])}).length;if(!n&&est.pend!==k[0])return '';
    return '<button type="button" class="card'+(est.pend===k[0]?' loc-on':'')+'" aria-pressed="'+(est.pend===k[0])+'" style="--c:var('+k[2]+')" data-loc-f="'+k[0]+'"><span class="ac">'+esc(k[1])+'</span><span class="nums"><span class="v">'+n+'</span></span></button>'}).join('')+'</div>';
  var V=L.filter(function(l){if(q&&[l.c.unidade_nome,l.d['Razão social'],l.d['CNPJ'],l.d['Locador'],confEnd(l.d).contrato,locatario(l.d).nome].concat(periodosLoc(l.d).map(function(x){return x.fora?'':x.nome+' '+x.loc}),l.lcd.map(function(x){var c=String(x.documento||'');return x.nome+' '+c+' '+c.replace(/\D/g,'')})).join(' ').toLowerCase().indexOf(q)<0)return false;return !est.pend||passa(l,est.pend)});
  est.vis=V;
  h+='<div class="filtros"><label class="campo c-busca"><span>Buscar</span><input class="busca" id="loc-busca" type="search" placeholder="Unidade, CNPJ, endereço, locador ou locatário" value="'+esc(est.busca)+'"></label>'+
    '<span class="contagem">'+D.plural(V.length,'unidade','unidades')+'</span></div>';
  h+='<div class="tabela cartoes loc-l"><table class="loc-t" data-funil="nao"><thead><tr><th>Unidade</th><th>Locador</th><th>Locatário</th><th>Contrato</th><th>Aluguel atual</th><th>Reajuste</th><th>Último pago</th><th>A resolver</th></tr></thead><tbody>'+
    V.map(function(l){var p=l.p,d=l.d,ag=agora(d,l.al),pr=proximo(d),lo=util(d['Locador']),lt=locatario(d),vg=vigencia(d),dv=diaVenc(d),sem=l.res[0]==='semcont',nao='<span class="fraco">'+(sem?'—':'não consta')+'</span>';
      var cel=function(r,v,sub){return '<td class="cl'+(v?'':' vz')+'"><span class="rot-m">'+r+'</span><span class="loc-val">'+(v||nao)+(v&&sub?'<span class="fraco doc-sub">'+sub+'</span>':'')+'</span></td>'};
      return '<tr class="lp" data-loc-u="'+esc(l.c.unidade_id)+'" tabindex="0"><td class="c1"><b>'+esc(l.c.unidade_nome)+'</b><span class="fraco doc-sub num">'+esc(/\d/.test(d['CNPJ']||'')?d['CNPJ']:/^Empresa/.test(d['Razão social']||'')?d['Razão social']:'')+'</span>'+(confEnd(d).contrato?'<span class="fraco doc-sub">'+esc(confEnd(d).contrato)+'</span>':'')+'</td>'+
        cel('Locador',lo&&!sem?(locadoresPer(d).filter(daRede).map(function(x){var o=donos(l.lcd,x.x.locador);return '<span class="loc-dono"><b class="num">'+esc(x.quando)+'</b>'+(o.length?o.map(function(y){return '<span class="loc-lin">'+esc(y.nome)+'</span>'+(y.doc?'<span class="fraco doc-sub num">'+esc(y.doc)+'</span>':'')}).join(''):'<span class="loc-lin">'+esc(x.nome)+'</span>')+'<span class="fraco doc-sub">'+esc(x.pes)+'</span></span>'}).join('')||(l.donos.length?donosHtml(l.donos):esc(nomeLoc(lo)))):'')+
        cel('Locatário',lt.nome&&!sem?(locatariosPer(d).filter(daRede).map(function(x){return '<span class="loc-dono"><b class="num">'+esc(x.quando)+'</b><span class="loc-lin">'+esc(x.nome)+'</span><span class="fraco doc-sub">'+esc(x.pes)+'</span></span>'}).join('')||esc(lt.nome)):'')+
        cel('Contrato',vg?'<span class="num loc-nq">'+vg.de+' a '+vg.ate+'</span>':'',vg?(vg.prev?'datas previstas':esc(faltam(vg.ate))):'')+
        cel('Aluguel atual',ag.car?'<b>Em carência</b>':ag.v?'<b class="num">'+brl(ag.v)+'</b>':'',[esc(ag.sub==='com o reajuste calculado'?'reajustado':ag.sub).replace(/R\$ /g,'R$\u00a0'),dv?'vence '+esc(dv.charAt(0).toLowerCase()+dv.slice(1)):''].filter(Boolean).join('</span><span class="fraco doc-sub">'))+
        cel('Reajuste',pr.em?'<span class="num">'+pr.em+'</span>':indice(d)?'<span class="fraco">data a confirmar</span>':'',esc(indice(d)))+
        '<td class="cl'+(sem&&!p?' vz':'')+'"><span class="rot-m">Último pagamento</span><span class="loc-val num">'+(p&&p.ultima?mes(p.ultima)+(p.ultimo_total==null?'<span class="fraco doc-sub">valores a preencher</span>':'<span class="doc-sub">'+brl(p.ultimo_total)+'</span>'):'<span class="fraco">nenhum</span>')+(p&&p.com_comp<p.n?'<span class="fraco doc-sub">'+(p.n-p.com_comp)+' sem comprovante</span>':'')+'</span></td>'+
        '<td class="cl loc-sit">'+(l.falta?D.tag(['Falta o contrato','d'])+' ':'')+D.tag([l.res[1],l.res[2]])+(l.fdocs.length?' '+D.tag(['Falta documento','d'])+'<span class="fraco doc-sub loc-err">'+esc(l.fdocs.join('; '))+'</span>':'')+(l.res[0]==='corrigir'&&erros(d).length?'<span class="fraco doc-sub loc-err">'+esc(erros(d).map(function(x){return x[0]}).join(', '))+'</span>':'')+(andamento(d)&&l.res[0]!=='andam'?' '+D.tag(['Aditivo em andamento','i']):'')+(/dif|comp/.test(confEnd(d).situacao||'')?' '+D.tag(SIT_END[confEnd(d).situacao]):'')+(l.abaixo.length?' <span class="selo d">'+(l.abaixo.length===1?'Pago abaixo em '+mes(l.abaixo[0]):l.abaixo.length+' meses pagos abaixo')+'</span>':'')+(l.sol.length?' <span class="selo i">'+D.plural(l.sol.length,'solicitação aberta','solicitações abertas')+'</span>':'')+'</td></tr>'}).join('')+
    (V.length?'':'<tr><td colspan="8" class="vazio">Nenhuma unidade encontrada.</td></tr>')+'</tbody></table></div>';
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
var GRUPOS=[['Contrato',['Temos o contrato?','Assinaturas que faltam','Precisa de aditivo?','Aditivo em andamento','O que corrigir','O que pedir','Andamento','Locatário hoje','Como está no contrato','Locador','Locador PF ou PJ','Cláusula de cessão / transferência']],
  ['Valores e prazos',['Aluguel mensal','Aluguel reajustado (cálculo)','Reajuste','Próximo reajuste','Reajustes que já deveriam ter sido aplicados (até 30/12/2026)','Forma de pagamento','Vencimento e forma de pagamento','Data do 1º pagamento','Carência','Garantia','Encargos (IPTU, condomínio, seguro, contas)','Multa','Observações sobre valores','Onde está no contrato']],
  ['Empresa',['Razão social','CNPJ','Nome fantasia']]];
// texto completo da leitura, recolhido: os blocos acima mostram só o resumo de cada um
var TEXTOS=['Cláusula de cessão / transferência','Aluguel mensal','Reajuste','Vencimento e forma de pagamento','Data do 1º pagamento','Carência','Como está no contrato','Locador','Observações sobre valores','Onde está no contrato'];
var TIPO_ARQ={comprovante:'Comprovante',boleto:'Boleto',darf:'DARF'};

function telaFicha(){
  var U=est.U;
  if(!U)return D.titulo('Locação','','')+'<p class="vazio">'+(est.erro?esc(est.erro):'Carregando…')+'</p>';
  var d=U.contrato.dados||{},pap=U.papel,op=pap==='operacoes',fi=pap==='financeiro'||op,ct=pap==='contabilidade'||pap==='fiscal'||op,f=U.financeiro,res=resolver(d),al=aluguel(d),sem=res[0]==='semcont';
  var h=D.titulo(U.contrato.unidade_nome,(op?'<button type="button" class="botao sec" data-loc-cor="1">Corrigir um dado</button>':'')+'<button type="button" class="botao sec" data-loc-voltar="1">Voltar à lista</button>',esc(d['Razão social']||'')+(d['CNPJ']?' · '+esc(d['CNPJ']):''));

  // arquivos do contrato, sempre no início: o contrato que vale hoje primeiro
  var PE=(d._historico||{}).periodos||[],ulP=PE[PE.length-1]||{},EV=(d._historico||{}).eventos||[],tpA=function(n){if(/VISTORIA/i.test(n))return 3;var q=EV.filter(function(y){return y.documento===n}).map(function(y){return y.tipo});return q.indexOf('contrato')>=0?0:q.indexOf('aditivo')>=0||/ADITIVO/i.test(n)?1:/^CONTRATO/i.test(n)?0:2};
  var vale=function(n){return n===(ulP.documento||ulP.base)?1:0};
  var AR=U.arquivos.slice().sort(function(a,b){return vale(b.nome)-vale(a.nome)||tpA(a.nome)-tpA(b.nome)});
  var fc=faltaContrato(d,AR),fd=faltaDocs(d,AR);
  var arqs=AR.length||!sem?'<div class="loc-arqs">'+(fc?'<div class="loc-fl"><span>Contrato original de '+esc(fc)+'</span><span class="loc-flb">'+D.tag(['Falta o contrato','d'])+'</span></div>':'')+fd.map(function(x){return '<div class="loc-fl"><span>'+esc(x)+'</span><span class="loc-flb">'+D.tag(['Falta documento','d'])+'</span></div>'}).join('')+(AR.length?AR.map(function(a){return '<div class="loc-fl"><span>'+esc(a.nome.replace(/\.pdf$/i,''))+'</span><span class="loc-flb"><button type="button" class="botao sec mini" data-loc-arqk="'+esc(a.id)+'">Ver</button><button type="button" class="botao sec mini" data-loc-baixa="'+esc(a.id)+'">Baixar</button></span></div>'}).join(''):'<div class="loc-fl"><span class="fraco">O arquivo do contrato não está no sistema.</span></div>')+'</div>':'';

  // 1. o que falta resolver (só aparece quando há algo)
  var pedir=pedido(d),falta=util(d['Assinaturas que faltam']),anda=util(d['Andamento']),andam=andamento(d);if(andam&&/aditivo|alteração/i.test(falta)&&!/contratos/i.test(falta))falta='';if(andam&&/aditivo de|pedido de troca/i.test(anda))anda='';
  var er=erros(d);if(er.length&&res[0]==='corrigir')falta='';
  if(res[0]||pedir||falta||er.length){
    h+='<section class="sec loc-res" style="--c:var('+(res[2]==='d'?'--red':res[2]==='i'?'--blue':'--amber')+')"><div class="sh"><h2>'+esc(res[0]?res[1]:er.length?'Corrigir o contrato':'A conferir')+'</h2></div><div class="loc-cx">'+
      (andam?'<p>'+(res[0]==='andam'?'':'<b>Aditivo em andamento:</b> ')+esc(andam)+'</p>':'')+
      (er.length?'<div class="loc-ert"><div class="loc-erh"><span>O que corrigir</span><span>Como está</span><span>Como deve ficar</span></div>'+er.map(function(x){return '<div><b>'+esc(x[0])+'</b><span data-r="Como está: ">'+esc(x[1]||'—')+'</span><span data-r="Como deve ficar: ">'+esc(x[2]||'—')+'</span></div>'}).join('')+'</div>':'')+
      (pedir?'<p>'+(andam&&res[0]==='andam'||er.length?'<b>Próximo passo:</b> ':'')+esc(pedir)+'</p>':res[0]&&!falta?'<p>'+esc(d['Precisa de aditivo?']||'')+'</p>':'')+(falta?'<p><b>Assinaturas:</b> '+esc(falta)+'</p>':'')+(anda?'<p class="fraco">'+esc(anda)+'</p>':'')+'</div></section>'}

  // 2. contrato: o essencial à vista; o restante recolhido
  var li=function(k,v,sub,cls){return v?'<div'+(cls?' class="'+cls+'"':'')+'><dt>'+k+'</dt><dd>'+v+(sub?'<span class="fraco doc-sub">'+sub+'</span>':'')+'</dd></div>':''};
  var maius=function(x){return x?x.charAt(0).toUpperCase()+x.slice(1):''},fo=formaHoje(U),fh=f&&f.forma_hoje;
  var HI=d._historico;
  function blocos(){
    var vg=vigencia(d),en=endereco(d),lt=locatario(d),lo=util(d['Locador']),ag=agora(d,al),tv=util(d['Vencimento e forma de pagamento']),pr=proximo(d),RJ=reajustes(d),DG=degraus(d),m=hoje().slice(0,7);
    var cn=/^[^(]*\(CNPJ ([\d.\/-]+)\)/.exec(lo),rp=/representad[ao]s? (?:pel[ao]s?|por) (.*)$/i.exec(lo),adm=administra(d),lcn=/Ltda \(CNPJ ([\d.\/-]+)\)/.exec(d['Como está no contrato']||'');
    var pf=d['Locador PF ou PJ']||'',tipoL=pf==='PF'?'Pessoa física':pf==='PJ'?'Pessoa jurídica':'';
    var repr=rp?rp[1].replace(/\s*\(CNPJ[^)]*\)/g,'').replace(/^(procuradora|administradora|diretora|sócia administradora|sócia) /,''):'';if(adm&&repr&&(repr.indexOf(adm.slice(0,12))>=0))repr='';
    var novoL=/(?:pelo|no) aditivo[^:]*?(?::|passaria a ser)\s*(.*)$/i.exec(lo);
    var usados=[],MT=motivos(DG,RJ,usados,al),tab=DG.filter(function(g){return g.v!=='A confirmar'}).length>1,tc=util(d['Carência']),temCar=tc&&!/^não (consta|se aplica)/i.test(tc),e=confEnd(d),o=donos(U.locadores,lo),mu=util(d['Multa']);
    var rt=util(d['Aluguel reajustado (cálculo)']),nota=((/ – (.*)$/.exec(rt)||[])[1]||'').replace(/^Base.*$/,''),dev=util(d['Reajustes que já deveriam ter sido aplicados (até 30/12/2026)']);
    // 1. quatro números que resumem o contrato
    var k=function(r,v,sub){return '<div><dt>'+r+'</dt><dd><b>'+v+'</b>'+(sub?'<span class="fraco doc-sub">'+sub+'</span>':'')+'</dd></div>'};
    var topo='<dl class="loc-k loc-k3">'+k('Aluguel atual',ag.car?'Em carência':ag.v?brl(ag.v):'Não consta',esc(ag.sub==='com o reajuste calculado'?'já com o reajuste':ag.sub))+
      k('Vencimento',esc(diaVenc(d)||'Não consta'),esc(refere(tv)))+
      k('Próximo reajuste',pr.em?pr.em:indice(d)?'Data a confirmar':'Não consta',esc([indice(d),pr.nota].filter(Boolean).join(' · ')))+'</dl>';
    // 2. dados em pares: esquerda e direita na mesma linha
    var rjs=RJ.filter(function(r){return !tab||usados.indexOf(r.em)<0}).map(function(r){return r.em+': '+(r.neg?r.idx+' negativo ('+r.pct+'%), sem aumento':'+ '+r.pct+'% ('+r.idx+' de '+r.per.replace(/[–-]/,' a ')+')')});
    // três quadros: quem são as partes, o dinheiro e as condições do contrato
    var hPartes='<dl class="loc-d">'+(PE.length?'':(o.length?li(o.length>1?'Locadores':'Locador',donosHtml(o)):li('Locador',esc(nomeLoc(lo)||'—'),[tipoL,cn?'CNPJ '+cn[1]:''].filter(Boolean).join(' · ')))+
      li('Locatário',esc(lt.nome||'—'),[esc(lt.tipo),lcn&&/Ltda/.test(lt.nome)&&lt.nome.indexOf(' e ')<0?'CNPJ '+lcn[1]:''].filter(Boolean).join(' · ')))+
      li('Administradora',esc(adm))+
      li('Representante do locador',esc(novoL?'':repr))+
      li('Novo locador pelo aditivo',esc(novoL?novoL[1].replace(/\s*\(CNPJ[^)]*\)/g,''):''),novoL?((/CNPJ [\d.\/-]+/.exec(novoL[1])||[''])[0]||'ver a linha do tempo'):'')+
      li('Comunicação ao locador',(f&&f.comunicacao_feita!=null?(f.comunicacao_feita?'Feita'+(f.comunicacao_data?' em '+dt(f.comunicacao_data):''):'Ainda não feita'):'Não informada')+(fi?' <button type="button" class="botao sec mini" data-loc-fin="1">'+(f&&f.comunicacao_feita!=null?'Alterar':'Informar')+'</button>':''),f&&f.comunicacao_por?'por '+esc(f.comunicacao_por):'')+'</dl>';
    var hFin=topo+'<dl class="loc-d">'+li('Forma de pagamento',(fh?esc(fh):esc(fo||'Não consta no contrato'))+(fi?' <button type="button" class="botao sec mini" data-loc-forma="1">'+(fh?'Alterar':'Confirmar')+'</button>':''),fh?'confirmada':fo&&!/^não/i.test(fo)?'pelo contrato, a confirmar':'a confirmar')+
      li('Regra do reajuste',esc([indice(d),negativo(d)?'índice negativo: '+negativo(d).charAt(0).toLowerCase()+negativo(d).slice(1):''].filter(Boolean).join('; ')||'Não consta'),esc((rjs.length?rjs.join(' · '):!RJ.length&&dev&&!/^Nenhum/i.test(dev)?dev:'')+(valorTexto(rt)&&nota?(rjs.length?' · ':'')+nota:'')))+
      li('Encargos',esc(maius(util(d['Encargos (IPTU, condomínio, seguro, contas)']))||'Não consta'))+
      (al.v&&!tab&&(ag.car||Math.abs((ag.v||0)-al.v)>1)&&String(ag.sub).indexOf(brl(al.v))<0?li('Aluguel no contrato',brl(al.v)):'')+
      (ag.v===al.v&&/pontual/i.test(al.txt)?li('Pagando em dia',brl(Math.min.apply(null,(al.txt.match(/R\$\s*[\d.]+,\d{2}/g)||[]).map(valorTexto))),'desconto de pontualidade'):'')+
      (temCar&&!DG.some(function(g){return g.v==='Carência'})?li('Carência',esc(maius(tc.split(/[;(]/)[0].trim())),DG.length&&!((d._historico||{}).cronograma||[]).some(function(c){return c.situacao==='parcial'})?'a conferir: os valores previstos não consideram a carência':''):'')+'</dl>';
    var hCond='<dl class="loc-d">'+li('Vigência',vg?vg.de+' a '+vg.ate:'Não consta',vg?(vg.prev?'datas previstas; dependem da entrega do imóvel':faltam(vg.ate)):'')+
      li('Assinado em',vg?esc(vg.assinado):'')+
      li('Endereço no contrato',esc(e.contrato||en.join(' e ')||'—'))+
      li('Endereço no cartão CNPJ',esc(e.cartao||'—')+(SIT_END[e.situacao]?' '+D.tag(SIT_END[e.situacao]):''),[e.cartao_em?'emitido em '+dt(e.cartao_em):'',esc(e.obs||'')].filter(Boolean).join(' · '))+
      li('Garantia',esc(maius(util(d['Garantia']))||'Não consta'))+
      li('Multas',/^não consta/i.test(mu)||!mu?'Não consta':partesTexto(mu).map(function(x){return '<span class="loc-lin">'+(x[0]?esc(x[0])+': ':'')+esc(x[0]?x[1]:maius(x[1]))+'</span>'}).join(''))+'</dl>';
    return {partes:hPartes,fin:hFin,cond:hCond}}
  var Q=sem?null:blocos(),corpo=sem?'<p class="vazio">O contrato desta unidade ainda não está no sistema.'+(confEnd(d).cartao?'<br>Endereço no cartão CNPJ: '+esc(confEnd(d).cartao):'')+'</p>'+arqs:
    Q.cond+'<details class="recolhe loc-mais"><summary><h2>Texto completo do contrato</h2></summary><dl class="loc-det">'+TEXTOS.map(function(k){var v=util(d[k]);return v?'<dt>'+esc(k.replace(/ \(IPTU.*| \(até 30.*/,''))+'</dt><dd>'+esc(v)+'</dd>':''}).join('')+(!pedir&&util(d['O que pedir']).length>16?'<dt>Observação</dt><dd>'+esc(util(d['O que pedir']))+'</dd>':'')+'</dl></details>';
  // linha do tempo do contrato, dentro do bloco Contrato: quem foi locatário em cada período, o que mudou e o arquivo
  if(!sem&&HI&&(HI.periodos||[]).length){
    var ev=HI.eventos||[],limpaQ=function(q){return String(q||'').replace(/\s*[—–-]\s*AINDA NÃO VALE.*$/i,'')};
    var semArq=function(n){return U.arquivos.some(function(x){return x.nome===n})?'':' (arquivo não está no sistema)'};
    // cada período: datas, quem é, CPF/CNPJ, pessoa física ou jurídica e o documento que vale
    var per=function(l,nomes){var x=l.x,doc=x.documento||x.base,es=ev.filter(function(y){return y.documento===doc}),e=es.filter(function(y){return y.tipo==='contrato'})[0]||es.filter(function(y){return y.tipo==='aditivo'})[0];
      return '<span class="loc-dono"><b class="num">'+esc(l.quando)+'</b>'+nomes.map(function(n){return '<span class="loc-lin">'+esc(n.nome)+'</span>'+(n.doc?'<span class="fraco doc-sub num">'+esc(n.doc)+'</span>':'')}).join('')+'<span class="fraco doc-sub">'+esc(l.fora?'contrato principal, sem a Dr. Hair':l.pes)+'</span><span class="fraco doc-sub">'+esc((e?(e.tipo==='contrato'?'Contrato':'Aditivo')+(e.data?' de '+e.data:''):limpaQ(x.o_que)||'documento não consta')+semArq(doc))+'</span></span>'};
    var hLo=locadoresPer(d).map(function(l){var dn=donos(U.locadores,l.x.locador);return per(l,dn.length?dn:[{nome:l.nome}])}).join(''),hLt=locatariosPer(d).map(function(l){return per(l,[{nome:l.nome}])}).join('');
    var hAd=ev.filter(function(y){return y.tipo==='aditivo'&&!/^Minuta/i.test(y.o_que||'')&&!/todos/i.test(y.assinatura||'')&&!HI.periodos.some(function(x){return (x.documento||x.base)===y.documento})}).map(function(y){
        return li('Aditivo pendente','<span class="selo a">'+(y.depende_comunicacao?'Comprovar comunicação':/\.pdf$/i.test(y.documento||'')?'Em assinatura':y.data?'Arquivo não está no sistema':'Aditivo por fazer')+'</span> '+esc((y.data?y.data+': ':'')+limpaQ(y.o_que)),esc(y.assinatura||''),'loc-todo')}).join('');
    var ob=String(HI.obs||'').split(/(?<=[.;])\s+(?=[A-ZÀ-Ú0-9])/).filter(function(f){return !/\bf\d{2,}\b|\.json/i.test(f)}).join(' ');
    var rs=ev.filter(function(y){return y.tipo==='contrato'&&y.o_que}).map(function(y){return limpaQ(y.o_que)}).join(' | ');
    if(rs)corpo=corpo.replace('<dl class="loc-det">',function(m){return m+'<dt>Resumo do contrato</dt><dd>'+esc(rs)+'</dd>'});
    if(ob)corpo=corpo.replace(/<\/dl><\/details>$/,function(m){return '<dt>Observações da leitura</dt><dd>'+esc(ob)+'</dd>'+m});
    var ma=ev.filter(function(y){return y.tipo==='aditivo'&&y.o_que&&HI.periodos.some(function(x){return (x.documento||x.base)===y.documento})}).map(function(y){return (y.data?y.data+': ':'')+limpaQ(y.o_que)}).join(' | ');
    if(ma)corpo=corpo.replace(/<\/dl><\/details>$/,function(m){return '<dt>O que mudou nos aditivos</dt><dd>'+esc(ma)+'</dd>'+m});
    // primeiro quem aluga e quem é locador, cada um com suas datas; depois os outros dados do contrato
    Q.partes=Q.partes.replace('<dl class="loc-d">',function(m){return m+li('Locador',hLo||'Não consta')+li('Locatário',hLt||'Não consta')+hAd});
  }
  // quatro quadros: arquivos, partes, dinheiro e condições
  var bZip=AR.length>1?'<button type="button" class="botao sec mini" data-loc-zip="1">Baixar todos em ZIP</button>':'';
  h+=sem?D.secao('loc-contrato','Contrato','',bZip,corpo):D.secao('loc-contrato','Contrato','',bZip,arqs)+D.secao('loc-partes','Locador e locatário','','',Q.partes)+D.secao('loc-fin','Dados financeiros','','',Q.fin)+D.secao('loc-cond','Condições contratuais','','',corpo);

  // análises e solicitações entre as áreas
  var ab=pap==='contabilidade'||op,SL=U.solicitacoes||[],nAb=SL.filter(function(x){return x.situacao==='aberta'}).length;
  var umaSol=function(x){var on=x.situacao==='aberta',atr=on&&x.prazo&&String(x.prazo).slice(0,10)<hoje();
    return '<article class="loc-sol"><div class="loc-solt"><b>'+esc(x.assunto)+'</b><span class="selo '+(on?'a':'s')+'">'+(on?'Aberta':'Concluída')+'</span>'+(atr?'<span class="selo d">Prazo vencido</span>':'')+'</div>'+
      '<p class="fraco">'+(x.tipo==='analise'?'Análise':'Solicitação')+' de '+esc(x.criado_por)+' em '+D.dtHora(x.criado_em)+' · para '+esc(paraTxt(x.para))+(x.prazo?' · prazo '+dt(x.prazo):'')+'</p><p class="loc-txt">'+esc(x.texto)+'</p>'+
      x.respostas.map(function(r){var m=mensagemPronta(r.texto);if(m)return '<div class="loc-resp loc-msg"><div class="loc-solt"><b>'+esc(m[0])+'</b><button type="button" class="botao mini" data-loc-copia="1">Copiar mensagem</button></div><p class="loc-txt">'+esc(m[1])+'</p></div>';return '<div class="loc-resp"><p class="fraco">'+esc(r.quem)+' em '+D.dtHora(r.em)+'</p><p class="loc-txt">'+esc(r.texto)+'</p></div>'}).join('')+
      (x.anexos.length?'<div class="loc-solb loc-solarq">'+x.anexos.map(function(a){return '<button type="button" class="botao sec mini" data-loc-arqs="'+esc(a.id)+'">'+'Ver '+esc(TIPO_SOL[a.tipo].toLowerCase()+': '+a.nome)+'</button>'}).join('')+'</div>':'')+
      (x.analise_final?'<div class="loc-final"><b>Análise final</b><p class="loc-txt">'+esc(x.analise_final)+'</p><p class="fraco">'+esc(x.final_por)+' em '+D.dtHora(x.final_em)+'</p></div>':'')+
      '<div class="loc-solb">'+(on?'<button type="button" class="botao sec mini" data-loc-solr="'+esc(x.id)+'">Responder</button>':'')+'<button type="button" class="botao sec mini" data-loc-solx="'+esc(x.id)+'">Anexar arquivo</button>'+
      (ab?'<button type="button" class="botao'+(on?'':' sec')+' mini" data-loc-solf="'+esc(x.id)+'">'+(x.analise_final?'Alterar análise final':'Escrever análise final')+'</button>'+(on?'':'<button type="button" class="botao sec mini" data-loc-solo="'+esc(x.id)+'">Reabrir</button>'):'')+'</div></article>'};
  var fe=SL.filter(function(x){return x.situacao!=='aberta'});
  var hSol=D.secao('loc-sol','Análises e solicitações',nAb?D.plural(nAb,'aberta','abertas'):'',ab?'<button type="button" class="botao mini" data-loc-soln="1">Nova análise ou solicitação</button>':'',
    (SL.length?SL.filter(function(x){return x.situacao==='aberta'}).map(umaSol).join('')+(fe.length?'<details class="recolhe loc-mais"><summary><h2>Concluídas ('+fe.length+')</h2></summary>'+fe.map(umaSol).join('')+'</details>':''):'<div class="loc-cx"><p class="fraco">Nenhuma análise ou solicitação nesta unidade.</p></div>'));

  // 3. pagamentos (uma parte só: a conta e quem pagou ficam em cada pagamento)
  var porMes={},comp={};U.pagamentos.forEach(function(p){porMes[String(p.competencia).slice(0,7)]=p});U.comprovantes.forEach(function(c){(comp[c.pagamento_id]=comp[c.pagamento_id]||[]).push(c)});
  var ME=mesesEsperados(U),pago=function(m){var p=porMes[m];return !!p&&(comp[p.id]||[]).some(function(c){return c.tipo==='comprovante'})},semL=ME.filter(function(m){var x=previstoDe(U,m);return !pago(m)&&!(x&&x.situacao==='carencia')}).length,nPg=ME.filter(pago).length,btC=function(m){return '<button type="button" class="botao sec mini" data-loc-anxm="'+m+'">Anexar comprovante</button>'};
  // o valor de cada mês e o motivo ficam na própria linha do pagamento; o que ainda vai mudar aparece antes da tabela
  var DGp=sem?[]:degraus(d),MTp=motivos(DGp,reajustes(d),[],al),muda={},mAt=hoje().slice(0,7),varios=DGp.filter(function(g){return g.v!=='A confirmar'}).length>1;
  if(varios)DGp.forEach(function(g,i){muda[g.de]=MTp[i].replace(/R\$ /g,'R$\u00a0')});
  var prox=varios?DGp.map(function(g,i){return g.de>mAt?'<p>'+(i===DGp.length-1?'A partir de '+mes(g.de):g.de===g.ate?mes(g.de):mes(g.de)+' a '+mes(g.ate))+': <b>'+esc(g.v)+'</b> <span class="fraco">'+esc(MTp[i].charAt(0).toLowerCase()+MTp[i].slice(1))+'</span></p>':''}).join(''):'';
  var pg=prox?'<div class="loc-cx loc-px"><p class="fraco">Próximos valores do aluguel</p>'+prox+'</div>':'';
  var THEAD='<div class="tabela sem-borda cartoes loc-pg"><table class="loc-t" data-funil="nao"><thead><tr><th>Mês</th><th>Vencimento</th><th>Aluguel previsto</th><th>Pago em</th><th>Valor pago</th><th>Situação</th><th>Arquivos</th><th>Imposto retido</th><th></th></tr></thead><tbody>';
  // os 6 meses mais recentes à vista; os anteriores recolhidos
  var lin=function(x){return '<span class="loc-lin">'+x+'</span>'};
  if(ME.length){var RW=ME.map(function(m){var p=porMes[m];
      var pv=previstoDe(U,m),car=!!pv&&pv.situacao==='carencia',vz='<td class="cl vz"><span class="fraco">—</span></td>',cel=function(r,v,sub){return v?'<td class="cl num"><span class="rot-m">'+r+': </span>'+v+(sub?'<span class="fraco doc-sub">'+sub+'</span>':'')+'</td>':vz};
      var cs=p?comp[p.id]||[]:[],temC=cs.some(function(c){return c.tipo==='comprovante'}),temB=cs.some(function(c){return c.tipo==='boleto'}),pag=!!p&&!!p.data_pagamento;
      var vc=pv&&/^(\d{2})\/(\d{2})\/(\d{4})/.exec(pv.vencimento||''),futuro=!!vc&&vc[3]+'-'+vc[2]+'-'+vc[1]>=hoje();
      var sit=temC?(pag?['Pago','s']:['Falta preencher valores','a']):p?['Falta o comprovante','a']:car?['Carência','n']:futuro?['A vencer','n']:['Sem comprovante','n'];
      // diferença só do aluguel, sem IPTU, condomínio e taxas
      var vp=pv&&pv.valor_previsto?D.numBR(String(pv.valor_previsto).replace(/[^\d.,]/g,'')):NaN,df=pag&&!isNaN(vp)&&(p.valor_aluguel!=null||p.valor_total!=null)?Math.round((Number(p.valor_aluguel!=null?p.valor_aluguel:p.valor_total)-vp)*100)/100:0;
      var partes=p?[['aluguel',p.valor_aluguel],['IPTU',p.valor_iptu],['condomínio',p.valor_condominio],['taxa',p.valor_taxa_adm],['outros',p.valor_outros]].filter(function(x){return x[1]!=null&&Number(x[1])!==0}):[];
      var temIR=!!p&&(p.ir_retido!=null||p.reinf_enviado!=null);
      return '<tr><td class="c1"><b>'+mes(m)+'</b></td>'+cel('Vencimento',!car&&pv&&pv.vencimento?esc(pv.vencimento):'')+cel('Aluguel previsto',car?(muda[m]?'Carência':''):!pv?'':esc(semCentavos(d,pv.valor_previsto)||'a confirmar'),muda[m]?esc(muda[m]):'')+
        cel('Pago em',pag?dt(p.data_pagamento):'',p?[p.pago_por?'por '+esc(p.pago_por):'',p.conta_destino?'para '+esc(p.conta_destino):''].filter(Boolean).map(lin).join(''):'')+
        cel('Valor pago',p&&p.valor_total!=null?'<b>'+brl(p.valor_total)+'</b>':'',(partes.length>1?partes.map(function(x){return lin(x[0]+' '+brl(x[1]).replace(' ','\u00a0'))}).join(''):'')+(Math.abs(df)>=1?'<span class="loc-dif">aluguel '+brl(Math.abs(df)).replace(' ','\u00a0')+(df<0?' abaixo':' acima')+' do previsto</span>':''))+
        '<td class="cl"><span class="selo '+sit[1]+'">'+sit[0]+'</span></td>'+
        (p?'<td class="cl">'+cs.map(function(c){return '<button type="button" class="botao sec mini" data-loc-arqc="'+esc(c.id)+'" title="'+esc(c.nome)+'">'+'Ver '+esc(c.tipo==='darf'?'DARF':(TIPO_ARQ[c.tipo]||'Arquivo').toLowerCase())+'</button>'}).join('')+(temC&&!temB&&fo==='Boleto'?'<span class="fraco loc-lin loc-sb">sem boleto</span>':'')+'<button type="button" class="botao sec mini" data-loc-anx="'+esc(p.id)+'">Anexar outro</button></td>':vz)+
        (temIR||(p&&ct)?'<td class="cl num"><span class="rot-m">Imposto retido: </span>'+(temIR?(p.ir_retido!=null?brl(p.ir_retido):'—')+' ':'')+(ct&&!temIR?'<button type="button" class="botao sec mini" data-loc-fis="'+esc(p.id)+'">Informar</button>':'')+(temIR&&(p.ir_darf_data||p.reinf_enviado!=null)?'<span class="fraco doc-sub">'+[p.ir_darf_data?'DARF '+dt(p.ir_darf_data):'',p.reinf_enviado!=null?'EFD-Reinf '+(p.reinf_enviado?'informada':'não informada'):''].filter(Boolean).map(lin).join('')+'</span>':'')+(ct&&temIR?'<button type="button" class="botao sec mini" data-loc-fis="'+esc(p.id)+'">Alterar</button>':'')+'</td>':vz)+
        (fi&&(p||!car)?'<td class="cl r">'+(temC?'<button type="button" class="botao sec mini" data-loc-pag="'+m+'">'+(pag?'Corrigir':'Preencher valores')+'</button>':btC(m)+(pag?'<button type="button" class="botao sec mini" data-loc-pag="'+m+'">Corrigir</button>':''))+'</td>':'<td class="cl vz"></td>')+'</tr>'});
    pg+=THEAD+RW.slice(0,6).join('')+'</tbody></table></div>'+(RW.length>6?'<details class="recolhe loc-mais"><summary><h2>Meses anteriores ('+(RW.length-6)+')</h2></summary>'+THEAD+RW.slice(6).join('')+'</tbody></table></div></details>':'')}
  else pg+='<p class="vazio">Nenhum pagamento lançado.</p>';
  h+=D.secao('loc-pag','Pagamentos',ME.length?D.plural(nPg,'pago','pagos')+(semL?' · '+semL+' sem comprovante':''):'',fi?'<button type="button" class="botao mini" data-loc-pag="novo">Lançar pagamento</button>':'',pg);

  h+=hSol;
  if(U.historico.length)h+=D.secao('loc-hist','Histórico',D.plural(U.historico.length,'registro','registros'),'','<div class="tabela sem-borda cartoes"><table data-funil="nao"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th></tr></thead><tbody>'+U.historico.map(function(x){return '<tr><td class="c1 num">'+D.dtHora(x.em)+'</td><td class="cl">'+esc(x.quem)+'</td><td class="cl"><b>'+esc(x.acao)+'</b><span class="fraco doc-sub">'+esc(x.detalhe||'')+'</span></td></tr>'}).join('')+'</tbody></table></div>');
  return h;
}

// ---------- diálogos ----------
var ent=function(id,v,extra){return '<input class="ent" id="'+id+'" value="'+esc(v==null?'':v)+'" '+(extra||'')+'>'};
var dinheiro=function(id,v){return ent(id,v==null?'':Number(v).toFixed(2).replace('.',','),'inputmode="decimal" placeholder="0,00"')};
function dlgPag(m){var U=est.U,p=m&&m!=='novo'?U.pagamentos.filter(function(x){return String(x.competencia).slice(0,7)===m})[0]:null,ult=U.pagamentos[0]||{},fx=U.financeiro||{};  // conta, quem pagou e boleto já vêm do último pagamento
  D.abrirDlg((p?(p.data_pagamento?'Corrigir pagamento – ':'Preencher valores do comprovante – '):'Lançar pagamento – ')+U.contrato.unidade_nome,'<form id="f-loc-pag" novalidate><div class="dlg-corpo">'+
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
    (f.comunicacao_feita!=null||f.primeiro_pagamento||f.conta_destino||f.boleto_em_nome||f.obs?D.campo('Justificativa da alteração','<textarea class="ent" id="lf-just" maxlength="500"></textarea>'):'')+D.rodapeDlg('Salvar'))}
function dlgFis(pid){var p=est.U.pagamentos.filter(function(x){return x.id===pid})[0];if(!p)return;var ja=p.ir_retido!=null||p.reinf_enviado!=null||p.ir_darf_data||p.fiscal_obs;
  D.abrirDlg('IR retido e EFD-Reinf – '+mes(p.competencia),'<form id="f-loc-fis" data-id="'+esc(pid)+'" novalidate><div class="dlg-corpo">'+
    '<p class="fraco">Pagamento de '+brl(p.valor_total)+' em '+dt(p.data_pagamento)+' (aluguel '+brl(p.valor_aluguel)+').</p>'+
    D.campo('IR retido (R$)',dinheiro('lx-ir',p.ir_retido))+D.campo('Data de pagamento do DARF','<input class="ent" type="date" id="lx-darf" value="'+esc(p.ir_darf_data?String(p.ir_darf_data).slice(0,10):'')+'">')+
    D.campo('Informado na EFD-Reinf?','<select class="ent" id="lx-reinf">'+['','sim','nao'].map(function(v){return D.opt(v,v===''?'Não informado':v==='sim'?'Sim':'Não',p.reinf_enviado==null?'':p.reinf_enviado?'sim':'nao')}).join('')+'</select>')+
    D.campo('Observação da contabilidade',ent('lx-obs',p.fiscal_obs,'maxlength="1000"'))+(ja?D.campo('Justificativa da alteração','<textarea class="ent" id="lx-just" maxlength="500"></textarea>'):'')+D.rodapeDlg('Salvar'))}
function dlgAnx(pid){var pap=est.U.papel;var tipos=pap==='contabilidade'||pap==='fiscal'?[['darf','DARF']]:pap==='financeiro'?[['comprovante','Comprovante de pagamento'],['boleto','Boleto'],['outro','Outro']]:[['comprovante','Comprovante de pagamento'],['boleto','Boleto'],['darf','DARF'],['outro','Outro']];
  D.abrirDlg('Anexar arquivo ao pagamento','<form id="f-loc-anx" data-id="'+esc(pid)+'" novalidate><div class="dlg-corpo">'+D.campo('Tipo','<select class="ent" id="la-tipo">'+tipos.map(function(t){return D.opt(t[0],t[1],tipos[0][0])}).join('')+'</select>')+
    D.campo('Arquivo (PDF ou imagem)','<input class="ent" type="file" id="la-arq" accept=".pdf,image/*">')+'<p class="fraco">Nada é apagado: um arquivo novo fica junto dos anteriores.</p>'+D.rodapeDlg('Anexar'))}
// anexar o comprovante de um mês: só o arquivo. Data e valores pagos ficam em branco e são preenchidos depois, pelo comprovante
function dlgAnxMes(m){var U=est.U,pv=previstoDe(U,m),p=U.pagamentos.filter(function(x){return String(x.competencia).slice(0,7)===m})[0],
    temB=!!p&&U.comprovantes.some(function(c){return c.pagamento_id===p.id&&c.tipo==='boleto'}),fo=formaHoje(U),pedeB=!temB&&(!fo||/boleto|não consta/i.test(fo));
  D.abrirDlg('Anexar comprovante – '+mes(m),'<form id="f-loc-anxm" data-m="'+esc(m)+'" novalidate><div class="dlg-corpo">'+
    (pv&&(pv.valor_previsto||pv.vencimento)?'<p class="fraco">Para achar o recibo: '+[pv.valor_previsto?'previsto '+esc(pv.valor_previsto):'',pv.vencimento?'vence '+esc(pv.vencimento):''].filter(Boolean).join(', ')+'.</p>':'')+
    D.campo('Comprovante','<input class="ent" type="file" id="lm-arq" accept=".pdf,image/*">')+(pedeB?D.campo('Boleto (opcional)','<input class="ent" type="file" id="lm-bol" accept=".pdf,image/*">'):'')+
    '<p class="fraco">O mês só conta como pago com o comprovante. A data e os valores são preenchidos depois.</p>'+D.rodapeDlg('Anexar'))}
// forma de pagamento: a confirmada pelo financeiro; sem confirmação, a do contrato
var FORMAS=['Boleto','PIX','Transferência ou depósito'],FORMAS_CT=['Boleto','PIX','PIX ou transferência','Transferência ou depósito','Boleto ou PIX','Não consta no contrato'];
function formaHoje(U){return (U.financeiro&&U.financeiro.forma_hoje)||util((U.contrato.dados||{})['Forma de pagamento'])}
function dlgForma(){var U=est.U,h=(U.financeiro||{}).forma_hoje||'',ct=util((U.contrato.dados||{})['Forma de pagamento']),v=h||(FORMAS.indexOf(ct)>=0?ct:'');
  D.abrirDlg('Forma de pagamento – '+U.contrato.unidade_nome,'<form id="f-loc-forma" novalidate><div class="dlg-corpo">'+(ct?'<p class="fraco">Pelo contrato: '+esc(ct)+'</p>':'')+
    D.campo('Paga hoje por','<select class="ent" id="lo-forma">'+D.opt('','Escolha',v)+FORMAS.map(function(k){return D.opt(k,k,v)}).join('')+'</select>')+
    (h?D.campo('Justificativa da alteração','<textarea class="ent" id="lo-just" maxlength="500"></textarea>'):'')+D.rodapeDlg('Salvar'))}
// campo do "Corrigir um dado": a forma de pagamento é escolhida em lista; os outros são texto
function corValor(k,v){return k==='Forma de pagamento'?'<select class="ent" id="lc-valor">'+FORMAS_CT.map(function(x){return D.opt(x,x,v)}).join('')+'</select>':'<textarea class="ent" id="lc-valor" maxlength="4000">'+esc(v||'')+'</textarea>'+(k==='O que corrigir'?'<small class="fraco">Uma linha para cada erro: dado | como está | como deve ficar</small>':'')}
function dlgCor(){var d=est.U.contrato.dados||{},ks=GRUPOS[0][1].concat(GRUPOS[1][1]);
  D.abrirDlg('Corrigir dado do contrato – '+est.U.contrato.unidade_nome,'<form id="f-loc-cor" novalidate><div class="dlg-corpo">'+D.campo('Campo','<select class="ent" id="lc-campo">'+ks.map(function(k){return D.opt(k,k,ks[0])}).join('')+'</select>')+
    D.campo('Valor novo',corValor(ks[0],d[ks[0]]))+D.campo('Justificativa','<textarea class="ent" id="lc-just" maxlength="500" placeholder="Por que está corrigindo? Vai para o histórico."></textarea>')+D.rodapeDlg('Salvar'))}

// ---------- análises e solicitações ----------
// resposta que é uma mensagem pronta para enviar: título e texto separados, para copiar só o texto
function mensagemPronta(t){var m=/^MENSAGEM PARA (.+?) \(COPIAR A PARTIR DAQUI\)\s+([\s\S]+)$/.exec(String(t||''));return m?['Mensagem para '+m[1].toLowerCase().split(' ').map(function(x){return x.length>2?x.charAt(0).toUpperCase()+x.slice(1):x}).join(' '),m[2].trim()]:null}
function copiaMensagem(b){var p=b.closest('.loc-msg').querySelector('.loc-txt'),fim=function(ok){b.textContent=ok?'Copiada':'Selecione e copie';setTimeout(function(){if(b.isConnected)b.textContent='Copiar mensagem'},2500)};
  var aMao=function(){var s=window.getSelection(),r=document.createRange(),ok=false;r.selectNodeContents(p);s.removeAllRanges();s.addRange(r);try{ok=document.execCommand('copy')}catch(e){}if(ok)s.removeAllRanges();fim(ok)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(p.textContent).then(function(){fim(true)},aMao);else aMao()}
var TIPO_SOL={guia:'Guia',boleto:'Boleto',comprovante:'Comprovante',documento:'Documento'};
function paraTxt(p){p=p||[];var o=Object.keys(PAPEL).filter(function(k){return k!=='contabilidade'});return o.every(function(k){return p.indexOf(k)>=0})?'todos':p.map(function(k){return PAPEL[k]||k}).join(', ')}
var acharSol=function(id){return (est.U.solicitacoes||[]).filter(function(x){return x.id===id})[0]||{}};
function dlgSolNova(){var A=['operacoes','financeiro','fiscal','contabilidade'].filter(function(k){return k!==est.U.papel});
  D.abrirDlg('Nova análise ou solicitação – '+est.U.contrato.unidade_nome,'<form id="f-loc-soln" novalidate><div class="dlg-corpo">'+
    D.campo('Tipo','<select class="ent" id="ls-tipo">'+D.opt('solicitacao','Solicitação','solicitacao')+D.opt('analise','Análise','solicitacao')+'</select>')+D.campo('Assunto',ent('ls-ass','','maxlength="150"'))+
    D.campo('Análise ou solicitação','<textarea class="ent" id="ls-txt" rows="5" maxlength="4000"></textarea>')+
    '<fieldset class="loc-para"><legend>Para quem</legend><label><input type="checkbox" id="ls-todos"> Todos</label>'+A.map(function(k){return '<label><input type="checkbox" name="ls-para" value="'+k+'"> '+PAPEL[k]+'</label>'}).join('')+'</fieldset>'+
    D.campo('Prazo (se houver)','<input class="ent" type="date" id="ls-prazo">')+
    D.campo('Anexo, como a guia (se houver)','<input class="ent" type="file" id="ls-arq" accept=".pdf,image/*,.xlsx,.xls,.docx">')+D.campo('Tipo do anexo','<select class="ent" id="ls-arqt">'+optSol()+'</select>')+D.rodapeDlg('Salvar'))}
function optSol(){return Object.keys(TIPO_SOL).map(function(k){return D.opt(k,TIPO_SOL[k],'guia')}).join('')}
function dlgSolTxt(id,modo){var x=acharSol(id),fim=modo==='final',re=modo==='reabrir';
  D.abrirDlg((re?'Reabrir – ':fim?'Análise final – ':'Responder – ')+(x.assunto||''),'<form id="f-loc-solt" data-id="'+esc(id)+'" data-modo="'+modo+'" novalidate><div class="dlg-corpo">'+
    (re?'':D.campo(fim?'Análise final':'Resposta','<textarea class="ent" id="lt-txt" rows="5" maxlength="4000">'+esc(fim?x.analise_final||'':'')+'</textarea>'))+(fim&&!x.analise_final?'<p class="fraco">Ao salvar, a solicitação fica concluída.</p>':'')+
    (re||fim&&x.analise_final?D.campo('Justificativa','<textarea class="ent" id="lt-just" maxlength="500"></textarea>'):'')+D.rodapeDlg(re?'Reabrir':'Salvar'))}
function dlgSolAnx(id){D.abrirDlg('Anexar – '+(acharSol(id).assunto||''),'<form id="f-loc-solx" data-id="'+esc(id)+'" novalidate><div class="dlg-corpo">'+D.campo('Tipo','<select class="ent" id="lz-tipo">'+optSol()+'</select>')+
  D.campo('Arquivo','<input class="ent" type="file" id="lz-arq" accept=".pdf,image/*,.xlsx,.xls,.docx">')+D.rodapeDlg('Anexar'))}
function enviaSol(id,f,tipo){return D.api('sol_url',{solicitacao_id:id,nome:f.name},LAPI).then(function(u){return fetch(u.url,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream'},body:f}).then(function(r){if(!r.ok)throw new Error('Falha no envio do arquivo.');return u})})
  .then(function(u){return D.api('sol_anexo',{solicitacao_id:id,tipo:tipo,path:u.path,nome:f.name,tamanho:f.size},LAPI)})}

function enviaPag(pid,f,tipo){return D.api('comp_url',{pagamento_id:pid,tipo:tipo,nome:f.name},LAPI).then(function(u){return fetch(u.url,{method:'PUT',headers:{'Content-Type':f.type||'application/octet-stream'},body:f}).then(function(r){if(!r.ok)throw new Error('Falha no envio do arquivo.');return u})})
  .then(function(u){return D.api('comp_confirmar',{pagamento_id:pid,tipo:tipo,path:u.path,nome:f.name,tamanho:f.size},LAPI)})}
// ver na tela (com botão Baixar). No celular o PDF abre em outra aba, porque dentro da página só aparece a 1ª folha
function abrir(id){
  if(!/iPhone|iPad|iPod|Android/.test(navigator.userAgent)&&!(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)){D.abrirArquivo('',function(){return D.api('arquivo',id,LAPI)});return}
  var w=window.open('','_blank');D.api('arquivo',Object.assign({ver:true},id),LAPI).then(function(r){if(w)w.location.href=r.url;else location.href=r.url}).catch(function(x){if(w)w.close();D.avisar(x.message)})}
// todos os arquivos do contrato num ZIP; se um falhar, não entrega ZIP incompleto
function baixarZip(b){var A=est.U.arquivos.slice(),nome=('Contrato de locacao - '+est.U.contrato.unidade_nome).normalize('NFD').replace(/[\u0300-\u036f]/g,''),t=b.textContent,usados={};if(b.disabled)return;b.disabled=true;b.textContent='Preparando…';
  comZip().then(function(Z){var z=new Z();return Promise.all(A.map(function(a){return D.api('arquivo',{arquivo_id:a.id},LAPI).then(function(r){return fetch(r.url)}).then(function(r){if(!r.ok)throw new Error('arquivo');return r.arrayBuffer()}).then(function(c){return {n:a.nome,c:c}})})).then(function(L){
      L.forEach(function(x){var n=x.n.replace(/[\\/:*?"<>|]/g,'-'),k=usados[n]=(usados[n]||0)+1;z.file(k>1?n.replace(/(\.[^.]*)?$/,' ('+k+')$1'):n,x.c)});return z.generateAsync({type:'blob',compression:'STORE'})})})
  .then(function(bl){var a=document.createElement('a');a.href=URL.createObjectURL(bl);a.download=nome+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},60000)})
  .catch(function(){D.avisar('Não consegui baixar todos os arquivos. Tente de novo.')}).then(function(){b.disabled=false;b.textContent=t})}
function baixar(id){D.api('arquivo',id,LAPI).then(function(r){var a=document.createElement('a');a.href=r.url;a.setAttribute('download',r.nome||'');document.body.appendChild(a);a.click();a.remove()}).catch(function(x){D.avisar(x.message)})}
function exportar(){var V=est.vis||[];
  var K=[];GRUPOS.forEach(function(g){g[1].forEach(function(k){if(K.indexOf(k)<0)K.push(k)})});
  var head=['Unidade','Locatário por período','Locador por período','CPF/CNPJ dos locadores','Endereço no contrato','Endereço no cartão CNPJ','Conferência do endereço','Paga hoje por'].concat(K).concat(['Último pagamento (competência)','Último total pago','Meses lançados','Meses com comprovante','Comunicação ao locador','A resolver']);
  var rows=V.map(function(l){var f=l.f||{},p=l.p;var e=confEnd(l.d);return [l.c.unidade_nome,locatariosPer(l.d).filter(daRede).map(function(x){return x.quando+': '+x.nome+' ('+x.pes+')'}).join('; '),locadoresPer(l.d).filter(daRede).map(function(x){return x.quando+': '+x.nome+' ('+x.pes+')'}).join('; '),l.lcd.filter(function(x){return x.documento}).map(function(x){return x.nome+' – '+x.documento}).join('; '),e.contrato||'',e.cartao||'',(SIT_END[e.situacao]||[''])[0]+(e.obs?': '+e.obs:''),f.forma_hoje||'a confirmar'].concat(K.map(function(k){return l.d[k]||''})).concat([p&&p.ultima?mes(p.ultima):'',p&&p.ultimo_total!=null?brl(p.ultimo_total):'',p?p.n:0,p?p.com_comp:0,f.comunicacao_feita==null?'':f.comunicacao_feita?'Sim'+(f.comunicacao_data?' em '+dt(f.comunicacao_data):''):'Não',(l.falta?'Falta o contrato original de '+l.falta+', ':'')+(l.fdocs.length?'Falta documento: '+l.fdocs.join('; ')+', ':'')+l.res[1]+(l.abaixo.length?', pago abaixo do previsto em '+l.abaixo.map(mes).join(', '):'')])});
  planilha('Locação',head,rows).then(function(b){var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='Locacao - '+D.dt(hoje()).replace(/\//g,'-')+'.xlsx';document.body.appendChild(a);a.click();a.remove()}).catch(function(){D.avisar('Não consegui gerar a planilha. Tente de novo.')})}
// planilha .xlsx no padrão Dr. Hair: Arial 8, cabeçalho em negrito e fixo, com filtro
var zipP=null;
function comZip(){if(window.JSZip)return Promise.resolve(window.JSZip);if(!zipP)zipP=new Promise(function(ok,no){var sc=document.createElement('script');sc.src='vendor/jszip/jszip.min.js';sc.onload=function(){ok(window.JSZip)};sc.onerror=function(){zipP=null;no(new Error('jszip'))};document.head.appendChild(sc)});return zipP}
function planilha(aba,head,rows){return comZip().then(function(Z){
  var col=function(i){var s='';i++;while(i){s=String.fromCharCode(65+(i-1)%26)+s;i=Math.floor((i-1)/26)}return s},
    x=function(t){return esc(String(t==null?'':t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''))},
    cel=function(v,c,l,st){var ref=' r="'+col(c)+l+'"',m=/^R\$ -?[\d.]+,\d{2}$/.test(String(v));
      if(m||typeof v==='number')return '<c'+ref+' s="'+(m?3:st)+'"><v>'+(m?D.numBR(String(v).slice(3)):v)+'</v></c>';
      return '<c'+ref+' s="'+st+'" t="inlineStr"><is><t xml:space="preserve">'+x(v)+'</t></is></c>'},
    lin=function(r,l,st){return '<row r="'+l+'">'+r.map(function(v,c){return cel(v,c,l,st)}).join('')+'</row>'},
    larg=head.map(function(h,c){var m=h.length;rows.forEach(function(r){m=Math.max(m,String(r[c]==null?'':r[c]).length)});return Math.min(45,Math.max(11,m+2))}),
    uc=col(head.length-1),ul=rows.length+1,xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',M='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PK='http://schemas.openxmlformats.org/package/2006/',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.',z=new Z();
  z.file('[Content_Types].xml',xml+'<Types xmlns="'+PK+'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+CT+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+CT+'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="'+CT+'styles+xml"/></Types>');
  z.file('_rels/.rels',xml+'<Relationships xmlns="'+PK+'relationships"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml',xml+'<workbook xmlns="'+M+'" xmlns:r="'+R+'"><sheets><sheet name="'+x(aba)+'" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\''+x(aba)+'\'!$A$1:$'+uc+'$'+ul+'</definedName></definedNames></workbook>');
  z.file('xl/_rels/workbook.xml.rels',xml+'<Relationships xmlns="'+PK+'relationships"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/styles" Target="styles.xml"/></Relationships>');
  z.file('xl/styles.xml',xml+'<styleSheet xmlns="'+M+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/></numFmts><fonts count="2"><font><sz val="8"/><name val="Arial"/></font><font><b/><sz val="8"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE9ECF1"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs></styleSheet>');
  z.file('xl/worksheets/sheet1.xml',xml+'<worksheet xmlns="'+M+'"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>'+larg.map(function(w,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>'}).join('')+'</cols><sheetData>'+lin(head,1,1)+rows.map(function(r,i){return lin(r,i+2,2)}).join('')+'</sheetData><autoFilter ref="A1:'+uc+ul+'"/></worksheet>');
  return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:CT+'sheet'})})}

// ---------- estilo (só desta tela) ----------
(function(){var st=document.createElement('style');st.textContent=
  '.loc-cards>.card{flex:1 1 118px}.loc-cards .loc-on{outline:2px solid var(--c);outline-offset:1px}'+
  '.loc-1{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:46ch}'+
  '.tabela table.loc-t tbody td .c2l{display:block!important;-webkit-line-clamp:unset!important;overflow:visible!important}.loc-t .doc-sub{display:block;white-space:normal!important}.loc-t .link{margin-right:8px}'+
  '.loc-mais>summary h2{font-size:var(--f3)!important}.tabela table.loc-t tbody td.c1,.tabela table.loc-t tbody td.c1 b{white-space:nowrap!important;min-width:64px}'+
  '.loc-cx{padding:10px 14px}.loc-cx p{margin:0 0 6px;max-width:110ch}.loc-cx p:last-child{margin-bottom:0}.loc-res{border-left:4px solid var(--c)}'+
  '.loc-v{font-size:var(--f1)}'+
  '.dlg .campo input[type=date].ent,.dlg .campo input[type=month].ent{-webkit-appearance:none;appearance:none;display:block;box-sizing:border-box;min-width:0;max-width:100%;text-align:left}.dlg .campo input::-webkit-date-and-time-value{text-align:left}'+
  '@media(min-width:761px){#dlg [id^=f-loc] .campo input[type=month].ent{max-width:11em}#dlg [id^=f-loc] .campo:has(input[type=file]){display:grid!important;grid-template-columns:12em minmax(0,1fr)!important;gap:0 16px!important;align-items:center!important}#dlg #ls-ass{max-width:none}#dlg .loc-para{position:relative;padding-left:calc(12em + 16px);min-height:32px}#dlg .loc-para legend{position:absolute;left:0;top:8px;padding:0}}'+
  '@media(max-width:760px){.dlg .campo,.dlg .campo .ent{min-width:0;width:100%!important;max-width:100%!important;box-sizing:border-box}#dlg .loc-para{display:grid;grid-template-columns:1fr 1fr;gap:4px 12px}}'+
  '.loc-fl{display:flex;align-items:center;gap:8px 16px;padding:5px 14px}.loc-fl>span:first-child{overflow-wrap:anywhere;min-width:0}.loc-flb{display:flex;gap:8px;flex:0 0 auto}@media(max-width:760px){.loc-fl{display:block;padding:10px 14px}.loc-flb{margin-top:8px}.loc-flb .botao{flex:1}}'+
  '#loc-pag td.r .botao{white-space:nowrap}@media(max-width:760px){.loc-tr{display:none}}'+
  // computador: colunas com largura fixa e tudo alinhado pelo topo da linha
  '.loc-arqs{padding:4px 0}'+
  '.loc-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:0;padding:14px;gap:12px 24px;border-bottom:1px solid var(--line)}.loc-k dt,.loc-d dt{color:var(--muted)}.loc-k dd,.loc-d dd{margin:0;overflow-wrap:anywhere}.loc-k dd b{font-size:var(--f2);display:block;margin-top:2px}'+
  '.loc-d{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;padding:6px 14px 10px;gap:0 32px}.loc-d>div{display:grid;grid-template-columns:150px minmax(0,1fr);gap:4px 14px;padding:7px 0;align-content:start}.loc-d .selo{margin-left:4px}.loc-d .botao{margin:-7px 0 -1px 8px;vertical-align:middle}.loc-d .botao+.doc-sub{margin-top:5px}@media(max-width:760px){#tela .loc-pg td .botao{margin:4px 8px 4px 0}#tela .loc-d .botao{display:block;margin:6px 0 2px}}.loc-solarq .botao{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.loc-d .doc-sub,.loc-k .doc-sub,.loc-lin{display:block}'+
  '.loc-res .loc-cx p{max-width:none}@media(min-width:761px){.loc-arqs{display:grid;grid-template-columns:minmax(0,max-content) max-content;gap:8px 16px;padding:10px 14px;align-items:center}.loc-arqs .loc-fl{display:contents}}.loc-h{margin:0;padding:12px 14px 8px;font-size:var(--f3);border-top:1px solid var(--line)}.loc-todo{grid-column:1/-1}.loc-d .loc-todo .selo{margin:0 6px 0 0}.loc-sb{margin:0 0 5px}.loc-dif{display:block;color:var(--red)}'+
  '#tela .sec[id^=loc-]>.sh h2{margin-right:auto}#tela .sec[id^=loc-]>.sh .q{order:1;margin-left:0}#tela .sec[id^=loc-]>.sh .botao{order:3;width:auto;max-width:none;flex:0 0 auto;padding-left:14px;padding-right:14px;white-space:nowrap}'+
  '.loc-k3{grid-template-columns:repeat(3,minmax(0,1fr))}@media(max-width:760px){.loc-k{grid-template-columns:repeat(2,minmax(0,1fr))}.loc-d{grid-template-columns:minmax(0,1fr)}.loc-d>div{grid-template-columns:118px minmax(0,1fr)}}'+
  '@media(min-width:761px){.loc-t{table-layout:fixed;width:100%}#tela .tabela table.loc-t th,#tela .tabela table.loc-t tbody td{padding-left:14px;padding-right:0;text-align:left;vertical-align:top!important}#tela .tabela table.loc-t th:last-child,#tela .tabela table.loc-t tbody td:last-child{padding-right:14px}#tela .tabela table.loc-t tbody td{padding-top:9px!important;padding-bottom:9px!important;overflow-wrap:break-word}#tela .tabela table.loc-t tbody td.r{text-align:right}'+
  '#tela .loc-l td .selo{margin:0 0 4px}#tela .loc-l td.loc-sit .selo{display:flex;width:fit-content}.loc-l td .doc-sub{max-width:none!important}'+
  '.loc-l th:nth-child(1){width:14.5%}.loc-l th:nth-child(2){width:14%}.loc-l th:nth-child(3){width:17.5%}.loc-l th:nth-child(4){width:13%}.loc-l th:nth-child(5){width:11.5%}.loc-l th:nth-child(6){width:7.5%}.loc-l th:nth-child(7){width:7.5%}'+
  '.loc-pg th:nth-child(1){width:6.5%}.loc-pg th:nth-child(2){width:8%}.loc-pg th:nth-child(3){width:15%}.loc-pg th:nth-child(4){width:9%}.loc-pg th:nth-child(5){width:11%}.loc-pg th:nth-child(6){width:13.5%}.loc-pg th:nth-child(7){width:12%}.loc-pg th:nth-child(8){width:11%}#tela .loc-pg td .selo{margin:0}#tela .loc-pg td:not(.r) .botao{display:flex;align-items:center;justify-content:center;width:100%;max-width:126px;padding-left:6px;padding-right:6px;margin:0 0 5px}#tela .loc-pg td:not(.r) .botao:last-child{margin-bottom:0}#tela .loc-pg td:not(.r):not(:has(.doc-sub))>.botao:first-of-type{margin-top:-4px}#tela .tabela.loc-pg table.loc-t tbody td.r{padding-top:5px!important;padding-bottom:5px!important}#tela .loc-pg td.r .botao{display:flex;align-items:center;justify-content:center;width:100%;padding-left:0;padding-right:0;margin:0}#tela .loc-pg td.r .botao+.botao{margin-top:5px}'+
  '}'+
  '#loc-sol .sh .botao{width:auto;max-width:none;flex:0 0 auto;padding-left:14px;padding-right:14px;white-space:nowrap}.loc-dono{display:block}.loc-dono+.loc-dono{margin-top:10px}.loc-sol{padding:12px 14px}.loc-sol+.loc-sol{border-top:1px solid var(--line)}.loc-sol p{margin:0 0 6px;max-width:110ch}.loc-txt{white-space:pre-wrap;overflow-wrap:anywhere}.loc-solt,.loc-solb{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.loc-solt{margin-bottom:4px}.loc-solb{margin-top:8px}.loc-resp{margin:0 0 8px;padding-left:14px}.loc-solarq .botao{white-space:normal;height:auto;overflow-wrap:anywhere}.loc-msg{margin:12px 0;padding:12px 14px;border:1px solid var(--line);border-radius:6px;background:var(--surface-2)}.loc-final{margin:8px 0;padding:10px 12px;border-radius:8px;background:var(--surface-2)}.loc-sol .link{text-align:left}.loc-para{border:0;padding:0;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:6px 18px}.loc-para legend{padding:0 0 4px}.loc-para label{display:inline-flex;gap:6px;align-items:center;min-height:32px}'+
  '.loc-ert{margin:0 0 10px}.loc-ert>div{display:grid;grid-template-columns:20% minmax(0,1fr) minmax(0,1fr);gap:4px 20px;padding:8px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.loc-ert>.loc-erh{color:var(--muted);font-weight:600;padding-top:0}@media(max-width:760px){.loc-ert>div{grid-template-columns:minmax(0,1fr)}.loc-ert>.loc-erh{display:none}.loc-ert span[data-r]::before{content:attr(data-r);color:var(--muted)}}.loc-l td .loc-err{margin:-2px 0 5px}'+
  '.loc-val{display:block}.loc-nq{white-space:nowrap}.loc-l td .doc-sub{max-width:24ch}'+
  '.loc-arq{display:flex;flex-wrap:wrap;gap:4px 16px;}.loc-arq .link{text-align:left}'+
  '.loc-mais{border-top:1px solid var(--line)}.loc-det{display:grid;grid-template-columns:200px minmax(0,1fr);gap:8px 20px;margin:0;padding:4px 14px 14px}.loc-det dt{color:var(--muted)}.loc-det dd{margin:0;overflow-wrap:anywhere;max-width:110ch}'+
  '.loc-of{margin:4px 0 8px}.loc-of>summary{cursor:pointer;padding:6px 0;font-weight:600}'+
  '@media(max-width:760px){.loc-l td .doc-sub{max-width:none!important}.loc-det{grid-template-columns:minmax(0,1fr)}.tabela.cartoes.loc-l{background:none;border:0;box-shadow:none}.tabela.cartoes.loc-l tbody{gap:14px}.tabela.cartoes.loc-l tr,.tabela.cartoes.loc-l tr:last-child{gap:0;padding:16px;background:var(--surface);border:1px solid var(--line);border-radius:10px;box-shadow:var(--shadow)}.tabela.cartoes.loc-l tr td,.tabela.cartoes.loc-l tr.lp:hover td{background:none}.tabela.cartoes.loc-l td.c1{grid-column:1/-1;padding-bottom:6px}.tabela.cartoes.loc-l td.c1 b{font-size:var(--f2)}.tabela.cartoes.loc-l td.cl{display:grid;grid-template-columns:118px minmax(0,1fr);gap:4px 12px;padding:5px 0;border:0}.tabela.cartoes.loc-l td.cl.vz{display:none}.tabela.cartoes.loc-l td.loc-sit{display:block;padding-top:10px}.loc-det{gap:2px}.loc-det dd{margin-bottom:10px}.loc-cards>.card{flex:1 1 40%}}';document.head.appendChild(st)})();

// ---------- registro no sistema ----------
var TELAS={'doc-locacao':telaLista,'doc-locacao-u':telaFicha};
function render(){var f=TELAS[D.estado.tela];if(f)$('#tela').innerHTML=f()}
M.telas['doc-locacao']={render:render,abrir:function(rec){if(rec)est.P=null;render()}};
M.telas['doc-locacao-u']={render:render,abrir:function(){if(!est.uid){D.ir('doc-locacao');return}render()}};
function irFicha(id){est.uid=id;est.U=null;D.ir('doc-locacao-u');carregaU(id)}
function recarrega(){var id=est.uid;est.P=null;if(id)carregaU(id)}
M.cliques.push(function(b){
  if(b.dataset.locF){var fl=b.dataset.locF;est.pend=fl===est.pend?'':fl;render();return true}
  if(b.dataset.locVoltar){D.ir('doc-locacao');return true}
  if(b.id==='loc-csv'){exportar();return true}
  if(b.dataset.locPag){dlgPag(b.dataset.locPag);return true}
  if(b.dataset.locFin){dlgFin();return true}
  if(b.dataset.locFis){dlgFis(b.dataset.locFis);return true}
  if(b.dataset.locAnx){dlgAnx(b.dataset.locAnx);return true}
  if(b.dataset.locForma){dlgForma();return true}
  if(b.dataset.locAnxm){dlgAnxMes(b.dataset.locAnxm);return true}
  if(b.dataset.locCor){dlgCor();return true}
  if(b.dataset.locSoln){dlgSolNova();return true}
  if(b.dataset.locSolr){dlgSolTxt(b.dataset.locSolr,'resposta');return true}
  if(b.dataset.locSolf){dlgSolTxt(b.dataset.locSolf,'final');return true}
  if(b.dataset.locSolo){dlgSolTxt(b.dataset.locSolo,'reabrir');return true}
  if(b.dataset.locSolx){dlgSolAnx(b.dataset.locSolx);return true}
  if(b.dataset.locZip){baixarZip(b);return true}
  if(b.dataset.locBaixa){baixar({arquivo_id:b.dataset.locBaixa});return true}
  if(b.dataset.locCopia){copiaMensagem(b);return true}
  if(b.dataset.locArqs){abrir({anexo_id:b.dataset.locArqs});return true}
  if(b.dataset.locArqc){abrir({comprovante_id:b.dataset.locArqc});return true}
  if(b.dataset.locArqk){abrir({arquivo_id:b.dataset.locArqk});return true}
  return false});
// "Limpar filtros" comum do sistema (datas.js) também desmarca o cartão
document.addEventListener('click',function(e){if(D.estado.tela!=='doc-locacao'||!(e.target.closest&&e.target.closest('#limpa-tudo')))return;est.pend='';est.busca='';setTimeout(render,0)},true);
document.addEventListener('click',function(e){var tr=e.target.closest&&e.target.closest('tr[data-loc-u]');if(!tr||e.target.closest('button,a'))return;irFicha(tr.dataset.locU)});
document.addEventListener('keydown',function(e){if(e.key!=='Enter')return;var tr=e.target.closest&&e.target.closest('tr[data-loc-u]');if(tr)irFicha(tr.dataset.locU)});
var tB;document.addEventListener('input',function(e){if(e.target.id!=='loc-busca')return;est.busca=e.target.value;clearTimeout(tB);tB=setTimeout(function(){var pos=e.target.selectionStart;render();var i=$('#loc-busca');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)});
M.mudancas.push(function(t){
  var cx=document.querySelectorAll('input[name=ls-para]');if(t.id==='ls-todos'){cx.forEach(function(c){c.checked=t.checked});return true}
  if(t.name==='ls-para'){document.getElementById('ls-todos').checked=[].every.call(cx,function(c){return c.checked});return true}
  if(t.id==='lc-campo'){var v=document.getElementById('lc-valor');if(v)v.outerHTML=corValor(t.value,(est.U.contrato.dados||{})[t.value]);return true}return false});
M.envios.push(function(e){var id=e.target.id,v=function(x){var el=document.getElementById(x);return el?el.value:''},U=est.U;
  var grava=function(acao,dados,ok){var bt=e.target.querySelector('button[type=submit]');if(bt)bt.disabled=true;D.api(acao,dados,LAPI).then(function(r){D.fecharDlg();D.avisar(r.mensagem||'Salvo.');if(ok)ok(r);recarrega()}).catch(function(x){if(bt)bt.disabled=false;D.erroDlg(x.message)})};
  if(id==='f-loc-soln'){e.preventDefault();var fs=(document.getElementById('ls-arq').files||[])[0],ta=v('ls-arqt'),bs=e.target.querySelector('button[type=submit]');bs.disabled=true;
    D.api('sol_criar',{unidade_id:U.contrato.unidade_id,tipo:v('ls-tipo'),assunto:v('ls-ass'),texto:v('ls-txt'),prazo:v('ls-prazo'),para:[].map.call(e.target.querySelectorAll('input[name=ls-para]:checked'),function(c){return c.value})},LAPI)
      .then(function(r){D.fecharDlg();if(!fs){D.avisar(r.mensagem);recarrega();return}
        return enviaSol(r.id,fs,ta).then(function(){D.avisar(r.mensagem)},function(){D.avisar('Salvo, mas o arquivo não foi enviado. Use "Anexar" na solicitação.')}).then(recarrega)})
      .catch(function(x){bs.disabled=false;D.erroDlg(x.message)});return true}
  if(id==='f-loc-solt'){e.preventDefault();var md=e.target.dataset.modo;grava(md==='final'?'sol_final':md==='reabrir'?'sol_reabrir':'sol_responder',{solicitacao_id:e.target.dataset.id,texto:v('lt-txt'),justificativa:v('lt-just')});return true}
  if(id==='f-loc-solx'){e.preventDefault();var fz=(document.getElementById('lz-arq').files||[])[0],bz=e.target.querySelector('button[type=submit]');if(!fz){D.erroDlg('Escolha o arquivo.');return true}
    bz.disabled=true;enviaSol(e.target.dataset.id,fz,v('lz-tipo')).then(function(r){D.fecharDlg();D.avisar(r.mensagem);recarrega()}).catch(function(x){bz.disabled=false;D.erroDlg(x.message)});return true}
  if(id==='f-loc-pag'){e.preventDefault();grava('pag_salvar',{unidade_id:U.contrato.unidade_id,competencia:v('lp-comp'),data_pagamento:v('lp-data'),valor_total:v('lp-total'),valor_aluguel:v('lp-alu'),valor_iptu:v('lp-iptu'),valor_condominio:v('lp-cond'),valor_taxa_adm:v('lp-taxa'),valor_outros:v('lp-out'),pago_por:v('lp-por'),conta_destino:v('lp-conta'),boleto_em_nome:v('lp-bol'),obs:v('lp-obs'),justificativa:v('lp-just')});return true}
  if(id==='f-loc-fin'){e.preventDefault();var F=U.financeiro||{};grava('fin_salvar',{unidade_id:U.contrato.unidade_id,comunicacao_feita:v('lf-com'),comunicacao_data:v('lf-comd'),comunicacao_por:v('lf-comp'),primeiro_pagamento:F.primeiro_pagamento?String(F.primeiro_pagamento).slice(0,10):'',boleto_em_nome:F.boleto_em_nome||'',conta_destino:F.conta_destino||'',obs:F.obs||'',justificativa:v('lf-just')});return true}
  if(id==='f-loc-fis'){e.preventDefault();grava('pag_fiscal',{pagamento_id:e.target.dataset.id,ir_retido:v('lx-ir'),ir_darf_data:v('lx-darf'),reinf_enviado:v('lx-reinf'),fiscal_obs:v('lx-obs'),justificativa:v('lx-just')});return true}
  if(id==='f-loc-cor'){e.preventDefault();grava('dados_salvar',{unidade_id:U.contrato.unidade_id,campo:v('lc-campo'),valor:v('lc-valor'),justificativa:v('lc-just')});return true}
  if(id==='f-loc-forma'){e.preventDefault();if(!v('lo-forma')){D.erroDlg('Escolha a forma de pagamento.');return true}grava('forma_salvar',{unidade_id:U.contrato.unidade_id,forma:v('lo-forma'),justificativa:v('lo-just')});return true}
  if(id==='f-loc-anxm'){e.preventDefault();var um=function(x){var el=document.getElementById(x);return el&&el.files&&el.files[0]},fc=um('lm-arq'),fb=um('lm-bol'),foiC=false;
    if(!fc&&!fb){D.erroDlg('Escolha o comprovante.');return true}
    var bm=e.target.querySelector('button[type=submit]');if(bm){bm.disabled=true;bm.textContent='Enviando…'}
    D.api('pag_salvar',{unidade_id:U.contrato.unidade_id,competencia:e.target.dataset.m,so_anexo:true},LAPI)
      .then(function(r){return (fc?enviaPag(r.id,fc,'comprovante'):Promise.resolve()).then(function(){foiC=!!fc;return fb?enviaPag(r.id,fb,'boleto'):null})})
      .then(function(){D.fecharDlg();D.avisar(!fc?'Boleto anexado. Falta o comprovante.':fb?'Comprovante e boleto anexados.':'Comprovante anexado. Falta preencher a data e os valores.');recarrega()})
      .catch(function(x){if(foiC){D.fecharDlg();D.avisar('Comprovante anexado, mas o boleto não foi enviado. Use "Anexar" no mês.');recarrega();return}if(bm){bm.disabled=false;bm.textContent='Anexar'}D.erroDlg(x.message)});return true}
  if(id==='f-loc-anx'){e.preventDefault();var f=(document.getElementById('la-arq').files||[])[0],pid=e.target.dataset.id,tp=v('la-tipo');if(!f){D.erroDlg('Escolha o arquivo.');return true}
    var bt=e.target.querySelector('button[type=submit]');if(bt){bt.disabled=true;bt.textContent='Enviando…'}
    enviaPag(pid,f,tp).then(function(r){D.fecharDlg();D.avisar(r.mensagem);recarrega()})
      .catch(function(x){if(bt){bt.disabled=false;bt.textContent='Anexar'}D.erroDlg(x.message)});return true}
  return false});
window.DOC_LOC={est:est,render:render};
})();
