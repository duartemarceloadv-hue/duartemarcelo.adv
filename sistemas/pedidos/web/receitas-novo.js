/* Laboratórios › Receitas (05/12/2026): cada receita é o pedido de produtos de uma unidade (a unidade ou o Compras abre).
   Enquanto falta a receita assinada ela é um "pré-pedido": aparece transparente na lista de Pedidos e não entra em nenhum total.
   Junto ficam as solicitações de novo termo e os documentos da unidade. Servidor: função receitas-api. */
(function(){
"use strict";
// nome curto do laboratório na lista (o nome completo fica na dica): Centro Paulista vira CP, Injemed fica Injemed
function labCurto(n){return String(n||'—')}
var D=window.DH, M=D.MOD, $=function(s,r){return (r||document).querySelector(s)}, esc=D.esc;
function api(a,d){return D.api(a,d,D.recApi)}
function fmtN(v){return Number(v||0).toLocaleString('pt-BR')}
var ocupado=false;
function pesa(inputs){var t=0;inputs.forEach(function(i){[].forEach.call((i&&i.files)||[],function(f){t+=f.size})});return t>20*1024*1024}
var ST={antiga:['Sistema antigo','n','Só consulta'],arquivo:['Receita anexada ao pedido','i','Abrir o pedido para ver o arquivo'],rascunho:['Rascunho','n','Terminar e gerar a receita'],aguardando_assinatura:['Pré-pedido','a','Anexar a receita assinada ou cancelar'],devolvida:['Devolvida à unidade','d','Corrigir, assinar e anexar'],
  aberta:['Pré-pedido','a','Anexar a receita assinada ou cancelar'],assinada_recebida:['Pré-pedido','a','Anexar a receita assinada ou cancelar'],conferencia:['Em conferência','a','Compras: conferir a receita assinada e aprovar ou devolver'],pedido_criado:['Vinculada a pedido','s','—'],substituida:['Substituída','n','—'],cancelada:['Cancelada','n','—']};
var STT={documentos:['Falta enviar documentos','a','Unidade: preencher, anexar e enviar'],compras:['Com o Compras','i','Compras: aprovar o cadastro e fazer o termo'],laboratorio:['No laboratório','i','Compras: anexar o termo assinado'],concluido:['Concluído','s','—'],cancelado:['Cancelado','n','—']};
var TIPO={abertura:'Gerou a receita',devolucao:'Devolveu à unidade',resposta:'Respondeu',assinada:'Anexou a receita assinada',recebida:'Anexou a receita assinada',mensagem:'Mensagem',pedido:'Pedido criado',cancelamento:'Cancelou',aprovacao:'Conferiu e aprovou a receita',dispensa:'Dispensou a receita assinada'};
var est={lista:null,termos:null,busca:'',so:'',f:{lab:'',sit:'',de:'',ate:'',prod:''},ficha:null,form:null,termo:null};
function tela(){return $('#tela')}
function erroTela(x){if(x.status!==401&&x.status!==403)tela().innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
function bt(id,rot,cls){return '<button type="button" class="btn'+(cls?' '+cls:'')+'" id="'+id+'">'+esc(rot)+'</button>'}
function trilha(n){return '<nav class="migalha" aria-label="Caminho"><button type="button" data-ir="receitas">Receitas</button><span aria-hidden="true">›</span><span>'+esc(n)+'</span></nav>'}
function caixa(t,corpo){return '<section class="sec"><div class="sh"><h2>'+esc(t)+'</h2></div><div class="cp rc-cp">'+corpo+'</div></section>'}
function lerArquivos(inp){
  var l=[].slice.call((inp&&inp.files)||[]);
  if(l.length>5) return Promise.reject(new Error('Anexe no máximo 5 arquivos.'));
  return Promise.all(l.map(function(f){
    if(f.size>10*1024*1024) return Promise.reject(new Error('O arquivo '+f.name+' passa de 10 MB.'));
    return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok({nome:f.name,base64:String(r.result).replace(/^data:[^,]*,/,'')})};r.onerror=function(){no(new Error('Não consegui ler o arquivo.'))};r.readAsDataURL(f)});
  }));
}
function campoArq(id){return '<input class="ent" type="file" id="'+id+'" accept=".pdf,.jpg,.jpeg,.png" multiple>'}
function ver(id,nome){return '<button type="button" class="btn sm" data-rc-arq="'+esc(id)+'">'+esc(nome)+'</button>'}
function abrirArq(id){D.abrirArquivo(id,function(i){return api('arquivo',{arquivo_id:i})})}
function abrirDocArq(id){D.abrirArquivo(id,function(i){return api('arquivo',{doc_arquivo_id:i})})}

/* ---------- lista ---------- */
var ANDA={rascunho:'pedido em rascunho',laboratorio:'no laboratório',caminho:'a caminho',recebido:'recebido na unidade',cancelado:'pedido cancelado'};
function grupo(x){
  if(x.estado==='substituida') return 'substituida';
  if(x.estado==='cancelada') return 'cancelada';
  if(x.estado==='pedido_criado'||x.estado==='arquivo') return 'vinculada';
  if(x.estado==='antiga') return x.cancelada?'cancelada':(x.pedido_id?'vinculada':'pendente');
  return 'pendente';
}
var GRUPOS=[['','Todas'],['pendente','Pendentes de ação'],['vinculada','Vinculadas a pedido'],['substituida','Substituídas'],['cancelada','Canceladas']];
// [selo, o que fazer]
function situacao(x){
  var g=grupo(x), s=ST[x.estado]||[x.estado,'n','—'];
  if(g==='vinculada'){var a=ANDA[x.andamento]||'';return [[('Vinculada'+(a?' · '+a:'')),x.andamento==='cancelado'?'d':'s'],x.andamento==='rascunho'?'Compras: enviar o pedido ao laboratório':'—']}
  if(x.estado==='antiga') return g==='cancelada'?[['Cancelada','n'],'—']:[['Sem pedido','a'],'Compras: ligar a um pedido ou cancelar'];
  if(g==='substituida') return [['Substituída'+(x.nova_num?' por REC-'+String(x.nova_num).padStart(4,'0'):''),'n'],'—'];
  return [s,(x.substitui?'Substituta: ':'')+s[2]];
}
function telaLista(){
  var d=est.lista;
  var h=D.titulo('Receitas',d&&d.pode_abrir?'<button type="button" class="btn pri" id="novo">Novo pedido</button>'+' '+bt('rc-termo-novo','Solicitar novo termo'):'','Gerar a receita cria um pré-pedido. Com a receita assinada anexada, o Compras confere; aprovada, ela vira pedido.');
  var f=est.f, itens=d?d.itens:[];
  var labs=[],prods=[]; itens.forEach(function(x){if(x.lab&&labs.indexOf(x.lab)<0)labs.push(x.lab);String(x.produtos||'').split(' · ').forEach(function(n){if(n&&prods.indexOf(n)<0)prods.push(n)})}); prods.sort();
  var sel=function(k,rot,ops){return D.campo(rot,'<select class="sel" data-rcf="'+k+'">'+D.opt('','Todos',f[k])+ops.map(function(o){return D.opt(o[0],o[1],f[k])}).join('')+'</select>')};
  var igual=function(a){return a.map(function(x){return [x,x]})};
  h+='<div class="filtros"><input class="sel" id="rc-busca" type="search" placeholder="Buscar nº, unidade, pessoa, produto… (use ; para vários)" value="'+esc(est.busca)+'">'+
    sel('lab','Laboratório',igual(labs))+
    D.campo('De','<input class="sel" type="date" data-rcf="de" value="'+esc(f.de)+'">')+D.campo('até','<input class="sel" type="date" data-rcf="ate" value="'+esc(f.ate)+'">')+sel('prod','Produto',igual(prods))+
    (est.so?'<span class="selo i">'+SO[est.so][0]+'</span>'+bt('rc-todas','Mostrar todas'):'')+'</div>';
  if(!d) return h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';
  h+='<div class="acoes-f rc-grupos" role="group" aria-label="Situação">'+GRUPOS.map(function(g){var n=itens.filter(function(x){return !g[0]||grupo(x)===g[0]}).length;return '<button type="button" class="btn sm'+((f.sit||'')===g[0]?' pri':'')+'" data-rc-grupo="'+g[0]+'">'+g[1]+' ('+n+')</button>'}).join('')+'</div>';
  var l=d.itens.filter(function(x){var dia=String(x.aberta_em).slice(0,10);return (!est.so||SO[est.so][1](x))&&(!f.lab||x.lab===f.lab)&&(!f.sit||grupo(x)===f.sit)&&(!f.de||dia>=f.de)&&(!f.ate||dia<=f.ate)&&(!f.prod||String(x.produtos||'').split(' · ').indexOf(f.prod)>=0)});
  // só aparece em "Pendentes de ação"; vale para as antigas que os filtros e a busca estão mostrando
  if(d.atende&&f.sit==='pendente'&&l.some(function(x){return x.estado==='antiga'})) h+='<div class="acoes-f">'+bt('rc-canc-lote','Cancelar antigas sem pedido','perigo')+'</div>';
  if(est.so!=='termos'){
  h+='<div class="tabela cartoes rc-lista"><table><thead><tr><th>Nº</th><th>Data</th><th>Unidade</th><th>Aberta por</th><th>Laboratório</th><th>Produtos</th><th class="r">Unidades</th><th>Situação</th><th>Pedido</th><th>O que fazer</th></tr></thead><tbody>';
  if(!l.length) h+='<tr><td colspan="10" class="vazio">Nenhuma receita'+(est.so||f.sit||f.lab||f.de||f.ate||f.prod?' com esses filtros':' ainda')+'.</td></tr>';
  l.sort(function(a,b){return (grupo(b)==='pendente'?1:0)-(grupo(a)==='pendente'?1:0)});
  l.forEach(function(x){var st=situacao(x), s=st[0];
    h+='<tr class="lp" '+(x.estado==='arquivo'?'data-p="':'data-rc="')+esc(x.id)+'" tabindex="0"><td class="c1"><b class="dh">'+esc(x.numero)+'</b></td><td class="cl num">'+D.dt(x.aberta_em)+'</td><td class="cl">'+esc(x.un)+'</td><td class="cl">'+esc(x.por)+'</td><td class="cl" title="'+esc(x.lab||'')+'">'+esc(labCurto(x.lab))+'</td>'+
      '<td class="cl" title="'+esc((x.produtos||'')+(x.nomes?' | '+x.nomes:''))+'"><span class="rc-corta">'+(x.pacientes?'<b>'+D.plural(x.pacientes,'paciente','pacientes')+'</b> · ':'')+esc(x.produtos||'—')+'</span></td><td class="cl r num">'+fmtN(x.qtd)+'</td><td class="cl">'+D.tag(s)+'</td><td class="cl">'+(x.pedido_id?esc(x.pedido_num||'rascunho'):esc(x.pedido_num||'—'))+'</td><td class="cl">'+esc(st[1])+'</td></tr>'});
  h+='</tbody></table></div>';
  }
  var t=est.termos;
  if(t&&t.itens.length&&(!est.so||est.so==='termos')){
    h+='<section class="sec"><div class="sh"><h2>Termos a regularizar</h2><span class="q">não bloqueiam o pedido</span></div><div class="tabela cartoes"><table><thead><tr><th>Nº</th><th>Unidade</th><th>Quem vai assinar</th><th>Aberta em</th><th>Situação</th><th>O que fazer</th></tr></thead><tbody>';
    t.itens.forEach(function(x){var s=STT[x.estado];h+='<tr class="lp" data-rc-termo="'+esc(x.id)+'" tabindex="0"><td class="c1"><b class="dh">'+esc(x.numero)+'</b></td><td class="cl">'+esc(x.un)+'</td><td class="cl">'+esc(x.rt)+'</td><td class="cl num">'+D.dt(x.aberto_em)+'</td><td class="cl">'+D.tag(s)+'</td><td class="cl">'+esc(s[2])+'</td></tr>'});
    h+='</tbody></table></div></section>';
  }
  return h;
}
function buscar(){
  [].forEach.call(document.querySelectorAll('.rc-lista tbody tr.lp'),function(tr){tr.classList.toggle('rc-fora',!!est.busca&&!D.acha(est.busca,{t:tr.textContent+' '+[].map.call(tr.querySelectorAll('[title]'),function(x){return x.title}).join(' ')}))});
}
var SO={unidade:['Mostrando só os pré-pedidos aguardando a receita assinada',function(x){return !x.substitui&&!x.pedido_id&&(x.estado==='aguardando_assinatura'||x.estado==='devolvida')}],
  conferencia:['Mostrando só os pré-pedidos em conferência',function(x){return x.estado==='conferencia'}],
  pre:['Mostrando só os pré-pedidos',function(x){return !x.substitui&&!x.pedido_id&&(x.estado==='aguardando_assinatura'||x.estado==='devolvida'||x.estado==='conferencia')}],
  termos:['Mostrando só os termos a regularizar',function(){return false}]};
