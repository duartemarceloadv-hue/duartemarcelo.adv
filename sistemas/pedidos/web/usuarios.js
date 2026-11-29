/* Usuários, perfis e cargos (Cadastros). Acesso final de uma pessoa = perfil + liberações - bloqueios, dentro das unidades dela.
   Quem vê: permissão usr_ver. Quem muda: usr_gerir. Toda mudança pede justificativa e fica no histórico. Chama a função usuarios-api. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s,r){return (r||document).querySelector(s)}, esc=D.esc;
function api(a,d){return D.api(a,d,D.usuariosApi)}
var est={cat:null,lista:null,busca:'',fPerfil:'',fSit:'ativos',f:null,ed:null,ped:null,dj:null};

function pode(p){var e=D.eu();return !!(e&&(e.permissoes||[]).indexOf(p)>=0)}
function perfilPor(id){var l=(est.cat&&est.cat.perfis)||[];return l.filter(function(p){return p.id===id})[0]}
function setDe(l){var s={};(l||[]).forEach(function(k){s[k]=1});return s}
function grupos(){var g=[],m={};est.cat.permissoes.forEach(function(p){if(!m[p.grupo]){m[p.grupo]={nome:p.grupo,itens:[]};g.push(m[p.grupo])}m[p.grupo].itens.push(p)});return g}
function nPerm(s){return Object.keys(s).length}
async function carregaCat(){est.cat=await api('acesso_catalogo')}
function erroTela(x,tela){if(D.estado.tela===tela&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>';else if(x.status===403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
function nomeUn(id){var u=(est.cat.unidades||[]).filter(function(x){return x.id===id})[0];return u?u.nome:''}
function lblPerm(){return '<span class="fraco">marque para liberar, desmarque para bloquear</span>'}

/* ---------- janela única de justificativa ---------- */
// aoConfirmar(justificativa, form) devolve uma promessa; extra = campos a mais no formulário
function pedeJust(titulo,aviso,extra,rotulo,aoConfirmar){
  est.dj=aoConfirmar;
  D.abrirDlg(titulo,'<form id="f-us-j" novalidate><div class="dlg-corpo">'+(aviso?'<p class="fraco" style="margin:0 0 10px">'+aviso+'</p>':'')+(extra||'')+
    D.campoD('Justificativa','<textarea class="ent" id="us-j" maxlength="500" placeholder="Por que você está fazendo esta mudança?"></textarea>')+'<div id="dlg-erro"></div></div>'+
    '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao">'+esc(rotulo)+'</button></div></form>');
}
function enviaJust(e){
  e.preventDefault();
  var j=$('#us-j').value.trim(); if(j.length<5) return D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');
  var bt=$('#f-us-j button[type=submit]'),t=bt.textContent; bt.disabled=true; bt.textContent='Gravando…';
  Promise.resolve(est.dj(j,$('#f-us-j'))).catch(function(x){bt.disabled=false;bt.textContent=t;D.erroDlg(x)});
}
function mostraSenha(r){
  D.abrirDlg('Senha provisória','<div class="dlg-corpo"><p>'+esc(r.mensagem)+'</p>'+(r.senha_provisoria?'<p class="nota">Esta senha aparece só agora. Anote ou copie e entregue à pessoa por um canal seguro.</p><p><span class="segredo" id="us-senha-v">'+esc(r.senha_provisoria)+'</span></p>':'')+'</div><div class="dlg-pe"><button type="button" class="botao" id="dlg-cancela">Fechar</button></div>');
}

