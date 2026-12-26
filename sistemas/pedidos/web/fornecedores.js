/* Cadastros › Fornecedores: lista e, na ficha, dados e documentos com validade. Produtos e preços da ficha vêm de precos.js. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc;
function api(a,d){return D.api(a,d,D.fornApi)}
var TIPOS=['Alvará de funcionamento','Licença sanitária','Autorização de funcionamento (Anvisa)','Autorização especial (Anvisa)','Certidão de responsabilidade técnica','Cartão CNPJ','Contrato social','Contrato ou tabela comercial','Certificado de análise ou qualidade','Outro'];
var CAMPOS=[['endereco','Endereço com CEP'],['contato','Pessoa de contato'],['email','E-mail'],['telefone','Telefone'],['condicao_pagamento','Condição de pagamento'],['obs','Observações']];
var est={resumo:null,f:null,lab:null};
/* (lote 4) toda mudança no cadastro do fornecedor pede justificativa (fica no registro de alterações) */
function JUST(){return D.campoD('Justificativa (obrigatória)','<textarea class="ent" id="fo-just-c" maxlength="500"></textarea>')}
function just(){var j=$('#fo-just-c');return j?j.value.trim():''}
function cnpj(v){var d=String(v||'').replace(/\D/g,'');return d.length===14?d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):(v||'—')}
function caixa(t,ac,corpo){return '<section class="sec"><div class="sh"><h2>'+esc(t)+'</h2></div><div class="cp rc-cp">'+corpo+(ac?'<div class="acoes-f">'+ac+'</div>':'')+'</div></section>'}

