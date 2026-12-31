/* Usuários, perfis e cargos (Cadastros). Acesso final de uma pessoa = perfil + liberações - bloqueios, dentro das unidades dela.
   Quem vê: permissão usr_ver. Quem muda: usr_gerir. Toda mudança pede justificativa e fica no histórico. Chama a função usuarios-api. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s,r){return (r||document).querySelector(s)}, esc=D.esc, pedeJust=D.pedeJust;
function api(a,d){return D.api(a,d,D.usuariosApi)}
function apiLib(a,d){return D.api(a,d,D.usuariosApi.replace('usuarios-api','acesso-liberacao'))}
var est={pend:null,cat:null,lista:null,busca:'',fPerfil:'',fSit:'ativos',f:null,ed:null,ped:null};

// uma pessoa só: quem tem ficha em Pessoas abre por lá; só login sem cadastro abre a ficha de acesso
function abreUsuarioOuPessoa(email){
  var u=((est.lista&&est.lista.usuarios)||[]).filter(function(x){return x.email===email})[0];
  if(u&&u.pessoa_id&&D.abrirPessoa) D.abrirPessoa(u.pessoa_id); else abrirUsuario(email);
}
var EXPLICA={"loc_gerir":"Locação, para Operações: corrigir os dados do contrato, lançar pagamentos, informar imposto, abrir e concluir solicitações.","loc_pagar":"Locação, para o financeiro: ver os contratos, anexar boleto e comprovante, lançar os pagamentos e confirmar a forma de pagamento.","loc_contab":"Locação, para a contabilidade: ver contratos e pagamentos, informar imposto retido, DARF e EFD-Reinf, e fazer análises e solicitações.","loc_fiscal":"Locação, para o fiscal: ver contratos e pagamentos e informar imposto retido, DARF e EFD-Reinf.","doc_processos":"Vigilância Sanitária e Conselhos Profissionais: processos com VISA, conselhos, ANVISA e prefeitura, com prazos e arquivos. Só funciona para Operações e administrador.","doc_ver":"Ver os documentos regulatórios das unidades da pessoa: página inicial do módulo, Unidades, Vencimentos, ficha e arquivos.","doc_enviar":"Enviar documentos pela unidade: anexar, informar protocolo ou \u201cnão possuo\u201d, datas e textos, e enviar para análise.","doc_conferir":"Conferir os documentos: aprovar, incompleto, não aceitar, avisos à unidade, observação interna, renomear e mover arquivo, cobrar.","doc_gerir":"Prazo geral, mensagens gerais e anexar o cartão CNPJ e o contrato social.","doc_acrescentar":"Acrescentar arquivo aos documentos das unidades, sem aprovar, alterar ou apagar nada. O nome ganha “FISCAL - ” e Operações é avisada para analisar. Para o setor fiscal.","doc_consulta":"Só a tela Consulta (contrato social, alvarás e contrato de locação), somente leitura. Para o consultor externo.","usr_ver":"Ver a lista de pessoas com acesso, os perfis e os cargos. Não deixa alterar nada.","usr_gerir":"Dar e tirar acesso, mudar perfil, cargo, unidades e ajustes de qualquer pessoa, redefinir senha e liberar os pedidos de acesso.","usr_vercomo":"Entrar no sistema “como” outra pessoa, só para olhar o que ela vê. Nada é gravado nesse modo.","cad_ver":"Ver os cadastros de unidades, pessoas, fornecedores e termos.","cad_editar":"Alterar os dados de unidades, pessoas e fornecedores e anexar documentos de cadastro.","cad_juntar":"Juntar duas fichas da mesma pessoa em uma só.","ped_ver":"Ver a lista e a ficha dos pedidos, com notas fiscais, boletos, pagamentos, termos e anexos. Sem isto a pessoa não vê pedido nenhum. Hoje isto inclui os valores e as notas.","ped_criar":"Criar pedido novo e enviar ao laboratório, ou criar o pedido a partir de uma receita assinada.","ped_editar":"Alterar um pedido: itens, datas, observações, recebimento, situação de pagamento e número da nota. Também reabrir pedido.","ped_excluir":"Cancelar ou excluir um pedido.","anexar":"Anexar arquivos: comprovante de pagamento, receita assinada e outros documentos.","baixa":"Corrigir parcelas: desfazer o pagamento informado, editar ou cancelar parcela. (Pagamento só é informado com comprovante; a baixa de verdade é feita pela Omie.)","cobrar":"Registrar a cobrança ao laboratório e gerar a mensagem de cobrança.","exportar":"Baixar relatórios em planilha. AINDA NÃO FUNCIONA: marcar ou desmarcar não muda nada hoje.","ped_atender":"Ser o Compras nas solicitações de receita: enviar para assinar, devolver e criar o pedido.","ped_solicitar":"Abrir uma solicitação de receita para o Compras (a unidade pede os produtos do mês).","rec_ver":"Ver as receitas e os termos.","rec_gerar":"Gerar a receita (do mês ou por paciente), ajustar as quantidades e baixar o documento.","rec_excluir":"Excluir uma receita que ainda está em rascunho.","robos":"Atualizar à mão a planilha do laboratório e o rastreio das entregas.","notas":"Ver as notas fiscais e os pedidos de venda do pedido (números, arquivos e diferenças). Sem esta permissão somem as notas, os arquivos delas e as diferenças.","pagamentos":"Ver os pagamentos, parcelas, boletos e comprovantes do pedido. Sem esta permissão somem os pagamentos, as parcelas, os boletos e os comprovantes.","rastreio":"Usar os botões Rastrear agora e Abrir na Quality na ficha do pedido do Centro Paulista com nota fiscal. A situação da entrega aparece para todos, com ou sem esta permissão.","valores":"Ver os valores em R$. Sem esta permissão os valores aparecem como “—”, e a tabela de preços fica fechada."};
function explica(k){return EXPLICA[k]?'<br><em class="exp">'+esc(EXPLICA[k])+'</em>':''}
// o perfil Superadministrador só aparece para escolher se quem está mexendo também é superadministrador (ou já é o perfil atual)
function ehSuper(){var e=D.eu();return !!(e&&(e.papeis||[e.papel]).indexOf('operacoes')>=0)}
function perfisSel(atual){return est.cat.perfis.filter(function(p){return p.chave!=='operacoes'||ehSuper()||p.id===atual})}
function pode(p){var e=D.eu();return !!(e&&(e.permissoes||[]).indexOf(p)>=0)}
function perfilPor(id){var l=(est.cat&&est.cat.perfis)||[];return l.filter(function(p){return p.id===id})[0]}
function setDe(l){var s={};(l||[]).forEach(function(k){s[k]=1});return s}
var ORG=[
  {g:'Pedidos',blocos:[{t:'',itens:[['ped_ver',['valores','notas','pagamentos','rastreio']],['ped_criar'],['ped_editar'],['ped_excluir'],['anexar']]}]},
  {g:'Pagamento',blocos:[{t:'',itens:[['baixa']]}]},
  {g:'Cobrança',blocos:[{t:'',itens:[['cobrar']]}]},
  {g:'Receitas e solicitações',blocos:[{t:'',itens:[['rec_ver',['rec_gerar','rec_excluir']],['ped_solicitar'],['ped_atender']]}]},
  {g:'Rotinas',blocos:[{t:'',itens:[['robos']]}]},
  {g:'Documentos regulatórios',blocos:[{t:'',itens:[['doc_ver',['doc_enviar','doc_conferir','doc_gerir','doc_acrescentar']],['doc_consulta'],['doc_processos']]},{t:'Locação (só para quem vê todas as unidades; marque uma)',itens:[['loc_gerir'],['loc_pagar'],['loc_contab'],['loc_fiscal']]}]},
  {g:'Cadastros',blocos:[{t:'',itens:[['cad_ver',['cad_editar','cad_juntar']]]}]},
  {g:'Acesso',blocos:[{t:'',itens:[['usr_ver',['usr_gerir']],['usr_vercomo']]}]}];
// dependências: cada subpermissão depende da permissão de cima. Desmarcar a de cima desmarca as de baixo; marcar uma de baixo marca a de cima.
var FILHOS={},PAI={};ORG.forEach(function(og){og.blocos.forEach(function(b){b.itens.forEach(function(x){if(x[1]){FILHOS[x[0]]=x[1];x[1].forEach(function(f){PAI[f]=x[0]})}})})});
function dependentes(s,k,lig){if(lig){if(PAI[k])s[PAI[k]]=1}else (FILHOS[k]||[]).forEach(function(f){delete s[f]})}
// organiza as permissões do catálogo: grupos > blocos > permissão (nível 0) e subpermissões (nível 1, recuadas)
function grupos(){
  var cat={};est.cat.permissoes.forEach(function(p){cat[p.codigo]=p});var usada={},g=[];
  ORG.forEach(function(og){
    var it=[];
    og.blocos.forEach(function(b){var primeiro=true;b.itens.forEach(function(x){
      [x[0]].concat(x[1]||[]).forEach(function(k,i){var p=cat[k];if(!p)return;usada[k]=1;
        it.push(Object.assign({},p,{nivel:i?1:0,bloco:primeiro?b.t:''}));primeiro=false})})});
    if(it.length) g.push({nome:og.g,itens:it});
  });
  var resto=est.cat.permissoes.filter(function(p){return !usada[p.codigo]});
  if(resto.length) g.push({nome:'Outras',itens:resto.map(function(p){return Object.assign({},p,{nivel:0,bloco:''})})});
  return g;
}
function nPerm(s){return Object.keys(s).length}
async function carregaCat(p){est.cat=await (p||api('acesso_catalogo'))}
// dispara junto (as chamadas não dependem umas das outras) e espera na mesma ordem de antes: o primeiro erro continua sendo o mesmo
function jaPede(p){p.catch(function(){});return p}
function erroTela(x,tela){if(D.estado.tela===tela&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>';else if(x.status===403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
function nomeUn(id){var u=(est.cat.unidades||[]).filter(function(x){return x.id===id})[0];return u?u.nome:''}
function lblPerm(){return '<span class="fraco">marque para liberar, desmarque para bloquear</span>'}

function mostraSenha(r,email){
  // 27/12/2026 (decisão do dono): mensagem de convite pronta para copiar; o sistema não envia nada sozinho
  var msg='';
  if(r.senha_provisoria&&email){
    var end=location.origin+location.pathname.replace(/[^/]*$/,'');
    msg='Olá! O seu acesso ao Sistema de Operações da Dr. Hair está pronto.\n\nEndereço: '+end+'\nE-mail: '+email+'\nSenha provisória: '+r.senha_provisoria+'\n\nNo primeiro acesso, toque em \u201cPrimeiro acesso? Escolha a sua senha\u201d, digite o e-mail, a senha provisória e crie a sua senha (mínimo de 10 caracteres, com letras e números). Depois toque em \u201cPedir liberação do acesso\u201d e aguarde a liberação da Operações. Não compartilhe a senha com ninguém.';
  }
  D.abrirDlg('Senha provisória','<div class="dlg-corpo"><p>'+esc(r.mensagem)+'</p>'+(r.senha_provisoria?'<p class="nota">Esta senha aparece só agora. O sistema não envia nada: confira a mensagem abaixo, copie e entregue à pessoa por um canal seguro.</p><p><span class="segredo" id="us-senha-v">'+esc(r.senha_provisoria)+'</span></p>':'')+(msg?'<textarea class="txt-cob" id="us-msg" readonly rows="11" style="min-height:0;overflow:auto">'+esc(msg)+'</textarea>':'')+'</div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button>'+(msg?'<button type="button" class="botao" data-copiar="us-msg">Copiar mensagem</button>':'')+'</div>')
}

/* ---------- pedidos de acesso (primeiro acesso: a pessoa escolheu a senha, a Operações libera) ---------- */
function caixaPend(){
  var l=est.pend||[]; if(!l.length) return '';
  return '<div class="alerta" id="us-pend"><b>'+D.plural(l.length,'pedido de acesso aguardando liberação','pedidos de acesso aguardando liberação')+'</b><br><span class="fraco">Quem pediu escolheu a própria senha e só entra depois que você liberar. Confirme com a pessoa que foi ela mesma.</span>'+
    l.map(function(p){return '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px"><span><b>'+esc(p.nome)+'</b> · '+esc(p.email)+(p.perfil?' · '+esc(p.perfil):'')+'</span>'+
      '<button type="button" class="botao mini" data-lib-acesso="'+esc(p.email)+'" data-nome="'+esc(p.nome)+'">Liberar</button>'+
      '<button type="button" class="botao mini sec" data-rec-acesso="'+esc(p.email)+'" data-nome="'+esc(p.nome)+'">Recusar</button></div>'}).join('')+'</div>';
}
function loginsSemPessoa(filtro){
  var l=((est.lista&&est.lista.usuarios)||[]).filter(function(x){return !x.pessoa_id});
  if(filtro&&filtro.indexOf('p:')===0) l=l.filter(function(x){return x.ativo&&x.perfis.indexOf(filtro.slice(2))>=0});
  else if(filtro==='com') l=[];
  if(!l.length) return '';
  var t='<div class="tabela sem-borda cartoes lcad"><table><thead><tr><th>Login</th><th>E-mail</th><th>Perfil</th><th>Situação</th></tr></thead><tbody>'+l.map(function(x){return '<tr class="lp" data-usr="'+esc(x.email)+'" tabindex="0"><td class="c1"><b>'+esc(x.nome)+'</b></td><td class="cl">'+esc(x.email)+'</td><td class="cl">'+(esc(x.perfis.join(', '))||'<span class="fraco">—</span>')+'</td><td class="c2">'+D.tag(x.ativo?['Ativo','s']:['Desativado','n'])+'</td></tr>'}).join('')+'</tbody></table></div>';
  return D.secao('lg-sem','Logins sem pessoa ligada','contas compartilhadas ou de quem ainda não está em Pessoas','',t);
}
D.caixaPend=function(){return caixaPend()};
D.loginsSemPessoa=function(f){return loginsSemPessoa(f)};
function decideAcesso(acao,em,nome){
  var lib=acao==='liberar';
  pedeJust((lib?'Liberar acesso — ':'Recusar pedido — ')+nome,lib?'A pessoa passa a entrar com a senha que ela escolheu. Confirme que foi ela mesma quem pediu.':'O pedido é desfeito e a pessoa precisará pedir de novo.','',lib?'Liberar':'Recusar',function(j){return apiLib(acao,{email:em,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);D.carregaAcessos().then(function(){D.ir('pessoas',true)})})});
}