/* ---------- lista de usuários ---------- */
function telaLista(){
  var c=est.cat,d=est.lista;
  var h=D.titulo('Usuários',c&&c.pode_gerir?'<button type="button" class="btn pri" id="us-novo">Novo usuário</button>':'',d?D.plural(d.usuarios.length,'usuário','usuários'):'');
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
  try{await carregaCat();est.lista=await api('usuarios_lista');if(D.estado.tela==='usuarios')$('#tela').innerHTML=telaLista()}catch(x){erroTela(x,'usuarios')}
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
  var b=baseEd(),cur=est.ed.cur,pg=pode('usr_gerir'),h='';
  grupos().forEach(function(g){h+='<div class="grupo">'+esc(g.nome)+'</div>'+g.itens.map(function(p){
    var k=p.codigo,bb=!!b[k],cc=!!cur[k],cls=(cc&&!bb)?'mais':((!cc&&bb)?'menos':'');
    return '<label class="perm '+cls+'"><input type="checkbox" data-up="'+k+'"'+(cc?' checked':'')+(pg?'':' disabled')+'><span>'+esc(p.descricao)+'</span><small>'+(cls==='mais'?'liberado além do perfil':(cls==='menos'?'bloqueado do perfil':(bb?'do perfil':'')))+'</small></label>'}).join('')});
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
  var f=est.f,u=f.usuario,pg=pode('usr_gerir'),e=est.ed;
  var acs=pg&&u.email!==f.eu?'<button type="button" class="botao sec" id="us-senha">Redefinir senha</button><button type="button" class="botao sec" id="us-ativar">'+(u.ativo?'Desativar':'Reativar')+'</button>':'';
  var h='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="usuarios">Usuários</button><span aria-hidden="true">›</span><span>'+esc(u.nome)+'</span></nav>';
  h+='<section class="fcab"><div class="l1"><h1>'+esc(u.nome)+'</h1>'+D.tag(u.ativo?['Ativo','s']:['Desativado','n'])+'<div class="ac">'+acs+'</div></div>'+
    '<dl class="kv">'+D.kvi('E-mail de acesso',esc(u.email))+D.kvi('Último acesso',u.ultimo_acesso?D.dtHora(u.ultimo_acesso):'<span class="fraco">nunca entrou</span>')+
    (f.outros_modulos.length?D.kvi('Outros módulos',esc(f.outros_modulos.map(function(o){return o.modulo+': '+o.papel+(o.unidade?' ('+o.unidade+')':'')}).join(' · '))):'')+'</dl></section>';
  var ro=pg&&u.email!==f.eu?'':' disabled';
  var cargos=est.cat.cargos.filter(function(c){return c.ativo||c.id===e.cargo});
  var sA='<div class="cp"><div class="duas">'+D.campoD('Cargo ou função','<select class="ent" id="us-cargo"'+ro+'>'+D.opt('','Sem cargo',e.cargo)+cargos.map(function(c){return D.opt(c.id,c.nome,e.cargo)}).join('')+'</select>','o cargo sugere o perfil')+
    D.campoD('Perfil base','<select class="ent" id="us-perfil"'+ro+'>'+est.cat.perfis.map(function(p){return D.opt(p.id,p.nome,e.perfil)}).join('')+'</select>')+'</div>'+
    '<div id="us-un">'+htmlUnidades()+'</div>'+(u.email===f.eu?'<p class="nota">Você não altera o próprio acesso. Peça a outra pessoa com essa permissão.</p>':'')+'</div>';
  h+=D.secao('us-acesso','Acesso','perfil, cargo e unidades','',sA);
  var sP='<div class="resumo-us" id="us-resumo">'+htmlResumo()+'</div><div class="tabela sem-borda us-perm" id="us-perm">'+htmlPerm()+'</div>'+
    (pg&&u.email!==f.eu?'<div class="cp"><div class="duas">'+D.campoD('Justificativa da mudança','<input class="ent" id="us-just" maxlength="500" placeholder="Ex.: sócio acompanha também o financeiro da rede">','obrigatória (mínimo de 5 letras)')+'</div><button type="button" class="botao" id="us-salvar">Salvar acesso</button> <span class="nota" id="us-msg"></span></div>':'');
  h+=D.secao('us-perms','Permissões desta pessoa',lblPerm(),'',sP);
  var ev=f.historico||[];
  h+=D.secao('us-hist','Histórico',D.plural(ev.length,'registro','registros'),'',ev.length?'<ul class="hist">'+ev.map(function(x){return '<li><span class="q">'+D.dtHora(x.em)+'</span><span class="t">'+esc(x.texto)+(x.justificativa?' · <span class="fraco">'+esc(x.justificativa)+'</span>':'')+'</span><span class="o">'+esc(x.por||'')+'</span></li>'}).join('')+'</ul>':'<div class="cp"><span class="fraco">Nenhuma alteração registrada.</span></div>');
  return h;
}
async function abrirUsuario(email,sem){
  D.estado.tela='usuario'; D.estado.menu='usuarios'; D.marcaMenu(); if(!sem) D.navega('#usuario/'+encodeURIComponent(email));
  $('#tela').innerHTML='<p class="vazio">Carregando o usuário…</p>'; window.scrollTo(0,0);
  try{if(!est.cat) await carregaCat(); est.f=await api('usuario_ficha',{email:email}); iniciaEdicao(); if(D.estado.tela==='usuario')$('#tela').innerHTML=fichaUsuario()}catch(x){erroTela(x,'usuario')}
}
function pintaPerm(){var a=$('#us-perm'),b=$('#us-resumo');if(a)a.innerHTML=htmlPerm();if(b)b.innerHTML=htmlResumo()}
async function salvarAcesso(){
  var j=($('#us-just').value||'').trim(),m=$('#us-msg'); if(j.length<5){m.textContent='Escreva a justificativa (pelo menos 5 letras).';return}
  var bt=$('#us-salvar'); bt.disabled=true; m.textContent='Gravando…';
  try{
    var r=await api('usuario_salvar_acesso',{email:est.f.usuario.email,cargo_id:est.ed.cargo||null,perfil_id:est.ed.perfil,todas:est.ed.todas,unidades:est.ed.unidades,ajustes:ajustesEd(),justificativa:j});
    D.avisar(r.mensagem); abrirUsuario(est.f.usuario.email,true);
  }catch(x){bt.disabled=false;m.textContent=x.message}
}

