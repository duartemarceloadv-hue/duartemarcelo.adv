/* Compras e estoque (16/12/2026) — telas do módulo. Servidor: compras-api. Regras CE01–CE42 do documento-mestre.
   Telas: compras (Início), compras-novo (pedido avulso), compras-pedidos (lista), compra/<id> (ficha), compras-aprov (aprovações),
   compras-pag (pagamentos). Mesmo visual dos Laboratórios; nada aqui mexe nas telas dos Laboratórios. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc, R=D.R, dt=D.dt;
var URL_API=D.SUPA_FILTROS.replace('filtros-api','compras-api');
function api(a,d){return D.api(a,d,URL_API)}
var est={op:null,lista:null,filtro:{etapa:'abertos',unidade_id:'',prioridade:'',busca:'',origem:''},ficha:null,aprov:null,pag:null,pagSit:'abertas',novo:null};
var ETAPA_COR={rascunho:'n',aguardando_unidade:'a',aguardando_compras:'a',recusado:'d',aguardando_aprovacao:'a',a_enviar:'i',enviado:'i',faturado:'i',recebido:'s',recebido_diferenca:'d',concluido:'s',cancelado:'n'};
var SIT_COR={cancelada:'n',quitada:'s',retida:'d',prevista:'n',risco_protesto:'d',vencida:'d',solicitada:'i',programar:'a',a_vencer:'n'};
var FORMA={pix:'PIX',boleto:'Boleto',cartao:'Cartão',transferencia:'Transferência'};
var HIST={'pedido insert':'Pedido criado','pedido update':'Pedido alterado','pedido_item insert':'Item incluído','pedido_item update':'Item conferido','pedido_item delete':'Item retirado','orcamento insert':'Orçamento registrado','orcamento update':'Orçamento escolhido','nota insert':'Nota registrada','parcela insert':'Parcela criada','parcela update':'Parcela alterada','recebimento insert':'Recebimento registrado','recebimento update':'Recebimento atualizado','recebimento_item insert':'Item recebido'};
var PRIOR={baixa:'Baixa',normal:'Normal',alta:'Alta',urgente:'Urgente'}, PRIOR_COR={baixa:'n',alta:'a',urgente:'d'};
function priorTag(p){return p.prioridade&&p.prioridade!=='normal'?' '+D.tag([PRIOR[p.prioridade],PRIOR_COR[p.prioridade]]):''}
function camposPrior(v){v=v||{};var pr=v.prioridade||'normal';return '<div class="duas">'+D.campoD('Prioridade','<select class="ent" id="pri-sel">'+Object.keys(PRIOR).map(function(k){return D.opt(k,PRIOR[k],pr)}).join('')+'</select>')+D.campoD('Precisa até','<input class="ent" type="date" id="pri-data" min="'+D.hoje()+'" value="'+esc(v.data_necessaria||'')+'">','opcional')+'</div><div id="pri-mot-cx"'+(pr==='urgente'?'':' hidden')+'>'+D.campoD('Motivo da urgência','<input class="ent" id="pri-mot" maxlength="300" value="'+esc(v.prioridade_motivo||'')+'">')+'</div>'}
function lePrior(){return {prioridade:$('#pri-sel').value,data_necessaria:$('#pri-data').value||null,prioridade_motivo:$('#pri-sel').value==='urgente'?$('#pri-mot').value:null}}
var HIST_X={'pagamento insert':'Pagamento informado'};
var PROB={faltou:'Faltou',a_mais:'Veio a mais',avariado:'Avariado',validade_curta:'Validade curta',errado:'Produto errado'};
function pode(p){var e=D.eu();return !!(e&&(e.permissoes||[]).indexOf(p)>=0)}
function tit(t,ac,linha){return D.titulo(t,ac,linha)}
function caixa(t,ac,corpo){return '<section class="sec"><div class="sh"><h2>'+esc(t)+'</h2>'+(ac?'<div class="acoes-f">'+ac+'</div>':'')+'</div><div class="cp">'+corpo+'</div></section>'}
function etapaTag(p){return D.tag([p.etapa_nome,ETAPA_COR[p.etapa]||'n'])+(p.teste?' '+D.tag(['Teste','a']):'')}
function dtd(v){return v?dt(String(v).slice(0,10)):'—'} // colunas date (enviado_em, recebido_em): só o dia, sem fuso
function dtdTz(v){if(!v)return '—';var s=String(v).trim();if(s.length>10){var d=new Date(s.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'));if(!isNaN(d))return d.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric'})}return dt(s.slice(0,10))}
function dth(v){return v?D.dtHora(v):'—'}
function ler(input){var a=input&&input.files&&input.files[0];if(!a)return Promise.resolve(null);
  if(a.size>10*1024*1024)return Promise.reject(new Error('O arquivo passa de 10 MB.'));
  return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok({nome:a.name,base64:String(r.result).replace(/^data:[^,]*,/,'')})};r.onerror=function(){no(new Error('Não consegui ler o arquivo.'))};r.readAsDataURL(a)})}
var DIV='DIV'; /* registro interno: itens sem fornecedor fixo (não aparece como fornecedor) */
async function opcoes(){if(!est.op){est.op=await api('opcoes');est.op.fornecedores=est.op.fornecedores.filter(function(f){return f.id!==DIV})}return est.op}
/* código de erro do servidor: D.api lança ErroApi, que guarda o corpo da resposta em x.corpo */
function cod(x){return x&&(x.codigo||(x.corpo&&x.corpo.codigo))}
function erroTela(x){$('#tela').innerHTML='<p class="vazio">'+esc(x.message||x)+'</p>'}

// selo "Compra bloqueada": o motivo (às vezes longo) vai para a dica do selo; o texto inteiro fica no cadastro do item (Editar)
function bloqTag(p){var o=String(p.regularizacao_obs||'').trim();return D.tag(['Compra bloqueada','d'])+(o?'<small class="fraco cp-bl">'+esc(o)+'</small>':'')}
/* na Compra do mês (usada pela unidade, também no celular) o motivo fica visível numa linha, com o texto inteiro na dica */
function bloqMot(p){var o=String(p.regularizacao_obs||'').trim();return o?'<small class="fraco cp-mot" title="'+esc(o)+'">Motivo: '+esc(o)+'</small>':''}
/* ---------- Início ---------- */
async function abrirInicio(){
  var acI=(podeLiberar()?'<button type="button" class="btn" id="cp-lib">Unidades liberadas</button>':'')+(pode('comp_pedir')||pode('comp_conferir')?'<button type="button" class="botao" data-cp-ir="compras-novo">Novo pedido</button>':'');
  $('#tela').innerHTML=tit('Compras e estoque',acI)+'<p class="vazio">Carregando…</p>';
  try{var r=await api('inicio');if(D.estado.tela!=='compras')return;
    var cards=[['Aguardando sua aprovação',r.aprovar,'--a','compras-aprov',''],['Para conferir',r.conferir,'--a','compras-pedidos','aguardando_compras'],['Solicitações novas das unidades',r.sol_novas||0,'--a','compras-pedidos','solicitacoes'],['Urgentes em andamento',r.urgentes||0,'--d','compras-pedidos','urgentes'],['Aprovados, a enviar',r.enviar,'--i','compras-pedidos','a_enviar'],
      ['Chegou? Falta conferir na unidade',r.receber,'--i','compras-pedidos','enviado'],['Transferência a caminho: confirmar a chegada',r.transferencias||0,'--i','compras-transf',''],['Recebidos com diferença',r.diferenca,'--d','compras-pedidos','recebido_diferenca'],
      ['Risco de protesto'+(r.protesto_em?' · cartório em '+dt(r.protesto_em):''),r.protesto,'--d','compras-pag','risco_protesto'],['Parcelas vencidas',r.vencidas,'--d','compras-pag','vencida'],
      ['Programar pagamento (7 dias)',r.programar,'--a','compras-pag','programar'],['Rascunhos e aguardando a unidade',r.unidade,'--n','compras-pedidos','rascunho'],
      ['Inventário '+(r.inv_mes||'')+': unidades que ainda não enviaram',r.inv_faltam||0,'--a','compras-inv','']];
    var h=tit('Compras e estoque',acI,'O que precisa de você no módulo Compras e estoque.')+D.atalhos('comp')+(cards.every(function(c){return !c[1]})?'<p class="nota">Nada pendente em Compras.</p>':'')+'<section class="grupo"><div class="cards">'+cards.map(function(c){
      // cartão zerado fica neutro (cinza): vermelho e amarelo só quando há o que fazer
      return '<button type="button" class="card'+(c[1]?'':' zero')+'" style="--c:var('+(c[1]?c[2]:'--n')+')" data-cp-card="'+c[3]+'|'+c[4]+'"><span class="ac">'+esc(c[0])+'</span><span class="nums"><span class="v">'+c[1]+'</span></span></button>'}).join('')+'</div></section>';
    $('#tela').innerHTML=h;
  }catch(x){erroTela(x)}
}

/* ---------- Novo pedido (avulso) ----------
   1) unidade e fornecedor (botões); 2) fornecedor cadastrado: lista completa dos itens dele com quantidade em cada linha
   e total na hora; itens fora da lista à parte; "Outro fornecedor / não sei": itens descritos à mão (o Compras orça). */
/* Novo pedido igual ao rascunho dos Laboratórios: "Dados do pedido" (unidade, fornecedor, observação) e "Itens"
   (produto, quantidade, preço, total, remover). Fornecedor "A definir": qualquer item do cadastro ou descrito à mão;
   o Compras orça. Itens de fornecedores diferentes viram um pedido por fornecedor ao gravar. */
function novoVazio(){return {unidade_id:'',forn:'',linhas:[{produto_id:'',descricao:'',qtd:''}],fornecedor_livre:'',obs:'',teste:false,prioridade:'normal',prioridade_motivo:'',data_necessaria:''}}
function prodsDe(f){return (est.op&&est.op.produtos||[]).filter(function(p){return p.forn===f})}
function nomeFornOp(id){if(!id||id===DIV)return 'Sem fornecedor fixo';var f=(est.op.fornecedores||[]).find(function(x){return x.id===id});return f?f.nome:id}
function prodId(id){return (est.op.produtos||[]).find(function(p){return p.id===id})||null}
var LIVRE='__livre';
// (0125) de quem se compra o item: exclusivo (já vai para o fornecedor), de costume (sugerido) ou sem fornecedor (o Compras escolhe)
function vaiPara(p){if(!p)return '<span class="nao">o Compras escolhe</span>';var nm=nomeFornOp(p.forn);return p.tipo==='exclusivo'?esc(nm):p.tipo==='costume'?esc(nm)+' <small class="fraco">(de costume)</small>':'<span class="nao">o Compras escolhe</span>'}
function opsProduto(n,sel){
  var o='<option value="">— escolha —</option>', ok=function(p){return p.regularizado||p.id===sel}, op=function(p){return '<option value="'+esc(p.id)+'"'+(p.id===sel?' selected':'')+'>'+esc(p.descricao+(p.apresentacao?' — '+p.apresentacao:'')+(p.multiplo>1?' (caixa de '+p.multiplo+')':''))+'</option>'};
  // (0125) a unidade pede itens, não fornecedor: lista única; o sistema separa por fornecedor ao enviar
  o+=(est.op.produtos||[]).filter(function(p){return ok(p)&&(!n.forn||p.tipo!=='exclusivo'||p.forn===n.forn)}).map(op).join('');
  return o+'<option value="'+LIVRE+'"'+(sel===LIVRE?' selected':'')+'>Outro item (descrever)</option>'}
function linhaCn(n,l,i){
  var p=l.produto_id&&l.produto_id!==LIVRE?prodId(l.produto_id):null, q=Number(nBR(l.qtd)), tot=p&&p.preco!=null&&q>0?p.preco*q:null;
  return '<tr data-cn-l="'+i+'"><td class="c1">'+(p?'<span class="cn-nome">'+esc(p.descricao)+'</span>'+(p.apresentacao||p.multiplo>1?' <small class="fraco">'+esc([p.apresentacao,p.multiplo>1?'caixa de '+p.multiplo:''].filter(Boolean).join(' · '))+'</small>':'')+'<input type="hidden" class="cn-prod" value="'+esc(p.id)+'">'
      :'<select class="ent cn-prod" aria-label="Produto da linha '+(i+1)+'">'+opsProduto(n,l.produto_id)+'</select>')+
    (l.produto_id===LIVRE?'<input class="ent cn-desc" maxlength="300" placeholder="Descreva o item (ex.: computador, capacete de LED)" value="'+esc(l.descricao||'')+'" aria-label="Descrição da linha '+(i+1)+'">':'')+'</td>'+
    '<td class="cl nq"><span class="rot-m">Quantidade </span><input class="ent num cn-qtd" inputmode="decimal" value="'+esc(l.qtd===''?'':String(l.qtd).replace('.',','))+'" aria-label="Quantidade da linha '+(i+1)+'"></td>'+
    '<td class="cl"><span class="rot-m">Vai para </span>'+(n.id?esc(nomeFornOp(n.forn)||'—'):(l.produto_id===LIVRE?vaiPara(null):p?vaiPara(p):'—'))+'</td>'+
    '<td class="cl r num"><span class="rot-m">Preço </span>'+(l.produto_id===LIVRE?'<span class="nao">a orçar</span>':p?(p.preco==null?'<span class="nao">a orçar</span>':R(p.preco)):'—')+'</td>'+
    '<td class="c2 r num cn-tot">'+(tot==null?'—':R(tot))+'</td>'+
    '<td class="cl r"><button type="button" class="link perigo" data-cn-rem="'+i+'">remover</button></td></tr>'}