/* ---------- lista de usuários ---------- */
function telaLista(){
  var c=est.cat,d=est.lista;
  var h=D.titulo('Acessos ao sistema','',d?D.plural(d.usuarios.length,'acesso','acessos')+' · para dar acesso a alguém, cadastre a pessoa em Pessoas':'');
  h+=caixaPend();
  h+='<div class="filtros">'+D.campo('Buscar','<input class="busca" id="us-busca" type="search" placeholder="Nome ou e-mail" value="'+esc(est.busca)+'">','c-busca')+
    D.campo('Perfil','<select class="sel" id="us-fperfil">'+D.opt('','Todos',est.fPerfil)+(c?c.perfis.map(function(p){return D.opt(p.nome,p.nome,est.fPerfil)}).join(''):'')+'</select>')+
    D.campo('Situação','<select class="sel" id="us-fsit">'+D.opt('','Todos',est.fSit)+D.opt('ativos','Ativos',est.fSit)+D.opt('inativos','Desativados',est.fSit)+'</select>')+'</div>';
  if(!d||!c) return h+'<div class="tabela"><div class="vazio">Carregando os usuários…</div></div>';
  var q=String(est.busca||'').toLowerCase().trim();
  var l=d.usuarios.filter(function(u){
    if(est.fSit&&(est.fSit==='ativos')!==!!u.ativo) return false;
    if(est.fPerfil&&u.perfis.indexOf(est.fPerfil)<0) return false;
    return !q||(u.nome+' '+u.email).toLowerCase().indexOf(q)>=0});
  h+='<div class="tabela cartoes lcad"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Cargo</th><th>Perfil</th><th>Unidades</th><th>Ajustes</th><th>Último acesso</th><th>Situação</th></tr></thead><tbody>';
  if(!l.length) h+='<tr><td colspan="8" class="vazio">Ninguém com esses filtros.</td></tr>';
  l.forEach(function(u){
    var aj=(u.liberacoes||u.bloqueios)?(u.liberacoes?'<span class="selo s">'+D.plural(u.liberacoes,'liberação','liberações')+'</span> ':'')+(u.bloqueios?'<span class="selo n">'+D.plural(u.bloqueios,'bloqueio','bloqueios')+'</span>':''):'<span class="fraco">nenhum</span>';
    h+='<tr class="lp" data-usr="'+esc(u.email)+'" tabindex="0"><td class="c1"><b>'+esc(u.nome)+'</b></td>'+
      '<td class="cl"><span class="rot-m">E-mail </span>'+esc(u.email)+'</td>'+
      '<td class="cl'+(u.cargo?'':' vz')+'"><span class="rot-m">Cargo </span>'+(esc(u.cargo)||'<span class="fraco">—</span>')+'</td>'+
      '<td class="cl"><span class="rot-m">Perfil </span>'+(esc(u.perfis.join(', '))||'<span class="fraco">—</span>')+'</td>'+
      '<td class="cl"><span class="rot-m">Unidades </span>'+(u.n_un===null?'Todas':D.plural(u.n_un||0,'unidade','unidades'))+'</td>'+
      '<td class="cl"><span class="rot-m">Ajustes </span>'+aj+'</td>'+
      '<td class="cl'+(u.ultimo_acesso?'':' vz')+'"><span class="rot-m">Último acesso </span>'+(u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'<span class="fraco">nunca</span>')+'</td>'+
      '<td class="c2">'+D.tag(u.ativo?['Ativo','s']:['Desativado','n'])+'</td></tr>'});
  return h+'</tbody></table></div>';
}
async function carregaLista(){
  est.lista=null; if(D.estado.tela==='usuarios') $('#tela').innerHTML=telaLista();
  var pCat=jaPede(api('acesso_catalogo')), pLista=jaPede(api('usuarios_lista')), pPend=pode('usr_gerir')?jaPede(apiLib('listar',{})):null;
  try{await carregaCat(pCat);est.lista=await pLista;if(pPend){try{est.pend=(await pPend).itens}catch(y){est.pend=null}}if(D.estado.tela==='usuarios')$('#tela').innerHTML=telaLista()}catch(x){erroTela(x,'usuarios')}
}

