/* Produtos e preços (Cadastros): fornecedores, produtos, tabela de preços por data e histórico de alterações.
   Quem vê: quem vê pedidos. Quem muda: Operações e Administrador (o servidor confere). Toda mudança pede justificativa. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc;
function api(a,d){return D.api(a,d,D.precosApi)}
var est={d:null,hist:null,lab:'CP',aberto:'',dlg:null,modo:'geral',filtro:''};
var TELAS={precos:'geral',fornecedores:'lista',fornecedor:'ficha'};
function pinta(){var m=TELAS[D.estado.tela];if(!m)return;est.modo=m;$('#tela').innerHTML=m==='lista'?D.forn.lista(est.d):tela();if(m==='ficha'&&est.d)D.forn.ficha(forn(est.lab))}

function vigente(p){var h=est.d.hoje;return p.precos.filter(function(v){return v.de<=h})[0]||null}
function futuro(p){var h=est.d.hoje,f=p.precos.filter(function(v){return v.de>h});return f[f.length-1]||null}
function prod(id){return est.d.produtos.filter(function(p){return p.id===id})[0]}
function forn(id){return est.d.labs.filter(function(l){return l.id===id})[0]}
function labsVis(){return est.d.labs.filter(function(l){return l.id!=='DIV'})}
function btn(txt,attr,sec){return '<button type="button" class="botao mini'+(sec?' sec':'')+'" '+attr+'>'+txt+'</button>'}

function tela(){
  var d=est.d, naFicha=est.modo==='ficha', ed=d&&d.pode_editar&&naFicha;
  var fx=d&&forn(est.lab);
  var h=naFicha?'<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="fornecedores">Fornecedores</button><span aria-hidden="true">›</span><span>'+esc(fx?fx.nome:'')+'</span></nav>'+D.titulo(fx?fx.nome:'Fornecedor',ed?'<button type="button" class="botao" data-pr-prod="">Novo produto</button><button type="button" class="botao sec" data-pr-forn="'+esc(est.lab)+'">Editar nome, CNPJ e prazo</button>':'','')
    :D.titulo('Produtos e preços','','Só consulta. Para mudar um preço, abra o fornecedor em Fornecedores.');
  if(!d) return h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';
  var f=forn(est.lab)||d.labs[0]; est.lab=f.id;
  if(naFicha) h+='<div id="forn-extra"></div><h2>Produtos e preços</h2>';
  else h+='<div class="filtros">'+D.campo('Fornecedor','<select class="sel" id="pr-lab">'+D.opt('','Todos os fornecedores',est.filtro)+labsVis().map(function(l){return D.opt(l.id,l.nome+(l.ativo?'':' (inativo)'),est.filtro)}).join('')+'</select>')+'</div>';
  var qual=naFicha?est.lab:est.filtro, comForn=!naFicha&&!qual, nc=comForn?7:6;
  var l=d.produtos.filter(function(p){return !qual||p.lab===qual});
  if(comForn) l=l.slice().sort(function(a,b){return a.descricao.localeCompare(b.descricao,'pt-BR')});
  h+='<div class="tabela cartoes"><table><thead><tr><th>Produto</th>'+(comForn?'<th>Fornecedor</th>':'')+'<th class="r">Preço atual</th><th>Vale desde</th><th>Próximo preço</th><th>Situação</th><th class="r">Ações</th></tr></thead><tbody>';
  if(!l.length) h+='<tr><td colspan="'+nc+'" class="vazio">Nenhum produto cadastrado.</td></tr>';
  l.forEach(function(p){
    var v=vigente(p), n=futuro(p);
    h+='<tr><td class="c1"><b>'+esc(p.descricao)+'</b></td>'+(comForn?'<td class="cl"><span class="rot-m">Fornecedor </span>'+esc((forn(p.lab)||{}).nome||p.lab)+'</td>':'')+
      '<td class="cl r num"><span class="rot-m">Preço atual </span>'+(v?D.R(Number(v.valor)):'<span class="vermelho">sem preço</span>')+'</td>'+
      '<td class="cl num"><span class="rot-m">Vale desde </span>'+(v?D.dt(v.de):'—')+'</td>'+
      '<td class="cl"><span class="rot-m">Próximo </span>'+(n?D.R(Number(n.valor))+' em '+D.dt(n.de):'—')+'</td>'+
      '<td class="cl"><span class="rot-m">Situação </span>'+(p.ativo?'Ativo':'<span class="fraco">Inativo</span>')+'</td>'+
      '<td class="c2 r">'+btn(est.aberto===p.id?'Fechar':'Preços ('+p.precos.length+')','data-pr-ver="'+esc(p.id)+'"',true)+(ed?' '+btn('Novo preço','data-pr-preco="'+esc(p.id)+'"')+' '+btn('Editar','data-pr-prod="'+esc(p.id)+'"',true):'')+'</td></tr>';
    if(est.aberto===p.id) h+='<tr><td colspan="'+nc+'">'+(p.precos.length?p.precos.map(function(x){
      return '<div>'+D.dt(x.de)+' · <b>'+D.R(Number(x.valor))+'</b> · '+esc(x.obs||'sem observação')+(x.por?' · lançado por '+esc(x.por):'')+(ed?' '+btn('Retirar','data-pr-del="'+esc(x.id)+'"',true):'')+'</div>'}).join(''):'<span class="fraco">Nenhum preço cadastrado.</span>')+'</td></tr>';
  });
  h+='</tbody></table></div>';
  h+='<details class="recolhe"><summary><h2>Histórico de alterações</h2></summary><div class="tabela cartoes"><table><thead><tr><th>Quando</th><th>Quem</th><th>O que mudou</th><th>Justificativa</th></tr></thead><tbody>';
  if(!est.hist) h+='<tr><td colspan="4" class="vazio">Carregando…</td></tr>';
  else if(!est.hist.length) h+='<tr><td colspan="4" class="vazio">Nenhuma alteração registrada.</td></tr>';
  else est.hist.forEach(function(e){
    h+='<tr><td class="c1 num">'+D.dtHora(e.em)+'</td><td class="cl"><span class="rot-m">Quem </span>'+esc(D.porHist(e.por)||e.por||'—')+'</td><td class="cl"><span class="rot-m">Mudou </span>'+esc(descreve(e))+'</td><td class="cl"><span class="rot-m">Justificativa </span>'+esc(e.justificativa||'—')+'</td></tr>'});
  return h+'</tbody></table></div></details>';
}
function descreve(e){
  var a=e.antes||{}, b=e.depois||{}, x=e.depois||e.antes||{};
  var acao={insert:'Cadastrado',update:'Alterado',delete:'Retirado'}[e.acao]||e.acao;
  if(e.tabela==='preco'){
    var s=acao+' preço de '+(e.produto||'produto')+' ('+(e.lab||'')+') a partir de '+D.dt(x.de)+': ';
    return s+(e.acao==='update'&&Number(a.valor)!==Number(b.valor)?D.R(Number(a.valor))+' → '+D.R(Number(b.valor)):D.R(Number(x.valor)));
  }
  var nome=e.tabela==='produto'?'produto':'fornecedor', campos={descricao:'nome',nome:'nome',ativo:'ativo',cnpj:'CNPJ',prazo_envio_dias:'prazo de envio'};
  var m=e.acao==='update'?Object.keys(campos).filter(function(k){return k in b&&a[k]!==b[k]}).map(function(k){return campos[k]+': '+valTxt(a[k])+' → '+valTxt(b[k])}).join('; '):'';
  return acao+' '+nome+' '+(x.descricao||x.nome||'')+(m?' ('+m+')':'');
}
function valTxt(v){return v===true?'sim':v===false?'não':(v==null||v===''?'—':String(v))}

async function carrega(){
  // lista e histórico saem juntos (antes um esperava o outro); a tela é pintada na mesma ordem de antes.
  // Duas aberturas seguidas aproveitam a mesma chamada que ainda está em andamento (DH.api), sem pedir em dobro.
  var pH=api('precos_historico'); pH.catch(function(){});
  try{
    est.d=await api('precos_lista'); pinta();
    est.hist=(await pH).itens; if(TELAS[D.estado.tela]!=='lista') pinta();
  }catch(x){if(TELAS[D.estado.tela]) $('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}
function dialogo(titulo,campos,rotulo,envia){
  est.dlg=envia;
  D.abrirDlg(titulo,'<form id="f-pr" novalidate><div class="dlg-corpo">'+campos+
    D.campoD('Justificativa','<textarea class="ent" id="pr-just" maxlength="500" placeholder="Por que está fazendo esta alteração?"></textarea>')+'<div id="dlg-erro"></div></div>'+
    '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao">'+rotulo+'</button></div></form>');
}
function inp(id,val,extra){return '<input class="ent" id="'+id+'" value="'+esc(val==null?'':val)+'" '+(extra||'')+'>'}
function ativoSel(v){return D.campoD('Situação','<select class="sel" id="pr-ativo">'+D.opt('1','Ativo',v?'1':'0')+D.opt('0','Inativo',v?'1':'0')+'</select>')}

M.telas.precos={render:pinta,abrir:function(){est.aberto='';carrega()}};
M.telas.fornecedores={render:pinta,abrir:function(){pinta();carrega()}};
M.telas.fornecedor={render:pinta,abrir:function(){carrega()}};
function abrirForn(id,sem){est.lab=id;est.aberto='';D.estado.tela='fornecedor';D.estado.menu='fornecedores';D.marcaMenu();if(!sem)D.navega('#fornecedor/'+id);window.scrollTo(0,0);$('#tela').innerHTML='<p class="vazio">Carregando…</p>';carrega()}
M.rotas.push([/^fornecedor\/([A-Za-z0-9]{2,10})$/,function(m,sem){abrirForn(m[1],sem)}]);
M.mudancas.push(function(t){if(t.id==='pr-lab'){est.filtro=t.value;est.aberto='';pinta()}});
M.cliques.push(function(b){
  var ds=b.dataset;
  if(ds.forn!==undefined){abrirForn(ds.forn);return true}
  if(ds.prVer!==undefined){est.aberto=est.aberto===ds.prVer?'':ds.prVer;pinta();return true}
  if(ds.prPreco!==undefined){var p=prod(ds.prPreco);
    dialogo('Novo preço — '+p.descricao,D.campoD('Vale a partir de',inp('pr-de',est.d.hoje,'type="date"'))+D.campoD('Preço (R$)',inp('pr-valor','','inputmode="decimal" autocomplete="off"'))+D.campoD('Observação (opcional)',inp('pr-obs','','maxlength="300" placeholder="Ex.: tabela enviada pelo laboratório"')),'Gravar preço',
      function(){return api('preco_salvar',{produto_id:p.id,de:$('#pr-de').value,valor:D.numBR($('#pr-valor').value),obs:$('#pr-obs').value,justificativa:$('#pr-just').value})});return true}
  if(ds.prDel!==undefined){dialogo('Retirar preço da tabela','<p class="fraco">Use para corrigir um lançamento errado. Ele continua no histórico.</p>','Retirar',
      function(){return api('preco_excluir',{id:ds.prDel,justificativa:$('#pr-just').value})});return true}
  if(ds.prProd!==undefined){var q=ds.prProd?prod(ds.prProd):null;
    dialogo(q?'Editar produto':'Novo produto',(q?'':D.campoD('Fornecedor','<select class="sel" id="pr-flab">'+labsVis().map(function(l){return D.opt(l.id,l.nome,est.lab)}).join('')+'</select>'))+
      D.campoD('Nome do produto',inp('pr-desc',q?q.descricao:'','maxlength="300"'))+ativoSel(q?q.ativo:true),'Gravar',
      function(){return api('produto_salvar',{id:q?q.id:null,laboratorio_id:q?q.lab:$('#pr-flab').value,descricao:$('#pr-desc').value,ativo:$('#pr-ativo').value==='1',justificativa:$('#pr-just').value})});return true}
  if(ds.prForn!==undefined){var f=ds.prForn?forn(ds.prForn):null;
    dialogo(f?'Editar fornecedor':'Novo fornecedor',D.campoD('Nome',inp('pr-nome',f?f.nome:'','maxlength="120"'))+(f?'':D.campoD('Sigla (2 a 6 letras)',inp('pr-sigla','','maxlength="6"')))+
      D.campoD('CNPJ (opcional)',inp('pr-cnpj',f?f.cnpj:'','inputmode="numeric"'))+D.campoD('Prazo de envio (dias)',inp('pr-prazo',f?f.prazo:30,'inputmode="numeric"'))+ativoSel(f?f.ativo:true),'Gravar',
      function(){return api('fornecedor_salvar',{id:f?f.id:null,sigla:f?null:$('#pr-sigla').value,nome:$('#pr-nome').value,cnpj:$('#pr-cnpj').value,prazo:$('#pr-prazo').value,ativo:$('#pr-ativo').value==='1',justificativa:$('#pr-just').value})});return true}
  return false;
});
M.envios.push(function(e){
  if(e.target.id!=='f-pr') return false;
  e.preventDefault();
  var bt=e.target.querySelector('button[type=submit]'), t=bt.textContent; bt.disabled=true; bt.textContent='Gravando…';
  est.dlg().then(function(r){D.fecharDlg();D.avisar(r.mensagem||'Gravado.');carrega()}).catch(function(x){bt.disabled=false;bt.textContent=t;D.erroDlg(x)});
  return true;
});
})();