function totalCn(){var n=est.novo;return n.linhas.reduce(function(t,l){var p=l.produto_id&&l.produto_id!==LIVRE?prodId(l.produto_id):null,q=Number(nBR(l.qtd));return t+(p&&p.preco!=null&&q>0?p.preco*q:0)},0)}
function pintaNovo(){
  var op=est.op, n=est.novo, eu=D.eu()||{};
  var admin=(eu.papeis||[eu.papel]).some(function(p){return p==='operacoes'||p==='admin'})||pode('comp_conferir');
  var h='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="compras-pedidos">Pedidos de compra</button><span aria-hidden="true">›</span><span>'+(n.id?'Editar pedido':'Novo pedido')+'</span></nav>'+
    D.titulo(n.id?'Editar pedido':'Novo pedido','','O pedido vai para o Compras, que confere, escolhe onde comprar o que não tem fornecedor e aprova.');
  h+='<section class="sec"><div class="sh"><h2>Dados do pedido</h2></div><div class="cp">'+
    '<div class="duas">'+D.campoD('Unidade','<select class="ent" id="cn-un"'+(n.id?' disabled':'')+'>'+D.opt('','— escolha —',n.unidade_id)+op.unidades.map(function(u){return D.opt(u.id,u.nome,n.unidade_id)}).join('')+'</select>')+
    (n.id?D.campoD('Fornecedor','<input class="ent" disabled value="'+esc(nomeFornOp(n.forn)||'A definir')+'">'):'<p class="nota" style="align-self:end">A unidade pede os itens. O sistema separa sozinho: item exclusivo já vai para o fornecedor dele; de costume, para o de costume; sem fornecedor, o Compras escolhe onde comprar.</p>')+'</div>'+
    camposPrior(n)+
    D.campoD('Observação','<textarea class="ent" id="cn-obs" maxlength="1000">'+esc(n.obs||'')+'</textarea>','opcional')+
    (admin&&!n.id?'<label class="campo chk"><input type="checkbox" id="cn-teste"'+(n.teste?' checked':'')+'> Pedido de teste (número PCT, não vale como compra)</label>':'')+'</div></section>';
  var fixa=false; if(fixa) n.linhas=n.linhas.filter(function(l){return l.produto_id&&l.produto_id!==LIVRE});
  var nprod=n.linhas.filter(function(l){return l.produto_id&&Number(nBR(l.qtd))>0}).length;
  h+='<section class="sec"><div class="sh"><h2>Itens</h2><span class="q" id="cn-n">'+D.plural(nprod,'produto com quantidade','produtos com quantidade')+'</span>'+(fixa?'':'<button type="button" class="botao mini sec" id="cn-mais">Incluir produto</button>')+'</div>'+
    '<div class="tabela cartoes"><table class="np-t"><thead><tr><th class="w-pr">Produto</th><th class="r w-q">Quantidade</th><th>Vai para</th><th class="r w-v">Preço (tabela de hoje)</th><th class="r w-v">Total</th><th class="w-x"></th></tr></thead><tbody>'+
    (n.linhas.length?n.linhas.map(function(l,i){return linhaCn(n,l,i)}).join(''):'<tr><td colspan="6" class="vazio">Nenhum produto. Use “Incluir produto”.</td></tr>')+'</tbody>'+
    '<tfoot><tr><td class="c1" colspan="4">Produtos</td><td class="c2 r num" id="cn-total">'+R(totalCn())+'</td><td></td></tr></tfoot></table></div>'+
    '<div class="cp"><div id="cn-erro"></div><div class="acoes-f"><button type="button" class="botao sec" id="cn-rasc">Salvar rascunho</button><button type="button" class="botao" id="cn-env">Enviar ao Compras</button></div></div></section>';
  var y=window.scrollY; $('#tela').innerHTML=h; window.scrollTo(0,y);
}
/* separação ao gravar: um pedido por fornecedor; itens sem fornecedor fixo e descritos à mão num pedido "a definir" */
function separa(){
  var n=est.novo, g={}, ordem=[];
  n.linhas.forEach(function(l){var q=Number(nBR(l.qtd));if(!l.produto_id||!(q>0))return;
    var p=l.produto_id===LIVRE?null:prodId(l.produto_id); if(!p&&!String(l.descricao||'').trim())return;
    var k=n.forn||(p&&p.forn!==DIV?p.forn:''); if(!g[k]){g[k]={forn:k,itens:[]};ordem.push(k)} g[k].itens.push(p?{p:p,q:q}:{livre:{descricao:l.descricao,qtd:l.qtd}})});
  return ordem.sort(function(a,b){return (a===''?1:0)-(b===''?1:0)}).map(function(k){return g[k]})}
function colheNovo(){
  var n=est.novo, g=function(s){return $(s)};
  if(g('#cn-un'))n.unidade_id=g('#cn-un').value; if(g('#cn-livre'))n.fornecedor_livre=g('#cn-livre').value; if(g('#cn-obs'))n.obs=g('#cn-obs').value; if(g('#pri-sel'))Object.assign(n,lePrior()); n.teste=!!(g('#cn-teste')&&g('#cn-teste').checked);
  document.querySelectorAll('tr[data-cn-l]').forEach(function(tr){var l=n.linhas[+tr.dataset.cnL];l.produto_id=tr.querySelector('.cn-prod').value;var d=tr.querySelector('.cn-desc');l.descricao=d?d.value:'';l.qtd=tr.querySelector('.cn-qtd').value});
}
function recalcNovo(tr){colheNovo();var n=est.novo,l=n.linhas[+tr.dataset.cnL],p=l.produto_id&&l.produto_id!==LIVRE?prodId(l.produto_id):null,q=Number(nBR(l.qtd));tr.querySelector('.cn-tot').textContent=p&&p.preco!=null&&q>0?R(p.preco*q):'—';var t=$('#cn-total');if(t)t.textContent=R(totalCn());var c=$('#cn-n');if(c)c.textContent=D.plural(n.linhas.filter(function(x){return x.produto_id&&Number(nBR(x.qtd))>0}).length,'produto com quantidade','produtos com quantidade')}
async function abrirNovo(){
  $('#tela').innerHTML=tit('Novo pedido')+'<p class="vazio">Carregando…</p>';
  try{await opcoes();if(D.estado.tela!=='compras-novo')return;est.novo=novoVazio();est.novo.unidade_id=D.estado.unidade||'';if(est.op.unidades.length===1)est.novo.unidade_id=est.op.unidades[0].id;pintaNovo()}catch(x){erroTela(x)}
}
async function salvaNovo(enviar){
  colheNovo(); var n=est.novo, e=$('#cn-erro'), erro=function(t){e.innerHTML='<div class="erro">'+esc(t)+'</div>'};
  if(!n.unidade_id) return erro('Escolha a unidade.');
  if(n.prioridade==='urgente'&&String(n.prioridade_motivo||'').trim().length<5) return erro('Pedido urgente: escreva o motivo da urgência.');
  var gs=separa(); if(!gs.length) return erro('Informe a quantidade de pelo menos um item.');
  for(var g of gs) for(var it of g.itens){if(it.livre)continue;var p=it.p,q=it.q;
    if(!(q>0))return erro(p.descricao+': quantidade inválida.');
    if(p.multiplo>1&&q%p.multiplo)return erro(p.descricao+': vem em caixa de '+p.multiplo+'; a quantidade tem de ser múltiplo de '+p.multiplo+'.');
    if(p.minimo&&q<p.minimo)return erro(p.descricao+': o mínimo é '+p.minimo+'.')}
  if(n.id&&gs.length>1) return erro('Na edição, o pedido continua com um fornecedor só. Para outro fornecedor, faça um pedido novo.');
  /* (C4) grupo de loja ou marketplace sem cadastro com item exclusivo: pede a justificativa antes de gravar qualquer grupo */
  if(!n.justificativa&&gs.some(function(g3){return g3.forn===DIV&&g3.itens.some(function(it){return it.p&&it.p.tipo==='exclusivo'&&it.p.forn!==DIV})})){
    var j0=await new Promise(function(ok){D.pedeJust('Compra fora do cadastro',esc(ROT_EXCL),'','Continuar',function(j){D.fecharDlg();ok(j)})});if(!(j0&&j0.trim().length>=5))return erro('Item exclusivo de um fornecedor comprado em loja ou marketplace sem cadastro: escreva o motivo (pelo menos 5 letras).');n.justificativa=j0.trim()}
  var bts=document.querySelectorAll('#cn-rasc,#cn-env'); bts.forEach(function(b){b.disabled=true});
  var feitos=[];
  try{for(var g2 of gs){
      var itens=g2.itens.map(function(it){return it.livre?{produto_id:null,descricao:it.livre.descricao,qtd:nBR(it.livre.qtd)}:{produto_id:it.p.id,qtd:it.q}});
      var r=await api('salvar',{id:n.id||null,unidade_id:n.unidade_id,fornecedor_id:g2.forn||null,fornecedor_livre:g2.forn?null:n.fornecedor_livre,obs:n.obs,teste:n.teste,enviar:enviar,itens:itens,justificativa:n.justificativa||null,prioridade:n.prioridade,prioridade_motivo:n.prioridade_motivo||null,data_necessaria:n.data_necessaria||null});
      feitos.push(r)}
    est.lista=null; est.novo=null;
    if(feitos.length===1){D.avisar(feitos[0].mensagem);abrirFicha(feitos[0].id)}
    else{D.avisar(feitos.length+' pedidos '+(enviar?'enviados ao Compras':'salvos como rascunho')+': '+feitos.map(function(x){return x.num}).join(', ')+'.');est.filtro.etapa='abertos';D.ir('compras-pedidos')}
  }catch(x){bts.forEach(function(b){b.disabled=false});
    if(cod(x)==='exclusivo_div'&&!feitos.length&&!n.justificativa){D.pedeJust('Justificativa',esc(x.message),'','Continuar',function(j){D.fecharDlg();n.justificativa=j;return salvaNovo(enviar)});return}
    erro((feitos.length?'Foram gravados '+feitos.map(function(f){return f.num}).join(', ')+'; o restante deu erro: ':'')+x.message)}
}

/* data em que a unidade precisa: vermelho quando passou e ainda não chegou */
function precisa(p){if(!p.data_necessaria)return '—';var t=dt(p.data_necessaria),ab=['cancelado','recusado','recebido','recebido_diferenca','concluido'].indexOf(p.etapa)<0;return ab&&p.data_necessaria<D.hoje()?'<span class="vermelho">'+t+'</span>':t}
/* ---------- Lista de pedidos ---------- */
var ETAPAS=[['abertos','Em aberto'],['','Todos'],['rascunho','Rascunho'],['aguardando_unidade','Aguardando a unidade'],['aguardando_compras','Aguardando o Compras'],['aguardando_aprovacao','Aguardando aprovação'],['recusado','Recusado'],['a_enviar','Aprovado, a enviar'],['enviado','Enviado ao fornecedor'],['faturado','Faturado'],['recebido_diferenca','Recebido com diferença'],['recebido','Recebido'],['concluido','Concluído'],['cancelado','Cancelado']];
function pintaLista(){
  var f=est.filtro, op=est.op;
  var h=tit('Pedidos de compra',pode('comp_pedir')||pode('comp_conferir')?'<button type="button" class="botao" data-cp-ir="compras-novo">Novo pedido</button>':'');
  h+='<div class="filtros">'+D.campo('Etapa','<select class="sel" id="cpl-etapa">'+ETAPAS.map(function(e){return D.opt(e[0],e[1],f.etapa)}).join('')+'</select>')+
    D.campo('Unidade','<select class="sel" id="cpl-un">'+D.opt('','Todas',f.unidade_id)+(op?op.unidades:[]).map(function(u){return D.opt(u.id,u.nome,f.unidade_id)}).join('')+'</select>')+
    D.campo('Prioridade','<select class="sel" id="cpl-pri">'+D.opt('','Todas',f.prioridade)+Object.keys(PRIOR).map(function(k){return D.opt(k,PRIOR[k],f.prioridade)}).join('')+'</select>')+
    D.campo('Buscar','<input class="busca" id="cpl-busca" value="'+esc(f.busca)+'" placeholder="Número, unidade ou item">','c-busca')+
    (est.lista?'<span class="contagem">'+D.plural(est.lista.length,'pedido','pedidos')+'</span>':'')+'</div>';
  if(!est.lista) return h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';
  if(!est.lista.length) return h+'<div class="tabela"><div class="vazio">Nenhum pedido com esses filtros. '+(pode('comp_pedir')?'<button type="button" class="btn" data-cp-ir="compras-novo">Fazer um pedido</button>':'')+'</div></div>';
  h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Pedido</th><th>Unidade</th><th>Fornecedor</th><th>Etapa</th><th class="r">Valor</th><th>Pedido em</th><th>Precisa até</th><th>Enviado em</th><th>Recebido em</th></tr></thead><tbody>';
  est.lista.forEach(function(p){h+='<tr class="lp" data-cp-ped="'+esc(p.id)+'" tabindex="0"><td class="c1"><b>'+esc(p.num)+'</b>'+(p.origem==='compra_mes'?' <span class="fraco">compra do mês</span>':p.origem==='solicitacao'?' <span class="fraco">solicitação da unidade</span>':'')+'</td><td class="cl">'+esc(p.unidade)+'</td><td class="cl">'+esc(p.fornecedor||'A definir')+'</td><td class="cl">'+etapaTag(p)+priorTag(p)+'</td><td class="cl r num"><span class="rot-m">Valor </span>'+R(p.valor)+'</td><td class="cl num"><span class="rot-m">Pedido em </span>'+dtdTz(p.pedido_em)+'</td><td class="cl num'+(p.data_necessaria?'':' vz')+'"><span class="rot-m">Precisa até </span>'+precisa(p)+'</td><td class="cl num'+(p.enviado_em?'':' vz')+'"><span class="rot-m">Enviado em </span>'+dtd(p.enviado_em)+'</td><td class="cl num'+(p.recebido_em?'':' vz')+'"><span class="rot-m">Recebido em </span>'+dtd(p.recebido_em)+'</td></tr>'});
  return h+'</tbody></table></div>';
}
async function abrirLista(){
  $('#tela').innerHTML=pintaLista();
  try{await opcoes();var r=await api('pedidos',{etapa:est.filtro.etapa,unidade_id:est.filtro.unidade_id||null,prioridade:est.filtro.prioridade||null,origem:est.filtro.origem||null,busca:est.filtro.busca||null});if(D.estado.tela!=='compras-pedidos')return;est.lista=r.itens;$('#tela').innerHTML=pintaLista()}catch(x){erroTela(x)}
}