/* ---------- novo usuário ---------- */
function abrirNovo(){
  var c=est.cat, pf=(c.perfis.filter(function(p){return p.chave==='unidade'})[0]||c.perfis[0]).id;
  est.novo={todas:false,unidades:[]};
  D.abrirDlg('Novo usuário','<form id="f-us-novo" novalidate><div class="dlg-corpo"><p class="fraco" style="margin:0 0 10px">A pessoa recebe uma senha provisória e troca no primeiro acesso.</p>'+
    '<div class="duas">'+D.campoD('Nome','<input class="ent" id="nu-nome" maxlength="120">')+D.campoD('E-mail de acesso','<input class="ent" id="nu-email" type="email" maxlength="120">')+'</div>'+
    '<div class="duas">'+D.campoD('Cargo ou função','<select class="ent" id="nu-cargo">'+D.opt('','Sem cargo','')+c.cargos.filter(function(x){return x.ativo}).map(function(x){return D.opt(x.id,x.nome,'')}).join('')+'</select>')+D.campoD('Perfil','<select class="ent" id="nu-perfil">'+c.perfis.map(function(p){return D.opt(p.id,p.nome,pf)}).join('')+'</select>')+'</div>'+
    '<div id="nu-un"></div>'+D.campoD('Justificativa','<textarea class="ent" id="nu-j" maxlength="500" placeholder="Ex.: nova gestora da unidade"></textarea>')+'<div id="dlg-erro"></div></div>'+
    '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao">Criar usuário</button></div></form>');
  pintaNovoUn();
}
function pintaNovoUn(){
  var n=est.novo,c=est.cat;
  $('#nu-un').innerHTML='<label class="campo chk"><input type="checkbox" id="nu-todas"'+(n.todas?' checked':'')+'><span>Todas as unidades ('+c.unidades.length+')</span></label>'+
    (n.todas?'':'<div class="us-uns">'+c.unidades.map(function(u){return '<label class="chk-un"><input type="checkbox" data-nun="'+esc(u.id)+'"'+(n.unidades.indexOf(u.id)>=0?' checked':'')+'><span>'+esc(u.nome)+'</span></label>'}).join('')+'</div>');
}
function enviaNovo(e){
  e.preventDefault();
  var j=$('#nu-j').value.trim(); if(j.length<5) return D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');
  var bt=$('#f-us-novo button[type=submit]'),t=bt.textContent; bt.disabled=true; bt.textContent='Criando…';
  api('usuario_criar',{nome:$('#nu-nome').value,email:$('#nu-email').value,cargo_id:$('#nu-cargo').value||null,perfil_id:$('#nu-perfil').value,todas:est.novo.todas,unidades:est.novo.unidades,justificativa:j})
   .then(function(r){D.fecharDlg();mostraSenha(r);carregaLista()}).catch(function(x){bt.disabled=false;bt.textContent=t;D.erroDlg(x)});
}