/* ---------- ficha do usuário ---------- */
function iniciaEdicao(){
  var f=est.f, pf=perfilPor(f.perfil_id);
  est.ed={cargo:f.usuario.cargo_id||'',perfil:f.perfil_id||(est.cat.perfis[0]||{}).id,todas:f.todas,unidades:f.unidades.slice(),cur:setDe(f.efetivo)};
  if(!pf) est.ed.cur=setDe(perfilPor(est.ed.perfil)?perfilPor(est.ed.perfil).permissoes:[]);
}
function baseEd(){var p=perfilPor(est.ed.perfil);return setDe(p?p.permissoes:[])}
function ajustesEd(){var b=baseEd(),a={};est.cat.permissoes.forEach(function(p){var k=p.codigo,c=!!est.ed.cur[k],bb=!!b[k];if(c&&!bb)a[k]='liberar';else if(!c&&bb)a[k]='bloquear'});return a}
function htmlPerm(){
  var b=baseEd(),cur=est.ed.cur,pg=pode('usr_gerir'),h='<p class="nota" style="padding:8px 16px 0">As permissões recuadas (↳) são partes da de cima e normalmente só funcionam com ela marcada.</p>';
  grupos().forEach(function(g){h+='<div class="grupo">'+esc(g.nome)+'</div>'+g.itens.map(function(p){
    var k=p.codigo,bb=!!b[k],cc=!!cur[k],cls=(cc&&!bb)?'mais':((!cc&&bb)?'menos':'');
    return (p.bloco?'<div class="subgrupo">'+esc(p.bloco)+'</div>':'')+'<label class="perm '+cls+(p.nivel?' filho':'')+'"><input type="checkbox" data-up="'+k+'"'+(cc?' checked':'')+(pg?'':' disabled')+'><span>'+esc(p.descricao)+explica(k)+'</span><small>'+(cls==='mais'?'liberado além do perfil':(cls==='menos'?'bloqueado do perfil':(bb?'do perfil':'')))+'</small></label>'}).join('')});
  return h;
}
function htmlResumo(){
  var a=ajustesEd(),mais=0,menos=0,pf=perfilPor(est.ed.perfil);
  Object.keys(a).forEach(function(k){if(a[k]==='liberar')mais++;else menos++});
  return '<span class="tag">Perfil '+esc(pf?pf.nome:'—')+'</span><span>+</span><span class="tag ok">'+D.plural(mais,'liberação','liberações')+'</span><span>−</span><span class="tag no">'+D.plural(menos,'bloqueio','bloqueios')+'</span><span>=</span><span class="tag w">'+nPerm(est.ed.cur)+' de '+est.cat.permissoes.length+' permissões</span>';
}
function htmlUnidades(){
  var e=est.ed,pg=pode('usr_gerir');
  return '<label class="campo chk"><input type="checkbox" id="us-todas"'+(e.todas?' checked':'')+(pg?'':' disabled')+'><span>Todas as unidades ('+est.cat.unidades.length+')</span></label>'+
    (e.todas?'':'<div class="us-uns">'+est.cat.unidades.map(function(u){return '<label class="chk-un"><input type="checkbox" data-uun="'+esc(u.id)+'"'+(e.unidades.indexOf(u.id)>=0?' checked':'')+(pg?'':' disabled')+'><span>'+esc(u.nome)+'</span></label>'}).join('')+'</div>');
}
function fichaUsuario(){
  var f=est.f,u=f.usuario,pg=pode('usr_gerir');
  var acs=pg&&u.email!==f.eu?'<button type="button" class="botao sec" id="us-senha">Redefinir senha</button><button type="button" class="botao sec" id="us-ativar">'+(u.ativo?'Desativar':'Reativar')+'</button>':'';
  var h='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="pessoas">Pessoas</button><span aria-hidden="true">›</span><span>'+esc(u.nome)+'</span></nav>';
  h+='<section class="fcab"><div class="l1"><h1>'+esc(u.nome)+'</h1>'+D.tag(u.ativo?['Ativo','s']:['Desativado','n'])+'<div class="ac">'+acs+'</div></div>'+
    '<dl class="kv">'+D.kvi('E-mail de acesso',esc(u.email))+(f.pessoa_id?D.kvi('Cadastro','<button type="button" class="link" data-pes="'+esc(f.pessoa_id)+'">Ver a pessoa</button>'):D.kvi('Cadastro','<span class="fraco">acesso sem cadastro de pessoa</span>'))+D.kvi('Último acesso',u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'<span class="fraco">nunca entrou</span>')+
    (f.outros_modulos.length?D.kvi('Outros módulos',esc(f.outros_modulos.map(function(o){return o.modulo+': '+o.papel+(o.unidade?' ('+o.unidade+')':'')}).join(' · '))):'')+'</dl></section>';
  return h+blocoAcesso();
}
function blocoAcesso(){
  var f=est.f,u=f.usuario,pg=pode('usr_gerir'),e=est.ed,h='';
  var ro=pg&&u.email!==f.eu?'':' disabled';
  var cargos=est.cat.cargos.filter(function(c){return c.ativo||c.id===e.cargo});
  var sA='<div class="cp"><div class="duas">'+D.campoD('Cargo ou função','<select class="ent" id="us-cargo"'+ro+'>'+D.opt('','Sem cargo',e.cargo)+cargos.map(function(c){return D.opt(c.id,c.nome,e.cargo)}).join('')+'</select>','o cargo sugere o perfil')+
    D.campoD('Perfil base','<select class="ent" id="us-perfil"'+ro+'>'+perfisSel(e.perfil).map(function(p){return D.opt(p.id,p.nome,e.perfil)}).join('')+'</select>')+'</div>'+
    '<div id="us-un">'+htmlUnidades()+'</div>'+(u.email===f.eu?'<p class="nota">Você não altera o próprio acesso. Peça a outra pessoa com essa permissão.</p>':'')+'</div>';
  h+=D.secao('us-acesso','Acesso','perfil, cargo e unidades','',sA);
  var sP='<div class="resumo-us" id="us-resumo">'+htmlResumo()+'</div><div class="tabela sem-borda us-perm" id="us-perm">'+htmlPerm()+'</div>'+
    (pg&&u.email!==f.eu?'<div class="cp"><div class="duas">'+D.campoD('Justificativa da mudança','<input class="ent" id="us-just" maxlength="500" placeholder="Ex.: sócio acompanha também o financeiro da rede">','obrigatória (mínimo de 5 letras)')+'</div><button type="button" class="botao" id="us-salvar">Salvar acesso</button> <span class="nota" id="us-msg"></span></div>':'');
  h+=D.secao('us-perms','Permissões desta pessoa',lblPerm(),'',sP);
  var ev=f.historico||[];
  h+=D.secao('us-hist','Histórico',D.plural(ev.length,'registro','registros'),'',ev.length?'<ul class="hist">'+ev.map(function(x){return '<li><span class="q">'+D.dtHora(x.em)+'</span><span class="t">'+esc(D.textoHist(x.texto))+(x.justificativa?' · <span class="fraco">'+esc(x.justificativa)+'</span>':'')+'</span><span class="o">'+esc(D.porHist(x.por||''))+'</span></li>'}).join('')+'</ul>':'<div class="cp"><span class="fraco">Nenhuma alteração registrada.</span></div>');
  return h;
}
async function abrirUsuario(email,sem){
  D.estado.tela='usuario'; D.estado.menu='usuarios'; D.marcaMenu(); if(!sem) D.navega('#usuario/'+encodeURIComponent(email));
  $('#tela').innerHTML='<p class="vazio">Carregando o usuário…</p>'; window.scrollTo(0,0);
  var pCat=est.cat?null:jaPede(api('acesso_catalogo')), pF=jaPede(api('usuario_ficha',{email:email}));
  try{if(pCat) await carregaCat(pCat); est.f=await pF; iniciaEdicao(); if(D.estado.tela==='usuario')$('#tela').innerHTML=fichaUsuario()}catch(x){erroTela(x,'usuario')}
}
function pintaPerm(){var a=$('#us-perm'),b=$('#us-resumo');if(a)a.innerHTML=htmlPerm();if(b)b.innerHTML=htmlResumo()}
async function salvarAcesso(){
  var j=($('#us-just').value||'').trim(),m=$('#us-msg'); if(j.length<5){m.textContent='Escreva a justificativa (pelo menos 5 letras).';return}
  var bt=$('#us-salvar'); bt.disabled=true; m.textContent='Gravando…';
  try{
    var r=await api('usuario_salvar_acesso',{email:est.f.usuario.email,cargo_id:est.ed.cargo||null,perfil_id:est.ed.perfil,todas:est.ed.todas,unidades:est.ed.unidades,ajustes:ajustesEd(),justificativa:j});
    D.avisar(r.mensagem); recarrega(est.f.usuario.email);
  }catch(x){bt.disabled=false;m.textContent=x.message}
}