/* ---------- Ficha do pedido ---------- */
function linhaTempo(p){
  var e=[['Pedido',p.pedido_em,p.pedido_por],['Enviado ao Compras'+(p.origem==='compra_mes'||p.origem==='solicitacao'?' (confirmado pela unidade)':''),p.confirmado_unidade_em,p.confirmado_unidade_por],['Conferido pelo Compras',p.conferido_em,p.conferido_por]];
  if(p.recusado_em) e.push(['Recusado: '+(p.recusado_motivo||''),p.recusado_em,p.recusado_por]);
  e.push([p.aprovado_como==='compras'?'Autorizado pelo Compras: '+(p.aprovacao_justificativa||''):(p.aprovado_como==='diretor'?'Aprovado pelo Diretor':(p.aprovado_como==='operacoes'?'Aprovado por Operações':(p.aprovado_como==='socio'?'Aprovado pelo sócio':(p.aprovado_como==='direto'?'Aprovado pelo Compras na conferência':'Aprovação do Compras')))),p.aprovado_em,p.aprovado_por]);
  e.push(['Enviado ao fornecedor'+(p.num_fornecedor?' (nº '+p.num_fornecedor+')':''),p.enviado_em,p.enviado_por,1]);
  e.push(['Recebido na unidade',p.recebido_em,null,1]);
  if(p.cancelado_em) e.push(['Cancelado: '+(p.cancelado_motivo||''),p.cancelado_em,null]);
  var prox=e.findIndex(function(x){return !x[1]});
  return '<ul class="cp-tl">'+e.map(function(x,k){var cls=x[1]?'ok':(k===prox&&!p.cancelado_em?'ag':'');
    return '<li class="'+cls+'"><i></i><div>'+esc(x[0])+'<br><small>'+(x[1]?(x[3]?dtd(x[1]):dth(x[1]))+(x[2]?' · '+esc(x[2]):''):(k===prox&&!p.cancelado_em?(p.etapa==='aguardando_aprovacao'?'aguardando '+(p.aprovador==='diretor'?'o Diretor':'o sócio'):'próximo passo'):'—'))+'</small></div></li>'}).join('')+'</ul>';
}
/* (C2) orçamento escolhido na aprovação; aviso (sem bloquear) quando a soma dos itens não bate com ele */
function orcLinha(x){if(!x||x.orcamento_valor==null)return '';return '<p class="nota">Orçamento escolhido'+(x.orcamento_fornecedor?' ('+esc(x.orcamento_fornecedor)+')':'')+': <b>'+R(x.orcamento_valor)+'</b>.'+(x.aviso_orcamento?' <span class="vermelho">'+esc(x.aviso_orcamento)+'</span>':'')+'</p>'}
/* (C4) item exclusivo comprado em loja ou marketplace sem cadastro: só com justificativa */
function exclusivos(ids){var l=(est.op&&est.op.produtos)||[];return ids.some(function(pid){var pr=l.find(function(x){return x.id===pid});return !!(pr&&pr.tipo==='exclusivo')})}
function itensAtivos(f){return f.itens.filter(function(i){return i.produto_id&&(i.qtd_conferida!=null?i.qtd_conferida:i.qtd)>0}).map(function(i){return i.produto_id})}
function caixaJust(id,rotulo,mostrar){return '<div id="'+id+'-cx" data-just-cx'+(mostrar?'':' hidden')+'>'+D.campoD(rotulo,'<textarea class="ent" id="'+id+'" maxlength="500"></textarea>')+'</div>'}
var ROT_EXCL='Justificativa (item exclusivo de um fornecedor comprado em loja ou marketplace sem cadastro)';
/* (lote 4) quem aprova sem ser sócio da unidade nem Diretor aprova no lugar, como Compras: com justificativa */
function justAprov(x,como){return caixaJust('dec-just','Justificativa (você aprova no lugar '+(x.aprovador==='diretor'?'do Diretor':'do sócio')+'; fica registrada como autorização do Compras)',como==='compras')}
function justVis(f,id){var cx=f.querySelector('#'+id+'-cx');return cx&&!cx.hidden?f.querySelector('#'+id).value:null}
function pintaFicha(){
  var f=est.ficha, p=f.pedido, pd=f.pode;
  var ac=[];
  if(pd.editar&&p.etapa==='rascunho') ac.push('<button type="button" class="botao" data-cp-a="enviar_compras">Enviar ao Compras</button>');
  if(pd.conferir) ac.push('<button type="button" class="botao" data-cp-a="conferir">Conferir</button>');
  if(pd.conferir&&f.itens.length>1) ac.push('<button type="button" class="btn" data-cp-a="separar">Separar itens (comprar em outro lugar)</button>');
  if(pd.aprovar) ac.push('<button type="button" class="botao" data-cp-a="aprovar">Aprovar</button><button type="button" class="btn" data-cp-a="recusar">Recusar</button>');
  if(pd.autorizar) ac.push('<button type="button" class="btn" data-cp-a="autorizar">Autorizar no lugar '+(p.aprovador==='diretor'?'do Diretor':'do sócio')+'</button>');
  if(p.etapa==='recusado'&&pd.orcar) ac.push('<button type="button" class="btn" data-cp-a="reabrir">Reabrir para conferência</button>');
  if(pd.enviar) ac.push('<button type="button" class="botao" data-cp-a="enviar">Marcar enviado ao fornecedor</button>');
  if(pd.receber) ac.push('<button type="button" class="botao" data-cp-a="receber">Conferir o que chegou</button>');
  if(pd.estornar) ac.push('<button type="button" class="btn" data-cp-a="estornar">Estornar recebimento</button>');
  if(p.etapa==='recebido_diferenca'&&pode('comp_conferir')) ac.push('<button type="button" class="btn" data-cp-a="liberar">Diferença resolvida</button>');
  if(['a_enviar','enviado','faturado','recebido','recebido_diferenca','concluido'].indexOf(p.etapa)>=0) ac.push('<button type="button" class="btn" data-cp-a="pdf">PDF do pedido</button>');
  if(pd.cancelar) ac.push('<button type="button" class="btn" data-cp-a="cancelar">Cancelar pedido</button>');
  var h=tit('Pedido '+p.num,'',etapaTag(p)+priorTag(p)+' · '+esc(p.unidade)+' · '+esc(p.fornecedor||'Fornecedor a definir')+(p.data_necessaria?' · precisa até '+precisa(p):''))+(ac.length?'<div class="acoes-f cp-acoes">'+ac.join('')+'</div>':'');
  var itens='<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Item</th><th class="r">Pedido</th><th class="r">Conferido</th><th class="r">Preço</th><th class="r">Total</th></tr></thead><tbody>'+f.itens.map(function(i){var q=i.qtd_conferida!=null?i.qtd_conferida:i.qtd;
      return '<tr><td>'+esc(i.descricao)+(i.livre?' <span class="fraco">(descrito à mão)</span>':'')+(i.fica_estoque?' <span class="fraco">· estoque</span>':'')+'</td><td class="r num">'+(i.qtd_conferida!=null&&i.qtd_conferida!==i.qtd?'<s>'+i.qtd+'</s>':i.qtd)+'</td><td class="r num">'+(i.qtd_conferida!=null?i.qtd_conferida:'—')+(i.ajuste_motivo?'<small class="fraco cp-bl">'+esc(i.ajuste_motivo)+'</small>':'')+'</td><td class="r num">'+(i.preco_unit!=null?R(i.preco_unit):'—')+'</td><td class="r num">'+(i.preco_unit!=null?R(i.preco_unit*q):'—')+'</td></tr>'}).join('')+
    '</tbody></table></div><dl class="kv kv3">'+D.kvi('Valor do pedido',R(p.valor),'valor')+D.kvi('Pedido por',esc(p.pedido_por||'—'))+D.kvi('Prioridade',esc(PRIOR[p.prioridade]||'Normal')+(p.prioridade_motivo?': '+esc(p.prioridade_motivo):''))+D.kvi('Precisa até',precisa(p))+D.kvi('Observação',esc(p.obs||'—'))+'</dl>'+(p.orcamento_difere?orcLinha(p):'');
  var cond=p.condicao?'<dl class="kv">'+D.kvi('Forma',FORMA[p.condicao.forma]||'—')+D.kvi('Entrada',(p.condicao.entrada_pct||0)+'%')+D.kvi('Parcelas',String(p.condicao.parcelas||1))+D.kvi('Quem paga',p.condicao.pagador==='socio'?'Sócio (cartão)':'Financeiro')+D.kvi('Favorecido',esc(p.condicao.favorecido||'Empresa que emite a nota'))+D.kvi('Vencimentos',(p.condicao.vencimentos||[]).map(dt).join(', ')||'pela nota')+'</dl>':'<p class="nota">Preenchida pelo Compras neste pedido. Começa em branco; o pedido não é enviado sem ela.</p>';
  var orc=f.orcamentos.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Fornecedor</th><th class="r">Valor</th><th>Prazo</th><th>Arquivo</th><th></th></tr></thead><tbody>'+f.orcamentos.map(function(o){
      return '<tr><td>'+esc(o.fornecedor)+'</td><td class="r num">'+R(o.valor)+'</td><td>'+(o.prazo_dias?o.prazo_dias+' dias':'—')+'</td><td>'+(o.arquivo_id?'<button type="button" class="btn sm" data-cp-arq="'+o.arquivo_id+'">Ver</button>':'—')+'</td><td>'+(o.escolhido?D.tag(['Escolhido','s'])+(o.justificativa?' <small class="fraco">'+esc(o.justificativa)+'</small>':''):(pd.orcar?'<button type="button" class="btn sm" data-cp-esc="'+o.id+'">Escolher</button>':''))+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="nota">Nenhum orçamento.</p>';
  var notas=f.notas.length?f.notas.map(function(n){return '<p>NF '+esc(n.numero)+(n.emissao?' · emitida em '+dt(n.emissao):'')+(n.total!=null?' · '+R(n.total):'')+' '+(n.arquivo_id?'<button type="button" class="btn sm" data-cp-arq="'+n.arquivo_id+'">PDF</button> ':'')+(n.xml_arquivo_id?'<button type="button" class="btn sm" data-cp-arq="'+n.xml_arquivo_id+'">XML</button>':'')+'</p>'}).join(''):'<p class="nota">Nenhuma nota registrada.</p>';
  var rec=f.recebimentos.length?f.recebimentos.map(function(r){return '<p>'+dt(r.em)+' · '+esc(r.por||'')+' · '+(r.estornado_em?D.tag(['Estornado','n'])+' <small class="fraco">por '+esc(r.estornado_por||'')+' em '+dth(r.estornado_em)+': '+esc(r.estornado_motivo||'')+'</small>':r.tudo_certo?D.tag(['Tudo certo','s']):D.tag(['Com diferença','d']))+(r.obs?' <small class="fraco">'+esc(r.obs)+'</small>':'')+'</p>'+((r.itens||[]).filter(function(i){return i.problema||i.lote||i.lote_nao_veio}).map(function(i){
      return '<p class="nota">'+esc(i.item)+': '+(i.problema?PROB[i.problema]+' ('+i.qtd+')':'')+(i.lote?' lote '+esc(i.lote):'')+(i.validade?' validade '+dt(i.validade):'')+(i.lote_nao_veio?' lote não veio na caixa':'')+(i.foto?' <button type="button" class="btn sm" data-cp-arq="'+i.foto+'">Foto</button>':'')+'</p>'}).join(''))}).join(''):'<p class="nota">Ainda não chegou.</p>';
  var parc=f.parcelas.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Parcela</th><th>Vencimento</th><th class="r">Valor</th><th>Forma</th><th>Quem paga</th><th>Situação</th><th></th></tr></thead><tbody>'+f.parcelas.map(function(x){
      return '<tr><td>'+(x.tipo==='entrada'?'Entrada':x.tipo==='saldo'?'Saldo':x.n+'/'+x.de)+'</td><td class="num">'+(x.vencimento?dt(x.vencimento):'após o recebimento')+'</td><td class="r num">'+R(x.valor)+'</td><td>'+esc(FORMA[x.forma]||'—')+'</td><td>'+(x.pagador==='socio'?'Sócio':'Financeiro')+'</td><td>'+D.tag([({cancelada:'Cancelada',quitada:'Quitada',retida:'Retida',prevista:'A vencer após o recebimento',risco_protesto:'Risco de protesto'+(x.protesto_em?': cartório em '+dt(x.protesto_em):''),vencida:'Vencida',solicitada:'Solicitada',programar:'Programar',a_vencer:'A vencer'})[x.situacao]||x.situacao,SIT_COR[x.situacao]||'n'])+
        ((x.pagamentos||[]).map(function(g){return '<br><small>pago em '+dt(String(g.pago_em).slice(0,10))+' '+R(Number(g.valor))+' '+(g.arquivo_id?'<button type="button" class="btn sm" data-cp-arq="'+g.arquivo_id+'">Comprovante</button>':'')+'</small>'}).join(''))+'</td><td>'+(pd.pagar&&['quitada','cancelada','retida','prevista'].indexOf(x.situacao)<0?'<button type="button" class="btn sm" data-cp-pagar="'+x.id+'">Informar pagamento</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="nota">As parcelas nascem quando o pedido é enviado ao fornecedor.</p>';
  h+='<div class="cp-duo"><div>'+caixa('Pedido',pd.editar?'<button type="button" class="btn" data-cp-a="editar">Editar</button>':pd.prioridade?'<button type="button" class="btn" data-cp-a="prioridade">Mudar prioridade</button>':'',itens)+
     caixa('Orçamentos',pd.orcar?'<button type="button" class="btn" data-cp-a="orcamento">Registrar orçamento</button>':'',orc)+
     caixa('Condição de pagamento',pd.condicao?'<button type="button" class="btn" data-cp-a="condicao">'+(p.condicao?'Alterar':'Preencher')+'</button>':'',cond)+'</div>'+
     '<div>'+caixa('Andamento','',linhaTempo(p))+caixa('Nota fiscal',pd.nota?'<button type="button" class="btn" data-cp-a="nota">Registrar nota</button>':'',notas)+caixa('Recebimento','',rec)+'</div></div>'+
     caixa('Pagamento',pd.dados_pagamento?'<button type="button" class="btn" data-cp-dp="'+p.id+'">Dados para pagar</button>':'',parc)+
     caixa('Histórico','','<div class="tabela sem-borda"><table data-funil="nao"><tbody>'+f.hist.map(function(e){return '<tr><td class="num">'+dth(e.em)+'</td><td>'+esc(HIST[e.tabela+' '+e.acao]||HIST_X[e.tabela+' '+e.acao]||(e.tabela+' '+e.acao))+'</td><td>'+esc(e.por||'')+'</td><td>'+esc(e.justificativa||'')+'</td></tr>'}).join('')+'</tbody></table></div>');
  $('#tela').innerHTML=h;
}
async function abrirFicha(id,semNav){
  D.estado.tela='compra'; D.estado.menu='compras-pedidos'; if(!semNav)D.navega('#compra/'+id); D.marcaMenu();
  if(!est.ficha||est.ficha.pedido.id!==id) $('#tela').innerHTML=tit('Pedido')+'<p class="vazio">Carregando…</p>';
  try{var fx=await api('pedido',{id:id});if(D.estado.tela!=='compra')return;est.ficha=fx;pintaFicha()}catch(x){erroTela(x)}
}
function recarrega(){est.lista=null;est.aprov=null;est.pag=null;if(est.ficha&&D.estado.tela==='compra')abrirFicha(est.ficha.pedido.id,true);else D.ir(D.estado.tela,true)}

/* ---------- PDF do pedido (enviado por fora ao fornecedor) ---------- */
function pdfPedido(){
  var f=est.ficha,p=f.pedido,w=window.open('','_blank');if(!w){D.avisar('Libere a abertura de janelas para gerar o PDF.');return}
  w.document.write('<!doctype html><meta charset="utf-8"><title>'+esc(p.num)+'</title><style>body{font:13px Arial,sans-serif;margin:32px;color:#111}h1{font-size:20px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:16px 0}td,th{border:1px solid #999;padding:6px 8px;text-align:left}td.r{text-align:right}</style>'+
    '<h1>Pedido de compra '+esc(p.num)+'</h1><p>Dr. Hair · Unidade '+esc(p.unidade)+'<br>Fornecedor: '+esc(p.fornecedor||'')+'<br>Data: '+dtd(p.enviado_em||D.hoje())+'</p>'+
    '<table><tr><th>Item</th><th>Quantidade</th></tr>'+f.itens.map(function(i){return '<tr><td>'+esc(i.descricao)+'</td><td class="r">'+(i.qtd_conferida!=null?i.qtd_conferida:i.qtd)+'</td></tr>'}).join('')+'</table>'+
    '<p>Por favor, informe o número deste pedido ('+esc(p.num)+') na nota fiscal, emitida no CNPJ da unidade, com o lote e a validade de cada item.</p>'+
    (p.condicao?'<p>Condição de pagamento: '+esc(FORMA[p.condicao.forma]||'')+(p.condicao.entrada_pct?', entrada de '+p.condicao.entrada_pct+'%':'')+(p.condicao.parcelas>1?', '+p.condicao.parcelas+' parcelas':'')+'.</p>':'')+'');
  D.imprimir(w);
}

/* ---------- diálogos ---------- */
function dlg(t,id,corpo,btn,extra){D.abrirDlg(t,'<form id="'+id+'" novalidate'+(extra||'')+'><div class="dlg-corpo">'+corpo+D.rodapeDlg(btn))}
function acao(a){
  var f=est.ficha,p=f&&f.pedido;
  if(a==='enviar_compras'){envia('salvar',{id:p.id,fornecedor_id:p.fornecedor_id,fornecedor_livre:p.fornecedor_livre,obs:p.obs,enviar:true,itens:f.itens.map(function(i){return {produto_id:i.produto_id,descricao:i.produto_id?null:i.descricao,qtd:i.qtd,preco_unit:i.preco_unit}})},true);return}
  if(a==='editar'){var nv=novoVazio();nv.id=p.id;nv.unidade_id=p.unidade_id;nv.forn=p.fornecedor_id||'';nv.fornecedor_livre=p.fornecedor_livre||'';nv.obs=p.obs||'';nv.prioridade=p.prioridade;nv.prioridade_motivo=p.prioridade_motivo||'';nv.data_necessaria=p.data_necessaria||'';nv.linhas=f.itens.map(function(i){return {produto_id:i.produto_id||LIVRE,descricao:i.produto_id?'':i.descricao,qtd:String(i.qtd)}});est.novo=nv;opcoes().then(function(){D.estado.tela='compras-novo';pintaNovo()});return}
  if(a==='pdf'){pdfPedido();return}
  if(a==='separar'){opcoes().then(function(op){dlg('Separar itens do pedido '+p.num,'f-cp-div','<p class="nota">Os itens marcados viram uma compra separada, da mesma unidade, já com o lugar de onde vêm. Cada compra tem o seu pagamento e a sua nota.</p>'+
    f.itens.map(function(i){return '<label class="campo chk"><input type="checkbox" data-div="'+i.id+'"> '+esc(i.descricao)+' ('+(i.qtd_conferida!=null?i.qtd_conferida:i.qtd)+')</label>'}).join('')+
    D.campoD('Onde comprar os itens marcados','<select class="ent" id="dv-forn">'+D.opt('','— a definir (orçamento) —','')+op.fornecedores.map(function(x){return D.opt(x.id,x.nome,'')}).join('')+D.opt(DIV,'Loja ou marketplace (não cadastrado)','')+'</select>')+
    D.campoD('Nome da loja (quando é loja ou marketplace)','<input class="ent" id="dv-livre" maxlength="200" placeholder="Ex.: Mercado Livre — nome da loja">')+caixaJust('dv-just',ROT_EXCL,false),'Separar')});return}
  if(a==='conferir'){opcoes().then(function(op){dlg('Conferir pedido '+p.num,'f-cp-conf',
    D.campoD('Onde comprar','<select class="ent" id="cf-forn">'+D.opt('','— a definir (orçamento) —',p.fornecedor_id)+op.fornecedores.map(function(x){return D.opt(x.id,x.nome,p.fornecedor_id)}).join('')+D.opt(DIV,'Loja ou marketplace (não cadastrado)',p.fornecedor_id)+'</select>')+
    D.campoD('Nome da loja (quando é loja ou marketplace)','<input class="ent" id="cf-livre" maxlength="200" placeholder="Ex.: Mercado Livre — nome da loja" value="'+esc(p.fornecedor_livre||'')+'">')+
    (f.itens.length>1?'<p class="nota">Itens comprados em lugares diferentes: use “Separar itens” na ficha antes de conferir.</p>':'')+
    f.itens.map(function(i){return '<fieldset class="cp-fs" data-cf="'+i.id+'"><legend>'+esc(i.descricao)+' (pedido: '+i.qtd+')</legend><div class="kv kv3">'+D.campoD('Quantidade conferida','<input class="ent" data-cf-q value="'+esc(i.qtd_conferida!=null?i.qtd_conferida:i.qtd)+'" inputmode="decimal">')+D.campoD('Preço unitário (R$)','<input class="ent" data-cf-p value="'+(i.preco_unit!=null?String(i.preco_unit).replace('.',','):'')+'" inputmode="decimal">')+D.campoD('Motivo se mudar a quantidade','<input class="ent" data-cf-m maxlength="300" value="'+esc(i.ajuste_motivo||'')+'">')+'</div></fieldset>'}).join('')+
    caixaJust('cf-just',ROT_EXCL,false)+
    '<label class="campo chk"><input type="checkbox" id="cf-concluir" checked> Conferência concluída (o pedido fica aprovado e pronto para enviar)</label>','Gravar')});return}
  if(a==='orcamento'){opcoes().then(function(op){dlg('Registrar orçamento','f-cp-orc',D.campoD('Fornecedor cadastrado','<select class="ent" id="or-forn">'+D.opt('','— não cadastrado —','')+op.fornecedores.map(function(x){return D.opt(x.id,x.nome,'')}).join('')+'</select>')+D.campoD('Ou nome do fornecedor','<input class="ent" id="or-nome" maxlength="200">')+D.campoD('Valor total (R$)','<input class="ent" id="or-valor" inputmode="decimal">')+D.campoD('Prazo de entrega (dias)','<input class="ent" id="or-prazo" inputmode="numeric">')+D.campoD('Proposta do fornecedor (PDF, JPG ou PNG)','<input class="ent" type="file" id="or-arq" accept=".pdf,.jpg,.jpeg,.png">','obrigatória na compra sem fornecedor fixo'),'Registrar')});return}
  if(a==='aprovar'){dlg('Aprovar a compra '+p.num,'f-cp-dec','<p>'+esc(p.unidade)+' · '+esc(p.fornecedor||'')+' · '+R(p.valor)+'</p>'+orcLinha(p)+justAprov(p,f.pode.aprovo_como),'Aprovar',' data-cpdec="aprovar"');return}
  if(a==='recusar'){dlg('Recusar a compra '+p.num,'f-cp-dec',D.campoD('Motivo (o Compras e a unidade veem)','<textarea class="ent" id="dec-just" maxlength="500"></textarea>'),'Recusar',' data-cpdec="recusar"');return}
  if(a==='autorizar'){dlg('Autorizar no lugar '+(p.aprovador==='diretor'?'do Diretor':'do sócio'),'f-cp-dec','<p>'+esc(p.unidade)+' · '+esc(p.fornecedor||'')+' · '+R(p.valor)+'</p>'+orcLinha(p)+'<p class="nota">A autorização fica registrada com o seu nome e a justificativa, e '+(p.aprovador==='diretor'?'o Diretor':'o sócio')+' vê o registro.</p>'+D.campoD('Justificativa','<textarea class="ent" id="dec-just" maxlength="500"></textarea>'),'Autorizar',' data-cpdec="autorizar"');return}
  if(a==='reabrir'){dlg('Reabrir para conferência','f-cp-reab',D.campoD('O que mudou','<textarea class="ent" id="rb-just" maxlength="500"></textarea>'),'Reabrir');return}
  if(a==='condicao'){var c=p.condicao||{};dlg('Condição de pagamento','f-cp-cond','<p class="nota">Paga-se só à empresa que emite a nota. Cartão é pago pelo sócio; PIX e boleto pelo financeiro.</p><div class="kv kv3">'+
    D.campoD('Forma','<select class="ent" id="cd-forma">'+D.opt('','— escolha —',c.forma)+Object.keys(FORMA).map(function(k){return D.opt(k,FORMA[k],c.forma)}).join('')+'</select>')+D.campoD('Entrada (%)','<input class="ent" id="cd-ent" inputmode="decimal" value="'+esc(c.entrada_pct||'')+'" placeholder="0">')+D.campoD('Número de parcelas','<input class="ent" id="cd-n" inputmode="numeric" value="'+esc(c.parcelas||1)+'">')+'</div>'+
    D.campoD('Vencimentos (se já souber; um por linha, dd/mm/aaaa)','<textarea class="ent" id="cd-venc">'+(c.vencimentos||[]).map(dt).join('\n')+'</textarea>')+D.campoD('Favorecido diferente do emitente (só se autorizado na ficha do fornecedor)','<input class="ent" id="cd-fav" maxlength="200" value="'+esc(c.favorecido||'')+'">'),'Gravar');return}
  if(a==='enviar'){dlg('Marcar enviado ao fornecedor','f-cp-env','<p class="nota">Gere o PDF do pedido e envie por fora (e-mail ou WhatsApp). Depois marque aqui.</p>'+D.campoD('Número do pedido no fornecedor (opcional)','<input class="ent" id="en-nf" maxlength="60">')+D.campoD('Previsão de entrega (opcional)',D.inData('en-prev','')),'Marcar enviado');return}
  if(a==='nota'){dlg('Registrar nota fiscal','f-cp-nota','<div class="kv kv3">'+D.campoD('Número','<input class="ent" id="cnf-num" maxlength="30">')+D.campoD('Emissão',D.inData('cnf-emi','',D.hoje()))+D.campoD('Total da nota (R$)','<input class="ent" id="cnf-tot" inputmode="decimal" required>','obrigatório')+'</div>'+D.campoD('Chave de acesso (44 números, opcional)','<input class="ent" id="cnf-chave" maxlength="60" inputmode="numeric">')+D.campoD('Vencimentos dos boletos (um por linha, dd/mm/aaaa)','<textarea class="ent" id="cnf-venc"></textarea>')+'<p class="nota">Anexe o PDF ou o XML. O sistema compara o total com o pedido ('+R(p.valor)+'): até 2% passa; acima disso, pede a justificativa.</p>'+D.campoD('PDF da nota','<input class="ent" type="file" id="cnf-pdf" accept=".pdf">')+D.campoD('XML da nota','<input class="ent" type="file" id="cnf-xml" accept=".xml">')+caixaJust('cnf-just','Justificativa (total da nota difere mais de 2% do pedido)',false),'Registrar');return}
  if(a==='receber'){dlg('Conferir o que chegou · '+p.num,'f-cp-rec',D.campoD('Chegou em',D.inData('rc-em',D.hoje(),D.hoje()))+'<p class="nota">Confira item a item. Avaria e produto errado pedem foto. A sua conferência libera o pagamento ao fornecedor.</p>'+
    f.itens.map(function(i){var q=i.qtd_conferida!=null?i.qtd_conferida:i.qtd;return '<fieldset class="cp-fs" data-crc="'+i.id+'"><legend>'+esc(i.descricao)+': veio '+q+'?</legend><div class="kv kv3">'+
      D.campoD('Problema','<select class="ent" data-crc-p>'+D.opt('','Nenhum, veio certo','')+Object.keys(PROB).map(function(k){return D.opt(k,PROB[k],'')}).join('')+'</select>')+D.campoD('Quantidade que chegou','<input class="ent" data-crc-q inputmode="decimal" value="'+q+'">')+D.campoD('Foto (avaria ou errado)','<input class="ent" type="file" data-crc-f accept=".jpg,.jpeg,.png,.pdf">')+
      D.campoD('Lote','<input class="ent" data-crc-l maxlength="60">')+D.campoD('Validade','<input class="ent" type="date" data-crc-v>')+'<label class="campo chk"><input type="checkbox" data-crc-n> Lote não veio na caixa</label></div></fieldset>'}).join(''),'Confirmar');return}
  if(a==='prioridade'){dlg('Prioridade do pedido '+p.num,'f-cp-pri',camposPrior(p),'Gravar');return}
  if(a==='estornar'){dlg('Estornar o recebimento de '+p.num,'f-cp-est','<p class="nota">Use quando a chegada foi lançada errada. Nada é apagado: o que entrou no estoque sai, o saldo volta a esperar a chegada e a unidade pode conferir de novo.</p>'+D.campoD('Motivo','<textarea class="ent" id="es-mot" maxlength="500"></textarea>'),'Estornar');return}
  if(a==='liberar'){dlg('Diferença resolvida','f-cp-lib','<p class="nota">O saldo retido é liberado para pagamento. Nada é descontado sozinho: crédito ou cobrança ficam registrados aqui.</p>'+D.campoD('Como foi resolvido','<textarea class="ent" id="lb-just" maxlength="500"></textarea>'),'Liberar saldo');return}
  if(a==='cancelar'){dlg('Cancelar pedido '+p.num,'f-cp-canc',D.campoD('Motivo','<textarea class="ent" id="cc-mot" maxlength="500"></textarea>'),'Cancelar pedido');return}
}
function abrePagar(pid,ctx){
  var x=ctx, saldo=Math.round((x.valor-(x.pago||0))*100)/100; dlg('Informar pagamento','f-cp-pag','<p>'+esc(x.rot)+' · '+R(x.valor)+(x.pago?' · saldo '+R(saldo):'')+'</p><div id="pg-dp"></div>'+D.campoD('Valor pago (R$)','<input class="ent" id="pg-valor" inputmode="decimal" value="'+String(saldo).replace('.',',')+'">')+D.campoD('Pago em',D.inData('pg-em',D.hoje(),D.hoje()))+D.campoD('Comprovante (PDF, JPG ou PNG)','<input class="ent" type="file" id="pg-arq" accept=".pdf,.jpg,.jpeg,.png">')+
    caixaJust('pg-just','Justificativa (valor acima do saldo de '+R(saldo)+')',false),'Registrar',' data-cppid="'+pid+'" data-saldo="'+saldo+'"');
  if(x.ped&&x.forma!=='cartao') api('dados_pagamento',{pedido_id:x.ped}).then(function(r){var a=$('#pg-dp');if(a)a.innerHTML=blocoDP(r)}).catch(function(){});
}
/* (C3) pagamento acima do saldo da parcela: a justificativa aparece quando o valor passa do saldo */
function pgAcima(){var f=$('#f-cp-pag');if(!f)return;var v=nBR($('#pg-valor').value),cx=$('#pg-just-cx');if(cx)cx.hidden=!(typeof v==='number'&&v>Number(f.dataset.saldo)+0.005)}
function datasBR(t){return String(t||'').split(/[\n,;]+/).map(function(s){s=s.trim();var m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2):s}).filter(Boolean)}
function nBR(v){var s=String(v||'').trim();if(!s)return '';s=s.indexOf(',')>=0||/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,'').replace(',','.'):s;var n=Number(s);return isFinite(n)?n:s}
function envia(a,d,semDlg){return api(a,d).then(function(r){if(!semDlg)D.fecharDlg();D.avisar(r.mensagem);recarrega();return r}).catch(function(x){var b=document.querySelector('#dlg button[type=submit]');if(b)b.disabled=false;
  /* justificativa exigida pelo servidor (C3, C4): abre o campo no diálogo; sem diálogo, pede aqui */
  if(cod(x)==='exclusivo_div'||cod(x)==='acima_saldo'||cod(x)==='aprovar_justifica'||cod(x)==='cadastro_justifica'||cod(x)==='nota_difere'){var cx=!semDlg&&document.querySelector('#dlg [data-just-cx]');if(cx){cx.hidden=false;D.erroDlg(x);return}
    if(semDlg&&!d.justificativa){D.pedeJust('Justificativa',esc(x.message),'','Continuar',function(j){D.fecharDlg();d.justificativa=j;return envia(a,d,semDlg)});return}}
  if(semDlg)D.avisar(x.message);else D.erroDlg(x)})}

