/* Datas do pedido (decisão do dono, 05/12/2026): pedido em, prazo oficial de entrega, nova previsão de envio, saída informada,
   saída pelo rastreio (a que vale) e entrega. Preenche as colunas da aba Pedidos e monta a linha do tempo da ficha. Só leitura. */
(function(){
"use strict";
var D=window.DH, esc=D.esc, cache={}, cols={}, extra={};
var traco='<span class="fraco">—</span>';
function baixa(n,t){if(!t) return traco; return n>=t?'<span class="verde">baixado</span>':(n?n+' de '+t:'<span class="vermelho">falta</span>')}
var CEL={
  criado:function(x){return x.criado?'<span title="Rascunho: data em que foi criado">criado '+v(x.criado)+'</span>':traco},
  antigo:function(x){return x.antigo&&x.antigo!==x.num?'<span class="fraco" title="Número deste pedido no sistema antigo">antigo '+esc(x.antigo)+'</span>':''},
  nova:function(x){return x.nova?v(x.nova):traco},
  forma:function(x){return x.forma?esc(x.forma):traco},
  plan:function(x){return baixa(x.plan_n,x.plan_t)}, plan_d:function(x){return x.plan_d?v(x.plan_d):traco},
  omie:function(x){return baixa(x.omie_n,x.omie_t)}, omie_d:function(x){return x.omie_d?v(x.omie_d):traco},
  dh:function(x){return baixa(x.dh_n,x.total)}, dh_d:function(x){return x.dh_d?v(x.dh_d):traco},
  parc:function(x){return x.total?x.pagas+' de '+x.total:traco},
  prox:function(x){return x.prox?(x.prox<D.hoje()?'<b class="vermelho">'+v(x.prox)+'</b>':v(x.prox)):traco},
  nf_omie:function(x){return !x.nfs?traco:(x.nf_omie>=x.nfs?'sim':(x.nf_omie?x.nf_omie+' de '+x.nfs:'<span class="vermelho">não</span>'))},
  nf_arq:function(x){return !x.nfs?traco:(x.nf_arq>=x.nfs?'sim':(x.nf_arq?x.nf_arq+' de '+x.nfs:'<span class="vermelho">não</span>'))},
  conf:function(x){if(!x.nfs) return 'sem nota'; if(x.conf===true||x.decisao==='aceita') return '<span class="verde">'+(x.conf===true?'bate':'aceita')+'</span>'; if(x.conf===false) return '<span class="vermelho">não bate</span>'; return 'não conferida'}
};
function api(d){return D.api('datas',d,D.datasApi)}
function v(s){return s?D.dt(String(s).slice(0,10)):'—'}
// atraso da transportadora: envio que chegou depois da Data Programada (ou ainda não chegou e ela já passou)
function atrasoTransp(e){return !!e.programada&&(e.entrega?e.entrega>e.programada:!!e.entrada&&e.programada<D.hoje())}
function podeLer(){var e=D.eu();return !!e&&!e.ver_como}

function textoDup(d){return 'Pode já ter sido enviado: a planilha tem o pedido '+d.lab+' ('+d.dh+', '+v(d.enviado)+') da mesma unidade e quantidade. Confira antes de enviar.'}

// aba Pedidos: completa as células marcadas, sem redesenhar a tela (não tira o foco da busca)
function preenche(){
  document.querySelectorAll('tr[data-p]').forEach(function(tr){
    var x=cache[tr.dataset.p], c=tr.querySelector('.c1 .c2l')||tr.querySelector('.c1'); if(!x||!x.parecido||!c||c.querySelector('.dup')) return;
    c.insertAdjacentHTML('beforeend',' <span class="vermelho dup" title="'+esc(textoDup(x.parecido))+'">dup.?</span>');
  });
  // colunas completadas depois (lista por coluna)
  document.querySelectorAll('[data-c]').forEach(function(el){var x=cols[el.dataset.id];if(x)el.innerHTML=CEL[el.dataset.c](x)});
  var tl=document.querySelector('#tela .tabela.lped.larga table'); if(tl) tl._largAss=null;  // células completadas: mede de novo
  filtra();
}
async function lista(ids){
  if(!podeLer()||!ids.length) return;
  // o que prepara() já pediu para estes mesmos ids é aproveitado (antes ia de novo ao servidor)
  var pr=jaPedido&&jaPedido.chave===ids.join(',')&&Date.now()-jaPedido.em<60000?jaPedido:null; jaPedido=null;
  // texto de busca: sócio, prescritor, produto, arquivos etc. (o que não é coluna)
  (pr?pr.texto:api({ids:ids,texto:true})).then(function(c){for(var k in c.itens) extra[k]=limpo(c.itens[k]);filtra()}).catch(function(){});
  if(ids.some(function(i){return !cols[i]})) api({ids:ids,colunas:true}).then(function(c){for(var k in c.itens) cols[k]=c.itens[k];preenche()}).catch(function(){document.querySelectorAll('[data-c]').forEach(function(el){if(el.textContent==='…')el.textContent='—'})});
  try{var r=await (pr?pr.dados:api({ids:ids}));for(var k in r.itens) cache[k]=r.itens[k];preenche()}catch(e){}
}

// antes de desenhar a lista: busca as colunas e os filtros extras, para a tela aparecer pronta de uma vez (sem mudar depois)
var pFiltros=null, jaPedido=null;
function prepara(ids,anexar){
  jaPedido=null;  // nova carga da lista: o que uma carga anterior deixou pedido não é aproveitado
  if(!podeLer()) return Promise.resolve();
  var falta=ids.filter(function(i){return !cols[i]}), l=[];
  if(falta.length) l.push(api({ids:falta,colunas:true}).then(function(c){for(var k in c.itens) cols[k]=c.itens[k]}).catch(function(){}));
  // aviso de possível duplicidade ("dup.?") também chega antes do desenho; a mesma resposta (e o texto da busca, pedido já agora)
  // serve depois para lista(), que antes pedia tudo de novo
  var semDados=ids.filter(function(i){return !cache[i]});
  // "carregar mais" (anexar): lista() recebe depois todos os ids, então aqui só os que faltam, como antes
  if(anexar){if(semDados.length) l.push(api({ids:semDados}).then(function(r){for(var k in r.itens) cache[k]=r.itens[k]}).catch(function(){}))}
  else if(ids.length){
    var pDados=api({ids:ids}), pTexto=api({ids:ids,texto:true});
    pDados.catch(function(){});pTexto.catch(function(){});
    jaPedido={chave:ids.join(','),dados:pDados,texto:pTexto,em:Date.now()};
    if(semDados.length) l.push(pDados.then(function(r){for(var k in r.itens) if(semDados.indexOf(k)>=0||!cache[k]) cache[k]=r.itens[k]}).catch(function(){}));
  }
  if(!valores&&!pedindoX){pedindoX=true;pFiltros=D.api('filtros',{},D.SUPA_FILTROS).then(function(r){valores=r}).catch(function(){pedindoX=false})}
  if(!valores&&pFiltros) l.push(pFiltros);
  return Promise.all(l);
}
var CAMPO={enviado_em:'Pedido em',previsao_envio:'Prazo de entrega',expedido_em:'Saída do laboratório',saida_informada_em:'Saída informada pelo laboratório',recebido_em:'Entrega'};
function passo(nome,data,nota,classe){
  return '<li class="'+(classe||'')+(data?'':' sem')+'"><span class="n">'+nome+'</span><b>'+v(data)+'</b><small>'+nota+'</small></li>';
}
// ficha: os dados chegam junto com o pedido (app.js espera este passo), e o quadro é completado no mesmo instante em que a
// ficha é desenhada: a tela aparece pronta, sem mudar depois
var daFicha={};
function preparaFicha(id){
  if(!podeLer()) return Promise.resolve();
  return api({ids:[id]}).then(function(r){daFicha[id]=r.itens[id]||null}).catch(function(){});
}
async function ficha(id){
  if(!podeLer()) return;
  var x;
  if(id in daFicha){x=daFicha[id];delete daFicha[id]}
  else{var r; try{r=await api({ids:[id]})}catch(e){return} x=r.itens[id]}
  var quadro=document.getElementById('sec-pedido'), ol=document.getElementById('lt-passos');
  if(!x||!quadro||!ol||D.estado.fichaId!==id||ol.dataset.pronto) return;
  ol.dataset.pronto='1';
  if(x.parecido) quadro.insertAdjacentHTML('beforebegin','<div class="alerta">'+esc(textoDup(x.parecido))+'</div>');
  var en=(x.envios||[]).filter(function(e){return e.entrada||e.programada});
  var prog=en.map(function(e){return e.programada}).filter(Boolean).sort().pop();
  var li=ol.children;
  // saída: de onde vem a data e se a planilha diz outra coisa
  if(x.saida){var s=li[2].querySelector('small');s.innerHTML=[s.innerHTML,x.rast_saida?'data em que a transportadora recebeu':'data informada pelo laboratório',x.informada&&x.informada!==x.saida?'o laboratório informou '+v(x.informada):''].filter(Boolean).join(' · ')}
  if(x.nova) li[1].insertAdjacentHTML('afterend',passo('Nova previsão de envio',x.nova,'informada pelo departamento técnico','prev'));
  if(prog){var atr=en.some(atrasoTransp);ol.lastElementChild.insertAdjacentHTML('beforebegin',passo('Entrega programada pela transportadora',prog,atr?'a transportadora não cumpriu esta data':(x.saida&&prog>=x.saida?D.plural(Math.round((Date.parse(prog)-Date.parse(x.saida))/864e5),'dia','dias')+' depois da saída do laboratório':''),atr?'ruim':'prev'))}
}
// rascunho aberto na tela de pedido: o aviso de possível duplicidade aparece no topo (novo-pedido.js chama ao desenhar)
async function avisaRascunho(){
  var m=location.hash.match(/^#novo-pedido\/([0-9a-f-]{36})$/i); if(!m||!podeLer()) return;
  var x=cache[m[1]];
  if(!x){try{x=(await api({ids:[m[1]]})).itens[m[1]]}catch(e){return}}
  var alvo=document.getElementById('tela');
  if(x&&x.parecido&&alvo&&location.hash===m[0]&&!alvo.querySelector('.dup-av')) alvo.insertAdjacentHTML('afterbegin','<div class="alerta dup-av">'+esc(textoDup(x.parecido))+'</div>');
}
// Início: cartão "Diferenças com a planilha"
var NOME={pedido:'Data do pedido',prazo:'Prazo de entrega',saida:'Data de saída',nf:'Nota fiscal',valor:'Valor'};
var daInicio=null;
function preparaInicio(){
  if(!podeLer()) return Promise.resolve();
  return api({planilha:true}).then(function(r){daInicio=r}).catch(function(){});
}
async function inicio(){
  if(!podeLer()) return;
  var r;
  if(daInicio){r=daInicio;daInicio=null}
  else{try{r=await api({planilha:true})}catch(e){return}}
  var tela=document.getElementById('tela');
  if(!tela||D.estado.tela!=='inicio'||document.getElementById('dif-plan')||!r.itens||!r.itens.length) return;
  var decidir=function(x){return !x.decisao&&!x.nf_confirma};
  var l=r.itens.slice().sort(function(a,b){return (decidir(b)?1:0)-(decidir(a)?1:0)}), n=l.filter(decidir).length;
  var val=function(c,s){if(s==null||s==='') return '—'; if(c==='valor') return Number(s).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); return c==='nf'?esc(s):v(s)};
  var sit=function(x){return decidir(x)?'<span class="vermelho">falta decidir</span>':(x.decisao==='aceita'?'aceita (dentro da tabela)':(x.decisao==='cobrar_lab'?'marcada para cobrar o laboratório':'a nota fiscal confirma o sistema'))};
  tela.insertAdjacentHTML('beforeend','<details id="dif-plan" class="dif-plan"><summary><b>Diferenças com a planilha do laboratório</b> — '+D.plural(n,'pedido a decidir','pedidos a decidir')+' · '+(l.length-n)+' já resolvidas</summary>'+
    '<div class="lt-rol"><table class="lt-tab"><thead><tr><th>Nº DH</th><th>Unidade</th><th>O que difere</th><th>No sistema</th><th>Na planilha</th><th>Situação</th></tr></thead><tbody>'+
    l.map(function(x){return '<tr class="lp" data-p="'+esc(x.id)+'" tabindex="0"><td><b>'+esc(x.num)+'</b></td><td>'+esc(x.un)+'</td><td>'+(NOME[x.campo]||esc(x.campo))+'</td><td>'+val(x.campo,x.sistema)+'</td><td>'+val(x.campo,x.planilha)+'</td><td>'+sit(x)+'</td></tr>'}).join('')+
    '</tbody></table></div><p class="nota">Conferência feita em '+D.dtHora(l[0].em)+'; repete todo dia às 07:05. Clique no pedido para abrir.</p></details>');
}
// busca e filtros da aba Pedidos: procuram no texto de todas as colunas, sem acento; números também sem pontos e vírgulas
function limpo(t){return String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
function casa(texto,q){
  if(texto.indexOf(q)>=0) return true;
  return /^[\d.,\/-]+$/.test(q)&&texto.replace(/[.\/-]/g,'').indexOf(q.replace(/[.\/-]/g,''))>=0;
}
function achaTexto(tudo,q){
  var alt=String(q||'').split(/;|\s+ou\s+/i).map(limpo).filter(Boolean);
  return !alt.length||alt.some(function(a){return a.split(' ').every(function(p){return casa(tudo,p)})});
}
// (12/12/2026) texto da célula sem o rótulo de celular (.rot-m), sem copiar a célula (copiar 14 mil células travava o celular)
function semRot(td){var t=td.textContent,r=td.getElementsByClassName('rot-m');for(var i=0;i<r.length;i++){var x=r[i].textContent,k=t.indexOf(x);if(k>=0)t=t.slice(0,k)+t.slice(k+x.length)}
  r=td.getElementsByClassName('rt');for(i=0;i<r.length;i++){x=r[i].textContent;k=t.indexOf(x);if(k>=0)t=t.slice(0,k)+t.slice(k+x.length)}  // nome do campo na lista agrupada (20/12/2026)
  return t}
// lista de Pedidos agrupada (20/12/2026): 11 colunas; cada campo é um <div data-k="n"> dentro da célula, onde n é a posição do campo na visão de 23 colunas.
// Filtros (estado.fc) e ordens continuam falando em n, igual nas duas visões.
function agrupada(t){return !!t.dataset.grp}
function celK(t,tr,k){return agrupada(t)?tr.querySelector('[data-k="'+k+'"]'):tr.cells[k]}
function tituloK(t,k){return agrupada(t)?D.TIT23[k]:t.tHead.rows[t.tHead.rows.length-1].cells[k].textContent.trim()}
function textosLinha(t,tr){
  if(!agrupada(t)) return [].map.call(tr.cells,textoDe);
  var r=[],l=tr.querySelectorAll('[data-k]');for(var i=0;i<l.length;i++)r[+l[i].dataset.k]=textoDe(l[i]);return r;
}
function textoDe(td){var tt='',l=td.querySelectorAll('[title]');for(var i=0;i<l.length;i++)tt+=' '+l[i].title;return limpo(semRot(td)+' '+tt)}
// filtro no título de cada coluna (como no Excel): um botão pequeno abre a lista só quando clicado
function valorCel(td){return semRot(td).replace(/\s+/g,' ').trim()}
// opções do filtro por TIPO, sem dias, valores ou contagens: "Cobrar laboratório", e não "Cobrar laboratório — 176 dias…"
function tipoAcao(s){return s.split(' — ')[0].replace(/\d+\s+/g,'').replace(/parcelas vencidas/,'parcela vencida').replace(/parcelas pagas?/,'parcela paga').replace(/\s+/g,' ').trim()}
function categorias(t,k,td){
  var titulo=tituloK(t,k), v=valorCel(td);
  var ent=td.querySelector('.entregue'); if(ent) v=v.replace(ent.textContent.trim(),'').trim();  // filtro por situação, sem a data da entrega
  if(titulo==='O que fazer'||titulo==='Próxima ação'){
    var a=td.querySelector('.acoes3');
    if(!a) return [v];
    return a.title.split(' | ').map(tipoAcao);
  }
  if(titulo==='Atraso') return [/^\d+/.test(v)?(+v>30?'mais de 30 dias':(+v>7?'de 8 a 30 dias':'até 7 dias')):'sem atraso'];
  var m=/^(\d+) de (\d+)/.exec(v);
  if(m) return [+m[1]===0?'nenhuma':(+m[1]>=+m[2]?'todas':'só uma parte')];
  return [v];
}
function fechaPop(){var p=document.getElementById('fc-pop');if(p)p.remove()}
var guardados={};
function daLista(t){return !!t.closest('.lped')}
function chaveT(t){return location.hash.split('/')[0]+'|'+[].map.call(t.tHead.rows[t.tHead.rows.length-1].cells,function(c){return c.textContent.trim()}).join('|')}
function filtrosDe(t){if(daLista(t))return D.estado.fc||(D.estado.fc={});var k=chaveT(t);return guardados[k]||(guardados[k]={})}
function refiltra(t){if(daLista(t))filtra();else filtraTabela(t)}
function linhasDe(t){return [].filter.call(t.tBodies[0].rows,function(tr){return !tr.classList.contains('sub-nf')&&tr.cells.length===t.tHead.rows[t.tHead.rows.length-1].cells.length})}
// um botão só para tirar tudo o que está filtrando a tela: busca, filtros de coluna e filtros do alto
var ANTIGOS='#limpar-filtros,#limpar-g,#nt-limpar,#u-limpar,#p-limpar';
function temFiltro(){
  var h=location.hash.split('/')[0]+'|';
  if(h==='#pedidos|'&&(Object.keys(D.estado.fc||{}).length||Object.keys(D.estado.fx||{}).length)) return true;
  if(Object.keys(guardados).some(function(k){return k.indexOf(h)===0&&Object.keys(guardados[k]).length})) return true;
  var tela=document.getElementById('tela');
  return [].some.call(tela.querySelectorAll('.filtros input[type=search]'),function(i){return i.value})||!!tela.querySelector(ANTIGOS);
}
function botaoLimpar(){
  // só nas listas com barra de filtros (nunca dentro de fichas: hash com "/"), revisão de 10/12/2026
  var tela=document.getElementById('tela'); if(!tela||/^#(inicio|novo-pedido)\b/.test(location.hash)||location.hash.indexOf('/')>=0) return;
  // sempre à vista nas telas com filtro; fica destacado quando há algo filtrando
  var b=document.getElementById('limpa-tudo'), f=tela.querySelector('.filtros input[type=search]');
  if(b){b.classList.toggle('ativo',!!temFiltro());return}
  var onde=tela.querySelector('.filtros.extras')||(f?f.closest('.filtros'):tela.querySelector('.filtros')); if(!onde) return;
  b=document.createElement('button'); b.type='button'; b.id='limpa-tudo'; b.className='btn'; b.textContent='Limpar filtros';
  b.addEventListener('click',function(e){
    e.stopPropagation(); fechaPop();
    var h=location.hash.split('/')[0]+'|';
    if(h==='#pedidos|'){D.estado.fc={};D.estado.fx={};document.querySelectorAll('#tela [data-fx]').forEach(function(x){if(x._nome)x._nome()})}
    Object.keys(guardados).forEach(function(k){if(k.indexOf(h)===0) guardados[k]={}});
    document.querySelectorAll('#tela .filtros input[type=search]').forEach(function(i){if(i.value){i.value='';i.dispatchEvent(new Event('input',{bubbles:true}))}});
    setTimeout(function(){
      var antigo=document.querySelector('#tela :is('+ANTIGOS+')'); if(antigo) antigo.click();
      document.querySelectorAll('#tela .tabela table').forEach(function(t){if(t.tHead&&t.tBodies[0]) refiltra(t)});
      botaoLimpar();
    },350);
  });
  if(onde.classList.contains('filtros')) onde.appendChild(b); else onde.parentNode.insertBefore(b,onde);
  b.classList.toggle('ativo',!!temFiltro());
}
document.addEventListener('input',function(){setTimeout(botaoLimpar,400)});
document.addEventListener('change',function(){setTimeout(botaoLimpar,600)});
function filtraTabela(t){
  var fc=filtrosDe(t), ks=Object.keys(fc);
  linhasDe(t).forEach(function(tr){
    var ok=ks.every(function(k){if(!tr.cells[k])return true;var f=fc[k];return categorias(t,+k,tr.cells[k]).some(function(c){return f.indexOf(c)>=0})});
    tr.style.display=ok?'':'none';
  });
  botoes(t); botaoLimpar();
}
// Pagamentos, Notas, Cadastros e as tabelas da ficha do pedido: coloca o botão de filtro em cada título e mantém a escolha quando a tela redesenha
function ligaFiltros(){
  var tela=document.getElementById('tela'); if(!tela||/^#(inicio|novo-pedido)\b/.test(location.hash)) return;
  tela.querySelectorAll('.tabela table').forEach(function(t){
    if(daLista(t)||!t.tHead||!t.tBodies[0]||t.dataset.funil||(linhasDe(t).length<2&&!t.closest('.rc-lista'))) return;  // Receitas: o filtro do título aparece mesmo com a lista vazia
    t.dataset.funil='1'; filtraTabela(t);
  });
  botaoLimpar();
}
// antes de a tela aparecer (no mesmo quadro do desenho), para os botões não surgirem depois
new MutationObserver(function(){if(!ligaFiltros.t)ligaFiltros.t=requestAnimationFrame(function(){ligaFiltros.t=0;ligaFiltros()})}).observe(document.getElementById('tela'),{childList:true,subtree:true});
// caixa de filtro com várias opções ao mesmo tempo (ex.: duas unidades, dois prescritores, duas datas)
function popOpcoes(bt,id,vals,marcados,texto,aplica){
  var ja=document.getElementById('fc-pop'); fechaPop(); if(ja&&ja.dataset.id===id) return;
  var l=Object.keys(vals).sort(function(a,b){
    var da=/^(\d\d)\/(\d\d)\/(\d{4})/.exec(a), db=/^(\d\d)\/(\d\d)\/(\d{4})/.exec(b);
    return da&&db?(da[3]+da[2]+da[1]).localeCompare(db[3]+db[2]+db[1]):a.localeCompare(b,'pt-BR',{numeric:true})});
  var sel=marcados.slice();
  var p=document.createElement('div'); p.id='fc-pop'; p.className='fc-pop'; p.dataset.id=id;
  p.innerHTML='<input type="search" class="ent" placeholder="Digite para achar" aria-label="Digite para achar uma opção"><div class="fc-lista"></div><div class="fc-pe"><button type="button" class="btn fc-todos">Marcar os achados</button><button type="button" class="btn fc-limpa">Limpar</button></div>';
  document.body.appendChild(p);
  var inp=p.querySelector('input'), lista=p.querySelector('.fc-lista'), achados=l;
  var desenha=function(){
    var q=limpo(inp.value);
    achados=l.filter(function(v){return !q||casa(limpo(v),q)});
    lista.innerHTML=achados.slice(0,300).map(function(v){return '<label'+(sel.indexOf(v)>=0?' class="on"':'')+'><input type="checkbox" data-v="'+esc(v)+'"'+(sel.indexOf(v)>=0?' checked':'')+'><span>'+esc(v)+'</span><small>'+vals[v]+'</small></label>'}).join('')||'<span class="fraco">Nada encontrado</span>';
  };
  inp.value=texto||''; desenha();
  inp.oninput=desenha;
  lista.addEventListener('change',function(e){
    var v=e.target.dataset.v, i=sel.indexOf(v); if(v===undefined) return;
    if(e.target.checked){if(i<0)sel.push(v)}else if(i>=0)sel.splice(i,1);
    e.target.parentNode.classList.toggle('on',e.target.checked);
    aplica(sel.slice());
  });
  p.querySelector('.fc-todos').onclick=function(){achados.forEach(function(v){if(sel.indexOf(v)<0)sel.push(v)});desenha();aplica(sel.slice())};
  p.querySelector('.fc-limpa').onclick=function(){sel=[];inp.value='';desenha();aplica([])};
  p.addEventListener('click',function(e){e.stopPropagation()});
  var r=(bt._ancora&&bt._ancora.isConnected?bt._ancora:bt).getBoundingClientRect(); bt._ancora=null;  // aberto pela cópia fixa do título: abre junto dela
  p.style.top=Math.max(8,Math.min(r.bottom+4,window.innerHeight-380))+'px';
  p.style.left=Math.max(8,Math.min(r.left,window.innerWidth-292))+'px';
  inp.focus();
}
function abrePop(t,k,bt){
  var vals={};
  linhasDe(t).forEach(function(tr){var el=celK(t,tr,k);if(!el)return;var ja={};categorias(t,k,el).forEach(function(v){if(v&&v!=='…'&&!ja[v]){ja[v]=1;vals[v]=(vals[v]||0)+1}})});
  popOpcoes(bt,'col'+k,vals,filtrosDe(t)[k]||[],'',function(sel){var fc=filtrosDe(t);if(sel.length)fc[k]=sel;else delete fc[k];refiltra(t);botoes(t)});
}
document.addEventListener('click',fechaPop);
document.addEventListener('keydown',function(e){if(e.key==='Escape')fechaPop()});
window.addEventListener('hashchange',fechaPop);
function botoes(t){
  var linhas=t.tHead.rows, tit=linhas[linhas.length-1];
  var fc=filtrosDe(t);
  if(agrupada(t)) titulosGrp(t,fc);
  [].forEach.call(tit.cells,function(th,k0){
    if(!th.textContent.trim()) return;
    var k=agrupada(t)?(th.dataset.k===undefined?-1:+th.dataset.k):k0;  // agrupada: só a coluna de um campo só tem funil; as de vários campos têm o menu
    if(k<0) return;
    var b=th.querySelector('.funil');
    if(!b){
      b=document.createElement('button');b.type='button';b.className='funil';b.setAttribute('aria-label','Filtrar '+th.textContent.trim());b.title=b.getAttribute('aria-label');
      b.addEventListener('click',function(e){e.stopPropagation();e.preventDefault();abrePop(t,k,b)});
      th.appendChild(b);
    }
    b.classList.toggle('on',!!fc[k]);
  });
}
// título das colunas de vários campos: "Datas ▾ prazo ▲" (campo ordenado) e marca de filtro ligado
function titulosGrp(t,fc){
  var o=window.DHTab&&window.DHTab.estado(t), tit=t.tHead.rows[t.tHead.rows.length-1];
  fc=fc||D.estado.fc||{};
  [].forEach.call(tit.cells,function(th){
    if(!th.classList.contains('gm')) return;
    var c=D.GCOLS[+th.dataset.gi], txt='', fil=false;
    c.f.forEach(function(f){
      if(o&&o.c==='k'+f[0]) txt=' '+(/^N/.test(f[2])?f[2]:f[2].toLowerCase())+(o.d>0?' ▲':' ▼');
      if(fc[f[0]]&&fc[f[0]].length) fil=true;
    });
    var g=th.querySelector('.gord'); if(g&&g.textContent!==txt) g.textContent=txt;
    th.classList.toggle('on',fil);
    if(txt) th.setAttribute('aria-sort',o.d>0?'ascending':'descending'); else th.removeAttribute('aria-sort');
  });
}
document.addEventListener('dh-ordem',function(e){var t=e.detail&&e.detail.t;if(t&&agrupada(t)&&t.tHead)titulosGrp(t)});
// menu do título de uma coluna de vários campos (20/12/2026): uma linha por campo, com ▲ (menor para maior), ▼ (maior para menor) e Filtrar (o mesmo filtro do funil)
function fechaGm(){var m=document.getElementById('gm-pop');if(m)m.remove()}
function abreGm(t,th){
  var ja=document.getElementById('gm-pop'); fechaGm(); fechaPop();
  if(ja&&ja.dataset.gi===th.dataset.gi) return;
  var c=D.GCOLS[+th.dataset.gi], o=window.DHTab&&window.DHTab.estado(t), fc=D.estado.fc||{};
  var m=document.createElement('div'); m.id='gm-pop'; m.className='gm-pop'; m.dataset.gi=th.dataset.gi; m.setAttribute('role','dialog'); m.setAttribute('aria-label','Ordenar ou filtrar '+c.t);
  m.innerHTML='<div class="gm-tit">Ordenar ou filtrar por:</div>'+c.f.map(function(f){
    var k=f[0], on=o&&o.c==='k'+k, n=esc(f[2]);
    return '<div class="gm-lin"><span class="gm-n">'+n+'</span><span class="gm-bts">'+
      '<button type="button" class="gm-b'+(on&&o.d===1?' on':'')+'" data-gm="asc" data-k="'+k+'" aria-pressed="'+(on&&o.d===1?'true':'false')+'" aria-label="Ordenar '+n+' do menor para o maior" title="Menor para maior">▲</button>'+
      '<button type="button" class="gm-b'+(on&&o.d===-1?' on':'')+'" data-gm="desc" data-k="'+k+'" aria-pressed="'+(on&&o.d===-1?'true':'false')+'" aria-label="Ordenar '+n+' do maior para o menor" title="Maior para menor">▼</button>'+
      '<button type="button" class="gm-b gm-f'+(fc[k]&&fc[k].length?' on':'')+'" data-gm="fil" data-k="'+k+'" aria-label="Filtrar '+n+'">Filtrar</button></span></div>'}).join('');
  document.body.appendChild(m);
  var r=th.getBoundingClientRect();
  m.style.top=Math.max(8,r.bottom+4)+'px'; m.style.left=Math.max(8,Math.min(r.left-20,window.innerWidth-m.offsetWidth-8))+'px';
  m.addEventListener('click',function(e){
    e.stopPropagation();
    var b=e.target.closest('button[data-gm]'); if(!b) return;
    var k=+b.dataset.k;
    if(b.dataset.gm==='fil'){fechaGm();abrePop(t,k,th);return}
    fechaGm(); if(window.DHTab) window.DHTab.ordenaCampo(t,k,b.dataset.gm==='asc'?1:-1);
  });
  var p=m.querySelector('button'); if(p) p.focus();
}
document.addEventListener('click',function(e){
  var th=e.target.closest&&e.target.closest('th.gm');
  if(th){e.stopPropagation();abreGm(th.closest('table'),th);return}
  fechaGm();
});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape') fechaGm();
  if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('th.gm')){e.preventDefault();abreGm(e.target.closest('table'),e.target)}
});
window.addEventListener('hashchange',fechaGm);
window.addEventListener('scroll',fechaGm,{capture:true,passive:true});
// filtros que não são coluna: sócio, responsável técnico, prescritor e produto
var EXTRAS=[['socio','Sócio'],['rt','RT'],['prescritor','Prescritor'],['produto','Produto']], valores=null, pedindoX=false;
function fx(){return D.estado.fx||(D.estado.fx={})}
// o que saiu das colunas vira filtro: baixas que faltam e situação da nota
var CALC=[['baixas','Baixas',function(x){var l=[];if(x.omie_t&&x.omie_n<x.omie_t)l.push('falta na Omie');if(x.plan_t&&x.plan_n<x.plan_t)l.push('falta na planilha');if(x.total&&x.dh_n<x.total)l.push('falta na Dr. Hair');if(x.total&&!l.length)l.push('todas dadas');return l}],
  ['nota','Nota',function(x){if(!x.nfs)return ['sem nota'];var l=[];if(x.nf_omie<x.nfs)l.push('não está na Omie');if(x.nf_arq<x.nfs)l.push('sem arquivo');if(!l.length)l.push('completa');return l}]];
function calculado(k,id){var c=CALC.filter(function(z){return z[0]===k})[0], x=cols[id];return c?(x?c[2](x):null):undefined}
function montaCalculados(){
  if(!document.querySelector('#tela .tabela.lped table')) return;  // enquanto carrega, a barra não muda
  var barra=document.querySelector('#tela .filtros.extras'); if(!barra||!Object.keys(cols).length||barra.querySelector('[data-fx=baixas]')) return;
  var antes=barra.querySelector('.chk');
  CALC.forEach(function(e){
    var b=document.createElement('button'); b.type='button'; b.className='sel multi campo'; b.dataset.fx=e[0];
    var nome=function(){var s=fx()[e[0]]||[];b.textContent=e[1]+(s.length?': '+(s.length===1?s[0]:s.length+' marcados'):'');b.classList.toggle('ativo',!!s.length)};
    nome(); b._nome=nome;
    b.addEventListener('click',function(ev){ev.stopPropagation();
      var vals={}; for(var id in cols) e[2](cols[id]).forEach(function(v){vals[v]=(vals[v]||0)+1});
      popOpcoes(b,'fx'+e[0],vals,fx()[e[0]]||[],'',function(sel){if(sel.length)fx()[e[0]]=sel;else delete fx()[e[0]];nome();filtra()})});
    barra.insertBefore(b,antes);
  });
}
function montaExtras(){
  if(!document.querySelector('#tela .tabela.lped table')) return;  // enquanto carrega, a barra não muda
  var barra=document.querySelector('#tela .filtros.extras'); if(!barra) return;
  if(!valores){
    if(!pedindoX){pedindoX=true;D.api('filtros',{},D.SUPA_FILTROS).then(function(r){valores=r;montaExtras();filtra()}).catch(function(){pedindoX=false})}
    return;
  }
  if(barra.querySelector('[data-fx=socio],[data-fx=produto]')) return;
  var antes=barra.querySelector('.chk');
  EXTRAS.forEach(function(e){
    var vals={}; for(var n in valores.itens) (valores.itens[n][e[0]]||[]).forEach(function(v){vals[v]=(vals[v]||0)+1});
    if(!Object.keys(vals).length) return;
    var b=document.createElement('button'); b.type='button'; b.className='sel multi campo'; b.dataset.fx=e[0];
    var nome=function(){var s=fx()[e[0]]||[];b.textContent=e[1]+(s.length?': '+(s.length===1?s[0]:s.length+' marcados'):'');b.classList.toggle('ativo',!!s.length)};
    nome();
    b.addEventListener('click',function(ev){ev.stopPropagation();popOpcoes(b,'fx'+e[0],vals,fx()[e[0]]||[],'',function(sel){if(sel.length)fx()[e[0]]=sel;else delete fx()[e[0]];nome();filtra()})});
    b._nome=nome;
    barra.insertBefore(b,antes);
  });
  alturaLista();
}
// página contínua: a lista cresce com a página (sem rolagem interna); o título das colunas fica preso abaixo do topo ao rolar
function alturaLista(){
  var q=document.querySelector('#tela .tabela.lped.larga'); if(q) q.style.removeProperty('max-height');
  cabFlut();
}
// tela mais estreita (a lista rola para o lado dentro do quadro): o título das colunas não consegue ficar preso pela página,
// então uma cópia dele aparece fixa logo abaixo do bloco do alto enquanto a lista passa. Ordenar e filtrar pela cópia
// acionam o título verdadeiro.
function cabFlut(){
  var tela=document.getElementById('tela'), f=document.getElementById('cab-flut');
  var q=tela&&tela.querySelector('.tabela.lped.larga:not(.cab-flut)'), t=q&&q.querySelector('table');
  if(!t||!t.tHead||window.innerWidth<861||q.classList.contains('cabe')){if(f)f.hidden=true;return}
  var topo=56+(parseFloat(getComputedStyle(document.body).getPropertyValue('--vc'))||0)+(parseFloat(getComputedStyle(tela).getPropertyValue('--fh'))||0);
  var rq=q.getBoundingClientRect(), rh=t.tHead.getBoundingClientRect();
  var mostra=rh.top<topo&&rq.bottom>topo+rh.height+40;
  if(!mostra){if(f)f.hidden=true;return}
  if(!f){
    f=document.createElement('div'); f.id='cab-flut'; f.className='tabela lped larga cab-flut'; f.setAttribute('aria-hidden','true');
    f.addEventListener('click',function(e){
      var th=e.target.closest('th'); if(!th) return; e.stopPropagation();
      var orig=document.querySelector('#tela .tabela.lped.larga:not(.cab-flut) thead tr:last-child').cells[th.cellIndex]; if(!orig) return;
      var fu=e.target.closest('.funil'), ofu=orig.querySelector('.funil');
      if(fu&&ofu){ofu._ancora=fu;ofu.click()} else orig.click();
      setTimeout(function(){cabFlut.assina='';cabFlut()},0);
    });
    tela.appendChild(f);
  }
  // copia o título só quando ele mudou (ordem, filtro marcado, larguras)
  var assina=t.tHead.innerHTML+'|'+t.style.width+'|'+q.clientWidth;
  if(cabFlut.assina!==assina||!f.firstChild){
    cabFlut.assina=assina;
    var c=document.createElement('table'); c.className=t.className; c.style.cssText=t.style.cssText;
    c.appendChild(t.tHead.cloneNode(true)); c.appendChild(document.createElement('tbody'));
    f.replaceChildren(c);
  }
  f.hidden=false;
  f.style.top=topo+'px'; f.style.left=rq.left+'px'; f.style.width=q.clientWidth+'px';
  f.scrollLeft=q.scrollLeft;
}
window.addEventListener('scroll',function(){cabFlut()},{passive:true});
document.addEventListener('scroll',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('lped'))cabFlut()},{capture:true,passive:true});
window.addEventListener('hashchange',function(){var f=document.getElementById('cab-flut');if(f)f.hidden=true});
window.addEventListener('resize',function(){larguras();alturaLista()});
// largura de cada coluna pelo que ela mostra (não pelo tamanho do título)
// mesmo tipo de dado, mesma largura: valores 108, datas 100
var VAL=108, DATA=100;
var LARG={'Nº DH':112,'Unidade':116,'Nº lab.':80,'NF':68,'Valor total':VAL,'Parcelas':92,'Valor pago':VAL,'Falta pagar':VAL,'Próx. venc.':DATA+8,'Modalidade':112,
  'Pedido':DATA,'Prazo':DATA,'Nova prev.':DATA,'Saída':DATA,'Entrega':DATA,'Atraso':80,'Situação':112,'Etapa no lab.':128,'Obs. do lab.':200,'O que fazer':250};
