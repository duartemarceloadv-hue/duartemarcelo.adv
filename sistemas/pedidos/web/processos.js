/* Documentos regulatórios › Vigilância Sanitária e Conselhos (23/12/2026). Só Operações: o servidor (processos-api) confere em toda ação.
   Listas (#doc-vigilancia e #doc-conselhos) com uma linha por auto ou protocolo e a ficha do processo (#doc-processo/<id>). Não há excluir. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc;
var API=D.procApi;
function api(a,d){return D.api(a,d,API)}
var SIT={responder:['Responder','d'],aguardando:['Aguardando órgão','a'],encerrado:['Encerrado','n']};
var TIPO={notificacao:'Notificação ou auto',defesa:'Defesa ou resposta',complemento:'Complemento',comprovante:'Comprovante de protocolo',decisao:'Decisão',anexo:'Anexo enviado'};
var est={l:null,p:null,id:null,un:null,area:'vigilancia',orgao:'',sit:'',al:''};
// alertas da tela inicial de Documentos (25/12/2026): mesmo critério de auditoria.saude_processos()
var ALERTA={venc:'Prazo de resposta vencido',d7:'Vencem em 7 dias',sem:'Para responder, sem prazo cadastrado',conf:'A conferir'};
function alerta(p,k,hoje){if(k==='conf')return !!p.conferir;if(p.situacao!=='responder')return false;if(k==='sem')return !p.prazo;if(!p.prazo)return false;var n=dias(hoje,p.prazo);return k==='venc'?n<0:k==='d7'?n>=0&&n<=7:false}
var AREA={vigilancia:{tela:'doc-vigilancia',nome:'Vigilância Sanitária',ex:'VISA, ANVISA, Prefeitura'},conselho:{tela:'doc-conselhos',nome:'Conselhos Profissionais',ex:'CRBM, CRM, COREN'}};
function areaDaTela(t){return Object.keys(AREA).filter(function(k){return AREA[k].tela===t})[0]}

function pode(){
  var e=D.eu()||{};
  // trocou a conta na mesma aba: nada do que estava guardado aparece para a próxima pessoa
  if(est.dono!==e.email){est.dono=e.email;est.l=null;est.p=null;est.id=null;est.al=''}
  return !e.ver_como&&(e.permissoes||[]).indexOf('doc_processos')>=0&&(e.papeis||[e.papel]).some(function(p){return p==='operacoes'||p==='admin'});
}
function dias(a,b){return Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/864e5)}
function selo(s){var x=SIT[s]||[s,'n'];return '<span class="selo '+x[1]+'">'+x[0]+'</span>'}
function prazo(p,hoje){
  if(p.situacao!=='responder') return '—';
  if(!p.prazo) return '<span class="selo d">sem data</span>';
  var n=dias(hoje,p.prazo);
  return D.dt(p.prazo)+(n<0?' <span class="selo d">vencido</span>':n<=15?' <span class="selo a">'+(n===0?'hoje':'em '+n+(n===1?' dia':' dias'))+'</span>':'');
}
function opts(lista,v,vazio){return (vazio?'<option value="">'+vazio+'</option>':'')+lista.map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===v?' selected':'')+'>'+esc(o[1])+'</option>'}).join('')}
function falha(x){$('#tela').innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}

// Lista por unidade; a unidade abre os processos dela (24/12/2026). Com uma unidade escolhida no topo, já entra direto nela.
function telaLista(){
  var un=D.estado.unidade||est.un, daArea=est.l?est.l.processos.filter(function(p){return p.area===est.area}):[];
  var nome=un&&est.l&&((daArea.filter(function(p){return p.unidade_id===un})[0]||est.l.unidades.filter(function(u){return u.id===un}).map(function(u){return {unidade:u.nome}})[0]||{}).unidade);
  var h=D.titulo(nome?nome+' · '+AREA[est.area].nome:AREA[est.area].nome,(est.un&&!D.estado.unidade?'<a class="botao sec" href="#'+AREA[est.area].tela+'">Voltar</a> ':'')+'<button type="button" class="botao" data-proc="novo">Novo processo</button>');
  if(!est.l) return h+'<div class="tabela"><p class="vazio">Carregando…</p></div>';
  var org=daArea.map(function(p){return p.orgao}).filter(function(o,i,a){return a.indexOf(o)===i}).sort();
  var l=daArea.filter(function(p){return (!un||p.unidade_id===un)&&(!est.orgao||p.orgao===est.orgao)&&(!est.sit||p.situacao===est.sit)&&(!est.al||alerta(p,est.al,est.l.hoje))});
  var outra=Object.keys(AREA).filter(function(k){return k!==est.area})[0], nOutra=est.al?est.l.processos.filter(function(p){return p.area===outra&&(!un||p.unidade_id===un)&&alerta(p,est.al,est.l.hoje)}).length:0;
  var grupos=[], por={};
  l.forEach(function(p){if(!por[p.unidade_id]){por[p.unidade_id]=[];grupos.push(por[p.unidade_id])}por[p.unidade_id].push(p)});
  h+='<div class="filtros"><label class="campo"><span>Órgão</span><select class="sel" data-pproc="orgao">'+opts(org.map(function(o){return [o,o]}),est.orgao,'Todos')+'</select></label>'+
    '<label class="campo"><span>Situação</span><select class="sel" data-pproc="sit">'+opts(Object.keys(SIT).map(function(k){return [k,SIT[k][0]]}),est.sit,'Todas')+'</select></label>'+
    '<label class="campo"><span>Alerta</span><select class="sel" data-pproc="al">'+opts(Object.keys(ALERTA).map(function(k){return [k,ALERTA[k]]}),est.al,'Todos')+'</select></label>'+
    '<span class="contagem">'+(un?'':D.plural(grupos.length,'unidade','unidades')+' · ')+D.plural(l.length,'processo','processos')+'</span></div>'+
    (nOutra?'<p class="nota-rodape">Com este alerta, também há '+D.plural(nOutra,'processo','processos')+' em <button type="button" class="botao sec mini" data-proc="outra">'+esc(AREA[outra].nome)+'</button></p>':'');
  if(!l.length) return h+'<div class="tabela"><p class="vazio">Nenhum processo'+(daArea.length?' com esses filtros.':' cadastrado.')+'</p></div>';
  return h+(un?listaDaUnidade(l):listaDeUnidades(grupos));
}
function listaDeUnidades(grupos){
  return '<div class="tabela cartoes toque"><table><thead><tr><th>Unidade</th><th>Processos</th><th>A responder</th><th>Próximo prazo</th><th>Conferir</th></tr></thead><tbody>'+
    grupos.map(function(g){
      var resp=g.filter(function(p){return p.situacao==='responder'}), conf=g.filter(function(p){return p.conferir}).length;
      var prox=resp.filter(function(p){return p.prazo}).sort(function(a,b){return a.prazo.localeCompare(b.prazo)})[0]||resp[0];
      return '<tr><td class="c1"><a href="#'+AREA[est.area].tela+'/'+esc(g[0].unidade_id)+'"><b>'+esc(g[0].unidade)+'</b></a></td>'+
        '<td class="cl num">'+D.plural(g.length,'processo','processos')+'</td>'+
        '<td class="cl">'+(resp.length?'<span class="selo d">'+resp.length+' a responder</span>':'')+'</td>'+
        '<td class="cl num">'+(prox?'<span class="rot-m">Próximo prazo: </span>'+prazo(prox,est.l.hoje):'')+'</td>'+
        '<td class="cl">'+(conf?'<span class="selo a">'+conf+' a conferir</span>':'')+'</td></tr>'}).join('')+'</tbody></table></div>';
}
function listaDaUnidade(l){
  return '<div class="tabela cartoes toque"><table><thead><tr><th>Assunto</th><th>Órgão</th><th>Situação</th><th>Prazo</th><th>Conferir</th></tr></thead><tbody>'+
    l.map(function(p){return '<tr><td class="c1"><a href="#doc-processo/'+esc(p.id)+'"><b>'+esc(p.assunto)+'</b></a></td><td class="cl"><span class="rot-m">Órgão: </span>'+esc(p.orgao)+'</td>'+
      '<td class="cl">'+selo(p.situacao)+'</td><td class="cl num"><span class="rot-m">Prazo: </span>'+prazo(p,est.l.hoje)+'</td>'+
      '<td class="cl">'+(p.conferir?'<span class="selo a">Conferir</span>':'')+'</td></tr>'}).join('')+'</tbody></table></div>';
}

function telaProcesso(){
  var r=est.p;
  if(!r||r.processo.id!==est.id) return D.titulo('Processo')+'<p class="vazio">Carregando…</p>';
  var p=r.processo, hoje=est.l?est.l.hoje:new Date().toISOString().slice(0,10);
  var h=D.titulo(p.assunto,'<a class="botao sec" href="#'+AREA[p.area].tela+'/'+esc(p.unidade_id)+'">Voltar</a> <button type="button" class="botao sec" data-proc="editar">Corrigir dados</button> <button type="button" class="botao" data-proc="anexar">Anexar arquivo</button>');
  var dado=function(k,v){return v?'<tr><th scope="row">'+k+'</th><td>'+v+'</td></tr>':''};
  h+='<div class="tabela"><table><tbody>'+dado('Unidade',esc(p.unidade))+dado('Área',AREA[p.area].nome)+dado('Órgão',esc(p.orgao))+dado('Número',esc(p.numero||''))+dado('Profissional',esc(p.profissional||''))+
    dado('Situação',selo(p.situacao)+(p.conferir?' <span class="selo a">Conferir</span>':''))+dado('Prazo',p.situacao==='responder'?prazo(p,hoje):'')+dado('Observação',esc(p.observacao||''))+'</tbody></table></div>';
  h+='<div class="tabela cartoes"><table><thead><tr><th>Data</th><th>Tipo</th><th>Arquivo</th><th></th></tr></thead><tbody>'+
    (r.arquivos.length?r.arquivos.map(function(a){return '<tr><td class="cl num">'+(a.data?D.dt(a.data):'—')+'</td><td class="cl">'+esc(TIPO[a.tipo]||a.tipo)+'</td><td class="c1">'+esc(a.nome)+'</td>'+
      '<td class="cl r"><button type="button" class="botao sec mini" data-proc="abrir" data-id="'+esc(a.id)+'">Abrir</button> <button type="button" class="botao sec mini" data-proc="baixar" data-id="'+esc(a.id)+'">Baixar</button></td></tr>'}).join('')
      :'<tr><td colspan="4" class="vazio">Nenhum arquivo.</td></tr>')+'</tbody></table></div>';
  if(r.historico.length) h+='<div class="tabela cartoes"><table><thead><tr><th>Quando</th><th>Quem</th><th>O que</th></tr></thead><tbody>'+
    r.historico.map(function(x){return '<tr><td class="cl num">'+D.dtHora(x.em)+'</td><td class="cl">'+esc(x.autor)+'</td><td class="c1">'+esc(x.acao+(x.detalhe?': '+x.detalhe:''))+'</td></tr>'}).join('')+'</tbody></table></div>';
  return h;
}

function render(){var t=D.estado.tela;if(!pode())return;if(areaDaTela(t))$('#tela').innerHTML=telaLista();else if(t==='doc-processo')$('#tela').innerHTML=telaProcesso()}
function carregaLista(){return api('lista').then(function(r){est.l=r;render()}).catch(falha)}
function carregaProcesso(){var id=est.id;return api('processo',{id:id}).then(function(r){if(est.id!==id)return;est.p=r;marcaArea();render()}).catch(falha)}

function rodape(rot){return '<div id="proc-erro" class="erro" role="alert" hidden></div></div><div class="dlg-pe"><button type="button" class="botao sec" data-proc="fechar">Cancelar</button><button type="submit" class="botao">'+rot+'</button></div></form>'}
function campo(rot,html){return '<label class="campo"><span>'+rot+'</span>'+html+'</label>'}
function inp(n,v,extra){return '<input class="ent" name="'+n+'" value="'+esc(v||'')+'" '+(extra||'')+'>'}
function formProcesso(p){
  var un=(est.l?est.l.unidades:[]).map(function(u){return [u.id,u.nome]});
  if(p.id&&!un.some(function(u){return u[0]===p.unidade_id}))un.unshift([p.unidade_id,p.unidade]);
  D.abrirDlg(p.id?'Corrigir dados':'Novo processo','<form id="proc-form"><div class="dlg-corpo">'+
    campo('Unidade','<select class="sel" name="unidade_id" required>'+opts(un,p.unidade_id,'Escolha')+'</select>')+
    campo('Área','<select class="sel" name="area">'+opts(Object.keys(AREA).map(function(k){return [k,AREA[k].nome]}),p.area||est.area)+'</select>')+
    campo('Órgão',inp('orgao',p.orgao,'required maxlength="60" placeholder="'+AREA[p.area||est.area].ex+'"'))+campo('Número',inp('numero',p.numero,'maxlength="80"'))+
    campo('Assunto',inp('assunto',p.assunto,'required maxlength="200"'))+campo('Profissional envolvido',inp('profissional',p.profissional,'maxlength="120"'))+
    campo('Situação','<select class="sel" name="situacao">'+opts(Object.keys(SIT).map(function(k){return [k,SIT[k][0]]}),p.situacao||'responder')+'</select>')+
    campo('Prazo para responder',inp('prazo',p.prazo,'type="date"'))+
    campo('Observação','<textarea class="ent" name="observacao" rows="3" maxlength="2000">'+esc(p.observacao||'')+'</textarea>')+
    '<label class="campo chk"><input type="checkbox" name="conferir"'+(p.conferir?' checked':'')+'><span>Conferir: situação ou prazo ainda não confirmados em documento</span></label>'+
    (p.id?campo('Motivo da correção',inp('justificativa','','required minlength="10"')):'')+rodape('Salvar'));
}
function formArquivo(){
  D.abrirDlg('Anexar arquivo','<form id="proc-anexo"><div class="dlg-corpo">'+campo('Arquivo (até 25 MB)','<input class="ent" type="file" name="arq" required accept=".pdf,.jpg,.jpeg,.png">')+
    campo('Tipo','<select class="sel" name="tipo">'+opts(Object.keys(TIPO).map(function(k){return [k,TIPO[k]]}),'notificacao')+'</select>')+campo('Data do documento',inp('data','','type="date"'))+rodape('Anexar'));
}
function erro(x){var e=$('#proc-erro');if(e){e.textContent=x.message;e.hidden=false}else D.avisar(x.message)}

async function enviaArquivo(f){
  var arq=f.arq.files[0];
  if(arq.size>26214400) throw new Error('Arquivo acima de 25 MB.');
  var h=await crypto.subtle.digest('SHA-256',await arq.arrayBuffer());
  var d={processo_id:est.id,nome:arq.name,tamanho:arq.size,sha256:Array.prototype.map.call(new Uint8Array(h),function(b){return (b<16?'0':'')+b.toString(16)}).join('')};
  var u=await api('arquivo_url',d);
  if(!u.ja){
    var r=await fetch(u.signedUrl,{method:'PUT',headers:{'Content-Type':arq.type||'application/octet-stream'},body:arq});
    if(!r.ok) throw new Error('O arquivo não foi enviado. Tente de novo.');
    u=await api('arquivo_confirma',Object.assign({path:u.path,tipo:f.tipo.value,data:f.data.value},d));
  }
  return u.ja?'Este arquivo já estava no processo.':'Arquivo anexado.';
}

Object.keys(AREA).forEach(function(k){M.telas[AREA[k].tela]={render:render,abrir:function(){if(!pode()){D.ir('doc-inicio');return}est.un=null;if(est.area!==k){est.area=k;est.orgao='';est.sit='';if(!est.alFica)est.al=''}est.alFica=false;render();carregaLista()}}});
function vaiAlerta(k,area){est.al=k;est.alFica=true;est.orgao='';est.sit='';D.ir(AREA[area].tela)}
// tela inicial de Documentos: grupo "Vigilância Sanitária e Conselhos" (só quem tem doc_processos); cartão com zero não aparece
window.DOC_PROC={
  inicio:function(){if(!pode())return [];if(!est.l){if(!est.lendo){est.lendo=true;
      // falha aqui não apaga a tela inicial: só deixa de mostrar o grupo
      api('lista').then(function(r){est.l=r;if(D.estado.tela==='doc-inicio'&&window.DOC_API)DOC_API.render()}).catch(function(){}).then(function(){est.lendo=false})}return []}
    var hoje=est.l.hoje, n=function(k){return est.l.processos.filter(function(p){return alerta(p,k,hoje)}).length};
    var it=[{k:'venc',det:'Situação Responder com o prazo já passado.',c:'--red'},{k:'d7',det:'Situação Responder com prazo nos próximos 7 dias.',c:'--amber'},
      {k:'sem',det:'Situação Responder sem prazo cadastrado.',c:'--amber'},{k:'conf',det:'Situação ou prazo ainda não confirmados em documento.',c:'--blue'}]
      .map(function(x){return {acao:ALERTA[x.k],det:x.det,c:x.c,n:n(x.k),ir:'doc-processos:'+x.k,u:'processos'}}).filter(function(x){return x.n});
    return it.length?[{g:'Vigilância Sanitária e Conselhos',itens:it}]:[];
  },
  // cartão clicado: abre a área que tem processo com o alerta (Vigilância primeiro), já filtrada
  ir:function(q){if(q[0]!=='doc-processos'||!ALERTA[q[1]]||!est.l)return false;var hoje=est.l.hoje;
    var a=['vigilancia','conselho'].filter(function(k){return est.l.processos.some(function(p){return p.area===k&&alerta(p,q[1],hoje)})})[0]||'vigilancia';vaiAlerta(q[1],a);return true}
};
// na ficha, o menu marca a área do processo aberto
function marcaArea(){var p=est.p&&est.p.processo;if(p&&p.id===est.id&&D.estado.tela==='doc-processo'){est.area=p.area;D.estado.menu=AREA[p.area].tela;D.marcaMenu()}}
M.telas['doc-processo']={render:render,abrir:function(){if(pode()&&est.id){render();carregaProcesso()}else D.ir(AREA[est.area].tela)}};
M.rotas.push([/^(doc-vigilancia|doc-conselhos)\/([0-9a-f-]{36})$/i,function(m){
  if(!pode()){D.ir('doc-inicio');return}
  var k=areaDaTela(m[1].toLowerCase());if(est.area!==k){est.area=k;est.orgao='';est.sit=''}
  est.un=m[2].toLowerCase();
  D.estado.tela=D.estado.menu=AREA[k].tela;D.marcaMenu();render();window.scrollTo(0,0);carregaLista();
}]);
M.rotas.push([/^doc-processo\/([0-9a-f-]{36})$/i,function(m){
  if(!pode()){D.ir('doc-inicio');return}
  est.id=m[1].toLowerCase();
  D.estado.tela='doc-processo';D.estado.menu=AREA[est.area].tela;D.marcaMenu();render();window.scrollTo(0,0);
  if(!est.l) carregaLista(); carregaProcesso();
}]);
M.cliques.push(function(b){
  var a=b.dataset.proc;if(!a)return;
  if(a==='fechar')D.fecharDlg();
  else if(a==='outra')vaiAlerta(est.al,Object.keys(AREA).filter(function(k){return k!==est.area})[0]);
  else if(a==='novo'){if(est.l)formProcesso({unidade_id:D.estado.unidade||est.un})}
  else if(a==='editar')formProcesso(est.p.processo);
  else if(a==='anexar')formArquivo();
  else{
    var j=window.open('','_blank');
    api('abrir',{arquivo_id:b.dataset.id,baixar:a==='baixar'}).then(function(r){if(j)j.location=r.url;else location.href=r.url}).catch(function(x){if(j)j.close();D.avisar(x.message)});
  }
  return true;
});
// "Limpar filtros" comum do sistema (datas.js) também zera Órgão, Situação e Alerta destas listas
document.addEventListener('click',function(e){if(areaDaTela(D.estado.tela)&&e.target.closest&&e.target.closest('#limpa-tudo')&&(est.orgao||est.sit||est.al)){est.orgao='';est.sit='';est.al='';setTimeout(render,0)}},true);
M.mudancas.push(function(t){if(!t.dataset.pproc)return;est[t.dataset.pproc]=t.value;render();return true});
M.envios.push(function(e){
  var f=e.target;if(f.id!=='proc-form'&&f.id!=='proc-anexo')return;
  e.preventDefault();
  var bt=f.querySelector('button[type=submit]');bt.disabled=true;
  var p;
  if(f.id==='proc-anexo') p=enviaArquivo(f).then(function(m){D.fecharDlg();D.avisar(m);carregaProcesso()});
  else{
    var novo=$('#dlg-titulo').textContent==='Novo processo';
    var d={id:novo?undefined:est.id,unidade_id:f.unidade_id.value,area:f.area.value,orgao:f.orgao.value,numero:f.numero.value,assunto:f.assunto.value,profissional:f.profissional.value,situacao:f.situacao.value,
      prazo:f.prazo.value,observacao:f.observacao.value,conferir:f.conferir.checked,justificativa:f.justificativa?f.justificativa.value:''};
    p=api('salvar',d).then(function(r){D.fecharDlg();D.avisar('Salvo.');est.id=r.id;if(novo){est.p=null;location.hash='#doc-processo/'+r.id}else carregaProcesso();carregaLista()});
  }
  p.catch(erro).then(function(){bt.disabled=false});
  return true;
});
})();