function pintaLista(){tela().innerHTML=telaLista();buscar()}
async function abrirLista(){
  // cartão ou link que trouxe para cá: a lista abre só com aquelas pendências (pedido do dono, 10/12/2026)
  var f=D.estado.solFiltro; D.estado.solFiltro=''; est.so=SO[f]?f:'';
  // mantém a lista na tela enquanto atualiza (só esvazia se mudou a unidade)
  if(est.listaUn!==D.estado.unidade){est.lista=null;est.listaUn=D.estado.unidade} pintaLista();
  try{var r=await Promise.all([api('lista',{unidade_id:D.estado.unidade}),api('termo_lista',{unidade_id:D.estado.unidade})]);est.lista=r[0];est.termos=r[1];if(D.estado.tela==='receitas')pintaLista()}catch(x){erroTela(x)}
}

/* ---------- nova / alterar ---------- */
function entra(t,hash,sem){D.estado.tela=t;D.estado.menu='receitas';D.marcaMenu();if(!sem)D.navega(hash);window.scrollTo(0,0)}
async function abrirForm(id,unPre){
  entra('rec','#rec/'+(id||'nova'),true); tela().innerHTML='<p class="vazio">Carregando…</p>';
  try{
    var f=id?await api('ficha',{id:id}):null;
    var un=f?f.receita.unidade_id:(unPre||D.estado.unidade||'');
    var o=await api('opcoes',{unidade_id:un||null});
    if(!un&&o.unidades.length===1){un=o.unidades[0].id;o=await api('opcoes',{unidade_id:un})}
    var q={}; if(f) f.itens.forEach(function(i){q[i.id]=i.qtd});
    var pac=f&&f.pacientes&&f.pacientes.length?f.pacientes.map(function(p){var m={};p.itens.forEach(function(i){m[i.id]=i.por});return {nome:p.nome,sessoes:p.sessoes,q:m,aberto:false}}):null;
    est.form={tipo:pac?'pac':'un',pac:pac||[pacienteNovo()],id:id||null,un:un,lab:f?f.receita.lab:'',rt:f?(f.receita.rt_id||''):'',o:o,q:q,numero:f?f.receita.numero:'',estado:f?f.receita.estado:''}; pintaForm();
  }catch(x){erroTela(x)}
}
function pacienteNovo(base){return {nome:'',sessoes:base?base.sessoes:1,q:base?Object.assign({},base.q):{},aberto:true}}
function prodsLab(){var f=est.form;return f.o.produtos.filter(function(p){return p.lab===f.lab})}
function unidadesDe(pac){var n=0;prodsLab().forEach(function(p){n+=(+pac.q[p.id]||0)});return n}
function quantidade(p){var f=est.form;if(f.tipo!=='pac')return +f.q[p.id]||0;return f.pac.reduce(function(t,x){return t+(+x.q[p.id]||0)},0)}
function resumoPac(x){var n=unidadesDe(x);return (x.nome.trim()||'sem nome')+' · '+(+x.sessoes||0)+' sessão(ões) · '+fmtN(n)+' unidades'}
function lotes(){var f=est.form,m=f.o.max_pacientes||30;return Math.max(1,Math.ceil(f.pac.length/m))}
function formPacientes(){
  var f=est.form, m=f.o.max_pacientes||30;
  var h='<p class="nota">Uma receita por paciente, cada uma assinada. Cada lote vira um pedido e aceita até '+m+' pacientes'+(f.id?'':'; acima disso o sistema abre outro lote')+'.</p>';
  f.pac.forEach(function(x,k){
    h+='<details class="rc-pac" data-pac="'+k+'"'+(x.aberto?' open':'')+'><summary><b>Paciente '+(k+1)+'</b> <span class="rc-pac-res">'+esc(resumoPac(x))+'</span></summary>'+
      '<div class="rc-pac-cab"><label>Nome do paciente<input class="ent rc-pn" maxlength="120" autocomplete="off" data-k="'+k+'" value="'+esc(x.nome)+'"></label>'+
      '<label>Sessões<input class="ent rc-ps" type="number" min="1" max="100" step="1" inputmode="numeric" data-k="'+k+'" value="'+esc(x.sessoes)+'" title="Só informação da receita: não multiplica as quantidades"></label></div>'+
      '<div class="tabela sem-borda rc-prod"><table data-funil="nao"><thead><tr><th>Produto</th><th class="r">Quantidade</th></tr></thead><tbody>'+
      prodsLab().map(function(p){return '<tr><td>'+esc(p.nome)+'</td><td class="r"><input class="ent rc-q rc-pq" type="number" min="0" step="1" inputmode="numeric" data-k="'+k+'" data-pid="'+esc(p.id)+'" value="'+esc(x.q[p.id]||'')+'" aria-label="'+esc(p.nome)+'"></td></tr>'}).join('')+
      '</tbody></table></div>'+(f.pac.length>1?'<button type="button" class="btn sm" data-rc-tira="'+k+'">Retirar este paciente</button>':'')+'</details>';
  });
  return h+'<div class="acoes-f">'+bt('rc-pac-mais','Adicionar paciente')+bt('rc-pac-igual','Adicionar com os mesmos produtos')+'</div>';
}
function totalForm(){
  var f=est.form,n=0,v=0;
  f.o.produtos.forEach(function(p){if(p.lab!==f.lab)return;var q=quantidade(p);if(q>0){n+=q;v+=q*(p.preco||0)}});
  if(semValores()) v=null;
  var e=$('#rc-total'); if(e) e.textContent=(f.tipo==='pac'?D.plural(f.pac.length,'paciente','pacientes')+(lotes()>1?' em '+lotes()+' lotes':'')+' · ':'')+fmtN(n)+' unidades · '+D.R(v);
  if(f.tipo==='pac') [].forEach.call(document.querySelectorAll('.rc-pac'),function(d){var x=f.pac[+d.dataset.pac];if(x)$('.rc-pac-res',d).textContent=resumoPac(x)});
}
function pintaForm(){
  var f=est.form,o=f.o,u=o.unidade;
  var h=trilha(f.numero||'Nova receita')+D.titulo(f.numero?'Alterar '+f.numero:'Nova receita','',f.numero?'Altere o que precisar: unidade, laboratório, quem assina, pacientes e quantidades. Ao salvar, a receita precisa ser assinada de novo.':'Digite só as quantidades. Unidade, CNPJ, quem assina, data e preços o sistema preenche.');
  if(!f.id) h+='<div class="acoes-f" role="group" aria-label="Tipo de receita">'+bt('rc-tipo-un','Da unidade',f.tipo==='un'?'pri':'')+bt('rc-tipo-pac','Por paciente',f.tipo==='pac'?'pri':'')+'</div>';
  var cab=D.campoD('Unidade','<select class="ent" id="rc-un">'+D.opt('','— escolha —',f.un)+o.unidades.map(function(x){return D.opt(x.id,x.nome,f.un)}).join('')+'</select>');
  var labs=[]; o.produtos.forEach(function(p){if(!labs.some(function(l){return l.id===p.lab}))labs.push({id:p.lab,nome:p.lab_nome})});
  cab+=D.campoD('Laboratório','<select class="ent" id="rc-lab">'+D.opt('','— escolha —',f.lab)+labs.map(function(l){return D.opt(l.id,l.nome,f.lab)}).join('')+'</select>');
  if(u) cab+='<dl class="kv kv3">'+D.kvi('CNPJ',esc(u.cnpj||'não cadastrado'))+D.kvi('Data',D.dt(o.hoje))+'</dl>';
  if(u&&f.lab){
    if(!u.rts.some(function(r){return r.id===f.rt})) f.rt=u.padrao[f.lab]||'';
    cab+=D.campoD('Quem assina (responsável técnica)','<select class="ent" id="rc-rt">'+D.opt('','— escolha —',f.rt)+u.rts.map(function(r){return D.opt(r.id,r.nome,f.rt)}).join('')+'</select>')+'<div class="acoes-f">'+bt('rc-nova-rt','Nova RT: cadastrar e solicitar termo')+'</div>';
    if(f.lab==='CP'&&f.rt) cab+=u.com_termo.indexOf(f.rt)>=0?'<p>'+D.tag(['Tem termo desta unidade','s'])+'</p>':'<p>'+D.tag(['Sem termo','a'])+' Ao gerar, abre a solicitação de novo termo. O pedido não é bloqueado.</p>';
  }
  h+=caixa('Unidade, laboratório e quem assina',cab);
  if(!f.un||!f.lab){tela().innerHTML=h;return}
  var tab='<div class="tabela sem-borda rc-prod"><table data-funil="nao"><thead><tr><th>Produto</th><th class="r">Média por mês (3 meses)</th><th class="r">Quantidade</th></tr></thead><tbody>'+
    o.produtos.filter(function(p){return p.lab===f.lab}).map(function(p){
      return '<tr><td>'+esc(p.nome)+'</td><td class="r num">'+(u&&u.media[p.id]?u.media[p.id]:'—')+'</td><td class="r"><input class="ent rc-q" type="number" min="0" step="1" inputmode="numeric" data-rcq="'+esc(p.id)+'" value="'+esc(f.q[p.id]||'')+'" aria-label="Quantidade de '+esc(p.nome)+'"></td></tr>'}).join('')+'</tbody></table></div>';
  h+=caixa(f.tipo==='pac'?'Pacientes':'Produtos',(f.tipo==='pac'?formPacientes():tab)+'<p class="rc-tot">Total: <b id="rc-total"></b></p>');
  h+='<div class="acoes-f">'+bt('rc-gerar','Gerar receita (pré-pedido)','pri')+(!f.estado||f.estado==='rascunho'?bt('rc-rascunho','Salvar rascunho'):'')+bt('rc-assinada','Já está assinada: anexar e criar o pedido')+bt('rc-voltar','Voltar','rc-fim')+'</div>';
  tela().innerHTML=h; totalForm();
}
async function salvar(modo,arquivos,botao){
  var f=est.form;
  if(f.tipo==='pac') return salvarPacientes(modo,arquivos,botao);
  var itens=Object.keys(f.q).filter(function(k){return +f.q[k]>0&&f.o.produtos.some(function(p){return p.id===k&&p.lab===f.lab})}).map(function(k){return {id:k,qtd:+f.q[k]}});
  if(ocupado) return; ocupado=true;
  var rot=botao.textContent; botao.disabled=true; botao.textContent='Gravando…';
  try{
    var r=await api('salvar',{id:f.id,unidade_id:f.un,rt_id:f.rt||null,modo:modo,itens:itens,arquivos:arquivos});
    D.fecharDlg(); D.avisar(r.mensagem); abrirFicha(r.id);
  }catch(x){botao.disabled=false;botao.textContent=rot;if($('#dlg-erro'))D.erroDlg(x);else D.avisar(x.message)}
  ocupado=false;
}

