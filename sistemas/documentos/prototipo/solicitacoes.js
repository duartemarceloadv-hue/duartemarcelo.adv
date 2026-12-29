/* Laboratórios › Solicitações de pedido (módulo em arquivo próprio, carregado pela casca).
   Sócio, Gestor e Biomédica geram a receita, assinam e abrem a solicitação (nenhum pedido é criado).
   O Compras recebe, devolve para a unidade corrigir ou assinar e, com a receita assinada, cria o pedido.
   A conversa fica na própria solicitação, com anexos. Aviso só dentro do sistema ("Precisa de ação"). */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s,r){return (r||document).querySelector(s)}, esc=D.esc;
var SOL=D.solApi;
var ST={aberta:['Aguardando o Compras','a'],devolvida:['Devolvida à unidade','i'],assinada_recebida:['Assinada, criar o pedido','a'],pedido_criado:['Pedido criado','s'],cancelada:['Cancelada','n']};
var TIPO={abertura:'Abriu a solicitação',devolucao:'Devolveu à unidade',resposta:'Respondeu',assinada:'Enviou a receita assinada',recebida:'Registrou a receita assinada',mensagem:'Mensagem',pedido:'Pedido criado',cancelamento:'Cancelou'};
var MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function nomeMes(m){var p=String(m||'').split('-');return p.length<2?'':MESES[+p[1]-1]+'/'+p[0]}
function api(a,d){return D.api(a,d,SOL)}
var est={estado:'abertas',dados:null,ficha:null,op:null,recs:null,sel:{un:'',lab:'',rec:''}};
function lerArquivo(f){return new Promise(function(ok,nok){var r=new FileReader();r.onload=function(){ok(String(r.result).replace(/^data:[^,]*,/,''))};r.onerror=function(){nok(new Error('Não foi possível ler o arquivo.'))};r.readAsDataURL(f)})}
async function arquivosDe(sel){
  var l=[].slice.call((sel&&sel.files)||[]);
  if(l.length>5) throw new Error('Anexe no máximo 5 arquivos por envio.');
  var out=[];
  for(var i=0;i<l.length;i++){
    var f=l[i];
    if(f.size>10*1024*1024) throw new Error('O arquivo '+f.name+' passa de 10 MB. Envie uma versão menor.');
    if(!/\.(pdf|jpe?g|png)$/i.test(f.name)) throw new Error('Tipo de arquivo não aceito ('+f.name+'). Envie PDF, JPG ou PNG.');
    out.push({nome:f.name,base64:await lerArquivo(f)});
  }
  return out;
}
function campoArq(rot){return D.campoD(rot||'Anexos (PDF, JPG ou PNG, até 5 arquivos de 10 MB)','<input class="ent" type="file" id="so-arq" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple>')}

