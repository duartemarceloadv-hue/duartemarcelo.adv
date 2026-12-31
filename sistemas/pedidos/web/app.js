/* Sistema de Pedidos Dr. Hair (novo) — ambiente de teste.
   Telas e regras do modelo aprovado (modelo/index.html), agora ligadas à API pedidos-api.
   Nenhum dado fica embutido aqui: tudo vem da API depois do login. */
(function(){
"use strict";
var SUPA_URL='https://xqxjmeioodmdhxhivyqu.supabase.co';
// chave pública do projeto (feita para ficar no navegador; o acesso real é controlado pela API)
var SUPA_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhxeGptZWlvb2RtZGh4aGl2eXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEyOTYwODYsImV4cCI6MjEwNjg3MjA4Nn0.0-Qpbo1xBIeh5vrfBiOe3vcCybuRrTclfNEKJ2VCa6M';
var API=SUPA_URL+'/functions/v1/pedidos-api';
var SOL_API=SUPA_URL+'/functions/v1/solicitacoes-api';
var REC_API=SUPA_URL+'/functions/v1/receitas-api';
var FORN_API=SUPA_URL+'/functions/v1/fornecedores-api';
var PAINEL_API=SUPA_URL+'/functions/v1/painel-api';
var MAX_ARQ=10*1024*1024;

var sb=window.supabase.createClient(SUPA_URL,SUPA_KEY,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'dh-pedidos-novo'}});