// por paciente: um envio por lote
async function salvarPacientes(modo,arquivos,botao){
  var f=est.form, m=f.o.max_pacientes||30, ids=prodsLab().map(function(p){return p.id});
  var pac=f.pac.map(function(x){return {nome:x.nome.trim(),sessoes:+x.sessoes,itens:ids.filter(function(i){return +x.q[i]>0}).map(function(i){return {id:i,por:+x.q[i]}})}});
  var falha='';
  pac.some(function(x,k){falha=!x.nome?'Paciente '+(k+1)+': digite o nome.':(!(x.sessoes>=1)?'Paciente '+(k+1)+': informe as sessões.':(!x.itens.length?'Paciente '+(k+1)+': escolha os produtos.':''));return !!falha});
  if(!falha&&modo==='assinada'&&pac.length>m) falha='Para anexar já assinada, faça um lote de cada vez (até '+m+' pacientes).';
  if(falha){if($('#dlg-erro'))D.erroDlg(falha);else D.avisar(falha);return}
  if(ocupado) return; ocupado=true;
  var rot=botao.textContent; botao.disabled=true; botao.textContent='Gravando…';
  var feitos=0, r=null, total=pac.length;
  try{
    while(feitos<total){
      // só o primeiro lote regrava a receita aberta; os demais viram receitas novas (senão cada lote apagava o anterior)
      r=await api('salvar',{id:feitos?undefined:f.id,unidade_id:f.un,rt_id:f.rt||null,modo:modo,pacientes:pac.slice(feitos,feitos+m),arquivos:arquivos});
      feitos+=m;
    }
    D.fecharDlg();
    if(total>m){D.avisar(Math.ceil(total/m)+' lotes criados.');D.ir('receitas')}else{D.avisar(r.mensagem);abrirFicha(r.id)}
  }catch(x){
    botao.disabled=false;botao.textContent=rot;
    // o que já foi gravado sai do formulário, para não gravar duas vezes
    if(feitos){f.pac.splice(0,feitos);pintaForm();D.avisar('Gravei os primeiros '+feitos+' pacientes. O restante falhou: '+x.message)}
    else if($('#dlg-erro'))D.erroDlg(x);else D.avisar(x.message);
  }
  ocupado=false;
}

// antes de gerar: mostra o que vai sair na receita; só grava quando a pessoa confirma
function conferir(){
  var f=est.form,o=f.o,u=o.unidade, nome=function(l,id){return (l.filter(function(x){return x.id===id})[0]||{}).nome||'—'};
  var prods=prodsLab(), falha='';
  if(f.tipo==='pac') f.pac.some(function(x,k){falha=!x.nome.trim()?'Paciente '+(k+1)+': digite o nome.':(!(+x.sessoes>=1)?'Paciente '+(k+1)+': informe as sessões.':(!unidadesDe(x)?'Paciente '+(k+1)+': escolha os produtos.':''));return !!falha});
  var itens=prods.filter(function(p){return quantidade(p)>0});
  if(!falha&&!itens.length) falha='Digite a quantidade de pelo menos um produto.';
  if(!falha&&!f.rt) falha='Escolha quem assina.';
  if(falha){D.avisar(falha);return}
  var n=0,v=0;
  var tab=function(linhas){return '<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Produto</th><th class="r">Quantidade</th></tr></thead><tbody>'+linhas+'</tbody></table></div>'};
  var linha=function(nm,q){return '<tr><td>'+esc(nm)+'</td><td class="r num">'+fmtN(q)+'</td></tr>'};
  var soma=itens.map(function(p){var q=quantidade(p);n+=q;v+=q*(p.preco||0);return linha(p.nome,q)}).join('');
  if(semValores()) v=null;
  var pac=f.tipo!=='pac'?'':f.pac.map(function(x,k){return '<p><b>'+(k+1)+'. '+esc(x.nome.trim())+'</b> · '+(+x.sessoes)+' sessão(ões)</p>'+tab(prods.filter(function(p){return +x.q[p.id]>0}).map(function(p){return linha(p.nome,+x.q[p.id])}).join(''))}).join('');
  D.abrirDlg('Conferir antes de gerar','<form id="f-rc-conf" novalidate><div class="dlg-corpo"><dl class="kv">'+D.kvi('Unidade',esc(nome(o.unidades,f.un)))+D.kvi('CNPJ',esc(u.cnpj||'não cadastrado'))+D.kvi('Laboratório',esc(prods[0].lab_nome))+D.kvi('Quem assina',esc(nome(u.rts,f.rt)))+D.kvi('Data',D.dt(o.hoje))+'</dl>'+
    (pac?pac+'<p><b>Soma do'+(lotes()>1?'s '+lotes()+' lotes':' lote')+'</b></p>':'')+tab(soma)+'<p class="rc-tot">Total: <b>'+fmtN(n)+' unidades · '+D.R(v)+'</b></p><p class="nota">Nada foi gravado ainda. Para corrigir, feche esta janela.</p>'+D.rodapeDlg('Confirmar e gerar'));
}

