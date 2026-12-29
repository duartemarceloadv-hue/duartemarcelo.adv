/* PROTÓTIPO do módulo Documentos regulatórios — 15/12/2026.
   Roda o código das telas do sistema de operações com um "servidor simulado" e DADOS FICTÍCIOS.
   Não conecta a nenhum banco, não grava nada, não usa login real. Não altera nada dos Laboratórios.
   "Ver como" funciona como no sistema: escolha a pessoa no menu do usuário (círculo no canto). */
(function(){
"use strict";
var HOJE=(function(){var d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)})();
function soma(iso,n){var d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)}
var ID=function(n){return '00000000-0000-4000-8000-'+String(n).padStart(12,'0')};

// ---------- unidades e pessoas fictícias ----------
var UN=[['Unidade Alfa','Curitiba','PR','Sócio Exemplo A'],['Unidade Beta','Campinas','SP','Sócio Exemplo A'],['Unidade Gama','Porto Alegre','RS','Sócio Exemplo B'],
  ['Unidade Delta','Belo Horizonte','MG','Sócio Exemplo B'],['Unidade Épsilon','Vitória','ES','Sócio Exemplo A'],['Unidade Zeta','Joinville','SC','Sócio Exemplo C'],
  ['Unidade Eta','Goiânia','GO','Sócio Exemplo C'],['Unidade Teta','Niterói','RJ','Sócio Exemplo B']].map(function(u,i){
  return {id:ID(i+1),nome:u[0],cidade:u[1],uf:u[2],razao_social:'CLÍNICA EXEMPLO '+u[0].split(' ')[1].toUpperCase()+' LTDA',cnpj:'00.000.00'+(i+1)+'/0001-0'+(i+1),
    responsavel:u[3],email:'unidade'+(i+1)+'@exemplo.invalid',whatsapp:null,telefone:'(00) 5555-01'+String(i).padStart(2,'0'),
    prazo:'2026-10-15',enviado_em:i%3===2?null:soma(HOJE,-(i*4+2))+'T13:00:00Z',ultimo_acesso:i===5?null:soma(HOJE,-(i*3+1))+'T18:20:00Z'}});
var PESSOAS={
  'operacoes@exemplo.invalid':{nome:'Operações (exemplo)',papel:'operacoes',perfis:['Superadministrador'],un:null,perm:['usr_gerir','usr_ver','usr_vercomo','cad_ver','cad_editar','cad_juntar','ped_ver','doc_ver','doc_enviar','doc_conferir','doc_gerir','doc_consulta']},
  'socio.a@exemplo.invalid':{nome:'Sócio Exemplo A',papel:'socio',perfis:['Sócio'],un:[ID(1),ID(2),ID(5)],perm:['anexar','cad_ver','ped_ver','doc_ver','doc_enviar']},
  'gestora@exemplo.invalid':{nome:'Gestora Exemplo',papel:'gestora',perfis:['Gestor'],un:[ID(5)],perm:['anexar','cad_ver','ped_ver','doc_ver','doc_enviar']},
  'rt@exemplo.invalid':{nome:'RT Exemplo',papel:'unidade',perfis:['RT (Responsável técnico)'],un:[ID(5)],perm:['cad_ver','ped_ver','doc_ver']},
  'consultor@exemplo.invalid':{nome:'Consultor Exemplo',papel:'consultor',perfis:['Consultor externo'],un:null,perm:['doc_consulta']}};
var EU_EMAIL='operacoes@exemplo.invalid';
var REAL=window.DOC_DADOS||null;
if(REAL){
  UN=REAL.unidades;
  PESSOAS={'operacoes@exemplo.invalid':PESSOAS['operacoes@exemplo.invalid']};
  PESSOAS['operacoes@exemplo.invalid'].nome='Operações';
  REAL.acessos.forEach(function(a){if(!a.chave)return;var perm=['anexar','cad_ver','ped_ver','doc_ver','doc_enviar'];
    PESSOAS[a.email]={nome:a.nome||a.email,papel:a.chave,perfis:[a.perfil],un:a.unidades,perm:perm}});
  PESSOAS['consultor@exemplo.invalid']={nome:'Consultor tributário (perfil novo)',papel:'consultor',perfis:['Consultor externo'],un:null,perm:['doc_consulta']};
}
function vc(){try{return sessionStorage.getItem('dh_vc')||''}catch(e){return ''}}