/* ---------- perfis e cargos ---------- */
function iniciaPerfil(p){est.ped=p?{id:p.id,nome:p.nome,descricao:p.descricao||'',perms:setDe(p.permissoes),sistema:p.sistema,chave:p.chave,pessoas:p.pessoas}:{id:null,nome:'',descricao:'',perms:{},sistema:false,chave:null,pessoas:0}}
function htmlEditorPerfil(){
  var e=est.ped,fixo=e.chave==='operacoes'||e.chave==='admin',pg=pode('usr_gerir'),dis=(pg&&!fixo)?'':' disabled',h='';
  grupos().forEach(function(g){h+='<div class="grupo">'+esc(g.nome)+'</div>'+g.itens.map(function(p){return '<label class="perm"><input type="checkbox" data-pp="'+p.codigo+'"'+(e.perms[p.codigo]?' checked':'')+dis+'><span>'+esc(p.descricao)+'</span><small></small></label>'}).join('')});
  return '<div class="cp"><div class="duas">'+D.campoD('Nome do perfil','<input class="ent" id="pf-nome" maxlength="60" value="'+esc(e.nome)+'"'+dis+'>')+D.campoD('Descrição','<input class="ent" id="pf-desc" maxlength="200" value="'+esc(e.descricao)+'"'+dis+'>','opcional')+'</div>'+
    (fixo?'<p class="nota">Este perfil tem todas as permissões e não muda. Duplique para criar um parecido.</p>':'')+'</div><div class="tabela sem-borda us-perm" id="pf-perm">'+h+'</div>'+
    '<div class="cp"><span class="tag w" id="pf-cont">'+nPerm(e.perms)+' de '+est.cat.permissoes.length+' permissões</span>'+(e.id&&e.pessoas?' <span class="nota">Usado por '+D.plural(e.pessoas,'pessoa','pessoas')+': a mudança vale para todas.</span>':'')+
    (pg&&!fixo?'<div class="duas" style="margin-top:10px">'+D.campoD('Justificativa','<input class="ent" id="pf-just" maxlength="500">','obrigatória')+'</div><button type="button" class="botao" id="pf-salvar">'+(e.id?'Salvar perfil':'Criar perfil')+'</button> <span class="nota" id="pf-msg"></span>':'')+'</div>';
}
function telaPerfis(){
  var c=est.cat,pg=pode('usr_gerir');
  var h=D.titulo('Perfis e cargos',pg?'<button type="button" class="btn pri" id="pf-novo">Novo perfil do zero</button>':'',c?D.plural(c.perfis.length,'perfil','perfis'):'');
  if(!c) return h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';
  var t='<div class="tabela cartoes lcad"><table><thead><tr><th>Perfil</th><th>Cargos ligados</th><th class="r">Pessoas</th><th class="r">Permissões</th><th>Origem</th><th></th></tr></thead><tbody>';
  c.perfis.forEach(function(p){
    t+='<tr class="lp'+(est.ped&&est.ped.id===p.id?' sel':'')+'" data-perf="'+esc(p.id)+'" tabindex="0"><td class="c1"><b>'+esc(p.nome)+'</b></td><td class="cl'+(p.cargos.length?'':' vz')+'"><span class="rot-m">Cargos </span>'+(esc(p.cargos.join(', '))||'<span class="fraco">—</span>')+'</td>'+
      '<td class="cl r num"><span class="rot-m">Pessoas </span>'+p.pessoas+'</td><td class="cl r num"><span class="rot-m">Permissões </span>'+p.permissoes.length+' de '+c.permissoes.length+'</td>'+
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
  try{await carregaCat();if(D.estado.tela==='perfis')$('#tela').innerHTML=telaPerfis()}catch(x){erroTela(x,'perfis')}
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

/* ---------- registro na casca ---------- */
M.telas.usuarios={render:function(){$('#tela').innerHTML=telaLista()},abrir:function(){carregaLista()}};
M.telas.perfis={render:function(){$('#tela').innerHTML=telaPerfis()},abrir:function(){est.ped=null;carregaPerfis()}};
M.rotas.push([/^usuario\/(.+)$/i,function(m,s){abrirUsuario(decodeURIComponent(m[1]),s)}]);
M.cliques.push(function(b){
  if(b.dataset.usr){abrirUsuario(b.dataset.usr);return true}
  if(b.id==='us-novo'){abrirNovo();return true}
  if(b.id==='us-salvar'){salvarAcesso();return true}
  if(b.id==='us-senha'){var em=est.f.usuario.email;pedeJust('Redefinir senha — '+est.f.usuario.nome,'Gera uma nova senha provisória e a pessoa troca no próximo acesso.','','Redefinir senha',function(j){return api('usuario_senha',{email:em,justificativa:j}).then(function(r){D.fecharDlg();mostraSenha(r)})});return true}
  if(b.id==='us-ativar'){var u=est.f.usuario,at=!u.ativo;pedeJust((at?'Reativar':'Desativar')+' — '+u.nome,at?'A pessoa volta a entrar no sistema.':'A pessoa deixa de entrar no sistema. Nada do que ela fez é apagado.','',at?'Reativar':'Desativar',function(j){return api('usuario_ativar',{email:u.email,ativo:at,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);abrirUsuario(u.email,true)})});return true}
  if(b.dataset.perf){iniciaPerfil(perfilPor(b.dataset.perf));$('#tela').innerHTML=telaPerfis();var ed=$('#pf-editor');if(ed)ed.scrollIntoView({block:'start'});return true}
  if(b.id==='pf-novo'){iniciaPerfil(null);$('#tela').innerHTML=telaPerfis();var ed2=$('#pf-editor');if(ed2)ed2.scrollIntoView({block:'start'});return true}
  if(b.id==='pf-salvar'){salvarPerfil();return true}
  if(b.dataset.pfdup){var o=perfilPor(b.dataset.pfdup);pedeJust('Duplicar perfil — '+o.nome,'Cria um perfil novo com as mesmas permissões; você pode editar depois.',D.campoD('Nome do novo perfil','<input class="ent" id="pf-dnome" maxlength="60" value="'+esc(o.nome+' (cópia)')+'">'),'Duplicar',function(j){return api('perfil_duplicar',{id:o.id,nome:$('#pf-dnome').value,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);return carregaCat().then(function(){iniciaPerfil(perfilPor(r.id));$('#tela').innerHTML=telaPerfis()})})});return true}
  if(b.dataset.pfdel){var p=perfilPor(b.dataset.pfdel);pedeJust('Apagar perfil — '+p.nome,p.pessoas?'Este perfil está em uso e não pode ser apagado.':'O perfil e as permissões dele serão apagados.','','Apagar perfil',function(j){return api('perfil_excluir',{id:p.id,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);est.ped=null;return carregaCat().then(function(){$('#tela').innerHTML=telaPerfis()})})});return true}
  if(b.id==='cg-novo'){var c=est.cat;pedeJust('Novo cargo ou função','','<div class="duas">'+D.campoD('Nome','<input class="ent" id="cg-nome" maxlength="60">')+D.campoD('Perfil sugerido','<select class="ent" id="cg-perfil">'+D.opt('','Nenhum','')+c.perfis.map(function(p){return D.opt(p.id,p.nome,'')}).join('')+'</select>')+'</div>','Criar cargo',function(j){return api('cargo_salvar',{nome:$('#cg-nome').value,perfil_id:$('#cg-perfil').value||null,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);return carregaCat().then(function(){$('#tela').innerHTML=telaPerfis()})})});return true}
  return false;
});
M.envios.push(function(e){
  if(e.target.id==='f-us-j'){enviaJust(e);return true}
  if(e.target.id==='f-us-novo'){enviaNovo(e);return true}
  return false;
});
M.mudancas.push(function(t){
  var d=t.dataset||{};
  if(t.id==='us-fperfil'){est.fPerfil=t.value;$('#tela').innerHTML=telaLista();return}
  if(t.id==='us-fsit'){est.fSit=t.value;$('#tela').innerHTML=telaLista();return}
  if(t.id==='us-cargo'){est.ed.cargo=t.value;var c=est.cat.cargos.filter(function(x){return x.id===t.value})[0];if(c&&c.perfil_id){est.ed.perfil=c.perfil_id;$('#us-perfil').value=c.perfil_id;est.ed.cur=baseEd();pintaPerm()}return}
  if(t.id==='us-perfil'){est.ed.perfil=t.value;est.ed.cur=baseEd();pintaPerm();return}
  if(t.id==='us-todas'){est.ed.todas=t.checked;$('#us-un').innerHTML=htmlUnidades();return}
  if(d.uun){var i=est.ed.unidades.indexOf(d.uun);if(t.checked&&i<0)est.ed.unidades.push(d.uun);else if(!t.checked&&i>=0)est.ed.unidades.splice(i,1);return}
  if(d.up){if(t.checked)est.ed.cur[d.up]=1;else delete est.ed.cur[d.up];pintaPerm();return}
  if(t.id==='nu-todas'){est.novo.todas=t.checked;pintaNovoUn();return}
  if(d.nun){var j=est.novo.unidades.indexOf(d.nun);if(t.checked&&j<0)est.novo.unidades.push(d.nun);else if(!t.checked&&j>=0)est.novo.unidades.splice(j,1);return}
  if(t.id==='nu-cargo'){var cg=est.cat.cargos.filter(function(x){return x.id===t.value})[0];if(cg&&cg.perfil_id)$('#nu-perfil').value=cg.perfil_id;return}
  if(d.pp){if(t.checked)est.ped.perms[d.pp]=1;else delete est.ped.perms[d.pp];var k=$('#pf-cont');if(k)k.textContent=nPerm(est.ped.perms)+' de '+est.cat.permissoes.length+' permissões';return}
  if(d.cg){var cid=d.cg,novo=t.value||null,x=est.cat.cargos.filter(function(y){return y.id===cid})[0],ant=x.perfil_id||'';
    pedeJust('Perfil sugerido — '+x.nome,'Muda só a sugestão para novos usuários; as pessoas que já existem não mudam.','','Salvar',function(j){return api('cargo_salvar',{id:cid,nome:x.nome,perfil_id:novo,justificativa:j}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);return carregaCat().then(function(){$('#tela').innerHTML=telaPerfis()})})});
    var cancela=$('#dlg-cancela');if(cancela)cancela.addEventListener('click',function(){t.value=ant},{once:true});return}
});
document.addEventListener('input',function(e){
  if(e.target.id==='us-busca'){est.busca=e.target.value;var pos=e.target.selectionStart;$('#tela').innerHTML=telaLista();var n=$('#us-busca');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(x){}}}
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-usr],tr.lp[data-perf]')){e.preventDefault();if(e.target.dataset.usr)abrirUsuario(e.target.dataset.usr);else{iniciaPerfil(perfilPor(e.target.dataset.perf));$('#tela').innerHTML=telaPerfis()}}});
})();