/* ---------- ficha ---------- */
async function abrirFicha(id,sem){
  entra('rec','#rec/'+id,sem); tela().innerHTML='<p class="vazio">Carregando…</p>';
  try{est.ficha=await api('ficha',{id:id});est.form=null;pintaFicha()}catch(x){erroTela(x)}
}
function pintaFicha(){
  var f=est.ficha,r=f.receita,p=f.pode,s=ST[r.estado]||[r.estado,'n','—'];
  var pre=r.estado==='aguardando_assinatura'||r.estado==='devolvida'||r.estado==='conferencia';
  var h=trilha(r.numero)+D.titulo('Receita '+r.numero,'',esc(r.un)+' · '+esc(r.lab_nome)+' · aberta por '+esc(r.por)+' em '+D.dt(r.aberta_em));
  var topo='<p>'+D.tag(s)+(s[2]!=='—'?' <b>'+esc(s[2])+'</b>':'')+'</p><dl class="kv kv3">'+D.kvi('CNPJ',esc(r.cnpj||'não cadastrado'))+D.kvi('Quem assina',esc(r.assinante||'ninguém cadastrado'))+(r.pedido_id||r.pedido_num?D.kvi('Pedido',esc(r.pedido_num||'rascunho')+(r.pedido_id?(r.estado!=='pedido_criado'&&r.estado!=='substituida'?' <span class="fraco">(gerado com a receita dispensada)</span>':''):' <span class="fraco">(número reservado; o pedido nasce quando o Compras aprovar a receita assinada)</span>')):'')+'</dl>';
  if(r.pedido_id&&f.andamento) topo+='<p>Pedido: <b>'+esc(ANDA[f.andamento]||'')+'</b></p>';
  if(f.substitui) topo+='<p>Substitui a '+bt('rc-ver-ant',f.substitui.numero,'sm')+' · justificativa: '+esc(f.substitui.motivo||'')+'</p>';
  if(f.substituta) topo+='<div class="alerta">'+(r.estado==='substituida'?'Substituída por ':'Substituição em andamento: ')+bt('rc-ver-nova',f.substituta.numero,'sm')+' · justificativa: '+esc(f.substituta.motivo||'')+'</div>';
  if(r.cancelada_motivo) topo+='<div class="alerta">Cancelada: '+esc(r.cancelada_motivo)+'</div>';
  var ac='';
  if(p.reativar) ac+=bt('rc-reativar','Reativar receita','pri');
  if(p.aprovar) ac+=bt('rc-aprovar','Aprovar e abrir o pedido','pri');
  if(p.assinada) ac+=bt('rc-anexar','Anexar receita assinada',r.estado==='rascunho'?'':'pri');
  if(r.pedido_id) ac+=bt('rc-pedido','Abrir o pedido',r.estado==='pedido_criado'?'pri':'');
  if(r.pedido_id&&r.estado!=='cancelada'&&D.botoesResumo) ac+=D.botoesResumo(r.pedido_id);
  if(p.documento) ac+=bt('rc-pdf','Baixar PDF')+bt('rc-docx','Baixar Word');
  if(p.editar) ac+=bt('rc-editar','Editar receita');
  if(p.reabrir) ac+=bt('rc-reabrir','Editar receita');
  if(p.substituir) ac+=bt('rc-substituir','Substituir receita');
  if(p.devolver) ac+=bt('rc-devolver','Devolver à unidade');
  if(p.dispensar) ac+=bt('rc-dispensar','Gerar pedido sem a receita');
  if(p.mensagem) ac+=bt('rc-msg','Escrever mensagem');
  if(p.cancelar) ac+=bt('rc-cancelar',pre?'Cancelar pré-pedido':'Cancelar receita','perigo rc-fim');
  if(r.estado==='antiga') topo='<p>'+D.tag(s)+' Receita do mês '+esc(r.numero)+' · situação no antigo: '+esc(r.situacao_antiga||'—')+'. </p>'+(r.cancelada_motivo?'<div class="alerta">Cancelada: '+esc(r.cancelada_motivo)+'</div>':'')+'<dl class="kv kv3">'+D.kvi('CNPJ',esc(r.cnpj||'não cadastrado'))+D.kvi('Quem assinava',esc(r.assinante||'não informado'))+D.kvi('Pedido',r.pedido_id?esc(r.pedido_num||'sem número'):'não ligado'+(r.pedido_num?' (no antigo constava '+esc(r.pedido_num)+')':''))+'</dl>'+'<div class="acoes-f">'+(r.pedido_id?bt('rc-pedido','Abrir o pedido','pri'):'')+(f.pode.ligar?bt('rc-ligar','Ligar a um pedido','pri'):'')+(f.pode.cancelar_antiga?bt('rc-canc-ant','Cancelar receita','perigo'):'')+(f.pode.reativar?bt('rc-reat-ant','Reativar receita','pri'):'')+(f.pode.fluxo?bt('rc-fluxo','Fazer o pedido','pri'):'')+(f.pode.desligar?bt('rc-desligar','Desfazer ligação'):'')+(f.arquivos||[]).map(function(a){return ver(a.id,a.nome)}).join('')+'</div>'+(r.pedido_id&&!(f.arquivos||[]).length?'<p class="fraco">O pedido ainda não tem a receita assinada anexada.</p>':'');
  h+=caixa('Situação',topo+'<div class="acoes-f">'+ac+'</div>');
  var tot=0,n=0;
  var linhas=f.itens.map(function(i){tot+=i.qtd*(i.preco||0);n+=i.qtd;return '<tr><td>'+esc(i.nome)+'</td><td class="r num">'+fmtN(i.qtd)+'</td></tr>'}).join('');
  if(semValores()) tot=null;
  if(f.qtd_pacientes){
    var nomes={};f.itens.forEach(function(i){nomes[i.id]=i.nome});
    h+=caixa('Pacientes ('+f.qtd_pacientes+')',f.pacientes.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Paciente</th><th class="r">Sessões</th><th>Produtos</th></tr></thead><tbody>'+f.pacientes.map(function(x){return '<tr><td>'+esc(x.nome)+'</td><td class="r num">'+x.sessoes+'</td><td>'+x.itens.map(function(i){return '<div>'+esc(nomes[i.id]||'')+': '+fmtN(i.por)+'</div>'}).join('')+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="fraco">Os nomes são visíveis só para a unidade e o Compras.</p>');
  }
  h+=caixa(f.qtd_pacientes?'Soma dos produtos':'Produtos','<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Produto</th><th class="r">Quantidade</th></tr></thead><tbody>'+linhas+'</tbody></table></div><p class="rc-tot">Total: <b>'+fmtN(n)+' unidades · '+D.R(tot)+'</b></p>');
  var m=f.msgs.map(function(x){return '<div class="so-msg"><div class="so-cab"><b>'+esc(TIPO[x.tipo]||x.tipo)+'</b> · '+esc(x.autor)+' · '+D.dtHora(x.em)+'</div>'+(x.texto?'<p>'+esc(x.texto).replace(/\n/g,'<br>')+'</p>':'')+(x.arquivos.length?'<div class="acoes-f">'+x.arquivos.map(function(a){return ver(a.id,a.nome)}).join('')+'</div>':'')+'</div>'}).join('');
  if(r.estado!=='antiga') h+=caixa('Conversa e arquivos',m||'<p class="fraco">Nada ainda.</p>');
  tela().innerHTML=h;
}
var DLG={assinada:['Anexar receita assinada','Anexe a receita assinada (PDF, JPG ou PNG). Ela vai para a conferência do Compras; aprovada, o pedido é liberado.',false,true,'Anexar'],
  aprovar:['Aprovar a receita','Confirme que a receita assinada confere com a digitada: produtos, quantidades, pacientes e quem assina. O pedido é liberado e a ficha dele abre.',false,false,'Aprovar e abrir o pedido'],
  reativar:['Reativar receita','A receita volta a valer: a gerada volta a pré-pedido, aguardando a receita assinada; o rascunho volta a rascunho. A justificativa fica registrada.',true,false,'Reativar'],
  dispensar:['Gerar pedido sem a receita','O pedido nasce em rascunho agora, sem a receita assinada. O envio ao laboratório só é liberado com a receita assinada anexada e aprovada.',false,false,'Gerar o pedido'],devolver:['Devolver à unidade','Escreva o que precisa ser corrigido.',true,false,'Devolver'],
  mensagem:['Escrever mensagem','A mensagem fica registrada na receita.',false,false,'Enviar'],cancelar:['Cancelar','Escreva o motivo.',true,false,'Confirmar cancelamento']};
var acao='';
function dialogo(k){
  acao=k; var c=DLG[k];
  // regra do dono (12/12/2026): receita cancelada cancela o pedido ligado a ela
  if(k==='cancelar'&&est.ficha&&est.ficha.receita&&est.ficha.receita.estado==='pedido_criado') c=['Cancelar','Escreva o motivo. O pedido ligado a esta receita também será cancelado.',true,false,'Confirmar cancelamento'];
  D.abrirDlg(c[0],'<form id="f-rc" novalidate><div class="dlg-corpo"><p class="nota">'+esc(c[1])+'</p>'+D.campoD((k==='dispensar'?'Observação':k==='reativar'?'Justificativa':'Mensagem')+(c[2]?'':' (opcional)'),'<textarea class="ent" id="rc-txt" maxlength="2000"></textarea>')+(k==='cancelar'||k==='aprovar'||k==='dispensar'||k==='reativar'?'':D.campoD('Arquivo'+(c[3]?'':' (opcional)'),campoArq('rc-arqs')))+D.rodapeDlg(c[4]));
}
async function enviaAcao(){
  var b=$('#f-rc button[type=submit]'),rot=b.textContent; b.disabled=true;
  try{
    var r=await api('acao',{id:est.ficha.receita.id,tipo:acao,texto:$('#rc-txt').value,arquivos:await lerArquivos($('#rc-arqs'))});
    D.fecharDlg(); D.avisar(r.mensagem); pre=null;
    if(acao==='aprovar'&&r.pedido_id) D.abrirFicha(r.pedido_id); else abrirFicha(est.ficha.receita.id,true);
  }catch(x){b.disabled=false;b.textContent=rot;D.erroDlg(x)}
}
function script(src,pronto){return pronto()?Promise.resolve():new Promise(function(ok,no){var s=document.createElement('script');s.src=src;s.onload=function(){ok()};s.onerror=function(){no(new Error('Não consegui carregar '+src+'. Recarregue a página.'))};document.head.appendChild(s)})}
async function documento(fmt,botao){
  var rot=botao.textContent; botao.disabled=true; botao.textContent='Gerando…';
  try{
    var d=await api('documento',{id:est.ficha.receita.id});
    await script('receita-doc.js',function(){return !!D.receitaDoc});
    if(fmt==='pdf'){await script('vendor/jspdf-2.5.1.umd.min.js',function(){return !!(window.jspdf&&window.jspdf.jsPDF)});D.receitaDoc.baixarPdf(d)}
    else{await script('vendor/docx-8.5.0.umd.js',function(){return !!window.docx});await D.receitaDoc.baixarDocx(d)}
  }catch(x){D.avisar(x.message)}
  botao.disabled=false; botao.textContent=rot;
}