function lista(d){
  var eu=D.eu()||{}, comp=(eu.permissoes||[]).indexOf('comp_cadastrar')>=0;
  var novo=comp?'<button type="button" class="botao" data-cad="forn-novo">Novo fornecedor</button>':(d&&d.pode_editar?'<button type="button" class="botao" data-pr-forn="">Novo fornecedor</button>':'');
  var h=D.titulo('Fornecedores',novo,'Abra o fornecedor para ver e alterar dados, documentos, produtos e preços.');
  if(!d) return h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';
  if(!est.resumo) api('resumo').then(function(r){est.resumo={};r.itens.forEach(function(x){est.resumo[x.id]=x});if(D.estado.tela==='fornecedores')$('#tela').innerHTML=lista(d)}).catch(function(x){D.avisar(x.message)});
  h+='<div class="tabela cartoes"><table><thead><tr><th>Fornecedor</th><th>CNPJ</th><th class="r">Prazo de envio</th><th>Condição de pagamento</th><th class="r">Produtos ativos</th><th class="r">Documentos</th><th>Validade</th><th>Situação</th></tr></thead><tbody>';
  d.labs.filter(function(l){return l.id!=='DIV'}).forEach(function(l){
    var r=(est.resumo||{})[l.id]||{};
    var val=!est.resumo?'…':(r.vencidos?D.tag([D.plural(r.vencidos,'vencido','vencidos'),'d']):(r.vencendo?D.tag([D.plural(r.vencendo,'vence','vencem')+' em 30 dias','a']):(r.docs?D.tag(['Em dia','s']):D.tag(['Sem documentos','n']))));
    h+='<tr class="lp" data-forn="'+esc(l.id)+'" tabindex="0"><td class="c1"><b>'+esc(l.nome)+'</b></td><td class="cl num">'+esc(cnpj(l.cnpj))+'</td><td class="cl r num">'+(l.prazo!=null?l.prazo+' dias':'—')+'</td><td class="cl">'+esc(r.condicao_pagamento||'—')+'</td><td class="cl r num">'+d.produtos.filter(function(p){return p.lab===l.id&&p.ativo}).length+'</td><td class="cl r num">'+(r.docs||0)+'</td><td class="cl">'+val+'</td><td class="cl">'+(l.ativo?'Ativo':'Inativo')+'</td></tr>';
  });
  return h+'</tbody></table></div>';
}
function pintaFicha(){
  var alvo=$('#forn-extra'); if(!alvo||!est.f) return;
  var f=est.f,l=est.lab,ed=f.pode_editar;
  var dados='<dl class="kv kv3">'+D.kvi('CNPJ',esc(cnpj(l.cnpj)))+D.kvi('Prazo de envio',l.prazo!=null?l.prazo+' dias':'—')+D.kvi('Situação',l.ativo?'Ativo':'Inativo')+CAMPOS.map(function(c){return D.kvi(c[1],esc(f.dados[c[0]]||'—'))}).join('')+'</dl>';
  var docs=f.docs.length?'<div class="tabela sem-borda"><table data-funil="nao"><thead><tr><th>Documento</th><th>Arquivo</th><th>Emissão</th><th>Validade</th><th></th></tr></thead><tbody>'+f.docs.map(function(x){
    var venc=x.validade&&x.validade<f.hoje, perto=x.validade&&!venc&&(new Date(x.validade)-new Date(f.hoje))<=30*864e5;
    return '<tr><td>'+esc(x.tipo)+'</td><td><button type="button" class="btn sm" data-fo-arq="'+esc(x.arquivo_id)+'">Ver arquivo</button> <span class="fraco">'+esc(x.arquivo)+'</span></td><td class="num">'+(x.emissao?D.dt(x.emissao):'—')+'</td><td class="num">'+(x.validade?D.dt(x.validade):'—')+(venc?' '+D.tag(['Vencido','d']):(perto?' '+D.tag(['Vence em breve','a']):''))+'</td><td class="r">'+(ed?'<button type="button" class="btn sm" data-fo-ret="'+esc(x.id)+'">Retirar</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="fraco">Nenhum documento anexado.</p>';
  alvo.innerHTML=caixa('Dados',ed?'<button type="button" class="btn" id="fo-dados">Editar dados</button>':'',dados)+caixa('Documentos',ed?'<button type="button" class="btn pri" id="fo-doc">Anexar documento</button>':'',docs)+'<div id="forn-compras"></div>';
  if(D.comprasForn) D.comprasForn(l);
}
async function carregaFicha(lab){
  var novo=!est.lab||est.lab.id!==lab.id; est.lab=lab; if(novo) est.f=null; else pintaFicha();
  try{var r=await api('ficha',{id:lab.id});if(est.lab.id!==lab.id)return;est.f=r;pintaFicha()}catch(x){var a=$('#forn-extra');if(a)a.innerHTML='<p class="vazio">'+esc(x.message)+'</p>'}
}
D.forn={lista:lista,ficha:function(l){if(l)carregaFicha(l)}};

M.cliques.push(function(b){
  if(b.dataset.foArq){D.abrirArquivo(b.dataset.foArq,function(i){return api('arquivo',{arquivo_id:i})});return true}
  if(b.dataset.foRet){D.abrirDlg('Retirar documento','<form id="f-fo-ret" data-id="'+esc(b.dataset.foRet)+'" novalidate><div class="dlg-corpo"><p class="nota">Sai da lista; o arquivo continua guardado.</p>'+JUST()+D.rodapeDlg('Retirar'));return true}
  if(b.id==='fo-dados'){D.abrirDlg('Dados do fornecedor','<form id="f-fo-dados" novalidate><div class="dlg-corpo">'+CAMPOS.map(function(c){return D.campoD(c[1],'<input class="ent" data-fo="'+c[0]+'" maxlength="400" value="'+esc(est.f.dados[c[0]]||'')+'">')}).join('')+JUST()+D.rodapeDlg('Gravar'));return true}
  if(b.id==='fo-doc'){D.abrirDlg('Anexar documento','<form id="f-fo-doc" novalidate><div class="dlg-corpo">'+D.campoD('Tipo de documento','<select class="ent" id="fo-tipo">'+D.opt('','— escolha —','')+TIPOS.map(function(t){return D.opt(t,t,'')}).join('')+'</select>')+D.campoD('Nome do documento (se for "Outro")','<input class="ent" id="fo-outro" maxlength="120">')+D.campoD('Arquivo (PDF, JPG ou PNG)','<input class="ent" type="file" id="fo-arquivo" accept=".pdf,.jpg,.jpeg,.png">')+D.campoD('Emissão (opcional)','<input class="ent" type="date" id="fo-emi">')+D.campoD('Validade (opcional)','<input class="ent" type="date" id="fo-val">')+JUST()+D.rodapeDlg('Anexar'));return true}
  return false;
});
function envia(acao,dados){
  return api(acao,dados).then(function(r){D.fecharDlg();D.avisar(r.mensagem);est.resumo=null;carregaFicha(est.lab)}).catch(function(x){var b=document.querySelector('#dlg button[type=submit]');if(b)b.disabled=false;D.erroDlg(x)});
}
M.envios.push(function(e){
  var f=e.target, bt=f.querySelector&&f.querySelector('button[type=submit]');
  if(/^f-fo-/.test(f.id)){if(bt.disabled){e.preventDefault();return true}}
  if(f.id==='f-fo-ret'){e.preventDefault();if(just().length<5){D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');return true}envia('retirar',{doc_id:f.dataset.id,justificativa:just()});return true}
  if(f.id==='f-fo-dados'){e.preventDefault();if(just().length<5){D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');return true}var d={id:est.lab.id,justificativa:just()};[].forEach.call(f.querySelectorAll('[data-fo]'),function(i){d[i.dataset.fo]=i.value});envia('salvar_dados',d);return true}
  if(f.id==='f-fo-doc'){e.preventDefault();
    var tipo=$('#fo-tipo').value, a=$('#fo-arquivo').files[0];
    if(tipo==='Outro') tipo=$('#fo-outro').value.trim();
    if(!tipo){D.erroDlg('Informe o tipo de documento.');return true}
    if(!a){D.erroDlg('Escolha o arquivo.');return true}
    if(just().length<5){D.erroDlg('Escreva a justificativa (pelo menos 5 letras).');return true}
    if(a.size>10*1024*1024){D.erroDlg('O arquivo passa de 10 MB.');return true}
    var r=new FileReader(), emi=$('#fo-emi').value, val=$('#fo-val').value;
    bt.disabled=true;
    r.onload=function(){envia('anexar',{id:est.lab.id,justificativa:just(),tipo:tipo,emissao:emi,validade:val,arquivo:{nome:a.name,base64:String(r.result).replace(/^data:[^,]*,/,'')}})};
    r.readAsDataURL(a); return true}
  return false;
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('tr.lp[data-forn]')){e.preventDefault();e.target.click()}});
})();