/* ---------- perfis e cargos ---------- */
function iniciaPerfil(p){est.ped=p?{id:p.id,nome:p.nome,descricao:p.descricao||'',perms:setDe(p.permissoes),sistema:p.sistema,chave:p.chave,pessoas:p.pessoas}:{id:null,nome:'',descricao:'',perms:{},sistema:false,chave:null,pessoas:0}}
function htmlEditorPerfil(){
  var e=est.ped,fixo=e.chave==='operacoes',pg=pode('usr_gerir'),dis=(pg&&!fixo)?'':' disabled',h='';
  grupos().forEach(function(g){h+='<div class="grupo">'+esc(g.nome)+'</div>'+g.itens.map(function(p){return (p.bloco?'<div class="subgrupo">'+esc(p.bloco)+'</div>':'')+'<label class="perm'+(p.nivel?' filho':'')+'"><input type="checkbox" data-pp="'+p.codigo+'"'+(e.perms[p.codigo]?' checked':'')+dis+'><span>'+esc(p.descricao)+explica(p.codigo)+'</span><small></small></label>'}).join('')});
  return '<div class="cp"><div class="duas">'+D.campoD('Nome do perfil','<input class="ent" id="pf-nome" maxlength="60" value="'+esc(e.nome)+'"'+dis+'>')+D.campoD('Descrição','<input class="ent" id="pf-desc" maxlength="200" value="'+esc(e.descricao)+'"'+dis+'>','opcional')+'</div>'+
    (fixo?'<p class="nota">Este perfil tem todas as permissões e não muda. Duplique para criar um parecido.</p>':'')+'</div><div class="tabela sem-borda us-perm" id="pf-perm">'+h+'</div>'+
    '<div class="cp"><span class="tag w" id="pf-cont">'+nPerm(e.perms)+' de '+est.cat.permissoes.length+' permissões</span>'+(e.id&&e.pessoas?' <span class="nota">Usado por '+D.plural(e.pessoas,'pessoa','pessoas')+': a mudança vale para todas.</span>':'')+
    (pg&&!fixo?'<div class="duas" style="margin-top:10px">'+D.campoD('Justificativa','<input class="ent" id="pf-just" maxlength="500">','obrigatória')+'</div><button type="button" class="botao" id="pf-salvar">'+(e.id?'Salvar perfil':'Criar perfil')+'</button> <span class="nota" id="pf-msg"></span>':'')+'</div>';
}
// logins ativos com este perfil (se a lista ainda não chegou, usa a contagem do catálogo)
function nAtivos(p){if(!(est.lista&&est.lista.usuarios))return p.pessoas;return est.lista.usuarios.filter(function(x){return x.ativo&&x.perfis.indexOf(p.nome)>=0}).length}
function telaPerfis(){
  var c=est.cat,pg=pode('usr_gerir');
  var h=D.titulo('Perfis e cargos',pg?'<button type="button" class="btn pri" id="pf-novo">Novo perfil do zero</button>':'',c?D.plural(c.perfis.length,'perfil','perfis'):'');
  if(!c) return h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';
  var t='<div class="tabela cartoes lcad"><table><thead><tr><th>Perfil</th><th>Cargos ligados</th><th class="r">Pessoas</th><th class="r">Permissões</th><th>Origem</th><th></th></tr></thead><tbody>';
  c.perfis.forEach(function(p){
    t+='<tr class="lp'+(est.ped&&est.ped.id===p.id?' sel':'')+'" data-perf="'+esc(p.id)+'" tabindex="0"><td class="c1"><b>'+esc(p.nome)+'</b></td><td class="cl'+(p.cargos.length?'':' vz')+'"><span class="rot-m">Cargos </span>'+(esc(p.cargos.join(', '))||'<span class="fraco">—</span>')+'</td>'+
      '<td class="cl r num"><span class="rot-m">Pessoas </span>'+(nAtivos(p)?'<button type="button" class="link" data-pf-us="'+esc(p.nome)+'" title="Ver quem tem este perfil">'+nAtivos(p)+'</button>':'0')+'</td><td class="cl r num"><span class="rot-m">Permissões </span>'+p.permissoes.length+' de '+c.permissoes.length+'</td>'+
      '<td class="c2">'+D.tag(p.sistema?['Do sistema','n']:['Criado por você','s'])+'</td><td class="cl">'+(pg?'<button type="button" class="botao sec mini" data-pfdup="'+esc(p.id)+'">Duplicar</button>'+(p.sistema?'':' <button type="button" class="botao sec mini" data-pfdel="'+esc(p.id)+'">Apagar</button>'):'')+'</td></tr>'});
  t+='</tbody></table></div>';
  h+=D.secao('pf-lista','Perfis','clique em um perfil para ver e editar as permissões','',t);
  if(est.ped) h+=D.secao('pf-editor',est.ped.id?'Perfil: '+esc(est.ped.nome):'Novo perfil','marcar e desmarcar caixas','',htmlEditorPerfil());
  var cg='<div class="tabela cartoes lcad"><table><thead><tr><th>Cargo ou função</th><th>Perfil sugerido</th><th class="r">Pessoas</th></tr></thead><tbody>'+
    c.cargos.map(function(x){return '<tr><td class="c1"><b>'+esc(x.nome)+'</b></td><td class="cl"><span class="rot-m">Perfil </span><select class="sel" data-cg="'+esc(x.id)+'" aria-label="Perfil sugerido de '+esc(x.nome)+'"'+(pg?'':' disabled')+'>'+D.opt('','Nenhum',x.perfil_id||'')+c.perfis.map(function(p){return D.opt(p.id,p.nome,x.perfil_id||'')}).join('')+'</select></td><td class="cl r num"><span class="rot-m">Pessoas </span>'+x.pessoas+'</td></tr>'}).join('')+'</tbody></table></div>';
  h+=D.secao('cg-lista','Cargos e funções','cada cargo sugere um perfil ao criar o usuário',pg?'<button type="button" class="botao mini sec" id="cg-novo">Novo cargo</button>':'',cg);
  return h;
}
async function carregaPerfis(){
  if(D.estado.tela==='perfis') $('#tela').innerHTML=telaPerfis();
  var pCat=jaPede(api('acesso_catalogo')), pLista=jaPede(api('usuarios_lista'));
  try{await carregaCat(pCat);try{est.lista=await pLista}catch(y){}if(D.estado.tela==='perfis')$('#tela').innerHTML=telaPerfis()}catch(x){erroTela(x,'perfis')}
}
async function salvarPerfil(){
  var e=est.ped,j=($('#pf-just').value||'').trim(),m=$('#pf-msg');
  if(!$('#pf-nome').value.trim()){m.textContent='Informe o nome do perfil.';return}
  if(j.length<5){m.textContent='Escreva a justificativa (pelo menos 5 letras).';return}
  $('#pf-salvar').disabled=true; m.textContent='Gravando…';
  try{var r=await api('perfil_salvar',{id:e.id,nome:$('#pf-nome').value,descricao:$('#pf-desc').value,permissoes:Object.keys(e.perms),justificativa:j});
    D.avisar(r.mensagem); await carregaCat(); iniciaPerfil(perfilPor(r.id)); $('#tela').innerHTML=telaPerfis();
  }catch(x){$('#pf-salvar').disabled=false;m.textContent=x.message}
}