/* ---------- ligar receita antiga a um pedido, comparando produto a produto ---------- */
var lig=null;
function compara(rec,itens){
  var m={}; rec.forEach(function(x){m[x.nome]=[x.qtd,0]}); itens.forEach(function(x){(m[x.nome]=m[x.nome]||[0,0])[1]=x.qtd});
  var l=Object.keys(m).sort().map(function(n){return {nome:n,r:m[n][0],p:m[n][1]}});
  return {linhas:l,dif:l.filter(function(x){return x.r!==x.p}).length};
}
function abrirLigar(r){
  if(!r.pedidos.length){D.avisar('Não há pedido desta unidade sem receita.');return}
  r.pedidos.forEach(function(p){p.c=compara(r.receita,p.itens)});
  r.pedidos.sort(function(a,b){return a.c.dif-b.c.dif}); // os mais parecidos primeiro; empate mantém a ordem por data
  lig=r;
  D.abrirDlg('Ligar a um pedido','<form id="f-rc-lig" novalidate><div class="dlg-corpo"><p class="nota">Pedidos desta unidade sem receita, os mais parecidos primeiro.</p>'+D.campoD('Pedido','<select class="ent" id="rc-lig-ped">'+D.opt('','— escolha —','')+r.pedidos.map(function(p){return D.opt(p.id,(p.num||'sem número')+' · '+D.dt(p.dia)+' · '+(p.c.dif?p.c.dif+' produto(s) diferente(s)':'produtos iguais'),'')}).join('')+'</select>')+'<div id="rc-lig-cmp"></div>'+D.rodapeDlg('Ligar'));
}
function mostraComparacao(pid){
  var a=$('#rc-lig-cmp'); if(!a||!lig) return;
  var p=lig.pedidos.filter(function(x){return x.id===pid})[0];
  a.innerHTML=p?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Produto</th><th class="r">Receita</th><th class="r">Pedido</th><th></th></tr></thead><tbody>'+p.c.linhas.map(function(x){return '<tr><td>'+esc(x.nome)+'</td><td class="r num">'+fmtN(x.r)+'</td><td class="r num">'+fmtN(x.p)+'</td><td>'+(x.r===x.p?D.tag(['Igual','s']):D.tag(['Diferente','d']))+'</td></tr>'}).join('')+'</tbody></table></div>':'';
}

/* ---------- solicitação de novo termo ---------- */
var CAMPOS=[['razao_social','Razão social'],['cnpj','CNPJ'],['endereco','Endereço com CEP'],['rt_nome','Nome completo do responsável técnico'],['conselho','Profissão e conselho'],['numero','Número de inscrição no conselho'],['uf','UF do conselho'],['email','E-mail'],['celular','Telefone celular']];
var CONTATOS=[['rt_endereco','Endereço do responsável com CEP'],['rt_endereco_tipo','Esse endereço é'],['tel_comercial','Telefones comerciais (fixo e celular)'],['tel_particular','Telefones particulares (fixo e celular)']];
var DOCS=[['carteira','Carteira profissional dela'],['crt','CRT da unidade com o nome dela, emitido no acesso da unidade no CRBM (pode ser o protocolo)'],['crt_prof','CRT da profissional, emitido no acesso dela no CRBM (comprova a habilitação em Saúde Estética)'],['alvara','Alvará sanitário (ou o protocolo)'],['termo_assinado','Termo assinado']];
async function abrirTermo(id,sem){
  entra('termo-ped','#termo/'+id,sem); tela().innerHTML='<p class="vazio">Carregando…</p>';
  try{est.termo=await api('termo_ficha',{id:id});pintaTermo()}catch(x){erroTela(x)}
}
function pintaTermo(){
  var f=est.termo,t=f.termo,p=f.pode,s=STT[t.estado],ed=p.editar?'':' disabled';
  var campo=function(c){
    if(c[0]==='rt_endereco_tipo') return D.campoD(c[1],'<select class="ent" data-tc="'+c[0]+'"'+ed+'>'+['','Comercial','Residencial'].map(function(o){return D.opt(o,o||'— escolha —',f.dados[c[0]])}).join('')+'</select>');
    return D.campoD(c[1],'<input class="ent" data-tc="'+c[0]+'" maxlength="300" value="'+esc(f.dados[c[0]])+'"'+ed+'>')};
  var arqs=function(k){return f.arquivos.filter(function(a){return a.tipo===k}).map(function(a){return ver(a.id,a.nome)}).join(' ')};
  var h=trilha(t.numero)+D.titulo('Novo termo '+t.numero,'',esc(t.un)+' · Centro Paulista · quem vai assinar: '+esc(t.rt));
  h+=caixa('Situação','<p>'+D.tag(s)+(s[2]!=='—'?' <b>'+esc(s[2])+'</b>':'')+'</p>'+(t.motivo?'<div class="alerta">'+esc(t.motivo)+'</div>':''));
  if(f.alvara) h+=caixa('Alvará sanitário','<p>Já está no sistema de documentos'+(f.alvara.protocolo?' (protocolo)':'')+(f.alvara.validade?', válido até '+D.dt(f.alvara.validade):'')+'.</p>'+(f.alvara.url?'<div class="acoes-f"><a class="btn sm" href="'+esc(f.alvara.url)+'">Baixar '+esc(f.alvara.nome)+'</a></div>':''));
  h+=caixa('Dados do termo','<div class="rc-grade">'+CAMPOS.map(campo).join('')+'</div>');
  h+=caixa('Documentos e contatos do responsável técnico','<div class="rc-grade">'+CONTATOS.map(campo).join('')+DOCS.filter(function(d){return d[0]!=='termo_assinado'&&!(d[0]==='alvara'&&f.alvara)}).map(function(d){return D.campoD(d[1],(p.editar?campoArq('tc-'+d[0]):'')+'<span class="acoes-f">'+(arqs(d[0])||(p.editar?'':'<span class="fraco">não anexado</span>'))+'</span>')}).join('')+'</div>');
  if(p.concluir||arqs('termo_assinado')) h+=caixa('Termo assinado',(p.concluir?campoArq('tc-termo_assinado'):'')+'<div class="acoes-f">'+arqs('termo_assinado')+'</div>');
  var ac='';
  if(p.editar&&t.estado==='documentos') ac+=bt('tc-enviar','Enviar ao Compras','pri');
  if(p.enviado_lab) ac+=bt('tc-enviado_lab','Aprovar cadastro e fazer o termo','pri');
  if(p.concluir) ac+=bt('tc-concluir','Registrar termo assinado',t.estado==='laboratorio'?'pri':'');
  if(p.editar) ac+=bt('tc-salvar','Salvar sem enviar');
  if(p.devolver) ac+=bt('tc-devolver','Devolver à unidade');
  if(p.cancelar) ac+=bt('tc-cancelar','Cancelar solicitação','perigo rc-fim');
  if(ac) h+='<div class="acoes-f">'+ac+'</div>';
  tela().innerHTML=h;
}
async function gravaTermo(tipo,botao,motivo){
  var rot=botao.textContent; if(botao.disabled) return;
  if(pesa(DOCS.map(function(d){return $('#tc-'+d[0])}))){D.avisar('Os arquivos somam mais de 20 MB. Anexe um ou dois por vez e use Salvar sem enviar.');return}
  botao.disabled=true;
  try{
    var corpo={id:est.termo.termo.id,tipo:tipo,motivo:motivo,arquivos:{}};
    if(est.termo.pode.editar){corpo.dados={};[].forEach.call(document.querySelectorAll('[data-tc]'),function(e){corpo.dados[e.dataset.tc]=e.value})}
    for(var i=0;i<DOCS.length;i++){var inp=$('#tc-'+DOCS[i][0]);if(inp&&inp.files&&inp.files.length)corpo.arquivos[DOCS[i][0]]=await lerArquivos(inp)}
    var r=await api('termo',corpo);
    D.fecharDlg(); D.avisar(r.mensagem); abrirTermo(corpo.id,true);
  }catch(x){botao.disabled=false;botao.textContent=rot;if($('#dlg-erro'))D.erroDlg(x);else D.avisar(x.message)}
}
var CONSELHOS=[['','— escolha —'],['CRBM','Biomédica (CRBM)'],['CRM','Médica (CRM)'],['CRF','Farmacêutica (CRF)'],['COREN','Enfermeira (COREN)'],['outro','Outro']];
var daReceita=false;
async function novoTermo(naReceita,unFixa){
  daReceita=!!naReceita;
  try{
    var o=await api('opcoes',{}), un=naReceita?est.form.un:(unFixa||D.estado.unidade||'');
    var novo=D.campoD('Nome completo','<input class="ent" id="nr-nome" maxlength="150">')+D.campoD('Conselho','<select class="ent" id="nr-cons">'+CONSELHOS.map(function(c){return D.opt(c[0],c[1],'')}).join('')+'</select>')+D.campoD('Número de inscrição','<input class="ent" id="nr-reg" maxlength="30">')+D.campoD('UF do conselho','<input class="ent" id="nr-uf" maxlength="2">')+D.campoD('E-mail','<input class="ent" id="nr-email" type="email" maxlength="150">')+D.campoD('Telefone celular','<input class="ent" id="nr-cel" maxlength="40">')+DOCS.slice(0,4).map(function(d){return '<div id="nr-c-'+d[0]+'">'+D.campoD(d[1],campoArq('nr-'+d[0]))+'</div>'}).join('')+'<p class="nota" id="nr-alvara"></p>';
    D.abrirDlg('Solicitar novo termo','<form id="f-tc-novo" novalidate><div class="dlg-corpo"><p class="nota">O Compras aprova o cadastro e a confecção do termo. O pedido não é bloqueado.</p>'+
      D.campoD('Unidade','<select class="ent" id="tn-un"'+(naReceita?' disabled':'')+'>'+D.opt('','— escolha —',un)+o.unidades.map(function(x){return D.opt(x.id,x.nome,un)}).join('')+'</select>')+
      D.campoD('Quem vai assinar','<select class="ent" id="tn-rt"><option value="">Pessoa nova (cadastrar)</option></select>')+'<div id="tn-novo">'+novo+'</div>'+D.rodapeDlg('Abrir solicitação'));
    if(un){rts(un);alvaraDlg(un)}
  }catch(x){D.avisar(x.message)}
}
async function rts(un){
  var s=$('#tn-rt'); if(!s||!un) return;
  try{var r=await api('termo_rts',{unidade_id:un});s.innerHTML=D.opt('','Pessoa nova (cadastrar)','')+r.rts.map(function(p){return D.opt(p.id,p.nome,'')}).join('')}catch(x){D.erroDlg(x)}
}
// o alvará só é pedido quando não está em dia no sistema de documentos
async function alvaraDlg(un){
  var c=$('#nr-c-alvara'); if(!c||!un) return;
  try{var r=await api('termo_alvara',{unidade_id:un});c.hidden=!!r.alvara;$('#nr-alvara').textContent=r.alvara?'Alvará sanitário: já está no sistema de documentos'+(r.alvara.protocolo?' (protocolo)':'')+', não precisa anexar.':''}catch(x){D.erroDlg(x)}
}
async function pessoaNova(un){
  var arqs={};
  for(var i=0;i<4;i++){var k=DOCS[i][0], inp=$('#nr-'+k); if(inp&&inp.files.length) arqs[k]=await lerArquivos(inp)}
  return api('nova_rt',{unidade_id:un,nome:$('#nr-nome').value,conselho:$('#nr-cons').value,registro:$('#nr-reg').value,uf:$('#nr-uf').value,email:$('#nr-email').value,celular:$('#nr-cel').value,arquivos:arqs});
}
function enviaTermoNovo(){
  var bt2=$('#f-tc-novo button[type=submit]'); if(bt2.disabled) return;
  if(pesa(DOCS.slice(0,4).map(function(d){return $('#nr-'+d[0])}))){D.erroDlg('Os arquivos somam mais de 20 MB. Reduza o tamanho das fotos.');return}
  var un=$('#tn-un').value, rt=$('#tn-rt').value;
  if(!un){D.erroDlg('Escolha a unidade.');return}
  bt2.disabled=true;
  var p=rt?api('termo',{tipo:'abrir',unidade_id:un,rt_id:rt}).then(function(r){return {termo_id:r.id,rt_id:rt,mensagem:r.mensagem}}):pessoaNova(un);
  p.then(function(r){
    D.fecharDlg(); D.avisar(r.mensagem);
    // dentro da receita: continua nela (não perde as quantidades), já com a pessoa escolhida
    if(daReceita&&est.form){est.form.rt=r.rt_id;return api('opcoes',{unidade_id:est.form.un}).then(function(o){est.form.o=o;pintaForm()})}
    abrirTermo(r.termo_id);
  }).catch(function(x){bt2.disabled=false;D.erroDlg(x)});
}