M.envios.push(function(e){
  var f=e.target; if(!/^f-cp-/.test(f.id||''))return false; e.preventDefault();
  var bt=f.querySelector('button[type=submit]'); if(bt.disabled) return true; bt.disabled=true;
  var p=est.ficha&&est.ficha.pedido, g=function(s){return f.querySelector(s)};
  (async function(){try{
    if(f.id==='f-cp-div'){var ids=[].map.call(f.querySelectorAll('[data-div]:checked'),function(i){return i.dataset.div});var rd=await api('dividir',{id:p.id,item_ids:ids,fornecedor_id:g('#dv-forn').value||null,fornecedor_livre:g('#dv-livre').value,justificativa:justVis(f,'dv-just')}).catch(function(x){bt.disabled=false;if(cod(x)==='exclusivo_div'&&g('#dv-just-cx'))g('#dv-just-cx').hidden=false;D.erroDlg(x);return null});if(rd){D.fecharDlg();D.avisar(rd.mensagem);recarrega()}}
    else if(f.id==='f-cp-conf'){await envia('conferir',{id:p.id,fornecedor_id:g('#cf-forn').value||null,fornecedor_livre:g('#cf-livre').value,concluir:g('#cf-concluir').checked,justificativa:justVis(f,'cf-just'),ajustes:[].map.call(f.querySelectorAll('[data-cf]'),function(fs){return {item_id:fs.dataset.cf,qtd_conferida:nBR(fs.querySelector('[data-cf-q]').value),preco_unit:nBR(fs.querySelector('[data-cf-p]').value),motivo:fs.querySelector('[data-cf-m]').value}})})}
    else if(f.id==='f-cp-mes'){var rr=await api('mes_abrir',{fornecedor_id:g('#cm-forn').value,mes:g('#cm-mes').value,prazo_unidade:g('#cm-prazo').value||null,envio_previsto:g('#cm-envio').value||null,obs:g('#cm-obsm').value,teste:g('#cm-teste').checked}).catch(function(x){bt.disabled=false;D.erroDlg(x);return null});if(rr){D.fecharDlg();D.avisar(rr.mensagem);abrirMes(rr.id)}}
    else if(f.id==='f-cp-mesf'){var r3=await api('mes_fechar',{id:est.mes.mes.id,pendentes:g('#cmf-pend').value,conferir:g('#cmf-conf').checked,justificativa:g('#cmf-just').value}).catch(function(x){bt.disabled=false;D.erroDlg(x);return null});if(r3){D.fecharDlg();D.avisar(r3.mensagem);abrirMes(est.mes.mes.id,true)}}
    else if(f.id==='f-cp-forn'){
      if(f.dataset.novo==='1'){var id=proxCodigo((est.cad.fornecedores||[]).map(function(x){return x.id}));
        var rr=await api('fornecedor_salvar',{novo:true,id:id,nome:g('#fo-nome').value,cnpj:g('#fo-cnpj').value,ativo:true}).catch(function(x){bt.disabled=false;D.erroDlg(x);return null});
        if(rr){D.fecharDlg();D.avisar(rr.mensagem+' Complete os dados e anexe os documentos.');D.navega('#fornecedor/'+rr.id);location.reload()}}
      else{var fx=est.cad.fornecedores.find(function(x){return x.id===f.dataset.fid});
        var r2=await api('fornecedor_salvar',{novo:false,id:fx.id,nome:fx.nome,cnpj:fx.cnpj,contato:fx.contato,obs:g('#fo-obs').value,
          favorecidos:g('#fo-fav').value.split('\n').map(function(l){var x=l.split(';');return {nome:(x[0]||'').trim(),cnpj:(x[1]||'').trim()}}).filter(function(x){return x.nome}),liberado_ate:g('#fo-lib').value||null,ativo:g('#fo-ativo').checked,justificativa:g('#fo-just').value}).catch(function(x){bt.disabled=false;D.erroDlg(x);return null});
        if(r2){D.fecharDlg();D.avisar(r2.mensagem);est.op=null;if($('#forn-compras'))D.comprasForn({id:fx.id});else recarrega()}}}
    else if(f.id==='f-cp-prod'){var tp=(g('input[name=cpr-tipo]:checked')||{}).value||'livre';await envia('produto_salvar',{id:f.dataset.cpid||null,compra_tipo:tp,fornecedor_id:tp==='livre'?null:g('#cpr-forn').value,descricao:g('#cpr-desc').value,apresentacao:g('#cpr-apr').value,categoria:g('#cpr-cat').value,multiplo:g('#cpr-mult').value,minimo:g('#cpr-min').value,
      preco:g('#cpr-preco')?nBR(g('#cpr-preco').value):null,fica_estoque:g('#cpr-est').checked,regularizado:g('#cpr-reg').checked,regularizacao_obs:g('#cpr-regobs').value,ativo:g('#cpr-ativo')?g('#cpr-ativo').checked:true,justificativa:g('#cpr-just')?g('#cpr-just').value:null})}
    else if(f.id==='f-cp-preco'){await envia('preco_novo',{produto_id:f.dataset.cpid,valor:nBR(g('#pc-valor').value),de:g('#pc-de').value,justificativa:g('#pc-just').value})}
    else if(f.id==='f-cp-orc'){await envia('orcamento',{id:p.id,fornecedor_id:g('#or-forn').value||null,fornecedor_nome:g('#or-nome').value,valor:nBR(g('#or-valor').value),prazo_dias:g('#or-prazo').value,arquivo:await ler(g('#or-arq'))})}
    else if(f.id==='f-cp-esc'){await envia('orcamento_escolher',{orcamento_id:f.dataset.oid,justificativa:g('#es-just').value})}
    else if(f.id==='f-cp-dec'){await envia('decidir',{id:f.dataset.cppid||p.id,decisao:f.dataset.cpdec,justificativa:g('#dec-just')?g('#dec-just').value:null})}
    else if(f.id==='f-cp-reab'){await envia('reabrir',{id:p.id,justificativa:g('#rb-just').value})}
    else if(f.id==='f-cp-cond'){await envia('condicao',{id:p.id,forma:g('#cd-forma').value,entrada_pct:nBR(g('#cd-ent').value),parcelas:g('#cd-n').value,vencimentos:datasBR(g('#cd-venc').value),favorecido:g('#cd-fav').value})}
    else if(f.id==='f-cp-env'){await envia('enviar',{id:p.id,num_fornecedor:g('#en-nf').value,previsao:g('#en-prev').value||null})}
    else if(f.id==='f-cp-nota'){if(!(Number(nBR(g('#cnf-tot').value))>0)){D.erroDlg('Informe o total da nota.');bt.disabled=false;return}
      if(!g('#cnf-pdf').files[0]&&!g('#cnf-xml').files[0]){D.erroDlg('Anexe a nota: o PDF ou o XML.');bt.disabled=false;return}
      await envia('nota',{id:p.id,numero:g('#cnf-num').value,emissao:g('#cnf-emi').value||null,total:nBR(g('#cnf-tot').value),chave:g('#cnf-chave').value,vencimentos:datasBR(g('#cnf-venc').value),pdf:await ler(g('#cnf-pdf')),xml:await ler(g('#cnf-xml')),justificativa:justVis(f,'cnf-just')})}
    else if(f.id==='f-cp-rec'){var its=[],tudo=true;for(var fs of f.querySelectorAll('[data-crc]')){var pr=fs.querySelector('[data-crc-p]').value;if(pr)tudo=false;
        its.push({item_id:fs.dataset.crc,problema:pr||null,qtd:nBR(fs.querySelector('[data-crc-q]').value),foto:await ler(fs.querySelector('[data-crc-f]')),lote:fs.querySelector('[data-crc-l]').value,validade:fs.querySelector('[data-crc-v]').value||null,lote_nao_veio:fs.querySelector('[data-crc-n]').checked})}
      await envia('receber',{id:p.id,em:g('#rc-em').value,tudo_certo:tudo,itens:its})}
    else if(f.id==='f-cp-pri'){await envia('prioridade',Object.assign({id:p.id},lePrior()))}
    else if(f.id==='f-cp-est'){await envia('estornar_recebimento',{id:p.id,justificativa:g('#es-mot').value})}
    else if(f.id==='f-cp-ab'){await envia('liberar',{unidades:[].map.call(f.querySelectorAll('[data-lib]:checked'),function(i){return i.dataset.lib})})}
    else if(f.id==='f-cp-dp'){var rp=await api('dados_pagamento_salvar',{fornecedor_id:f.dataset.fid,titular:g('#dp-tit').value,documento:g('#dp-doc').value,pix_tipo:g('#dp-pt').value||null,pix_chave:g('#dp-pc').value,
        banco:g('#dp-bco').value,agencia:g('#dp-ag').value,conta:g('#dp-cc').value,tipo_conta:g('#dp-tc').value||null,justificativa:g('#dp-just').value}).catch(function(x){bt.disabled=false;D.erroDlg(x);return null});
      if(rp){D.fecharDlg();D.avisar(rp.mensagem);est.cad=null;if($('#forn-compras'))D.comprasForn({id:f.dataset.fid})}}
    else if(f.id==='f-cp-lib'){await envia('liberar_saldo',{id:p.id,justificativa:g('#lb-just').value})}
    else if(f.id==='f-cp-canc'){await envia('cancelar',{id:p.id,motivo:g('#cc-mot').value})}
    else if(f.id==='f-cp-pag'){var c=await ler(g('#pg-arq'));if(!c){D.erroDlg('Anexe o comprovante.');bt.disabled=false;return}
      var d={parcela_id:f.dataset.cppid,valor:nBR(g('#pg-valor').value),pago_em:g('#pg-em').value,comprovante:c,justificativa:justVis(f,'pg-just')};
      if(d.justificativa!==null&&d.justificativa.trim().length<5){D.erroDlg('O valor passa do saldo da parcela: escreva a justificativa.');bt.disabled=false;return}
      try{await api('pagar',d).then(function(r){D.fecharDlg();D.avisar(r.mensagem);recarrega()})}catch(x){if(cod(x)==='comprovante_repetido'||/já foi usado/.test(x.message)){if(confirm(x.message+' Registrar mesmo assim?')){d.confirmar_repetido=true;await envia('pagar',d)}else bt.disabled=false}else{bt.disabled=false;if(cod(x)==='acima_saldo'&&g('#pg-just-cx'))g('#pg-just-cx').hidden=false;D.erroDlg(x)}}}
  }catch(x){bt.disabled=false;D.erroDlg(x)}})();
  return true;
});