// ---------- documentos fictícios (situações variadas, regras iguais às do sistema atual) ----------
var ITENS=window.DOC_ITENS||[], itens=[], arquivos=[], avisos=[], hist=[], nArq=0;
if(REAL){itens=REAL.itens;arquivos=REAL.arquivos;avisos=REAL.avisos;hist=REAL.historico}
function rnd(s){var x=Math.sin(s)*10000;return x-Math.floor(x)}
if(!REAL) UN.forEach(function(u,ui){
  ITENS.forEach(function(d,di){
    var r=rnd(ui*97+di*13+7), it={unidade_id:u.id,item_key:d.key,status:'pendente',protocolo_num:null,protocolo_data:null,validade:null,emissao:null,justificativa:null,texto:null,revisao:'',revisao_obs:null,updated_at:soma(HOJE,-Math.floor(r*60))+'T10:00:00Z',obs_interna:null};
    var anexa=function(n){for(var k=0;k<n;k++){nArq++;arquivos.push({id:ID(1000+nArq),unidade_id:u.id,item_key:d.key,nome:(d.curto||d.key).toUpperCase()+' - '+u.nome.toUpperCase()+(k?' ('+(k+1)+')':'')+'.pdf',tamanho:200000+Math.floor(r*3000000),created_at:it.updated_at})}};
    if(d.interno){if(r<0.85){it.status='enviado';anexa(1)}}
    else if(d.tipo==='info'){if(r<0.6){it.texto=d.key==='pendencias'?'Sem pendências conhecidas no imóvel (exemplo).':'Renovar a dedetização e enviar o PMOC até o fim do mês (exemplo).'}}
    else if(r<0.42){it.status='enviado';anexa(r<0.1?2:1);it.emissao=soma(HOJE,-200-Math.floor(r*300));if(d.validade){it.validade=soma(HOJE,Math.floor(rnd(ui+di)*520)-120)}if(r<0.25)it.revisao='aprovado'}
    else if(r<0.5){it.status='protocolo';it.protocolo_num='PROT-'+(1000+ui*31+di);it.protocolo_data=soma(HOJE,-30-Math.floor(r*90));anexa(1)}
    else if(r<0.6){it.status='enviado';anexa(1);it.revisao='recusado';it.revisao_obs=r<0.55?'O arquivo está em nome de outra clínica. Envie o documento em nome da unidade (exemplo).':'INCOMPLETO: falta a segunda página com a assinatura (exemplo).'}
    else if(r<0.68){it.status='nao_possui';it.justificativa=r<0.64?'Solicitado ao proprietário em novembro, aguardando (exemplo).':'Não temos'}
    else if(r<0.72&&!d.obrig){it.status='nao_se_aplica'}
    if(rnd(ui*7+di)<0.05&&!d.interno) it.obs_interna='ATENÇÃO: conferir se o endereço do documento é o da sala atual (exemplo).';
    else if(rnd(ui*11+di)<0.08) it.obs_interna='Conferido por telefone com a unidade (exemplo).';
    if(it.revisao==='recusado') avisos.push({id:ID(5000+avisos.length),unidade_id:u.id,item_key:d.key,texto:it.revisao_obs.replace(/^INCOMPLETO:\s*/,''),created_at:soma(HOJE,-12)+'T09:00:00Z'});
    itens.push(it);
  });
  hist.push({unidade_id:u.id,autor:'Unidade ('+u.email+')',acao:'Enviou para análise',detalhe:null,created_at:u.enviado_em||soma(HOJE,-40)+'T10:00:00Z'},
            {unidade_id:u.id,autor:'Operações',acao:'Recusou item',detalhe:'licenca_sanitaria: em nome de outra clínica (exemplo)',created_at:soma(HOJE,-12)+'T09:00:00Z'},
            {unidade_id:u.id,autor:'Unidade ('+u.email+')',acao:'Anexou arquivo',detalhe:'alvara_func: ALVARA.pdf (exemplo)',created_at:soma(HOJE,-5)+'T15:30:00Z'});
});