/* ---------- pré-pedidos na lista de Pedidos: linhas transparentes, fora dos totais ---------- */
var pre=null, preEm=0, preBusca=false;
// pré-pedido: receita viva sem pedido no banco (a dispensada já tem pedido e aparece como pedido)
function ehPre(x){return !x.substitui&&!x.pedido_id&&(x.estado==='aguardando_assinatura'||x.estado==='devolvida'||x.estado==='conferencia')}
// (C-celular) nomes dos campos no cartão do pré-pedido (celular), os mesmos do cartão do pedido
var ROT_PRE={'Nº lab.':'Nº do laboratório','Parcelas':'Parcelas pagas','Próx. venc.':'Próximo vencimento','Pedido':'Pedido em','Nova prev.':'Nova previsão','Atraso':'Dias de atraso','Etapa no lab.':'Etapa no laboratório','Obs. do lab.':'Observação do laboratório'};
function celular(){return !!(window.matchMedia&&window.matchMedia('(max-width:860px)').matches)}
function marcaPre(){
  if(D.estado.tela!=='pedidos') return;
  var t=$('#tela .tabela.lped table'); if(!t||!t.tHead||!t.tBodies[0]||t.querySelector('tr.pre-ped')) return;
  if(!pre||Date.now()-preEm>15000){
    if(preBusca) return; preBusca=true;
    api('lista',{}).then(function(r){pre=r.itens.filter(ehPre);preEm=Date.now();preBusca=false;marcaPre()}).catch(function(){pre=[];preEm=Date.now();preBusca=false});
    return;
  }
  // filtros que vão ao servidor (situação, laboratório, datas, pagamento, etapa, NF, atraso): o pré-pedido não tem esses dados, então não aparece
  var E=D.estado; if(E.sit||E.lab||E.pDe||E.pAte||E.pPag||E.especial||E.pEtapa||E.pNf||E.pAtraso||E.pSitPag) return;
  var nomes=[].map.call(t.tHead.rows[0].cells,function(c){return c.textContent.trim()});
  pre.filter(function(x){return !D.estado.unidade||x.un===(D.nomeUnidade?D.nomeUnidade(D.estado.unidade):x.un)}).reverse().forEach(function(x){
    var v={'Nº DH':x.pedido_num||x.numero,'Unidade':x.un,'Valor total':D.R(x.valor),'Pedido':D.dt(x.aberta_em),'Situação':x.estado==='conferencia'?'Pré-pedido em conferência':'Pré-pedido','O que fazer':x.estado==='conferencia'?'Compras: conferir a receita assinada':'Anexar a receita assinada ou cancelar'};
    var tr=document.createElement('tr'); tr.className='lp pre-ped'; tr.tabIndex=0; tr.dataset.rc=x.id; tr.title='Pré-pedido: não entra em totais nem pendências';
    // lista agrupada (11 colunas): cada campo vai para o seu lugar, pela posição que tem na visão de 23 colunas
    if(t.dataset.grp&&D.tdsGrp){var F=[];[['Nº DH',0],['Unidade',1],['Valor total',4],['Pedido',12],['Situação',18],['O que fazer',22]].forEach(function(z){if(v[z[0]])F[z[1]]=esc(v[z[0]])});tr.innerHTML=D.tdsGrp(F)}
    // (C-celular) no celular, o cartão do pré-pedido tem o mesmo desenho do pedido: nome de cada campo, selo da situação,
    // "o que fazer" como aviso, e campo vazio não aparece (no computador continua igual, com o traço)
    else if(celular()) tr.innerHTML=nomes.map(function(n,k){var x=v[n], rot='<span class="rot-m">'+esc(ROT_PRE[n]||n)+' </span>';
      if(!x) return '<td class="cl vz">'+rot+'<span class="fraco">—</span></td>';
      if(k===0) return '<td class="c1">'+rot+'<b class="dh">'+esc(x)+'</b></td>';
      if(n==='Situação') return '<td class="cl">'+rot+D.tag([x,'a'])+'</td>';
      if(n==='O que fazer') return '<td class="cl acao">'+rot+'<span class="acoes3"><span style="--c:var(--a)"><b style="--c:var(--a)">'+esc(x)+'</b></span></span></td>';
      return '<td class="cl">'+rot+esc(x)+'</td>'}).join('');
    else tr.innerHTML=nomes.map(function(n){return '<td class="cl">'+(v[n]?'<span class="c2l">'+esc(v[n])+'</span>':'—')+'</td>'}).join('');
    t.tBodies[0].insertBefore(tr,t.tBodies[0].firstChild);
  });
  if(pre.length&&D.datas&&D.datas.filtra) D.datas.filtra();
}
// a aba Pedidos busca os pré-pedidos antes de desenhar (app.js), para as linhas não aparecerem depois
D.novaReceita=function(un){D.navega('#rec/nova');abrirForm(null,un)};
// editar qualquer receita (também a partir da ficha do pedido)
var editando=null;
D.editarReceita=function(id){editando=id;D.abrirDlg('Editar receita','<form id="f-rc-reabrir" novalidate><div class="dlg-corpo"><p class="nota">Você pode mudar unidade, quem assina, pacientes, produtos e quantidades. Se o pedido ainda não foi enviado, depois de aprovada a receita os produtos dele passam a ser os dela: confira as quantidades. Pedido já enviado não muda.</p>'+D.campoD('Motivo da edição','<textarea class="ent" id="rc-reab-mot" maxlength="500"></textarea>')+D.rodapeDlg('Editar'))};
// resumo para a faixa de atenção da lista de Pedidos (só a unidade escolhida)
function resumoPre(){if(!pre)return null;var l=pre.filter(function(x){return !D.estado.unidade||x.un===(D.nomeUnidade?D.nomeUnidade(D.estado.unidade):x.un)}),v=0,c=0;
  l.forEach(function(x){v+=+x.valor||0;if(x.estado==='conferencia')c++});return {n:l.length,v:semValores()?null:Math.round(v*100)/100,conf:c,ass:l.length-c}}
D.prePedidos={resumo:resumoPre,prepara:function(){if(pre&&Date.now()-preEm<15000) return Promise.resolve(); preBusca=true; return api('lista',{}).then(function(r){pre=r.itens.filter(ehPre);preEm=Date.now();preBusca=false}).catch(function(){pre=[];preEm=Date.now();preBusca=false})},marca:marcaPre};
var tPre; new MutationObserver(function(){clearTimeout(tPre);tPre=setTimeout(marcaPre,200)}).observe($('#tela'),{childList:true,subtree:true});

/* ---------- documentos da unidade na ficha do cadastro ---------- */
function marcaDocs(){
  var m=/^#unidade\/([0-9a-f-]{36})$/i.exec(location.hash), alvo=$('#u-termos');
  if(!m||!alvo||$('#u-docs')) return;
  var s=document.createElement('section'); s.className='sec'; s.id='u-docs';
  s.innerHTML='<div class="sh"><h2>Documentos da unidade</h2></div><div class="cp">Carregando…</div>';
  alvo.parentNode.insertBefore(s,alvo);
  api('unidade_docs',{unidade_id:m[1]}).then(function(r){
    s.querySelector('.cp').outerHTML=r.docs.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Documento</th><th>Arquivo</th><th>Emissão</th><th>Validade</th></tr></thead><tbody>'+r.docs.map(function(d){
      return '<tr><td>'+esc(d.nome)+(d.anterior?' (versão anterior)':'')+(d.origem==='documentos'?'<span class="fraco doc-sub">do módulo Documentos regulatórios</span>':'')+'</td><td>'+(d.origem==='documentos'?'<button type="button" class="btn sm" data-rc-docarq="'+esc(d.doc_arquivo_id)+'">Ver arquivo</button>':ver(d.arquivo_id,'Ver arquivo'))+' <span class="fraco">'+esc(d.arquivo)+'</span></td><td class="num">'+(d.emissao?D.dt(d.emissao):'—')+'</td><td class="num">'+(d.validade?D.dt(d.validade):'—')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="cp"><span class="nao">Nenhum documento anexado.</span></div>';
  }).catch(function(x){s.querySelector('.cp').textContent=x.message});
}
var tDoc; new MutationObserver(function(){clearTimeout(tDoc);tDoc=setTimeout(marcaDocs,150)}).observe($('#tela'),{childList:true,subtree:true});