/* ---------- Unidades liberadas (só Operações e Administrador) ---------- */
function podeLiberar(){var e=D.eu()||{};return pode('comp_cadastrar')&&(e.papeis||[e.papel]).some(function(x){return x==='operacoes'||x==='admin'})}
async function abrirLib(){
  try{var r=await api('liberacao');
    dlg('Unidades liberadas','f-cp-ab','<p class="nota">O módulo Compras e estoque só aparece para o sócio e o gestor das unidades marcadas. Operações, Administrador e Compras veem sempre todas.</p><div class="acoes-f"><button type="button" class="btn sm" data-lib-t="1">Marcar todas</button><button type="button" class="btn sm" data-lib-t="0">Desmarcar todas</button></div><div class="cp-libs">'+
      r.unidades.map(function(u){return '<label class="chk"><input type="checkbox" data-lib="'+u.id+'"'+(u.liberada?' checked':'')+'> <span>'+esc(u.nome)+' <small class="'+(u.logins?'fraco':'vermelho')+'">'+(u.logins?D.plural(u.logins,'pessoa pode pedir','pessoas podem pedir'):'ninguém com acesso ainda')+'</small></span></label>'}).join('')+'</div>','Gravar');
  }catch(x){D.avisar(x.message)}
}
/* ---------- Dados para pagamento do fornecedor ---------- */
var PIXT={cnpj:'CNPJ',email:'E-mail',telefone:'Telefone',aleatoria:'Chave aleatória'}, CONTAT={corrente:'Conta corrente',poupanca:'Poupança',pagamento:'Conta de pagamento'};
function linhasDP(d){var pix=d.pix_tipo==='cnpj'?cnpjFmt(d.pix_chave):d.pix_chave;return '<dl class="kv">'+D.kvi('Titular',esc(d.titular))+D.kvi('CNPJ do titular',esc(cnpjFmt(d.documento)))+(d.pix_chave?D.kvi('PIX ('+PIXT[d.pix_tipo]+')','<b>'+esc(pix)+'</b> <button type="button" class="btn sm" data-dp-copia="'+esc(d.pix_chave)+'">Copiar</button>'):'')+
  (d.banco?D.kvi('Banco',esc(d.banco))+D.kvi('Agência e conta',esc(d.agencia)+' · '+esc(d.conta)+' ('+esc(CONTAT[d.tipo_conta]||'')+')'):'')+'</dl>'+
  '<p class="nota'+(d.recente?' vermelho':'')+'">'+(d.recente?'Atenção: estes dados mudaram há menos de 30 dias. ':'')+'Última alteração em '+dth(d.atualizado_em)+' por '+esc(d.atualizado_por||'')+'.</p>'}
function blocoDP(r){
  if(r.sem_cadastro) return '<p class="nota">Compra em loja ou marketplace sem cadastro: pague pelos dados do orçamento escolhido.</p>';
  if(!r.dados) return '<p class="nota vermelho">'+esc(r.fornecedor)+' ainda não tem dados de pagamento no cadastro. O Compras preenche em Cadastros › Fornecedores.</p>';
  return (r.titular_ok===false?'<p class="nota vermelho">O titular não é mais a empresa do cadastro nem um favorecido autorizado. Não pague antes de o Compras corrigir o cadastro.</p>':'')+linhasDP(r.dados)}
async function verDP(pedido){
  try{var r=await api('dados_pagamento',{pedido_id:pedido});D.abrirDlg('Dados para pagar · '+(r.fornecedor||''),'<div class="dlg-corpo">'+blocoDP(r)+'<div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button></div>')}catch(x){D.avisar(x.message)}
}
async function editaDP(fid){
  try{var r=await api('dados_pagamento',{fornecedor_id:fid}),d=r.dados||{},f=(est.cad&&est.cad.fornecedores||[]).find(function(x){return x.id===fid})||{};
    var h=(r.historico||[]).length?'<details class="cp-his"><summary>Alterações anteriores ('+r.historico.length+')</summary>'+r.historico.map(function(e){var x=e.antes||null;return '<p class="nota">'+dth(e.em)+' · '+esc(e.por||'')+' · '+esc(e.justificativa||'')+(x?'<br>Antes: '+esc(x.titular)+(x.pix_chave?' · PIX '+esc(x.pix_chave):'')+(x.banco?' · '+esc(x.banco)+' ag. '+esc(x.agencia)+' conta '+esc(x.conta):''):'')+'</p>'}).join('')+'</details>':'';
    dlg('Dados para pagamento · '+r.fornecedor,'f-cp-dp','<p class="nota">Paga-se só à empresa que emite a nota ou ao favorecido autorizado na ficha. Confirme os dados com o fornecedor por um contato que você já conhece, nunca pelo telefone que veio junto com o pedido de troca.</p>'+
      '<div class="duas">'+D.campoD('Titular','<input class="ent" id="dp-tit" maxlength="200" value="'+esc(d.titular||f.nome||'')+'">')+D.campoD('CNPJ do titular','<input class="ent" id="dp-doc" inputmode="numeric" maxlength="18" value="'+esc(cnpjFmt(d.documento||f.cnpj||''))+'">')+'</div>'+
      '<div class="duas">'+D.campoD('Tipo da chave PIX','<select class="ent" id="dp-pt">'+D.opt('','— sem PIX —',d.pix_tipo||'')+Object.keys(PIXT).map(function(k){return D.opt(k,PIXT[k],d.pix_tipo||'')}).join('')+'</select>')+D.campoD('Chave PIX','<input class="ent" id="dp-pc" maxlength="120" value="'+esc(d.pix_chave||'')+'">')+'</div>'+
      '<div class="duas">'+D.campoD('Banco','<input class="ent" id="dp-bco" maxlength="80" value="'+esc(d.banco||'')+'">')+D.campoD('Agência','<input class="ent" id="dp-ag" maxlength="12" value="'+esc(d.agencia||'')+'">')+'</div>'+
      '<div class="duas">'+D.campoD('Conta com dígito','<input class="ent" id="dp-cc" maxlength="20" value="'+esc(d.conta||'')+'">')+D.campoD('Tipo de conta','<select class="ent" id="dp-tc">'+D.opt('','— escolha —',d.tipo_conta||'')+Object.keys(CONTAT).map(function(k){return D.opt(k,CONTAT[k],d.tipo_conta||'')}).join('')+'</select>')+'</div>'+
      D.campoD('Justificativa','<textarea class="ent" id="dp-just" maxlength="500" placeholder="De onde vieram os dados e quem confirmou"></textarea>')+h,'Gravar',' data-fid="'+esc(fid)+'"');
  }catch(x){D.avisar(x.message)}
}