/* ---------- acesso dentro do cadastro da pessoa ---------- */
// est.emb = pessoa cuja ficha está aberta (o acesso aparece dentro dela); sem ela, a ficha do usuário abre sozinha
function recarrega(email){if(est.emb&&D.estado.tela==='pessoa')D.acessoPessoa(est.emb);else abrirUsuario(email,true)}
function perfilPadrao(){var c=est.cat;return (c.perfis.filter(function(p){return p.chave==='unidade'})[0]||c.perfis[0]).id}
function iniciaNovoAcesso(email){var p=perfilPadrao();est.ed={cargo:'',perfil:p,todas:false,unidades:[],cur:setDe(perfilPor(p).permissoes)};est.novoEmail=email||''}
function corpoDarAcesso(comEmail,pg){
  var e=est.ed,c=est.cat,h='<div class="cp">'+(comEmail?D.campoD('E-mail de login','<input class="ent" id="pa-email" type="email" maxlength="120" value="'+esc(est.novoEmail)+'">','a pessoa entra com este e-mail; recebe uma senha provisória'):'')+
    '<div class="duas">'+D.campoD('Cargo ou função','<select class="ent" id="us-cargo">'+D.opt('','Sem cargo',e.cargo)+c.cargos.filter(function(x){return x.ativo}).map(function(x){return D.opt(x.id,x.nome,e.cargo)}).join('')+'</select>','o cargo sugere o perfil')+
    D.campoD('Perfil base','<select class="ent" id="us-perfil">'+perfisSel(e.perfil).map(function(p){return D.opt(p.id,p.nome,e.perfil)}).join('')+'</select>')+'</div><div id="us-un">'+htmlUnidades()+'</div></div>'+
    '<div class="resumo-us" id="us-resumo">'+htmlResumo()+'</div><div class="tabela sem-borda us-perm" id="us-perm">'+htmlPerm()+'</div>';
  return h;
}
function secaoVinculo(a){
  var p=a.pessoa,ed=pode('cad_editar');
  var kv='<dl class="kv">'+D.kvi('Contratação',p.data_contratacao?D.dt(p.data_contratacao):'<span class="fraco">não informada</span>')+D.kvi('Desligamento',p.data_desligamento?D.dt(p.data_desligamento)+(p.desligada?' · <b>sem acesso a nenhum módulo</b>':' · agendado: o acesso termina nessa data'):'<span class="fraco">sem desligamento</span>')+'</dl>';
  return D.secao('pes-vinc','Contratação e desligamento','ao desligar, o acesso a todos os módulos é encerrado automaticamente',ed?'<button type="button" class="botao mini sec" id="pa-datas">Editar datas</button>':'',kv);
}
function htmlAcessoPessoa(){
  var a=est.pa,pg=pode('usr_gerir'),h=secaoVinculo(a);
  if(a.usuario_email&&est.f){
    var f=est.f,u=f.usuario,pu=pg&&u.email!==f.eu,acs=pu?'<button type="button" class="botao mini sec" id="us-senha">Redefinir senha</button> <button type="button" class="botao mini sec" id="us-ativar">'+(u.ativo?'Desativar':'Reativar')+'</button>':'';
    var kv='<dl class="kv">'+D.kvi('E-mail de acesso',esc(u.email))+D.kvi('Situação',D.tag(a.pessoa.desligada?['Desligada','n']:(u.ativo?['Ativo','s']:['Desativado','n'])))+D.kvi('Último acesso',u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'<span class="fraco">nunca entrou</span>')+
      (f.outros_modulos.length?D.kvi('Outros módulos',esc(f.outros_modulos.map(function(o){return o.modulo+': '+o.papel+(o.unidade?' ('+o.unidade+')':'')}).join(' · '))):'')+'</dl>';
    return h+D.secao('us-topo','Acesso ao sistema','',acs,kv)+blocoAcesso();
  }
  if(est.dar){
    return h+D.secao('us-dar','Dar acesso ao sistema','perfil, cargo, unidades e ajustes desta pessoa','',corpoDarAcesso(true,pg)+'<div class="cp"><div class="duas">'+D.campoD('Justificativa','<input class="ent" id="pa-just" maxlength="500" placeholder="Ex.: nova gestora da unidade">','obrigatória')+'</div><button type="button" class="botao" id="pa-criar">Dar acesso</button> <button type="button" class="botao sec" id="pa-cancelar">Cancelar</button> <span class="nota" id="pa-msg"></span></div>');
  }
  return h+D.secao('us-sem','Acesso ao sistema','esta pessoa não entra no sistema',pg?'<button type="button" class="botao mini" id="pa-dar">Dar acesso</button>':'','<div class="cp"><span class="fraco">Só cadastro, por exemplo para o nome aparecer no sistema. Não tem login.</span></div>');
}
// chamado pela ficha da pessoa (cadastros.js)
D.acessoPessoa=async function(p){
  var box=$('#pes-acesso'); if(!box||p.juntada_em||!pode('usr_ver')) return;
  est.emb=p; est.dar=false; est.f=null;
  try{
    var pCat=jaPede(api('acesso_catalogo')), pPa=jaPede(api('pessoa_acesso',{pessoa_id:p.id}));
    await carregaCat(pCat); est.pa=await pPa;
    if(est.pa.usuario_email){est.f=await api('usuario_ficha',{email:est.pa.usuario_email});iniciaEdicao()}
    box=$('#pes-acesso'); if(box&&D.estado.tela==='pessoa') box.innerHTML=htmlAcessoPessoa();
  }catch(x){box=$('#pes-acesso');if(box)box.innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
};
D.carregaAcessos=async function(){
  if(!pode('usr_ver')){est.mapa=null;return}
  var pLista=jaPede(api('usuarios_lista')), pPend=pode('usr_gerir')?jaPede(apiLib('listar',{})):null;
  try{var r=await pLista;est.lista=r;est.mapa={};r.usuarios.forEach(function(u){if(u.pessoa_id)est.mapa[u.pessoa_id]={perfil:u.perfis.join(', '),cargo:u.cargo||'',ativo:u.ativo,email:u.email}});if(pPend){try{est.pend=(await pPend).itens}catch(y){est.pend=null}}}catch(x){est.mapa=null}
};
D.acessoMapa=function(){return est.mapa||null};
function pintaAcessoPessoa(){var b=$('#pes-acesso');if(b)b.innerHTML=htmlAcessoPessoa()}
async function criarAcessoPessoa(){
  var j=($('#pa-just').value||'').trim(),m=$('#pa-msg'),em=($('#pa-email').value||'').trim(); est.novoEmail=em;
  if(!em){m.textContent='Informe o e-mail de login.';return}
  if(j.length<5){m.textContent='Escreva a justificativa (pelo menos 5 letras).';return}
  var bt=$('#pa-criar'); bt.disabled=true; m.textContent='Criando…';
  try{var r=await api('usuario_criar',{pessoa_id:est.emb.id,email:em,cargo_id:est.ed.cargo||null,perfil_id:est.ed.perfil,todas:est.ed.todas,unidades:est.ed.unidades,ajustes:ajustesEd(),justificativa:j});
    mostraSenha(r,em); D.acessoPessoa(est.emb);
  }catch(x){bt.disabled=false;m.textContent=x.message}
}
function editarDatas(){
  var p=est.pa.pessoa;
  pedeJust('Contratação e desligamento — '+p.nome,'Na data de desligamento (ou depois), a pessoa perde o acesso a todos os módulos e o usuário é desativado.',
    '<div class="duas">'+D.campoD('Data de contratação',D.inData('pv-c',p.data_contratacao),'opcional')+D.campoD('Data de desligamento',D.inData('pv-d',p.data_desligamento),'deixe vazio se continua')+'</div>','Salvar',
    function(j){return api('pessoa_vinculo',{pessoa_id:p.id,data_contratacao:$('#pv-c').value||null,data_desligamento:$('#pv-d').value||null,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);D.acessoPessoa(est.emb)})});
}