// ---------- catálogo de permissões e perfis (o da tela Perfis e cargos, com o grupo novo) ----------
var CAT={permissoes:[['ped_ver','Ver pedidos, notas, boletos e termos'],['ped_criar','Criar pedido'],['ped_editar','Editar pedido'],['ped_excluir','Cancelar ou excluir pedido'],['anexar','Anexar documentos'],['baixa','Dar baixa de pagamento'],['cobrar','Cobrar o laboratório (mensagem)'],['rec_ver','Ver receitas'],['rec_gerar','Gerar receita e ajustar quantidades'],['rec_excluir','Excluir receita em rascunho'],['robos','Atualizar planilha e rastreio'],['valores','Ver valores em R$'],['cad_ver','Ver cadastros (unidades, pessoas, termos)'],['cad_editar','Editar cadastros'],['cad_juntar','Juntar pessoas repetidas'],['usr_ver','Ver usuários e perfis'],['usr_gerir','Gerenciar usuários e perfis'],['usr_vercomo','Ver como outra pessoa'],['ped_solicitar','Abrir solicitação de pedido (receita para o Compras)'],['ped_atender','Atender solicitação (enviar para assinar, devolver e criar o pedido)'],['notas','Ver notas fiscais e pedidos de venda'],['pagamentos','Ver pagamentos, parcelas e boletos'],
   ['doc_ver','Ver documentos regulatórios'],['doc_enviar','Enviar documentos (pela unidade)'],['doc_conferir','Conferir documentos'],['doc_gerir','Prazo, mensagens gerais, cartão CNPJ e contrato social'],['doc_consulta','Consulta (consultor externo)']].map(function(p){return {codigo:p[0],descricao:p[1]}}),
  perfis:[['Administrador','Tudo, em todos os módulos','admin',true,'anexar baixa cad_editar cad_juntar cad_ver cobrar doc_conferir doc_consulta doc_enviar doc_gerir doc_ver notas pagamentos ped_atender ped_criar ped_editar ped_excluir ped_solicitar ped_ver rec_excluir rec_gerar rec_ver robos usr_gerir usr_ver usr_vercomo valores',3,['Administrador']],
    ['Financeiro','Pagamentos e comprovantes (não vê receitas nem prescritores)','financeiro',true,'anexar baixa cobrar notas pagamentos ped_ver valores',0,['Financeiro']],
    ['RT (Responsável técnico)','Responsável técnico da unidade','unidade',true,'cad_ver doc_ver ped_atender ped_solicitar ped_ver rec_excluir rec_gerar rec_ver',2,['Responsável técnico']],
    ['Sócio','Consulta das próprias unidades e relatórios','socio',true,'anexar cad_ver doc_enviar doc_ver notas pagamentos ped_solicitar ped_ver rec_gerar rec_ver valores',17,['Diretor(a)','Sócio']],
    ['Superadministrador','Dono do sistema: todas as permissões, não muda e só ele altera outros superadministradores','operacoes',true,'anexar baixa cad_editar cad_juntar cad_ver cobrar doc_conferir doc_consulta doc_enviar doc_gerir doc_ver notas pagamentos ped_atender ped_criar ped_editar ped_excluir ped_solicitar ped_ver rec_excluir rec_gerar rec_ver robos usr_gerir usr_ver usr_vercomo valores',1,[]],
    ['Compras','Cria e edita pedidos, dá baixa e cobra o laboratório','compras',false,'anexar baixa cad_editar cad_juntar cad_ver cobrar notas pagamentos ped_atender ped_criar ped_editar ped_excluir ped_solicitar ped_ver rec_excluir rec_gerar rec_ver robos usr_gerir usr_ver valores',1,['Compras']],
    ['Gestor','Gerencia várias lojas: acompanha e anexa arquivos','gestora',false,'anexar cad_ver doc_enviar doc_ver ped_solicitar ped_ver rec_gerar rec_ver valores',1,['Gestor']],
    ['Profissional técnico','Profissional da unidade que pode fazer receita e anexar documentos','profissional',false,'anexar ped_solicitar ped_ver rec_excluir rec_gerar rec_ver',2,['Profissional técnico']],
    ['Consultor externo','Só a consulta de documentos (novo)','consultor',false,'doc_consulta',1,[]]].map(function(p,i){return {id:ID(9000+i),nome:p[0],descricao:p[1],chave:p[2],sistema:p[3],permissoes:p[4].split(' '),pessoas:p[5],cargos:p[6]}}),
  cargos:[],unidades:[],pode_gerir:true,pode_vercomo:true};