var $=function(s,r){return (r||document).querySelector(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var fmtR=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
var R=function(v){return v===null?'—':fmtR.format(v||0).replace(/ /g,' ')};
var dt=function(s){if(!s)return '—';var p=String(s).slice(0,10).split('-');return p[2]+'/'+p[1]+'/'+p[0]};
var ms=function(s){var p=s.split('-');return Date.UTC(+p[0],p[1]-1,+p[2])};
var addD=function(s,n){var d=new Date(ms(s)+n*864e5);return d.toISOString().slice(0,10)};
var plural=function(n,a,b){return n+' '+(n===1?a:b)};
var r2=function(v){return Math.round(v*100)/100};
function hojeLocal(){var d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)}
function numBR(s){s=String(s||'').trim().replace(/[R$\s]/g,'');if(!s)return NaN;if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');return Number(s)}
function valBR(v){return (v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}

// 5 cores de situação (kit): n neutro, i informação, s sucesso, a atenção, d perigo — sempre com texto
var SIT_P={E:['Enviado ao laboratório, aguardando produção','a'],L:['Confirmado pelo laboratório','a'],C:['A caminho da unidade','a'],R:['Recebido na unidade','s'],X:['Cancelado','n'],D:['Rascunho','n']};
var SIT_PC={
  V:['Vencida e sem pagamento','d','Pedir o pagamento (financeiro: PIX e boleto; sócio: cartão)','Informar pagamento','--red'],
  A:['A vencer','i','Pedir para programar o pagamento até o vencimento','Informar pagamento','--blue'],
  P:['Quitada com comprovante, sem baixa na Omie','a','Cobrar o laboratório para dar baixa na Omie','Cobrar baixa','--amber'],
  C:['Planilha diz pago, sem comprovante e sem Omie','a','Confirmar o pagamento com quem pagou (financeiro; sócio no cartão)','Confirmar pagamento','--amber'],
  F:['Forma de pagamento a confirmar','a','Confirmar com o laboratório a forma (cartão, PIX ou boleto) e o que já foi pago; se algo foi pago, pedir a correção ao laboratório','Confirmar a forma','--amber'],
  N:['Pagamento não informado','a','Informar o pagamento com o comprovante','Informar pagamento','--amber'],
  B:['Falta baixa na planilha do laboratório','a','Pedir ao laboratório atualizar a planilha','Pedir atualização','--amber'],
  Q:['Quitada (baixa na Omie; no Injemed, comprovante)','s','Nada a fazer','','--green'],
  X:['Cancelada','n','Nada a fazer','','--gray']};
var FORMA={cartao:'Cartão',pix:'PIX',boleto:'Boleto',outro:'Outra forma'};
function marca(d,exige){if(exige===false)return '<span class="fraco">não se aplica</span>';return d?'<span class="ok">'+dt(d)+'</span>':'<span class="nao">falta</span>'}
function tag(t){return '<span class="selo '+t[1]+'">'+esc(t[0])+'</span>'}
function fmtQ(n){return Number(n||0).toLocaleString('pt-BR')}

/* ---------- API ---------- */
function ErroApi(status,corpo){this.status=status;this.corpo=corpo||{};this.message=(corpo&&corpo.erro)||('Erro '+status)}
var VC=''; try{VC=sessionStorage.getItem('dh_vc')||''}catch(e){}
// leituras iguais (mesmo endereço, ação, corpo, sessão e "ver como") que ainda estão em andamento são aproveitadas, sem repetir a chamada;
// cada tela recebe a sua cópia da resposta e trata o erro do seu jeito, como antes. Gravações nunca são juntadas.
var LEITURA_API={};
'acesso_catalogo aprovacoes busca cad_pendencias cad_pessoa cad_pessoas cad_unidade cad_unidades cadastro datas estoque ficha filtros historico inicio inventario inventarios lista meses notas_lista np_opcoes np_receitas omie_status opcoes pagamentos painel pedido pedidos pedidos_livres precos_cobrar precos_historico precos_lista produtos receita receitas resumo resumo_lab sessao sol_ficha sol_lista sol_opcoes sol_receitas termo_alertas termo_ficha termo_lista termo_pessoas termo_rts termo_validade termos unidades usuario_ficha usuarios_lista'.split(' ').forEach(function(a){LEITURA_API[a]=1});
var API_EM_CURSO={};
async function api(acao,dados,url,quieto){  // quieto: erro não muda a tela (busca feita em paralelo, antes de saber se a sessão vale)
  var s=(await sb.auth.getSession()).data.session;
  if(!s){mostrarLogin();throw new ErroApi(401,{erro:'Entre com seu e-mail e senha.',codigo:'sem_sessao'})}
  // 26/12/2026: o "ver como" só vai para as funções que o entendem e aceitam o cabeçalho no CORS (as demais não o conhecem: ver auditoria frontend-01)
  var alvo=url||API, vc=(VC&&(!url||url===API||url===SOL_API||url===REC_API||url===FORN_API||url===PAINEL_API||url===SUPA_URL+'/functions/v1/documentos-api'||url===SUPA_URL+'/functions/v1/processos-api'||url===SUPA_URL+'/functions/v1/compras-api'||url===SUPA_URL+'/functions/v1/estoque-api'))?VC:'';
  var corpoEnv=JSON.stringify(Object.assign({acao:acao},dados||{}));
  var chave=LEITURA_API.hasOwnProperty(acao)?alvo+'\n'+vc+'\n'+s.access_token+'\n'+corpoEnv:null;
  var pr=chave&&API_EM_CURSO[chave];
  if(!pr){
    pr=fetch(alvo,{method:'POST',headers:Object.assign({'Content-Type':'application/json','Authorization':'Bearer '+s.access_token,'apikey':SUPA_KEY},vc?{'x-ver-como':vc}:{}),body:corpoEnv})
      .then(function(x){return x.text().then(function(t){return {ok:x.ok,status:x.status,txt:t}},function(){return {ok:x.ok,status:x.status,txt:null}})});
    if(chave){API_EM_CURSO[chave]=pr;var tira=function(){if(API_EM_CURSO[chave]===pr)delete API_EM_CURSO[chave]};pr.then(tira,tira)}
    // gravação: leitura que já estava em andamento pode trazer o dado de antes; a próxima leitura igual vai ao servidor de novo
    else{API_EM_CURSO={};var zera=function(){API_EM_CURSO={}};pr.then(zera,zera)}
  }
  var r;
  try{r=await pr}catch(e){throw new ErroApi(0,{erro:'Sem conexão com o servidor. Confira a internet e tente de novo.'})}
  var corpo=null; try{corpo=r.txt==null?null:JSON.parse(r.txt)}catch(e){}
  if(!r.ok){
    var c=corpo&&corpo.codigo;
    if(quieto){}
    else if(r.status===401){mostrarLogin('Sua sessão terminou. Entre de novo.')}
    else if(c==='trocar_senha'){mostrarTrocaSenha()}
    else if(c==='mfa'){mostrarMfa()}
    throw new ErroApi(r.status,corpo||{erro:'Erro '+r.status});
  }
  if(corpo===null&&r.txt&&String(r.txt).trim()) throw new ErroApi(r.status,{erro:'Resposta inválida do servidor. Atualize a página e tente de novo.'});
  return corpo;
}


/* ---------- estado ---------- */
var EU=null, HOJE=hojeLocal();
var estado={tela:'inicio',busca:'',sit:'',lab:'',acao:false,especial:'',grupo:'',abertos:{},sel:{},pDe:'',pAte:'',pPag:'',pOrdem:'urgencia',pEtapa:'',pNf:'',pAtraso:'',gBusca:'',gLab:'',gForma:'',gDe:'',gAte:'',gOmie:'',gPlan:'',gSis:'',
  unidade:'',fichaId:'',voltar:'pedidos'};
var cache={inicio:null,pedidos:null,pag:null};
var fichaAtual=null, UNIDADES=[];
// unidade escolhida no cabeçalho: vale em todas as telas e fica guardada neste navegador (o servidor continua decidindo o acesso)
var CH_UN='dh-pedidos-unidade';
try{estado.unidade=localStorage.getItem(CH_UN)||''}catch(e){estado.unidade=''}
function guardaUnidade(){try{if(estado.unidade)localStorage.setItem(CH_UN,estado.unidade);else localStorage.removeItem(CH_UN)}catch(e){}}
function nomeUnidade(id){var u=UNIDADES.filter(function(x){return x.id===id})[0];return u?u.nome:''}

/* ---------- casca: menu, cabeçalho, barra inferior ---------- */
function casca(logado){
  $('#menu').hidden=!logado; $('#barinf').hidden=!logado;
  if(!logado){$('#unid-box').hidden=true}
}
function montaUnidades(){
  var box=$('#unid-box'), s=$('#unid-sel');
  if(estado.unidade&&!UNIDADES.some(function(u){return u.id===estado.unidade})){estado.unidade='';guardaUnidade()}
  if(UNIDADES.length<=1){box.hidden=true;estado.unidade='';return}
  s.innerHTML=opt('','Todas as unidades',estado.unidade)+UNIDADES.map(function(u){return opt(u.id,u.nome,estado.unidade)}).join('');
  box.hidden=false; box.classList.toggle('rest',!!estado.unidade);
}
var GRUPO_TELA={'doc-locacao':'doc','doc-locacao-u':'doc','doc-certificados':'doc','doc-acessos':'doc','doc-vigilancia':'doc','doc-conselhos':'doc','doc-processo':'doc',inicio:'lab',planilha:'lab',pedidos:'lab',pagamentos:'lab',notas:'lab',solicitacoes:'lab',solicitacao:'lab',rec:'lab','termo-ped':'lab',receitas:'lab',termos:'lab',unidades:'cad',pessoas:'cad',pendencias:'cad',usuarios:'cad',usuario:'cad',precos:'cad',fornecedores:'cad',fornecedor:'cad',perfis:'cad',pessoa_nova:'cad',compras:'comp','compras-novo':'comp','compras-pedidos':'comp','compras-aprov':'comp','compras-pag':'comp','compras-cad':'cad',compra:'comp','compras-mes':'comp','compra-mes':'comp','compras-inv':'comp','compras-estoque':'comp','compras-transf':'comp',inventario:'comp','doc-inicio':'doc','doc-painel':'doc','doc-item':'doc','doc-conferencia':'doc','doc-vencimentos':'doc','doc-cobrancas':'doc','doc-consulta':'doc','doc-ficha':'doc'};
function marcaMenu(){
  var t=estado.menu||(estado.tela==='pedido'?estado.voltar:estado.tela), g=GRUPO_TELA[t]||'lab';
  var vis=[].some.call(document.querySelectorAll('.barinf a[data-ir="'+t+'"]'),function(x){return !!x.offsetParent});
  document.querySelectorAll('.sub a[data-ir],.barinf a[data-ir]').forEach(function(a){var on=(a.dataset.ir===t&&!(a.closest('.barinf')&&!a.offsetParent&&vis))||!!(a.dataset.grupo&&a.dataset.grupo===g&&!vis);a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  document.querySelectorAll('.mi[data-grupo]').forEach(function(mi){var on=mi.dataset.grupo===g;mi.classList.toggle('on',on);if(on&&(t==='inicio'||t==='unidades'))mi.setAttribute('aria-current','page');else mi.removeAttribute('aria-current')});
}
// mostra no menu só o que o acesso permite (o servidor continua barrando)
function menuPorAcesso(){
  var cad=!!(EU&&EU.cadastros), rec=!!(EU&&EU.receitas);
  document.querySelectorAll('[data-acesso=cadastros]').forEach(function(e){e.hidden=!cad});
  document.querySelectorAll('[data-acesso=receitas]').forEach(function(e){e.hidden=!rec});
  var sol=!!(EU&&((EU.permissoes||[]).indexOf('ped_solicitar')>=0||(EU.permissoes||[]).indexOf('ped_atender')>=0));
  document.querySelectorAll('[data-acesso=solicitacoes]').forEach(function(e){e.hidden=!sol});
  document.querySelectorAll('[data-acesso=planilha]').forEach(function(e){e.hidden=!podePlanilha()});
  var usr=!!(EU&&(EU.permissoes||[]).indexOf('usr_ver')>=0);
  document.querySelectorAll('[data-acesso=usuarios]').forEach(function(e){e.hidden=!usr});
  // valores, notas fiscais e pagamentos: cada um liga ou desliga o seu pedaço do menu (o servidor também barra)
  // Documentos regulatórios (15/12/2026): doc_ver / doc_conferir / doc_consulta; na versão de teste, enquanto essas permissões não existem, só quem gere os acessos (usr_gerir)
  var pm=(EU&&EU.permissoes)||[], teste=!pm.some(function(x){return /^doc_/.test(x)}), gere=pm.indexOf('usr_gerir')>=0;
  // setor fiscal e consultor externo (23/12/2026) entram só no Documentos: sem "ped_ver" o módulo Laboratórios não aparece
  var lab=!!(EU&&EU.permissoes&&pm.indexOf('ped_ver')>=0), dPainel=pm.indexOf('doc_ver')>=0||(teste&&gere);
  document.querySelectorAll('[data-acesso=laboratorios]').forEach(function(e){e.hidden=!!EU&&!lab});
  document.querySelectorAll('[data-acesso=doc-ver]').forEach(function(e){e.hidden=!dPainel});
  var dVer=pm.indexOf('doc_ver')>=0||pm.indexOf('doc_consulta')>=0||(teste&&gere), dConf=pm.indexOf('doc_conferir')>=0||(teste&&gere), dCons=pm.indexOf('doc_consulta')>=0||dConf;
  // Locação (31/12/2026): permissões próprias; quem só tem a Locação (financeiro) vê o módulo com essa aba
  var loc=temLoc();
  document.querySelectorAll('[data-acesso=locacao]').forEach(function(e){e.hidden=!loc});
  document.querySelectorAll('[data-acesso=documentos]').forEach(function(e){e.hidden=!dVer&&!loc});
  document.querySelectorAll('[data-acesso=doc-conferir]').forEach(function(e){e.hidden=!dConf});
  document.querySelectorAll('[data-acesso=doc-processos]').forEach(function(e){e.hidden=!!VC||pm.indexOf('doc_processos')<0||!ehAdmin()});
  document.querySelectorAll('[data-acesso=doc-consulta]').forEach(function(e){e.hidden=!dCons});
  // Compras e estoque (23/12/2026): quem cadastra (Operações, Administrador, Compras) sempre vê; os outros, só depois que a unidade é liberada
  var cMod=pm.indexOf('comp_cadastrar')>=0||(pm.indexOf('comp_ver')>=0&&!!EU.comp_liberado), cTem=function(l){return cMod&&l.some(function(p){return pm.indexOf(p)>=0})};
  document.querySelectorAll('[data-acesso=comp_modulo]').forEach(function(e){e.hidden=!cMod});
  [['comp-pedir',['comp_pedir','comp_conferir']],['comp-aprov',['comp_aprovar','comp_conferir']],['comp-pag',['comp_pagar','comp_conferir']]].forEach(function(x){var ok=cTem(x[1]);document.querySelectorAll('[data-acesso='+x[0]+']').forEach(function(e){e.hidden=!ok})});
  // celular: com mais de um módulo, a barra de baixo mostra um botão por módulo (as telas viram atalhos no início de cada um)
  var bi=$('#barinf'); if(bi) bi.classList.toggle('modulos',!!(EU&&(EU.cadastros||cMod||dVer||loc)));
  ['pagamentos','valores','notas','comp_ver','comp_cadastrar'].forEach(function(p){var ok=!!(EU&&(EU.permissoes||[]).indexOf(p)>=0);document.querySelectorAll('[data-acesso='+p+']').forEach(function(e){e.hidden=!ok})});
}
// nesta fase quem cria pedido é a central (Operações); o servidor continua decidindo
// unidade (ped_solicitar): o novo pedido começa pela receita
function podeSolicitar(){return !!(EU&&EU.pode_gravar&&(EU.permissoes||[]).indexOf('ped_solicitar')>=0)}
// Portal Omie (função omie): todas as unidades e ver pedidos, mais valores, notas e pagamentos para a situação; robôs para sincronizar
function podeOmie(){return podeCriar()&&!!EU.todas&&['ped_ver','valores','notas','pagamentos'].every(temPerm)}
function podeCriar(){return !!(EU&&EU.pode_gravar&&(EU.papeis||[EU.papel]).some(function(p){return ['operacoes','admin','central','compras'].indexOf(p)>=0}))}
function iniciais(n){var p=String(n||'?').replace(/[^A-Za-zÀ-ÿ\s]/g,' ').trim().split(/\s+/);if(!p[0])p=['?'];return ((p[0]||'?')[0]+(p.length>1?p[p.length-1][0]:'')).toUpperCase()}

/* ---------- acesso: login, troca de senha, autenticador ---------- */
function telaAcesso(h){
  casca(false); fecharDlg();
  // tela de entrada em duas metades: marca à esquerda, formulário à direita (no celular, marca em cima)
  $('#tela').innerHTML='<div class="acesso-split"><aside class="acesso-marca"><div class="am-in"><img src="img/drhair-logo-horizontal-clara.svg" alt="Dr. Hair" width="300" height="91"><span class="am-fio" aria-hidden="true"></span><h2>Sistema de Operações</h2><p>Cada pessoa entra com a própria conta. Seus dados ficam protegidos.</p></div><span class="am-rod">Dr. Hair · uso interno</span></aside>'+
    '<div class="acesso-form"><section class="acesso">'+h+'<p class="acesso-seg"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Conexão segura · acesso individual</p></section></div></div>';
  var f=$('#tela input'); if(f) f.focus();
}
var PAPEL={operacoes:'Superadministrador',admin:'Administrador',compras:'Compras',financeiro:'Financeiro',socio:'Sócio',gestora:'Gestor',unidade:'RT (Responsável técnico)',profissional:'Profissional técnico',colaborador:'Profissional técnico',central:'Central',leitura:'Somente leitura',fiscal:'Setor fiscal',consultor:'Consultor externo'};
function topoUsuario(){
  var u=$('#usuario');
  if(!EU){u.hidden=true;u.innerHTML='';return}
  u.hidden=false;
  u.innerHTML='<button type="button" class="usr" id="usr-btn" aria-haspopup="true" aria-expanded="false" aria-label="Menu do usuário: '+esc(EU.nome)+'">'+esc(iniciais(EU.nome))+'</button>'+
    '<div class="usrpop" id="usr-pop" hidden><div class="nm">'+esc(EU.nome)+'</div><div class="pf">'+esc(PAPEL[EU.papel]||EU.papel||'')+(EU.email?' · '+esc(EU.email):'')+'</div>'+
    ((EU.permissoes||[]).indexOf('usr_vercomo')>=0&&!EU.ver_como?'<button type="button" id="vc-abrir">Ver como outra pessoa…</button>':'')+(EU.ver_como?'<button type="button" id="vc-sair">Voltar à minha conta</button>':'')+
    '<button type="button" id="tema2">'+esc($('#tema').textContent)+'</button>'+
    '<button type="button" id="sair">Sair</button></div>';
}
function mostrarLogin(msg){
  EU=null; topoUsuario(); try{localStorage.removeItem(CH_ATIV)}catch(e){} // sem sessão não há atividade a medir; o próximo login começa do zero
  telaAcesso('<div class="ac-logo"><img src="img/drhair-logo-horizontal-clara.svg" alt="Dr. Hair" width="240" height="73"></div><h1>Entrar</h1><p>Use o e-mail e a senha do Sistema de Operações.</p>'+(msg?'<div class="alerta">'+esc(msg)+'</div>':'')+
    '<form id="f-login" novalidate><label class="campo"><span>E-mail</span><input class="ent" id="l-email" type="email" autocomplete="username" required></label>'+
    '<label class="campo"><span>Senha</span><input class="ent" id="l-senha" type="password" autocomplete="current-password" required></label>'+
    '<div id="l-erro"></div><button class="botao grande" type="submit">Entrar</button></form>'+
    '<p class="nota" style="margin-top:14px">Primeiro acesso? <button type="button" class="link" id="l-pa" style="background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit">Escolha a sua senha</button> e peça a liberação à Operações.</p>');
}
function mostrarPrimeiroAcesso(msg){
  telaAcesso('<div class="ac-logo"><img src="img/drhair-logo-horizontal-clara.svg" alt="Dr. Hair" width="240" height="73"></div><h1>Primeiro acesso</h1><p>Use o e-mail cadastrado no sistema, a senha temporária que você recebeu e escolha a sua senha (mínimo de 10 caracteres, com letras e números). Depois, peça à Operações para liberar o seu acesso: ele só funciona depois da liberação.</p>'+(msg?'<div class="alerta">'+esc(msg)+'</div>':'')+
    '<form id="f-pa" novalidate><label class="campo"><span>E-mail</span><input class="ent" id="pa-email" type="email" autocomplete="username" required></label>'+
    '<label class="campo"><span>Senha temporária recebida</span><input class="ent" id="pa-temp" type="password" autocomplete="current-password" required></label>'+
    '<label class="campo"><span>Escolha a sua senha</span><input class="ent" id="pa-senha" type="password" autocomplete="new-password" minlength="10" required></label>'+
    '<label class="campo"><span>Repita a senha</span><input class="ent" id="pa-rep" type="password" autocomplete="new-password" required></label>'+
    '<div id="pa-erro"></div><button class="botao grande" type="submit">Pedir liberação do acesso</button></form>'+
    '<p class="nota" style="margin-top:14px"><button type="button" class="link" id="pa-voltar" style="background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit">Voltar para entrar</button></p>');
}
async function pedirAcesso(e){
  e.preventDefault();
  var em=$('#pa-email').value.trim().toLowerCase(), tp=$('#pa-temp').value, se=$('#pa-senha').value, rp=$('#pa-rep').value, out=$('#pa-erro'), bt=$('#f-pa button');
  if(!em){out.innerHTML='<div class="erro">Digite o seu e-mail.</div>';return}
  if(!tp){out.innerHTML='<div class="erro">Digite a senha temporária que você recebeu.</div>';return}
  if(se.length<10){out.innerHTML='<div class="erro">A senha precisa ter pelo menos 10 caracteres.</div>';return}
  if(!/[A-Za-z]/.test(se)||!/\d/.test(se)){out.innerHTML='<div class="erro">Use letras e números na senha.</div>';return}
  if(se!==rp){out.innerHTML='<div class="erro">As duas senhas não são iguais.</div>';return}
  bt.disabled=true; bt.textContent='Enviando…'; out.innerHTML='';
  try{
    var r=await fetch(SUPA_URL+'/functions/v1/acesso-solicitar',{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPA_KEY,Authorization:'Bearer '+SUPA_KEY},body:JSON.stringify({email:em,senha:se,senha_atual:tp})});
    var j=await r.json().catch(function(){return {}});
    if(!r.ok){bt.disabled=false;bt.textContent='Pedir liberação do acesso';out.innerHTML='<div class="erro">'+esc(j.erro||'Não foi possível agora. Tente de novo.')+'</div>';return}
    telaAcesso('<div class="ac-logo"><img src="img/drhair-logo-horizontal-clara.svg" alt="Dr. Hair" width="240" height="73"></div><h1>Pedido registrado</h1><p>'+esc(j.mensagem||'Fale com a Operações para liberar o seu acesso.')+'</p><p class="nota"><button type="button" class="link" id="pa-voltar" style="background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit">Voltar para entrar</button></p>');
  }catch(x){bt.disabled=false;bt.textContent='Pedir liberação do acesso';out.innerHTML='<div class="erro">Não foi possível agora. Verifique a conexão e tente de novo.</div>'}
}
async function entrar(e){
  e.preventDefault();
  var em=$('#l-email').value.trim().toLowerCase(), se=$('#l-senha').value, out=$('#l-erro'), bt=$('#f-login button');
  if(!em||!se){out.innerHTML='<div class="erro">Preencha o e-mail e a senha.</div>';return}
  bt.disabled=true; bt.textContent='Entrando…'; out.innerHTML='';
  var r=await sb.auth.signInWithPassword({email:em,password:se});
  if(r.error){
    bt.disabled=false; bt.textContent='Entrar';
    var m=/banned/i.test(r.error.message)?'Seu acesso ainda não foi liberado pela Operações. Fale com a Operações.':/invalid/i.test(r.error.message)?'E-mail ou senha incorretos.':(/rate|many/i.test(r.error.message)?'Muitas tentativas. Espere alguns minutos e tente de novo.':'Não foi possível entrar agora. Tente de novo.');
    out.innerHTML='<div class="erro">'+esc(m)+'</div>'; return;
  }
  await iniciar();
}
function mostrarTrocaSenha(){
  telaAcesso('<h1>Troque a senha temporária</h1><p>Por segurança, crie a sua senha antes de usar o sistema. Use pelo menos 10 caracteres, com letras e números.</p>'+
    '<form id="f-senha" novalidate><label class="campo"><span>Nova senha</span><input class="ent" id="s-nova" type="password" autocomplete="new-password" minlength="10" required></label>'+
    '<label class="campo"><span>Repita a nova senha</span><input class="ent" id="s-rep" type="password" autocomplete="new-password" required></label>'+
    '<div id="s-erro"></div><button class="botao grande" type="submit">Salvar nova senha</button></form>');
}
async function salvarSenha(e){
  e.preventDefault();
  var n=$('#s-nova').value, rp=$('#s-rep').value, out=$('#s-erro'), bt=$('#f-senha button');
  if(n.length<10){out.innerHTML='<div class="erro">A nova senha precisa ter pelo menos 10 caracteres.</div>';return}
  if(!/[A-Za-z]/.test(n)||!/\d/.test(n)){out.innerHTML='<div class="erro">Use letras e números na nova senha.</div>';return}
  if(n!==rp){out.innerHTML='<div class="erro">As duas senhas não são iguais.</div>';return}
  bt.disabled=true; bt.textContent='Salvando…';
  try{await api('trocar_senha',{nova:n}); await sb.auth.refreshSession(); avisar('Senha trocada.'); await iniciar()}
  catch(x){bt.disabled=false;bt.textContent='Salvar nova senha';if($('#s-erro'))$('#s-erro').innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}
var mfaFator=null;
async function mostrarMfa(){
  telaAcesso('<p class="vazio">Preparando o aplicativo autenticador…</p>');
  var l=await sb.auth.mfa.listFactors();
  if(l.error){telaAcesso('<div class="erro">'+esc('Não foi possível consultar o autenticador. Saia e entre de novo.')+'</div><button class="botao grande" type="button" id="sair">Sair</button>');return}
  var ok=(l.data.totp||[]).filter(function(f){return f.status==='verified'});
  if(ok.length){
    mfaFator=ok[0].id;
    telaAcesso('<h1>Código do autenticador</h1><p>Abra o aplicativo autenticador no celular e digite o código de 6 números de “Pedidos Dr. Hair”.</p>'+formCodigo());
    return;
  }
  // remove cadastros começados e não concluídos
  var pend=(l.data.all||[]).filter(function(f){return f.status!=='verified'});
  for(var i=0;i<pend.length;i++){await sb.auth.mfa.unenroll({factorId:pend[i].id})}
  var en=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'Pedidos Dr. Hair'});
  if(en.error){telaAcesso('<div class="erro">Não foi possível iniciar o cadastro do autenticador ('+esc(en.error.message)+'). Saia e entre de novo.</div><button class="botao grande" type="button" id="sair">Sair</button>');return}
  mfaFator=en.data.id;
  var qr=svgQr(en.data.totp.qr_code||'');
  telaAcesso('<h1>Cadastre o autenticador</h1><p>Quem cuida do financeiro entra com senha <b>e</b> um código do celular. É feito uma vez só.</p>'+
    '<ol class="passos"><li>Instale no celular um aplicativo autenticador (Google Authenticator ou Microsoft Authenticator).</li><li>No aplicativo, toque em “adicionar” e leia o código abaixo com a câmera.</li><li>Digite o código de 6 números que aparecer.</li></ol>'+
    '<div class="qr"><img alt="Código QR para cadastrar o autenticador" src="'+esc(qr)+'"></div>'+
    '<div style="font-size:12px;color:var(--muted);margin-bottom:4px">Sem câmera? Digite esta chave no aplicativo:</div><div class="segredo">'+esc(en.data.totp.secret)+'</div>'+formCodigo());
}
function svgQr(q){
  // o Supabase devolve 'data:image/svg+xml;utf-8,<svg…>' sem codificar; normaliza para uma imagem válida
  var svg=q;
  for(var i=0;i<3;i++){
    if(svg.indexOf('data:')===0) svg=svg.slice(svg.indexOf(',')+1);
    else if(/^%/.test(svg)){try{svg=decodeURIComponent(svg)}catch(e){break}}
    else break;
  }
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
function formCodigo(){
  return '<form id="f-mfa" novalidate><label class="campo"><span>Código de 6 números</span><input class="ent codigo" id="m-cod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label>'+
    '<div id="m-erro"></div><button class="botao grande" type="submit">Confirmar</button></form><p style="margin-top:14px"><button type="button" class="link" id="sair">Sair e entrar com outra conta</button></p>';
}
async function confirmarMfa(e){
  e.preventDefault();
  var c=$('#m-cod').value.replace(/\D/g,''), out=$('#m-erro'), bt=$('#f-mfa button');
  if(c.length!==6){out.innerHTML='<div class="erro">Digite os 6 números do aplicativo.</div>';return}
  bt.disabled=true; bt.textContent='Conferindo…';
  var r=await sb.auth.mfa.challengeAndVerify({factorId:mfaFator,code:c});
  if(r.error){bt.disabled=false;bt.textContent='Confirmar';out.innerHTML='<div class="erro">Código não confere. Espere o próximo código no aplicativo e tente de novo.</div>';return}
  await iniciar();
}
function limpaVC(){VC='';try{sessionStorage.removeItem('dh_vc')}catch(e){}}
async function sair(aviso){limpaVC();document.body.classList.remove('vc-on');await sb.auth.signOut().catch(function(){});cache={inicio:null,pedidos:null,pag:null};EU=null;menuPorAcesso();mostrarLogin(aviso)}

// 26/12/2026: encerra a sessão depois de 120 minutos sem mouse, teclado ou toque (digitar conta como atividade, então formulário aberto não cai).
// O último movimento fica no localStorage: vale entre abas e também para quem fecha o navegador e volta depois.
var CH_ATIV='dh-pedidos-atividade', OCIO_MS=120*60000, ultAtiv=0, AVISO_OCIO='Sessão encerrada por inatividade. Entre de novo.';
function marcaAtividade(){var t=Date.now();if(t-ultAtiv<30000)return;ultAtiv=t;try{localStorage.setItem(CH_ATIV,String(t))}catch(e){}}
function ociosoDemais(){var t=0;try{t=+localStorage.getItem(CH_ATIV)||0}catch(e){}return t>0&&Date.now()-t>OCIO_MS}
['mousemove','mousedown','keydown','touchstart','scroll','wheel'].forEach(function(ev){document.addEventListener(ev,marcaAtividade,{passive:true,capture:true})});
setInterval(function(){if(EU&&ociosoDemais())sair(AVISO_OCIO)},60000);

var preInicio=null;
// quem entra só pelo Documentos não tem Início dos Laboratórios: a tela de abertura é a do módulo
function temLoc(){var pm=(EU&&EU.permissoes)||[];return !VC&&pm.some(function(p){return /^loc_/.test(p)||(window.LOC_TESTE&&p==='doc_conferir')})}
function soLoc(){var pm=(EU&&EU.permissoes)||[];return temLoc()&&pm.indexOf('doc_ver')<0&&pm.indexOf('doc_consulta')<0}
function soDoc(){return !!(EU&&EU.permissoes&&EU.permissoes.indexOf('ped_ver')<0&&EU.permissoes.some(function(p){return /^(doc|loc)_/.test(p)}))}
function soDocGuardado(){try{return sessionStorage.getItem('dh_so_doc')==='1'}catch(e){return false}}
async function iniciar(){
  var s=(await sb.auth.getSession()).data.session;
  if(!s){mostrarLogin();return}
  if(ociosoDemais()){await sair(AVISO_OCIO);return}
  ultAtiv=0;marcaAtividade();
  // as unidades vêm junto com a sessão (antes era uma depois da outra)
  var pUn=api('unidades',undefined,undefined,true).then(function(r){return r.unidades||[]}).catch(function(){return null});
  // indo para o Início: os números e o painel já saem junto com a sessão (só valem se a unidade e o "ver como" não mudarem)
  var h0=(location.hash||'').slice(1); preInicio=null;
  if((h0===''||h0==='inicio')&&!soDocGuardado()){
    var u0={unidade_id:estado.unidade};
    preInicio={un:estado.unidade,vc:VC,ini:api('inicio',u0,undefined,true),painel:api('painel',u0,PAINEL_API,true)};
    preInicio.ini.catch(function(){});preInicio.painel.catch(function(){});
  }
  try{EU=await api('sessao')}
  catch(x){
    if(VC&&(x.corpo.codigo==='sem_vercomo'||x.corpo.codigo==='nao_encontrado')){
      // antes a tela só recarregava sem dizer nada: agora explica por que não deu para ver como a pessoa
      try{sessionStorage.setItem('dh_vc_erro',x.corpo.codigo==='sem_vercomo'?'Você não pode ver o sistema como outra pessoa.':'Não dá para ver como essa pessoa: o perfil dela não inclui nenhum módulo deste sistema (ou o acesso dela está desativado).')}catch(e2){}
      limpaVC();location.reload();return}
    if(x.status===403&&x.corpo.codigo==='sem_acesso'){await sb.auth.signOut();mostrarLogin(x.message);return}
    if(x.status!==401) telaAcesso('<div class="erro">'+esc(x.message)+'</div><button class="botao grande" type="button" id="recarregar">Tentar de novo</button>');
    return;
  }
  try{if(soDoc())sessionStorage.setItem('dh_so_doc','1');else sessionStorage.removeItem('dh_so_doc')}catch(e4){}
  topoUsuario();
  if(EU.trocar_senha){mostrarTrocaSenha();return}
  if(EU.precisa_mfa&&EU.aal!=='aal2'){mostrarMfa();return}
  UNIDADES=await pUn;
  if(UNIDADES===null){try{UNIDADES=(await api('unidades')).unidades||[]}
  catch(x){try{UNIDADES=(await api('pedidos',{limite:1})).unidades||[]}catch(y){UNIDADES=[]}}} // API antiga sem a ação 'unidades'
  // Compras por unidade: pergunta uma vez se já está liberado para a pessoa; a tela não espera a resposta
  var pc=EU.permissoes||[];
  EU.comp_acesso=pc.indexOf('comp_cadastrar')>=0?Promise.resolve(true):pc.indexOf('comp_ver')<0?Promise.resolve(false):
    api('acesso',{},SUPA_URL+'/functions/v1/compras-api',true).then(function(r){EU.comp_liberado=!!r.liberado;menuPorAcesso();return EU.comp_liberado}).catch(function(){return false});
  if(/^(compra|inventario)/.test(h0)) await EU.comp_acesso; // entrou direto numa tela do Compras: espera saber se está liberado
  casca(true); montaUnidades(); menuPorAcesso(); faixaVC();
  try{var vcErro=sessionStorage.getItem('dh_vc_erro');if(vcErro){sessionStorage.removeItem('dh_vc_erro');avisar(vcErro)}}catch(e3){}
  rota(true);
}

/* ---------- Ver como outra pessoa (só administrador; só consulta; fica registrado) ---------- */
function faixaVC(){
  var b=$('#vcbar'); if(!b) return;
  if(!EU||!EU.ver_como){b.hidden=true;b.innerHTML='';document.body.classList.remove('vc-on');return}
  var n=EU.todas?'todas as unidades':plural((UNIDADES||[]).length,'unidade','unidades');
  b.innerHTML='<span class="t">Você está vendo o sistema como <b>'+esc(EU.ver_como.nome)+'</b> ('+esc(PAPEL[EU.papel]||EU.papel||'')+' · '+esc(n)+'). Só consulta: nada do que você fizer aqui é gravado.</span><button type="button" id="vc-sair2">Voltar à minha conta</button>';
  b.hidden=false; document.body.classList.add('vc-on');
}
async function abrirVC(){
  abrirDlg('Ver como outra pessoa','<div class="dlg-corpo"><p class="fraco" style="margin:0 0 10px">Você verá o sistema exatamente como a pessoa vê (menus, unidades e botões), só para consulta. Nada é gravado, e cada entrada neste modo fica registrada.</p><div id="vc-lista" class="vazio">Carregando as pessoas…</div><div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="button" class="botao" id="vc-ir" disabled>Ver como esta pessoa</button></div>');
  try{
    var r=await api('usuarios_lista',{},window.DH.usuariosApi);
    var l=(r.usuarios||[]).filter(function(u){return u.ativo&&u.email!==EU.email});
    $('#vc-lista').className='';
    $('#vc-lista').innerHTML=l.length?'<label class="campo"><span>Pessoa</span><select class="ent" id="vc-sel"><option value="">Escolha…</option>'+l.map(function(u){return '<option value="'+esc(u.email)+'">'+esc(u.nome)+' — '+esc((u.perfis||[]).join(', ')||'sem perfil')+' ('+(u.n_un===null?'todas as unidades':plural(u.n_un||0,'unidade','unidades'))+')</option>'}).join('')+'</select></label>':'<p class="fraco">Nenhuma outra pessoa com acesso ativo.</p>';
    var sl=$('#vc-sel'); if(sl) sl.addEventListener('change',function(){var bt=$('#vc-ir'); if(bt) bt.disabled=!sl.value});
  }catch(x){$('#vc-lista').className='';$('#vc-lista').innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}
function entraVC(){var s=$('#vc-sel');if(!s||!s.value)return;VC=s.value;try{sessionStorage.setItem('dh_vc',VC)}catch(e){}location.reload()}

/* ---------- Início ---------- */
function defCartoes(d){
  var c=d.cartoes;
  var sl=d.solic||{assinar:0,termos:0};
  return [
   {g:'Receitas',so:!!(sl.assinar||sl.termos||sl.conferir),itens:[
    {acao:'Pré-pedidos em conferência — receita assinada para conferir',det:'Compras: conferir a receita assinada com a digitada e aprovar (o pedido é liberado) ou devolver à unidade.',c:'--blue',r:{n:sl.conferir||0,v:sl.conferir_v===null?null:sl.conferir_v||0},ir:['receitas','conferencia'],oculto:!sl.conferir},
    {acao:'Pré-pedidos aguardando a receita assinada',det:'Unidade: anexar a receita assinada (ou cancelar o pré-pedido). O valor é pela tabela de preço de hoje.',c:'--amber',r:{n:sl.assinar,v:sl.assinar_v===null?null:sl.assinar_v||0},ir:['receitas','unidade'],oculto:!sl.assinar},
    {acao:'Termos a regularizar',det:'Sem termo, termo vencido, RT do termo fora da unidade ou termo de outra pessoa. Não bloqueia o pedido.',c:'--blue',r:{n:sl.termos,v:0},ir:['termos',''],semValor:'unidades precisam regularizar',oculto:!sl.termos}]},
   {g:'Financeiro',itens:[
    {acao:'Solicitar pagamento',det:'O laboratório marcou FINALIZAÇÃO e o pagamento do pedido ainda está pendente. Ao financeiro (PIX e boleto) ou ao sócio (cartão).',c:'--blue',r:c.pedirPag||{n:0,v:0},ir:['pedidos','pedirPag']},
    {acao:'Aguardando o financeiro pagar',det:'Pagamento já solicitado (ou link enviado) e ainda não pago.',c:'--gray',r:c.pagEspera||{n:0,v:0},ir:['pedidos','pagEspera']},
    {acao:'Pedir pagamento ao financeiro — vencidas',det:'PIX e boleto vencidos sem nenhuma baixa (Omie, comprovante ou planilha). Comprovante parcial: a diferença.',c:'--red',r:c.Vfin||c.V,ir:['pagamentos','V:financeiro'],oculto:!temPerm('pagamentos')},
    {acao:'Pedir pagamento ao sócio — vencidas no cartão',det:'Cartão vencido sem nenhuma baixa. O comprovante do sócio vai ao laboratório para a baixa.',c:'--red',r:c.Vsoc||{n:0,v:0},ir:['pagamentos','V:sócio'],oculto:!temPerm('pagamentos')||!c.Vsoc||!c.Vsoc.n},
    {acao:'Pedir para programar — vencem nos próximos 7 dias',det:'Vencem até '+dt(d.h7)+'. Financeiro (PIX e boleto) ou sócio (cartão).',c:'--blue',r:c.A7,ir:['pagamentos','A7']},
    {acao:'Confirmar a forma de pagamento com o laboratório',det:'Pedido no cartão com boleto emitido. Confirmar a forma e, com o sócio e o financeiro, se algo já foi pago; se foi, pedir a correção ao laboratório.',c:'--amber',r:c.F||{n:0,v:0},ir:['pagamentos','F'],oculto:!temPerm('pagamentos')||!c.F||!c.F.n},
    {acao:'Confirmar pagamento com quem pagou',det:'A planilha do laboratório diz pago, mas não há comprovante nem baixa na Omie. Confirmar com o financeiro (ou o sócio, no cartão) e pedir o comprovante.',c:'--amber',r:c.C||{n:0,v:0},ir:['pagamentos','C'],oculto:!temPerm('pagamentos')},
    {acao:'Cobrar baixa na Omie ao laboratório',det:'Quitadas com comprovante, mas a Omie ainda não baixou. Pedir ao laboratório a baixa na Omie.',c:'--amber',r:c.P,ir:['pagamentos','P']}]},
   {g:'Laboratório',itens:[
    {acao:'Cobrar laboratório — prazo de entrega vencido',det:'Ainda não chegaram à unidade e o prazo oficial de entrega já passou.',c:'--red',r:c.atraso,ir:['pedidos','atraso']},
    {acao:'Confirmar recebimento — a caminho há mais de 7 dias ou enviado há mais de 30',det:'Saíram há mais de uma semana, ou foram enviados há mais de 30 dias, e ninguém confirmou a chegada. A lista mostra o motivo de cada um.',c:'--amber',r:c.caminho,ir:['pedidos','caminho']},
    {acao:'Confirmar o envio — pedidos em rascunho',det:'Criados no sistema novo e ainda não enviados ao laboratório.',c:'--blue',r:c.rasc||{n:0,v:0},ir:['pedidos','D'],oculto:!c.rasc||!c.rasc.n},
    {acao:'Validar planilha e pedidos de venda — sem pedido no sistema',det:'O laboratório lançou na planilha, ou colocou no Drive, um pedido que não liga a nenhum do sistema. Ligar ao pedido certo ou criar.',c:'--amber',r:c.planVal||{n:0,v:0},ir:['planilha',''],semValor:'linhas da planilha',oculto:!c.planVal||!c.planVal.n}]},
   {g:'Notas e pedido de venda',so:!!(c.nfDiv||(c.omie&&c.omie.n)),itens:[
    {acao:'Omie: pendências',det:'Notas sem pedido, cobranças manuais sem pedido e parcelas vencidas. Clique para ver a lista da última leitura.',c:'--amber',r:c.omie||{n:null,v:null},ir:['omie',''],semValor:"da última leitura do Omie",oculto:!(c.omie&&c.omie.n)},
    {acao:'Conferir diferenças pedido × nota fiscal',det:'A nota do laboratório não bate com a tabela de preço, com o pedido (itens, frete) ou com o valor cobrado. Decidir: cobrar o laboratório ou corrigir.',c:'--amber',r:c.nfDiv||{n:0,v:0},ir:['notas','nf']},
    {acao:'Conferir diferenças com o pedido de venda',det:'O pedido de venda do laboratório veio diferente do que o sistema tinha (abertas no sistema antigo).',c:'--amber',r:c.pvDiv||{n:0,v:0},ir:['notas','pv'],semValor:'diferenças de itens, datas e valores',oculto:!c.pvDiv},
    {acao:'Cobrar o laboratório — diferenças',det:'Diferenças marcadas para o laboratório corrigir. O valor é o cobrado acima da tabela, mais a bonificação cobrada e a diferença entre o valor cobrado e as notas.',c:'--blue',r:c.labDiv||{n:0,v:0},ir:['notas','lab']},
    {acao:'Cobrado acima da tabela — pedir ao laboratório',det:'Preço da nota maior que a tabela da data de emissão, marcado para cobrar o laboratório.',c:'--amber',r:c.precoAcima||{n:0,v:0},ir:['notas','lab'],oculto:!c.precoAcima}]},
   {g:'Cadastro',itens:[
    {acao:'Unidades sem responsável técnico',det:'Unidades ativas sem RT vigente. Sem RT não há receita assinada nem pedido. Unidades que ainda não abriram devem ficar inativas.',c:'--amber',r:c.semRt||{n:null,v:null},ir:['unidades',''],semValor:'unidades ativas sem RT',oculto:!(c.semRt&&c.semRt.n)},
    {acao:'Pedidos sem itens — falta a receita',det:'Sem produtos cadastrados e sem itens na nota. Lançar os itens pela receita; quando a nota tiver itens, o sistema completa sozinho.',c:'--gray',r:c.semitens,ir:['pedidos','semitens']},
    {acao:'Confirmar recebimento — enviado sem data de envio',det:'O laboratório marcou como enviado, mas não temos data de envio nem de entrega.',c:'--amber',r:c.labEnviou,ir:['pedidos','labEnviou']},
    {acao:'Injemed: anexar documentos (Compras)',det:'A Injemed não tem integração: pedido, nota, boleto e comprovante são anexados na ficha do pedido.',c:'--amber',r:c.faltaDoc||{n:0,v:0},ir:['pedidos','faltaDoc'],oculto:!(c.faltaDoc&&c.faltaDoc.n)}]}];
}
var FILTRO_NOME={atraso:'Prazo de entrega vencido',caminho:'A caminho há mais de 7 dias',semitens:'Pedidos sem itens',labEnviou:'Confirmar recebimento — enviado sem data de envio',faltaDoc:'Injemed: faltam documentos',pedirPag:'Solicitar pagamento (laboratório em finalização)',pagEspera:'Aguardando o financeiro pagar'};
// atalhos das telas de um módulo (só no celular, onde o menu lateral não aparece): os mesmos links do menu, respeitando o acesso
function atalhos(grupo){var mi=document.querySelector('.mi[data-grupo="'+grupo+'"]'),mod=mi&&mi.closest('.mod');if(!mod)return '';
  var l=[].filter.call(mod.querySelectorAll('.sub a[data-ir]'),function(a){return !a.hidden&&a.dataset.ir!==mi.dataset.ir});
  return l.length?'<nav class="atalhos" aria-label="Telas de '+esc(mi.getAttribute('aria-label')||'')+'">'+l.map(function(a){return '<a href="#'+esc(a.dataset.ir)+'" data-ir="'+esc(a.dataset.ir)+'">'+a.innerHTML+'</a>'}).join('')+'</nav>':''}
function titulo(t,ac,linha){return '<div class="tit"><h1>'+esc(t)+'</h1>'+(ac?'<div class="ac">'+ac+'</div>':'')+'</div>'+(linha?'<p class="atual">'+linha+'</p>':'')}
function escopoTxt(){return estado.unidade?esc(nomeUnidade(estado.unidade)):(UNIDADES.length>1?'todas as unidades':'')}
/* painéis de decisão (dados do painel-api): números-chave e gráficos em quadros lado a lado, cores do sistema.
   Dinheiro (débito, gasto, valor por unidade) só para quem tem as permissões "pagamentos" e "valores"; o servidor nem manda os dados para os outros.
   Os gráficos são SVG desenhados na largura real do quadro (redesenham quando a tela muda de tamanho). */
var MES_C=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function mesTxt(m){var p=String(m).split('-');return MES_C[+p[1]-1]+' '+p[0]}
function mesCurto(m){return MES_C[+String(m).split('-')[1]-1]}
function labNome(id){return id==='CP'?'Centro Paulista':id==='INJ'?'Injemed':id}
function labCor(id){return id==='CP'?'var(--g1)':id==='INJ'?'var(--g2)':'var(--g3)'}
function r2(v){return Math.round(v*100)/100}
function ordLab(a,b){return a==='CP'?-1:b==='CP'?1:a<b?-1:1}
var GRAF={};
function legenda(labs){return labs.length>1?'<div class="pn-leg">'+labs.map(function(l){return '<span><i style="background:'+labCor(l)+'"></i>'+esc(labNome(l))+'</span>'}).join('')+'</div>':''}
function quadro(tit,sub,corpo,dec,larga){return '<section class="pn-q'+(larga?' larga':'')+'"><h3>'+esc(tit)+'</h3>'+(sub?'<p class="pn-sub">'+sub+'</p>':'')+corpo+(dec?'<p class="pn-dec"><b>Para decidir:</b> '+dec+'</p>':'')+'</section>'}
function figura(id,alt,desenho){GRAF[id]=desenho;return '<div class="pn-fig" id="'+id+'" style="height:'+alt+'px"></div>'}
function desenhaGraficos(){
  Object.keys(GRAF).forEach(function(id){
    var el=document.getElementById(id); if(!el){delete GRAF[id];return}
    var f=GRAF[id], pinta=function(){var W=el.clientWidth,H=el.clientHeight;if(!W)return;el.innerHTML='<svg width="'+W+'" height="'+H+'" role="img">'+f(W,H)+'</svg>'};
    pinta(); if(window.ResizeObserver&&!el._ro){el._ro=new ResizeObserver(pinta);el._ro.observe(el)}
  });
}
function txt(x,y,t,cls,anc){return '<text x="'+x+'" y="'+y+'"'+(cls?' class="'+cls+'"':'')+(anc?' text-anchor="'+anc+'"':'')+'>'+esc(t)+'</text>'}
function htmlPainel(pn){
  GRAF={};
  var kpis=[], q=[], prazo=pn.prazo||[];
  /* números-chave (não repetem os cartões) */
  var deb=pn.debito, totDeb=0, porLab={}; (deb||[]).forEach(function(x){totDeb+=x.v;porLab[x.lab]=(porLab[x.lab]||0)+x.v});
  if(deb) kpis.push(['Quanto devemos aos laboratórios',R(r2(totDeb)),'todas as parcelas sem pagamento','']);
  var gm={}, fonte={}; (pn.gasto||[]).forEach(function(x){(gm[x.mes]=gm[x.mes]||{v:0,lab:{}});gm[x.mes].v+=x.v;gm[x.mes].lab[x.lab]=(gm[x.mes].lab[x.lab]||0)+x.v;fonte[x.lab]=x.fonte});
  var atual=(pn.hoje||'').slice(0,7), mesesG=Object.keys(gm).sort(), fech=mesesG.filter(function(m){return m<atual}), ult=fech[fech.length-1];
  if(pn.gasto&&ult) kpis.push(['Gasto em '+MESES_R[+ult.slice(5)-1],R(r2(gm[ult].v)),Object.keys(fonte).length>1?'notas fiscais e pedidos sem nota':'notas fiscais','']);
  var rec=0, fora=0; prazo.forEach(function(x){rec+=x.n_recebidos;fora+=x.recebidos_fora_prazo});
  if(rec){var pc=Math.round((rec-fora)*100/rec);kpis.push(['Recebidos no prazo',pc+'%',(rec-fora)+' de '+rec+', últimos 6 meses',pc<70?'ruim':''])}
  prazo.filter(function(x){return x.prazo_real!=null}).forEach(function(x){kpis.push(['Prazo real — '+x.nome,x.prazo_real+' dias','combinado: '+x.prazo_oficial+' dias',x.prazo_real>x.prazo_oficial?'ruim':''])});
  /* 1. quanto pagar e quando */
  if(deb){
    var FX=['Vencido','Até 7 dias','8 a 14 dias','15 a 30 dias','31 a 60 dias','Mais de 60 dias'];
    var fx=FX.map(function(n,i){return {n:n,v:0,lab:{}}}); deb.forEach(function(x){fx[x.faixa].v+=x.v;fx[x.faixa].lab[x.lab]=(fx[x.faixa].lab[x.lab]||0)+x.v});
    fx=fx.filter(function(f,i){return f.v||i<5}); var labs=Object.keys(porLab).sort(ordLab);
    var figD=figura('g-deb',Math.max(170,fx.length*38),function(W,H){
      var L=Math.min(100,W*.26), Rm=104, mx=Math.max.apply(null,fx.map(function(f){return f.v}).concat([1])), bh=Math.min(24,H/fx.length-12), gap=(H-bh*fx.length)/fx.length;
      return fx.map(function(f,i){var y=gap/2+i*(bh+gap), x=L, s=txt(0,y+bh/2+4,f.n,i===0&&f.v?'v ruim':'');
        labs.forEach(function(l){var v=f.lab[l]||0; if(!v) return; var w=v/mx*(W-L-Rm); s+='<rect x="'+x+'" y="'+y+'" width="'+Math.max(1,w-1)+'" height="'+bh+'" rx="3" fill="'+(i===0?'var(--d)':labCor(l))+'"'+(i===0&&l!=='CP'?' opacity=".6"':'')+'><title>'+esc(labNome(l)+' · '+f.n+': '+R(r2(v)))+'</title></rect>'; x+=w});
        return s+txt(x+8,y+bh/2+4,R(r2(f.v)),'v')}).join('')});
    var sete=fx[0].v+fx[1].v;
    q.push(quadro('Quanto pagar e quando','Parcelas sem pagamento, pela data de vencimento. O que já foi pago e só falta a baixa na Omie fica no cartão “Cobrar baixa na Omie”.',legenda(labs)+figD,
      fx[0].v?R(r2(fx[0].v))+' já venceu e mais '+R(r2(fx[1].v))+' vence nos próximos 7 dias: '+R(r2(sete))+' para separar no caixa primeiro. O vencido deve ser conferido com o financeiro antes de cobrar o comprovante.':'nada vencido; separar '+R(r2(fx[1].v))+' para os próximos 7 dias.'));
  }
  /* 2. o laboratório cumpre o prazo? */
  var pm=pn.prazo_mes||[], labsP=prazo.filter(function(x){return pm.filter(function(m){return m.lab===x.lab}).length>=2});
  if(labsP.length){
    var mesesP=[]; pm.forEach(function(m){if(mesesP.indexOf(m.mes)<0)mesesP.push(m.mes)}); mesesP.sort();
    var combinado=labsP[0].prazo_oficial, maxD=Math.max.apply(null,pm.map(function(m){return m.dias}).concat([combinado])), topo=Math.ceil((maxD+5)/15)*15;
    var figP=figura('g-prazo',230,function(W,H){
      var L=30,Rm=14,T=16,B=24, x=function(i){return L+(mesesP.length>1?i*(W-L-Rm)/(mesesP.length-1):0)}, y=function(v){return T+(1-v/topo)*(H-T-B)}, s='';
      for(var v=0;v<=topo;v+=15) s+='<line x1="'+L+'" x2="'+(W-Rm)+'" y1="'+y(v)+'" y2="'+y(v)+'" class="grade"/>'+txt(L-6,y(v)+4,v,'','end');
      labsP.forEach(function(lb){s+='<line x1="'+L+'" x2="'+(W-Rm)+'" y1="'+y(lb.prazo_oficial)+'" y2="'+y(lb.prazo_oficial)+'" class="meta"/>'});
      labsP.forEach(function(lb){
        var pts=mesesP.map(function(m,i){var r=pm.filter(function(z){return z.lab===lb.lab&&z.mes===m})[0];return r?[i,r]:null}).filter(Boolean);
        s+='<path d="'+pts.map(function(p,k){return (k?'L':'M')+x(p[0])+','+y(p[1].dias)}).join('')+'" fill="none" stroke="'+labCor(lb.lab)+'" stroke-width="2.5"/>';
        s+=pts.map(function(p){var r=p[1],acima=r.dias>lb.prazo_oficial;return '<circle cx="'+x(p[0])+'" cy="'+y(r.dias)+'" r="'+(acima?5:4)+'" fill="'+(acima?'var(--d)':labCor(lb.lab))+'" stroke="var(--surface)" stroke-width="2"><title>'+esc(lb.nome+' · '+mesTxt(r.mes)+': média de '+r.dias+' dias · '+r.fora+' de '+r.n+' entregas fora do prazo')+'</title></circle>'}).join('');
        var pico=pts.reduce(function(a,b){return b[1].dias>a[1].dias?b:a}); s+=txt(x(pico[0]),y(pico[1].dias)-12,pico[1].dias+' dias','v','middle');
      });
      mesesP.forEach(function(m,i){if(W>520||i%2===0) s+=txt(x(i),H-6,mesCurto(m),'','middle')});
      return s});
    var abertoTxt=prazo.map(function(x){return esc(x.nome)+': '+x.abertos+' em aberto'+(x.atrasados?', '+x.atrasados+' já passaram do prazo (maior atraso: '+x.maior_atraso+' dias)':'')}).join(' · ');
    var ultP=pm.filter(function(m){return m.lab===labsP[0].lab&&m.mes<atual}).pop();
    q.push(quadro('O laboratório cumpre o prazo?','Dias entre o envio do pedido e a chegada na unidade, média por mês de chegada. Linha tracejada: prazo combinado ('+combinado+' dias).',
      legenda(labsP.map(function(x){return x.lab}))+figP+'<p class="pn-sub">'+abertoTxt+'</p>',
      ultP&&ultP.dias>labsP[0].prazo_oficial?'em '+MESES_R[+ultP.mes.slice(5)-1]+' '+ultP.fora+' de '+ultP.n+' pedidos de '+esc(labsP[0].nome)+' foram recebidos fora do prazo. Pedir antes, contando com o prazo real, e levar estes números para cobrar o laboratório (prazo ou desconto).':'o prazo está sendo cumprido; manter o acompanhamento mensal.'));
  }
  /* 3. quanto gastamos por mês */
  if(mesesG.length){
    var labsG=Object.keys(fonte).sort(ordLab), mxG=Math.max.apply(null,mesesG.map(function(m){return gm[m].v}).concat([1]));
    var figG=figura('g-mes',260,function(W,H){
      var L=8,Rm=8,T=22,B=24, bw=(W-L-Rm)/mesesG.length, y=function(v){return T+(1-v/mxG)*(H-T-B)}, s='';
      [0,.5,1].forEach(function(f){s+='<line x1="'+L+'" x2="'+(W-Rm)+'" y1="'+y(mxG*f)+'" y2="'+y(mxG*f)+'" class="grade"/>'});
      mesesG.forEach(function(m,i){
        var x0=L+i*bw+bw*.2, w=bw*.6, base=0, parcial=m===atual;
        labsG.forEach(function(l){var v=gm[m].lab[l]||0; if(!v) return; var y1=y(base+v), y0=y(base);
          s+='<rect x="'+x0+'" y="'+y1+'" width="'+w+'" height="'+Math.max(1,y0-y1-(base?2:0))+'" rx="3" fill="'+labCor(l)+'"'+(parcial?' opacity=".45"':'')+'><title>'+esc(mesTxt(m)+(parcial?' (até hoje)':'')+' · '+labNome(l)+': '+R(r2(v)))+'</title></rect>'; base+=v});
        if(bw>92) s+=txt(x0+w/2,y(gm[m].v)-7,R(r2(gm[m].v)),'v','middle');
        s+=txt(x0+w/2,H-6,mesCurto(m)+(parcial?' (até hoje)':''),'','middle');
      });
      return s});
    var vals=fech.map(function(m){return gm[m].v}), media=vals.length?vals.reduce(function(a,b){return a+b},0)/vals.length:0;
    q.push(quadro('Quanto gastamos por mês',labsG.map(function(l){return esc(labNome(l))+': '+(fonte[l]==='nf'?'notas fiscais pela data de emissão':'pedidos enviados no mês (sem nota no sistema)')}).join(' · '),
      legenda(labsG)+figG,
      vals.length>1?'nos meses fechados o gasto foi de '+R(r2(Math.min.apply(null,vals)))+' a '+R(r2(Math.max.apply(null,vals)))+' por mês, média de '+R(r2(media))+'. É a base para o orçamento e para negociar preço com o laboratório.':'',true));
  }
  /* 4. unidades que mudaram de ritmo */
  if(pn.ritmo&&pn.ritmo.length&&pn.ritmo_periodo){
    var pr=pn.ritmo_periodo, comR=pn.ritmo[0].va!=null, per=function(a,b){return MES_C[+a.slice(5)-1]+' a '+MES_C[+b.slice(5)-1]};
    var U=pn.ritmo.map(function(x){var a=comR?x.va:x.antes,b=comR?x.vd:x.depois;return {nome:x.nome,a:a,b:b,na:x.antes,nb:x.depois,u:x.ultimo,p:a?(b-a)/a:null}});
    var mxU=Math.max.apply(null,U.map(function(u){return Math.max(u.a,u.b)}).concat([1])), minA=comR?20000:6;
    var linha=function(u,cor){var a=u.a/mxU*100,b=u.b/mxU*100,pc=Math.round(u.p*100);
      var dica=u.nome+': '+per(pr.a1,pr.a2)+' '+(comR?R(r2(u.a)):u.na+' pedidos')+' → '+per(pr.d1,pr.d2)+' '+(comR?R(r2(u.b)):u.nb+' pedidos')+(comR?' ('+u.na+' → '+u.nb+' pedidos)':'')+' · último pedido '+dt(u.u);
      return '<div class="pn-lin" title="'+esc(dica)+'"><span class="n">'+esc(u.nome)+'</span><span class="pn-trilha"><span class="ln" style="left:'+Math.min(a,b)+'%;width:'+Math.abs(b-a)+'%;background:'+cor+'"></span><span class="pa" style="left:'+a+'%"></span><span class="pb" style="left:'+b+'%;background:'+cor+'"></span></span><span class="t" style="color:'+cor+'">'+(pc>0?'+':'')+pc+'%</span></div>'};
    var caiu=U.filter(function(u){return u.p!==null&&u.a>=minA&&u.p<=-.25}).sort(function(a,b){return a.p-b.p});
    var subiu=U.filter(function(u){return u.p!==null&&u.a>=minA&&u.p>=.5}).sort(function(a,b){return b.p-a.p});
    var parado=U.filter(function(u){return u.u&&u.u<diasAntes(pn.hoje,30)}).map(function(u){return esc(u.nome)+' (desde '+dt(u.u)+')'});
    var novas=U.filter(function(u){return !u.a&&u.b}).length;
    if(caiu.length||subiu.length||parado.length){
      q.push(quadro('Quais unidades mudaram de ritmo',(comR?'Compra nos laboratórios':'Pedidos enviados')+': '+per(pr.a1,pr.a2)+' (ponto cinza) contra '+per(pr.d1,pr.d2)+' (ponto colorido). Passe o mouse para ver os valores.'+(novas?' '+novas+(novas===1?' unidade começou':' unidades começaram')+' a comprar no período e não entram na comparação.':''),
        '<div class="pn-2c"><div><h4 class="ruim">Compraram bem menos</h4>'+(caiu.map(function(u){return linha(u,'var(--d)')}).join('')||'<p class="pn-sub">Nenhuma.</p>')+'</div>'+
        '<div><h4 class="bom">Compraram bem mais</h4>'+(subiu.map(function(u){return linha(u,'var(--s)')}).join('')||'<p class="pn-sub">Nenhuma.</p>')+'</div></div>',
        (caiu.length?'ligar para as unidades que caíram ('+caiu.slice(0,3).map(function(u){return esc(u.nome)}).join(', ')+') e ver se estão sem produto ou comprando fora do sistema.':'')+(parado.length?' Sem pedido há mais de 30 dias: '+parado.join(', ')+'.':''),true));
    }
  }
  if(q.length) setTimeout(desenhaGraficos,0);
  return {kpis:kpis.length?'<section class="grupo"><h2>Números-chave</h2><div class="pn-kpis">'+kpis.map(function(k){return '<div class="pn-kpi"><span class="q">'+esc(k[0])+'</span><b class="'+k[3]+'">'+esc(k[1])+'</b><span>'+esc(k[2])+'</span></div>'}).join('')+'</div></section>':'',
    graficos:q.length?'<section class="grupo"><h2>Para decidir</h2><div class="pn-grade">'+q.join('')+'</div></section>':''};
}
function diasAntes(iso,n){var d=new Date(String(iso).slice(0,10)+'T12:00:00');d.setDate(d.getDate()-n);return d.toISOString().slice(0,10)}
/* ---------- link de pagamento no cartão (pedido do dono, 10/12/2026) ----------
   Compras coloca o link no pedido; o sócio paga e anexa o comprovante. */
function temPerm(x){return !!(EU&&(EU.permissoes||[]).indexOf(x)>=0)}
var MAX_VEZES=6;
// quem escolhe as parcelas é o sócio; número menor que o máximo é só a sugestão do Compras
// como o sócio paga (18/12/2026): link do cartão, máquina do laboratório (cartão, sem link) ou PIX (sem link)
var MEIO_NOME={link:'link do cartão',maquina:'máquina do laboratório',pix:'PIX'};
function meioDe(L){return (L&&L.meio)||'link'}
function parcTxt(L){return meioDe(L)==='pix'?'à vista (PIX)':vezesTxt(L.vezes)+(meioDe(L)==='maquina'?' · na máquina do laboratório':'')}
function vezesTxt(n){return (n&&n<MAX_VEZES?'sugestão '+(n===1?'à vista':n+'x')+' · ':'')+'o sócio escolhe, até '+MAX_VEZES+'x'}
function blocoLink(p,pode,canc){
  var L=p.linkPag, mexe=pode&&!canc&&temPerm('pagamentos'), gere=mexe&&temPerm('ped_editar'), paga=mexe&&temPerm('anexar');
  if(!temPerm('pagamentos')) return '';
  if(!L) return gere?'<div class="ac-esq" style="margin-bottom:12px"><button type="button" class="btn" data-link="novo">Pedir pagamento ao sócio (link, máquina ou PIX)</button></div>':'';
  var M=meioDe(L), ehLink=M==='link', nomeL=ehLink?'link':'pedido de pagamento';
  var kv=function(r,v){return '<div><dt>'+r+'</dt><dd>'+v+'</dd></div>'};
  var h='<div class="painel" style="margin-bottom:12px">';
  var ativas=p.parc.filter(function(x){return x.sit!=='X'}), quitado=ativas.length>0&&ativas.every(function(x){return x.sit==='Q'||x.sit==='P'});
  if(!L.pagoEm&&quitado){
    h+='<p style="margin:0"><b>Não pague '+(ehLink?'pelo link':'de novo')+': as parcelas deste pedido já estão pagas.</b></p>'+(gere?'<div class="ac-esq"><button type="button" class="btn perigo" data-link="cancelar">Cancelar '+nomeL+'</button></div>':'');
  }else if(!L.pagoEm){
    h+='<p style="margin:0 0 8px"><b>'+(M==='pix'?'Pagamento por PIX aguardando o sócio':M==='maquina'?'Pagamento na máquina do laboratório aguardando o sócio':'Pagamento no cartão aguardando o sócio')+'</b></p><dl class="kvf">'+kv('Valor',R(L.valor))+kv('Parcelas',esc(parcTxt(L)))+(L.condicoes?kv('Condições',esc(L.condicoes)):'')+
      (!p.parc.some(function(x){return x.sit!=='X'})&&(p.total||0)-L.valor>0.5?kv('Restante do pedido',R((p.total||0)-L.valor)+' sem parcela definida — aguarda a emissão da nota ou do boleto'):'')+
      (L.validade?kv(ehLink?'Link válido até':'Pagar até',dt(L.validade)):'')+(ehLink?kv('Site do pagamento',esc(L.dominio)):kv('Como pagar',M==='pix'?'PIX para o laboratório, sem link':'na máquina do laboratório, sem link'))+'</dl><div class="ac-esq">'+
      (paga?(ehLink?'<a class="btn pri" href="'+esc(L.url)+'" target="_blank" rel="noopener noreferrer">Pagar no cartão</a><button type="button" class="btn" data-link="comprovante">Já paguei: anexar comprovante</button>':'<button type="button" class="btn pri" data-link="comprovante">Já paguei: anexar comprovante</button>'):'')+
      (gere?'<button type="button" class="btn" data-link="mensagem">Mensagem para o WhatsApp</button><button type="button" class="btn" data-link="novo">Trocar '+nomeL+'</button><button type="button" class="btn perigo" data-link="cancelar">Cancelar '+nomeL+'</button>':'')+'</div>';
  }else{
    var solto=!L.lancado, temAberta=p.parc.some(function(x){return x.livre>0});
    h+='<p style="margin:0 0 8px"><b>'+(M==='pix'?'Pago por PIX':M==='maquina'?'Pago na máquina do laboratório':'Pago no cartão pelo link')+'</b></p><dl class="kvf">'+kv('Valor',R(L.valor))+kv('Pago em',dt(L.pagoEm)+(M==='pix'?'':' · '+(L.pagoVezes>1?L.pagoVezes+'x':'à vista')))+kv('Comprovante enviado por',esc(L.pagoPor||'—'))+
      (L.arquivo_id?kv('Comprovante','<button type="button" class="link" data-abrir="'+esc(L.arquivo_id)+'">ver</button>'):'')+'</dl>'+
      (solto&&!temAberta?'<span class="nota">Ainda não há parcela para receber este comprovante. Quando a nota chegar, o Compras lança.</span>':'')+
      (gere?'<div class="ac-esq">'+(solto&&temAberta?'<button type="button" class="btn pri" data-link="lancar">Lançar nas parcelas</button>':'')+'<button type="button" class="btn" data-link="novo">Novo '+nomeL+'</button></div>':'');
  }
  return h+'</div>';
}
function textoLink(p){
  var L=p.linkPag, M=meioDe(L);
  if(M!=='link') return 'Olá! O pedido '+p.num+' ('+p.un+') está aguardando o pagamento para o laboratório liberar.\n\nValor: '+R(L.valor)+'\nComo pagar: '+(M==='pix'?'PIX para o laboratório':'na máquina do laboratório, no cartão, em até '+MAX_VEZES+'x')+(L.condicoes?'\nCondições: '+L.condicoes:'')+
    (L.validade?'\nPagar até: '+dt(L.validade):'')+'\n\nDepois de pagar, anexe o comprovante no sistema: '+location.origin;
  return 'Olá! Segue o link para pagamento no cartão do pedido '+p.num+' ('+p.un+').\n\nValor: '+R(L.valor)+'\nParcelas: você escolhe, até '+MAX_VEZES+'x'+(L.vezes<MAX_VEZES?' (sugestão: '+(L.vezes===1?'à vista':L.vezes+'x')+')':'')+(L.condicoes?'\nCondições: '+L.condicoes:'')+
    (L.validade?'\nVálido até: '+dt(L.validade):'')+'\nLink: '+L.url+'\n\nDepois de pagar, anexe o comprovante no sistema: '+location.origin;
}
var linkRepetidoOk=false;
function acaoLink(qual,bt){
  var d=fichaAtual,p=d.pedido,L=p.linkPag,hoje=d.hoje||HOJE;
  var vezes=function(vazio,sel){var o=opt('',vazio,sel);for(var i=1;i<=MAX_VEZES;i++)o+=opt(i,i===1?'à vista (1x)':i+'x',sel);return '<select class="ent" id="lk-vezes">'+o+'</select>'};
  if(qual==='novo'){
    var aberto=L&&!L.pagoEm?L:null, falta=p.parc.reduce(function(t,x){return t+(x.livre||0)},0), v=aberto?aberto.valor:(falta||p.total||0);
    var m0=aberto?meioDe(aberto):'link';
    abrirDlg((aberto?'Trocar':'Fazer')+' pedido de pagamento ao sócio — '+p.num,'<form id="f-link" novalidate><div class="dlg-corpo">'+
      campoD('Como o sócio paga','<select class="ent" id="lk-meio">'+opt('link','Link de pagamento (cartão)',m0)+opt('maquina','Máquina do laboratório (cartão, sem link)',m0)+opt('pix','PIX (sem link)',m0)+'</select>')+
      '<div id="lk-url-cx"'+(m0==='link'?'':' hidden')+'>'+campoD('Link de pagamento','<input class="ent" id="lk-url" type="url" maxlength="2000" placeholder="https://…" value="'+esc(aberto&&aberto.url||'')+'">')+'</div>'+
      '<div class="duas">'+campoD('Valor (R$)','<input class="ent num" id="lk-valor" inputmode="decimal" value="'+esc(v?valBR(v):'')+'">')+campoD('Sugerir parcelas',vezes('o sócio escolhe',aberto&&aberto.vezes<MAX_VEZES?aberto.vezes:''),'opcional')+'</div>'+
      campoD('Válido até (ou pagar até)','<input class="ent" type="date" id="lk-validade" min="'+hoje+'" value="'+esc(aberto&&aberto.validade||'')+'">','opcional')+
      campoD('Condições','<textarea class="ent" id="lk-cond" maxlength="500" placeholder="Ex.: sem juros">'+esc(aberto&&aberto.condicoes||'')+'</textarea>','opcional')+rodapeDlg('Salvar'));
    return;
  }
  if(!L) return;
  if(qual==='mensagem'){
    abrirDlg('Mensagem para o sócio — '+p.num,'<div class="dlg-corpo"><p style="margin:0 0 12px;color:var(--muted)">Copie e envie ao sócio pelo WhatsApp. <b>O sistema não envia nada sozinho.</b></p><textarea class="txt-cob" id="lk-msg" readonly style="min-height:220px">'+esc(textoLink(p))+'</textarea><div class="acoes-f"><button type="button" class="botao mini" data-copiar="lk-msg">Copiar mensagem</button></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button></div>');
    return;
  }
  if(qual==='cancelar'){
    abrirDlg('Cancelar '+(meioDe(L)==='link'?'link de pagamento':'pedido de pagamento')+' — '+p.num,'<form id="f-link-canc" novalidate><div class="dlg-corpo">'+campoD('Motivo','<textarea class="ent" id="lk-motivo" maxlength="500"></textarea>')+rodapeDlg('Cancelar'));
    return;
  }
  if(qual==='comprovante'){
    linkRepetidoOk=false;
    var Mc=meioDe(L);
    abrirDlg('Comprovante '+(Mc==='pix'?'do PIX':'do cartão')+' — '+p.num,'<form id="f-link-comp" novalidate><div class="dlg-corpo"><p style="margin:0 0 10px;color:var(--muted)">Pagamento de <b>'+R(L.valor)+'</b> '+(Mc==='pix'?'por PIX':Mc==='maquina'?'na máquina do laboratório':'pelo link')+'.</p>'+
      '<div class="duas">'+campoD('Data do pagamento',inData('lk-data',hoje,hoje))+(Mc==='pix'?'<input type="hidden" id="lk-vezes" value="1">':campoD('Em quantas vezes você pagou',vezes('— escolha —','')))+'</div>'+
      campoD('Arquivo do comprovante','<input class="ent" type="file" id="lk-arq" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png">','PDF, JPG ou PNG, até 10 MB')+rodapeDlg('Enviar comprovante'));
    return;
  }
  if(qual==='lancar'){
    bt.disabled=true;
    api('link_lancar',{link_id:L.id}).then(function(r){avisar(r.mensagem);aposGravar()}).catch(function(x){bt.disabled=false;avisar(x.message)});
  }
}
function enviarLink(e){
  e.preventDefault();
  var meio=$('#lk-meio').value, url=meio==='link'?$('#lk-url').value.trim():'', v=r2(numBR($('#lk-valor').value));
  if(meio==='link'&&!/^https:\/\/\S+\.\S+/i.test(url)){erroDlg('Cole o link completo, começando por https://');return}
  if(!(v>0)){erroDlg('Informe o valor do pagamento.');return}
  gravarDlg('f-link','link_salvar',{pedido_id:fichaAtual.pedido.id,meio:meio,url:url,valor:v,vezes:+$('#lk-vezes').value,validade:$('#lk-validade').value,condicoes:$('#lk-cond').value},meio==='link'?'Link gravado.':'Pedido de pagamento gravado.');
}
function enviarLinkCancelar(e){
  e.preventDefault();var m=$('#lk-motivo').value.trim();
  if(m.length<5){erroDlg('Escreva o motivo (pelo menos 5 letras).');return}
  gravarDlg('f-link-canc','link_cancelar',{link_id:fichaAtual.pedido.linkPag.id,motivo:m},meioDe(fichaAtual.pedido.linkPag)==='link'?'Link cancelado.':'Pedido de pagamento cancelado.');
}
async function enviarLinkComp(e){
  if(e) e.preventDefault();
  var data=$('#lk-data').value, f=$('#lk-arq').files[0], bt=$('#f-link-comp button[type=submit]');
  if(!data){erroDlg('Informe a data do pagamento.');return}
  if(!$('#lk-vezes').value){erroDlg('Escolha em quantas vezes você pagou.');return}
  if(!f){erroDlg('Escolha o arquivo do comprovante.');return}
  if(f.size>MAX_ARQ){erroDlg('O arquivo passa de 10 MB. Envie uma versão menor.');return}
  if(!/\.(pdf|jpe?g|png)$/i.test(f.name)){erroDlg('Envie o comprovante em PDF, JPG ou PNG.');return}
  bt.disabled=true;bt.textContent='Enviando…';
  try{
    var r=await api('link_comprovante',{link_id:fichaAtual.pedido.linkPag.id,pago_em:data,vezes:+$('#lk-vezes').value,
      arquivo:{nome:f.name,tipo:f.type,base64:await lerArquivo(f)},confirmar_repetido:linkRepetidoOk});
    fecharDlg();avisar(r.mensagem);aposGravar();
  }catch(x){
    bt.disabled=false;bt.textContent='Enviar comprovante';
    if(x.corpo&&x.corpo.codigo==='repetido'&&$('#dlg-erro'))
      $('#dlg-erro').innerHTML='<div class="alerta"><b>'+esc(x.message)+'</b><br>'+(x.corpo.repetidos||[]).map(function(a){return esc(a.nome)+' — enviado em '+dt(a.em)+(a.pedidos?' (pedido '+esc(a.pedidos)+')':'')}).join('<br>')+
        '<div class="acoes-f"><button type="button" class="botao mini" id="lk-mesmo">É outro pagamento — enviar mesmo assim</button></div></div>';
    else erroDlg(x);
  }
}
// (23/12/2026, pedido do dono) linha da planilha do laboratório sem pedido no sistema: aviso fixo no topo e contador no menu, só para quem resolve (Compras, Operações, Administrador)
function podePlanilha(){return !!(EU&&(EU.permissoes||[]).indexOf('ped_atender')>=0)}
function nPlanilha(d){return (d&&d.planVal&&d.planVal.n)||0}
function marcaPlanilha(d){
  var n=podePlanilha()?nPlanilha(d):0;
  document.querySelectorAll('[data-acesso=planilha] .menu-n').forEach(function(b){b.textContent=n>99?'99+':String(n);b.hidden=!n;b.setAttribute('aria-label',n+' linhas para validar')});
}
function avisoPlanilha(d){
  var n=nPlanilha(d); if(!n||!podePlanilha()) return '';
  return '<div class="faixa-atencao" role="alert"><span><b>Atenção:</b> '+(n===1?'1 item da planilha ou da pasta de pedidos de venda do laboratório está':n+' itens da planilha ou da pasta de pedidos de venda do laboratório estão')+' sem pedido no sistema. Ligue ao pedido certo ou crie o pedido.</span><a class="btn" href="#planilha">Validar planilha</a></div>';
}
// (14/12/2026, pedido do dono) links de pagamento em destaque (faixa âmbar), em colunas alinhadas; link vencido em vermelho
function avisoLinks(d){
  var l=(d&&d.links)||[]; if(!l.length) return '';
  var socio=EU&&EU.papel==='socio', hj=hojeLocal(), comVal=l.some(function(x){return !!x.validade});  // coluna Validade só quando alguma linha tem
  return '<section class="grupo lk-aguarda"><h2>'+(socio?'Pagamentos aguardando você':'Pagamentos aguardando o sócio')+' <span class="lk-n">'+l.length+'</span></h2>'+
    '<div class="lk-painel"><table class="lk-tab"><thead><tr><th>Unidade</th><th>Pedido</th><th class="r">Valor</th><th>Parcelas</th>'+(comVal?'<th>Validade</th>':'')+'<th></th></tr></thead><tbody>'+
    l.map(function(x){var venc=x.validade&&String(x.validade).slice(0,10)<hj;
      return '<tr><td><b>'+esc(x.un)+'</b></td><td>'+esc(x.num)+'</td><td class="r"><b>'+R(x.valor)+'</b></td><td>'+esc(parcTxt(x))+(x.restante?'<br><span class="fraco">restante '+R(x.restante)+' sem parcela definida — aguarda a emissão da nota ou do boleto</span>':'')+'</td>'+
        (comVal?'<td>'+(x.validade?(venc?'<b class="vermelho">vencido em '+dt(x.validade)+'</b>':'até '+dt(x.validade)):'<span class="fraco">—</span>')+'</td>':'')+
        '<td class="r"><button type="button" class="btn'+(socio?' pri':'')+'" data-p="'+esc(x.pedido_id)+'">'+(socio?'Ver e pagar':'Abrir')+'</button></td></tr>'}).join('')+
    '</tbody></table></div></section>';
}

// (21/12/2026) comprovantes novos: o Compras envia ao laboratório (baixa na Omie) e marca como enviado; só aparece para quem pode cobrar
function avisoComprovantes(d){
  var l=(d&&d.comprovantesNovos)||[]; if(!l.length) return '';
  var comVal=l.some(function(x){return x.valor!==null&&x.valor!==undefined});
  return '<section class="grupo lk-aguarda"><h2>Comprovantes novos para enviar ao laboratório <span class="lk-n">'+l.length+'</span></h2>'+
    '<p class="nota" style="margin:0 0 8px">Pago com comprovante, mas a baixa na Omie ainda não foi pedida ao laboratório. Gere a mensagem, envie ao laboratório pelo canal de costume e marque como enviado.</p>'+
    '<div class="lk-painel"><table class="lk-tab"><thead><tr><th>Laboratório</th><th>Unidade</th><th>Pedido</th>'+(comVal?'<th class="r">Valor</th>':'')+'<th>Comprovante entrou em</th><th></th></tr></thead><tbody>'+
    l.map(function(x){return '<tr><td>'+esc(x.labNome)+'</td><td><b>'+esc(x.un)+'</b></td><td>'+esc(x.num)+(x.numLab?'<br><span class="fraco">lab. '+esc(x.numLab)+'</span>':'')+'</td>'+
      (comVal?'<td class="r"><b>'+(x.valor!==null&&x.valor!==undefined?R(x.valor):'—')+'</b></td>':'')+'<td>'+(x.desde?dt(String(x.desde).slice(0,10)):'—')+'</td>'+
      '<td class="r"><button type="button" class="btn pri" data-cob-ped="'+esc(x.pedido_id)+'">Gerar mensagem</button> <button type="button" class="btn" data-env-lab="'+esc(x.pedido_id)+'">Marcar como enviado</button></td></tr>'}).join('')+
    '</tbody></table>'+(l.length>1?'<div class="acoes-f" style="margin-top:8px"><button type="button" class="botao sec mini" data-env-todos="1">Marcar todos como enviados</button></div>':'')+'</div></section>';
}

/* Início em blocos (lote B, 20/12/2026): o esqueleto aparece na hora, com blocos cinza na altura aproximada dos cartões
   e quadros; cada bloco é preenchido quando a sua chamada chega (cartões com 'inicio' e 'resumo'; números-chave e gráficos
   com 'painel'). Ao voltar com dados guardados, só o bloco que mudou é redesenhado, sem a página pular. */
function skCards(n){var h='';for(var i=0;i<n;i++)h+='<div class="card sk-card" aria-hidden="true"><span class="sk sk-l"></span><span class="sk sk-n"></span><span class="sk sk-l2"></span></div>';return h}
function skGrupo(alt){return '<section class="grupo" aria-hidden="true"><span class="sk sk-t"></span><div class="sk sk-box" style="height:'+alt+'px"></div></section>'}
function blocosInicio(d){
  var b={}, iniOk=!!(d&&d.onde), cardsOk=iniOk&&d._cards!==false, pnOk=!!(d&&d.painel!==undefined);
  b.topo=titulo('Laboratórios — o que fazer','','Cada cartão mostra quantos itens pedem ação e quanto dinheiro envolve'+(escopoTxt()?' ('+escopoTxt()+')':'')+'. Clique para ver a lista.')+atalhos('lab')+
    (cardsOk&&pnOk?'':'<p class="sr-only" role="status">Carregando os números…</p>');
  var av='';
  if(d&&d.copia&&d.copia.atrasada) av+='<div class="faixa-atencao" role="alert"><span><b>Atenção:</b> A cópia de segurança de '+(d.copia.esperada?dt(d.copia.esperada):'hoje')+' não foi feita. As três tentativas automáticas falharam. A última cópia guardada é de '+(d.copia.ultima?dt(d.copia.ultima):'(nenhuma)')+'. Peça a quem cuida do sistema para conferir.</span></div>';
  if(cardsOk) av+=avisoPlanilha(d)+avisoLinks(d)+avisoComprovantes(d);
  b.aviso=av;
  var h='';
  if(!cardsOk){[3,8,3,4,2].forEach(function(n){h+='<section class="grupo" aria-hidden="true"><span class="sk sk-t"></span><div class="cards">'+skCards(n)+'</div></section>'})}
  else defCartoes(d).forEach(function(g){
    if(g.so===false) return;
    // cartão sem permissão chega do servidor com n = null: some da tela (e o grupo some se ficar vazio)
    var vis=g.itens.filter(function(c){return !c.oculto&&c.r&&c.r.n!==null});
    if(!vis.length) return;
    h+='<section class="grupo"><h2>'+g.g+'</h2><div class="cards">';
    vis.forEach(function(c){
      var val=c.r.v===null?'':(c.semValor?(typeof c.semValor==='string'?c.semValor:'total ainda não calculado'):R(c.r.v));
      // vermelho só quando há o que fazer: cartão zerado fica neutro
      var cor=c.r.n?c.c:'--gray';
      h+='<button type="button" class="card'+(c.r.n?'':' zero')+'" style="--c:var('+cor+')" data-card="'+c.ir[0]+':'+c.ir[1]+'">'+
         '<span class="ac">'+esc(c.acao)+'</span><span class="nums"><span class="v">'+c.r.n+'</span><span class="val">'+val+'</span></span>'+
         '<span class="det">'+esc(c.det)+'</span></button>';
    });
    h+='</div></section>';
  });
  b.cards=h;
  var pnl=pnOk&&d.painel?htmlPainel(d.painel):{kpis:'',graficos:''};
  if(!iniOk) b.onde=skGrupo(150);
  else{
    var o=d.onde, ordem=['E','L','C'], max=Math.max(1,o.E,o.L,o.C), cor={E:'--blue',L:'--blue',C:'--amber'};
    h='<section class="grupo"><h2>Onde estão os pedidos em aberto</h2><div class="painel"><div class="barras">';
    ordem.forEach(function(s){
      h+='<button type="button" class="barra" data-sit="'+s+'" style="--c:var('+cor[s]+')"><span>'+esc(SIT_P[s][0])+'</span><span class="trilho"><span class="ench" style="width:'+(o[s]/max*100)+'%"></span></span><span class="n">'+o[s]+'</span></button>';
    });
    b.onde=h+'</div><p class="nota-rodape">'+o.abertos+' pedidos em aberto, dos quais '+o.atrasados+' já passaram do prazo de entrega. Recebidos: '+o.recebidos+' · Cancelados: '+o.cancelados+'.</p></div></section>';
  }
  b.kpis=pnOk?pnl.kpis:'<section class="grupo" aria-hidden="true"><span class="sk sk-t"></span><div class="pn-kpis"><div class="sk sk-kpi"></div><div class="sk sk-kpi"></div><div class="sk sk-kpi"></div><div class="sk sk-kpi"></div></div></section>';
  var etp=iniOk?(d.onde.etapas||[]):null;
  if(!etp) b.etapa=skGrupo(240);
  else if(etp.length){
    var mx=Math.max.apply(null,etp.map(function(x){return x.n}).concat([1]));
    b.etapa='<section class="grupo"><h2>Etapa no laboratório</h2><div class="painel"><div class="barras">'+etp.map(function(x){
      return '<button type="button" class="barra" data-etapa-ir="'+esc(x.etapa||'sem')+'" style="--c:var(--blue)"><span>'+esc(x.etapa?etapaTxt(x.etapa):'Sem etapa informada')+'</span><span class="trilho"><span class="ench" style="width:'+(x.n/mx*100)+'%"></span></span><span class="n">'+x.n+'</span></button>'}).join('')+
      '</div><p class="nota-rodape">Pedidos que ainda estão no laboratório, pela etapa da planilha. Clique para ver a lista já filtrada.</p></div></section>';
  }else b.etapa='';
  b.graf=pnOk?pnl.graficos:'<section class="grupo" aria-hidden="true"><span class="sk sk-t"></span><div class="pn-grade"><div class="sk sk-box" style="height:360px"></div><div class="sk sk-box" style="height:360px"></div><div class="sk sk-box larga" style="height:380px"></div></div></section>';
  return b;
}
/* (25/12/2026) o bloco "Saúde do sistema" saiu da tela: cada alerta virou cartão ou ficou no módulo dele. A verificação diária segue no banco. */
function ehAdmin(){return !!(EU&&(EU.papeis||[EU.papel]).some(function(p){return p==='operacoes'||p==='admin'}))}
var IB=function(k){return '<div class="ib" data-ib="'+k+'"></div>'};
function telaInicio(){return IB('topo')+IB('aviso')+IB('cards')+'<div class="pn-2"><div class="pn-col">'+IB('onde')+IB('kpis')+'</div>'+IB('etapa')+'</div>'+IB('graf')}
// desenha o Início: na primeira vez monta a casca dos blocos; depois troca só o bloco cujo conteúdo mudou
function pintaInicio(d){
  var el=$('#tela'); if(!el||estado.tela!=='inicio') return;
  if(!el.querySelector(':scope>[data-ib="topo"]')) el.innerHTML=telaInicio();
  var b=blocosInicio(d); marcaPlanilha(d);
  Object.keys(b).forEach(function(k){var x=el.querySelector('[data-ib="'+k+'"]');if(x&&x._ib!==b[k]){x.innerHTML=b[k];x._ib=b[k]}});
  el.setAttribute('aria-busy',String(!(d&&d.onde&&d._cards!==false&&d.painel!==undefined)));
}

/* ---------- Pedidos ---------- */
function filtrosPedidos(){return {busca:'',sit:estado.sit,lab:estado.lab,so_acao:estado.acao,especial:estado.especial,unidade_id:estado.unidade,de:estado.pDe,ate:estado.pAte,pag:estado.pPag,ordem:estado.pOrdem,etapa:estado.pEtapa,aberto:estado.pAberto?1:0,nf:estado.pNf,atrasado:estado.pAtraso,sit_pag:estado.pSitPag,nao_bate:estado.naoBate?1:0}}
function opt(v,t,cur){return '<option value="'+esc(v)+'"'+(String(v)===String(cur||'')?' selected':'')+'>'+esc(t)+'</option>'}
function campo(rot,html,cls){return '<label class="campo'+(cls?' '+cls:'')+'"><span>'+esc(rot)+'</span>'+html+'</label>'}
function filtrosAtivos(){return !!(estado.sit||estado.lab||estado.acao||estado.pDe||estado.pAte||estado.pPag||estado.busca||estado.especial||estado.pEtapa||estado.pAberto||estado.pNf||estado.pAtraso||estado.pSitPag||estado.naoBate)}
function limpaFiltrosPed(){estado.sit='';estado.lab='';estado.acao=false;estado.pDe='';estado.pAte='';estado.pPag='';estado.busca='';estado.especial='';estado.pEtapa='';estado.pAberto=false;estado.pNf='';estado.pAtraso='';estado.pSitPag='';estado.naoBate=false;estado.fc={}}
// etapa da planilha do laboratório vem em maiúsculas: mostra só a 1ª letra maiúscula
// pedido sem itens: com valor informado (vindo do antigo) mostra o valor e a etiqueta "informado"; sem nada, "sem itens"
function semItens(p){
  if(!p.inf) return '<span class="fraco">sem itens</span>';
  return R(p.total)+' <span class="selo n" title="Valor'+(p.inf.qtd?' e quantidade ('+p.inf.qtd.toLocaleString('pt-BR')+' un.)':'')+' informados sem itens e sem nota. Serão confirmados quando chegarem.">a confirmar</span>';
}
function etapaTxt(e){e=String(e||'').toLowerCase();return e.charAt(0).toUpperCase()+e.slice(1)}
// texto vindo da planilha do laboratório ou da Quality: tira símbolos (✔, 🚚) e, se estiver todo em maiúsculas, escreve em português formal
// rastreio por nota: se todas as notas têm a mesma situação, mostra uma vez só
function recebido(t){return String(t||'').replace(/\bENTREGUE\b/g,'RECEBIDO').replace(/\bEntregue\b/g,'Recebido').replace(/\bentregue\b/g,'recebido')}
function resumeRast(t){
  var partes=String(t||'').split(' / ').map(function(x){var m=x.match(/^NF\s*(\d+):\s*(.*)$/);return m?{nf:m[1],t:limpaTxt(m[2])}:null});
  if(partes.length>1&&partes.every(Boolean)&&partes.every(function(x){return x.t===partes[0].t})) return recebido(partes[0].t+' (NF '+partes.map(function(x){return x.nf}).join(', ')+')');
  return recebido(limpaTxt(t));
}
function limpaTxt(t){
  t=String(t==null?'':t).replace(/[\u2714\u2713\u2705\u2716\u2715\u274C\u26A0\u{1F69A}]\uFE0F?/gu,'').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,'$3/$2/$1').replace(/(^|[:;\/])\s*—\s*/g,'$1 ').replace(/\s*→\s*/g,' no pedido ').replace(/(\d),(?=\d{4,})/g,'$1, ').replace(/\s{2,}/g,' ').trim();
  var letras=t.replace(/[^A-Za-zÀ-ÿ]/g,'');
  if(letras.length>3&&letras===letras.toUpperCase()) t=t.toLowerCase().replace(/(^|[.!?]\s+)([a-zà-ÿ])/g,function(m,a,b){return a+b.toUpperCase()});
  // siglas e números de documento continuam em maiúsculas (NF 72123, DH-2026-0147, PV, RT, CNPJ)
  t=t.replace(/\bnf\b/gi,'NF').replace(/\bnfs\b/gi,'NFs').replace(/\bdh-(\d)/gi,'DH-$1').replace(/\btst-(\d)/gi,'TST-$1').replace(/\bpv\b/gi,'PV').replace(/\brt\b/gi,'RT').replace(/\bcnpj\b/gi,'CNPJ').replace(/\bxml\b/gi,'XML');
  return t}

// situação do pagamento (REGRAS.md R79 a R90): pago = baixa na Omie ou comprovante cobrindo o valor; só a planilha = confirmar;
// a marcação "pago" do sistema antigo aparece só como informação na ficha
var PAG_NOME={parcial:'Parcial',cobrar_omie:'Pago — cobrar baixa na Omie',confirmar:'Confirmar pagamento',forma_confirmar:'Forma a confirmar',aguardando_omie:'Aguardando título na Omie',sem_parcela:'Sem parcela a pagar',pendente:'Pendente',solicitado:'Solicitado',link_enviado:'Pedido ao sócio',comprovante_cartao:'Cartão pago — aguardando a nota',pago_planilha:'Pago pela planilha, sem comprovante',pago:'Pago',cancelado:'Cancelado'};
function pagTxt(p){var s=p.pagEf||'pendente',t=PAG_NOME[s]||s,q=p.pagQtd||{};
  if(s==='parcial'){t='Parcial: '+q.pagas+' de '+q.total+' parcelas pagas';return '<span class="ambar">'+esc(t)+'</span>'}
  if(s==='cobrar_omie'){t='Pago — cobrar baixa na Omie de '+plural(q.cobrar,'parcela','parcelas');return '<span class="ambar">'+esc(t)+'</span>'}
  if(s==='confirmar'){t='Confirmar pagamento: '+plural(q.confirmar,'parcela','parcelas')+' só com a planilha'+(q.pagas?' · '+q.pagas+' de '+q.total+' quitadas':'');return '<span class="ambar">'+esc(t)+'</span>'}
  if(s==='forma_confirmar'){t='Forma a confirmar: '+plural(q.forma,'parcela','parcelas')+' no cartão com boleto';return '<span class="ambar">'+esc(t)+'</span>'}
  if(s==='solicitado'&&p.pagSol)t+=' em '+dt(p.pagSol);
  if(s==='pago'&&q.total>1)t+=' · '+q.total+' parcelas';
  return s==='pago'?'<span class="ok">'+esc(t)+'</span>':(s==='pendente'||s==='aguardando_omie'||s==='sem_parcela'?'<span class="fraco">'+esc(t)+'</span>':esc(t))}
function pagCurto(p){var s=p.pagEf||'pendente',t=PAG_NOME[s]||s,dica=pagTxt(p).replace(/<[^>]+>/g,'');
  var c=s==='pago'?'ok':(s==='pendente'||s==='aguardando_omie'||s==='sem_parcela'||s==='pago_planilha'?'fraco':(s==='parcial'||s==='cobrar_omie'||s==='confirmar'||s==='forma_confirmar'?'ambar':''));
  return '<span class="'+c+'" title="'+esc(dica)+'">'+esc(t)+'</span>'}
var SIT_CURTA={E:'No laboratório',L:'Confirmado pelo lab.',C:'A caminho',R:'Recebido',X:'Cancelado',D:'Rascunho'};
/* ---------- vários pedidos de uma vez: cancelar ou excluir (pedido do dono, 05/12/2026) ---------- */
function podeLote(){return !!(EU&&!EU.ver_como&&(EU.permissoes||[]).indexOf('ped_excluir')>=0)}
function marcados(){var d=cache.pedidos;if(!d)return [];return d.itens.filter(function(p){return estado.selPed&&estado.selPed[p.id]})}
function barraLote(){
  var l=marcados(), n=l.length;
  // sem nada marcado não aparece nada na tela
  if(!n) return '<div id="lote" hidden></div>';
  return '<div id="lote" class="barra-marcados"><b>'+plural(n,'pedido marcado','pedidos marcados')+'</b><button type="button" class="botao sec mini" id="lote-canc">Cancelar</button><button type="button" class="botao sec mini" id="lote-exc">Excluir</button><button type="button" class="botao sec mini" id="lote-todos">Marcar todos</button><button type="button" class="botao sec mini" id="lote-limpa">Desmarcar</button></div>';
}
function pintaLote(){var a=$('#lote');if(a)a.outerHTML=barraLote()}
var loteAlvo=null;
function abrirLote(tipo){
  var l=marcados(), vale, fora;
  if(tipo==='excluir'){vale=l.filter(function(p){return !p.env&&(p.sit==='D'||p.sit==='X')})}
  else vale=l.filter(function(p){return p.sit!=='X'});
  fora=l.length-vale.length;
  if(!vale.length){avisar(tipo==='excluir'?'Nenhum dos marcados pode ser excluído: só rascunho ou cancelado que nunca foi ao laboratório.':'Os marcados já estão cancelados.');return}
  loteAlvo={tipo:tipo,itens:vale};
  var enviados=vale.filter(function(p){return p.env}).length;
  abrirDlg((tipo==='excluir'?'Excluir ':'Cancelar ')+plural(vale.length,'pedido','pedidos'),'<form id="f-lote" novalidate><div class="dlg-corpo">'+
    '<p style="margin:0 0 8px">'+vale.map(function(p){return esc(p.num+' · '+p.un)}).join('<br>')+'</p>'+
    (fora?'<p class="fraco">'+plural(fora,'marcado fica','marcados ficam')+' de fora '+(tipo==='excluir'?'(já foi ao laboratório ou não é rascunho: cancele em vez de excluir).':'(já cancelado).')+'</p>':'')+
    (tipo!=='excluir'&&enviados?'<p><b>'+plural(enviados,'deles já foi enviado','deles já foram enviados')+' ao laboratório.</b> Cancelar aqui não avisa o laboratório.</p>':'')+
    (tipo!=='excluir'?'<p class="fraco">Receita ligada a pedido cancelado não é cancelada: volta a ficar pendente.</p>':'')+
    (tipo==='excluir'?'<p class="fraco">Excluir não tem volta. O número não é reaproveitado. Pedido com parcela, nota ou arquivo fica só cancelado.</p>':'')+
    campoD('Motivo (vale para todos)','<textarea class="ent" id="lote-mot" maxlength="500"></textarea>')+
    rodapeDlg(tipo==='excluir'?'Excluir '+vale.length:'Cancelar '+vale.length));
}
async function enviarLote(e){
  e.preventDefault();var m=$('#lote-mot').value.trim();if(m.length<5){erroDlg('Escreva o motivo (pelo menos 5 letras).');return}
  var bt=$('#f-lote button[type=submit]');if(bt.disabled)return;bt.disabled=true;
  var ok=0, falhas=[], tipo=loteAlvo.tipo, l=loteAlvo.itens;
  for(var i=0;i<l.length;i++){var p=l[i];bt.textContent=(i+1)+' de '+l.length+'…';
    try{
      if(p.sit!=='X') await api('cancelar_pedido',{pedido_id:p.id,motivo:m});
      if(tipo==='excluir') await api('excluir_pedido',{pedido_id:p.id,motivo:m});
      ok++;
    }catch(x){falhas.push(p.num+': '+x.message)}
  }
  estado.selPed={};estado.modoLote=false;cache.pedidos=null;cache.inicio=null;cache.pag=null;
  var txt=plural(ok,'pedido','pedidos')+(tipo==='excluir'?' excluído(s).':' cancelado(s).');
  if(falhas.length) abrirDlg('Resultado','<div class="dlg-corpo"><p>'+txt+' '+falhas.length+' não deu(ram) certo:</p><p>'+falhas.map(esc).join('<br>')+'</p></div>');
  else{fecharDlg();avisar(txt)}
  ir('pedidos',true);
}
function telaPedidos(d){
  var comUn=true; // a unidade fica sempre visível na tabela, mesmo com o filtro de unidade ligado
  var h=titulo('Pedidos',(podeLote()?'<button type="button" class="botao sec" id="lote-modo">'+(estado.modoLote?'Sair da seleção':'Selecionar vários')+'</button>':'')+(podeCriar()?'<button type="button" class="botao sec" id="planilha-rel">Planilha do laboratório</button><button type="button" class="botao sec" id="rastreio-rel">Rastreio da Quality</button>'+(podeOmie()?'<button type="button" class="botao sec" id="omie-rel">'+rotOmie()+'</button>':'')+'<button type="button" class="btn pri" id="novo">Novo pedido</button>':(podeSolicitar()?'<button type="button" class="btn pri" id="novo">Novo pedido</button>':'')),
    d?plural(d.qtd,'pedido','pedidos')+' · total '+R(d.total)+(escopoTxt()?' · '+escopoTxt():''):'');
  // faixa de atenção (07/12/2026, pedido do dono): Administrador e Superadministrador veem no topo da tela Pedidos
  // quantos pedidos estão em rascunho, aguardando o envio ao laboratório (inclusive os criados pela receita assinada)
  var pp=window.DH.prePedidos&&window.DH.prePedidos.resumo?window.DH.prePedidos.resumo():null;
  if(pp&&pp.n>0) h+='<div class="faixa-atencao" role="status"><span><b>Atenção:</b> '+plural(pp.n,'pré-pedido','pré-pedidos')+(pp.v!==null&&pp.v!==undefined?' · '+R(pp.v):'')+(pp.conf?' · '+plural(pp.conf,'em conferência','em conferência')+' (Compras)':'')+(pp.ass?' · '+plural(pp.ass,'aguardando','aguardando')+' a receita assinada (unidade)':'')+(escopoTxt()?' · '+escopoTxt():'')+'.</span><button type="button" class="botao mini" data-card="receitas:pre">Ver pré-pedidos</button></div>';
  if(avisoRasc&&avisoRasc.n>0) h+='<div class="faixa-atencao" role="status"><span><b>Atenção:</b> '+plural(avisoRasc.n,'pedido aguardando','pedidos aguardando')+' envio ao laboratório'+(avisoRasc.v?' · '+R(avisoRasc.v):'')+(escopoTxt()?' · '+escopoTxt():'')+'.</span>'+(estado.sit==='D'?'':'<button type="button" class="botao mini" id="faixa-rasc">Ver pedidos</button>')+'</div>';
  if(estado.especial) h+='<div class="filtros"><span class="fraco">Vindo do Início:</span><button type="button" class="botao sec mini" data-f="esp" data-v="">'+esc(FILTRO_NOME[estado.especial])+' — tirar filtro</button></div>';
  h+='<div class="filtros extras umalinha">'+
   campo('Buscar','<input class="busca" id="busca" type="search" placeholder="Buscar (use ; para vários: 76908; 75250)" title="Procura em todas as colunas; várias palavras juntas restringem" value="'+esc(estado.busca)+'">','c-busca')+
   (estado.sit?campo('Situação','<select class="sel" data-pf="sit">'+opt('','Todas',estado.sit)+opt('E','No laboratório',estado.sit)+opt('L','Confirmado pelo lab.',estado.sit)+opt('C','A caminho',estado.sit)+opt('R','Recebidos',estado.sit)+opt('X','Cancelados',estado.sit)+opt('D','Rascunhos',estado.sit)+'</select>'):'')+
   (estado.pEtapa?campo('Etapa','<select class="sel" data-pf="pEtapa">'+opt('','Todas',estado.pEtapa)+opt('sem','Sem etapa informada',estado.pEtapa)+((d&&d.etapas)||(estado.pEtapa&&estado.pEtapa!=='sem'?[estado.pEtapa]:[])).map(function(e){return opt(e,etapaTxt(e),estado.pEtapa)}).join('')+'</select>'):'')+
   (estado.pSitPag?campo('Pagamento','<select class="sel" data-pf="pSitPag">'+opt('','Todas',estado.pSitPag)+opt('pendente','Pendente',estado.pSitPag)+opt('solicitado','Solicitado',estado.pSitPag)+opt('link_enviado','Pedido ao sócio',estado.pSitPag)+opt('aguardando_omie','Aguardando título na Omie',estado.pSitPag)+opt('parcial','Parcial',estado.pSitPag)+opt('cobrar_omie','Pago — cobrar baixa na Omie',estado.pSitPag)+opt('confirmar','Confirmar pagamento',estado.pSitPag)+opt('forma_confirmar','Forma a confirmar',estado.pSitPag)+opt('pago','Pago',estado.pSitPag)+opt('pago_planilha','Pago pela planilha, sem comprovante',estado.pSitPag)+opt('sem_parcela','Sem parcela a pagar',estado.pSitPag)+'</select>'):'')+
   (estado.pPag?campo('Parcelas','<select class="sel" data-pf="pPag">'+opt('','Todos',estado.pPag)+opt('V','Com parcela vencida',estado.pPag)+opt('aberto','Com parcela a pagar',estado.pPag)+opt('P','Cobrar baixa na Omie',estado.pPag)+opt('C','Confirmar pagamento',estado.pPag)+opt('F','Forma a confirmar',estado.pPag)+opt('sem','Sem parcelas',estado.pPag)+'</select>'):'')+
   campo('Lab.','<select class="sel" data-pf="lab">'+opt('','Lab.: todos',estado.lab)+opt('CP','Centro Paulista',estado.lab)+opt('INJ','Injemed',estado.lab)+'</select>')+
   (estado.pNf?campo('NF','<select class="sel" data-pf="pNf">'+opt('','Todos',estado.pNf)+opt('com','Com NF',estado.pNf)+opt('sem','Sem NF',estado.pNf)+'</select>'):'')+
   (estado.pAtraso?campo('Atraso','<select class="sel" data-pf="pAtraso">'+opt('','Todos',estado.pAtraso)+opt('sim','Atrasados',estado.pAtraso)+opt('nao','Sem atraso',estado.pAtraso)+'</select>'):'')+
   campo('De','<input class="sel" type="date" data-pf="pDe" value="'+esc(estado.pDe||'')+'">')+
   campo('até','<input class="sel" type="date" data-pf="pAte" value="'+esc(estado.pAte||'')+'">')+
   campo('Ordem','<select class="sel" data-pf="pOrdem">'+opt('urgencia','Mais urgente primeiro',estado.pOrdem)+opt('recentes','Envio mais recente',estado.pOrdem)+opt('antigos','Envio mais antigo',estado.pOrdem)+opt('atraso','Mais dias de atraso',estado.pOrdem)+opt('valor','Maior valor',estado.pOrdem)+opt('unidade','Unidade (A–Z)',estado.pOrdem)+'</select>')+
   '<label class="campo chk"><input type="checkbox" id="so-acao"'+(estado.acao?' checked':'')+'><span>Só com ação</span></label>'+
   '<label class="campo chk" title="Pedidos com alguma verificação do quadro de validação que não bate (receita, nota, Omie, planilha, situação ou documentos)"><input type="checkbox" id="nao-bate"'+(estado.naoBate?' checked':'')+'><span>Só o que não bate</span></label>'+
   (filtrosAtivos()?'<button type="button" class="botao sec mini" id="limpar-filtros">Limpar filtros</button>':'')+
   '<button type="button" class="botao sec mini" id="ver-colunas" title="'+(visao23()?'Volta para as 11 colunas, com os campos agrupados':'Mostra uma coluna para cada campo (23 colunas)')+'">'+(visao23()?'Ver colunas agrupadas':'Ver as 23 colunas')+'</button>'+
   '</div>';
  if(!d) return h+'<div class="tabela"><div class="vazio">Carregando os pedidos…</div></div>';
  // uma informação por coluna (para filtrar e ordenar): nada empilhado na mesma célula
  // (20/12/2026, decisão do dono) visão agrupada (padrão): 11 colunas, os mesmos 23 campos empilhados nas células; a visão de 23 colunas continua aqui, igual
  var grp=visaoAgrupada();
  var nc=grp?GCOLS.length:(comUn?23:22);
  // uma informação por coluna, todos veem o mesmo (decisão do dono, 05/12/2026); Nº DH, unidade e "O que fazer" ficam fixos
  var tit=TIT_PED;
  var lote=podeLote()&&!!estado.modoLote; if(lote) h+=barraLote(); // sem selecionar, a planilha fica sem caixinhas
  if(grp) h+='<div class="tabela cartoes t12 lped grp"><table data-grp="1"><colgroup>'+GCOLS.map(function(c){return '<col style="width:'+(c.w/GSOMA*100).toFixed(3)+'%">'}).join('')+'</colgroup><thead><tr>'+GCOLS.map(thGrp).join('')+'</tr></thead><tbody>';
  else h+='<div class="tabela cartoes t12 lped larga"><table><thead><tr><th class="fx1">Nº DH</th>'+(comUn?'<th class="fx2">Unidade</th>':'')+tit.map(function(t){return '<th>'+t+'</th>'}).join('')+'<th class="fxd">O que fazer</th></tr></thead><tbody>';
  if(!d.itens.length) h+='<tr><td colspan="'+nc+'" class="vazio">Nenhum pedido com esses filtros.</td></tr>';
  var cel=function(rot,v,cls,t){return '<td class="cl'+(cls?' '+cls:'')+(v?'':' vz')+'"'+(t!==undefined?' title="'+esc(t)+'"':'')+'><span class="rot-m">'+rot+' </span>'+(v||'<span class="fraco">—</span>')+'</td>'};
  var col=function(rot,nome,id){return '<td class="cl"><span class="rot-m">'+rot+' </span><span data-c="'+nome+'" data-id="'+esc(id)+'">…</span></td>'};
  // um campo (entre Nº DH/Unidade e "O que fazer"): I = valor já pronto; Dn = completado depois pelo datas.js
  var I=function(r,v,cls,t){return {r:r,v:v,c:cls,t:t}}, Dn=function(r,nome,id){return {r:r,d:nome,id:id}};
  var tdsV=function(V){return V.map(function(x){return x.d?col(x.r,x.d,x.id):cel(x.r,x.v,x.c,x.t)}).join('')};
  var campoG=function(x){return x.d?'<span data-c="'+x.d+'" data-id="'+esc(x.id)+'">—</span>':x.v};
  d.itens.forEach(function(p){
    var a=p.acoes[0], canc=p.sit==='X', aberto=!canc&&!p.rec;
    // atraso: em aberto, o que o sistema conta; recebido, quantos dias chegou depois do prazo (continua visível)
    var atr=canc?0:(aberto?p.atraso:(p.rec&&p.prazo?Math.round((Date.parse(String(p.rec).slice(0,10))-Date.parse(String(p.prazo).slice(0,10)))/864e5):0));
    var nf=p.nf.length?p.nf.slice(0,3).map(function(n,k){return '<span>'+esc(n)+(k===2&&p.nf.length>3?' +'+(p.nf.length-3):'')+'</span>'}).join(' '):'';
    var falta=!canc&&p.parc.n&&p.parc.falta>0?R(p.parc.falta):'';
    var c0=(lote?'<input type="checkbox" class="selped" data-selped="'+esc(p.id)+'" aria-label="Marcar pedido '+esc(p.num)+'"'+(estado.selPed&&estado.selPed[p.id]?' checked':'')+'>':'')+'<b class="dh">'+esc(p.num)+'</b>'+(p.nfDet&&temPerm('notas')?'<button type="button" class="seta-nf" data-nf-sub="'+esc(p.id)+'" aria-expanded="false" title="Ver as '+p.nfDet.length+' notas deste pedido" aria-label="Ver as '+p.nfDet.length+' notas deste pedido">&#9662;</button>':(p.entregas?'<button type="button" class="seta-nf" data-nf-sub="'+esc(p.id)+'" aria-expanded="false" title="Ver as '+p.entregas.length+' entregas deste pedido" aria-label="Ver as '+p.entregas.length+' entregas deste pedido">&#9662;</button>':''))+(p.sit==='D'?'<span class="num-ant" data-c="antigo" data-id="'+esc(p.id)+'"></span>':'');
    var c1=p.unidade_id?'<button type="button" class="link un-filtro" data-un-filtro="'+esc(p.unidade_id)+'" title="Ver todos os pedidos de '+esc(p.un)+'">'+esc(p.un)+'</button>':esc(p.un);
    var c22=a?'<span class="acoes3" title="'+esc(p.acoes.map(function(z){return z.txt}).join(' | '))+'">'+p.acoes.slice(0,3).map(function(z,k){return '<span style="--c:var('+z.cor+')"><b style="--c:var('+z.cor+')">'+esc(z.txt).replace(/R\$ /g,'R$ ')+'</b>'+(k===2&&p.acoes.length>3?' <span class="fraco">+'+(p.acoes.length-3)+'</span>':'')+'</span>'}).join('')+'</span>':'<span class="fraco">nada a fazer</span>';
    var V=[
     // (C-celular) no celular, o número de entregas do pedido-mãe não leva o "lab." na frente (classe só no celular; computador igual)
     I('Nº do laboratório',p.numLab?esc(p.numLab):(p.entregas?plural(p.entregas.length,'entrega','entregas'):''),!p.numLab&&p.entregas&&!telaLarga()?'cel-ent':''),
     I('NF',nf,'nfl'),
     I('Valor total',p.bonif?tag(['Bonificação','n']):((p.sub===0||p.semItens)&&!canc?semItens(p):R(p.total)),'r'),
     // mesmo critério do dinheiro (05/12/2026, decisão do dono): parcela sem saldo conta como paga
     I('Parcelas pagas',!canc&&p.parc.n?(p.parc.ok+p.parc.pend)+' de '+p.parc.n:''),
     I('Valor pago',!canc&&p.parc.n&&p.parc.valor-p.parc.falta>0.009?R(p.parc.valor-p.parc.falta):'','r'),
     I('Falta pagar',falta,'r'),
     I('Pagamento',sitPagCel(p.pagSit)),I('Pago em',(p.pagSit==='pago'||p.pagSit==='pago_planilha')&&p.pagSitEm?dt(p.pagSitEm):''),
     I('Próximo vencimento',!canc&&p.parc.prox?(p.parc.venc?'<b class="vermelho">'+dt(p.parc.prox)+'</b>':dt(p.parc.prox)):''),Dn('Modalidade','forma',p.id),
     (p.sit==='D'&&!p.env?Dn('Pedido criado em','criado',p.id):I('Pedido em',p.env?dt(p.env):'')),
     I('Prazo',p.prazo&&!canc?(aberto&&p.atraso>0?'<b class="vermelho">'+dt(p.prazo)+'</b>':dt(p.prazo)):''),
     Dn('Nova previsão','nova',p.id),
     I('Saída',p.exp?dt(p.exp):''),
     I('Entrega',p.rec?dt(p.rec):''),
     I('Dias de atraso',atr>0?(aberto?'<b class="vermelho">'+atr+'</b>':'<span title="Chegou '+plural(atr,'dia','dias')+' depois do prazo">'+atr+'</span>'):'','r'),
     I('Situação',p.parcial?tag(['Recebimento parcial','a']):tag([SIT_CURTA[p.sit]||'—',(SIT_P[p.sit]||SIT_P.E)[1]]),'',SIT_CURTA[p.sit]||''),
     I('Validação',p.naoBate?'<span class="nbate" title="Verificações do quadro de validação que não batem">'+p.naoBate+(p.naoBate>1?' não batem':' não bate')+'</span>':''),
     I('Etapa no laboratório',p.etapa?esc(etapaTxt(p.etapa)):'','quebra3 etapa'),
     I('Observação do laboratório',p.obsLab?'<span class="corta" title="'+esc(limpaTxt(p.obsLab))+'">'+esc(limpaTxt(p.obsLab))+'</span>':'','obs')];
    var atrs='class="lp'+(canc?' canc':'')+'" data-p="'+esc(p.id)+'"'+(p.sit==='D'?' data-rasc="1"':'')+' tabindex="0"';
    if(grp) h+='<tr '+atrs+'>'+tdsGrp([c0,c1].concat(V.map(campoG),[c22]))+'</tr>';
    else h+='<tr '+atrs+'>'+
     '<td class="c1 fx1">'+c0+'</td>'+
     (comUn?'<td class="cl fx2 quebra3"><span class="rot-m">Unidade </span>'+c1+'</td>':'')+
     tdsV(V)+
     '<td class="cl acao fxd">'+c22+'</td>'+
     '</tr>';
    // mais de uma nota (pedido do dono, 10/12/2026): cada nota é um subitem escondido, com as mesmas colunas do pedido
    if(p.nfDet&&temPerm('notas')) p.nfDet.forEach(function(x){var q=x.parc||{};
      var S=[I('Nº do laboratório',p.numLab?esc(p.numLab):''),I('NF',esc(x.nf),'nfl'),I('Valor da nota',x.total?R(x.total):'','r'),
        I('Parcelas pagas',!canc&&q.n?q.ok+' de '+q.n:''),I('Valor pago',!canc&&q.n&&q.valor-q.falta>0.009?R(q.valor-q.falta):'','r'),I('Falta pagar',!canc&&q.falta>0?R(q.falta):'','r'),I('Pagamento',''),I('Pago em',''),
        I('Próximo vencimento',!canc&&q.prox?(q.venc?'<b class="vermelho">'+dt(q.prox)+'</b>':dt(q.prox)):''),I('Modalidade',q.forma?esc(String(q.forma).split(', ').map(function(f){return FORMA_NF[f]||f}).join(', ')):''),
        I('Pedido em',p.env?dt(p.env):''),I('Prazo',''),I('Nova previsão',''),I('Saída',x.saida?dt(x.saida):''),I('Entrega',x.entrega?dt(x.entrega):''),I('Dias de atraso',''),
        I('Situação',situacaoNf(x,true)),I('Validação',''),I('Etapa no laboratório',''),I('Observação do laboratório','')];
      if(grp) h+='<tr class="sub-nf" data-of="'+esc(p.id)+'" hidden>'+tdsGrp(['&nbsp;','&nbsp;'].concat(S.map(campoG),['&nbsp;']))+'</tr>';
      else h+='<tr class="sub-nf" data-of="'+esc(p.id)+'" hidden><td class="c1 fx1"></td>'+(comUn?'<td class="cl fx2"></td>':'')+tdsV(S)+'<td class="cl acao fxd"></td></tr>';
    });
    // (0010) pedido-mãe: cada remessa é uma entrega (subitem escondido); clicar abre o mãe na entrega
    if(p.entregas) p.entregas.forEach(function(x){
      var S=[I('Nº do laboratório',x.numLab?'espelho '+esc(x.numLab):''),I('NF','','nfl'),I('Valor total','','r'),
        I('Parcelas pagas',''),I('Valor pago','','r'),I('Falta pagar','','r'),I('Pagamento',''),I('Pago em',''),I('Próximo vencimento',''),I('Modalidade','pago no pedido-mãe'),
        I('Pedido em',x.env?dt(x.env):''),I('Prazo',''),I('Nova previsão',''),I('Saída',x.exp?dt(x.exp):''),I('Entrega',x.rec?dt(x.rec):''),I('Dias de atraso',''),
        I('Situação',tag([SIT_CURTA[x.sit]||'—',(SIT_P[x.sit]||SIT_P.E)[1]])),I('Validação',''),
        I('Etapa no laboratório',x.etapa?esc(etapaTxt(x.etapa)):'','quebra3 etapa'),I('Observação do laboratório','')];
      if(grp) h+='<tr class="sub-nf" data-of="'+esc(p.id)+'" data-p="'+esc(x.id)+'" hidden>'+tdsGrp([esc(x.num),'&nbsp;'].concat(S.map(campoG),['&nbsp;']))+'</tr>';
      else h+='<tr class="sub-nf" data-of="'+esc(p.id)+'" data-p="'+esc(x.id)+'" hidden><td class="c1 fx1"><span class="rot-m">Entrega </span>'+esc(x.num)+'</td>'+(comUn?'<td class="cl fx2"></td>':'')+tdsV(S)+'<td class="cl acao fxd"></td></tr>';
    });
  });
  h+='</tbody></table></div>';
  var resta=d.qtd-d.itens.length;
  if(resta>0) h+='<button type="button" class="mais" id="maisPed">Mostrar mais '+Math.min(2000,resta)+' de '+resta+' restantes</button>';
  return h;
}
// colunas da lista de Pedidos entre "Nº DH"/"Unidade" e "O que fazer"
// (12/12/2026) coluna Pagamento: situação do pagamento do pedido (parcelas da Omie e comprovantes), com a data quando pago
var SIT_PAG_COL={bonificacao:['Bonificação','n'],pago:['Pago','s'],pago_planilha:['Pago pela planilha','a'],confirmar_pagamento:['Confirmar pagamento','a'],em_dia:['Em dia','s'],atrasado:['Atrasado','d'],sem_parcela:['Sem parcela','n'],cancelado:['Cancelado','n']};
function sitPagCel(s,em){var t=SIT_PAG_COL[s];if(!t)return '';return tag(t)+((s==='pago'||s==='pago_planilha')&&em?'<span class="entregue">'+dt(em)+'</span>':'')}
// (0017, item 8) uma forma de pagamento só: "Outra forma" da Omie dá lugar à forma da planilha, com a fonte
function formaParc(x,p){if(x.forma&&x.forma!=='outro')return ' <span class="fraco">· '+esc(FORMA[x.forma]||x.forma)+'</span>';if(p.pagForma)return ' <span class="fraco">· '+esc(p.pagForma)+' (planilha)</span>';return x.forma?' <span class="fraco">· '+esc(FORMA[x.forma]||x.forma)+'</span>':''}
// (0017, item 5) a parcela mostra a nota e o título da Omie de origem, na mesma célula; a cobrança manual mostra a nota renegociada
function origemTit(x){var c=String(x.chave||''),m;
  if((m=/^NF(\d+):(\d+)\/(\d+)$/.exec(c)))return ' <span class="fraco">· NF '+m[1]+', título '+m[2]+'/'+m[3]+'</span>';
  if((m=/^M(\d+):(\d+)\/(\d+)$/.exec(c)))return ' <span class="fraco">· cobrança '+m[1]+' '+m[2]+'/'+m[3]+' (renegociação da NF '+m[1]+')</span>';
  return x.nf?' <span class="fraco">· NF '+esc(x.nf)+'</span>':''}
// (14/12/2026, pedido do dono) uma informação por coluna: 'Pago em', 'Entrega' e 'Validação' saíram de Pagamento e Situação, para ordenar e filtrar
var TIT_PED=['Nº lab.','NF','Valor total','Parcelas','Valor pago','Falta pagar','Pagamento','Pago em','Próx. venc.','Modalidade','Pedido','Prazo','Nova prev.','Saída','Entrega','Atraso','Situação','Validação','Etapa no lab.','Obs. do lab.'];
// posição da coluna "O que fazer" (Nº DH e Unidade, sempre visíveis, vêm antes): os cartões de diferença do Início filtram por ela em estado.fc
var COL_ACAO_PED=2+TIT_PED.length;
// (20/12/2026, decisão do dono) lista de Pedidos em 11 colunas agrupadas: os 23 campos de sempre, empilhados, com o nome do campo na frente.
// "k" é a posição do campo na visão de 23 colunas (0 Nº DH, 1 Unidade, 2 a 21 = TIT_PED, 22 O que fazer): os filtros por coluna (estado.fc) e as ordens continuam ligados a ela.
// f: [k, nome na frente do valor, nome no menu]. Larguras em px (notebook 1366x768: a tabela inteira cabe em 1.245 px, sem rolagem lateral)
var TIT23=['Nº DH','Unidade'].concat(TIT_PED,['O que fazer']);
var GCOLS=[
  {t:'Pedido',w:104,f:[[0,'','Nº DH'],[2,'lab.','Lab.']]},
  {t:'NF',w:68,f:[[3,'','NF']]},
  {t:'Unidade',w:92,f:[[1,'','Unidade']]},
  {t:'Valor total',w:90,f:[[4,'','Valor total']]},
  {t:'Pagamento',w:108,f:[[8,'','Situação do pagamento'],[11,'','Modalidade']]},
  {t:'Valores',w:118,f:[[5,'parcelas','Parcelas'],[6,'pago','Pago'],[7,'falta','Falta']]},
  {t:'Vencimento',w:116,f:[[10,'vence','Vence'],[9,'pago em','Pago em']]},
  {t:'Datas',w:134,f:[[12,'pedido','Pedido'],[13,'prazo','Prazo'],[14,'nova prev.','Nova prev.'],[15,'saída','Saída'],[16,'entrega','Entrega']]},
  {t:'Situação',w:100,f:[[18,'','Situação'],[17,'atraso','Atraso'],[19,'validação','Validação']]},
  {t:'Laboratório',w:108,f:[[20,'etapa','Etapa'],[21,'obs.','Obs.']]},
  {t:'O que fazer',w:207,f:[[22,'','O que fazer']]}];
var GSOMA=GCOLS.reduce(function(s,c){return s+c.w},0);
function thGrp(c,i){
  if(c.f.length===1) return '<th data-k="'+c.f[0][0]+'">'+c.t+'</th>';
  return '<th class="gm" data-gi="'+i+'" tabindex="0" role="button" aria-haspopup="true" title="Ordenar ou filtrar por: '+c.f.map(function(f){return f[2]}).join(', ')+'"><span class="gt">'+c.t+'</span><span class="gcar"> ▾</span><span class="gord"></span></th>';
}
// F[k] = conteúdo do campo k (vazio vira traço, sempre com o nome na frente)
function tdsGrp(F){
  return GCOLS.map(function(c){
    return '<td'+(c.f[0][0]===22?' class="acao"':'')+'>'+c.f.map(function(f){var k=f[0];
      return '<div class="ln'+(k===0?' c1':'')+'" data-k="'+k+'">'+(f[1]?'<span class="rt">'+f[1]+' </span>':'')+(F[k]||'<span class="fraco">—</span>')+'</div>'}).join('')+'</td>'}).join('');
}
// escolha do dono: visão agrupada (padrão) ou as 23 colunas; fica guardada neste navegador. Celular: cartões, sem mudança.
var LS_VISAO='dh_ped_visao23', visaoMem=null;
function visao23(){if(visaoMem!==null)return visaoMem;try{return localStorage.getItem(LS_VISAO)==='1'}catch(e){return false}}
function telaLarga(){return !!(window.matchMedia&&window.matchMedia('(min-width:861px)').matches)}
function visaoAgrupada(){return !visao23()&&telaLarga()}
function alternarVisao(){
  visaoMem=!visao23();
  try{localStorage.setItem(LS_VISAO,visaoMem?'1':'0')}catch(e){}
  render();
}
if(window.matchMedia) window.matchMedia('(min-width:861px)').addEventListener('change',function(){if(estado.tela==='pedidos'&&cache.pedidos&&!visao23())render()});
var seqPed=0, avisoRasc=null, FORMA_NF={pix:'PIX',boleto:'Boleto',cartao:'Cartão',outro:'Outra forma'};
// rola até o elemento deixando à vista o que está fixo no alto (cabeçalho e filtros)
function rolaAte(el){var fixo=0;document.querySelectorAll('header,.topo,.barra-fixa').forEach(function(x){var r=x.getBoundingClientRect(),cs=getComputedStyle(x);if((cs.position==='sticky'||cs.position==='fixed')&&r.top<=1)fixo=Math.max(fixo,r.bottom)});window.scrollTo(0,el.getBoundingClientRect().top+window.scrollY-fixo-12)}
function situacaoNf(n,semData){
  if(n.entrega) return tag(['Recebido','s'])+(semData?'':'<span class="entregue">'+dt(n.entrega)+'</span>')+(n.junto?'<span class="fraco"> seguiu junto com a NF '+esc(n.junto)+'</span>':'');
  if(!n.rastreada) return '<span class="fraco">Não rastreada</span>';
  if(n.saida) return tag(['A caminho','a']);
  if(n.registrada) return '<span class="fraco" title="A Quality recebeu a nota, mas a encomenda ainda não foi coletada">Na Quality, sem coleta</span>';
  return '<span class="fraco" title="Na Quality só consta a nota emitida">Sem registro na Quality</span>';
}
function abreNfSub(b){
  var id=b.dataset.nfSub, abre=b.getAttribute('aria-expanded')!=='true';
  document.querySelectorAll('tr.sub-nf[data-of="'+id+'"]').forEach(function(tr){tr.hidden=!abre});
  b.setAttribute('aria-expanded',abre?'true':'false');b.innerHTML=abre?'&#9652;':'&#9662;';
}
function veAvisoRasc(){return !!(EU&&(EU.papeis||[EU.papel]).some(function(p){return p==='admin'||p==='operacoes'||p==='compras'}))}
// a contagem vem junto com a lista (a tela é desenhada uma vez só; antes redesenhava quando a contagem chegava)
async function carregarAvisoRasc(){
  if(!veAvisoRasc()){avisoRasc=null;return}
  try{var r=await api('pedidos',{sit:'D',limite:1,unidade_id:estado.unidade});avisoRasc={n:r.qtd||0,v:r.total||0}}
  catch(e){}
}
// a lista já traz quantos rascunhos há no escopo ("rascunhos", e o valor em "rascunhos_total"): sem a segunda chamada.
// Servidor antigo (sem o campo): faz a chamada à parte, como antes, e passa a fazê-la junto com a lista nas próximas vezes.
var listaContaRasc=true;
function avisoDaLista(d){
  if(!veAvisoRasc()){avisoRasc=null;return null}
  if(d&&typeof d.rascunhos==='number'){
    listaContaRasc=true;
    if(!d.rascunhos){avisoRasc={n:0,v:0};return null}
    if(typeof d.rascunhos_total==='number'||d.rascunhos_total===null){avisoRasc={n:d.rascunhos,v:d.rascunhos_total||0};return null}
    return carregarAvisoRasc();  // só a quantidade veio: o valor da faixa ainda vem da chamada à parte
  }
  listaContaRasc=false;
  return carregarAvisoRasc();
}
var tDataPf;
async function carregarPedidos(anexar,silencioso){
  var pAviso=anexar||listaContaRasc?null:carregarAvisoRasc();
  var meu=++seqPed, f=filtrosPedidos(), DD=window.DH;
  // o que não depende da lista começa junto com ela (filtros extras e pré-pedidos)
  var pFx=DD.datas&&DD.datas.prepara?DD.datas.prepara([]):null, pPre=DD.prePedidos&&!anexar?DD.prePedidos.prepara():null;
  var ini=anexar&&cache.pedidos?cache.pedidos.itens.length:0;
  try{
    var d=await api('pedidos',Object.assign({inicio:ini,limite:2000},f));
    if(!anexar&&!pAviso) pAviso=avisoDaLista(d);
    // tudo o que completa a lista chega antes de desenhar: a tela aparece uma vez só (limite de 6 s)
    var prep=[pAviso,pFx,pPre,anexar||!podeOmie()?null:buscaOmie()];  // só quem vê o botão Portal Omie
    if(DD.datas&&DD.datas.prepara) prep.push(DD.datas.prepara(d.itens.map(function(x){return x.id}),anexar));
    await Promise.race([Promise.all(prep),new Promise(function(ok){setTimeout(ok,6000)})]);
    if(meu!==seqPed) return;
    // atualização por trás da lista já mostrada: só redesenha se algo mudou
    var igual=silencioso&&cache.pedidos&&JSON.stringify(cache.pedidos)===JSON.stringify(d);
    if(anexar&&cache.pedidos){cache.pedidos.itens=cache.pedidos.itens.concat(d.itens);cache.pedidos.qtd=d.qtd;cache.pedidos.total=d.total}
    else cache.pedidos=d;
    cache.pedFiltro=JSON.stringify(f);
    if(estado.tela!=='pedidos') return;
    if(igual){if(DD.datas) DD.datas.lista(d.itens.map(function(x){return x.id}));return}
    var foco=document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.pf;
    render();
    if(DD.datas&&DD.datas.preenche) DD.datas.preenche();
    if(DD.prePedidos) DD.prePedidos.marca();
    if(foco){var fe=$('[data-pf="'+foco+'"]');if(fe)fe.focus()}
    if(DD.datas) DD.datas.lista(cache.pedidos.itens.map(function(x){return x.id}));
  }catch(x){if(meu===seqPed&&estado.tela==='pedidos'&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}

/* ---------- Pagamentos ---------- */
var GRUPOS=[
  {id:'V',f:function(x){return x.sit==='V'},sel:true},
  {id:'A7',f:function(x){return x.prox7},nome:'Vencem nos próximos 7 dias',acao:'Informar o pagamento até o vencimento',cor:'--blue',sel:true},
  {id:'F',f:function(x){return x.sit==='F'},sel:true},
  {id:'C',f:function(x){return x.sit==='C'},sel:true},
  {id:'P',f:function(x){return x.sit==='P'},cob:true},
  {id:'N',f:function(x){return x.sit==='N'},sel:true,semComp:true},
  {id:'B',f:function(x){return x.sit==='B'},cob:true},
  {id:'A',f:function(x){return x.sit==='A'&&!x.prox7},nome:'A vencer (depois de 7 dias)',acao:'Nada a fazer agora — pagar no vencimento',cor:'--blue',sel:true},
  {id:'Q',f:function(x){return x.sit==='Q'}},
  {id:'X',f:function(x){return x.sit==='X'}}];
var GRUPO_TXT={V:'Venceram sem nenhuma baixa: sem Omie, sem comprovante e sem planilha. Comprovante parcial: falta a diferença.',P:'Pagas com comprovante, mas a Omie do laboratório ainda não baixou: estão quitadas, falta pedir a baixa ao laboratório.',C:'Só a planilha do laboratório diz pago: sem comprovante e sem baixa na Omie. Confirmar com quem pagou; com o comprovante, pedir a baixa ao laboratório.',F:'Pedido combinado no cartão, mas com boleto emitido. Confirmar com o laboratório a forma e, com o sócio e o financeiro, se algo já foi pago.',N:'Omie e planilha já baixaram. Falta informar o pagamento com o comprovante.',B:'A Omie já baixou, mas a planilha do laboratório não. Pendência de informação: pedir ao laboratório atualizar.',A:'Vencimento mais distante.',Q:'Quitadas: baixa na Omie (Centro Paulista) ou comprovante (Injemed).',X:'Canceladas, não precisam ser pagas.'};
function selecionadas(){var d=cache.pag;if(!d)return [];return d.parcelas.filter(function(x){return estado.sel[x.id]})}
// nossa baixa em duas colunas: data da baixa no sistema e se tem comprovante
function comComp(x){return !!x.nossa&&(x.comComp!=null?!!x.comComp:(x.valor!=null&&x.pago!=null&&x.pago>=x.valor-0.01))}
// pago em parte: sem a permissão 'valores' o pago vem null, então vale o booleano pagoParcial do servidor
function pagoParte(x){return x.pago!=null?x.pago>0:!!x.pagoParcial}
function nossaData(x){return x.nossa?'<span class="ok">'+dt(comComp(x)?(x.pagoEm||x.bSis):x.bSis)+'</span>':'<span class="nao">falta</span>'}
function compTxt(x){return comComp(x)?'Com comprovante':(x.nossa?'Sem comprovante':(pagoParte(x)?'Pagamento parcial':'—'))}
function filtraBaixa(f,d,exige){return !f||(f==='na'?exige===false:(exige!==false&&(f==='feita')===!!d))}
function telaPagamentos(d){
  if(!d) return titulo('Pagamentos','','Parcelas cobradas pelos laboratórios, agrupadas pelo que precisa ser feito.')+'<p class="vazio">Carregando as parcelas…</p>';
  var bq=(estado.gBusca||'').trim().toLowerCase(), comUn=!estado.unidade;
  var base=d.parcelas.filter(function(x){
    if(estado.unidade&&x.unidade_id!==estado.unidade) return false;
    if(estado.gLab&&x.lab!==estado.gLab) return false;
    if(estado.gForma&&x.forma!==estado.gForma) return false;
    if(estado.gQuem&&x.quem!==estado.gQuem) return false;
    if(estado.gDe&&x.venc<estado.gDe) return false;
    if(estado.gAte&&x.venc>estado.gAte) return false;
    if(bq&&window.DH.acha&&!window.DH.acha(bq,x,'ped',x.num)) return false;
    if(!filtraBaixa(estado.gOmie,x.bOmie,x.exOmie)||!filtraBaixa(estado.gPlan,x.bPlan,x.exPlan)) return false;
    if(estado.gSis&&(estado.gSis==='falta'?x.nossa:(!x.nossa||(estado.gSis==='comp')!==comComp(x)))) return false;
    return true});
  var pode=d.pode_gravar;
  var h=titulo('Pagamentos','','Parcelas cobradas pelos laboratórios, agrupadas pelo que precisa ser feito'+(escopoTxt()?' ('+escopoTxt()+')':'')+'.'+(pode?' Marque as parcelas pagas com o mesmo comprovante e clique em “Anexar comprovante”.':''))+
   '<div class="filtros">'+
   campo('Buscar','<input class="busca" id="g-busca" type="search" placeholder="Número, unidade, sócio, valor, vencimento…" value="'+esc(estado.gBusca)+'">','c-busca')+
   campo('Laboratório','<select class="sel" data-gf="gLab">'+opt('','Todos',estado.gLab)+opt('CP','Centro Paulista',estado.gLab)+opt('INJ','Injemed',estado.gLab)+'</select>')+
   campo('Forma','<select class="sel" data-gf="gForma">'+opt('','Todas',estado.gForma)+opt('boleto','Boleto',estado.gForma)+opt('pix','PIX',estado.gForma)+opt('cartao','Cartão',estado.gForma)+opt('outro','Outra',estado.gForma)+'</select>')+
   campo('Baixa na Omie','<select class="sel" data-gf="gOmie">'+opt('','Todas',estado.gOmie)+opt('feita','Feita',estado.gOmie)+opt('falta','Falta',estado.gOmie)+opt('na','Não se aplica',estado.gOmie)+'</select>')+
   campo('Baixa na planilha','<select class="sel" data-gf="gPlan">'+opt('','Todas',estado.gPlan)+opt('feita','Feita',estado.gPlan)+opt('falta','Falta',estado.gPlan)+opt('na','Não se aplica',estado.gPlan)+'</select>')+
   campo('Pagamento informado','<select class="sel" data-gf="gSis">'+opt('','Todas',estado.gSis)+opt('comp','Com comprovante',estado.gSis)+opt('semcomp','Sem comprovante',estado.gSis)+opt('falta','Falta',estado.gSis)+'</select>')+
   campo('Vence de','<input class="sel" type="date" data-gf="gDe" value="'+esc(estado.gDe)+'">')+
   campo('até','<input class="sel" type="date" data-gf="gAte" value="'+esc(estado.gAte)+'">')+
   (estado.gQuem?'<span class="selo i">Só o que o '+esc(estado.gQuem)+' paga</span>':'')+
   ((estado.gLab||estado.gForma||estado.gDe||estado.gAte||estado.gBusca||estado.gOmie||estado.gPlan||estado.gSis||estado.gQuem)?'<button type="button" class="botao sec mini" id="limpar-g">Limpar filtros</button>':'')+
   '<span class="contagem">'+plural(base.length,'parcela','parcelas')+' · '+R(base.reduce(function(t,x){return t+x.valor},0))+'</span></div>';
  GRUPOS.forEach(function(g){
    var s=SIT_PC[g.id]||SIT_PC.A;
    var nome=g.nome||s[0], acao=g.acao||s[2], cor=g.cor||s[4];
    var l=base.filter(g.f).sort(function(a,b){return a.venc<b.venc?-1:a.venc>b.venc?1:0});
    var aberto=bq&&l.length?true:estado.abertos[g.id]!==undefined?estado.abertos[g.id]:(estado.grupo?estado.grupo===g.id:(g.id==='V'||g.id==='A7'));
    var lim=estado.abertos['lim'+g.id]||25;
    var txt=g.id==='A7'?'Ainda não venceram, mas vencem até '+dt(d.h7)+'.':GRUPO_TXT[g.id];
    h+='<section class="gp'+(l.length?'':' vazio-g')+'" id="g-'+g.id+'" style="--c:var('+cor+')">'+
     '<button type="button" class="gp-cab" data-g="'+g.id+'" aria-expanded="'+(aberto&&!!l.length)+'"'+(l.length?'':' disabled')+'><span class="t"><b class="gn">'+esc(nome)+'</b><span>'+esc(txt)+'</span><span class="faz">'+esc(acao)+'</span></span>'+
     '<span class="tot"><b>'+R(l.reduce(function(t,x){return t+((g.id==='V'||g.id==='A7')?x.livre:x.valor)},0))+'</b><span>'+plural(l.length,'parcela','parcelas')+(l.length?' · '+(aberto?'ocultar':'ver lista'):'')+'</span></span></button>';
    if(aberto&&l.length){
      h+='<div class="gp-corpo">';
      if(g.cob) h+='<div class="gp-acoes">'+(estado.unidade?'<button type="button" class="botao mini" data-cob-un="'+esc(estado.unidade)+'">Gerar mensagem ao laboratório desta unidade</button><span>Pede a baixa na Omie das parcelas pagas com comprovante, com datas e valores. Nada é enviado.</span>':'<span>Para gerar a mensagem ao laboratório, escolha a unidade no alto da tela (ou abra um pedido).</span>')+'</div>';
      if(g.sel&&pode) h+='<div class="gp-acoes"><span>Marque as parcelas pagas com um mesmo comprovante (todas da mesma unidade).</span></div>';
      h+='<div class="tabela sem-borda cartoes com-sel t12"><table><thead><tr><th class="sel-c"></th><th>Nº DH</th><th>Parcela</th>'+(comUn?'<th>Unidade</th>':'')+'<th>Lab.</th><th>Vencimento</th><th class="r">Atraso</th><th class="r">Valor</th><th>Baixa Omie</th><th>Baixa planilha</th><th>Pagamento informado</th><th>Comprovante</th><th>Forma</th><th>Quem paga</th></tr></thead><tbody>';
      l.slice(0,lim).forEach(function(x){
        var marcavel=g.sel&&pode&&x.livre>0, ct=compTxt(x);
        h+='<tr class="lp" data-p="'+esc(x.pedido_id)+'" tabindex="0"><td class="sel-c">'+(marcavel?'<input type="checkbox" data-selp="'+esc(x.id)+'" aria-label="Marcar parcela '+x.n+'/'+x.de+' do pedido '+esc(x.num)+'"'+(estado.sel[x.id]?' checked':'')+'>':'')+'</td>'+
         '<td class="c1"><b class="dh">'+esc(x.num)+'</b></td>'+
         '<td class="cl num"><span class="rot-m">Parcela </span>'+x.n+'/'+x.de+'</td>'+
         (comUn?'<td class="cl"><span class="rot-m">Unidade </span>'+esc(x.un)+'</td>':'')+
         '<td class="cl"><span class="rot-m">Laboratório </span>'+esc(x.lab==='CP'?'C. Paulista':x.labNome)+'</td>'+
         '<td class="cl num"><span class="rot-m">Vence </span>'+dt(x.venc)+'</td>'+
         '<td class="cl r num'+(x.atrasoDias>0?'':' vz')+'"><span class="rot-m">Dias de atraso </span>'+(x.atrasoDias>0?'<b class="vermelho">'+x.atrasoDias+'</b>':'<span class="fraco">—</span>')+'</td>'+
         '<td class="c2 r num"><b>'+R(x.valor)+'</b></td>'+
         '<td class="cl"><span class="rot-m">Baixa na Omie </span>'+marca(x.bOmie,x.lab==='CP'?true:x.exOmie)+'</td>'+
         '<td class="cl"><span class="rot-m">Baixa na planilha </span>'+marca(x.bPlan,x.exPlan)+'</td>'+
         '<td class="cl"><span class="rot-m">Pagamento informado </span>'+nossaData(x)+'</td>'+
         '<td class="cl'+(ct==='—'?' vz':'')+'"><span class="rot-m">Comprovante </span>'+(ct==='—'?'<span class="fraco">—</span>':esc(ct))+'</td>'+
         '<td class="cl"><span class="rot-m">Forma </span>'+esc(FORMA[x.forma]||x.forma)+'</td>'+
         '<td class="cl'+(x.quem?'':' vz')+'"><span class="rot-m">Quem paga </span>'+(x.quem?esc(x.quem==='sócio'?'Sócio':'Financeiro'):'<span class="fraco">a confirmar</span>')+'</td></tr>';
      });
      h+='</tbody></table></div>';
      if(l.length>lim) h+='<div class="gp-acoes"><button type="button" class="botao sec mini" data-mais="'+g.id+'">Mostrar mais ('+(l.length-lim)+' restantes)</button></div>';
      h+='</div>';
    }
    h+='</section>';
  });
  var sl=selecionadas();
  if(sl.length){
    var uns=new Set(sl.map(function(x){return x.unidade_id}));
    h+='<div class="lote" id="barra-sel"><span>'+plural(sl.length,'parcela marcada','parcelas marcadas')+' · falta pagar '+R(sl.reduce(function(t,x){return t+x.livre},0))+(uns.size>1?' · <b>atenção: unidades diferentes</b>':'')+'</span>'+
      '<button type="button" class="botao sec mini" id="limpar-sel">Desmarcar</button>'+'<button type="button" class="botao mini" id="anexar-sel"'+(uns.size>1?' disabled':'')+'>Anexar comprovante</button></div>';
  }
  return h;
}
async function carregarPagamentos(){
  try{cache.pag=await api('pagamentos');if(estado.tela==='pagamentos'){render();if(estado.grupo){var g=$('#g-'+estado.grupo);if(g)rolaAte(g)}}}
  catch(x){if(estado.tela==='pagamentos'&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}

/* ---------- ficha do pedido (página própria) ----------
   Regra "uma informação, um lugar só":
   cabeçalho = número, unidade, laboratório, situação e valor total; Entrega = envio, previsão, saída, rastreio e recebimento;
   Pagamento = parcelas com boleto e comprovante; Notas fiscais = DANFE, XML, Portal Omie e conferência;
   Outros anexos = o que não apareceu antes; Do sistema antigo = só o que não existe no sistema novo; Histórico por último. */
var API_HIST=SUPA_URL+'/functions/v1/pedidos-historico';
var API_CON=SUPA_URL+'/functions/v1/conectores';
// aceita '2026-11-27 01:37:25.123+00' (texto do Postgres) e ISO
function quando(s){return new Date(String(s||'').trim().replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'))}
// data e hora sem vírgula: "17/12/2026 02:24"
function dtHora(s){if(!s)return '—';var d=quando(s);return isNaN(d)?esc(s):d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(', ',' ')}
// histórico vem recolhido (pedido do dono, 05/12/2026): quem tiver dúvida abre
function recolhido(tit,q,corpo){return '<details class="recolhe"><summary><h2>'+esc(tit)+'</h2>'+(q?'<span class="q">'+q+'</span>':'')+'</summary>'+corpo+'</details>'}
function secao(id,tit,q,ac,corpo){if(tit==='Histórico')return '<section class="sec" id="'+id+'">'+recolhido(tit,q,corpo)+'</section>';return '<section class="sec" id="'+id+'"><div class="sh"><h2>'+esc(tit)+'</h2>'+(q?'<span class="q">'+q+'</span>':'')+(ac||'')+'</div>'+corpo+'</section>'}
function kvi(k,v,cls){return '<div><dt>'+esc(k)+'</dt><dd'+(cls?' class="'+cls+'"':'')+'>'+v+'</dd></div>'}
var SIT_PC_CURTA={V:'Vencida',A:'A vencer',P:'Quitada, cobrar baixa Omie',C:'Confirmar pagamento',F:'Forma a confirmar',N:'Falta nossa baixa',B:'Falta planilha',Q:'Quitada',X:'Cancelada'};
function ficha(d,hist){
  var p=d.pedido, lab=d.lab, pode=d.pode_gravar, canc=p.sit==='X', rasc=p.sit==='D', ed=pode&&!canc&&!rasc;
  var H=hist||{}, ant=(H.tem&&H.campos)||{};
  var v=function(x){return x!=null&&x!==''&&x!==false};
  var porId={}; p.arq.forEach(function(a){porId[a.id]=a});
  var usados={}, datas={};
  var ver=function(s){if(s)datas[String(s).slice(0,10)]=1;return dt(s)};
  // nome de arquivo comprido aparece encurtado (começo … fim com a extensão); o nome inteiro fica ao passar o mouse
  var curto=function(n){n=String(n||'');if(n.length<=34)return n;var m=/(\.[A-Za-z0-9]{2,4})$/.exec(n),ext=m?m[1]:'',base=ext?n.slice(0,-ext.length):n;return base.slice(0,22)+'…'+base.slice(-7)+ext};
  var abre=function(a,rot){usados[a.id]=1;return a.abre?'<button type="button" class="link" data-abrir="'+esc(a.id)+'">'+esc(rot||'abrir')+'</button>':'<span class="fraco">'+esc(rot||'arquivo')+(a.oculto?'':' (no sistema antigo)')+'</span>'};
  var arqLi=function(a){usados[a.id]=1;return '<li><span class="nm" title="'+esc(a.nome)+'">'+esc(curto(a.nome))+(a.subst?' <span class="selo n">substituído</span>':'')+'</span><span class="mt">'+esc(a.cat)+'</span>'+(a.abre?'<button type="button" class="link" data-abrir="'+esc(a.id)+'">abrir</button>':(a.oculto?'':'<span class="fraco">(no sistema antigo)</span>'))+'</li>'};
  var arqPor=function(cods){return p.arq.filter(function(a){return cods.indexOf(a.cod)>=0&&!usados[a.id]})};

  // ----- números que alimentam o resumo e as seções
  var pcs=p.parc.filter(function(x){return x.sit!=='X'});
  var cobrado=pcs.reduce(function(t,x){return t+(x.liq!=null?x.liq:x.valor)},0), falta=pcs.reduce(function(t,x){return t+(x.livre||0)},0);
  var vencidas=pcs.filter(function(x){return x.sit==='V'}), vencV=vencidas.reduce(function(t,x){return t+(x.livre||0)},0);
  var prox=pcs.filter(function(x){return x.livre>0&&x.sit!=='V'}).sort(function(a,b){return a.venc<b.venc?-1:1})[0];
  var nfsOk=p.nf.filter(function(n){return !n.canc}), totNf=nfsOk.reduce(function(t,n){return t+(n.total||0)},0);
  var cfN=p.confNova, divNf=(p.divergencias||[]).filter(function(x){return x.tipo==='nf'})[0], divPv=(p.divergencias||[]).filter(function(x){return x.tipo==='pv'})[0];
  var cf=!cfN&&H.tem&&H.conf;
  var presc=(p.receita&&p.receita.prescritor)||ant.prescritor||ant.presReceita, crbm=ant.crbm||ant.crbmReceita, dRec=ant.dataReceita;
  var recArqs=p.arq.filter(function(a){return a.cod==='receita'});

  var h;
  // ===== os 5 quadros, sempre abertos e nesta ordem fixa =====
  var podeReceber=pode&&['E','L','C'].indexOf(p.sit)>=0;
  // rastreio da Quality por nota (Centro Paulista com NF): consultar agora e abrir a página da transportadora
  var temNfRast=p.lab==='CP'&&!canc&&!rasc&&temPerm('rastreio')&&(p.nfAtiva||(p.nf||[]).some(function(n){return !n.canc}));
  var btRast=temNfRast?'<span class="bts">'+(VC?'':'<button type="button" class="btn" id="b-rastrear">Rastrear agora</button>')+'<button type="button" class="btn" id="b-rast-links">Abrir na Quality</button>'+'</span>':'';
  var btn=function(txt,attrs,pri){return '<button type="button" class="btn'+(pri?' pri':'')+'" '+attrs+'>'+esc(txt)+'</button>'};
  var juntar=function(l){return l.filter(function(x){return x}).join(' · ')};
  var qd=function(n,id,cls,corpo){return '<section class="fq '+cls+'" id="'+id+'" data-q="'+n+'">'+corpo+'</section>'};
  var cab2=function(tit,q,acs){return '<div class="sh2"><h3>'+esc(tit)+'</h3>'+(q?'<span class="q">'+q+'</span>':'')+(acs?'<span class="acs">'+acs+'</span>':'')+'</div>'};

  // ----- QUADRO 1: pedido, laboratório e entrega
  var migalha='<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="'+esc(estado.voltar)+'">'+esc(({pagamentos:'Pagamentos',inicio:'Início',notas:'Notas e PV',receitas:'Receitas'})[estado.voltar]||'Pedidos')+'</button><span aria-hidden="true">›</span><span>Ficha do pedido</span></nav>';
  var acs=(ed?'<button type="button" class="btn" id="ed-pedido">Editar dados</button><button type="button" class="btn perigo" id="canc-pedido">Cancelar pedido</button>':'')+(canc&&!p.env&&pode?'<button type="button" class="btn perigo" id="excl-pedido">Excluir pedido</button>':'')+(canc&&d.pode_admin?'<button type="button" class="btn" id="reabrir-pedido">Reabrir pedido</button>':'');
  // etapas vindas do sistema antigo (origem migracao) não valem como situação atual: só a planilha do laboratório (09/12/2026)
  var evo=(p.etapas||[]).filter(function(x){return (x.etapa||x.obs)&&x.origem!=='migracao'});
  var atual=evo.length?evo[evo.length-1]:null, antes=evo.slice(0,-1).reverse();
  var rastSit=p.rastSit||ant.quality||'';
  // andamento (05/12/2026, desenho aprovado pelo dono): um quadro só com cabeçalho, linha do tempo, laboratório e transporte.
  // datas.js completa depois a linha (nova previsão e data programada), a tabela de notas e as mudanças de datas.
  var obsLab=p.obsLab||(atual&&atual.obs)||'';
  var atrasou=!canc&&!rasc&&p.prazo&&(p.rec?String(p.rec).slice(0,10)>String(p.prazo).slice(0,10):p.atraso>0);
  var diasEntre=function(a,b){return Math.round((Date.parse(String(b).slice(0,10))-Date.parse(String(a).slice(0,10)))/864e5)};
  var diasAt=atrasou?(p.rec?diasEntre(p.prazo,p.rec):p.atraso):0;
  // só informação (decisão do dono, 20/12/2026): no recebido, quanto o laboratório atrasou a saída (rastreio) em relação ao prazo; não muda o atraso
  var atrasoLab=p.rec&&!canc&&!rasc&&p.atrasoLab>0?'O laboratório enviou com '+plural(p.atrasoLab,'dia','dias')+' de atraso em relação ao prazo':'';
  var depois=function(a,b){return a&&b&&diasEntre(a,b)>=0?plural(diasEntre(a,b),'dia','dias')+' depois':''};
  var passo=function(nome,data,notas,cls){return '<li class="'+(cls||'')+(data?'':' sem')+'"><span class="n">'+nome+'</span><b>'+ver(data)+'</b><small>'+juntar(notas)+'</small></li>'};
  // canhoto da Quality (comprovante de entrega, anexado pelo robô do rastreio desde 07/12/2026): abre na tela
  var canhL=arqPor(['canhoto']);
  var canhotos=canhL.map(function(a){var m=String(a.nome).match(/NF\s*(\S+?)\.\w+$/);return abre(a,canhL.length>1&&m?'canhoto NF '+m[1]:'canhoto')}).join(' · ');
  var passos=passo('Pedido enviado ao laboratório',p.env,[p.conf?'confirmado em '+ver(p.conf):''],p.env?'feito':'')+
    passo('Prazo de entrega do laboratório',p.prazo,[p.prev?'':(p.env&&(p.prazoDias||lab.prazo)?(p.prazoDias||lab.prazo)+' dias corridos depois do envio do pedido'+(p.prazoDias===7&&lab.prazo!==7?' (receita individual)':''):''),atrasou?(p.rec?'o pedido chegou depois deste prazo':'prazo vencido'):'',atrasoLab],atrasou?'ruim':'')+
    passo('Saiu do laboratório',p.exp,[p.expPelaNf?'pela emissão da nota fiscal':'',depois(p.env,p.exp)?depois(p.env,p.exp)+' do pedido enviado':'',p.diasCaminho?'a caminho há '+plural(p.diasCaminho,'dia','dias'):'',!p.rec&&rastSit?esc(resumeRast(rastSit)):''],p.exp?'feito':'')+
    passo('Recebido na unidade',p.rec,[p.parcial?(temPerm('notas')?'recebimento parcial: NF '+p.parcial.ent.map(function(x){return esc(x.nf)+' recebida em '+dt(x.em)}).join(', NF ')+' · falta '+(p.parcial.falta||[]).map(function(n){return 'NF '+esc(n)}).join(', '):'recebimento parcial: '+((p.parcial.ent||[]).length?'entrega recebida em '+p.parcial.ent.map(function(x){return dt(x.em)}).join(', '):'entrega recebida')+' · falta '+plural((p.parcial.falta||[]).length,'nota','notas')):'',depois(p.exp,p.rec)?depois(p.exp,p.rec)+' da saída do laboratório':'',p.rec&&p.recPor?esc(p.recPor):'',p.recObs?esc(p.recObs):'',canhotos],p.rec?'bom':'');
  var q1='<div class="l1"><h1>'+esc(p.num)+'</h1>'+(p.parcial?tag(['Recebimento parcial','a']):tag(SIT_P[p.sit]||SIT_P.E))+(atrasou&&diasAt>0?tag([plural(diasAt,'dia','dias')+' de atraso','d']):'')+(vencidas.length&&!canc?tag([plural(vencidas.length,'parcela vencida','parcelas vencidas'),'d']):'')+(p.teste?tag(['Teste — não enviado ao laboratório','a']):'')+(p.tipo?'<span class="selo n">'+(p.tipo==='mae'?'Pedido mãe':'Remessa de pedido mãe')+'</span>':'')+'</div>'+
    '<dl class="kvf">'+kvi('Unidade',esc(p.un))+kvi('Laboratório',esc(lab.nomeLongo||lab.nome))+(p.numLab?kvi('Nº do laboratório',esc(p.numLab)):'')+(nfsOk.length?kvi(nfsOk.length>1?'Notas fiscais':'Nota fiscal',nfsOk.map(function(n){return esc(n.num)}).join(', ')):(temPerm('notas')?kvi('Nota fiscal','<span class="fraco">sem nota</span>'):''))+(p.ant?kvi('Nº anterior',esc(p.ant)):'')+(!p.rec&&!canc&&p.etapa?kvi('Etapa no laboratório',esc(etapaTxt(p.etapa))):'')+(!p.rec&&!canc&&obsLab?kvi('Observação do laboratório',esc(limpaTxt(obsLab))):'')+
      kvi('Valor total',p.bonif?tag(['Bonificação sem cobrança','n']):((p.sub===0||p.semItens)&&!canc?semItens(p):R(p.total)),'valor')+'</dl>'+
    (rasc?'<div class="alerta">Este pedido ainda é rascunho: não foi enviado ao laboratório.</div>':'')+
    (canc?'<div class="cancelado">Cancelado: '+esc(p.cancMot||'motivo não informado')+'</div>':'')+
    (p.obs?'<div class="obs-p"><span class="nota">Observação</span> '+esc(p.obs)+'</div>':'')+
    ((p.avisos||[]).length&&!canc?'<div class="alerta">'+p.avisos.map(esc).join('<br>')+'</div>':'')+
    (acs||btRast||(rasc&&pode)?'<div class="ac-esq"'+(p.rastEm?' title="Rastreio consultado '+esc(dtHora(p.rastEm))+'"':'')+'>'+(rasc&&pode&&!canc?'<button type="button" class="btn pri" data-rasc-ab="'+esc(p.id)+'">Continuar o rascunho</button>':'')+acs+btRast+'</div>':'')+
    '<ol class="linha-tempo" id="lt-passos">'+passos+'</ol>'+
    (podeReceber?'<div class="lt-bloco"><span class="bts"><button type="button" class="btn pri" id="b-receber">Receber</button></span></div>':'')+
    '<div id="f-receber-box"></div>';
  // 27/12/2026 (decisão do dono): mensagens prontas para copiar; o sistema não envia nada sozinho
  var comMsg=(p.acoes||[]).filter(function(a){return a.msg}), msgsH='';
  if(!canc&&comMsg.length) msgsH='<section class="msgs"><div class="sh2"><h3>Mensagens prontas</h3><span class="q">Confira o texto, copie e envie por e-mail ou WhatsApp. O sistema não envia nada sozinho.</span></div>'+comMsg.map(function(a,i){
    return '<div class="msg-pronta"><b>'+esc(a.txt)+'</b> <span class="fraco">· para '+esc(a.para||'')+'</span><textarea class="txt-cob" id="msg-ped-'+i+'" readonly rows="'+Math.min(9,Math.ceil(a.msg.length/95)+1)+'" style="min-height:0;overflow:auto">'+esc(a.msg)+'</textarea><div class="acoes-f" style="margin:0 0 14px"><button type="button" class="botao mini" data-copiar="msg-ped-'+i+'">Copiar mensagem</button></div></div>'}).join('')+'</section>';
  h=migalha+qd(1,'sec-pedido','fcab',q1)+msgsH;

  // ----- QUADRO 2: situação e ações de cada frente
  var cel=function(k,alvo,c,t,dd,bts){return '<div class="cel '+c+'"><button type="button" class="rot" data-ancora="'+alvo+'">'+esc(k)+' ›</button><span class="v">'+t+'</span>'+(dd?'<span class="d">'+dd+'</span>':'')+'<span class="bts">'+(bts||'<span class="fraco">Nada a fazer</span>')+'</span></div>'};
  var temAcao=function(re){return p.acoes.some(function(a){return re.test(a.txt)})};
  var contaSit=function(s){return pcs.filter(function(x){return x.sit===s}).length};
  var a7=pcs.filter(function(x){return x.prox7&&x.livre>0}), a7V=a7.reduce(function(t,x){return t+x.livre},0);
  // receita
  var bRec=(!canc&&pode&&!recArqs.length)?btn('Anexar receita','data-anexar-doc="receita"',true):'';
  var c2rec=cel('Receita','sec-receita',recArqs.length?'ok':'at',recArqs.length?'Receita anexada':'Sem arquivo de receita',juntar([recArqs.length>1?plural(recArqs.length,'arquivo','arquivos'):'',presc?'':'prescritor não informado']),bRec);
  // pedido e entrega
  var enT,enC,enD='';
  if(canc){enT='Cancelado';enC='x'}
  else if(rasc){enT='Rascunho, ainda não enviado';enC='at'}
  else if(p.rec){enT='Recebido';enC='ok'}
  else if(p.exp||p.sit==='C'){enT='A caminho'+(p.diasCaminho?' há '+plural(p.diasCaminho,'dia','dias'):'');enC=p.diasCaminho>7?'at':''}
  else{enT=p.etapa?'No laboratório: '+etapaTxt(p.etapa).toLowerCase():(SIT_CURTA[p.sit]||'No laboratório');enC=p.atraso>0?'ru':''}
  enD=juntar([!canc&&!p.rec&&p.atraso>0?'<span class="vermelho">'+plural(p.atraso,'dia','dias')+' além do prazo</span>':'',!canc&&!rasc&&(p.sub===0||p.semItens)?'sem itens cadastrados':'',divPv?'pedido de venda do laboratório com diferenças':'']);
  var bPed='';
  if(!canc){
    if(rasc&&pode) bPed+=btn('Continuar o rascunho','data-rasc-ab="'+esc(p.id)+'"',true);
    if(podeReceber&&temAcao(/^Confirmar receb/)) bPed+=btn('Confirmar recebimento','data-receber="1"',true);
    if(ed&&(p.sub===0||p.semItens)) bPed+=btn('Completar itens','data-itens="1"');
    if(divPv) bPed+=btn('Decidir diferenças do pedido de venda','data-div="'+esc(divPv.id)+'"',true);
  }
  var c2ped=cel('Pedido e entrega','sec-pedido',enC,esc(enT),enD,bPed);
  // notas fiscais
  var nfC='',nfD='',nfT=nfsOk.length?plural(nfsOk.length,'nota','notas'):'Sem nota fiscal';
  var grupoN=cfN&&(cfN.grupo||[]).length>1;
  // regra de 08/12/2026: a conferência compara a nota, a tabela de preço e o cobrado; o valor anotado no sistema antigo não abre diferença
  if(!nfsOk.length) nfD='nenhuma nota ligada ao pedido';
  // (0011) nota sem itens no sistema: nada a comparar ainda; conferência que falhou: "conferência não feita"
  else if(cfN&&cfN.falhou){nfC='at';nfD='<span class="vermelho">'+esc((cfN.avisos||['conferência não feita'])[0])+'</span>'}
  else if(cfN&&cfN.semItens){nfC='at';nfD='nota sem itens no sistema'+((cfN.avisos||[]).length?' · '+cfN.avisos.map(esc).join(' · '):'')}
  else if(cfN){
    nfC=cfN.ok?'ok':(grupoN?'at':'ru');
    nfD=grupoN?'nota compartilhada, conferência em conjunto'+(cfN.ok?' · confere':''):(cfN.ok?'confere com o pedido':'<span class="vermelho">'+esc((cfN.diverg||[]).join(' · ')||'diverge do pedido')+'</span>');
    if((cfN.avisos||[]).length) nfD+=' · '+cfN.avisos.map(esc).join(' · ');
  }
  else if(cf){nfC=cf.ok?'ok':'ru';nfD=(cf.ok?'confere com o pedido':'<span class="vermelho">'+esc((cf.diverg||[]).join(' · ')||'diverge do pedido')+'</span>')+' · conferência do sistema antigo'+(cf.em?' de '+ver(cf.em):'')+((cf.avisos||[]).length?' · '+cf.avisos.map(esc).join(' · '):'')}
  else nfD='conferência ainda não feita';
  var bNf='';
  if(!canc){
    if(divNf) bNf+=btn('Decidir diferença','data-div="'+esc(divNf.id)+'"',true);
    if(!nfsOk.length&&ed&&(p.sit==='C'||p.sit==='R')) bNf+=btn('Ligar NF','data-nf-ligar="1"');
  }
  var c2nf=cel('Notas fiscais','sec-nf',nfC,nfT,nfD,bNf);
  // pagamento
  var pgC=canc?'x':(p.pagEf==='pago'||p.pagEf==='sem_parcela'||p.pagEf==='pago_planilha'?'ok':(vencidas.length?'ru':'at'));
  var pgD=pcs.length?juntar([falta>0.009?'falta '+R(falta):(p.pagEf==='cobrar_omie'?'quitado com comprovante (falta baixa na Omie)':(p.pagEf==='confirmar'?'a planilha diz pago (confirmar com quem pagou)':(p.pagEf==='forma_confirmar'?'forma de pagamento a confirmar':'quitado'))),vencidas.length?'<span class="vermelho">'+plural(vencidas.length,'parcela vencida','parcelas vencidas')+' · '+R(vencV)+'</span>':'',prox?'próxima vence '+dt(prox.venc)+' · '+R(prox.livre):'']):(p.pagEf==='pago_planilha'?'pago pela planilha'+(p.pagAntigo&&p.pagAntigo.em?' em '+dt(p.pagAntigo.em):'')+', sem comprovante':(p.pagEf==='pago'?'pago com comprovante'+(p.pagAntigo&&p.pagAntigo.pagoEm?' em '+dt(p.pagAntigo.pagoEm):''):(p.pagEf==='confirmar'?'confirmar pagamento'+(p.pagAntigo&&p.pagAntigo.aviso?': '+esc(p.pagAntigo.aviso):''):'nenhuma parcela lançada')));
  var bPg='';
  if(!canc){
    if(pode&&vencidas.length&&vencV>0) bPg+=btn('Informar pagamento das vencidas '+R(vencV),'data-anexar-ped="V"',true);
    if(pode&&a7.length) bPg+=btn('Informar pagamento até '+dt(a7[0].venc)+' '+R(a7V),'data-anexar-ped="A7"',!vencidas.length);
    if(ed&&p.pedirPag) bPg+=btn('Solicitar pagamento','data-sitpag="solicitado"',true);
    if(contaSit('P')) bPg+=btn('Cobrar baixa na Omie','data-cob-ped="'+esc(p.id)+'"',true);
  }
  var c2pg=cel('Pagamento','sec-pag',pgC,pagTxt(p),pgD,bPg);
  // cada pendência fica no quadro a que pertence (R160); não existe linha "Falta fazer"

  // ----- QUADRO 3: receita, itens e notas
  var nomes={}; p.arq.forEach(function(a){nomes[a.nome]=1});
  var pvArq=arqPor(['pedido_venda']), temPV=p.arq.some(function(a){return a.cod==='pedido_venda'});
  var arqNome=function(a){usados[a.id]=1;return (a.abre?'<button type="button" class="link" data-abrir="'+esc(a.id)+'" title="'+esc(a.nome)+'">'+esc(curto(a.nome))+'</button>':'<span title="'+esc(a.nome)+'">'+esc(curto(a.nome))+'</span>'+(a.oculto?'':' <span class="fraco">(no sistema antigo)</span>'))+(a.subst?' <span class="selo n">substituído</span>':'')};
  var recL=arqPor(['receita']);
  var presTxt=juntar([presc?esc(presc):'',crbm?esc(crbm):'',dRec?ver(dRec):'',p.receita?recLigada(p.receita,true):''])||'<span class="fraco">—</span>';
  var pvLin=[];
  if(H.tem&&v(ant.pedidoVenda)&&!nomes[ant.pedidoVenda]&&!temPV) pvLin.push('Pedido de venda: '+esc(ant.pedidoVenda));
  if(H.tem&&v(ant.pendPV)&&!p.pvNaFila){var pv=ant.pendPV;pvLin.push('Pendência no pedido de venda: '+(typeof pv==='object'?esc((pv.itens||[]).join('; ')||'sim')+(pv.em&&!datas[String(pv.em).slice(0,10)]?' (em '+ver(pv.em)+')':''):esc(pv)))}
  var botDoc=function(rot,tipo){return (!canc&&pode)?'<button type="button" class="btn'+(rot==='Anexar outro'?'':' pri')+'" data-anexar-doc="'+tipo+'">'+rot+'</button>':''};
  // receita e pedido de venda em quadros separados (05/12/2026, desenho aprovado pelo dono)
  var campo=function(k,val){return '<div class="dc-campo"><span class="fraco">'+k+'</span><div>'+val+'</div></div>'};
  var arqs=function(l){return l.length?l.map(function(a){return '<div>'+arqNome(a)+(a.em?' <span class="fraco">enviado em '+ver(a.em)+'</span>':'')+'</div>'}).join(''):'<span class="vermelho">nenhum anexado</span>'};
  var quadroDoc=function(tit,l,tipo,rotNovo,campos){
    var bt=(tipo==='pedido_venda'&&divPv&&!canc?'<button type="button" class="btn pri" data-div="'+esc(divPv.id)+'">Decidir diferenças</button> ':'')+botDoc(l.length?'Anexar outro':rotNovo,tipo);
    return '<div class="dc"><div class="dc-cab"><h3>'+tit+'</h3>'+tag(l.length?['Anexado','s']:['Falta anexar','d'])+'</div><div class="dc-campos">'+campo('Arquivo',arqs(l))+campos+'</div>'+(bt?'<div class="dc-acao">'+bt+'</div>':'')+'</div>';
  };
  var recCampos=campo('Prescritor',presc?esc(presc):'<span class="fraco">não informado</span>')+campo('Registro',crbm?esc(crbm):'<span class="fraco">—</span>')+campo('Data da receita',dRec?ver(dRec):'<span class="fraco">—</span>')+
    (p.receita?campo(p.receita.tipo==='paciente'?'Tipo de receita':'Receita do mês',recLigada(p.receita)+
      // (19/12/2026, D1) receita do mês ajustada depois do pedido: o pedido não muda, só avisa (vem só para quem tem rec_ver)
      (p.receita.ajustada_em?'<div class="ambar">A receita foi ajustada depois do pedido (em '+dt(p.receita.ajustada_em)+'): confira as quantidades.</div>':'')):'');
  // (12/12/2026) a ficha mostra quais são as diferenças, não só que existem
  var pvDifs=divPv&&Array.isArray(divPv.itens)?divPv.itens:[];
  var pvCampos=(divPv?campo('Conferência com o pedido','<span class="vermelho">com diferenças a decidir'+(pvDifs.length?':':'')+'</span>'+(pvDifs.length?'<ul class="difs">'+pvDifs.map(function(t){return '<li>'+esc(t)+'</li>'}).join('')+'</ul>':'')):(p.pvNaFila?campo('Conferência com o pedido','sem diferenças pendentes'):''))+
    (pvLin.length?campo('Do sistema antigo',pvLin.join('<br>')):'');
  // resumo para o laboratório (PDF/Word), para enviar junto com as receitas
  if(!canc&&p.itens.length&&EU&&EU.receitas) recCampos+='<div class="dc-acao">'+botoesResumo(p.id)+'</div>';
  var sDocs='<div class="docs2">'+quadroDoc('Receita',recL,'receita','Anexar receita',recCampos)+quadroDoc('Pedido de venda do laboratório',pvArq,'pedido_venda','Anexar pedido de venda',pvCampos)+'</div>';
  // receita individual: o pedido é a soma das receitas de cada paciente; aqui aparece cada um (o laboratório recebe uma receita por paciente)
  var pacs=p.receita&&p.receita.tipo==='paciente'?(p.receita.pacientes||[]):[];
  var pProds=[];pacs.forEach(function(x){(x.itens||[]).forEach(function(i){if(pProds.indexOf(i.produto)<0)pProds.push(i.produto)})});pProds.sort(function(a,b){return a.localeCompare(b,'pt-BR',{sensitivity:'base'})});
  var pCurto=function(d){var k=d.indexOf(':');if(k<0)k=d.indexOf(' — ');return k>0?d.slice(0,k).trim():d};
  var sPacs=pacs.length?'<div class="sh2"><h3>Por paciente</h3><span class="q">'+plural(pacs.length,'receita individual','receitas individuais')+' · quantidade total de cada paciente</span></div>'+
    '<div class="tabela sem-borda"><table class="ft" data-funil="nao"><thead><tr><th class="w100" style="min-width:200px">Paciente</th><th class="r">Sessões</th>'+pProds.map(function(d){return '<th class="r" style="white-space:normal" title="'+esc(d)+'">'+esc(pCurto(d))+'</th>'}).join('')+'</tr></thead><tbody>'+
    pacs.map(function(x){var q={};(x.itens||[]).forEach(function(i){q[i.produto]=i.qtd});
      return '<tr><td class="w100">'+esc(x.nome)+'</td><td class="r num">'+Number(x.sessoes).toLocaleString('pt-BR')+'</td>'+pProds.map(function(d){return '<td class="r num">'+(q[d]?Number(q[d]).toLocaleString('pt-BR'):'<span class="fraco">—</span>')+'</td>'}).join('')+'</tr>'}).join('')+'</tbody></table></div>':'';
  var sItens=(p.itens.length?'<div class="tabela cartoes sem-borda"><table class="ft"><thead><tr><th>Produto</th><th class="r">Qtd</th><th class="r">Preço</th><th class="r">Total</th></tr></thead><tbody>'+
     p.itens.map(function(it){return '<tr><td class="c1">'+esc(it.prod)+'</td><td class="cl r num"><span class="rot-m">Qtd </span>'+Number(it.qtd).toLocaleString('pt-BR')+'</td><td class="cl r num"><span class="rot-m">Preço </span>'+R(it.preco)+'</td><td class="c2 r num">'+R(it.total)+'</td></tr>'}).join('')+
     '</tbody><tfoot><tr><td colspan="3" class="c1">Produtos</td><td class="c2 r num">'+R(p.sub)+'</td></tr><tr><td colspan="3" class="c1">Frete</td><td class="c2 r num">'+R(p.frete)+'</td></tr><tr><td colspan="3" class="c1">Total do pedido</td><td class="c2 r num">'+R(p.total)+'</td></tr></tfoot></table></div>'
    :'<span class="fraco">Nenhum item cadastrado.</span>'+(p.frete?'<span>Frete: '+R(p.frete)+'</span>':''))+
    '<span class="nota">'+(!p.itens.length?'':(cfN&&cfN.ok?'Itens e preços conferidos com a nota fiscal. ':(p.origem==='migracao'?'Itens e preços ainda não confirmados pela nota fiscal. ':''))+'Preço da data do pedido.')+'</span>';
  var links=(H.tem&&H.links)||[], linkUsado={};
  p.nf.forEach(function(n){if(n.link)linkUsado[n.link]=1});
  var sNf='';
  if(p.nf.length){
    sNf+='<div class="tabela cartoes sem-borda"><table class="ft"><thead><tr><th>Número</th><th>Emissão</th><th class="r">Frete</th><th class="r">Total</th><th>Arquivos</th></tr></thead><tbody>'+p.nf.map(function(n){
      var pdf=n.danfe_id?(porId[n.danfe_id]||{id:n.danfe_id,abre:n.d_abre}):null, xml=n.xml_id?(porId[n.xml_id]||{id:n.xml_id,abre:n.x_abre}):null;
      var lk=n.link||'';
      if(!lk){var m=links.filter(function(l){return !linkUsado[l.url]&&new RegExp('\\b'+String(n.num).replace(/\W/g,'')+'\\b').test(l.rotulo)})[0];if(m){lk=m.url}}
      if(lk) linkUsado[lk]=1;
      var arqs=[];
      if(pdf) arqs.push(pdf.abre?'<button type="button" class="link" data-abrir="'+esc(pdf.id)+'">DANFE</button>':'DANFE <span class="fraco">(no sistema antigo)</span>'), usados[pdf.id]=1;
      if(xml) arqs.push(xml.abre?'<button type="button" class="link" data-abrir="'+esc(xml.id)+'">XML</button>':'XML <span class="fraco">(no sistema antigo)</span>'), usados[xml.id]=1;
      if(lk) arqs.push('<a class="link" href="'+esc(lk)+'" target="_blank" rel="noopener noreferrer">Portal Omie</a>');
      if(ed) arqs.push('<button type="button" class="btn" data-nf-desligar="'+esc(n.num)+'">desligar</button>');
      return '<tr class="'+(n.canc?'canc':'')+'"><td class="c1"><b>NF '+esc(n.num)+'</b>'+(n.canc?' '+tag(['Cancelada','n']):'')+(n.reneg?' <span class="ambar">· renegociada</span>'+(n.tit_novos&&n.tit_novos.length?' <span class="fraco">· títulos novos: '+n.tit_novos.map(function(t){return R(t.valor)+(t.baixa?' pago '+dt(t.baixa):' vence '+dt(t.venc))}).join('; ')+'</span>':''):(n.sit_omie&&!(n.canc&&/cancel/i.test(n.sit_omie))?' <span class="fraco">· '+esc(n.sit_omie)+'</span>':''))+'</td><td class="cl num"><span class="rot-m">Emissão </span>'+ver(n.emis)+'</td><td class="cl r num"><span class="rot-m">Frete </span>'+R(n.frete)+'</td><td class="c2 r num">'+R(n.total)+'</td><td class="cl">'+(arqs.join(' · ')||'—')+'</td></tr>'}).join('')+'</tbody>'+
      (nfsOk.length>1?'<tfoot><tr><td colspan="2" class="c1">Total das notas</td><td class="cl r num"><span class="rot-m">Frete </span>'+R(nfsOk.reduce(function(t,n){return t+(n.frete||0)},0))+'</td><td class="c2 r num">'+R(totNf)+'</td><td></td></tr></tfoot>':'')+'</table></div>';
  } else sNf+='<span class="fraco">'+(temPerm('notas')?'Nenhuma nota fiscal ligada a este pedido.':'Sem acesso a notas fiscais.')+'</span>';
  var nfSoltas=arqPor(['nota_fiscal','xml_nf']);
  if(nfSoltas.length) sNf+='<span class="nota">Arquivos de nota sem número ligado</span><ul class="arqs">'+nfSoltas.map(arqLi).join('')+'</ul>';
  var linksSoltos=links.filter(function(l){return !linkUsado[l.url]});
  if(linksSoltos.length) sNf+='<span class="nota">Portal Omie</span><ul class="arqs">'+linksSoltos.map(function(l){return '<li><span class="nm">'+esc(l.rotulo)+'</span><a class="link" href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">abrir</a></li>'}).join('')+'</ul>';
  // (0016) quadro de validação: 7 verificações bate / não bate, com os dois valores quando não bate
  var VAL=(p.validacao||[]).filter(function(x){return x&&x.n>0});
  if(VAL.length){
    var nNB=VAL.filter(function(x){return x.ok===false}).length;
    // fechado até ser aberto (pedido do dono, 13/12/2026); o resumo (quantas não batem) fica visível
    h+=qd(2,'sec-valid','fdoc','<details class="val-det"><summary>'+cab2('Validação',nNB?'<span class="vermelho">'+plural(nNB,'verificação não bate','verificações não batem')+'</span>':'tudo bate')+'</summary>'+
      '<div class="tabela cartoes sem-borda"><table class="ft val-t"><thead><tr><th>Verificação</th><th>Resultado</th><th>O que não bate</th></tr></thead><tbody>'+
      VAL.map(function(x){var t=x.ok===true?['Bate','s']:(x.ok===false?['Não bate','d']:['Não se aplica','n']);
        return '<tr><td class="c1">'+x.n+'. '+esc(x.nome)+'</td><td class="cl">'+tag(t)+'</td><td class="cl w100">'+((x.det||[]).length?(x.ok===false?'<ul class="difs">'+x.det.map(function(d){return '<li>'+esc(d)+'</li>'}).join('')+'</ul>':'<span class="fraco">'+x.det.map(esc).join(' · ')+'</span>'):'')+'</td></tr>'}).join('')+
      '</tbody></table></div><span class="nota">Recalculado a cada nota, pagamento ou leitura da Omie e da planilha.</span></details>');
  }
  h+=qd(3,'sec-receita','fdoc',
    sDocs+
    '<div class="duo"><div class="col" id="sec-itens"><div class="sh2"><h3>Itens</h3><span class="q">'+plural(p.itens.length,'produto','produtos')+(pacs.length?' · soma de '+plural(pacs.length,'paciente','pacientes'):'')+'</span>'+'</div>'+sItens+sPacs+(ed||(p.receita&&podePacs(p))?'<div class="ac-esq">'+(p.receita&&p.receita.id&&podePacs(p)?'<button type="button" class="btn" data-ed-rec="'+esc(p.receita.id)+'">Editar receita</button>':'')+(ed&&!pacs.length?'<button type="button" class="btn" id="ed-itens">'+(p.itens.length?'Editar itens':'Completar itens')+'</button>':'')+(pacs.length&&podePacs(p)?'<button type="button" class="btn" id="ed-pacs">Editar pacientes</button>':'')+'</div>':'')+'</div>'+
    '<div class="col" id="sec-nf"><div class="sh2"><h3>Notas fiscais</h3><span class="q">'+(temPerm('notas')?plural(nfsOk.length,'nota','notas'):'')+(p.nf.length>nfsOk.length?' · '+plural(p.nf.length-nfsOk.length,'cancelada','canceladas'):'')+'</span>'+(nfsOk.length&&cfN&&!cfN.ok&&(cfN.diverg||[]).length?tag([plural(cfN.diverg.length,'diferença','diferenças'),'d']):'')+'</div>'+sNf+(!nfsOk.length?'':(cfN&&!cfN.ok&&(cfN.diverg||[]).length?'<ul class="difs">'+cfN.diverg.map(function(t){return '<li>'+esc(String(t).replace(/\b(\d{2})\/(\d{2})\/(\d{2})\b/g,'$1/$2/20$3'))+'</li>'}).join('')+'</ul>':(nfD?'<span class="nota">'+nfD+'</span>':'')))+((divNf&&!canc)||ed?'<div class="ac-esq">'+(divNf&&!canc?'<button type="button" class="btn pri" data-div="'+esc(divNf.id)+'">Decidir diferença</button>':'')+(ed?'<button type="button" class="btn" id="nf-ligar">Ligar NF</button><button type="button" class="btn" data-anexar-doc="nota_fiscal">Anexar nota (PDF)</button>':'')+'</div>':'')+'</div></div>');

  // ----- QUADRO 4: pagamento
  var livres=p.parc.filter(function(x){return x.livre>0});
  var temP=p.parc.some(function(x){return x.sit==='P'||x.sit==='B'});
  var compVisto={}, bolVisto={};
  var bPag=ed?[['solicitado','Marcar solicitado ao '+(/cart/i.test(p.pagForma||'')?'sócio':'financeiro')],['pendente','Voltar para pendente']].filter(function(x){return x[0]!==p.pagEf}).map(function(x){return '<button type="button" class="btn" data-sitpag="'+x[0]+'">'+esc(x[1])+'</button>'}).join(''):'';
  // (0012) cobrança avulsa da Omie (boleto sem nota): só informação, não conta como pagamento do pedido
  var sAvul=(p.avulsas||[]).map(function(c){return kvi('Cobrança avulsa da Omie (sem nota)',R(c.valor)+(c.pago_em?', paga em '+dt(c.pago_em):(c.venc?', vence em '+dt(c.venc):''))+' · não conta como pagamento deste pedido')}).join('')+
    (p.avisosAvulsa||[]).map(function(t){return kvi('Confirmar com o laboratório','<span class="ambar">'+esc(t)+'</span>')}).join('');
  var sPag='<dl class="kvf">'+sAvul+(p.pagAntigo&&p.pagAntigo.aviso?kvi('Confirmar pagamento',esc(p.pagAntigo.aviso)):'')+(p.pagAntigo&&p.pagAntigo.em?kvi('Planilha do laboratório informa pago em',dt(p.pagAntigo.em)+(pcs.length?' (não é baixa: vale a Omie ou o comprovante)':' — sem comprovante')):'')+(p.pagForma?kvi('Forma (planilha do laboratório)',esc(p.pagForma)):'')+(p.pagSol&&p.pagEf!=='solicitado'?kvi('Solicitado em',dt(p.pagSol)):'')+(bPag?'<div><dt>Alterar situação</dt><dd class="bts">'+bPag+'</dd></div>':'')+'</dl>';
  sPag+=blocoLink(p,pode,canc);
  if(p.linkPag&&p.linkPag.arquivo_id) compVisto[p.linkPag.arquivo_id]='link';
  if(!p.parc.length) sPag+='<span class="fraco">'+(temPerm('pagamentos')?'Nenhuma parcela cadastrada.':'Sem acesso a pagamentos.')+'</span>';
  else{
    sPag+='<div class="tabela cartoes sem-borda"><table class="ft tparc"><thead><tr><th>Parcela</th><th>Vence</th><th class="r">Valor</th><th>Omie</th><th>Planilha</th><th>Pagamento informado</th><th>Boleto</th><th>Situação</th><th>Ações</th></tr></thead><tbody>'+p.parc.map(function(x){
      var s=SIT_PC[x.sit]||SIT_PC.A, rot=x.n+'/'+x.de, bt2='';
      if(pode&&x.livre>0) bt2+='<button type="button" class="btn'+(x.sit==='V'||x.sit==='N'?' pri':'')+'" data-anexar-parc="'+esc(x.id)+'" title="'+(x.sit==='V'||x.sit==='A'?'Informar pagamento de '+R(x.livre)+' (anexar o comprovante)':'Anexar comprovante')+'">'+(x.sit==='V'||x.sit==='A'?'Informar pagamento':'Anexar comprovante')+'</button>';
      if(pode&&x.nossa&&x.sit!=='X') bt2+='<button type="button" class="btn perigo" data-desfaz-parc="'+esc(x.id)+'">desfazer baixa</button>';
      if(ed&&x.sit!=='X') bt2+='<button type="button" class="btn" data-ed-parc="'+esc(x.id)+'">editar</button><button type="button" class="btn perigo" data-canc-parc="'+esc(x.id)+'">cancelar</button>';
      var omie=x.exOmie===false&&p.lab!=='CP'?'<span class="fraco">não se aplica</span>':(x.bOmie?'<span class="ok">'+ver(x.bOmie)+'</span>':'<span class="nao">falta</span>');
      var plan=x.exPlan===false?'<span class="fraco">não se aplica</span>':(x.bPlan?'<span class="ok">'+ver(x.bPlan)+'</span>':'<span class="nao">falta</span>');
      var comp=(x.pagamentos||[]).map(function(g){
        var a=porId[g.arquivo_id]||{id:g.arquivo_id,nome:g.arquivo,abre:g.abre};
        if(compVisto[a.id]) return 'mesmo comprovante da parcela '+compVisto[a.id];
        compVisto[a.id]=rot; return R(g.valor)+' ('+esc(FORMA[g.forma]||g.forma)+') · '+ver(g.pago_em)+' · '+abre(a,'ver');
      }).join(' · ');
      var nos=x.nossa?(comComp(x)?'<span class="ok">informado, com comprovante</span>':(pagoParte(x)?'<span class="ok">informado em parte</span>':'<span class="ok">baixa antiga sem comprovante, '+ver(x.bSis)+'</span>'+(x.bSisPor?' por '+esc(x.bSisPor):''))):(pagoParte(x)?'<span class="ok">informado em parte</span>':'<span class="nao">não informado</span>');
      var nosC=juntar([nos,comp]);
      if(x.sit==='X') nosC='<span class="corta2" title="'+esc(nosC.replace(/<[^>]+>/g,''))+'">'+nosC+'</span>';
      var bol=x.boleto?(porId[x.boleto]||null):null, lb=[];
      if(bol){if(bolVisto[bol.id]) lb.push('mesmo boleto da parcela '+bolVisto[bol.id]); else{lb.push(abre(bol,'PDF'));bolVisto[bol.id]=rot}}
      else if(x.forma==='boleto') lb.push(p.lab!=='CP'&&pode&&x.livre>0?'<button type="button" class="btn pri" data-anexar-doc="boleto" data-parc-bol="'+esc(x.id)+'">Anexar boleto</button>':'<span class="fraco">sem arquivo</span>');
      if(x.bolNum) lb.push('nº '+esc(x.bolNum));
      if(x.bolLinha) lb.push('<button type="button" class="btn" data-copiar="'+esc(x.bolLinha)+'" title="Copiar a linha digitável: '+esc(x.bolLinha)+'">copiar linha</button>');
      var tg=x.prox7?['Vence em 7 dias','a']:[SIT_PC_CURTA[x.sit]||s[0],s[1]];
      var sitC='<span title="'+esc(s[0])+'">'+tag(tg)+'</span>'+(x.bSisObs?'<span class="fraco corta2" title="'+esc(x.bSisObs)+'">Obs. da baixa: '+esc(x.bSisObs)+'</span>':'')+(x.cancMot?'<span class="fraco corta2" title="'+esc(x.cancMot)+'">'+esc(x.cancMot)+'</span>':'');
      return '<tr class="'+(x.sit==='X'?'canc':'')+'"><td class="c1"><b>'+esc(rot)+'</b>'+formaParc(x,p)+origemTit(x)+'</td><td class="cl num"><span class="rot-m">Vence </span>'+ver(x.venc)+'</td><td class="c2 r num">'+R(x.valor)+'</td>'+
        '<td class="cl num"><span class="rot-m">Omie </span>'+omie+'</td><td class="cl num"><span class="rot-m">Planilha </span>'+plan+'</td>'+
        '<td class="cl"><span class="rot-m">Pagamento informado </span>'+nosC+'</td><td class="cl"><span class="rot-m">Boleto </span>'+(lb.join(' · ')||'—')+'</td><td class="cl">'+sitC+'</td><td class="cl ac-p"><div class="acs">'+bt2+'</div></td></tr>';
    }).join('')+'</tbody></table></div>';
  }
  var compSoltos=arqPor(['comprovante']).filter(function(a){return !compVisto[a.id]});
  if(compSoltos.length) sPag+='<span class="nota">Comprovantes sem parcela indicada</span><ul class="arqs">'+compSoltos.map(arqLi).join('')+'</ul>';
  var bolSoltos=arqPor(['boleto']).filter(function(a){return !bolVisto[a.id]});
  if(bolSoltos.length) sPag+='<span class="nota">Boletos sem parcela correspondente (não há parcela com a NF e o número de parcela do nome do arquivo)</span><ul class="arqs">'+bolSoltos.map(arqLi).join('')+'</ul>';
  if(p.parc.length){var origs={};p.parc.forEach(function(x){var o=String(x.orig||'');if(/omie/i.test(o))o='Omie';origs[o]=1});sPag+='<span class="nota">Centro Paulista: a parcela só finaliza com a baixa da Omie. Injemed: finaliza com o comprovante do valor total. Pagamento feito à mão só é informado com comprovante (parcial também). Origem das parcelas: '+esc(Object.keys(origs).join('; '))+'.</span>'}
  // observação de pagamento a maior: preço cobrado na nota acima da tabela de preços da data de emissão (vem da conferência da nota)
  var maiorTab=((p.confNova&&p.confNova.diverg)||[]).filter(function(t){return typeof t==='string'&&/^Preço /.test(t)&&/a mais\s*$/.test(t)});
  if(maiorTab.length) sPag+='<span class="nota"><b>Cobrado acima da tabela de preços</b> — o preço da nota ficou maior que o da tabela vigente na data da emissão. Vale cobrar o laboratório.</span><ul class="arqs">'+maiorTab.map(function(t){return '<li><span class="nm">'+esc(t)+'</span></li>'}).join('')+'</ul>';
  var acPag=(ed?'<button type="button" class="btn" id="nova-parc">Lançar parcela</button>':'')+(ed&&p.lab!=='CP'&&temPerm('pagamentos')?'<button type="button" class="btn" data-anexar-doc="boleto">Anexar boleto</button>':'')+(pode&&livres.length?'<button type="button" class="btn" data-anexar-ped="1">Anexar comprovante</button>':'')+(temP&&!/data-cob-ped/.test(bPg)?'<button type="button" class="btn" data-cob-ped="'+esc(p.id)+'">Mensagem ao laboratório</button>':'');
  // (0010) pedido-mãe: entregas (uma linha por remessa) e saldo por fórmula; pagamento só aqui no mãe
  if(p.tipo==='mae'&&p.entregas){
    var ents=p.entregas, sal=p.saldo;
    var tEnt='<div class="tabela sem-borda"><table class="ft"><thead><tr><th>Entrega</th><th>Espelho</th><th>Data</th><th>Quantidade por fórmula</th><th class="r">Valor do espelho</th><th>Envio</th><th>Recebimento</th><th>Rastreio</th><th>Documentos</th></tr></thead><tbody>'+
      ents.map(function(e){
        var docs=(e.docs||[]).map(function(a){return a.abre?'<button type="button" class="link" data-abrir="'+esc(a.id)+'">'+esc(a.nome)+'</button>':esc(a.nome)}).join('<br>');
        return '<tr id="ent-'+esc(e.id)+'"'+(p.focoEntrega===e.id?' class="foco"':'')+(e.canc?' style="opacity:.6"':'')+'><td><b>'+esc(e.num)+'</b>'+(e.canc?' '+tag(['Cancelada','n']):'')+'</td><td>'+(e.num_lab?esc(e.num_lab):'—')+(e.nfs?'<br><small>NF '+esc(e.nfs)+'</small>':'')+'</td>'+
          '<td>'+(e.env?dt(e.env):'—')+'</td><td>'+(e.itens||[]).map(function(i){return esc(i.prod)+': <b>'+fmtQ(i.qtd)+'</b>'}).join(' · ')+'</td>'+
          '<td class="r">'+(e.valor_espelho!=null?R(e.valor_espelho):'—')+'</td><td>'+(e.exp?dt(e.exp):'—')+'</td>'+
          '<td>'+(e.rec?dt(e.rec):(e.canc?'—':(ed?'<button type="button" class="btn" data-receber-ent="'+esc(e.id)+'">Confirmar recebimento</button>':'a receber')))+'</td>'+
          '<td>'+(e.rast?esc(e.rast)+(e.rast_sit?'<br><small>'+esc(e.rast_sit)+'</small>':''):'—')+'</td><td>'+(docs||'—')+'</td></tr>'}).join('')+'</tbody></table></div><div id="f-receber-ent-box"></div>';
    var tSal=sal?'<div class="tabela sem-borda"><table class="ft"><thead><tr><th>Fórmula</th><th class="r">Contratado</th><th class="r">Entregue</th><th class="r">A entregar</th></tr></thead><tbody>'+
      sal.formulas.map(function(f){return '<tr><td>'+esc(f.prod)+'</td><td class="r">'+fmtQ(f.contratado)+'</td><td class="r">'+fmtQ(f.entregue)+'</td><td class="r">'+(f.aEntregar>0?'<b>'+fmtQ(f.aEntregar)+'</b>':'0')+'</td></tr>'}).join('')+'</tbody></table></div>':'';
    h+=qd(4,'sec-entregas','fpag',cab2('Entregas',juntar([plural(ents.filter(function(e){return !e.canc}).length,'entrega','entregas'),sal&&sal.aEntregar<=0?'saldo entregue':'','pagamento só neste pedido']))+tEnt+
      (tSal?'<div class="sh2"><h3>Saldo por fórmula</h3></div>'+tSal:''));
  }
  h+=qd(4,'sec-pag','fpag',cab2('Pagamento',(vencidas.length&&!canc?tag([plural(vencidas.length,'parcela vencida','parcelas vencidas')+' · '+R(vencV),'d'])+' ':'')+juntar([temPerm('pagamentos')?R(cobrado)+' cobrados':'',temPerm('pagamentos')?'pago '+R(Math.max(0,cobrado-falta)):'',lab.cond&&lab.cond!=='—'?'condição padrão: '+esc(lab.cond):'']))+sPag+(bPg||acPag?'<div class="ac-esq">'+bPg+acPag+'</div>':''));

  // ----- QUADRO 5: anexos, sistema antigo e histórico
  var outros=p.arq.filter(function(a){return !usados[a.id]});
  var sOut=outros.length?'<ul class="arqs">'+outros.map(arqLi).join('')+'</ul>':'<span class="fraco">Nenhum.</span>';
  if(p.arq.some(function(a){return !a.abre})) sOut+='<span class="nota">Arquivos marcados “no sistema antigo” ainda não foram copiados para o sistema novo.</span>';
  var campos=[];
  if(H.tem){
    if(v(ant.obsLab)&&ant.obsLab!==p.obs&&ant.obsLab!==obsLab) campos.push(['Observação do laboratório',esc(limpaTxt(ant.obsLab))]);
    if(ant.foraPlanilha) campos.push(['Fora da planilha do laboratório','sim']);
    if(v(ant.remessa)) campos.push(['Remessa (planilha do laboratório)',esc(ant.remessa)]);
    if(!p.parc.length){
      if(v(ant.sitPag)) campos.push(['Situação de pagamento',esc(ant.sitPag)]);
      if(v(ant.forma)&&ant.forma!==p.pagForma) campos.push(['Forma de pagamento',esc(ant.forma)]);
    }
    [['dataPag','Data de pagamento'],['dataPagLab','Data de pagamento na planilha do laboratório']].forEach(function(c){var x=ant[c[0]];if(v(x)&&!datas[String(x).slice(0,10)])campos.push([c[1],ver(x)])});
  }
  // linha inteira da planilha do laboratório: todas as colunas como estão lá; onde difere do sistema, mostra o do sistema ao lado
  var ORD_PL=['Id','Unidade / Clínica','Envio','Data Pedido','Nº Pedido Netsuite','Nº Pedido Dr.Hair','Qtde','Valor','Modalidade Pagamento','Data Pagto','Status ou Observação','Previsão Entrega para Cliente','Observação Angélica','Status','Previsão Evetlana (estimada)','Data Envio','Nota Fiscal','Atraso em Dias','Sócio'];
  var nrmP=function(x){return String(x==null?'':x).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')};
  var numBR=function(x){var t=String(x||'').replace(/[^\d,.-]/g,'');if(!t)return null;if(t.indexOf(',')>=0)t=t.replace(/\./g,'').replace(',','.');var n=Number(t);return isFinite(n)?n:null};
  var dataBR=function(x){var m=String(x||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);if(!m)return null;var a=m[3].length===2?'20'+m[3]:m[3];return a+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2)};
  var difPl=function(col,val,L){var k=nrmP(col),t=String(val==null?'':val).trim();if(!t)return '';
    if(k==='unidadeclinica'){return L.un_ok===false?esc(p.un):''}
    if(k==='npedidodrhair'){var d=t.match(/(\d{4})\D*(\d{1,4})\s*$/),n=String(p.num).match(/(\d{4})\D*(\d{1,4})\s*$/);return d&&n&&(d[1]!==n[1]||+d[2]!==+n[2])?esc(p.num):''}
    if(k==='datapedido'){var x=dataBR(t);return x&&p.env&&x!==String(p.env).slice(0,10)?dt(p.env):''}
    if(k==='valor'){var v=numBR(t);return v!=null&&p.total!=null&&Math.abs(v-Number(p.total))>0.009?R(p.total):''}
    if(k==='notafiscal'){var nn=nfsOk.map(function(n){return String(n.num).replace(/\D/g,'').replace(/^0+/,'')}),pn=t.replace(/\./g,'').split(/[^\d]+/).filter(Boolean).map(function(z){return z.replace(/^0+/,'')});return nn.length&&pn.length&&!pn.every(function(z){return nn.indexOf(z)>=0})?esc(nfsOk.map(function(n){return n.num}).join(', ')):''}
    return ''};
  // colunas da planilha conforme a permissão: valor (valores), pagamento e sócio (pagamentos), nota fiscal (notas)
  var plOculta=function(c){var k=nrmP(c);return (!temPerm('valores')&&/valor|preco|total/.test(k))||(!temPerm('pagamentos')&&/pag|modalidade|socio|forma|parcela|venc/.test(k))||(!temPerm('notas')&&/notafiscal|^nfe?$|^nfs?\d*$|^notas?$/.test(k))};
  var sPl=(p.planilha||[]).map(function(L){var d=L.dados||{},ks=Object.keys(d).filter(function(c){return !plOculta(c)}),ord=ORD_PL.filter(function(c){return ks.indexOf(c)>=0}).concat(ks.filter(function(c){return ORD_PL.indexOf(c)<0}).sort());
    var nDif=0,rows=ord.map(function(c){var df=difPl(c,d[c],L);if(df)nDif++;return '<tr><td class="c1">'+esc(c)+'</td><td class="cl w100">'+(String(d[c]||'').trim()?esc(d[c]):'<span class="fraco">vazio</span>')+'</td><td class="cl">'+(df?'<span class="vermelho">no sistema: '+df+'</span>':'')+'</td></tr>'}).join('');
    var q=juntar(['nº '+esc(L.num_lab),L.lida_em?'lida em '+dtHora(L.lida_em):'',L.sumiu_em?'<span class="vermelho">retirada da planilha em '+dtHora(L.sumiu_em)+'</span>':'',nDif?'<span class="vermelho">'+plural(nDif,'diferença','diferenças')+' com o sistema</span>':'']);
    return '<div class="sep" id="sec-planilha">'+recolhido('Linha na planilha do laboratório',q,'<div class="tabela cartoes sem-borda"><table class="ft"><thead><tr><th>Coluna</th><th>Na planilha</th><th>Diferença</th></tr></thead><tbody>'+rows+'</tbody></table></div><span class="nota">Como está hoje na planilha do laboratório (o sistema não altera a planilha). Diferenças devem ser corrigidas pelo laboratório ou justificadas no pedido.</span>')+'</div>'}).join('');
  var sAnt=campos.length?'<dl class="kvf">'+campos.map(function(c){return kvi(c[0],c[1])}).join('')+'</dl>':'';
  var ev=(H.novos||[]).map(function(x){return {em:x.em,por:x.por,t:x.texto}}).concat(((H.tem&&H.historico)||[]).map(function(x){return {em:x.em,por:x.por+(x.auto&&x.auto!==x.por?' ('+x.auto+')':''),t:x.texto,ant:1}}));
  ev.sort(function(a,b){return (quando(b.em).getTime()||0)-(quando(a.em).getTime()||0)});
  var sHist=H.carregando?'<span class="fraco">Carregando o histórico…</span>':H.erro?'<span class="vermelho">'+esc(H.erro)+'</span>':(ev.length?'<div class="tabela cartoes sem-borda"><table class="ft hist-t"><tbody>'+ev.map(function(x){return '<tr><td class="c1 num">'+dtHora(x.em)+'</td><td class="cl w100">'+esc(x.t)+'</td><td class="cl fraco">'+esc(x.por||'?')+(x.ant?' · <span class="selo n">sistema antigo</span>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<span class="fraco">Nenhuma alteração registrada.</span>');
  h+=qd(5,'sec-anexos','fout',
    cab2('Outros anexos',plural(outros.length,'arquivo','arquivos'))+sOut+
    sPl+
    (sAnt?'<div class="sep" id="sec-antigo">'+cab2('Do sistema antigo','nº '+esc(H.id)+' · somente leitura')+sAnt+'</div>':'')+
    '<div class="sep" id="sec-hist">'+recolhido('Histórico',H.carregando?'Carregando o histórico…':plural(ev.length,'registro','registros'),sHist)+'</div>');
  return h;
}
var seqFicha=0;
async function abrirFicha(id,semHistorico){
  $('#tela').removeAttribute('aria-busy');
  if(estado.tela!=='pedido') estado.voltar=({divergencia:'pedidos','novo-pedido':'pedidos',receita:'receitas'})[estado.tela]||estado.tela||'pedidos';
  var mesmo=estado.tela==='pedido'&&estado.fichaId===id, y=window.scrollY;
  estado.menu=GRUPO_TELA[estado.voltar]?'':'pedidos'; // não herda a marcação do menu da tela anterior (ex.: Pessoas)
  estado.tela='pedido'; estado.fichaId=id; marcaMenu();
  if(!semHistorico) navega('#pedido/'+id);
  var meu=++seqFicha;
  if(!mesmo){$('#tela').innerHTML='<p class="vazio">Carregando a ficha do pedido…</p>';window.scrollTo(0,0)}
  try{
    var DD=window.DH.datas, pDatas=DD&&DD.preparaFicha?Promise.race([DD.preparaFicha(id),new Promise(function(ok){setTimeout(ok,6000)})]):null;
    if(pDatas) pDatas.catch(function(){});  // a falha só conta quando é esperada, lá embaixo
    // a ficha é desenhada assim que o pedido chega; o histórico e as datas completam depois, no mesmo lugar
    var semHist=function(x){return {erro:'Histórico indisponível: '+x.message}};
    var pHist=api('historico',{pedido_id:id},API_HIST).catch(semHist);
    var d=await api('pedido',{pedido_id:id});
    if(meu!==seqFicha||estado.tela!=='pedido') return;
    // (0010) remessa de pedido-mãe: a ficha é a do mãe, aberta na entrega
    if(d.pedido&&d.pedido.id!==id){estado.fichaId=d.pedido.id;pHist=api('historico',{pedido_id:d.pedido.id},API_HIST).catch(semHist)}
    fichaAtual=d;
    // pedido vindo do sistema antigo (legado 'cp:'): o histórico traz prescritor, CRBM, conferência, links e o quadro
    // "Do sistema antigo", que ficam fora do Histórico; aí a ficha espera o histórico e é desenhada uma vez só, como antes
    if(String((d.pedido&&d.pedido.leg)||'').indexOf('cp:')===0){
      var hAnt=await pHist;
      if(meu!==seqFicha||estado.tela!=='pedido') return;
      pHist=Promise.resolve(hAnt);
      var hIni=ficha(d,hAnt);
    } else var hIni=ficha(d,{carregando:true});
    $('#tela').innerHTML=hIni;
    var fe=d.pedido&&d.pedido.focoEntrega?$('#ent-'+d.pedido.focoEntrega):null;
    if(fe) fe.scrollIntoView({block:'center'});
    else if(mesmo) window.scrollTo(0,y); else {var h=$('#tela h1');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true})}}
    var hist=await pHist;
    if(meu!==seqFicha||estado.tela!=='pedido') return;
    trocaPartesFicha(hIni,ficha(d,hist));
    if(pDatas) await pDatas;
    if(meu!==seqFicha||estado.tela!=='pedido') return;
    if(window.DH.datas)window.DH.datas.ficha(estado.fichaId);
  }catch(x){if(meu===seqFicha&&x.status!==401&&x.status!==403)$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}
// troca na tela só os quadros da ficha que mudaram com o histórico (o resto, e o que a pessoa já abriu ou digitou, fica como está)
function trocaPartesFicha(velho,novo){
  var tela=$('#tela'); if(velho===novo||!tela) return;
  var ta=document.createElement('template'), tb=document.createElement('template'); ta.innerHTML=velho; tb.innerHTML=novo;
  var a=ta.content.children, b=tb.content.children, el=[], i;
  if(a.length!==b.length||tela.children.length!==a.length){tudoFicha(tela,novo);return}
  for(i=0;i<b.length;i++){if(a[i].outerHTML===b[i].outerHTML){el.push(null);continue} el.push(tela.children[i])}
  for(i=0;i<b.length;i++){
    var dom=el[i]; if(!dom) continue;
    if(dom.tagName!==a[i].tagName||dom.id!==a[i].id){tudoFicha(tela,novo);return}
  }
  var bs=[].slice.call(b);
  for(i=0;i<bs.length;i++){
    var o=el[i]; if(!o) continue;
    var nv=bs[i], dv=o.querySelectorAll('details'), dn=nv.querySelectorAll('details');
    if(dv.length===dn.length) for(var k=0;k<dv.length;k++){if(dv[k].open)dn[k].setAttribute('open','');else dn[k].removeAttribute('open')}
    var foco=o.contains(document.activeElement)?posFoco(o):null, campos=valoresCampos(o);
    o.replaceWith(nv);
    devolveCampos(nv,campos);
    if(foco) devolveFoco(nv,foco);
  }
}
// campos (o que a pessoa já digitou) e foco passam para o quadro novo; o foco vai ao mesmo elemento (pelo id, ou pela posição
// entre os do mesmo tipo); sem equivalente, ao primeiro <summary>, como antes
var SEL_FOCO='a[href],button,input,select,textarea,summary,[tabindex]';
function posFoco(raiz){
  var at=document.activeElement, l=[].slice.call(raiz.querySelectorAll(SEL_FOCO));
  return {id:at.id||'', tag:at.tagName, i:l.filter(function(x){return x.tagName===at.tagName}).indexOf(at)};
}
function devolveFoco(raiz,f){
  var alvo=f.id?raiz.querySelector('#'+(window.CSS&&CSS.escape?CSS.escape(f.id):f.id)):null;
  if(!alvo&&f.i>=0) alvo=[].slice.call(raiz.querySelectorAll(SEL_FOCO)).filter(function(x){return x.tagName===f.tag})[f.i]||null;
  if(!alvo) alvo=raiz.querySelector('summary');
  if(alvo) alvo.focus({preventScroll:true});
}
function valoresCampos(raiz){
  return [].slice.call(raiz.querySelectorAll('input,select,textarea')).map(function(x){return {id:x.id,tipo:x.type,v:x.value,c:x.checked}});
}
function devolveCampos(raiz,l){
  var n=raiz.querySelectorAll('input,select,textarea');
  if(n.length!==l.length) return;
  for(var k=0;k<n.length;k++){
    if(n[k].id!==l[k].id||n[k].type!==l[k].tipo||n[k].type==='file') continue;
    if(n[k].type==='checkbox'||n[k].type==='radio') n[k].checked=l[k].c; else n[k].value=l[k].v;
  }
}
// redesenho completo (a estrutura mudou): mantém os <details> abertos, o foco possível, a rolagem e os campos
function tudoFicha(tela,novo){
  var dv=[].slice.call(tela.querySelectorAll('details')).map(function(x){return x.open}), y=window.scrollY;
  var foco=tela.contains(document.activeElement)?posFoco(tela):null, campos=valoresCampos(tela);
  tela.innerHTML=novo;
  var dn=tela.querySelectorAll('details');
  if(dn.length===dv.length) for(var k=0;k<dn.length;k++) dn[k].open=dv[k];
  devolveCampos(tela,campos);
  window.scrollTo(0,y);
  if(foco) devolveFoco(tela,foco);
}
function aposGravar(){
  cache.inicio=null; cache.pag=null; cache.pedidos=null; estado.sel={};
  if(estado.tela==='pedido'&&estado.fichaId) abrirFicha(estado.fichaId,true);
  else ir(estado.tela,true);
}

/* confirmar recebimento (dentro da ficha, seção Entrega) */
function formReceber(sel){
  var box=$(sel||'#f-receber-box'); if(!box) return;
  if(!sel) fichaAtual.recebeId=null;
  var hoje=fichaAtual.hoje||HOJE, env=fichaAtual.pedido.env||'';
  box.innerHTML='<form id="f-receber" class="form-in" novalidate><div class="duas"><label class="campo"><span>Data em que chegou na unidade</span><input class="ent" type="date" id="r-data" value="'+hoje+'" max="'+hoje+'"'+(env?' min="'+env+'"':'')+' required></label></div>'+
    '<label class="campo"><span>Observação <small>(opcional — ex.: chegou com caixa amassada)</small></span><textarea class="ent" id="r-obs" maxlength="500"></textarea></label>'+
    '<div id="r-erro"></div><div class="acoes-f"><button type="submit" class="botao">Confirmar recebimento</button><button type="button" class="botao sec" id="r-cancela">Cancelar</button></div></form>';
  $('#r-data').focus();
}
async function enviarReceber(e){
  e.preventDefault();
  var d=$('#r-data').value, out=$('#r-erro'), bt=$('#f-receber button[type=submit]'), hoje=fichaAtual.hoje||HOJE;
  if(!d){out.innerHTML='<div class="erro">Informe a data em que o pedido chegou.</div>';return}
  if(d>hoje){out.innerHTML='<div class="erro">A data não pode ser no futuro.</div>';return}
  bt.disabled=true; bt.textContent='Gravando…';
  try{var r=await api('confirmar_recebimento',{pedido_id:fichaAtual.recebeId||fichaAtual.pedido.id,data:d,obs:$('#r-obs').value});avisar(r.mensagem||'Recebimento confirmado.');aposGravar()}
  catch(x){bt.disabled=false;bt.textContent='Confirmar recebimento';if($('#r-erro'))$('#r-erro').innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}

/* ---------- janelas (ficam na própria página, que rola inteira) ---------- */
var dlgFoco=null;
function abrirDlg(titulo,corpo){
  var d=$('#dlg'); if(!d.classList.contains('on')) dlgFoco=document.activeElement;
  d.innerHTML='<div class="dlg"><div class="dlg-cab"><h2 id="dlg-titulo">'+esc(titulo)+'</h2><button type="button" class="fechar" id="dlg-fechar" aria-label="Fechar">×</button></div>'+corpo+'</div>';
  d.style.top=(window.scrollY+72)+'px';
  d.classList.add('on'); $('#dlg-fundo').classList.add('on');
  var f=$('.dlg input:not([type=checkbox]),.dlg textarea,.dlg button.botao',d); (f||$('#dlg-fechar')).focus({preventScroll:true});
}
function fecharDlg(){var d=$('#dlg');if(!d.classList.contains('on'))return;d.classList.remove('on');$('#dlg-fundo').classList.remove('on');d.innerHTML='';if(dlgFoco&&dlgFoco.focus&&document.contains(dlgFoco))dlgFoco.focus({preventScroll:true})}
function ajustaTextos(){document.querySelectorAll('.txt-cob').forEach(function(t){t.style.height='auto';t.style.height=(t.scrollHeight+4)+'px'})}

/* ---------- situação do pagamento do pedido ---------- */
var sitPagAtual='';
function abrirSitPag(sit){
  var p=fichaAtual.pedido, just=sit==='pago'||sit==='pendente', nome={solicitado:'Pagamento solicitado ao financeiro',link_enviado:'Link de pagamento enviado',pago:'Pedido pago',pendente:'Voltar o pagamento para pendente'}[sit];
  sitPagAtual=sit;
  abrirDlg(nome+' — '+p.num,'<form id="f-sitpag"><div class="dlg-corpo">'+
    (sit!=='pendente'&&sit!=='link_enviado'?campoD(sit==='pago'?'Data do pagamento':'Data da solicitação',inData('sp-data',fichaAtual.hoje||HOJE,fichaAtual.hoje||HOJE)):'')+
    (sit==='pago'?'<p class="nota">A planilha do laboratório e a Omie marcam pago sozinhas; use quando o pagamento não aparecer por lá.</p>':'')+
    campoD('Justificativa','<textarea class="ent txt-cob" id="sp-just" maxlength="500" rows="2"></textarea>',just?'obrigatória':'opcional')+
    rodapeDlg('Confirmar'));
}
function enviarSitPag(e){e.preventDefault();var d=$('#sp-data');
  gravarDlg('f-sitpag','situacao_pagamento',{pedido_id:fichaAtual.pedido.id,situacao:sitPagAtual,data:d?d.value:'',justificativa:$('#sp-just').value},'Situação do pagamento atualizada.')}
/* ---------- NF do pedido (campo "NF" do antigo): ligar ou desligar pelo número ---------- */
function abrirNfPedido(acao,num){
  var p=fichaAtual.pedido, lig=acao==='ligar';
  abrirDlg((lig?'Ligar nota fiscal ao pedido ':'Desligar a NF '+num+' do pedido ')+p.num,'<form id="f-nfped"><div class="dlg-corpo">'+
    (lig?'<p class="nota">Use quando a nota não chegou pela Omie ou ficou ligada ao pedido errado. Uma mesma NF pode valer para vários pedidos.</p>'+campoD('Ler a nota de um PDF (opcional: só lê, não anexa)','<input class="ent" type="file" id="nf-arq" accept=".pdf,application/pdf">')+campoD('Número da NF','<input class="ent" id="nf-num" inputmode="numeric" maxlength="12" autocomplete="off">')
        :'<p class="nota">A nota continua no sistema; só deixa de valer para este pedido. A conferência pedido × NF é refeita.</p>')+
    campoD('Justificativa','<textarea class="ent txt-cob" id="nf-just" maxlength="500" rows="2"></textarea>','obrigatória')+
    rodapeDlg(lig?'Ligar NF':'Desligar NF'));
  nfPedidoAtual={acao:acao,num:num};
}
var nfPedidoAtual=null;
function enviarNfPedido(e){e.preventDefault();var x=nfPedidoAtual,lig=x.acao==='ligar';
  gravarDlg('f-nfped','nf_pedido',{pedido_id:fichaAtual.pedido.id,acao:x.acao,numero:lig?$('#nf-num').value:x.num,justificativa:$('#nf-just').value},lig?'NF ligada.':'NF desligada.')}
/* ---------- rastreio da Quality: relatório do robô diário e "rastreio completo" ---------- */
function dataHora(t){if(!t)return '—';var d=new Date(t);return isNaN(d)?esc(t):d.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(', ',' ')}
function blocoRastreio(nome,x){
  if(!x) return '<h3>'+esc(nome)+'</h3><p class="fraco">Ainda não rodou.</p>';
  var st={ok:'concluído',parcial:'concluído com erros',erro:'falhou',rodando:'rodando'}[x.status]||x.status;
  var h='<h3>'+esc(nome)+'</h3><p>'+dataHora(x.inicio)+' · '+esc(x.fim?st:'rodando')+' · '+plural(x.lidos||0,'pedido consultado','pedidos consultados')+' · '+plural(x.aplicados||0,'alteração','alterações')+'</p>';
  var li=function(t,l){return l&&l.length?'<p class="fraco">'+esc(t)+'</p><ul class="lista-rel">'+l.map(function(m){return '<li>'+esc(recebido(limpaTxt(m)))+'</li>'}).join('')+'</ul>':''};
  return h+li('Avisos',x.alertas)+li('Alterações gravadas',x.mudancas)+li('Erros',x.erros);
}
async function abrirRastreio(){
  abrirDlg('Rastreio da Quality','<div class="dlg-corpo"><p class="fraco">Carregando…</p></div>');
  try{
    var d=await api('rastreio_relatorio');
    abrirDlg('Rastreio da Quality','<div class="dlg-corpo"><p class="nota">O robô diário consulta os pedidos do Centro Paulista ainda não recebidos. O rastreio completo reconsulta todos os pedidos com NF, inclusive os recebidos, e não apaga datas já lançadas; se faltar algum, rode de novo que ele continua de onde parou.</p>'+
      blocoRastreio('Robô diário',d.diario)+blocoRastreio('Rastreio completo',d.completo)+'<div id="dlg-erro"></div></div>'+
      '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button><button type="button" class="botao" id="rastreio-rodar">Rodar rastreio completo</button></div>');
  }catch(x){abrirDlg('Rastreio da Quality','<div class="dlg-corpo"><div class="erro">'+esc(x.message)+'</div></div>')}
}
/* Portal Omie: sincronização feita pelo servidor 3x/dia (função omie); aqui só a situação de cada conta e o "Sincronizar agora" */
var omieSt=null, API_OMIE=SUPA_URL+'/functions/v1/omie';
// situação das contas da Omie: buscada junto com a lista (carregarPedidos), para o botão já aparecer com a etiqueta certa
function buscaOmie(){
  if(omieSt&&Date.now()-omieSt.t<=300000) return omieSt.p||Promise.resolve();
  omieSt={t:Date.now(),d:null}; var st=omieSt;
  st.p=api('omie_status',{},API_OMIE).then(function(d){st.d=d}).catch(function(){});
  return st.p;
}
function rotOmie(){
  var d=omieSt&&omieSt.d; if(!d||!d.problema) return 'Portal Omie';
  var login=d.contas.some(function(c){return c.precisa_login});
  return 'Portal Omie <span class="selo '+(login||d.contas.some(function(c){return c.status==='erro'})?'d':'a')+'">'+(login?'precisa de login':'ver avisos')+'</span>';
}
async function marcaOmie(){
  var b=$('#omie-rel'); if(!b) return;
  await buscaOmie();
  b=$('#omie-rel'); if(!b||!omieSt||!omieSt.d) return;
  var h=rotOmie(); if(b.innerHTML!==h) b.innerHTML=h;
}
function blocoOmie(c){
  var st={ok:['s','Sincronizado'],parcial:['a','Sincronizado com avisos'],'precisa de login':['d','Precisa de novo login'],erro:['d','Falhou']}[c.status]||['n',c.status||'Ainda não rodou'];
  if(c.precisa_login&&st[0]!=='d') st=['d','Precisa de novo login'];
  var n=function(v,s,p){return v==null?'':plural(v,s,p)};
  var li=function(t,l,cls){return l&&l.length?'<p class="fraco">'+esc(t)+' ('+l.length+')</p><ul class="lista-rel'+(cls?' '+cls:'')+'">'+l.map(function(m){return '<li>'+esc(limpaTxt(m))+'</li>'}).join('')+'</ul>':''};
  var h='<h3>'+esc(c.conta)+' <span class="selo '+st[0]+'">'+esc(st[1])+'</span></h3>'+
    '<p>Última rodada: '+dataHora(c.rodou_em)+(c.segundos!=null?' ('+c.segundos+' s)':'')+' · acesso válido até '+dataHora(c.acesso_ate)+'</p>'+
    '<p>'+[n(c.lidos,'nota lida','notas lidas'),n(c.baixas,'baixa nova','baixas novas'),n(c.parcelas_novas,'parcela nova','parcelas novas'),n(c.cobrancas,'cobrança manual','cobranças manuais'),n(c.cob_abertas,'parcela de cobrança em aberto','parcelas de cobrança em aberto'),n(c.abertas,'documento aberto','documentos abertos'),n(c.arquivos,'arquivo anexado','arquivos anexados')].filter(Boolean).join(' · ')+(c.pendentes?' · '+plural(c.pendentes,'nota fica','notas ficam')+' para a próxima rodada':'')+'</p>';
  if(c.precisa_login) h+='<div class="erro">'+(c.tem_sessao?'O acesso desta conta venceu ou foi recusado pelo portal.':'O sistema ainda não recebeu a sessão desta conta.')+' Entre no Portal Omie com esta conta no navegador do computador e rode a tarefa "Sincronizar Portal Omie – sistema novo" (ela envia a sessão).</div>';
  if(c.erro&&!c.precisa_login) h+='<p class="fraco">'+esc(c.erro)+'</p>';
  return h+li('Conferir com o financeiro',c.conferir)+li('Cobranças manuais sem pedido no sistema',c.cob_sem_pedido)+li('Parcelas de cobrança manual vencidas e em aberto',c.cob_vencidas)+li('Notas marcadas como renegociadas',c.renegociadas)+li('Notas sem pedido no sistema',c.sem_pedido)+li('Erros',c.erros)+li('Avisos',c.avisos)+li('Arquivos anexados',c.anexados)+li('Parcelas novas',c.novas)+li('Notas ligadas a pedido',c.ligadas)+li('Pedidos criados pela NF',c.criados)+li('NFs canceladas',c.canceladas);
}
async function abrirOmie(){
  abrirDlg('Portal Omie','<div class="dlg-corpo"><p class="fraco">Carregando…</p></div>');
  try{
    var d=await api('omie_status',{},API_OMIE); omieSt={t:Date.now(),d:d}; marcaOmie();
    abrirDlg('Portal Omie','<div class="dlg-corpo"><p class="nota">O servidor sincroniza sozinho o Portal Omie do Centro Paulista, '+esc(d.agenda)+': renova o acesso, lê as notas, grava parcelas, baixas e as cobranças manuais (renegociações) e anexa ao pedido o XML, a DANFE e os boletos em aberto. Nada é apagado.</p>'+
      (d.contas.length?d.contas.map(blocoOmie).join(''):'<p class="fraco">Nenhuma conta conectada.</p>')+'<div id="dlg-erro"></div></div>'+
      '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button>'+(temPerm('robos')&&!VC?'<button type="button" class="botao" id="omie-rodar">Sincronizar agora</button>':'')+'</div>');
  }catch(x){abrirDlg('Portal Omie','<div class="dlg-corpo"><div class="erro">'+esc(x.message)+'</div></div>')}
}
async function rodarOmie(b){
  b.disabled=true;b.textContent='Sincronizando…';
  try{
    var antes=JSON.stringify((omieSt&&omieSt.d.contas||[]).map(function(c){return c.rodou_em}));
    var r=await api('omie_rodar',{},API_OMIE); avisar(r.mensagem);
    for(var i=0;i<40;i++){
      await new Promise(function(ok){setTimeout(ok,4000)});
      var d=await api('omie_status',{},API_OMIE), agora=JSON.stringify(d.contas.map(function(c){return c.rodou_em}));
      var todas=d.contas.every(function(c,k){return c.rodou_em!==JSON.parse(antes)[k]});
      if(agora!==antes&&todas){ omieSt={t:Date.now(),d:d}; if(!$('#omie-rodar')) return; abrirOmie(); if(estado.tela==='pedidos'){cache.pedidos=null;carregarPedidos()} return }
    }
    b.disabled=false;b.textContent='Sincronizar agora';erroDlg({message:'A sincronização ainda não terminou. Feche e abra de novo daqui a pouco para ver o resultado.'});
  }catch(x){b.disabled=false;b.textContent='Sincronizar agora';erroDlg(x)}
}
function blocoPlanilha(x){
  if(!x) return '<p class="fraco">Ainda não foi lida.</p>';
  var st={ok:'concluída',parcial:'concluída com erros',erro:'falhou',rodando:'rodando'}[x.status]||x.status;
  var h='<p>'+dataHora(x.inicio)+' · '+esc(x.fim?st:'lendo agora…')+' · '+plural(x.lidos||0,'linha lida','linhas lidas')+' · '+plural(x.aplicados||0,'alteração','alterações')+'</p>';
  var li=function(t,l){return l&&l.length?'<p class="fraco">'+esc(t)+'</p><ul class="lista-rel">'+l.map(function(m){return '<li>'+esc(limpaTxt(m))+'</li>'}).join('')+'</ul>':''};
  return h+li('Avisos',x.alertas)+li('Alterações gravadas',x.mudancas)+li('Erros',x.erros);
}
async function abrirPlanilha(esperaDesde){
  abrirDlg('Planilha do laboratório','<div class="dlg-corpo"><p class="fraco">Carregando…</p></div>');
  try{
    var d=await api('rastreio_relatorio');
    abrirDlg('Planilha do laboratório','<div class="dlg-corpo"><p class="nota">O sistema lê sozinho a planilha do Centro Paulista (“Dr Hair - controle Edu”) todo dia às 07:00: etapa e previsão do laboratório, saída, notas fiscais e a baixa de pagamento da 1ª parcela. Nenhuma data é inventada. Use o botão para ler agora.</p>'+
      '<h3>Última leitura</h3>'+blocoPlanilha(d.planilha)+
      '<p class="nota" style="margin-top:16px">(18/12/2026) Junto com a planilha, o sistema lê a pasta “Dr. Hair - Lançamentos” do laboratório no Drive: anexa o pedido de venda de cada pedido e compara itens, quantidades, preços, frete e total com o pedido (verificação 8 da Validação, na ficha). Nada é alterado no Drive nem no pedido.</p>'+
      blocoRastreio('Pedidos de venda (pasta do Drive)',d.pv).replace(/pedidos? consultados?/,function(t){return /s$/.test(t)?'arquivos na pasta':'arquivo na pasta'})+'<div id="dlg-erro"></div></div>'+
      '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button><button type="button" class="botao" id="planilha-rodar">Atualizar planilha agora</button></div>');
  }catch(x){abrirDlg('Planilha do laboratório','<div class="dlg-corpo"><div class="erro">'+esc(x.message)+'</div></div>')}
}
async function rodarPlanilha(b){
  b.disabled=true;b.textContent='Lendo a planilha…';
  var antes=null;
  try{
    var d0=await api('rastreio_relatorio'); antes=d0.planilha&&d0.planilha.inicio;
    var r=await api('planilha_rodar'); avisar(r.mensagem);
    // espera a leitura nova terminar (até ~90 s) e mostra o resultado
    for(var i=0;i<30;i++){
      await new Promise(function(ok){setTimeout(ok,3000)});
      var d=await api('rastreio_relatorio'), p=d.planilha;
      if(p&&p.inicio!==antes&&p.fim){ if(!$('#planilha-rodar')) return; abrirPlanilha(); if(estado.tela==='pedidos'){cache.pedidos=null;carregarPedidos()} return }
    }
    b.disabled=false;b.textContent='Atualizar planilha agora';erroDlg({message:'A leitura ainda não terminou. Feche e abra de novo daqui a pouco para ver o resultado.'});
  }catch(x){b.disabled=false;b.textContent='Atualizar planilha agora';erroDlg(x)}
}
/* "Rastrear agora" na ficha: consulta a Quality só deste pedido (todas as NFs) e grava como o robô */
function linhasRastreio(nfs){
  return '<div style="overflow-x:auto"><table class="ft"><thead><tr><th>NF</th><th>Situação</th><th>Saída</th><th>Entrega</th><th></th></tr></thead><tbody>'+nfs.map(function(n){
    return '<tr><td>'+esc(n.nf)+'</td><td>'+esc(limpaTxt(n.situacao||'—'))+'</td><td>'+(n.entrada?dt(n.entrada):'—')+'</td><td>'+(n.entrega?dt(n.entrega):'—')+'</td><td>'+(/^https:\/\//.test(n.link||'')?'<a href="'+esc(n.link)+'" target="_blank" rel="noopener">Abrir na Quality ↗</a>':'')+'</td></tr>'}).join('')+'</tbody></table></div>';
}
async function rastrearAgora(b){
  var p=fichaAtual.pedido; b.disabled=true; b.textContent='Consultando a Quality…';
  try{
    var r=await api('rastreio_pedido',{pedido_id:p.id},API_CON);
    abrirDlg('Rastreio — '+p.num,'<div class="dlg-corpo"><p>'+esc(r.mensagem)+'</p>'+(r.nfs&&r.nfs.length?linhasRastreio(r.nfs):'')+'<p class="nota">Consulta feita agora na Quality. A saída e a entrega só são lançadas no pedido quando ainda estavam em branco.</p></div>'+
      '<div class="dlg-pe"><button type="button" class="botao" id="dlg-cancela">Fechar</button></div>');
    aposGravar();
  }catch(x){b.disabled=false;b.textContent='Rastrear agora';avisar(x.message)}
}
async function abrirLinksQuality(b){
  var p=fichaAtual.pedido; b.disabled=true;
  try{
    var r=await api('rastreio_links',{pedido_id:p.id},API_CON); b.disabled=false;
    var l=(r.links||[]).filter(function(x){return /^https:\/\//.test(x.link||'')});
    abrirDlg('Abrir na Quality — '+p.num,'<div class="dlg-corpo">'+(l.length?'<p>Abre a página de rastreio da transportadora em outra aba.</p><p>'+l.map(function(x){return '<a class="btn" href="'+esc(x.link)+'" target="_blank" rel="noopener">NF '+esc(x.nf)+' ↗</a>'}).join(' ')+'</p>':'<p>Sem link: o pedido não tem NF do Centro Paulista ou a unidade está sem CNPJ cadastrado.</p>')+'</div>'+
      '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button></div>');
  }catch(x){b.disabled=false;avisar(x.message)}
}
async function rodarRastreioCompleto(b){
  b.disabled=true;b.textContent='Iniciando…';
  try{var r=await api('rastreio_completo');fecharDlg();avisar(r.mensagem)}
  catch(x){b.disabled=false;b.textContent='Rodar rastreio completo';erroDlg(x)}
}

/* ---------- edição ---------- */
function campoD(rot,html,dica){return '<label class="campo"><span>'+esc(rot)+(dica?' <small>('+esc(dica)+')</small>':'')+'</span>'+html+'</label>'}
function inData(id,v,max){return '<input class="ent" type="date" id="'+id+'" value="'+esc(v||'')+'"'+(max?' max="'+max+'"':'')+'>'}
function erroDlg(x){var e=$('#dlg-erro');if(e)e.innerHTML='<div class="erro">'+esc(x.message||x)+'</div>'}
function rodapeDlg(txt){return '<div id="dlg-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao">'+esc(txt)+'</button></div></form>'}
async function gravarDlg(form,acao,dados,okTxt){
  var bt=$('#'+form+' button[type=submit]'),t=bt.textContent;bt.disabled=true;bt.textContent='Gravando…';
  try{var r=await api(acao,dados);fecharDlg();avisar(r.mensagem||okTxt);aposGravar()}
  catch(x){bt.disabled=false;bt.textContent=t;erroDlg(x)}
}
// correção de pedido já enviado: justificativa obrigatória (vai para o registro de alterações)
function campoJust(){return campoD('Justificativa da correção','<textarea class="ent" id="e-just" maxlength="500" placeholder="Ex.: o laboratório informou o frete por e-mail em 20/11"></textarea>')}
// 26/12/2026: o script inline da janela de impressão é bloqueado pela CSP (script-src 'self'); quem abriu a janela chama a impressão por aqui
function imprimir(w){w.document.close();w.focus();w.print()}
// sem acesso à área de transferência: mostra o texto já selecionado para a pessoa copiar com Ctrl+C
function copiaManual(tx){
  abrirDlg('Copie a linha digitável','<div class="dlg-corpo"><input class="ent" id="copia-txt" readonly value="'+esc(tx)+'"></div><div class="dlg-pe"><button type="button" class="botao" id="dlg-cancela">Fechar</button></div>');
  var i=$('#copia-txt');if(i)i.select();
}
function justOk(){var j=($('#e-just')||{value:''}).value.trim();if(j.length<5){erroDlg('Escreva a justificativa da correção (pelo menos 5 letras).');return null}return j}
// 26/12/2026: janela única de justificativa e de confirmação (antes prompt()/confirm() do navegador, que podem ser suprimidos e não deixam registro claro)
// aoConfirmar(justificativa, form) devolve uma promessa; extra = campos a mais no formulário
var dlgAcao=null;
function pedeJust(titulo,aviso,extra,rotulo,aoConfirmar){
  dlgAcao=aoConfirmar;
  abrirDlg(titulo,'<form id="f-just" novalidate><div class="dlg-corpo">'+(aviso?'<p class="fraco" style="margin:0 0 10px">'+aviso+'</p>':'')+(extra||'')+
    campoD('Justificativa','<textarea class="ent" id="just-txt" maxlength="500" placeholder="Por que você está fazendo esta mudança?"></textarea>')+'<div id="dlg-erro"></div></div>'+
    '<div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao">'+esc(rotulo)+'</button></div></form>');
}
function enviaJust(e){
  e.preventDefault();
  var j=$('#just-txt').value.trim(); if(j.length<5) return erroDlg('Escreva a justificativa (pelo menos 5 letras).');
  var bt=$('#f-just button[type=submit]'),t=bt.textContent; bt.disabled=true; bt.textContent='Gravando…';
  Promise.resolve(dlgAcao(j,$('#f-just'))).catch(function(x){bt.disabled=false;bt.textContent=t;erroDlg(x)});
}
// texto em texto puro (é escapado aqui); aoConfirmar() roda depois que a janela fecha
function confirma(titulo,texto,rotulo,aoConfirmar){
  dlgAcao=aoConfirmar;
  abrirDlg(titulo,'<div class="dlg-corpo"><p style="margin:0">'+esc(texto)+'</p></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="button" class="botao" id="dlg-confirma">'+esc(rotulo)+'</button></div>');
}
var MESES_R=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
// receita ligada ao pedido: a do mês abre a receita do mês; a individual (por paciente) abre a receita REC-xxxx com os pacientes
function recLigada(r,curto){
  if(r.tipo==='paciente'){var n=r.pacientes?r.pacientes.length:0, rot='Individual'+(n?', '+plural(n,'paciente','pacientes'):'');
    return r.sol_id?'<button type="button" class="link" data-ir-rec="'+esc(r.sol_id)+'">'+esc(rot+' ('+('REC-'+String(r.sol_num).padStart(4,'0'))+')')+'</button>':esc(rot)}
  return '<button type="button" class="link" data-rec="'+esc(r.id)+'">'+(curto?'receita do mês ':'')+esc(nomeMesR(r.mes))+'</button>'}
function nomeMesR(m){var x=String(m||'').split('-');return x.length<2?m:MESES_R[+x[1]-1]+'/'+x[0]}
function abrirEditarPedido(){
  var d=fichaAtual,p=d.pedido,h=d.hoje||HOJE;
  var html='<form id="f-edped" novalidate><div class="dlg-corpo"><p class="fraco" style="margin:0 0 10px">Tudo o que for alterado fica no registro de alterações, com seu e-mail.</p>'+
   '<div class="duas">'+campoD('Nº do laboratório','<input class="ent" id="e-numlab" maxlength="40" value="'+esc(p.numLab||'')+'">')+
   campoD('Unidade','<select class="ent" id="e-un">'+d.unidades.map(function(u){return '<option value="'+esc(u.id)+'"'+(u.id===p.unidade_id?' selected':'')+'>'+esc(u.nome)+'</option>'}).join('')+'</select>')+'</div>'+
   '<div class="duas">'+campoD('Enviado ao laboratório',inData('e-env',p.env,h))+campoD('Confirmado pelo laboratório',inData('e-conf',p.conf,h),'opcional')+'</div>'+
   '<div class="duas">'+campoD('Prazo de entrega ao cliente',inData('e-prev',p.prev),'opcional')+campoD('Saiu do laboratório',inData('e-exp',p.exp,h),'opcional')+'</div>'+
   '<div class="duas">'+campoD('Recebido na unidade',inData('e-rec',p.rec,h),'opcional')+campoD('Rastreio','<input class="ent" id="e-rast" maxlength="80" value="'+esc(p.rast||'')+'">','opcional')+'</div>'+
   '<div class="duas">'+campoD('Frete (R$)','<input class="ent num" id="e-frete" inputmode="decimal"'+(p.frete==null?' disabled value=""':' value="'+esc(valBR(p.frete||0))+'"')+'>')+'<span></span></div>'+
   campoD('Observação','<textarea class="ent" id="e-obs" maxlength="1000">'+esc(p.obs||'')+'</textarea>','opcional')+campoJust()+rodapeDlg('Salvar alterações');
  abrirDlg('Editar dados do pedido '+p.num,html);
}
function enviarEditarPedido(e){
  e.preventDefault();
  var semFr=fichaAtual.pedido.frete==null,fr=semFr?null:numBR($('#e-frete').value);if(!semFr&&isNaN(fr)){erroDlg('Frete inválido.');return}
  var j=justOk();if(j===null)return;
  var dd={pedido_id:fichaAtual.pedido.id,justificativa:j,dados:{num_lab:$('#e-numlab').value,unidade_id:$('#e-un').value,enviado_em:$('#e-env').value,confirmado_lab_em:$('#e-conf').value,previsao_envio:$('#e-prev').value,expedido_em:$('#e-exp').value,recebido_em:$('#e-rec').value,rastreio:$('#e-rast').value,frete:fr,obs:$('#e-obs').value}};if(semFr)delete dd.dados.frete;
  gravarDlg('f-edped','editar_pedido',dd,'Pedido atualizado.');
}
var cancAlvo=null;
function abrirCancelar(tipo,id,titulo,aviso){
  cancAlvo={tipo:tipo,id:id};
  abrirDlg(titulo,'<form id="f-canc" novalidate><div class="dlg-corpo"><p style="margin:0 0 10px">'+esc(aviso)+'</p>'+campoD('Motivo','<textarea class="ent" id="c-mot" maxlength="500" placeholder="'+(tipo==='desfazer'?'Ex.: baixa registrada na parcela errada; comprovante de outro pagamento':tipo==='reabrir'?'Ex.: cancelado por engano; o laboratório confirmou que segue':'Ex.: pedido duplicado; o laboratório cancelou por e-mail em 22/07')+'"></textarea>')+rodapeDlg(tipo==='excluir'?'Confirmar exclusão':tipo==='desfazer'?'Desfazer a baixa':tipo==='reabrir'?'Reabrir pedido':'Confirmar cancelamento'));
}
function enviarCancelar(e){
  e.preventDefault();var m=$('#c-mot').value.trim();if(m.length<5){erroDlg('Escreva o motivo (pelo menos 5 letras).');return}
  if(cancAlvo.tipo==='excluir'){var bx=$('#f-canc button[type=submit]');bx.disabled=true;
    api('excluir_pedido',{pedido_id:cancAlvo.id,motivo:m}).then(function(r){fecharDlg();avisar(r.mensagem);cache.pedidos=null;cache.inicio=null;cache.pag=null;ir('pedidos',true)}).catch(function(x){bx.disabled=false;erroDlg(x)});return}
  if(cancAlvo.tipo==='reabrir'){gravarDlg('f-canc','reabrir_pedido',{pedido_id:cancAlvo.id,motivo:m},'Pedido reaberto.');return}
  if(cancAlvo.tipo==='desfazer'){gravarDlg('f-canc','desfazer_baixa',{parcela_id:cancAlvo.id,motivo:m},'Baixa desfeita.');return}
  if(cancAlvo.tipo==='pedido')gravarDlg('f-canc','cancelar_pedido',{pedido_id:cancAlvo.id,motivo:m},'Pedido cancelado.');
  else gravarDlg('f-canc','cancelar_parcela',{parcela_id:cancAlvo.id,motivo:m},'Parcela cancelada.');
}
var parcAlvo=null;
function abrirParcela(id){
  var p=fichaAtual.pedido,h=fichaAtual.hoje||HOJE,x=id?p.parc.filter(function(y){return y.id===id})[0]:null;
  var ult=p.parc.filter(function(y){return y.sit!=='X'});
  parcAlvo=id||null;
  var de=x?x.de:(ult.length?ult[0].de:1), n=x?x.n:Math.min(de,ult.length+1);
  var html='<form id="f-parc" novalidate><div class="dlg-corpo">'+
   '<div class="duas">'+campoD('Parcela nº','<input class="ent num" id="p-n" inputmode="numeric" value="'+n+'">')+campoD('de (total de parcelas)','<input class="ent num" id="p-de" inputmode="numeric" value="'+de+'">')+'</div>'+
   '<div class="duas">'+campoD('Vencimento',inData('p-venc',x?x.venc:''))+campoD('Valor (R$)','<input class="ent num" id="p-valor" inputmode="decimal" value="'+(x?esc(valBR(x.valor)):'')+'">')+'</div>'+
   '<div class="duas">'+campoD('Forma','<select class="ent" id="p-forma">'+FORMAS_OK.map(function(f){return '<option value="'+f+'"'+(x&&x.forma===f||(!x&&f==='boleto')?' selected':'')+'>'+FORMA[f]+'</option>'}).join('')+'</select>')+'<span></span></div>'+
   '<div class="duas">'+campoD('Baixa na Omie',inData('p-omie',x?x.bOmie:'',h),'opcional; o robô da Omie preenche')+campoD('Baixa na planilha',inData('p-plan',x?x.bPlan:'',h),'opcional; só 1ª parcela')+'</div>'+
   campoJust()+rodapeDlg(x?'Salvar parcela':'Lançar parcela');
  abrirDlg(x?('Editar parcela '+x.n+'/'+x.de+' — '+p.num):('Lançar parcela — '+p.num),html);
}
function enviarParcela(e){
  e.preventDefault();
  var v=numBR($('#p-valor').value);if(isNaN(v)||v<=0){erroDlg('Informe o valor da parcela.');return}
  if(!$('#p-venc').value){erroDlg('Informe o vencimento.');return}
  var j=justOk();if(j===null)return;
  gravarDlg('f-parc','salvar_parcela',{pedido_id:fichaAtual.pedido.id,justificativa:j,parcela:{id:parcAlvo,pedido_id:fichaAtual.pedido.id,n:$('#p-n').value,de:$('#p-de').value,vencimento:$('#p-venc').value,valor:v,forma:$('#p-forma').value,baixa_omie_em:$('#p-omie').value,baixa_planilha_em:$('#p-plan').value}},'Parcela salva.');
}
var itensCat=null;
async function abrirItens(){
  var p=fichaAtual.pedido;
  // pedido por paciente: os itens são a soma dos pacientes, então a edição é sempre pelos pacientes (pedido do dono, 10/12/2026)
  if(p.receita&&p.receita.tipo==='paciente'&&(p.receita.pacientes||[]).length){if(podePacs(p))abrirPacs();else avisar('Os itens deste pedido são a soma dos pacientes. Só o Compras altera os pacientes.');return}
  abrirDlg('Itens do pedido '+p.num,'<div class="dlg-corpo"><p class="vazio">Carregando produtos e preços…</p></div>');
  try{itensCat=await api('produtos',{pedido_id:p.id})}catch(x){$('#dlg .dlg-corpo').innerHTML='<div class="erro">'+esc(x.message)+'</div>';return}
  var linhas=itensCat.itens.length?itensCat.itens:[{produto_id:'',qtd:'',preco:''}];
  var html='<form id="f-itens" novalidate><div class="dlg-corpo"><p class="fraco" style="margin:0 0 10px">O preço vem da tabela vigente em '+dt(itensCat.ref)+' (data do envio). Se o laboratório cobrou outro valor, altere o preço — a diferença aparece na conferência de cobrança.</p>'+
   '<table class="t itens-ed"><thead><tr><th>Produto</th><th class="r">Qtd</th><th class="r">Preço un.</th><th class="r">Total</th><th></th></tr></thead><tbody id="it-corpo">'+linhas.map(linhaItem).join('')+'</tbody>'+
   '<tfoot><tr><td><button type="button" class="link" id="it-mais">+ adicionar produto</button></td><td></td><td class="r">Produtos</td><td class="r" id="it-tot">—</td><td></td></tr></tfoot></table>'+campoJust()+rodapeDlg('Salvar itens');
  abrirDlg('Itens do pedido '+p.num,html);$('#dlg .dlg').classList.add('larga');
  totalItens();
}
function linhaItem(it){
  var ops='<option value="">— escolha —</option>'+itensCat.produtos.map(function(pr){return '<option value="'+esc(pr.id)+'" data-preco="'+(pr.preco==null?'':pr.preco)+'"'+(pr.id===it.produto_id?' selected':'')+'>'+esc(pr.descricao)+'</option>'}).join('');
  return '<tr class="it-l"><td><select class="ent it-prod">'+ops+'</select></td><td class="r"><input class="ent num it-qtd" inputmode="decimal" value="'+esc(it.qtd===''?'':String(it.qtd).replace('.',','))+'"></td>'+
    '<td class="r"><input class="ent num it-preco" inputmode="decimal" value="'+esc(it.preco===''||it.preco==null?'':valBR(it.preco))+'"></td><td class="r it-total">—</td><td><button type="button" class="link perigo it-rem" aria-label="Remover linha">×</button></td></tr>';
}
/* pacientes da receita individual (pedido do dono, 10/12/2026): corrigir erro ou troca de receita. Compras/Operações, com justificativa.
   Grava os pacientes, a soma da receita e os itens do pedido (soma dos pacientes; o item que continua mantém preço e lote). */
var edPac=null;
function podePacs(p){return !!(EU&&EU.pode_gravar&&(EU.permissoes||[]).indexOf('ped_atender')>=0&&p.sit!=='X')}
function pCurtoN(d){var k=d.indexOf(':');if(k<0)k=d.indexOf(' — ');return k>0?d.slice(0,k).trim():d}
async function abrirPacs(){
  var p=fichaAtual.pedido;
  abrirDlg('Pacientes do pedido '+p.num,'<div class="dlg-corpo"><p class="vazio">Carregando produtos…</p></div>');
  var cat;try{cat=await api('produtos',{pedido_id:p.id})}catch(x){$('#dlg .dlg-corpo').innerHTML='<div class="erro">'+esc(x.message)+'</div>';return}
  var cols=[];(p.receita.pacientes||[]).forEach(function(x){(x.itens||[]).forEach(function(i){if(cols.indexOf(i.id)<0)cols.push(i.id)})});
  edPac={prods:cat.produtos,cols:cols,just:'',pac:(p.receita.pacientes||[]).map(function(x){var q={};(x.itens||[]).forEach(function(i){q[i.id]=i.qtd});return {nome:x.nome,sessoes:x.sessoes,q:q}})};
  pintaPacs();
}
function nomeProd(id){var x=edPac.prods.filter(function(y){return y.id===id})[0];return x?x.descricao:''}
function lePacs(){
  if(!$('#pc-corpo'))return;
  document.querySelectorAll('#pc-corpo tr').forEach(function(tr,k){var x=edPac.pac[k];if(!x)return;x.nome=tr.querySelector('.pc-nome').value;x.sessoes=tr.querySelector('.pc-ses').value;
    tr.querySelectorAll('.pc-q').forEach(function(inp){x.q[inp.dataset.p]=inp.value})});
  var j=$('#e-just');if(j)edPac.just=j.value;
}
function pintaPacs(){
  var e=edPac, livres=e.prods.filter(function(x){return e.cols.indexOf(x.id)<0});
  var tot={};e.pac.forEach(function(x){e.cols.forEach(function(c){var v=parseInt(x.q[c],10);if(v>0)tot[c]=(tot[c]||0)+v})});
  var html='<form id="f-pacs" novalidate><div class="dlg-corpo"><p class="fraco" style="margin:0 0 10px">Quantidade = total do paciente para todas as sessões. Ao salvar, os itens do pedido passam a ser a soma dos pacientes. Se a receita foi trocada, anexe a nova receita assinada no quadro Receita da ficha.</p>'+
    '<div class="tabela sem-borda"><table class="t" data-funil="nao"><thead><tr><th style="min-width:200px">Paciente</th><th class="r">Sessões</th>'+e.cols.map(function(c){var d=nomeProd(c);return '<th class="r" style="white-space:normal" title="'+esc(d)+'">'+esc(pCurtoN(d))+'</th>'}).join('')+'<th></th></tr></thead><tbody id="pc-corpo">'+
    e.pac.map(function(x,k){return '<tr><td><input class="ent pc-nome" maxlength="120" value="'+esc(x.nome||'')+'" aria-label="Nome do paciente '+(k+1)+'"></td><td class="r"><input class="ent num pc-ses" inputmode="numeric" style="width:64px" value="'+esc(x.sessoes==null?'':String(x.sessoes))+'" aria-label="Sessões do paciente '+(k+1)+'"></td>'+
      e.cols.map(function(c){return '<td class="r"><input class="ent num pc-q" data-p="'+esc(c)+'" inputmode="numeric" style="width:72px" value="'+esc(x.q[c]==null?'':String(x.q[c]))+'" aria-label="'+esc(pCurtoN(nomeProd(c)))+' do paciente '+(k+1)+'"></td>'}).join('')+
      '<td class="r"><button type="button" class="link perigo" data-pc-tira="'+k+'">remover</button></td></tr>'}).join('')+'</tbody>'+
    '<tfoot><tr><td><button type="button" class="link" id="pc-mais">+ adicionar paciente</button></td><td class="r">Total</td>'+e.cols.map(function(c){return '<td class="r num pc-t" data-p="'+esc(c)+'">'+(tot[c]||0).toLocaleString('pt-BR')+'</td>'}).join('')+'<td></td></tr></tfoot></table></div>'+
    (livres.length?campoD('Incluir produto','<select class="ent" id="pc-prod"><option value="">— escolha —</option>'+livres.map(function(x){return '<option value="'+esc(x.id)+'">'+esc(x.descricao)+'</option>'}).join('')+'</select>'):'')+
    campoJust()+rodapeDlg('Salvar pacientes');
  abrirDlg('Pacientes do pedido '+fichaAtual.pedido.num,html);$('#dlg .dlg').classList.add('larga');
  if(e.just&&$('#e-just'))$('#e-just').value=e.just;
}
function totPacs(){var t={};document.querySelectorAll('#pc-corpo .pc-q').forEach(function(i){var v=parseInt(i.value,10);if(v>0)t[i.dataset.p]=(t[i.dataset.p]||0)+v});
  document.querySelectorAll('#f-pacs .pc-t').forEach(function(td){td.textContent=(t[td.dataset.p]||0).toLocaleString('pt-BR')})}
document.addEventListener('input',function(e){if(e.target.classList&&e.target.classList.contains('pc-q'))totPacs()});
function enviarPacs(ev){
  ev.preventDefault();lePacs();var e=edPac,erro='';
  var pac=e.pac.map(function(x,k){var it=e.cols.map(function(c){var v=x.q[c];return {id:c,por:v===''||v==null?0:Number(String(v).replace(/\./g,'').replace(',','.'))}}).filter(function(i){return i.por!==0});
    if(!String(x.nome||'').trim())erro=erro||('Paciente '+(k+1)+': digite o nome.');
    else if(!(parseInt(x.sessoes,10)>=1))erro=erro||('Paciente '+(k+1)+': informe as sessões.');
    else if(it.some(function(i){return !(i.por>0)||Math.floor(i.por)!==i.por}))erro=erro||('Paciente '+(k+1)+': as quantidades devem ser números inteiros.');
    else if(!it.length)erro=erro||('Paciente '+(k+1)+': informe a quantidade de pelo menos um produto.');
    return {nome:String(x.nome).trim(),sessoes:parseInt(x.sessoes,10),itens:it}});
  if(!pac.length)erro='Inclua pelo menos um paciente.';
  if(erro){erroDlg(erro);return}
  var j=justOk();if(j===null)return;
  var bt=$('#f-pacs button[type=submit]'),t=bt.textContent;bt.disabled=true;bt.textContent='Gravando…';
  api('pacientes',{pedido_id:fichaAtual.pedido.id,pacientes:pac,justificativa:j},REC_API).then(function(r){fecharDlg();avisar(r.mensagem);aposGravar()}).catch(function(x){bt.disabled=false;bt.textContent=t;erroDlg(x)});
}
function totalItens(){
  var t=0;document.querySelectorAll('#it-corpo .it-l').forEach(function(tr){var q=numBR(tr.querySelector('.it-qtd').value),pr=numBR(tr.querySelector('.it-preco').value),v=(isNaN(q)||isNaN(pr))?0:r2(q*pr);tr.querySelector('.it-total').textContent=v?R(v):'—';t+=v});
  var e=$('#it-tot');if(e)e.textContent=R(t);
}
function enviarItens(e){
  e.preventDefault();var itens=[],erro='';
  document.querySelectorAll('#it-corpo .it-l').forEach(function(tr,i){var pid=tr.querySelector('.it-prod').value,q=numBR(tr.querySelector('.it-qtd').value),pr=numBR(tr.querySelector('.it-preco').value);
    if(!pid&&!tr.querySelector('.it-qtd').value)return;
    if(!pid)erro=erro||('Linha '+(i+1)+': escolha o produto.');else if(isNaN(q)||q<=0)erro=erro||('Linha '+(i+1)+': quantidade inválida.');else if(isNaN(pr)||pr<0)erro=erro||('Linha '+(i+1)+': preço inválido.');
    itens.push({produto_id:pid,qtd:q,preco:pr})});
  if(erro){erroDlg(erro);return}
  var j=justOk();if(j===null)return;
  gravarDlg('f-itens','salvar_itens',{pedido_id:fichaAtual.pedido.id,itens:itens,justificativa:j},'Itens salvos.');
}

/* receita assinada e pedido de venda do laboratório: anexados pela ficha (ação anexar_documento) */
var anexoDoc=null;
function abrirAnexarDoc(tipo,parcId){
  var nome=tipo==='receita'?'receita assinada':tipo==='nota_fiscal'?'nota fiscal (PDF)':tipo==='boleto'?'boleto':'pedido de venda do laboratório';
  anexoDoc={tipo:tipo,repetidoOk:false};
  // 27/12/2026: boleto anexado à mão (Injemed), ligado à parcela dele
  var pcsB=tipo==='boleto'?fichaAtual.pedido.parc.filter(function(x){return x.sit!=='X'&&x.livre>0}):[];
  var escP=tipo!=='boleto'?'':pcsB.length?'<label class="campo"><span>Parcela deste boleto</span><select class="ent" id="d-parc">'+pcsB.map(function(x){return '<option value="'+esc(x.id)+'"'+(x.id===parcId?' selected':'')+'>'+x.n+'/'+x.de+' · vence '+dt(x.venc)+' · '+R(x.valor)+(x.boleto?' · já tem boleto':'')+'</option>'}).join('')+'</select></label>':
    '<p class="nota">Este pedido não tem parcela em aberto. O boleto fica guardado; depois use “Lançar parcela” para o vencimento e o valor entrarem em Pagamentos.</p>';
  abrirDlg('Anexar '+nome+' — '+fichaAtual.pedido.num,'<form id="f-doc" novalidate><div class="dlg-corpo">'+escP+
    '<p style="margin:0 0 10px;color:var(--muted)">O arquivo fica ligado a este pedido e aparece em Documentos. Para trocar um arquivo errado, anexe o certo e avise Operações.</p>'+
    (tipo==='nota_fiscal'?'<label class="campo"><span>Número da nota fiscal</span><input class="ent" id="d-nf" inputmode="numeric" maxlength="12" required></label><label class="campo"><span>Justificativa <small>(registrada no histórico)</small></span><textarea class="ent" id="d-just" maxlength="500" rows="2"></textarea></label>':'')+
    '<label class="campo"><span>Arquivo <small>(PDF, JPG ou PNG, até 10 MB)</small></span><input class="ent" type="file" id="d-arq" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required></label>'+
    '<div id="d-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao" id="d-enviar">Anexar</button></div></form>');
}
async function enviarDoc(e){
  if(e) e.preventDefault();
  var out=$('#d-erro'), bt=$('#d-enviar');
  var err=function(m){out.innerHTML='<div class="erro">'+esc(m)+'</div>'};
  var f=$('#d-arq').files[0];
  if(!f) return err('Escolha o arquivo.');
  if(f.size>MAX_ARQ) return err('O arquivo passa de 10 MB. Envie uma versão menor.');
  if(!/\.(pdf|jpe?g|png)$/i.test(f.name)) return err('Tipo de arquivo não aceito. Envie PDF, JPG ou PNG.');
  var nfN=$('#d-nf')?$('#d-nf').value.replace(/\D/g,''):'';
  if(anexoDoc.tipo==='nota_fiscal'&&nfN.length<3) return err('Informe o número da nota fiscal.');
  var dj=$('#d-just')?$('#d-just').value.trim():'';
  if(anexoDoc.tipo==='nota_fiscal'&&dj.length<5) return err('Escreva a justificativa (pelo menos 5 letras).');
  bt.disabled=true; bt.textContent='Enviando…'; out.innerHTML='';
  try{
    var b64=await lerArquivo(f);
    var r=await api('ped_anexar_documento',{pedido_id:fichaAtual.pedido.id,tipo:anexoDoc.tipo,nf_numero:nfN||undefined,parcela_id:$('#d-parc')?$('#d-parc').value:undefined,justificativa:dj||undefined,arquivo:{nome:f.name,tipo:f.type,base64:b64},confirmar_repetido:anexoDoc.repetidoOk},SOL_API);
    fecharDlg(); avisar(r.mensagem||'Documento anexado.'); aposGravar();
  }catch(x){
    bt.disabled=false; bt.textContent='Anexar';
    if(!$('#d-erro')) return;
    if(x.corpo&&x.corpo.codigo==='repetido'){
      $('#d-erro').innerHTML='<div class="alerta"><b>'+esc(x.message)+'</b><br>'+(x.corpo.repetidos||[]).map(function(r){return esc(r.nome)+' — enviado em '+dt(r.em)+(r.pedidos?' (pedido '+esc(r.pedidos)+')':'')}).join('<br>')+
        '<div class="acoes-f"><button type="button" class="botao mini" id="d-mesmo">É o documento certo — anexar mesmo assim</button></div></div>';
    } else err(x.message);
  }
}
/* anexar comprovante: lista = parcelas que podem entrar; marcadas = já escolhidas */
var anexo=null;
function abrirAnexar(lista,marcadas,contexto){
  anexo={lista:lista,contexto:contexto,repetidoOk:false};
  var hoje=(fichaAtual&&fichaAtual.hoje)||(cache.pag&&cache.pag.hoje)||HOJE;
  var formas=lista.filter(function(x){return marcadas.indexOf(x.id)>=0}).map(function(x){return x.forma});
  var forma=formas[0]&&FORMAS_OK.indexOf(formas[0])>=0?formas[0]:'pix';
  var h='<form id="f-anexo" novalidate><div class="dlg-corpo">'+
    '<p style="margin:0 0 10px;color:var(--muted)">'+esc(contexto)+' Cada comprovante vale para uma unidade (CNPJ). O valor é distribuído nas parcelas marcadas, da que vence primeiro para a última.</p>'+
    '<div class="campo"><span>Parcelas pagas com este comprovante</span></div><div class="escolha">'+
    lista.map(function(x){return '<label><input type="checkbox" data-anx="'+esc(x.id)+'"'+(marcadas.indexOf(x.id)>=0?' checked':'')+'><span>'+esc(x.num)+' · parcela '+x.n+'/'+x.de+' · <small>'+esc(x.un)+' · vence '+dt(x.venc)+(x.livre<x.valor?' · já pago '+R(x.valor-x.livre):'')+'</small></span><span class="v">'+R(x.livre)+'</span></label>'}).join('')+'</div>'+
    '<div class="duas"><label class="campo"><span>Valor pago (R$)</span><input class="ent num" id="a-valor" inputmode="decimal" autocomplete="off" required></label>'+
    '<label class="campo"><span>Data do pagamento</span><input class="ent" type="date" id="a-data" value="'+hoje+'" max="'+hoje+'" required></label></div>'+
    '<div class="duas"><label class="campo"><span>Forma</span><select class="ent" id="a-forma">'+FORMAS_OK.map(function(f){return '<option value="'+f+'"'+(f===forma?' selected':'')+'>'+FORMA[f]+'</option>'}).join('')+'</select></label>'+
    '<label class="campo"><span>Arquivo do comprovante <small>(PDF, JPG, PNG ou XML, até 10 MB)</small></span><input class="ent" type="file" id="a-arq" accept=".pdf,.jpg,.jpeg,.png,.xml,application/pdf,image/jpeg,image/png,application/xml,text/xml" required></label></div>'+
    '<label class="campo"><span>Observação <small>(opcional)</small></span><textarea class="ent" id="a-obs" maxlength="500"></textarea></label>'+
    '<div id="a-erro"></div></div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Cancelar</button><button type="submit" class="botao" id="a-enviar">Registrar pagamento</button></div></form>';
  abrirDlg('Anexar comprovante de pagamento',h);
  atualizaValorAnexo(true);
}
var FORMAS_OK=['pix','boleto','cartao','outro'];
function marcadasAnexo(){return anexo.lista.filter(function(x){var c=$('[data-anx="'+x.id+'"]');return c&&c.checked})}
function atualizaValorAnexo(){var l=marcadasAnexo();var v=$('#a-valor');if(v)v.value=l.length?valBR(r2(l.reduce(function(t,x){return t+x.livre},0))):''}
function lerArquivo(f){return new Promise(function(ok,nok){var r=new FileReader();r.onload=function(){ok(String(r.result).replace(/^data:[^,]*,/,''))};r.onerror=function(){nok(new Error('Não foi possível ler o arquivo.'))};r.readAsDataURL(f)})}
async function enviarAnexo(e){
  if(e) e.preventDefault();
  var out=$('#a-erro'), bt=$('#a-enviar');
  var err=function(m){out.innerHTML='<div class="erro">'+esc(m)+'</div>'};
  var l=marcadasAnexo();
  if(!l.length) return err('Marque ao menos uma parcela.');
  if(new Set(l.map(function(x){return x.unidade_id})).size>1) return err('As parcelas marcadas são de unidades diferentes. Use um comprovante por unidade.');
  var livre=r2(l.reduce(function(t,x){return t+x.livre},0)), v=r2(numBR($('#a-valor').value));
  if(!(v>0)) return err('Informe o valor pago.');
  // regra do dono R83: pagou a mais = parcela quitada e a diferença vira crédito para a próxima parcela do laboratório (pede confirmação)
  if(v>livre+0.005&&bt.dataset.credito!==String(v)){bt.dataset.credito=String(v);return err('O valor ('+R(v)+') passa em '+R(r2(v-livre))+' do que falta pagar nas parcelas marcadas ('+R(livre)+'). A diferença fica como crédito para a próxima parcela deste laboratório nesta unidade. Para confirmar, clique de novo em enviar.')}
  var data=$('#a-data').value, hoje=$('#a-data').max;
  if(!data) return err('Informe a data do pagamento.');
  if(data>hoje) return err('A data do pagamento não pode ser no futuro.');
  var f=$('#a-arq').files[0];
  if(!f) return err('Escolha o arquivo do comprovante.');
  if(f.size>MAX_ARQ) return err('O arquivo passa de 10 MB. Envie uma versão menor.');
  if(!/\.(pdf|jpe?g|png|xml)$/i.test(f.name)) return err('Tipo de arquivo não aceito. Envie PDF, JPG, PNG ou XML.');
  bt.disabled=true; bt.textContent='Enviando…'; out.innerHTML='';
  try{
    var b64=await lerArquivo(f);
    var r=await api('anexar_comprovante',{parcela_ids:l.map(function(x){return x.id}),valor:v,pago_em:data,forma:$('#a-forma').value,obs:$('#a-obs').value,
      arquivo:{nome:f.name,tipo:f.type,base64:b64},confirmar_repetido:anexo.repetidoOk});
    fecharDlg(); avisar(r.mensagem||'Comprovante registrado.'); aposGravar();
  }catch(x){
    bt.disabled=false; bt.textContent='Registrar pagamento';
    if(!$('#a-erro')) return;
    if(x.corpo&&x.corpo.codigo==='repetido'){
      $('#a-erro').innerHTML='<div class="alerta"><b>'+esc(x.message)+'</b><br>'+(x.corpo.repetidos||[]).map(function(r){return esc(r.nome)+' — enviado em '+dt(r.em)+(r.pedidos?' (pedido '+esc(r.pedidos)+')':'')}).join('<br>')+
        '<div class="acoes-f"><button type="button" class="botao mini" id="a-mesmo">É outro pagamento — enviar mesmo assim</button></div></div>';
    } else err(x.message);
  }
}

/* cobrança de baixa */
async function abrirCobranca(dados){
  abrirDlg('Cobrança de baixa ao laboratório','<div class="dlg-corpo"><p class="vazio">Montando a mensagem…</p></div>');
  try{
    var r=await api('cobranca_baixa',dados);
    if(!$('#dlg').classList.contains('on')) return;
    var h='<div class="dlg-corpo">';
    if(!r.textos.length) h+='<p>'+esc(r.mensagem||'Nada a cobrar.')+'</p>';
    else h+='<p style="margin:0 0 12px;color:var(--muted)">Confira, copie e envie ao laboratório pelo canal de costume (e-mail ou WhatsApp). <b>O sistema não envia nada sozinho.</b></p>'+
      r.textos.map(function(t,i){return '<h3>'+esc(t.lab)+' · '+plural(t.qtd,'parcela','parcelas')+' · '+R(t.total)+'</h3><textarea class="txt-cob" id="cob-'+i+'" readonly>'+esc(t.texto)+'</textarea><div class="acoes-f" style="margin:0 0 16px"><button type="button" class="botao mini" data-copiar="cob-'+i+'">Copiar mensagem</button></div>'}).join('');
    h+='</div><div class="dlg-pe"><button type="button" class="botao sec" id="dlg-cancela">Fechar</button></div>';
    $('#dlg .dlg').innerHTML=$('#dlg .dlg-cab').outerHTML+h; ajustaTextos();
  }catch(x){if($('#dlg .dlg-corpo'))$('#dlg .dlg-corpo').innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}
async function copiar(id,bt){
  var t=$('#'+id); var ok=false;
  try{await navigator.clipboard.writeText(t.value);ok=true}catch(e){try{t.focus();t.select();ok=document.execCommand('copy')}catch(e2){}}
  bt.textContent=ok?'Copiado':'Selecione o texto e copie (Ctrl+C)'; setTimeout(function(){bt.textContent='Copiar mensagem'},2500);
}
// ver o arquivo na própria tela, sem baixar; baixar só pelo botão (pedido do dono, 05/12/2026)
async function abrirArquivo(id,busca){
  var v=document.createElement('dialog'); v.className='visor';
  v.innerHTML='<div class="visor-cab"><b class="visor-nome">Abrindo o arquivo…</b><span class="bts"><a class="btn pri visor-baixar" hidden>Baixar</a><button type="button" class="btn visor-fechar">Fechar</button></span></div><div class="visor-corpo"><p class="vazio">Carregando…</p></div>';
  var end='';
  v.querySelector('.visor-fechar').onclick=function(){v.close()};
  v.addEventListener('close',function(){if(end)URL.revokeObjectURL(end);v.remove()});
  document.body.appendChild(v); v.showModal();
  try{
    var r=await (busca?busca(id):api('abrir_arquivo',{arquivo_id:id}));
    var nome=new URL(r.url).searchParams.get('download')||'arquivo';
    var resp=await fetch(r.url); if(!resp.ok) throw new Error('Não consegui ler o arquivo.');
    var b=await resp.blob(); if(!v.isConnected) return;
    var ext=(nome.split('.').pop()||'').toLowerCase();
    var tipo=ext==='pdf'?'application/pdf':(ext==='png'?'image/png':(ext==='jpg'||ext==='jpeg'?'image/jpeg':b.type));
    end=URL.createObjectURL(new Blob([b],{type:tipo}));
    v.querySelector('.visor-nome').textContent=nome;
    var bx=v.querySelector('.visor-baixar'); bx.href=end; bx.setAttribute('download',nome); bx.hidden=false;
    var corpo=v.querySelector('.visor-corpo'); corpo.innerHTML='';
    var el;
    if(tipo==='application/pdf'){el=document.createElement('iframe');el.title=nome;el.src=end}
    else if(/^image\//.test(tipo)){el=document.createElement('img');el.alt=nome;el.src=end}
    else if(ext==='xml'||/^text\/|xml/.test(tipo)){el=document.createElement('pre');el.textContent=(await b.text()).replace(/></g,'>\n<')}
    else {el=document.createElement('p');el.className='vazio';el.textContent='Este tipo de arquivo não abre na tela. Use o botão Baixar.'}
    corpo.appendChild(el);
  }catch(x){var c=v.querySelector('.visor-corpo');if(c)c.innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}

/* ---------- navegação ---------- */
var tAviso;
function avisar(t){var a=$('#aviso');a.textContent=t;a.classList.add('on');clearTimeout(tAviso);tAviso=setTimeout(function(){a.classList.remove('on')},4200)}
var TELAS=['inicio','pedidos','pagamentos'];
/* módulos em arquivo próprio (receitas.js, cadastros.js) se registram aqui: telas, rotas de ficha, cliques e formulários */
var MOD={telas:{},rotas:[],cliques:[],envios:[],mudancas:[]};
function navega(h){try{if(location.hash!==h)history.pushState(null,'',h)}catch(e){}}
function render(){
  var t=estado.tela, el=$('#tela');
  marcaMenu();
  if(t==='pedido') return;
  if(MOD.telas[t]){MOD.telas[t].render();return}
  if(t==='pedidos'){el.innerHTML=!cache.pedidos&&!el.querySelector('.filtros.extras')?'<p class="vazio">Carregando os pedidos…</p>':telaPedidos(cache.pedidos);marcaOmie();if(window.DH&&window.DH.datas)window.DH.datas.preenche()}
  else if(t==='pagamentos') el.innerHTML=telaPagamentos(cache.pag);
  else pintaInicio(cache.inicio||(iniAtual&&!iniAtual.onde&&iniUn===estado.unidade?iniAtual:null)); // parcial só da mesma unidade
}
async function ir(t,recarregar){
  var pre=preInicio; preInicio=null;
  if(t==='notas') t='pedidos';  // tela retirada do menu (05/12/2026); as diferenças são decididas dentro do pedido
  if(TELAS.indexOf(t)<0&&!MOD.telas[t]) t='inicio';
  if(soDoc()&&!/^doc-/.test(t)) t='doc-inicio';
  // tela que o menu não mostra para este acesso também não abre pelo endereço
  var itens=[].slice.call(document.querySelectorAll('a[data-ir="'+t+'"][data-acesso]'));
  if(EU&&itens.length&&itens.every(function(a){return a.hidden})) t=soDoc()?'doc-inicio':'inicio';
  if(t==='doc-inicio'&&soLoc()) t='doc-locacao';
  if(EU&&!EU.cadastros&&['unidades','pessoas','fornecedores','precos','pendencias'].indexOf(t)>=0) t='inicio';
  estado.menu=''; estado.tela=t; fichaAtual=null; navega('#'+t);
  if(t!=='inicio') $('#tela').removeAttribute('aria-busy'); // o aviso de "carregando" é só do Início
  if(MOD.telas[t]){marcaMenu();if(!recarregar)window.scrollTo(0,0);MOD.telas[t].abrir(recarregar);return}
  render(); if(!recarregar) window.scrollTo(0,0);
  // volta à aba Pedidos: mostra na hora a última lista (mesmos filtros) e confere por trás
  if(t==='pedidos'){if(cache.pedidos&&!recarregar&&cache.pedFiltro===JSON.stringify(filtrosPedidos())){if(window.DH.datas)window.DH.datas.preenche();if(window.DH.prePedidos)window.DH.prePedidos.marca();carregarPedidos(false,true)}else{cache.pedidos=null;render();carregarPedidos()}}
  else if(t==='pagamentos'){if(!cache.pag||recarregar)carregarPagamentos();else if(estado.grupo){var g=$('#g-'+estado.grupo);if(g)rolaAte(g)}}
  else carregaInicio(pre);
}
// Início: as chamadas saem juntas e cada uma preenche o seu bloco quando chega (cartões, painel, cópia de segurança, planilha)
var iniTok=0, iniAtual=null, iniUn=null;
function carregaInicio(pre){
  var tok=++iniTok, vale=function(){return tok===iniTok&&estado.tela==='inicio'};
  if(iniUn!==estado.unidade){iniAtual=null;iniUn=estado.unidade}
  var u={unidade_id:estado.unidade}, DD=window.DH||{}, nada=function(){return null};
  var vePed=EU&&((EU.permissoes||[]).indexOf('ped_solicitar')>=0||(EU.permissoes||[]).indexOf('ped_atender')>=0);
  var extras=Promise.race([Promise.all([DD.datas&&DD.datas.preparaInicio?DD.datas.preparaInicio():null,DD.alertasTermo?DD.alertasTermo.prepara():null]),new Promise(function(ok){setTimeout(ok,6000)})]);
  if(pre&&(pre.un!==estado.unidade||pre.vc!==VC)) pre=null;
  var pIni=pre?pre.ini.catch(function(){return api('inicio',u)}):api('inicio',u);
  var pPainel=(pre?pre.painel.catch(function(){return api('painel',u,PAINEL_API)}):api('painel',u,PAINEL_API)).catch(nada);
  var pRes=vePed?api('resumo',u,REC_API).catch(nada):null;
  var pPreco=EU&&!EU.ver_como?api('precos_cobrar',u,SUPA_URL+'/functions/v1/precos-api').catch(function(){return undefined}):undefined;
  // situação da cópia de segurança diária (só admin e operações; auditoria de 11/12/2026)
  var pCopia=veAvisoRasc()?sb.rpc('pedidos_copia_situacao').then(function(x){return x&&!x.error?x.data:null},nada):null;
  // com dados guardados, o que ainda não chegou continua com o valor guardado (nada volta a ficar cinza)
  var cur=cache.inicio||{_cards:false}, falhou=false;
  var pinta=function(){if(tok===iniTok){iniAtual=cur;iniUn=u.unidade_id}if(vale()&&!falhou)pintaInicio(cur)};
  var pA=Promise.all([pIni,pRes,pPreco]).then(function(r){if(tok!==iniTok)return;
    var d=r[0]; d.solic=vePed?r[1]:undefined; if(r[2]!==undefined&&d.cartoes) d.cartoes.precoAcima=r[2];
    d.painel=cur.painel; d.copia=cur.copia||null; d._cards=true;
    cur=d; cache.inicio=cur; pinta()});
  pPainel.then(function(x){if(tok!==iniTok)return;cur.painel=x;if(cur.onde)cache.inicio=cur;pinta()});
  Promise.resolve(pCopia).then(function(x){if(tok!==iniTok)return;cur.copia=x||null;pinta()});
  pinta();
  pA.catch(function(x){if(vale()&&!cache.inicio&&x.status!==401&&x.status!==403){falhou=true;$('#tela').removeAttribute('aria-busy');$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}});
  // "Diferenças com a planilha" entra no fim da página quando os cartões já estão na tela (uma chamada só)
  // o bloco antigo fica na tela até a resposta nova chegar (a página não pula) e volta aberto se estava aberto
  Promise.all([pA,extras]).then(function(){if(!vale()||!DD.datas)return;var dp=$('#dif-plan'),ab=!!(dp&&dp.open);if(dp)dp.id='dif-plan-velho';
    return Promise.resolve(DD.datas.inicio()).then(function(){var nv=$('#dif-plan');if(nv&&ab)nv.open=true;if(dp)dp.remove()},function(){if(dp)dp.id='dif-plan'})}).catch(function(){});
}
function rota(){
  var h=(location.hash||'').slice(1), m=/^pedido\/([0-9a-f-]{36})$/i.exec(h);
  fecharDlg(); $('#tela').removeAttribute('aria-busy');
  if(soDoc()&&!/^doc[-/]/.test(h)){ir('doc-inicio');return}
  if(m){abrirFicha(m[1],true);return}
  for(var i=0;i<MOD.rotas.length;i++){var mm=MOD.rotas[i][0].exec(h);if(mm){MOD.rotas[i][1](mm,true);return}}
  ir(TELAS.indexOf(h)>=0||MOD.telas[h]?h:'inicio');
}
window.addEventListener('popstate',function(){if(EU&&!$('#menu').hidden)rota()});
function fechaPops(exceto){['#usr-pop'].forEach(function(s){var p=$(s);if(p&&p.id!==exceto&&!p.hidden){p.hidden=true;var b=$('#usr-btn');if(b)b.setAttribute('aria-expanded','false')}})}
var tBusca;
/* ---------- resumo do pedido para o laboratório (Word/PDF), para enviar junto com as receitas ----------
   Botão em qualquer tela: <button data-resumo-lab="ID do pedido" data-fmt="pdf|docx">. Bibliotecas carregadas só ao clicar. */
function carregaJs(src,pronto){return pronto()?Promise.resolve():new Promise(function(ok,no){var s=document.createElement('script');s.src=src;
  s.onload=function(){pronto()?ok():no(new Error('A biblioteca '+src+' não iniciou.'))};s.onerror=function(){no(new Error('Não consegui carregar '+src+'. Recarregue a página (Ctrl+F5) e tente de novo.'))};document.head.appendChild(s)})}
function botoesResumo(pedidoId){
  if(!pedidoId||!(EU&&EU.receitas)) return '';
  return '<button type="button" class="btn" data-resumo-lab="'+esc(pedidoId)+'" data-fmt="pdf">Resumo para o laboratório (PDF)</button>'+
    '<button type="button" class="btn" data-resumo-lab="'+esc(pedidoId)+'" data-fmt="docx">Resumo para o laboratório (Word)</button>';
}
async function baixarResumo(b){
  var fmt=b.dataset.fmt==='docx'?'docx':'pdf', rot=b.textContent; b.disabled=true; b.textContent='Gerando…';
  try{
    var d=await api('resumo_lab',{pedido_id:b.dataset.resumoLab},REC_API);
    await carregaJs('resumo-lab.js',function(){return !!(window.DH&&window.DH.resumoLab)});
    if(fmt==='pdf'){await carregaJs('vendor/jspdf-2.5.1.umd.min.js',function(){return !!(window.jspdf&&window.jspdf.jsPDF)});window.DH.resumoLab.baixarPdf(d)}
    else{await carregaJs('vendor/docx-8.5.0.umd.js',function(){return !!window.docx});await window.DH.resumoLab.baixarDocx(d)}
    avisar('Resumo do pedido '+(d.numero||'')+' baixado em '+(fmt==='pdf'?'PDF':'Word')+'.');
  }catch(x){avisar(x.message)}
  b.disabled=false; b.textContent=rot;
}
document.addEventListener('click',function(e){
  var b=e.target.closest('button,a[data-ir],[data-p],[data-rec],[data-uni],[data-pes],[data-div],[data-sol],[data-usr],[data-perf],[data-rc],[data-rc-termo],[data-rc-tira],[data-rc-grupo],[data-rc-regular],[data-forn],input[type=checkbox]');
  if(!e.target.closest('.uwrap')) fechaPops();
  if(!b) return;
  if(b.dataset.resumoLab){baixarResumo(b);return}
  if(b.dataset.irRec){navega('#rec/'+b.dataset.irRec);rota();return}
  if(b.matches('input[type=checkbox]')){
    if(b.id==='so-acao'){estado.acao=b.checked;cache.pedidos=null;render();carregarPedidos();e.stopPropagation();return}
    if(b.id==='nao-bate'){estado.naoBate=b.checked;cache.pedidos=null;render();carregarPedidos();e.stopPropagation();return}
    if(b.dataset.selped){estado.selPed=estado.selPed||{};estado.selPed[b.dataset.selped]=b.checked;pintaLote()}
    else if(b.dataset.selp){estado.sel[b.dataset.selp]=b.checked;var y=window.scrollY;render();window.scrollTo(0,y)}
    else if(b.dataset.anx) atualizaValorAnexo();
    e.stopPropagation(); return;
  }
  if(b.dataset.ir){e.preventDefault();estado.especial='';estado.grupo='';estado.gQuem='';ir(b.dataset.ir);return}
  for(var mi=0;mi<MOD.cliques.length;mi++){if(MOD.cliques[mi](b,e))return}
  if(b.id==='usr-btn'){var pp=$('#usr-pop');pp.hidden=!pp.hidden;b.setAttribute('aria-expanded',String(!pp.hidden));return}
  if(b.id==='sair'){sair();return}
  if(b.id==='l-pa'){mostrarPrimeiroAcesso();return}
  if(b.id==='pa-voltar'){mostrarLogin();return}
  if(b.id==='vc-abrir'){fechaPops();setTimeout(abrirVC,0);return}
  if(b.id==='vc-ir'){entraVC();return}
  if(b.id==='vc-sair'||b.id==='vc-sair2'){limpaVC();location.reload();return}
  if(b.id==='recarregar'){iniciar();return}
  if(b.id==='lote-modo'){estado.modoLote=!estado.modoLote;estado.selPed={};render();return}
  if(b.id==='lote-canc'){abrirLote('cancelar');return}
  if(b.id==='lote-exc'){abrirLote('excluir');return}
  if(b.id==='lote-limpa'){estado.selPed={};document.querySelectorAll('input.selped').forEach(function(c){c.checked=false});pintaLote();return}
  if(b.id==='lote-todos'){estado.selPed=estado.selPed||{};document.querySelectorAll('input.selped').forEach(function(c){if(c.offsetParent||c.closest('tr.cel-alem')){c.checked=true;estado.selPed[c.dataset.selped]=true}});pintaLote();return}
  if(b.id==='tema'||b.id==='tema2'){trocaTema();return}
  if(b.id==='menu-recolher'){menuEsc=document.querySelector('.app').getAttribute('data-menu')==='rec'?'amp':'rec';try{localStorage.setItem('dh-menu',menuEsc)}catch(e){}aplicaMenu();return}
  if(b.id==='dlg-fechar'||b.id==='dlg-cancela'){fecharDlg();return}
  if(b.id==='dlg-confirma'){var ac=dlgAcao;fecharDlg();if(ac)ac();return}
  if(b.id==='a-mesmo'){anexo.repetidoOk=true;enviarAnexo();return}
  if(b.id==='d-mesmo'){anexoDoc.repetidoOk=true;enviarDoc();return}
  if(b.dataset.copiar&&document.getElementById(b.dataset.copiar)){copiar(b.dataset.copiar,b);return}
  if(b.dataset.abrir){abrirArquivo(b.dataset.abrir);return}
  if(b.dataset.ancora){var s=$('#'+b.dataset.ancora);if(s){var dd=s.querySelector('details');if(dd)dd.open=true;s.scrollIntoView({block:'start'})}return}
  if(b.dataset.copiar){var tx=b.dataset.copiar;var ok=function(){avisar('Linha digitável copiada.')};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(tx).then(ok,function(){copiaManual(tx)})}else copiaManual(tx);return}
  if(b.id==='b-receber'||b.dataset.receber){formReceber();var bx=$('#f-receber-box');if(bx)bx.scrollIntoView({block:'center'});return}
  if(b.dataset.receberEnt){fichaAtual.recebeId=b.dataset.receberEnt;formReceber('#f-receber-ent-box');var be=$('#f-receber-ent-box');if(be)be.scrollIntoView({block:'center'});return}
  if(b.id==='r-cancela'){var b1=$('#f-receber-box'),b2=$('#f-receber-ent-box');if(b1)b1.innerHTML='';if(b2)b2.innerHTML='';fichaAtual.recebeId=null;return}
  if(b.dataset.cobPed){abrirCobranca({pedido_id:b.dataset.cobPed});return}
  if(b.dataset.envLab||b.dataset.envTodos){b.disabled=true;api('marcar_enviado_lab',b.dataset.envTodos?{todos:true}:{pedido_id:b.dataset.envLab}).then(function(r){avisar(r.mensagem);cache.inicio=null;ir('inicio',true)}).catch(function(x){b.disabled=false;avisar(x.message)});return}
  if(b.dataset.unFiltro){e.preventDefault();estado.unidade=b.dataset.unFiltro;guardaUnidade();montaUnidades();estado.sel={};cache.inicio=null;cache.pedidos=null;ir('pedidos',true);return}
  if(b.dataset.cobUn){abrirCobranca({unidade_id:b.dataset.cobUn});return}
  if(b.dataset.anexarParc||b.dataset.anexarPed){
    var p=fichaAtual.pedido, lista=p.parc.filter(function(x){return x.livre>0}).map(function(x){return {id:x.id,num:p.num,un:p.un,unidade_id:p.unidade_id,n:x.n,de:x.de,venc:x.venc,valor:x.valor,livre:x.livre,forma:x.forma}});
    var modo=b.dataset.anexarPed;
    abrirAnexar(lista,b.dataset.anexarParc?[b.dataset.anexarParc]:lista.filter(function(x){return p.parc.some(function(y){return y.id===x.id&&(modo==='V'?y.sit==='V':(modo==='A7'?y.prox7:(y.sit==='V'||y.sit==='N'||y.prox7)))})}).map(function(x){return x.id}),'Pedido '+p.num+'.');
    return;
  }
  if(b.dataset.itens){abrirItens();return}
  if(b.dataset.nfLigar){abrirNfPedido('ligar','');return}
  if(b.dataset.anexarDoc){abrirAnexarDoc(b.dataset.anexarDoc,b.dataset.parcBol);return}
  if(b.id==='ed-pedido'){abrirEditarPedido();return}
  if(b.id==='canc-pedido'){abrirCancelar('pedido',fichaAtual.pedido.id,'Cancelar pedido '+fichaAtual.pedido.num,'O pedido continua no sistema, marcado como cancelado, com o motivo. Só o administrador pode reabrir.');return}
  if(b.id==='excl-pedido'){abrirCancelar('excluir',fichaAtual.pedido.id,'Excluir pedido '+fichaAtual.pedido.num,'Este pedido foi cancelado antes de ir ao laboratório. Ao excluir, ele some do sistema e o número '+fichaAtual.pedido.num+' não é reaproveitado: o próximo pedido gerado segue para o número seguinte.');return}
  if(b.id==='reabrir-pedido'){abrirCancelar('reabrir',fichaAtual.pedido.id,'Reabrir pedido '+fichaAtual.pedido.num,'O pedido volta a valer e a cobrar. O motivo fica registrado no histórico.');return}
  if(b.id==='nova-parc'){abrirParcela(null);return}
  if(b.dataset.desfazParc){var xd=fichaAtual.pedido.parc.filter(function(y){return y.id===b.dataset.desfazParc})[0];abrirCancelar('desfazer',xd.id,'Desfazer baixa — parcela '+xd.n+'/'+xd.de+' — '+fichaAtual.pedido.num,'A baixa feita no nosso sistema será desfeita (inclusive o pagamento com comprovante ligado a esta parcela). O arquivo do comprovante continua anexado ao pedido; as baixas da Omie e da planilha não mudam. Fica registrado quem desfez e o motivo.');return}
  if(b.dataset.edParc){abrirParcela(b.dataset.edParc);return}
  if(b.dataset.cancParc){var xp=fichaAtual.pedido.parc.filter(function(y){return y.id===b.dataset.cancParc})[0];abrirCancelar('parcela',xp.id,'Cancelar parcela '+xp.n+'/'+xp.de+' — '+fichaAtual.pedido.num,'A parcela continua no sistema, marcada como cancelada, e deixa de ser cobrada. Parcela com comprovante ligado não pode ser cancelada.');return}
  if(b.dataset.link){acaoLink(b.dataset.link,b);return}
  if(b.id==='lk-mesmo'){linkRepetidoOk=true;enviarLinkComp();return}
  if(b.dataset.nfSub){abreNfSub(b);return}
  if(b.id==='ed-itens'){abrirItens();return}
  if(b.id==='ed-pacs'){abrirPacs();return}
  if(b.dataset.edRec){window.DH.editarReceita(b.dataset.edRec);return}
  if(b.id==='pc-mais'){lePacs();edPac.pac.push({nome:'',sessoes:'',q:{}});pintaPacs();var ns=document.querySelectorAll('.pc-nome');if(ns.length)ns[ns.length-1].focus();return}
  if(b.dataset.pcTira!==undefined){lePacs();edPac.pac.splice(+b.dataset.pcTira,1);pintaPacs();return}
  if(b.id==='it-mais'){$('#it-corpo').insertAdjacentHTML('beforeend',linhaItem({produto_id:'',qtd:'',preco:''}));return}
  if(b.classList.contains('it-rem')){b.closest('tr').remove();totalItens();return}
  if(b.id==='anexar-sel'){var sl=selecionadas();abrirAnexar(sl,sl.map(function(x){return x.id}),'Parcelas marcadas na tela Pagamentos.');return}
  if(b.id==='limpar-sel'){estado.sel={};render();return}
  if(b.id==='novo'){if(!podeCriar()&&window.DH.novaReceita){window.DH.novaReceita(estado.unidade||'');return}if(window.DH.novoPedido)window.DH.novoPedido();return}
  if(b.id==='rastreio-rel'){abrirRastreio();return}
  if(b.id==='faixa-rasc'){limpaFiltrosPed();estado.sit='D';cache.pedidos=null;ir('pedidos');return}
  if(b.id==='planilha-rel'){abrirPlanilha();return}
  if(b.id==='omie-rel'){abrirOmie();return}
  if(b.id==='omie-rodar'){if(!VC)rodarOmie(b);return}
  if(b.id==='planilha-rodar'){rodarPlanilha(b);return}
  if(b.id==='nf-ligar'){abrirNfPedido('ligar','');return}
  if(b.dataset.sitpag){abrirSitPag(b.dataset.sitpag);return}
  if(b.dataset.nfDesligar){abrirNfPedido('desligar',b.dataset.nfDesligar);return}
  if(b.id==='rastreio-rodar'){rodarRastreioCompleto(b);return}
  if(b.id==='b-rastrear'){rastrearAgora(b);return}
  if(b.id==='b-rast-links'){abrirLinksQuality(b);return}
  if(b.dataset.rascAb){window.DH.abrirRascunho(b.dataset.rascAb);return}
  if(b.dataset.card){var c=b.dataset.card.split(':');
    if(c[0]==='pedidos'&&c[1]==='D'){limpaFiltrosPed();estado.sit='D';ir('pedidos')}
    else if(c[0]==='pedidos'){limpaFiltrosPed();estado.especial=c[1];ir('pedidos')}
    else if(c[0]==='notas'){ // a tela "Notas e PV" saiu: o cartão abre Pedidos já filtrado pela ação
      var cat={nf:'Decidir diferença na nota',pv:'Decidir diferença no pedido de venda',lab:'Cobrar o laboratório pela diferença'}[c[1]];
      limpaFiltrosPed(); if(cat){estado.fc[COL_ACAO_PED]=[cat]} cache.pedidos=null; ir('pedidos')}
    else if(c[0]==='receitas'){estado.solFiltro=c[1];ir('receitas')}
    else if(c[0]==='termos'){ir('termos')}
    else if(c[0]==='planilha'){ir('planilha')}
    else if(c[0]==='omie'){abrirOmie()}
    else if(c[0]==='unidades'){ir('unidades')}
    else{estado.grupo=c[1];estado.gQuem=c[2]||'';estado.abertos={};ir('pagamentos')}
    return}
  if(b.dataset.sit&&b.classList.contains('barra')){limpaFiltrosPed();estado.sit=b.dataset.sit;ir('pedidos');return}
  if(b.dataset.etapaIr){limpaFiltrosPed();estado.pEtapa=b.dataset.etapaIr;estado.pAberto=true;ir('pedidos');return}
  if(b.dataset.f==='esp'){estado.especial='';cache.pedidos=null;render();carregarPedidos();return}
  if(b.id==='ver-colunas'){alternarVisao();return}
  if(b.id==='limpar-filtros'){limpaFiltrosPed();cache.pedidos=null;render();carregarPedidos();return}
  if(b.id==='limpar-g'){estado.gQuem='';estado.gLab='';estado.gForma='';estado.gDe='';estado.gAte='';estado.gBusca='';estado.gOmie='';estado.gPlan='';estado.gSis='';render();return}
  if(b.id==='maisCel'){celLim+=CEL_PASSO;celLista();return}
  if(b.id==='maisPed'){b.disabled=true;b.textContent='Carregando…';carregarPedidos(true);return}
  if(b.dataset.g){var id=b.dataset.g;var cur=b.getAttribute('aria-expanded')==='true';estado.abertos[id]=!cur;render();return}
  if(b.dataset.mais){estado.abertos['lim'+b.dataset.mais]=(estado.abertos['lim'+b.dataset.mais]||25)+50;render();return}
  if(b.dataset.p!==undefined){if(b.dataset.rasc&&window.DH.abrirRascunho){window.DH.abrirRascunho(b.dataset.p);return}abrirFicha(b.dataset.p);return}
});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){if($('#dlg').classList.contains('on'))fecharDlg();else fechaPops();return}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('tr.lp[data-p]')){e.preventDefault();if(e.target.dataset.rasc&&window.DH.abrirRascunho)window.DH.abrirRascunho(e.target.dataset.p);else abrirFicha(e.target.dataset.p)}
});
$('#dlg-fundo').addEventListener('click',fecharDlg);
document.addEventListener('submit',function(e){
  var id=e.target.id;
  if(id==='f-lote'){enviarLote(e);return}
  if(id==='f-login')entrar(e); else if(id==='f-pa')pedirAcesso(e); else if(id==='f-senha')salvarSenha(e); else if(id==='f-mfa')confirmarMfa(e); else if(id==='f-just')enviaJust(e);
  else if(MOD.envios.some(function(f){return f(e)})){}
  else if(id==='f-pacs')enviarPacs(e);
  else if(id==='f-link')enviarLink(e);
  else if(id==='f-link-canc')enviarLinkCancelar(e);
  else if(id==='f-link-comp')enviarLinkComp(e);
  else if(id==='f-receber')enviarReceber(e); else if(id==='f-edped')enviarEditarPedido(e); else if(id==='f-nfped')enviarNfPedido(e); else if(id==='f-sitpag')enviarSitPag(e); else if(id==='f-canc')enviarCancelar(e); else if(id==='f-parc')enviarParcela(e); else if(id==='f-itens')enviarItens(e); else if(id==='f-anexo')enviarAnexo(e); else if(id==='f-doc')enviarDoc(e);
});
var tBuscaG;
document.addEventListener('input',function(e){
  if(e.target.classList&&(e.target.classList.contains('it-qtd')||e.target.classList.contains('it-preco'))){totalItens();return}
  if(e.target.id==='g-busca'){estado.gBusca=e.target.value;clearTimeout(tBuscaG);tBuscaG=setTimeout(function(){var pos=e.target.selectionStart;render();var n=$('#g-busca');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(x){}}},250);return}
  if(e.target.id==='busca'){estado.busca=e.target.value;if(window.DH.datas)window.DH.datas.filtra();return}
  if(e.target.classList&&e.target.classList.contains('fc')){(estado.fc=estado.fc||{})[e.target.dataset.col]=e.target.value;if(window.DH.datas)window.DH.datas.filtra();return}
});
document.addEventListener('change',function(e){
  var t=e.target;
  if(t.id==='lk-meio'){var cx=$('#lk-url-cx');if(cx)cx.hidden=t.value!=='link';return}
  if(t.id==='pc-prod'&&t.value){lePacs();edPac.cols.push(t.value);pintaPacs();return}
  if(t.id==='unid-sel'){
    estado.unidade=t.value; guardaUnidade(); montaUnidades(); estado.sel={}; cache.inicio=null; cache.pedidos=null;
    ir(estado.tela==='pedido'||estado.menu?(estado.menu||estado.voltar):estado.tela,true); return}
  if(t.classList&&t.classList.contains('it-prod')){var o=t.selectedOptions[0],pi=t.closest('tr').querySelector('.it-preco');if(o&&o.dataset.preco!==''&&o.dataset.preco!=null)pi.value=valBR(Number(o.dataset.preco));totalItens();return}
  // data: o Chrome avisa a cada número digitado (ano 0002, 0020...). Só filtra com o ano completo e depois de uma pausa, sem redesenhar enquanto digita
  if(t.dataset.pf&&t.type==='date'){estado[t.dataset.pf]=t.value;clearTimeout(tDataPf);if(t.value&&+t.value.slice(0,4)<2000)return;tDataPf=setTimeout(carregarPedidos,700);return}
  if(t.dataset.pf){estado[t.dataset.pf]=t.value;cache.pedidos=null;render();carregarPedidos();return}
  if(t.dataset.gf){estado[t.dataset.gf]=t.value;render();return}
  MOD.mudancas.forEach(function(f){f(t,e)});
});

/* tema */
var TEMAS=['auto','light','dark'],NOME_T={auto:'automático',light:'claro',dark:'escuro'},tema='auto';
try{tema=localStorage.getItem('dh-tema')||'auto'}catch(e){}
function aplicaTema(){if(tema==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',tema);$('#tema').textContent='Tema: '+NOME_T[tema];var t2=$('#tema2');if(t2)t2.textContent='Tema: '+NOME_T[tema]}
function trocaTema(){tema=TEMAS[(TEMAS.indexOf(tema)+1)%3];try{localStorage.setItem('dh-tema',tema)}catch(e){}aplicaTema()}
aplicaTema();
/* tamanho da letra fixo (decisão do dono, 28/11/2026): 10 px no computador e 14 px no celular.
   Quem precisar aumentar usa o zoom do navegador (Ctrl +), que o sistema acompanha. */
function aplicaTam(){var cel=window.matchMedia&&window.matchMedia('(max-width:860px)').matches;document.documentElement.setAttribute('data-tam',cel?'14':'10')}
/* menu recolhido ou aberto: opção de cada pessoa, guardada no navegador. Sem escolha, abre em telas largas e recolhe nas de notebook (até 1599 px), para a lista de pedidos caber sem rolar para o lado. */
var menuEsc='';try{menuEsc=localStorage.getItem('dh-menu')||''}catch(e){}
function aplicaMenu(){var app=document.querySelector('.app');if(!app)return;var m=menuEsc||'amp';app.setAttribute('data-menu',m);
  var b=document.getElementById('menu-recolher');if(b){var t=m==='rec'?'Expandir o menu':'Recolher o menu';b.setAttribute('aria-pressed',String(m==='rec'));b.setAttribute('aria-label',t);b.title=t}}
aplicaMenu();window.addEventListener('resize',function(){if(!menuEsc)aplicaMenu()});
/* menu em painel (lote D): grupos que abrem e fecham (guardado no navegador) e nome da tela ao passar o mouse com o menu recolhido */
(function(){
  var fechados={};try{fechados=JSON.parse(localStorage.getItem('dh-menu-grp')||'{}')||{}}catch(e){}
  document.querySelectorAll('.menu .mod').forEach(function(m){
    var mi=m.querySelector('.mi[data-grupo]'); if(!mi) return; var g=mi.dataset.grupo;
    var b=document.createElement('button'); b.type='button'; b.className='mod-t'; b.dataset.mg=g;
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    m.appendChild(b);
    function pinta(){var f=!!fechados[g];m.classList.toggle('fechado',f);b.setAttribute('aria-expanded',String(!f));b.setAttribute('aria-label',(f?'Abrir ':'Fechar ')+(mi.getAttribute('aria-label')||''));}
    pinta();
    b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();fechados[g]=!fechados[g];try{localStorage.setItem('dh-menu-grp',JSON.stringify(fechados))}catch(x){}pinta()});
  });
  document.querySelectorAll('.menu a[title]').forEach(function(a){a.dataset.dica=a.getAttribute('title');a.removeAttribute('title')});
  var dica=null;
  function fechaDica(){if(dica){dica.remove();dica=null}}
  var menu=document.getElementById('menu');
  if(menu){
    menu.addEventListener('mouseover',function(e){var a=e.target.closest('a[data-dica]');var app=document.querySelector('.app');if(!a||!app||app.getAttribute('data-menu')!=='rec'){fechaDica();return}
      fechaDica();dica=document.createElement('div');dica.id='dica-menu';dica.textContent=a.dataset.dica;document.body.appendChild(dica);var r=a.getBoundingClientRect();dica.style.left=(r.right+10)+'px';dica.style.top=(r.top+r.height/2)+'px'});
    menu.addEventListener('mouseleave',fechaDica);
    menu.addEventListener('click',fechaDica);
    window.addEventListener('scroll',fechaDica,true);
  }
})();
aplicaTam();
if(window.matchMedia){var mmTam=window.matchMedia('(max-width:860px)');if(mmTam.addEventListener)mmTam.addEventListener('change',aplicaTam)}

sb.auth.onAuthStateChange(function(ev){if(ev==='SIGNED_OUT'){EU=null;topoUsuario()}});
/* o que os módulos usam da casca */
// histórico de cadastros e acessos: traduz nomes técnicos do registro de alterações (tabelas, campos e autores de rotinas)
var HIST_TAB={usuario_papel:['Acesso ao sistema (cargo e unidade)','o'],usuario:['Login','o'],usuario_permissao:['Permissão individual','a'],cargo:['Cargo','o'],perfil:['Perfil','o'],perfil_permissao:['Permissão do perfil','a'],ver_como:['Modo "ver como"','o']};
var HIST_CAMPO={email:'E-mail',modulo:'Módulo',papel:'Cargo',perfil_id:'Perfil',unidade_id:'Unidade',ativo:'Ativo',cargo_id:'Cargo',pessoa_id:'Pessoa',nome:'Nome',efeito:'Efeito',permissao:'Permissão',justificativa:'Justificativa',descricao:'Descrição',chave:'Código',sistema:'Do sistema',de:'Início',ate:'Fim',cnpj:'CNPJ',razao_social:'Razão social',cidade:'Cidade',uf:'UF',tipo:'Tipo',registro:'Registro',conselho:'Conselho',telefone:'Telefone',obs:'Observação',contratado_em:'Contratação',desligado_em:'Desligamento',empresa_id:'Empresa'};
function textoHist(t){
  t=String(t||'');
  var m=/^([a-z_]+)( incluído| removido| alterado|: )([\s\S]*)$/.exec(t);
  if(m&&HIST_TAB[m[1]]){var r=HIST_TAB[m[1]];t=r[0]+(m[2]===': '?': '+m[3]:(r[1]==='a'?m[2].replace(/o$/,'a'):m[2])+m[3])}
  return t.replace(/(^|: | · )([a-z_]+)(?=: )/g,function(x,a,k){return HIST_CAMPO[k]?a+HIST_CAMPO[k]:(k.indexOf('_')>=0?a+k.replace(/_/g,' '):x)})
    .replace(/: true → false/g,': sim → não').replace(/: false → true/g,': não → sim').replace(/: — → true/g,': — → sim').replace(/: true → —/g,': sim → —')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,'(registro)');
}
function porHist(p){
  p=String(p||'');
  if(p==='postgres') return 'rotina do sistema';
  if(p==='carga-inicial-nucleo'||p==='carga inicial') return 'carga inicial';
  if(p==='ajuste-claude') return 'ajuste técnico';
  if(/@teste\.drhair\.invalid$/.test(p)) return 'teste técnico';
  return p;
}
// linhas de altura igual (app.css): o conteúdo de cada célula vai num .c2l de até 2 linhas; células com seletor, campo ou
// botão de ação ficam como estão. Roda a cada vez que a tela é redesenhada.
function linhas2(raiz){var tds=(raiz||document).querySelectorAll('.tabela table:not([data-grp]) tbody td');  // lista de Pedidos agrupada: cada campo já tem a sua linha, sem o .c2l de 2 linhas
  for(var i=0;i<tds.length;i++){var td=tds[i];
  if(td.firstElementChild&&td.firstElementChild.classList.contains('c2l')&&td.childNodes.length===1)continue;
  if(!td.textContent.trim()||td.querySelector('select,input,textarea,.btn,.botao,.acs,.sel,table'))continue;
  var d=document.createElement('div');d.className='c2l';while(td.firstChild)d.appendChild(td.firstChild);td.appendChild(d)}}
(function(){var pend=0;function vai(){pend=0;if(innerWidth>860)linhas2()}
  new MutationObserver(function(){if(!pend)pend=requestAnimationFrame(vai)}).observe(document.documentElement,{childList:true,subtree:true});
  addEventListener('resize',function(){if(!pend)pend=requestAnimationFrame(vai)})})();
// (C-celular) lista de Pedidos no celular: mostra 30 cartões por vez, com o botão "Mostrar mais 30 (faltam N)".
// Só marca os cartões além do limite (classe cel-alem, escondida pelo app.css só no celular); a busca e os filtros continuam
// valendo para a lista inteira, e ao mudar a busca ou um filtro volta aos 30 primeiros. No computador não faz nada.
var CEL_PASSO=30, celLim=CEL_PASSO, celAssin=null;
function celLista(){
  var t=document.querySelector('#tela .tabela.lped table'), bt=document.getElementById('maisCel'), mp=document.getElementById('maisPed');
  if(!t||!t.tBodies[0]||telaLarga()||t.dataset.grp){
    document.querySelectorAll('tr.cel-alem').forEach(function(r){r.classList.remove('cel-alem')});
    if(bt)bt.remove(); if(mp&&mp.dataset.cel){mp.hidden=false;delete mp.dataset.cel} return}
  var E=estado, assin=JSON.stringify([E.tela,E.busca,E.fc,E.fx,E.sit,E.lab,E.unidade,E.pDe,E.pAte,E.pOrdem,E.acao,E.naoBate,E.especial,E.pPag,E.pEtapa,E.pNf,E.pAtraso,E.pSitPag]);
  if(assin!==celAssin){celAssin=assin;celLim=CEL_PASSO}
  var n=0, falta=0, alem={}, rows=t.tBodies[0].rows;
  for(var i=0;i<rows.length;i++){var tr=rows[i], fora=false;
    if(tr.classList.contains('sub-nf')) fora=!!alem[tr.dataset.of];
    else if((tr.dataset.p||tr.classList.contains('pre-ped'))&&tr.style.display!=='none'){n++;if(n>celLim){fora=true;falta++;if(tr.dataset.p)alem[tr.dataset.p]=1}}
    if(tr.classList.contains('cel-alem')!==fora) tr.classList.toggle('cel-alem',fora)}
  var caixa=t.closest('.tabela');
  if(falta>0){
    if(!bt){bt=document.createElement('button');bt.type='button';bt.id='maisCel';bt.className='mais';caixa.parentNode.insertBefore(bt,caixa.nextSibling)}
    var txt='Mostrar mais '+Math.min(CEL_PASSO,falta)+' (faltam '+falta+')'; if(bt.textContent!==txt) bt.textContent=txt;
    if(mp&&!mp.hidden){mp.hidden=true;mp.dataset.cel='1'}  // o botão do servidor volta quando os já carregados acabarem
  } else {if(bt)bt.remove(); if(mp&&mp.dataset.cel){mp.hidden=false;delete mp.dataset.cel}}
}
(function(){var pend=0;function vai(){pend=0;celLista()}
  var ag=function(){if(!pend)pend=requestAnimationFrame(vai)};
  // mudanças na lista (desenho novo, busca e filtros que escondem linhas, pré-pedidos que entram) refazem a conta
  var alvo=document.getElementById('tela')||document.documentElement;
  new MutationObserver(ag).observe(alvo,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
  if(window.matchMedia){var mm=window.matchMedia('(max-width:860px)');if(mm.addEventListener)mm.addEventListener('change',ag)}})();
// célula de tabela cortada com "…": o texto inteiro aparece ao passar o mouse
document.addEventListener('mouseover',function(e){var td=e.target&&e.target.closest&&e.target.closest('.tabela td');if(!td||td.title)return;var c=td.querySelector('.c2l')||td.querySelector('.corta')||td;if(c.scrollWidth>c.clientWidth+1||c.scrollHeight>c.clientHeight+1||td.scrollWidth>td.clientWidth+1)td.title=td.innerText.replace(/\s+/g,' ').trim()});
window.DH_SB=sb; /* Documentos › Acessos: o cofre pede o código do autenticador com o mesmo login */
window.DH={atalhos:atalhos,botoesResumo:botoesResumo,SUPA_FILTROS:SUPA_URL+'/functions/v1/filtros-api',SUPA_BUSCA:SUPA_URL+'/functions/v1/busca-api',MOD:MOD,api:api,textoHist:textoHist,porHist:porHist,docApi:SUPA_URL+'/functions/v1/documentos-api',procApi:SUPA_URL+'/functions/v1/processos-api',usuariosApi:SUPA_URL+'/functions/v1/usuarios-api',solApi:SOL_API,recApi:REC_API,fornApi:FORN_API,abrirArquivo:abrirArquivo,ir:ir,nomeUnidade:nomeUnidade,precosApi:SUPA_URL+'/functions/v1/precos-api',datasApi:SUPA_URL+'/functions/v1/datas-api',esc:esc,R:R,dt:dt,dtHora:dtHora,plural:plural,numBR:numBR,titulo:titulo,campo:campo,campoD:campoD,opt:opt,secao:secao,kvi:kvi,tag:tag,
  abrirDlg:abrirDlg,fecharDlg:fecharDlg,erroDlg:erroDlg,pedeJust:pedeJust,confirma:confirma,imprimir:imprimir,avisar:avisar,navega:navega,rodapeDlg:rodapeDlg,inData:inData,marcaMenu:marcaMenu,ir:ir,
  abrirFicha:function(id){abrirFicha(id)},podeCriar:podeCriar,
  estado:estado,TIT23:TIT23,GCOLS:GCOLS,tdsGrp:tdsGrp,visaoAgrupada:visaoAgrupada,eu:function(){return EU},unidades:function(){return UNIDADES},nomeUnidade:nomeUnidade,escopoTxt:escopoTxt,hoje:function(){return HOJE}};
document.addEventListener('DOMContentLoaded',function(){iniciar()});
if(document.readyState!=='loading') setTimeout(iniciar,0);
})();