// tela larga o bastante: todas as colunas cabem, sem rolagem para o lado (pedido do dono, 05/12/2026); pesos = espaço que cada dado precisa
var PESO={'Nº DH':84,'Unidade':72,'Nº lab.':64,'NF':44,'Valor total':80,'Parcelas':70,'Valor pago':78,'Falta pagar':82,'Próx. venc.':84,'Modalidade':80,
  'Pedido':62,'Prazo':60,'Nova prev.':78,'Saída':58,'Entrega':64,'Atraso':60,'Situação':72,'Etapa no lab.':92,'Obs. do lab.':88,'O que fazer':160};
// largura = o que o conteúdo da coluna precisa + a MESMA sobra para todas, para o espaço entre elas ficar igual.
// Colunas de texto longo têm teto (quebram em até três linhas).
// (14/12/2026) Pagamento (selo + data), Pedido ("criado" + data) e Nº lab. ("4 entregas") quebram em duas linhas em vez de
// alargar a coluna; "O que fazer" pode crescer mais (as ações aparecem inteiras)
var TETO={'Unidade':72,'NF':48,'Modalidade':64,'Situação':86,'Etapa no lab.':80,'Obs. do lab.':110,'O que fazer':300,'Pagamento':84,'Pedido':66,'Nº lab.':56};
var regua=document.createElement('canvas').getContext('2d');
// (12/12/2026) a mesma palavra na mesma letra tem sempre a mesma largura: mede uma vez só (datas e valores se repetem muito)
var medidas=new Map();
function mede(txt,fonte){
  var m=/(\d+(?:\.\d+)?)px/.exec(fonte), tam=m?parseFloat(m[1]):10, base=m?fonte.replace(m[0],'100px'):fonte;
  var k=base+'|'+txt,v=medidas.get(k);
  if(v===undefined){if(regua.font!==base)regua.font=base;v=regua.measureText(txt).width;if(medidas.size>200000)medidas.clear();medidas.set(k,v)}
  return m?v*tam/100:v}