/* ---------- Aprovações ---------- */
async function abrirAprov(){
  $('#tela').innerHTML=tit('Aprovações')+'<p class="vazio">Carregando…</p>';
  try{var r=await api('aprovacoes');if(D.estado.tela!=='compras-aprov')return;est.aprov=r;
    var h=tit('Aprovações','','O Compras aprova ao concluir a conferência. Aqui ficam só os pedidos antigos que ainda esperam uma decisão.');
    if(!r.itens.length) h+='<div class="tabela"><div class="vazio">Nenhuma compra aguardando aprovação.</div></div>';
    else h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Pedido</th><th>Unidade</th><th>Fornecedor</th><th>Itens</th><th class="r">Valor</th><th>Quem aprova</th><th></th></tr></thead><tbody>'+r.itens.map(function(p){
      return '<tr><td class="c1"><a href="#compra/'+p.id+'" data-cp-ped="'+p.id+'"><b>'+esc(p.num)+'</b></a>'+(p.teste?' '+D.tag(['Teste','a']):'')+'</td><td class="cl">'+esc(p.unidade)+'</td><td class="cl">'+esc(p.fornecedor||'')+'</td><td class="cl">'+esc(p.resumo_itens)+'</td><td class="cl r num">'+R(p.valor)+(p.orcamento_valor!=null?'<small class="fraco cp-bl">Orçamento escolhido: '+R(p.orcamento_valor)+'</small>':'')+(p.orcamento_difere?'<small class="vermelho cp-bl">A soma dos itens não bate com o orçamento</small>':'')+'</td><td class="cl">'+(p.aprovador==='diretor'?'Diretor (unidade própria)':'Sócio')+'</td><td class="cl">'+
        (r.pode_aprovar&&!p.sou_criador?'<button type="button" class="botao" data-cp-dec="aprovar|'+p.id+'">Aprovar</button> <button type="button" class="btn" data-cp-dec="recusar|'+p.id+'">Recusar</button> ':'')+(r.pode_autorizar?'<button type="button" class="btn" data-cp-dec="autorizar|'+p.id+'">Autorizar com justificativa</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>';
    $('#tela').innerHTML=h;
  }catch(x){erroTela(x)}
}

/* ---------- Pagamentos ---------- */
var SITS=[['abertas','Em aberto'],['','Todas'],['risco_protesto','Risco de protesto'],['vencida','Vencidas'],['programar','Programar (7 dias)'],['solicitada','Solicitadas'],['a_vencer','A vencer'],['prevista','A vencer após o recebimento'],['retida','Retidas'],['quitada','Quitadas']];
async function abrirPag(){
  $('#tela').innerHTML=tit('Pagamentos — Compras')+'<p class="vazio">Carregando…</p>';
  try{var r=await api('pagamentos',{situacao:est.pagSit||null});if(D.estado.tela!=='compras-pag')return;est.pag=r.itens;
    var h=tit('Pagamentos — Compras',pode('comp_conferir')?'<button type="button" class="btn" id="pg-solic">Solicitar pagamento das marcadas</button>':'','Cada unidade paga o seu. PIX e boleto pelo financeiro; cartão pelo sócio. Paga-se só à empresa que emite a nota.');
    h+='<div class="filtros">'+D.campo('Situação','<select class="sel" id="pg-sit">'+SITS.map(function(s){return D.opt(s[0],s[1],est.pagSit)}).join('')+'</select>')+'<span class="contagem">'+D.plural(r.itens.length,'parcela','parcelas')+'</span></div>';
    if(!r.itens.length) h+='<div class="tabela"><div class="vazio">Nenhuma parcela nesta situação.</div></div>';
    else h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th></th><th>Pedido</th><th>Unidade</th><th>Fornecedor</th><th>Parcela</th><th>Vencimento</th><th class="r">Valor</th><th>Quem paga</th><th>Situação</th><th></th></tr></thead><tbody>'+r.itens.map(function(x){
      var rot=x.tipo==='entrada'?'Entrada':x.tipo==='saldo'?'Saldo':x.n+'/'+x.de;
      return '<tr><td>'+(['quitada','cancelada'].indexOf(x.situacao)<0?'<input type="checkbox" data-pg-sel="'+x.id+'" aria-label="Marcar">':'')+'</td><td class="c1"><a href="#compra/'+x.pedido_id+'" data-cp-ped="'+x.pedido_id+'">'+esc(x.num)+'</a></td><td class="cl">'+esc(x.unidade)+'</td><td class="cl">'+esc(x.fornecedor||'')+'</td><td class="cl">'+rot+'</td><td class="cl num">'+(x.vencimento?dt(x.vencimento):'após o recebimento')+'</td><td class="cl r num">'+R(x.valor)+'</td><td class="cl">'+(x.pagador==='socio'?'Sócio (cartão)':'Financeiro')+'</td><td class="cl">'+D.tag([x.situacao_nome+(x.situacao==='risco_protesto'&&x.protesto_em?': cartório em '+dt(x.protesto_em):''),SIT_COR[x.situacao]||'n'])+'</td><td class="cl">'+
        (pode('comp_pagar')&&['quitada','cancelada','retida','prevista'].indexOf(x.situacao)<0?'<button type="button" class="btn sm" data-cp-pagar="'+x.id+'" data-rot="'+esc(x.num+' · '+rot)+'" data-cpv="'+x.valor+'" data-pago="'+x.pago+'" data-ped="'+x.pedido_id+'" data-forma="'+esc(x.forma||'')+'">Informar pagamento</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>';
    $('#tela').innerHTML=h;
  }catch(x){erroTela(x)}
}

/* ---------- Itens e fornecedores (cadastro do módulo: só o dono e o Compras) ---------- */
function cnpjFmt(v){v=String(v||'').replace(/\D/g,'');return v.length===14?v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):v}
async function abrirCad(){
  $('#tela').innerHTML=tit('Itens do Compras')+'<p class="vazio">Carregando…</p>';
  try{var r=await api('cadastro');if(D.estado.tela!=='compras-cad')return;est.cad=r;est.op=null;pintaCad()}catch(x){erroTela(x)}
}
function nomeForn(id){if(id===DIV||!id)return 'Sem fornecedor';var f=(est.cad&&est.cad.fornecedores||[]).find(function(x){return x.id===id});return f?f.nome:id}
function pintaCad(){
  var r=est.cad,fsel=est.cadForn||'', fs=r.fornecedores.filter(function(f){return f.id!==DIV});
  var h=tit('Itens do Compras','<button type="button" class="botao" data-cad="prod-novo">Novo item</button>','Só o dono e o Compras cadastram. Fornecedores, com dados e documentos, ficam em Cadastros › Fornecedores. Cada item diz de quem se compra: exclusivo (já vai para o fornecedor), de costume (sugerido) ou sem fornecedor (o Compras escolhe na hora).');
  var prods=r.produtos.filter(function(p){return !fsel||(fsel===DIV?p.tipo==='livre':p.forn===fsel)});
  h+=caixa('Itens','<select class="sel" id="cad-forn" aria-label="Fornecedor">'+D.opt('','Todos os fornecedores',fsel)+fs.map(function(f){return D.opt(f.id,f.nome,fsel)}).join('')+D.opt(DIV,'Sem fornecedor',fsel)+'</select>',
    prods.length?'<div class="tabela sem-borda cartoes cp-it"><table data-funil="nao"><thead><tr><th>Item</th><th>De quem se compra</th><th>Categoria</th><th>Fica em estoque</th><th class="r">Caixa</th><th class="r">Mínimo</th><th class="r">Preço</th><th>Situação</th><th></th></tr></thead><tbody>'+prods.map(function(p){
      var sit=!p.ativo?D.tag(['Inativo','n']):!p.regularizado?bloqTag(p):D.tag(['Ativo','s']);
      var rot=function(r){return '<span class="rot-m">'+r+' </span>'};
      var forn=(p.tipo==='exclusivo'?'Exclusivo: '+esc(nomeForn(p.forn)):p.tipo==='costume'?'De costume: '+esc(nomeForn(p.forn)):'Sem fornecedor');
      return '<tr><td class="c1">'+esc(p.descricao)+(p.apresentacao?'<small class="fraco cp-bl">'+esc(p.apresentacao)+'</small>':'')+'</td><td class="cl">'+rot('De quem se compra')+forn+'</td><td class="cl'+(p.categoria?'':' vz')+'">'+rot('Categoria')+esc(p.categoria||'—')+'</td><td class="cl">'+rot('Fica em estoque')+(p.fica_estoque?'Sim':'Não')+'</td><td class="cl r num'+(p.multiplo>1?'':' vz')+'">'+rot('Caixa')+(p.multiplo>1?p.multiplo:'—')+'</td><td class="cl r num'+(p.minimo?'':' vz')+'">'+rot('Mínimo')+(p.minimo||'—')+'</td><td class="cl r num cp-nw">'+rot('Preço')+(p.preco?R(p.preco.valor)+'<small class="fraco cp-bl">desde '+dt(p.preco.de)+'</small>':'a orçar')+(p.preco_futuro?'<small class="fraco cp-bl">'+R(p.preco_futuro.valor)+' a partir de '+dt(p.preco_futuro.de)+'</small>':'')+'</td><td class="c2">'+rot('Situação')+sit+'</td><td class="cl r cp-nw"><button type="button" class="btn sm" data-cad="prod|'+p.id+'">Editar</button> <button type="button" class="btn sm" data-cad="preco|'+p.id+'">Novo preço</button></td></tr>'}).join('')+'</tbody></table></div>':'<p class="nota">Nenhum item cadastrado'+(fsel?' para esta escolha':'')+'.</p>');
  $('#tela').innerHTML=h;
}
/* fornecedor do Compras: criado em Cadastros › Fornecedores (código automático); na ficha, o quadro "Compras" */
function proxCodigo(ids){var n=0;ids.forEach(function(id){var m=/^F(\d+)$/.exec(id);if(m)n=Math.max(n,Number(m[1]))});return 'F'+String(n+1).padStart(3,'0')}
async function dlgFornNovo(){
  var r=await api('cadastro'); est.cad=r;
  dlg('Novo fornecedor','f-cp-forn',D.campoD('Nome do fornecedor','<input class="ent" id="fo-nome" maxlength="200" placeholder="Razão social ou nome conhecido">')+
    D.campoD('CNPJ (opcional)','<input class="ent" id="fo-cnpj" inputmode="numeric" maxlength="18" placeholder="00.000.000/0000-00" style="max-width:220px">')+
    '<p class="nota">O código é criado sozinho. Depois de gravar, a ficha abre para completar contato, e-mail, endereço e anexar os documentos (cartão CNPJ, alvará, AFE…).</p>','Gravar',' data-novo="1"');
}
function dlgForn(f){
  dlg('Compras · '+f.nome,'f-cp-forn','<p class="nota">Paga-se só à empresa que emite a nota. Favorecido diferente é exceção autorizada aqui (ex.: W.S. para a Essenza).</p>'+
    D.campoD('Favorecido autorizado (um por linha: nome; CNPJ)','<textarea class="ent" id="fo-fav" rows="2">'+esc((f.favorecidos||[]).map(function(x){return x.nome+(x.cnpj?'; '+cnpjFmt(x.cnpj):'')}).join('\n'))+'</textarea>')+
    D.campoD('Liberado com documento vencido até (com protocolo de renovação)',D.inData('fo-lib',f.liberado_ate||''))+
    D.campoD('Observação do Compras','<textarea class="ent" id="fo-obs" rows="2" maxlength="1000">'+esc(f.obs||'')+'</textarea>')+
    D.campoD('Justificativa (obrigatória se mudar algo; na liberação com documento vencido, cite o protocolo)','<textarea class="ent" id="fo-just" rows="2" maxlength="500"></textarea>')+
    '<label class="campo chk"><input type="checkbox" id="fo-ativo"'+(f.ativo?' checked':'')+'> Ativo no Compras (aparece no Novo pedido)</label>','Gravar',' data-novo="0" data-fid="'+esc(f.id)+'"');
}
function quadroForn(f,r){
  var itens=r.produtos.filter(function(p){return p.forn===f.id});
  return caixa('Compras e estoque','<button type="button" class="btn" data-cp-dpe="'+esc(f.id)+'">Dados para pagamento</button><button type="button" class="btn" data-cad="forn|'+esc(f.id)+'">Editar</button><button type="button" class="btn" data-cp-ir="compras-cad">Itens do Compras</button>',
    '<dl class="kv kv3">'+D.kvi('Situação no Compras',f.ativo?D.tag(['Ativo','s']):D.tag(['Inativo','n']))+D.kvi('Itens cadastrados',String(itens.length))+D.kvi('Favorecido autorizado',esc((f.favorecidos||[]).map(function(x){return x.nome}).join(', ')||'Só a empresa que emite a nota'))+
    D.kvi('Dados para pagamento',f.tem_dados_pagamento?D.tag(['Preenchidos','s']):D.tag(['Faltam','a']))+D.kvi('Liberado com documento vencido até',f.liberado_ate?dt(f.liberado_ate):'—')+D.kvi('Observação do Compras',esc(f.obs||'—'))+'</dl>')}
D.comprasForn=async function(lab){
  var alvo=$('#forn-compras'); if(!alvo||!pode('comp_cadastrar')) return;
  var pinta=function(r){var f=r&&r.fornecedores.find(function(x){return x.id===lab.id});var a=$('#forn-compras');if(a)a.innerHTML=f?quadroForn(f,r):''};
  if(est.cad) pinta(est.cad);
  try{var r=await api('cadastro'); est.cad=r; pinta(r)}catch(x){}
};
function dlgProd(p){var novo=!p,r=est.cad;p=p||{multiplo:1,minimo:0,regularizado:true,ativo:true,forn:est.cadForn&&est.cadForn!==DIV?est.cadForn:''};
  var tipo0=p.tipo||(p.forn?'exclusivo':'livre');
  dlg(novo?'Novo item':'Item '+p.descricao,'f-cp-prod',
    '<fieldset class="cp-fs"><legend>De quem se compra</legend>'+
      [['exclusivo','Fornecedor exclusivo','Só este fornecedor fornece o item. O pedido já sai separado para ele, com o preço da tabela; o Compras não escolhe nada. Ex.: nutracêuticos da Health.'],
       ['costume','Fornecedor de costume','Vem sugerido no pedido, com o último preço. O Compras só confirma ou troca.'],
       ['livre','Sem fornecedor','O Compras escolhe na hora da compra: orçamento, loja ou marketplace.']].map(function(o){return '<div style="display:flex;gap:10px;align-items:flex-start;margin:0 0 10px"><input type="radio" name="cpr-tipo" id="cpr-t-'+o[0]+'" value="'+o[0]+'"'+(tipo0===o[0]?' checked':'')+' style="margin-top:3px"><label for="cpr-t-'+o[0]+'" style="display:block;cursor:pointer"><b>'+o[1]+'</b><br><small class="fraco">'+o[2]+'</small></label></div>'}).join('')+
      '<div id="cpr-forn-cx"'+(tipo0==='livre'?' hidden':'')+'>'+D.campoD('Fornecedor','<select class="ent" id="cpr-forn">'+D.opt('','— escolha —',p.forn)+r.fornecedores.filter(function(f){return f.id!==DIV}).map(function(f){return D.opt(f.id,f.nome,p.forn)}).join('')+'</select>')+'</div></fieldset>'+
    '<div>'+D.campoD('Descrição','<input class="ent" id="cpr-desc" maxlength="300" value="'+esc(p.descricao||'')+'">')+D.campoD('Apresentação (opcional)','<input class="ent" id="cpr-apr" maxlength="200" value="'+esc(p.apresentacao||'')+'" placeholder="ex.: frasco 60 cápsulas">')+
    D.campoD('Categoria (opcional)','<input class="ent" id="cpr-cat" maxlength="80" list="cpr-cats" value="'+esc(p.categoria||'')+'"><datalist id="cpr-cats">'+(r.categorias||[]).map(function(c){return '<option value="'+esc(c)+'">'}).join('')+'</datalist>')+
    D.campoD('Vem em caixa de (unidades; 1 se avulso)','<input class="ent" id="cpr-mult" inputmode="numeric" value="'+esc(p.multiplo)+'">')+D.campoD('Mínimo por pedido','<input class="ent" id="cpr-min" inputmode="numeric" value="'+esc(p.minimo)+'">')+
    (novo?D.campoD('Preço unitário (R$, opcional)','<input class="ent" id="cpr-preco" inputmode="decimal">'):'')+'</div>'+
    '<label class="campo chk"><input type="checkbox" id="cpr-est"'+(p.fica_estoque?' checked':'')+'> Fica em estoque na unidade (entra no inventário mensal)</label>'+
    '<label class="campo chk"><input type="checkbox" id="cpr-reg"'+(p.regularizado?' checked':'')+'> Regularizado (notificação ou registro válido)</label>'+
    D.campoD('Se não regularizado: motivo (novas compras ficam bloqueadas)','<input class="ent" id="cpr-regobs" maxlength="500" value="'+esc(p.regularizacao_obs||'')+'">')+
    (novo?'':'<label class="campo chk"><input type="checkbox" id="cpr-ativo"'+(p.ativo?' checked':'')+'> Ativo</label>'+caixaJust('cpr-just','Justificativa (obrigatória se mudar o item)',true)),'Gravar',novo?'':' data-cpid="'+p.id+'"');
}
function dlgPreco(p){
  dlg('Novo preço · '+p.descricao,'f-cp-preco','<p class="nota">Preço atual: '+(p.preco?R(p.preco.valor)+' desde '+dt(p.preco.de):'sem preço')+'. Pedidos já feitos guardam o preço deles.</p><div class="kv kv3">'+
    D.campoD('Preço unitário (R$)','<input class="ent" id="pc-valor" inputmode="decimal">')+D.campoD('Vale a partir de',D.inData('pc-de',D.hoje()))+'</div>'+
    D.campoD('Motivo','<textarea class="ent" id="pc-just" maxlength="500"></textarea>'),'Gravar',' data-cpid="'+p.id+'"');
}

/* ---------- Compra do mês (um pedido por unidade; a unidade ou o Compras preenche e confirma) ---------- */
/* mês de referência em mm/aaaa, igual ao Estoque e ao Inventário */
function mesNome(m){var a=String(m||'').split('-');return a.length>1&&a[1]?('0'+(+a[1])).slice(-2)+'/'+a[0]:'—'}
async function abrirMeses(){
  $('#tela').innerHTML=tit('Compra do mês')+'<p class="vazio">Carregando…</p>';
  try{var r=await api('meses');if(D.estado.tela!=='compras-mes')return;est.meses=r;
    var h=tit('Compra do mês',r.pode_abrir?'<button type="button" class="botao" data-cm="abrir">Abrir compra do mês</button>':'','Pedido mensal por fornecedor. Cada unidade confere as quantidades e confirma; depois o Compras fecha, e os pedidos com preço ficam aprovados e prontos para enviar ao fornecedor.');
    if(!r.itens.length) h+='<div class="tabela"><div class="vazio">Nenhuma compra do mês aberta.</div></div>';
    else h+='<div class="tabela cartoes"><table data-funil="nao"><thead><tr><th>Mês</th><th>Fornecedor</th><th>Prazo das unidades</th><th class="r">Pedidos</th><th class="r">Confirmados</th><th class="r">Valor</th><th>Situação</th></tr></thead><tbody>'+r.itens.map(function(m){
      return '<tr class="lp" tabindex="0" data-cm-id="'+m.id+'"><td class="c1"><a href="#compra-mes/'+m.id+'" data-cm-id="'+m.id+'"><b>'+esc(mesNome(m.mes))+'</b></a>'+(m.teste?' '+D.tag(['Teste','a']):'')+'</td><td class="cl">'+esc(m.fornecedor)+'</td><td class="cl num">'+(m.prazo_unidade?dt(m.prazo_unidade):'—')+'</td><td class="cl r num">'+m.pedidos+'</td><td class="cl r num">'+m.confirmados+'</td><td class="cl r num">'+R(m.valor)+'</td><td class="cl">'+(m.fechada_em?D.tag(['Fechada','s']):D.tag(['Aberta','a']))+'</td></tr>'}).join('')+'</tbody></table></div>';
    $('#tela').innerHTML=h;
  }catch(x){erroTela(x)}
}
async function abrirMes(id,semNav){
  D.estado.tela='compra-mes';D.estado.menu='compras-mes';if(!semNav)D.navega('#compra-mes/'+id);D.marcaMenu();
  if(!est.mes||est.mes.mes.id!==id){$('#tela').innerHTML=tit('Compra do mês')+'<p class="vazio">Carregando…</p>';est.mesUn=null}
  try{var r=await api('mes',{id:id});if(D.estado.tela!=='compra-mes')return;est.mes=r;
    if(!est.mesUn||!r.unidades.some(function(u){return u.id===est.mesUn})){var f=D.estado&&D.estado.unidade;est.mesUn=(f&&r.unidades.some(function(u){return u.id===f}))?f:(r.unidades[0]||{}).id}
    pintaMes()}catch(x){erroTela(x)}
}
function pintaMes(){
  var r=est.mes,m=r.mes,un=est.mesUn,ped=r.pedidos.find(function(p){return p.unidade_id===un})||null,ant=r.anterior[un]||{};
  var editavel=r.pode.editar&&(!ped||['rascunho','aguardando_unidade'].indexOf(ped.etapa)>=0||(ped.etapa==='aguardando_compras'&&pode('comp_conferir')));
  var ac=(r.pode.fechar?'<button type="button" class="botao" data-cm="fechar">Fechar compra do mês</button>':'')+(r.pedidos.length?'<button type="button" class="btn" data-cm="pdf">PDF dos pedidos</button>':'');
  var h=tit('Compra do mês · '+mesNome(m.mes),ac,esc(m.fornecedor)+(m.teste?' '+D.tag(['Teste','a']):'')+' · '+(m.fechada_em?D.tag(['Fechada','s']):D.tag(['Aberta','a']))+(m.prazo_unidade?' · prazo das unidades: '+dt(m.prazo_unidade):'')+(m.envio_previsto?' · envio previsto: '+dt(m.envio_previsto):'')+(m.obs?' · '+esc(m.obs):''));
  var sg=(r.sugestao||{})[un]||{},temSug=false,podeUsar=false;
  var tot=0,linhas=r.produtos.map(function(p){var q=ped&&ped.qtd&&ped.qtd[p.id]!=null?ped.qtd[p.id]:'';var sub=(Number(q)||0)*(p.preco||0);tot+=sub;var x=sg[p.id]||{};if(x.sugestao!=null)temSug=true;if(x.sugestao!=null&&x.medicoes>=2)podeUsar=true;
    return '<tr data-cm-p="'+p.id+'"><td>'+esc(p.descricao)+(p.apresentacao?'<small class="fraco cp-bl">'+esc(p.apresentacao)+'</small>':'')+(p.regularizado?'':'<span class="cp-bl">'+bloqTag(p)+'</span>'+bloqMot(p))+'</td>'+
      '<td class="r num"'+(x.contado_em?' title="Última contagem conferida: '+dt(String(x.contado_em).slice(0,10))+'"':'')+'>'+(x.estoque!=null?x.estoque:'—')+'</td><td class="r num">'+(x.consumo!=null?x.consumo:'—')+'</td><td class="r num"'+(x.sugestao!=null?' data-cm-sug="'+x.sugestao+'" data-cm-med="'+x.medicoes+'"':'')+'>'+(x.sugestao!=null?x.sugestao:'—')+'</td>'+
      '<td class="r num">'+(ant[p.id]!=null?ant[p.id]:'—')+'</td><td class="r num">'+(p.multiplo>1?'caixa de '+p.multiplo:'1')+(p.minimo?'<small class="fraco cp-bl">mínimo '+p.minimo+'</small>':'')+'</td><td class="r num cp-nw">'+(p.preco!=null?R(p.preco):'—')+'</td>'+
      '<td class="r">'+(editavel&&p.regularizado?'<input class="ent" data-cm-q inputmode="numeric" value="'+esc(q)+'" style="max-width:90px;text-align:right" aria-label="Quantidade de '+esc(p.descricao)+'">':'<span class="num">'+(q===''?'—':q)+'</span>')+'</td><td class="r num" data-cm-sub>'+(sub?R(sub):'—')+'</td></tr>'}).join('');
  h+='<div class="cp-duo cp-mes"><div>'+caixa('Pedido da unidade','<select class="sel" id="cm-un" aria-label="Unidade">'+r.unidades.map(function(u){return D.opt(u.id,u.nome,un)}).join('')+'</select>',
    '<p>'+(ped?'<a href="#compra/'+ped.id+'" data-cp-ped="'+ped.id+'">'+esc(ped.num)+'</a> · '+D.tag([ped.etapa_nome,ETAPA_COR[ped.etapa]||'n'])+(ped.confirmado_unidade_por?' <small class="fraco">confirmado por '+esc(ped.confirmado_unidade_por)+'</small>':''):'<span class="fraco">Ainda sem pedido desta unidade.</span>')+'</p>'+
    (r.produtos.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Item</th><th class="r">Estoque</th><th class="r">Consumo por mês</th><th class="r">Sugestão</th><th class="r">Mês anterior</th><th class="r">Compra</th><th class="r">Preço</th><th class="r">Quantidade</th><th class="r">Total</th></tr></thead><tbody>'+linhas+'</tbody><tfoot><tr><td colspan="8" class="r"><b>Total do pedido</b></td><td class="r num"><b id="cm-tot">'+R(tot)+'</b></td></tr></tfoot></table></div>':'<p class="nota">Este fornecedor não tem itens ativos.</p>')+
    (editavel?D.campoD('Observação (opcional)','<textarea class="ent" id="cm-obs" maxlength="1000">'+esc(ped&&ped.obs||'')+'</textarea>')+'<div class="acoes-f"><button type="button" class="btn" data-cm="salvar">Salvar sem confirmar</button><button type="button" class="botao" data-cm="confirmar">Confirmar e enviar ao Compras</button></div><p class="nota">Deixe em branco o que não precisa. Sem nenhum item, a unidade fica sem pedido neste mês.</p>':'')+
    '<p class="nota">'+(temSug?'A sugestão é o consumo médio por mês menos o estoque e o que já foi aprovado e ainda não chegou, arredondada à caixa. É só uma referência: a quantidade é sempre a que a unidade digitar.':'Consumo e sugestão aparecem quando houver duas contagens conferidas seguidas feitas neste sistema, com as entregas do período registradas. O levantamento de novembro veio do sistema antigo e serve de ponto de partida.')+'</p>'+
    (editavel&&podeUsar?'<div class="acoes-f"><button type="button" class="btn" data-cm="sugestao">Preencher em branco com a sugestão</button></div>':'')
    )+'</div><div>'+
    caixa('Unidades','',r.unidades.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Unidade</th><th>Situação</th><th class="r">Valor</th></tr></thead><tbody>'+r.unidades.map(function(u){var p=r.pedidos.find(function(x){return x.unidade_id===u.id});
      return '<tr class="lp" tabindex="0" data-cm-un="'+u.id+'"'+(u.id===un?' aria-current="true" style="font-weight:600"':'')+'><td>'+esc(u.nome)+'</td><td>'+(p?D.tag([p.confirmado_unidade_em?p.etapa_nome:'Falta confirmar',p.confirmado_unidade_em?(ETAPA_COR[p.etapa]||'n'):'a']):D.tag(['Sem pedido','n']))+'</td><td class="r num">'+(p?R(p.valor):'—')+'</td></tr>'}).join('')+'</tbody></table></div>':'')+'</div></div>';
  $('#tela').innerHTML=h;
}
function recalcMes(){var r=est.mes,tot=0;document.querySelectorAll('[data-cm-p]').forEach(function(tr){var p=r.produtos.find(function(x){return x.id===tr.dataset.cmP});var i=tr.querySelector('[data-cm-q]');if(!i)return;var v=(Number(nBR(i.value))||0)*(p.preco||0);tot+=v;tr.querySelector('[data-cm-sub]').textContent=v?R(v):'—'});var t=$('#cm-tot');if(t)t.textContent=R(tot)}
function salvaMes(confirmar){
  var itens=[].map.call(document.querySelectorAll('[data-cm-p]'),function(tr){var i=tr.querySelector('[data-cm-q]');return i?{produto_id:tr.dataset.cmP,qtd:nBR(i.value)}:null}).filter(Boolean);
  var obs=$('#cm-obs');
  api('mes_salvar',{id:est.mes.mes.id,unidade_id:est.mesUn,itens:itens,confirmar:confirmar,obs:obs?obs.value:null}).then(function(r){D.avisar(r.mensagem);abrirMes(est.mes.mes.id,true)}).catch(function(x){D.avisar(x.message)});
}
function pdfMes(){
  var r=est.mes,m=r.mes,w=window.open('','_blank');if(!w){D.avisar('Libere a abertura de janelas para gerar o PDF.');return}
  var nomeU=function(id){var u=r.unidades.find(function(x){return x.id===id});return u?u.nome:''};
  var peds=r.pedidos.filter(function(p){return p.confirmado_unidade_em}).sort(function(a,b){return nomeU(a.unidade_id).localeCompare(nomeU(b.unidade_id))});
  w.document.write('<!doctype html><meta charset="utf-8"><title>Compra do mês '+esc(mesNome(m.mes))+'</title><style>body{font:13px Arial,sans-serif;margin:32px;color:#111}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 4px;page-break-after:avoid}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #999;padding:5px 8px;text-align:left}td.r{text-align:right}section{page-break-inside:avoid}</style>'+
    '<h1>Compra do mês · '+esc(mesNome(m.mes))+'</h1><p>Dr. Hair · Fornecedor: '+esc(m.fornecedor)+'<br>'+peds.length+' pedido(s). Uma nota fiscal por unidade, no CNPJ da unidade, com o número do pedido, o lote e a validade de cada item.</p>'+
    peds.map(function(p){return '<section><h2>Pedido '+esc(p.num)+' · Unidade '+esc(nomeU(p.unidade_id))+'</h2><table><tr><th>Item</th><th>Quantidade</th></tr>'+r.produtos.filter(function(x){return p.qtd&&p.qtd[x.id]}).map(function(x){return '<tr><td>'+esc(x.descricao)+(x.apresentacao?' ('+esc(x.apresentacao)+')':'')+'</td><td class="r">'+p.qtd[x.id]+'</td></tr>'}).join('')+'</table></section>'}).join('')+'<script>print()<\/script>');
  D.imprimir(w);
}