// ---------- imagem de exemplo para o visor de documentos ----------
function folha(nome){
  var c=document.createElement('canvas');c.width=794;c.height=1123;var g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,794,1123);g.fillStyle='#222';g.textAlign='center';g.font='bold 28px sans-serif';g.fillText('ARQUIVO',397,140);
  g.font='20px sans-serif';g.fillText(String(nome).replace(/\.pdf$/i,''),397,190);g.fillStyle='#ddd';for(var i=0;i<14;i++)g.fillRect(90,260+i*44,614-(i%3)*90,14);
  g.fillStyle='#888';g.font='16px sans-serif';g.fillText('Protótipo: o arquivo real abre aqui quando o módulo for ligado.',397,1000);
  return c.toDataURL('image/png');
}

// ---------- servidor simulado ----------
function quem(){var v=vc();return PESSOAS[v]||PESSOAS[EU_EMAIL]}
function escopo(p){return p.un?UN.filter(function(u){return p.un.indexOf(u.id)>=0}):UN}
function semObs(i){var o={};for(var k in i)if(k!=='obs_interna')o[k]=i[k];return o}
function pubU(u){return {id:u.id,nome:u.nome,cidade:u.cidade,uf:u.uf,razao_social:u.razao_social,cnpj:u.cnpj,responsavel:u.responsavel,email:u.email,whatsapp:u.whatsapp,prazo:u.prazo,enviado_em:u.enviado_em,ultimo_acesso:u.ultimo_acesso}}
var NADA='Protótipo: nada é gravado.';
function responde(fn,b){
  var p=quem(), conf=p.perm.indexOf('doc_conferir')>=0, un=escopo(p), ids={};un.forEach(function(u){ids[u.id]=1});
  if(fn==='pedidos-api'){
    if(b.acao==='sessao') return {email:vc()||EU_EMAIL,nome:p.nome,papel:p.papel,papeis:[p.papel],permissoes:p.perm,cadastros:p.perm.indexOf('cad_editar')>=0,receitas:false,pode_gravar:!vc(),trocar_senha:false,precisa_mfa:false,todas:!p.un,ver_como:vc()?{nome:p.nome}:null};
    if(b.acao==='unidades') return {unidades:un.map(function(u){return {id:u.id,nome:u.nome}})};
    if(b.acao==='inicio') return {cartoes:{},onde:{E:0,L:0,C:0,abertos:0,atrasados:0,recebidos:0,cancelados:0,etapas:[]},h7:HOJE,links:[]};
    return {itens:[],unidades:[],linhas:[],total:0};
  }
  if(fn==='documentos-api'){
    var ver=p.perm.indexOf('doc_ver')>=0||p.perm.indexOf('doc_consulta')>=0;
    if(!ver) return [403,{erro:'Seu acesso não inclui o módulo Documentos regulatórios.'}];
    if(b.acao==='painel') return {unidades:un.map(pubU),itens:itens.filter(function(i){return ids[i.unidade_id]}).map(function(i){return conf?i:semObs(i)}),arquivos:arquivos.filter(function(a){return ids[a.unidade_id]}),avisos:conf?avisos.filter(function(a){return ids[a.unidade_id]}):[],hoje:HOJE};
    if(b.acao==='ficha'){if(!ids[b.unidade_id])return [403,{erro:'Você não tem acesso a esta unidade.'}];var u=UN.filter(function(x){return x.id===b.unidade_id})[0];
      return {unidade:u,itens:itens.filter(function(i){return i.unidade_id===u.id}).map(function(i){return conf?i:semObs(i)}),arquivos:arquivos.filter(function(a){return a.unidade_id===u.id}),avisos:avisos.filter(function(a){return a.unidade_id===u.id}),historico:conf?hist.filter(function(h){return h.unidade_id===u.id}):[],conferir:conf,hoje:HOJE}}
    if(b.acao==='consulta'){var K=['contrato_social','alvara_func','inscricao_municipal','licenca_sanitaria','contrato'];return {unidades:un.map(pubU),itens:itens.filter(function(i){return ids[i.unidade_id]&&K.indexOf(i.item_key)>=0}).map(semObs),arquivos:arquivos.filter(function(a){return ids[a.unidade_id]&&K.indexOf(a.item_key)>=0}),hoje:HOJE}}
    if(b.acao==='arquivo'){var a=arquivos.filter(function(x){return x.id===b.arquivo_id})[0];if(!a)return [404,{erro:'Arquivo não encontrado.'}];return {url:folha(a.nome),nome:a.nome.replace(/\.pdf$/i,'.png')}}
    return [400,{erro:NADA}];
  }
  if(fn==='usuarios-api'){
    if(b.acao==='acesso_catalogo') return CAT;
    if(b.acao==='usuarios_lista') return {usuarios:Object.keys(PESSOAS).filter(function(e){return e!==EU_EMAIL}).map(function(e){var x=PESSOAS[e];return {email:e,nome:x.nome,ativo:true,perfis:x.perfis,n_un:x.un?x.un.length:null}})};
    return [400,{erro:NADA}];
  }
  return [400,{erro:NADA}];
}
var fetch0=window.fetch.bind(window);
window.fetch=function(url,op){
  url=String(url&&url.url||url);
  var m=/\/functions\/v1\/([a-z-]+)/.exec(url);
  if(!m) return fetch0(url,op);
  var b={};try{b=JSON.parse((op&&op.body)||'{}')}catch(e){}
  var r=responde(m[1],b), st=200; if(Array.isArray(r)){st=r[0];r=r[1]}
  return new Promise(function(ok){setTimeout(function(){ok(new Response(JSON.stringify(r),{status:st,headers:{'Content-Type':'application/json'}}))},120)});
};
// login simulado (o sistema real usa e-mail e senha)
var SESS={access_token:'prototipo',user:{id:'prototipo',email:EU_EMAIL,app_metadata:{}}};
window.supabase={createClient:function(){return {auth:{getSession:function(){return Promise.resolve({data:{session:SESS}})},onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}}},
  signOut:function(){return Promise.resolve({})},signInWithPassword:function(){return Promise.resolve({data:{session:SESS}})},mfa:{}},
  rpc:function(){return Promise.resolve({data:null,error:null})},from:function(){var q={select:function(){return q},eq:function(){return q},order:function(){return q},then:function(f){return Promise.resolve({data:[],error:null}).then(f)}};return q}}}};
if(!location.hash||location.hash==='#inicio') history.replaceState(null,'','#doc-inicio');
})();