/* ---------- lista ---------- */
function filtroTxt(){return ({abertas:'em andamento',todas:'todas',aberta:'aguardando o Compras',devolvida:'devolvidas à unidade',assinada_recebida:'assinadas, aguardando o pedido',pedido_criado:'com pedido criado',cancelada:'canceladas'})[est.estado]}
function tela(){
  var d=est.dados, comUn=!D.estado.unidade;
  var ac=d&&d.pode_abrir?'<button type="button" class="btn" id="so-nova">Nova solicitação</button>':'';
  var h=D.titulo('Solicitações de pedido',ac,'A unidade gera a receita, assina e pede aqui; o Compras devolve para corrigir ou assinar e cria o pedido quando a receita assinada chegar.');
  h+='<div class="filtros">'+D.campo('Situação','<select class="sel" id="so-est">'+D.opt('abertas','Em andamento',est.estado)+D.opt('aberta','Aguardando o Compras',est.estado)+D.opt('devolvida','Devolvidas à unidade',est.estado)+D.opt('assinada_recebida','Assinadas, aguardando o pedido',est.estado)+D.opt('pedido_criado','Com pedido criado',est.estado)+D.opt('cancelada','Canceladas',est.estado)+D.opt('todas','Todas',est.estado)+'</select>')+'</div>';
  if(!d) return h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Nº</th>'+(comUn?'<th>Unidade</th>':'')+'<th>Laboratório</th><th>Receita</th><th>Aberta por</th><th>Atualizada</th><th>Situação</th></tr></thead><tbody>';
  if(!d.itens.length) h+='<tr><td colspan="'+(comUn?7:6)+'" class="vazio">Nenhuma solicitação '+esc(filtroTxt())+'.</td></tr>';
  d.itens.forEach(function(x){
    h+='<tr class="lp" data-sol="'+esc(x.id)+'" tabindex="0">'+
      '<td class="c1"><b class="dh">'+esc(x.numero)+'</b></td>'+
      (comUn?'<td class="cl"><span class="rot-m">Unidade </span>'+esc(x.un)+'</td>':'')+
      '<td class="cl"><span class="rot-m">Laboratório </span>'+(x.lab==='CP'?'Centro Paulista':esc(x.lab))+'</td>'+
      '<td class="cl"><span class="rot-m">Receita </span>'+(x.receita_mes?esc(nomeMes(x.receita_mes)):'<span class="fraco">anexada</span>')+'</td>'+
      '<td class="cl"><span class="rot-m">Aberta por </span>'+esc(x.aberta_por)+'</td>'+
      '<td class="cl num"><span class="rot-m">Atualizada </span>'+D.dt(x.atualizado_em)+'</td>'+
      '<td class="cl"><span class="rot-m">Situação </span>'+D.tag(ST[x.estado]||[x.estado,'n'])+(x.precisa_acao?' <span class="selo d">Precisa de ação</span>':'')+'</td></tr>';
  });
  return h+'</tbody></table></div>';
}
function redesenha(){var y=window.scrollY;$('#tela').innerHTML=tela();window.scrollTo(0,y)}
async function carregar(){
  est.dados=null; if(D.estado.tela==='solicitacoes') redesenha();
  try{est.dados=await api('sol_lista',{estado:est.estado,unidade_id:D.estado.unidade});if(D.estado.tela==='solicitacoes')redesenha()}
  catch(x){if(D.estado.tela==='solicitacoes'&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}
function abrirLista(){
  var f=D.estado.solFiltro; D.estado.solFiltro='';
  if(f==='atender') est.estado='aberta'; else if(f==='minhas') est.estado='devolvida';
  carregar();
}

/* ---------- nova solicitação ---------- */
function dlgNova(){
  var o=est.op, e=est.sel;
  var recs=est.recs||[];
  var h='<form id="f-so-nova" novalidate><div class="dlg-corpo"><p class="nota">Gere a receita, assine e anexe aqui (ou escolha a receita do mês já gerada no sistema). Nenhum pedido é criado: o Compras recebe e devolve se precisar de correção.</p>'+
    '<div class="duas">'+D.campoD('Unidade','<select class="ent" id="so-un">'+D.opt('','— escolha —',e.un)+o.unidades.map(function(u){return D.opt(u.id,u.nome,e.un)}).join('')+'</select>')+
    D.campoD('Laboratório','<select class="ent" id="so-lab">'+D.opt('','— escolha —',e.lab)+o.laboratorios.map(function(l){return D.opt(l.id,l.nome,e.lab)}).join('')+'</select>')+'</div>'+
    (o.receitas?D.campoD('Receita do mês no sistema',e.un&&e.lab?'<select class="ent" id="so-rec">'+D.opt('','Nenhuma (vou anexar)',e.rec)+recs.map(function(r){return D.opt(r.id,'Receita de '+nomeMes(r.mes)+(r.prescritor?' — '+r.prescritor:''),e.rec)}).join('')+'</select>':'<select class="ent" id="so-rec" disabled><option>Escolha a unidade e o laboratório</option></select>'):'')+
    campoArq('Receita assinada ou para assinar (PDF, JPG ou PNG)')+
    D.campoD('Observação (opcional)','<textarea class="ent" id="so-obs" maxlength="1000" placeholder="Ex.: quantidades acordadas, urgência, dúvida sobre a receita"></textarea>')+
    D.rodapeDlg('Abrir solicitação');
  D.abrirDlg('Nova solicitação de pedido',h);
}
async function carregaRecs(){
  var e=est.sel; est.recs=null;
  if(e.un&&e.lab&&est.op.receitas){try{est.recs=(await api('sol_receitas',{unidade_id:e.un,laboratorio_id:e.lab})).receitas||[]}catch(x){est.recs=[]}}
  if($('#f-so-nova')){var obs=$('#so-obs').value;dlgNova();$('#so-obs').value=obs}
}
async function abrirNova(){
  try{
    if(!est.op) est.op=await api('sol_opcoes');
    est.sel={un:D.estado.unidade||'',lab:est.op.laboratorios.length===1?est.op.laboratorios[0].id:'',rec:''};
    est.recs=null; dlgNova(); if(est.sel.un&&est.sel.lab) carregaRecs();
  }catch(x){D.avisar(x.message)}
}
async function enviaNova(){
  var s=est.sel, bt=$('#f-so-nova button[type=submit]');
  if(!s.un) return D.erroDlg('Escolha a unidade.');
  if(!s.lab) return D.erroDlg('Escolha o laboratório.');
  bt.disabled=true; bt.textContent='Enviando…';
  try{
    var ar=await arquivosDe($('#so-arq'));
    if(!s.rec&&!ar.length){bt.disabled=false;bt.textContent='Abrir solicitação';return D.erroDlg('Escolha a receita do sistema ou anexe a receita.')}
    var r=await api('sol_abrir',{unidade_id:s.un,laboratorio_id:s.lab,receita_id:s.rec||null,obs:$('#so-obs').value,arquivos:ar});
    D.fecharDlg(); D.avisar(r.mensagem); abrirFicha(r.id);
  }catch(x){bt.disabled=false;bt.textContent='Abrir solicitação';D.erroDlg(x)}
}

/* ---------- ficha com a conversa ---------- */
function fichaHtml(f){
  var s=f.solicitacao, p=f.pode;
  var h='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="solicitacoes">Solicitações</button><span aria-hidden="true">›</span><span>'+esc(s.numero)+'</span></nav>';
  h+=D.titulo('Solicitação '+s.numero,'','Unidade '+esc(s.un)+' · '+esc(s.lab_nome)+(s.receita_mes?' · receita de '+esc(nomeMes(s.receita_mes)):' · receita anexada')+' · aberta por '+esc(s.aberta_por)+' em '+D.dt(s.aberta_em));
  h+='<p>'+D.tag(ST[s.estado]||[s.estado,'n'])+(s.pedido_id?' <button type="button" class="botao sec mini" data-so-ped="'+esc(s.pedido_id)+'">Abrir o pedido'+(s.pedido_num?' '+esc(s.pedido_num):' (rascunho)')+'</button>':'')+'</p>';
  if(s.cancelada_motivo) h+='<div class="alerta">Cancelada: '+esc(s.cancelada_motivo)+'</div>';
  var ac='';
  if(p.devolver) ac+='<button type="button" class="botao" data-so-ac="devolver">Devolver à unidade (corrigir ou assinar)</button> ';
  if(p.receber) ac+='<button type="button" class="botao sec" data-so-ac="receber">Registrar receita assinada recebida</button> ';
  if(p.responder) ac+='<button type="button" class="botao" data-so-ac="assinada">Enviar receita assinada</button> <button type="button" class="botao sec" data-so-ac="responder">Responder sem assinar</button> ';
  if(p.criar_pedido) ac+='<button type="button" class="botao" id="so-criar">Criar o pedido</button> ';
  if(p.mensagem&&!p.devolver&&!p.responder) ac+='<button type="button" class="botao sec" data-so-ac="mensagem">Escrever mensagem</button> ';
  if(p.cancelar) ac+='<button type="button" class="botao sec" data-so-ac="cancelar">Cancelar solicitação</button>';
  if(ac) h+='<div class="acoes-f">'+ac+'</div>';
  h+='<section class="sec"><div class="sh"><h2>Conversa</h2><span class="q">'+D.plural(f.msgs.length,'registro','registros')+'</span></div><div class="dlg-corpo">';
  f.msgs.forEach(function(m){
    h+='<div class="so-msg"><div class="so-cab"><b>'+esc(TIPO[m.tipo]||m.tipo)+'</b> · '+esc(m.autor)+' · '+D.dtHora(m.criado_em)+'</div>'+
      (m.texto?'<p>'+esc(m.texto).replace(/\n/g,'<br>')+'</p>':'')+
      (m.arquivos&&m.arquivos.length?'<div class="so-arqs">'+m.arquivos.map(function(a){return '<button type="button" class="botao sec mini" data-so-arq="'+esc(a.id)+'">'+esc(a.nome)+'</button>'}).join(' ')+'</div>':'')+'</div>';
  });
  return h+'</div></section>';
}
async function abrirFicha(id,sem){
  D.estado.tela='solicitacao'; D.estado.menu='solicitacoes'; D.marcaMenu();
  if(!sem) D.navega('#solicitacao/'+id);
  $('#tela').innerHTML='<p class="vazio">Carregando…</p>'; window.scrollTo(0,0);
  try{
    est.ficha=await api('sol_ficha',{id:id});
    if(D.estado.tela==='solicitacao'){$('#tela').innerHTML=fichaHtml(est.ficha);var h=$('#tela h1');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true})}}
  }catch(x){if(x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}
var ROT={
  devolver:['Devolver à unidade','Escreva o que a unidade precisa corrigir ou assinar. Você pode anexar a receita com a correção.',true,false,'Devolver'],
  receber:['Registrar receita assinada recebida','Use quando a receita assinada chegou por outro meio. Anexe o arquivo.',false,true,'Registrar'],
  assinada:['Enviar receita assinada','Anexe a receita assinada (PDF, JPG ou PNG). O Compras cria o pedido em seguida.',false,true,'Enviar'],
  responder:['Responder ao Compras','Escreva a resposta ou anexe um arquivo. A solicitação volta para o Compras.',false,false,'Responder'],
  mensagem:['Escrever mensagem','A mensagem fica registrada na conversa. A situação não muda.',true,false,'Enviar']};
var acaoAtual='';
function dlgAcao(k){
  acaoAtual=k;
  if(k==='cancelar'){
    D.abrirDlg('Cancelar solicitação','<form id="f-so-canc" novalidate><div class="dlg-corpo"><p class="nota">A solicitação fica cancelada e registrada. Escreva o motivo.</p>'+D.campoD('Motivo','<textarea class="ent" id="so-mot" maxlength="500"></textarea>')+D.rodapeDlg('Cancelar solicitação'));
    return;
  }
  var r=ROT[k];
  D.abrirDlg(r[0],'<form id="f-so-env" novalidate><div class="dlg-corpo"><p class="nota">'+esc(r[1])+'</p>'+D.campoD('Mensagem'+(r[2]?'':' (opcional)'),'<textarea class="ent" id="so-txt" maxlength="2000"></textarea>')+campoArq()+D.rodapeDlg(r[4]));
}
async function enviaAcao(){
  var k=acaoAtual, r=ROT[k], bt=$('#f-so-env button[type=submit]'), txt=$('#so-txt').value.trim();
  if(r[2]&&txt.length<3) return D.erroDlg('Escreva a mensagem.');
  bt.disabled=true; var rot=bt.textContent; bt.textContent='Enviando…';
  try{
    var ar=await arquivosDe($('#so-arq'));
    if(r[3]&&!ar.length){bt.disabled=false;bt.textContent=rot;return D.erroDlg('Anexe o arquivo da receita assinada.')}
    var x=await api('sol_enviar',{id:est.ficha.solicitacao.id,tipo:k,texto:txt,arquivos:ar});
    D.fecharDlg(); D.avisar(x.mensagem); abrirFicha(est.ficha.solicitacao.id,true);
  }catch(e){bt.disabled=false;bt.textContent=rot;D.erroDlg(e)}
}

/* ---------- registro na casca ---------- */
M.telas.solicitacoes={render:redesenha,abrir:function(){abrirLista()}};
M.telas.solicitacao={render:function(){if(est.ficha)$('#tela').innerHTML=fichaHtml(est.ficha)},abrir:function(){if(est.ficha)abrirFicha(est.ficha.solicitacao.id,true)}};
M.rotas.push([/^solicitacao\/([0-9a-f-]{36})$/i,function(m,sem){abrirFicha(m[1],sem)}]);
M.cliques.push(function(b){
  if(b.dataset.sol){abrirFicha(b.dataset.sol);return true}
  if(b.id==='so-nova'){abrirNova();return true}
  if(b.dataset.soAc){dlgAcao(b.dataset.soAc);return true}
  if(b.dataset.soArq){api('sol_abrir_arquivo',{arquivo_id:b.dataset.soArq}).then(function(r){window.open(r.url,'_blank','noopener')}).catch(function(x){D.avisar(x.message)});return true}
  if(b.dataset.soPed){D.abrirFicha(b.dataset.soPed);return true}
  if(b.id==='so-criar'){
    b.disabled=true;b.textContent='Criando…';
    api('sol_criar_pedido',{id:est.ficha.solicitacao.id}).then(function(r){D.avisar(r.mensagem);D.abrirRascunho(r.pedido_id)}).catch(function(x){b.disabled=false;b.textContent='Criar o pedido';D.avisar(x.message)});
    return true}
  return false;
});
M.envios.push(function(e){
  if(e.target.id==='f-so-nova'){e.preventDefault();enviaNova();return true}
  if(e.target.id==='f-so-env'){e.preventDefault();enviaAcao();return true}
  if(e.target.id==='f-so-canc'){e.preventDefault();var m=$('#so-mot').value.trim();if(m.length<5){D.erroDlg('Escreva o motivo (pelo menos 5 letras).');return true}
    api('sol_cancelar',{id:est.ficha.solicitacao.id,motivo:m}).then(function(x){D.fecharDlg();D.avisar(x.mensagem);abrirFicha(est.ficha.solicitacao.id,true)}).catch(function(x){D.erroDlg(x)});return true}
  return false;
});
M.mudancas.push(function(t){
  if(t.id==='so-est'){est.estado=t.value;carregar()}
  else if(t.id==='so-un'){est.sel.un=t.value;est.sel.rec='';carregaRecs()}
  else if(t.id==='so-lab'){est.sel.lab=t.value;est.sel.rec='';carregaRecs()}
  else if(t.id==='so-rec'){est.sel.rec=t.value}
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-sol]')){e.preventDefault();abrirFicha(e.target.dataset.sol)}});
})();