/* ---------- nova pessoa (com ou sem acesso) ---------- */
function htmlNovaPessoa(){
  var pg=pode('usr_gerir')&&est.cat, h='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="pessoas">Pessoas</button><span aria-hidden="true">›</span><span>Nova pessoa</span></nav>';
  h+='<section class="fcab"><div class="l1"><h1>Nova pessoa</h1></div></section>';
  h+=D.secao('np-dados','Dados da pessoa','só o nome é obrigatório','','<div class="cp"><div class="duas">'+D.campoD('Nome completo','<input class="ent" id="np-nome" maxlength="120">')+D.campoD('E-mail','<input class="ent" id="np-email" type="email" maxlength="120">','será o login, se a pessoa tiver acesso')+'</div>'+
    '<div class="duas">'+D.campoD('Telefone','<input class="ent" id="np-fone" maxlength="30">','opcional')+D.campoD('Observação','<input class="ent" id="np-obs" maxlength="500">','opcional')+'</div>'+
    '<div class="duas">'+D.campoD('Data de contratação',D.inData('np-c',''),'opcional')+D.campoD('Data de desligamento',D.inData('np-d',''),'opcional; ao chegar, o acesso é encerrado')+'</div></div>');
  h+=D.secao('np-acs','Acesso ao sistema',pg?'':'você não tem permissão para dar acesso','',pg?'<div class="cp"><label class="campo chk"><input type="checkbox" id="np-acesso"><span>Esta pessoa vai entrar no sistema</span></label><span class="nota">Sem marcar, a pessoa fica só no cadastro (por exemplo, para o nome aparecer no sistema).</span></div><div id="np-ac"></div>':'<div class="cp"><span class="fraco">A pessoa será cadastrada sem acesso.</span></div>');
  h+='<section class="sec"><div class="cp"><div class="duas">'+D.campoD('Justificativa','<input class="ent" id="np-just" maxlength="500" placeholder="Ex.: nova gestora da unidade Savassi">','obrigatória')+'</div><div class="linha-bts"><button type="button" class="botao" id="np-criar">Cadastrar pessoa</button><button type="button" class="botao sec" data-ir="pessoas">Cancelar</button><span class="nota" id="np-msg"></span></div></div></section>';
  return h;
}
async function abrirNovaPessoa(sem){
  D.estado.tela='pessoa_nova'; D.estado.menu='pessoas'; D.marcaMenu(); if(!sem) D.navega('#nova-pessoa'); window.scrollTo(0,0);
  est.emb=null; est.dar=false;
  try{ if(pode('usr_gerir')) await carregaCat(); else est.cat=null }catch(x){est.cat=null}
  if(D.estado.tela==='pessoa_nova') $('#tela').innerHTML=htmlNovaPessoa();
}
function pintaNpAcesso(){var b=$('#np-ac');if(b)b.innerHTML=$('#np-acesso')&&$('#np-acesso').checked?corpoDarAcesso(false,true):''}
async function criarPessoa(conf){
  var m=$('#np-msg'),dar=!!($('#np-acesso')&&$('#np-acesso').checked),j=($('#np-just').value||'').trim();
  if(($('#np-nome').value||'').trim().length<3){m.textContent='Informe o nome da pessoa.';return}
  if(dar&&!($('#np-email').value||'').trim()){m.textContent='Para dar acesso, informe o e-mail de login.';return}
  if(j.length<5){m.textContent='Escreva a justificativa (pelo menos 5 letras).';return}
  var bt=$('#np-criar'); bt.disabled=true; m.textContent='Cadastrando…';
  var d={nome:$('#np-nome').value,email:$('#np-email').value,telefone:$('#np-fone').value,obs:$('#np-obs').value,data_contratacao:$('#np-c').value||null,data_desligamento:$('#np-d').value||null,justificativa:j,dar_acesso:dar,confirmar_repetida:conf===true};
  if(dar){d.cargo_id=est.ed.cargo||null;d.perfil_id=est.ed.perfil;d.todas=est.ed.todas;d.unidades=est.ed.unidades;d.ajustes=ajustesEd()}
  try{var r=await api('pessoa_criar',d); D.avisar(r.mensagem); if(r.senha_provisoria||dar) mostraSenha(r,d.email); D.abrirPessoa(r.id)}
  catch(x){bt.disabled=false;m.textContent=x.message;
    if(x.corpo&&x.corpo.codigo==='nome_repetido') D.confirma('Nome repetido',x.message+' É outra pessoa com o mesmo nome?','Sim, é outra pessoa',function(){criarPessoa(true)})}
}