/* ---------- cliques e campos ---------- */
M.cliques.push(function(b,e){
  if(b.dataset.cpIr){D.ir(b.dataset.cpIr);return true}
  if(b.id==='cp-lib'){abrirLib();return true}
  if(b.dataset.libT!==undefined){document.querySelectorAll('[data-lib]').forEach(function(i){i.checked=b.dataset.libT==='1'});return true}
  if(b.dataset.cpDp){verDP(b.dataset.cpDp);return true}
  if(b.dataset.cpDpe){editaDP(b.dataset.cpDpe);return true}
  if(b.dataset.dpCopia){(navigator.clipboard?navigator.clipboard.writeText(b.dataset.dpCopia):Promise.reject()).then(function(){D.avisar('Chave copiada.')}).catch(function(){D.avisar('Não consegui copiar. Selecione e copie a chave.')});return true}
  if(b.dataset.cmId){if(e)e.preventDefault();abrirMes(b.dataset.cmId);return true}
  if(b.dataset.cmUn){est.mesUn=b.dataset.cmUn;pintaMes();return true}
  if(b.dataset.cm){var k=b.dataset.cm;
    if(k==='salvar'||k==='confirmar'){salvaMes(k==='confirmar');return true}
    if(k==='pdf'){pdfMes();return true}
    if(k==='sugestao'){var n=0;document.querySelectorAll('[data-cm-p]').forEach(function(tr){var c=tr.querySelector('[data-cm-sug]'),i=tr.querySelector('[data-cm-q]');if(c&&i&&i.value.trim()===''&&Number(c.dataset.cmMed)>=2&&Number(c.dataset.cmSug)>0){i.value=c.dataset.cmSug;n++}});recalcMes();D.avisar(n?n+' item(ns) preenchido(s) com a sugestão. Confira antes de salvar.':'Nenhum item em branco com sugestão.');return true}
    if(k==='abrir'){var fs=est.meses.fornecedores.filter(function(f){return f.id!==DIV}),hj=D.hoje(),prox=(function(){var d=new Date(hj+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()+1);return d.toISOString().slice(0,7)})();
      dlg('Abrir compra do mês','f-cp-mes','<div class="kv kv3">'+D.campoD('Fornecedor','<select class="ent" id="cm-forn">'+D.opt('','— escolha —','')+fs.map(function(f){return D.opt(f.id,f.nome,'')}).join('')+'</select>')+D.campoD('Mês','<input class="ent" type="month" id="cm-mes" value="'+prox+'">')+
        D.campoD('Prazo das unidades (opcional)',D.inData('cm-prazo',''))+D.campoD('Envio previsto (opcional)',D.inData('cm-envio',''))+'</div>'+D.campoD('Observação (opcional)','<textarea class="ent" id="cm-obsm" maxlength="1000"></textarea>')+
        '<label class="campo chk"><input type="checkbox" id="cm-teste"> Teste (numeração PCT, não vale como compra)</label>','Abrir');return true}
    if(k==='fechar'){var pend=est.mes.pedidos.filter(function(p){return !p.confirmado_unidade_em}).length;
      dlg('Fechar compra do mês','f-cp-mesf','<p>'+est.mes.pedidos.length+' pedido(s); '+pend+' sem confirmação da unidade.</p>'+D.campoD('Pedidos não confirmados','<select class="ent" id="cmf-pend"><option value="confirmar">Confirmar pelo Compras como estão</option><option value="cancelar">Cancelar</option></select>')+
        '<label class="campo chk"><input type="checkbox" id="cmf-conf" checked> Concluir a conferência dos pedidos com preço (ficam aprovados e prontos para enviar)</label>'+D.campoD('Justificativa (opcional)','<textarea class="ent" id="cmf-just" maxlength="500"></textarea>'),'Fechar');return true}
    return true}
  if(b.dataset.cad){var c2=b.dataset.cad.split('|'),r2=est.cad;
    if(c2[0]==='forn-novo')dlgFornNovo();else if(c2[0]==='prod-novo')dlgProd(null);
    else if(c2[0]==='forn')dlgForn(r2.fornecedores.find(function(x){return x.id===c2[1]}));
    else if(c2[0]==='prod')dlgProd(r2.produtos.find(function(x){return x.id===c2[1]}));
    else if(c2[0]==='preco')dlgPreco(r2.produtos.find(function(x){return x.id===c2[1]}));
    return true}
  if(b.dataset.cpCard){var c=b.dataset.cpCard.split('|');if(c[0]==='compras-pedidos'){var urg=c[1]==='urgentes';var sol=c[1]==='solicitacoes';est.filtro.etapa=urg?'abertos':sol?'aguardando_compras':c[1]||'abertos';est.filtro.prioridade=urg?'urgente':'';est.filtro.origem=sol?'solicitacao':'';est.lista=null}if(c[0]==='compras-pag'){est.pagSit=c[1]||'abertas'}D.ir(c[0]);return true}
  if(b.dataset.cpPed){if(e)e.preventDefault();abrirFicha(b.dataset.cpPed);return true}
  if(b.dataset.cpA){acao(b.dataset.cpA);return true}
  if(b.dataset.cpArq){D.abrirArquivo(b.dataset.cpArq,function(i){return api('arquivo',{arquivo_id:i})});return true}
  if(b.dataset.cpEsc){var o=est.ficha.orcamentos.find(function(x){return x.id===b.dataset.cpEsc});var menor=Math.min.apply(null,est.ficha.orcamentos.map(function(x){return x.valor}));
    opcoes().then(function(){var caro=o.valor>menor+0.005,excl=!o.fornecedor_id&&exclusivos(itensAtivos(est.ficha));
      dlg('Escolher orçamento','f-cp-esc','<p>'+esc(o.fornecedor)+' · '+R(o.valor)+'</p>'+(caro||excl?caixaJust('es-just',caro&&excl?'Justificativa (não é o mais barato e há item exclusivo de um fornecedor comprado em loja ou marketplace sem cadastro)':caro?'Justificativa (não é o mais barato)':ROT_EXCL,true):'<input type="hidden" id="es-just" value="">'),'Escolher',' data-oid="'+o.id+'"')});return true}
  if(b.dataset.cpDec){var d=b.dataset.cpDec.split('|');var it=(est.aprov&&est.aprov.itens||[]).find(function(x){return x.id===d[1]})||{};est.ficha=est.ficha||null;
    dlg(d[0]==='aprovar'?'Aprovar a compra '+it.num:d[0]==='recusar'?'Recusar a compra '+it.num:'Autorizar a compra '+it.num,'f-cp-dec','<p>'+esc(it.unidade||'')+' · '+esc(it.fornecedor||'')+' · '+R(it.valor||0)+'</p>'+orcLinha(it)+(d[0]==='aprovar'?justAprov(it,it.aprovo_como):D.campoD(d[0]==='recusar'?'Motivo':'Justificativa (o sócio vê)','<textarea class="ent" id="dec-just" maxlength="500"></textarea>')),d[0]==='aprovar'?'Aprovar':d[0]==='recusar'?'Recusar':'Autorizar',' data-cpdec="'+d[0]+'" data-cppid="'+d[1]+'"');return true}
  if(b.dataset.cpPagar){var x=b.dataset.rot?{rot:b.dataset.rot,valor:Number(b.dataset.cpv),pago:Number(b.dataset.pago),ped:b.dataset.ped,forma:b.dataset.forma}:(function(){var y=est.ficha.parcelas.find(function(z){return z.id===b.dataset.cpPagar});return {rot:est.ficha.pedido.num+' · '+(y.tipo==='entrada'?'Entrada':y.tipo==='saldo'?'Saldo':y.n+'/'+y.de),valor:y.valor,pago:y.pago,ped:est.ficha.pedido.id,forma:y.forma}})();abrePagar(b.dataset.cpPagar,x);return true}
  if(b.id==='cn-mais'){colheNovo();est.novo.linhas.push({produto_id:'',descricao:'',qtd:''});pintaNovo();var ss=document.querySelectorAll('.cn-prod');if(ss.length)ss[ss.length-1].focus();return true}
  if(b.dataset.cnRem!==undefined){colheNovo();est.novo.linhas.splice(+b.dataset.cnRem,1);pintaNovo();return true}
  if(b.id==='cn-rasc'){salvaNovo(false);return true}
  if(b.id==='cn-env'){salvaNovo(true);return true}
  if(b.id==='pg-solic'){var ids=[].map.call(document.querySelectorAll('[data-pg-sel]:checked'),function(i){return i.dataset.pgSel});if(!ids.length){D.avisar('Marque as parcelas.');return true}envia('solicitar_pagamento',{parcelas:ids},true);return true}
  if(b.matches&&b.matches('tr.lp[data-cp-ped]')){abrirFicha(b.dataset.cpPed);return true}
  return false;
});
document.addEventListener('change',function(e){
  var t=e.target; if(!t||!t.id&&!t.dataset) return;
  if(t.classList&&t.classList.contains('cn-prod')){colheNovo();pintaNovo();var tr=document.querySelector('tr[data-cn-l="'+t.closest('tr').dataset.cnL+'"]');var f=tr&&(tr.querySelector('.cn-desc')||tr.querySelector('.cn-qtd'));if(f)f.focus();return}
  if(t.id==='cn-forn'){colheNovo();var nn=est.novo;nn.forn=t.value;
    /* mantém o que já tem quantidade; fornecedor com produtos cadastrados: a lista dele vem pronta, só falta a quantidade */
    nn.linhas=nn.linhas.filter(function(l){var p=prodId(l.produto_id);return String(l.qtd||'').trim()&&(l.produto_id===LIVRE||!p||!t.value||p.forn===t.value)});
    if(t.value){var ja={};nn.linhas.forEach(function(l){ja[l.produto_id]=1});prodsDe(t.value).filter(function(p){return p.regularizado&&!ja[p.id]}).forEach(function(p){nn.linhas.push({produto_id:p.id,descricao:'',qtd:''})})}
    if(!nn.linhas.length)nn.linhas.push({produto_id:'',descricao:'',qtd:''});pintaNovo();return}
  if(t.id==='pri-sel'){var pm=$('#pri-mot-cx');if(pm)pm.hidden=t.value!=='urgente';return}
  if(t.id==='cpl-etapa'||t.id==='cpl-un'||t.id==='cpl-pri'){est.filtro.prioridade=$('#cpl-pri').value;est.filtro.etapa=$('#cpl-etapa').value;est.filtro.unidade_id=$('#cpl-un').value;est.lista=null;abrirLista();return}
  if(t.id==='pg-sit'){est.pagSit=t.value;abrirPag();return}
  if(t.id==='cf-forn'&&est.ficha){var cx=$('#cf-just-cx');if(cx)cx.hidden=!(t.value===DIV&&est.ficha.pedido.fornecedor_id!==DIV&&exclusivos(itensAtivos(est.ficha)));return}
  if((t.id==='dv-forn'||(t.dataset&&t.dataset.div))&&est.ficha){var dx=$('#dv-just-cx');if(dx){var sel=[].map.call(document.querySelectorAll('[data-div]:checked'),function(i){return i.dataset.div});
    dx.hidden=!($('#dv-forn').value===DIV&&exclusivos(est.ficha.itens.filter(function(i){return sel.indexOf(i.id)>=0&&i.produto_id}).map(function(i){return i.produto_id})))}return}
  if(t.id==='cm-un'){est.mesUn=t.value;pintaMes();return}
  if(t.id==='cad-forn'){est.cadForn=t.value;pintaCad();return}
  if(t.name==='cpr-tipo'){var cx=$('#cpr-forn-cx');if(cx)cx.hidden=t.value==='livre';return}
});
var tB,tN;document.addEventListener('input',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('cn-qtd')){recalcNovo(e.target.closest('tr'));return}if(e.target&&e.target.matches&&e.target.matches('[data-cm-q]')){recalcMes();return}if(e.target&&e.target.id==='pg-valor'){pgAcima();return}if(e.target&&e.target.id==='cpl-busca'){clearTimeout(tB);tB=setTimeout(function(){est.filtro.busca=e.target.value;est.lista=null;abrirLista()},400)}});
document.addEventListener('click',function(e){var tm=e.target.closest&&e.target.closest('tr.lp[data-cm-id],tr.lp[data-cm-un]');if(tm&&!e.target.closest('button,a,input')){if(tm.dataset.cmId)abrirMes(tm.dataset.cmId);else{est.mesUn=tm.dataset.cmUn;pintaMes()}return}
  var tr=e.target.closest&&e.target.closest('tr.lp[data-cp-ped]');if(tr&&!e.target.closest('button,a,input')){abrirFicha(tr.dataset.cpPed)}});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-cp-ped]')){e.preventDefault();abrirFicha(e.target.dataset.cpPed)}});