/* ---------- registro na casca ---------- */
M.telas.receitas={render:pintaLista,abrir:function(){abrirLista()}};
M.telas.rec={render:function(){if(est.form)pintaForm();else if(est.ficha)pintaFicha()},abrir:function(){if(est.ficha)abrirFicha(est.ficha.receita.id,true)}};
M.telas['termo-ped']={render:function(){if(est.termo)pintaTermo()},abrir:function(){if(est.termo)abrirTermo(est.termo.termo.id,true)}};
M.rotas.push([/^rec\/nova$/,function(){abrirForm(null)}]);
M.rotas.push([/^rec\/([0-9a-f-]{36})$/i,function(m,sem){abrirFicha(m[1],sem)}]);
M.rotas.push([/^termo\/([0-9a-f-]{36})$/i,function(m,sem){abrirTermo(m[1],sem)}]);
M.cliques.push(function(b){
  var d=b.dataset, id=b.id||'';
  if(d.rc){abrirFicha(d.rc);return true}
  if(d.rcTermo){abrirTermo(d.rcTermo);return true}
  if(d.rcRegular){novoTermo(false,d.rcRegular);return true}
  if(d.rcArq){abrirArq(d.rcArq);return true}
  if(d.rcDocarq){abrirDocArq(d.rcDocarq);return true}
  if(id==='rc-nova'){D.navega('#rec/nova');abrirForm(null);return true}
  if(id==='rc-todas'){est.so='';pintaLista();return true}
  if(id==='rc-termo-novo'){novoTermo(false);return true}
  if(id==='rc-tipo-un'||id==='rc-tipo-pac'){est.form.tipo=id==='rc-tipo-pac'?'pac':'un';pintaForm();return true}
  if(id==='rc-pac-mais'||id==='rc-pac-igual'){var lp=est.form.pac,ult=lp[lp.length-1];lp.forEach(function(x){x.aberto=false});lp.push(pacienteNovo(id==='rc-pac-igual'?ult:null));pintaForm();var ns=document.querySelectorAll('.rc-pn');ns[ns.length-1].focus();return true}
  if(d.rcTira!==undefined){est.form.pac.splice(+d.rcTira,1);pintaForm();return true}
  if(d.rcGrupo!==undefined){est.f.sit=d.rcGrupo;est.so='';pintaLista();return true}
  if(id==='rc-ver-ant'){abrirFicha(est.ficha.substitui.id);return true}
  if(id==='rc-ver-nova'){abrirFicha(est.ficha.substituta.id);return true}
  if(id==='rc-canc-lote'){
    var vis=[].map.call(document.querySelectorAll('.rc-lista tbody tr.lp[data-rc]'),function(tr){return tr.offsetParent?tr.dataset.rc:null}).filter(Boolean);
    var al=est.lista.itens.filter(function(x){return x.estado==='antiga'&&grupo(x)==='pendente'&&vis.indexOf(x.id)>=0});
    if(!al.length){D.avisar('Não há receita antiga sem pedido na lista mostrada.');return true}
    est.lote=al.map(function(x){return x.id});
    D.abrirDlg('Cancelar '+D.plural(al.length,'receita antiga','receitas antigas'),'<form id="f-rc-lote" novalidate><div class="dlg-corpo"><p class="nota">Só as antigas sem pedido que estão na lista. Elas continuam guardadas, marcadas como canceladas, e não há botão para reabrir.</p><p style="max-height:200px;overflow:auto">'+al.map(function(x){return esc(x.numero+' · '+x.un)}).join('<br>')+'</p>'+D.campoD('Motivo (vale para todas)','<textarea class="ent" id="rc-lote-mot" maxlength="500"></textarea>')+D.rodapeDlg('Cancelar '+al.length));return true}
  if(id==='rc-canc-ant'){D.abrirDlg('Cancelar receita','<form id="f-rc-canc-ant" novalidate><div class="dlg-corpo"><p class="nota">A receita continua guardada, marcada como cancelada.</p>'+D.campoD('Motivo','<textarea class="ent" id="rc-ca-mot" maxlength="500"></textarea>')+D.rodapeDlg('Confirmar cancelamento'));return true}
  if(id==='rc-substituir'){D.abrirDlg('Substituir receita','<form id="f-rc-sub" novalidate><div class="dlg-corpo"><p class="nota">Abre uma cópia para corrigir. Esta receita continua valendo até a nova ser anexada assinada; depois fica guardada como substituída.</p>'+D.campoD('Justificativa','<textarea class="ent" id="rc-sub-mot" maxlength="500"></textarea>')+D.rodapeDlg('Abrir substituta'));return true}
  if(id==='rc-gerar'){conferir();return true}
  if(id==='rc-rascunho'){salvar('rascunho',[],b);return true}
  if(id==='rc-assinada'){D.abrirDlg('Receita já assinada','<form id="f-rc-ass" novalidate><div class="dlg-corpo"><p class="nota">Os produtos e quantidades digitados precisam ser iguais aos da receita anexada. Ela vai para a conferência do Compras; aprovada, o pedido é liberado.</p>'+D.campoD('Receita assinada',campoArq('rc-arqs'))+D.rodapeDlg('Enviar para conferência'));return true}
  if(id==='rc-nova-rt'){novoTermo(true);return true}
  if(id==='rc-voltar'){D.ir('receitas');return true}
  if(id==='rc-editar'){abrirForm(est.ficha.receita.id);return true}
  if(id==='rc-reabrir'){D.editarReceita(est.ficha.receita.id);return true}
  if(id==='rc-anexar'){dialogo('assinada');return true}
  if(id==='rc-devolver'){dialogo('devolver');return true}
  if(id==='rc-aprovar'){dialogo('aprovar');return true}
  if(id==='rc-reativar'){dialogo('reativar');return true}
  if(id==='rc-fluxo'){if(!confirm('Levar esta receita do sistema antigo para o fluxo novo? Ela vira pré-pedido: anexe a receita assinada e o Compras confere e aprova para liberar o pedido.'))return true;
    b.disabled=true;api('ligar_pedido',{id:est.ficha.receita.id,fluxo:true}).then(function(r){D.avisar(r.mensagem);pre=null;abrirFicha(r.id)}).catch(function(x){b.disabled=false;D.avisar(x.message)});return true}
  if(id==='rc-reat-ant'){D.abrirDlg('Reativar receita','<form id="f-rc-reat-ant" novalidate><div class="dlg-corpo"><p class="nota">A receita volta a valer, sem pedido. A justificativa fica registrada.</p>'+D.campoD('Justificativa','<textarea class="ent" id="rc-ra-mot" maxlength="500"></textarea>')+D.rodapeDlg('Reativar'));return true}
  if(id==='rc-dispensar'){dialogo('dispensar');return true}
  if(id==='rc-msg'){dialogo('mensagem');return true}
  if(id==='rc-cancelar'){dialogo('cancelar');return true}
  if(id==='rc-pdf'){documento('pdf',b);return true}
  if(id==='rc-docx'){documento('docx',b);return true}
  if(id==='rc-ligar'){api('pedidos_livres',{id:est.ficha.receita.id}).then(abrirLigar).catch(function(x){D.avisar(x.message)});return true}
  if(id==='rc-desligar'){D.abrirDlg('Desfazer ligação','<form id="f-rc-deslig" novalidate><div class="dlg-corpo"><p class="nota">A receita deixa de apontar para o pedido. Nada é apagado no pedido.</p>'+D.campoD('Justificativa','<textarea class="ent" id="rc-des-mot" maxlength="500"></textarea>')+D.rodapeDlg('Desfazer'));return true}
  if(id==='rc-pedido'){D.abrirFicha(est.ficha.receita.pedido_id);return true}
  if(id==='tc-devolver'||id==='tc-cancelar'){D.abrirDlg(id==='tc-devolver'?'Devolver à unidade':'Cancelar solicitação','<form id="f-tc-mot" data-t="'+id.slice(3)+'" novalidate><div class="dlg-corpo">'+D.campoD(id==='tc-devolver'?'O que falta ou está errado':'Motivo','<textarea class="ent" id="tc-motivo" maxlength="1000"></textarea>')+D.rodapeDlg('Confirmar'));return true}
  if(id.indexOf('tc-')===0&&b.tagName==='BUTTON'){gravaTermo(id.slice(3),b);return true}
  return false;
});
/* ---------- aviso de termo no Início e em Receitas (pedido do dono, 06/12/2026) ---------- */
var AL={ausente:'Sem termo',vencido:'Termo vencido',rt_saiu:'A RT do termo saiu da unidade',divergente:'O termo não é da RT titular',vencendo:'Termo vence em até 30 dias'};
var alertas={chave:null,itens:[],em:0,buscando:false,aberto:false};
function textoAlerta(x){
  var d=x.tipo==='divergente'?' (termo: '+x.rt+'; titular: '+x.titular+')':(x.tipo==='rt_saiu'?' ('+x.rt+')':(x.tipo==='vencido'?' em '+D.dt(x.vence):(x.tipo==='vencendo'?' ('+D.dt(x.vence)+')':'')));
  return '<b>'+esc(x.un)+'</b> · '+esc(AL[x.tipo]+d)+(x.aberta?' · '+esc(x.aberta.numero+': '+(STT[x.aberta.estado]||['em andamento'])[0]):'');
}
function botaoAlerta(x){return x.aberta?'<button type="button" class="btn sm" data-rc-termo="'+esc(x.aberta.id)+'">Ver solicitação</button>':'<button type="button" class="btn sm" data-rc-regular="'+esc(x.unidade_id)+'">Regularizar</button>'}
function htmlAlertas(){
  var l=alertas.itens; if(!l.length) return '';
  // mesma regra do cartão do Início e da tela de Termos: precisa regularizar = tudo menos "vence em 30 dias"
  var reg=l.filter(function(x){return x.tipo!=='vencendo'}), urg=reg.filter(function(x){return !x.aberta}).length, andam=reg.length-urg, venc=l.length-reg.length;
  var ordem=l.slice().sort(function(a,b){var p=function(x){return x.aberta?2:(x.tipo==='vencendo'?1:0)};return p(a)-p(b)});
  var linhas=ordem.map(function(x){return '<li><span>'+textoAlerta(x)+'</span>'+botaoAlerta(x)+'</li>'}).join('');
  var cls='aviso-termos'+(urg?' urgente':'');
  if(l.length<=3) return '<div id="aviso-termos" class="'+cls+'"><strong>'+(urg?'URGENTE: regularizar o termo':'Termo: atenção')+'</strong><ul>'+linhas+'</ul></div>';
  return '<details id="aviso-termos" class="'+cls+'"'+(alertas.aberto?' open':'')+'><summary><strong>'+(reg.length?(urg?'URGENTE: ':'')+D.plural(reg.length,'unidade precisa','unidades precisam')+' regularizar o termo':'Termos em acompanhamento')+'</strong>'+(andam?' <span>· '+D.plural(andam,'já com solicitação aberta','já com solicitação aberta')+'</span>':'')+(venc?' <span>· '+D.plural(venc,'termo vence','termos vencem')+' em 30 dias</span>':'')+'</summary><ul>'+linhas+'</ul></details>';
}
// sem a permissão valores o preço chega oculto: o total aparece como — (nunca R$ 0,00)
function semValores(){var e=D.eu();return !e||(e.permissoes||[]).indexOf('valores')<0}
function podeVerAlerta(){var e=D.eu();return !!e&&((e.permissoes||[]).indexOf('ped_solicitar')>=0||(e.permissoes||[]).indexOf('ped_atender')>=0)}
// busca os alertas de termo da unidade escolhida; a tela Início espera por ela e desenha tudo de uma vez
function buscaAlertas(){
  var chave=D.estado.unidade||'';
  if(!podeVerAlerta()) return Promise.resolve();
  if(alertas.chave===chave&&Date.now()-alertas.em<=60000) return Promise.resolve();
  if(alertas.buscando&&alertas.p&&alertas.pChave===chave) return alertas.p;
  alertas.buscando=true; alertas.pChave=chave;
  alertas.p=api('termo_alertas',{unidade_id:D.estado.unidade}).then(function(r){alertas.itens=r.itens}).catch(function(){alertas.itens=[]}).then(function(){
    alertas.chave=chave;alertas.em=Date.now();alertas.buscando=false});
  return alertas.p;
}
D.alertasTermo={prepara:buscaAlertas};
var SEM_FAIXA_TERMO=true;
function marcaAlertas(){
  // (18/12/2026, pedido do dono) a faixa de aviso de termo saiu do Início e de Receitas: o aviso fica só nos cartões
  if(SEM_FAIXA_TERMO) return;
  var t=D.estado.tela; if((t!=='inicio'&&t!=='receitas')||!podeVerAlerta()) return;
  var alvo=$('#tela'), chave=D.estado.unidade||'';
  if(!alvo||!alvo.querySelector('h1')) return;
  if(alertas.chave!==chave||Date.now()-alertas.em>60000){
    if(alertas.buscando) return;
    buscaAlertas().then(function(){var v=$('#aviso-termos');if(v)v.remove();marcaAlertas()});
    return;
  }
  if($('#aviso-termos')) return;
  var h=htmlAlertas(); if(h) alvo.insertAdjacentHTML('afterbegin',h);
}
new MutationObserver(marcaAlertas).observe(document.getElementById('tela'),{childList:true});
document.addEventListener('toggle',function(e){if(e.target.id==='aviso-termos')alertas.aberto=e.target.open},true);