/* ---------- registro na casca ---------- */
M.telas.usuarios={render:function(){},abrir:function(){D.ir('pessoas')}};
M.telas.perfis={render:function(){$('#tela').innerHTML=telaPerfis()},abrir:function(){est.ped=null;carregaPerfis()}};
M.rotas.push([/^nova-pessoa$/i,function(m,s){abrirNovaPessoa(s)}]);
M.rotas.push([/^usuario\/(.+)$/i,function(m,s){var id;try{id=decodeURIComponent(m[1])}catch(e){D.ir('pessoas');return}abrirUsuario(id,s)}]);
M.cliques.push(function(b){
  if(b.dataset.libAcesso){decideAcesso('liberar',b.dataset.libAcesso,b.dataset.nome);return true}
  if(b.dataset.recAcesso){decideAcesso('recusar',b.dataset.recAcesso,b.dataset.nome);return true}
  if(b.dataset.pfUs){if(D.filtroAcesso)D.filtroAcesso('p:'+b.dataset.pfUs);D.ir('pessoas',true);return true}
  if(b.dataset.usr){abreUsuarioOuPessoa(b.dataset.usr);return true}
  if(b.id==='us-salvar'){salvarAcesso();return true}
  if(b.id==='pa-dar'){est.dar=true;iniciaNovoAcesso(est.pa.pessoa.email);pintaAcessoPessoa();return true}
  if(b.id==='pa-cancelar'){est.dar=false;pintaAcessoPessoa();return true}
  if(b.id==='pa-criar'){criarAcessoPessoa();return true}
  if(b.id==='pa-datas'){editarDatas();return true}
  if(b.id==='np-criar'){criarPessoa();return true}
  if(b.dataset.novaPessoa!==undefined){abrirNovaPessoa();return true}
  if(b.id==='us-senha'){var em=est.f.usuario.email;pedeJust('Redefinir senha — '+est.f.usuario.nome,'Gera uma nova senha provisória e a pessoa troca no próximo acesso.','','Redefinir senha',function(j){return api('usuario_senha',{email:em,justificativa:j}).then(function(r){D.fecharDlg();mostraSenha(r,em)})});return true}
  if(b.id==='us-ativar'){var u=est.f.usuario,at=!u.ativo;pedeJust((at?'Reativar':'Desativar')+' — '+u.nome,at?'A pessoa volta a entrar no sistema.':'A pessoa deixa de entrar no sistema. Nada do que ela fez é apagado.','',at?'Reativar':'Desativar',function(j){return api('usuario_ativar',{email:u.email,ativo:at,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);recarrega(u.email)})});return true}
  if(b.dataset.perf){iniciaPerfil(perfilPor(b.dataset.perf));$('#tela').innerHTML=telaPerfis();var ed=$('#pf-editor');if(ed)ed.scrollIntoView({block:'start'});return true}
  if(b.id==='pf-novo'){iniciaPerfil(null);$('#tela').innerHTML=telaPerfis();var ed2=$('#pf-editor');if(ed2)ed2.scrollIntoView({block:'start'});return true}
  if(b.id==='pf-salvar'){salvarPerfil();return true}
  if(b.dataset.pfdup){var o=perfilPor(b.dataset.pfdup);pedeJust('Duplicar perfil — '+o.nome,'Cria um perfil novo com as mesmas permissões; você pode editar depois.',D.campoD('Nome do novo perfil','<input class="ent" id="pf-dnome" maxlength="60" value="'+esc(o.nome+' (cópia)')+'">'),'Duplicar',function(j){return api('perfil_duplicar',{id:o.id,nome:$('#pf-dnome').value,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);return carregaCat().then(function(){iniciaPerfil(perfilPor(r.id));$('#tela').innerHTML=telaPerfis()})})});return true}
  if(b.dataset.pfdel){var p=perfilPor(b.dataset.pfdel);pedeJust('Apagar perfil — '+p.nome,p.pessoas?'Este perfil está em uso e não pode ser apagado.':'O perfil e as permissões dele serão apagados.','','Apagar perfil',function(j){return api('perfil_excluir',{id:p.id,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);est.ped=null;return carregaCat().then(function(){$('#tela').innerHTML=telaPerfis()})})});return true}
  if(b.id==='cg-novo'){var c=est.cat;pedeJust('Novo cargo ou função','','<div class="duas">'+D.campoD('Nome','<input class="ent" id="cg-nome" maxlength="60">')+D.campoD('Perfil sugerido','<select class="ent" id="cg-perfil">'+D.opt('','Nenhum','')+c.perfis.map(function(p){return D.opt(p.id,p.nome,'')}).join('')+'</select>')+'</div>','Criar cargo',function(j){return api('cargo_salvar',{nome:$('#cg-nome').value,perfil_id:$('#cg-perfil').value||null,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);return carregaCat().then(function(){$('#tela').innerHTML=telaPerfis()})})});return true}
  return false;
});
M.mudancas.push(function(t){
  var d=t.dataset||{};
  if(t.id==='np-acesso'){if(t.checked)iniciaNovoAcesso('');pintaNpAcesso();return}
  if(t.id==='us-fperfil'){est.fPerfil=t.value;$('#tela').innerHTML=telaLista();return}
  if(t.id==='us-fsit'){est.fSit=t.value;$('#tela').innerHTML=telaLista();return}
  if(t.id==='us-cargo'){est.ed.cargo=t.value;var c=est.cat.cargos.filter(function(x){return x.id===t.value})[0];if(c&&c.perfil_id){est.ed.perfil=c.perfil_id;$('#us-perfil').value=c.perfil_id;est.ed.cur=baseEd();pintaPerm()}return}
  if(t.id==='us-perfil'){est.ed.perfil=t.value;est.ed.cur=baseEd();pintaPerm();return}
  if(t.id==='us-todas'){est.ed.todas=t.checked;$('#us-un').innerHTML=htmlUnidades();return}
  if(d.uun){var i=est.ed.unidades.indexOf(d.uun);if(t.checked&&i<0)est.ed.unidades.push(d.uun);else if(!t.checked&&i>=0)est.ed.unidades.splice(i,1);return}
  if(d.up){if(t.checked)est.ed.cur[d.up]=1;else delete est.ed.cur[d.up];dependentes(est.ed.cur,d.up,t.checked);pintaPerm();return}
  if(d.pp){if(t.checked)est.ped.perms[d.pp]=1;else delete est.ped.perms[d.pp];dependentes(est.ped.perms,d.pp,t.checked);document.querySelectorAll('input[data-pp]').forEach(function(x){x.checked=!!est.ped.perms[x.dataset.pp]});var k=$('#pf-cont');if(k)k.textContent=nPerm(est.ped.perms)+' de '+est.cat.permissoes.length+' permissões';return}
  if(d.cg){var cid=d.cg,novo=t.value||null,x=est.cat.cargos.filter(function(y){return y.id===cid})[0],ant=x.perfil_id||'';
    pedeJust('Perfil sugerido — '+x.nome,'Muda só a sugestão para novos usuários; as pessoas que já existem não mudam.','','Salvar',function(j){return api('cargo_salvar',{id:cid,nome:x.nome,perfil_id:novo,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);return carregaCat().then(function(){$('#tela').innerHTML=telaPerfis()})})});
    var cancela=$('#dlg-cancela');if(cancela)cancela.addEventListener('click',function(){t.value=ant},{once:true});return}
});
document.addEventListener('input',function(e){
  if(e.target.id==='us-busca'){est.busca=e.target.value;var pos=e.target.selectionStart;$('#tela').innerHTML=telaLista();var n=$('#us-busca');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(x){}}}
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-usr],tr.lp[data-perf]')){e.preventDefault();if(e.target.dataset.usr)abreUsuarioOuPessoa(e.target.dataset.usr);else{iniciaPerfil(perfilPor(e.target.dataset.perf));$('#tela').innerHTML=telaPerfis()}}});
})();