/* abertura por unidade (0139): Operações, Administrador e Compras usam sempre; os outros, só nas unidades liberadas (o servidor também barra) */
function g(fn){return function(){var a=arguments,t=this,eu=D.eu();if(pode('comp_cadastrar')||(eu&&eu.comp_liberado))return fn.apply(t,a);
  var tela=D.estado.tela;return Promise.resolve(eu&&eu.comp_acesso).then(function(ok){if(ok)return fn.apply(t,a);if(D.estado.tela===tela)$('#tela').innerHTML=tit('Compras e estoque')+'<p class="vazio">Módulo em teste. Em breve disponível.</p>'})}}
D.compGate=g;
abrirInicio=g(abrirInicio);abrirNovo=g(abrirNovo);abrirLista=g(abrirLista);abrirAprov=g(abrirAprov);abrirPag=g(abrirPag);abrirMeses=g(abrirMeses);abrirCad=g(abrirCad);abrirFicha=g(abrirFicha);abrirMes=g(abrirMes);
M.telas.compras={render:function(){},abrir:abrirInicio};
M.telas['compras-novo']={render:function(){if(est.novo&&est.op)pintaNovo()},abrir:abrirNovo};
M.telas['compras-pedidos']={render:function(){$('#tela').innerHTML=pintaLista()},abrir:abrirLista};
M.telas['compras-aprov']={render:function(){},abrir:abrirAprov};
M.telas['compras-pag']={render:function(){},abrir:abrirPag};
M.telas['compras-mes']={render:function(){},abrir:abrirMeses};
M.telas['compras-cad']={render:function(){if(est.cad)pintaCad()},abrir:abrirCad};
M.rotas.push([/^compra\/([0-9a-f-]{36})$/i,function(m,s){abrirFicha(m[1],s)}]);
M.rotas.push([/^compra-mes\/([0-9a-f-]{36})$/i,function(m,s){abrirMes(m[1],s)}]);
})();