// linha transparente (inserida depois do desenho da lista): abre a receita
document.addEventListener('click',function(e){var tr=e.target.closest&&e.target.closest('tr.pre-ped');if(tr){e.stopPropagation();abrirFicha(tr.dataset.rc)}},true);
document.addEventListener('click',function(e){if(D.estado.tela==='receitas'&&e.target.closest&&e.target.closest('#limpa-tudo')){est.busca='';est.so='';est.f={lab:'',sit:'',de:'',ate:'',prod:''};setTimeout(pintaLista,0)}},true);
M.envios.push(function(e){
  var f=e.target;
  if(f.id==='f-rc-lig'||f.id==='f-rc-deslig'){e.preventDefault();var des=f.id==='f-rc-deslig',pid=des?null:$('#rc-lig-ped').value;if(!des&&!pid){D.erroDlg('Escolha o pedido.');return true}
    var bl=f.querySelector('button[type=submit]');if(bl.disabled)return true;bl.disabled=true;
    api('ligar_pedido',{id:est.ficha.receita.id,pedido_id:pid,desfazer:des,motivo:des?$('#rc-des-mot').value:null}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);abrirFicha(est.ficha.receita.id,true)}).catch(function(x){bl.disabled=false;D.erroDlg(x)});return true}
  if(f.id==='f-rc-lote'){e.preventDefault();var bo=f.querySelector('button[type=submit]');if(bo.disabled)return true;bo.disabled=true;
    api('ligar_pedido',{ids:est.lote,cancelar:true,motivo:$('#rc-lote-mot').value}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);abrirLista()}).catch(function(x){bo.disabled=false;D.erroDlg(x)});return true}
  if(f.id==='f-rc-reabrir'){e.preventDefault();var be=f.querySelector('button[type=submit]');if(be.disabled)return true;be.disabled=true;
    api('abrir_edicao',{id:editando,motivo:$('#rc-reab-mot').value}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);D.navega('#rec/'+r.id);abrirForm(r.id)}).catch(function(x){be.disabled=false;D.erroDlg(x)});return true}
  if(f.id==='f-rc-reat-ant'){e.preventDefault();var br=f.querySelector('button[type=submit]');if(br.disabled)return true;br.disabled=true;
    api('ligar_pedido',{id:est.ficha.receita.id,reativar:true,motivo:$('#rc-ra-mot').value}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);abrirFicha(est.ficha.receita.id,true)}).catch(function(x){br.disabled=false;D.erroDlg(x)});return true}
  if(f.id==='f-rc-canc-ant'){e.preventDefault();var bk=f.querySelector('button[type=submit]');if(bk.disabled)return true;bk.disabled=true;
    api('ligar_pedido',{id:est.ficha.receita.id,cancelar:true,motivo:$('#rc-ca-mot').value}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);abrirFicha(est.ficha.receita.id,true)}).catch(function(x){bk.disabled=false;D.erroDlg(x)});return true}
  if(f.id==='f-rc-sub'){e.preventDefault();var bs=f.querySelector('button[type=submit]');if(bs.disabled)return true;bs.disabled=true;
    api('substituir',{id:est.ficha.receita.id,motivo:$('#rc-sub-mot').value}).then(function(r){D.fecharDlg();D.avisar(r.mensagem);abrirForm(r.id)}).catch(function(x){bs.disabled=false;D.erroDlg(x)});return true}
  if(f.id==='f-rc-conf'){e.preventDefault();var bc=f.querySelector('button[type=submit]');if(!bc.disabled)salvar('gerar',[],bc);return true}
  if(f.id==='f-rc'){e.preventDefault();enviaAcao();return true}
  if(f.id==='f-rc-ass'){e.preventDefault();var b=f.querySelector('button[type=submit]');if(b.disabled)return true;if(pesa([$('#rc-arqs')])){D.erroDlg('Os arquivos somam mais de 20 MB. Envie arquivos menores.');return true}lerArquivos($('#rc-arqs')).then(function(a){if(!a.length)return D.erroDlg('Anexe o arquivo.');salvar('assinada',a,b)}).catch(function(x){D.erroDlg(x)});return true}
  if(f.id==='f-tc-mot'){e.preventDefault();gravaTermo(f.dataset.t,f.querySelector('button[type=submit]'),$('#tc-motivo').value);return true}
  if(f.id==='f-tc-novo'){e.preventDefault();enviaTermoNovo();return true}
  return false;
});
M.mudancas.push(function(t){
  if(t.id==='rc-lig-ped'){mostraComparacao(t.value)}
  else if(t.dataset&&t.dataset.rcf){est.f[t.dataset.rcf]=t.value;pintaLista()}
  else if(t.id==='rc-rt'){est.form.rt=t.value;pintaForm()}
  else if(t.id==='rc-lab'){est.form.lab=t.value;est.form.q={};est.form.pac.forEach(function(x){x.q={}});pintaForm()}
  else if(t.id==='rc-un'){est.form.un=t.value;api('opcoes',{unidade_id:t.value||null}).then(function(o){est.form.o=o;pintaForm()}).catch(function(x){D.avisar(x.message)})}
  else if(t.id==='tn-un'){rts(t.value);alvaraDlg(t.value)}
  else if(t.id==='tn-rt') $('#tn-novo').hidden=!!t.value;
});
document.addEventListener('toggle',function(e){var d=e.target;if(est.form&&d.classList&&d.classList.contains('rc-pac')&&est.form.pac[+d.dataset.pac])est.form.pac[+d.dataset.pac].aberto=d.open},true);
document.addEventListener('input',function(e){
  var t=e.target;
  if(t.id==='rc-busca'){est.busca=t.value;buscar()}
  else if(est.form&&t.classList&&(t.classList.contains('rc-pn')||t.classList.contains('rc-ps')||t.classList.contains('rc-pq'))){
    var x=est.form.pac[+t.dataset.k];
    if(t.classList.contains('rc-pn'))x.nome=t.value;else if(t.classList.contains('rc-ps'))x.sessoes=t.value;else x.q[t.dataset.pid]=t.value;
    totalForm()}
  else if(t.classList&&t.classList.contains('rc-q')&&est.form){est.form.q[t.dataset.rcq]=t.value;totalForm()}
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-rc],tr.lp[data-rc-termo]')){e.preventDefault();e.target.dataset.rc?abrirFicha(e.target.dataset.rc):abrirTermo(e.target.dataset.rcTermo)}});
})();