// abaixo disso a lista rola para o lado (tablet); notebook com o menu recolhido cabe (08/12/2026)
var CABE_MIN=1100;
function cabeTudo(t){
  var q=t.closest('.lped'), larg=q.clientWidth, cabe=larg>=CABE_MIN;
  q.classList.toggle('cabe',cabe); if(!cabe) return false;
  // não tira coluna: se não couber, a letra diminui (até 7 px) até tudo caber sem cortar número nem data (pedido do dono, 08/12/2026)
  q.style.removeProperty('--lf');
  var precisa, cels, folgaMin, lf=10;
  var cels0=[].slice.call(t.tHead.rows[0].cells), linhas0=[].filter.call(t.tBodies[0].rows,function(tr){return tr.cells.length===cels0.length});
  // (12/12/2026) o texto de cada célula é lido uma vez; nas voltas seguintes só a letra muda
  var TX=cels0.map(function(th,k){var vistos={},l=[];
    linhas0.forEach(function(tr){
      var c=tr.cells[k], partes=c.querySelectorAll('.c2l>span:not(.rot-m):not(.acoes3):not(.fraco),.acoes3>span');
      var textos=partes.length?[].map.call(partes,function(x){return x.textContent}):[valorCel(c)];
      var sel=c.querySelector('.selo,.tag')?12:0, ac=partes.length&&c.classList.contains('acao')?10:0;
      textos.forEach(function(x){x=x.trim();var ch=sel+'|'+ac+'|'+x;if(vistos[ch])return;vistos[ch]=1;l.push([x,sel,ac])});
    });
    return l});
  var fam=getComputedStyle(t).fontFamily, fontes=new Map();
  for(var volta=0;volta<6;volta++){
    // (12/12/2026) a letra é lida uma vez (com --lf no padrão, 10px). Nas voltas seguintes, quem estava em 10px acompanha --lf
    // e quem tinha outro tamanho fica como estava; assim o navegador não recalcula a tela inteira a cada volta
    var fonte=function(e){
      var b=fontes.get(e); if(!b){var c=getComputedStyle(e);b=[c.fontStyle+' '+c.fontWeight+' ',parseFloat(c.fontSize),' '+c.fontFamily];fontes.set(e,b)}
      var tam=(volta>0&&Math.abs(b[1]-10)<0.01)?lf:b[1];
      return b[0]+tam+'px'+b[2]};
    var cels=[].slice.call(t.tHead.rows[0].cells), linhas=[].filter.call(t.tBodies[0].rows,function(tr){return tr.cells.length===cels.length});
    var minimo=[];
    var precisa=cels.map(function(th,k){
      var nome=th.textContent.trim(), palavra=0, ft=fonte(th), titulo=Math.max(34,Math.max.apply(null,nome.split(/\s+/).map(function(p){return mede(p,ft)})))+8, maior=0; // título pode quebrar: basta caber a maior palavra; embaixo do nome ficam o filtro e a ordem, lado a lado (34 px, 14/12/2026)
      // mede com a letra que a coluna usa de verdade
      var am=linhas.length?linhas[0].cells[k]:null, alvo=am&&(am.querySelector('.dh,.c2l>span:not(.rot-m),.c2l')||am), F=alvo?fonte(alvo):'10px '+fam;
      TX[k].forEach(function(e){var x=e[0],sel=e[1],ac=e[2];var w=mede(x,F)*1.02+sel+ac;if(w>maior)maior=w;
        x.split(/\s+/).forEach(function(pl){var wp=mede(pl,F)*1.02+sel;if(wp>palavra)palavra=wp})});
      th.classList.toggle('inteiro',!TETO[nome]);
      minimo[k]=Math.max(titulo,palavra+8);
      return Math.max(titulo,TETO[nome]?Math.min(maior,TETO[nome]):maior)+8+(k===0?6:0); // 1ª coluna tem recuo maior
    });
    var fixo=precisa.reduce(function(a,b,k){var n=cels[k].textContent.trim();return a+(TETO[n]?Math.max(TETO[n]*0.6,minimo[k]):b)},0);
    if(fixo<=larg||lf<=7) break;
    lf=Math.max(7,Math.floor(lf*larg/fixo*10)/10); q.style.setProperty('--lf',lf+'px');
  }
  // número e data nunca quebram: as colunas sem teto ficam em uma linha
  var semTeto=cels.map(function(th){return !TETO[th.textContent.trim()]});
  linhas.forEach(function(tr){for(var k=0;k<semTeto.length;k++)if(semTeto[k]&&tr.cells[k])tr.cells[k].classList.add('inteiro')});
  var soma=precisa.reduce(function(a,b){return a+b},0), sobra=(larg-soma)/cels.length;
  // faltando espaço, só as colunas de texto longo cedem, cada uma no que tem de folga, sem ficar menor que o título
  var folga=cels.map(function(th,k){var n=th.textContent.trim();return TETO[n]?Math.max(0,precisa[k]-Math.max(TETO[n]*0.6,minimo[k])):0});
  var total=folga.reduce(function(a,b){return a+b},0), corte=sobra<0&&total?Math.min(1,(soma-larg)/total):0;
  // (14/12/2026, pedido do dono) a sobra não é mais dividida igual entre todas as colunas (deixava buracos nas curtas):
  // vai para "O que fazer" (e um pouco para Etapa e Observação do laboratório); as outras ficam do tamanho do conteúdo
  var peso=cels.map(function(th){var n=th.textContent.trim();return n==='O que fazer'?4:(n==='Obs. do lab.'||n==='Etapa no lab.'?1:0)}), pesoT=peso.reduce(function(a,b){return a+b},0)||1;
  cels.forEach(function(th,k){
    var w=sobra>=0?precisa[k]+sobra*cels.length*peso[k]/pesoT:precisa[k]-folga[k]*corte;
    th.style.width=(w/larg*100).toFixed(3)+'%';
  });
  t.style.setProperty('width','100%','important');
  return true;
}
function larguras(){
  var t=document.querySelector('#tela .tabela.lped.larga table'); if(!t||!t.tHead) return;
  // (12/12/2026) a largura das colunas depende de todas as linhas e da largura da tela, não da busca nem dos filtros:
  // com a mesma lista e a mesma tela, o resultado é o mesmo, então não mede de novo (antes media 14 mil células a cada letra digitada)
  var ap=document.querySelector('.app'), ass=(t.tBodies[0]?t.tBodies[0].rows.length:'')+'|'+window.innerWidth+'|'+(ap?ap.getAttribute('data-menu'):'');
  if(t._largAss===ass) return;
  t._largAss=ass;
  // celular: a lista vira cartões; largura fixa da tabela fazia a página rolar para o lado (revisão 11/12/2026)
  if(window.matchMedia&&window.matchMedia('(max-width:860px)').matches){t.style.removeProperty('width');[].forEach.call(t.tHead.rows[0].cells,function(th){th.style.width=''});return}
  if(cabeTudo(t)) return;
  var total=0;
  // nunca menor que o título numa linha só, com o botão de filtro ao lado
  var m=document.createElement('canvas').getContext('2d');
  [].forEach.call(t.tHead.rows[0].cells,function(th){
    var txt=th.textContent.trim(), cs=getComputedStyle(th); m.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;
    var w=LARG[txt]||Math.max(90,Math.ceil(m.measureText(txt).width*1.12)+46); th.style.width=w+'px'; total+=w;
  });
  t.style.setProperty('width',total+'px','important');
}
// diferença ainda sem solução entra em "O que fazer" já com o motivo (no lugar da tela "Notas e PV")
function motivo(l){
  var a=Array.isArray(l)?l:[]; if(!a.length) return '';
  // datas sempre dd/mm/aaaa (o texto guardado vem com o ano em 2 dígitos)
  var t=String(a[0]).replace(/\s+/g,' ').replace(/\b(\d{2})\/(\d{2})\/(\d{2})\b/g,'$1/$2/20$3'); if(t.length>70) t=t.slice(0,70)+'…';
  return t+(a.length>1?' (+'+(a.length-1)+')':'');
}
function acoesDaNota(){
  if(!valores) return;
  document.querySelectorAll('#tela .tabela.lped tbody tr[data-p]').forEach(function(tr){
    var n=tr.querySelector('.dh'); if(!n||tr.dataset.dif) return;
    var difs=(valores.itens[n.textContent.trim()]||{}).dif||[]; if(!difs.length) return;
    var td=tr.querySelector('td.acao'); if(!td) return;
    var onde=td.querySelector('[data-k]')||td.querySelector('.c2l')||td, lista=onde.querySelector('.acoes3');
    if(!lista){onde.innerHTML='<span class="acoes3" title=""></span>';lista=onde.firstChild}
    var primeiro=lista.firstChild;
    difs.forEach(function(x){
      var nome=x.status==='cobrar_lab'?'Cobrar o laboratório pela diferença':(x.tipo==='pv'?'Decidir diferença no pedido de venda':'Decidir diferença na nota');
      var txt=nome+' — '+motivo(x.itens);
      var s=document.createElement('span'); s.style.setProperty('--c','var(--d)');
      var b=document.createElement('b'); b.style.setProperty('--c','var(--d)'); b.textContent=txt; s.appendChild(b); lista.insertBefore(s,primeiro);
      lista.title=txt.replace(/\|/g,'/')+(lista.title?' | '+lista.title:'');
    });
    tr.dataset.dif='1';
  });
}
function filtra(){
  acoesDaNota(); larguras(); montaExtras(); montaCalculados();
  var t=document.querySelector('.tabela.lped table'); if(!t||!t.tBodies[0]) return;
  var palavras=limpo(D.estado.busca).split(' ').filter(Boolean), fc=D.estado.fc||{};
  var cols=Object.keys(fc).filter(function(k){return fc[k].length});
  var total=0, vis=0;
  // (12/12/2026) sem busca e sem filtro nenhum, todas as linhas aparecem: não é preciso ler o texto de cada célula
  var semFiltro=!palavras.length&&!cols.length&&!Object.keys(D.estado.fx||{}).length;
  [].forEach.call(t.tBodies[0].rows,function(tr){
    if(semFiltro){if(tr.classList.contains('pre-ped')||tr.dataset.p){if(tr.style.display)tr.style.display='';if(!tr.classList.contains('pre-ped')){total++;vis++}}return}
    // pré-pedido (linha clara, vem da receita): obedece à busca e aos filtros das colunas; os filtros de sócio, RT, prescritor, produto, baixas e nota não se aplicam a ele, então some
    if(tr.classList.contains('pre-ped')){var tp=textosLinha(t,tr);
      tr.style.display=(!Object.keys(D.estado.fx||{}).some(function(k){return (D.estado.fx[k]||[]).length})&&achaTexto(tp.join(' | '),D.estado.busca)&&cols.every(function(k){var f=fc[k];return tp[k]!==undefined&&categorias(t,+k,celK(t,tr,k)).some(function(c){return f.indexOf(c)>=0})}))?'':'none';return}
    if(!tr.dataset.p) return; total++;
    var txt=textosLinha(t,tr), tudo=txt.join(' | ')+' | '+(extra[tr.dataset.p]||'');
    var num=tr.querySelector('.dh'), v1=valores&&num?valores.itens[num.textContent.trim()]:null, f1=D.estado.fx||{};
    var ok=Object.keys(f1).every(function(k){var c=calculado(k,tr.dataset.p);if(c!==undefined)return !c||c.some(function(v){return f1[k].indexOf(v)>=0});return !valores||(v1&&(v1[k]||[]).some(function(v){return f1[k].indexOf(v)>=0}))})&&achaTexto(tudo,D.estado.busca)&&cols.every(function(k){if(txt[k]===undefined)return false;var f=fc[k];return categorias(t,+k,celK(t,tr,k)).some(function(c){return f.indexOf(c)>=0})});
    tr.style.display=ok?'':'none'; if(ok) vis++;
  });
  botoes(t);
  var q=document.querySelector('.tabela.lped'), a=document.getElementById('cont-filtro');
  if(!a&&q){a=document.createElement('p');a.id='cont-filtro';a.className='nota';q.parentNode.insertBefore(a,q)}
  alturaLista();
  if(a) a.textContent=(palavras.length||cols.length||Object.keys(D.estado.fx||{}).length)?'Mostrando '+vis+' de '+total+' pedidos':'';
  botaoLimpar();
}
D.datas={prepara:prepara,preparaFicha:preparaFicha,preparaInicio:preparaInicio,filtra:filtra,inicio:inicio,avisaRascunho:avisaRascunho,lista:lista,ficha:ficha,preenche:preenche};
})();
