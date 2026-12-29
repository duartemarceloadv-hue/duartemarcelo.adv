/* Laboratório › Validar linhas da planilha (decisão do dono, 09/12/2026).
   O robô da planilha nunca cria pedido: a linha que não liga a nenhum pedido do sistema fica aqui.
   Operações liga a linha a um pedido existente ou cria o pedido, sempre com justificativa. */
(function(){
"use strict";
var D=window.DH, M=D.MOD, $=function(s){return document.querySelector(s)}, esc=D.esc;
var est={d:null,erro:''};
function api(a,d){return D.api(a,d)}
function valor(t){var n=D.numBR(t);return t&&isFinite(n)&&n>0?D.R(n):(t?esc(t):'—')}
// nome da unidade como está no cadastro quando a linha da planilha corresponde a uma unidade; senão, como veio
function semAc(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()}
function nomeUn(x){var uns=(est.d&&est.d.unidades)||[],u=null;
  if(x.unidade_id) u=uns.filter(function(k){return k.id===x.unidade_id})[0];
  if(!u&&x.unidade){var a=semAc(x.unidade);u=uns.filter(function(k){return semAc(k.nome)===a})[0]}
  return u?u.nome:(x.unidade||'')}
function pinta(){
  var el=$('#tela'); if(!el||D.estado.tela!=='planilha') return;
  var h=D.titulo('Validar linhas da planilha','','Linhas da planilha do Centro Paulista que não ligaram a nenhum pedido do sistema. O sistema não cria pedido sozinho: ligue a linha ao pedido certo ou crie o pedido.');
  if(est.erro){el.innerHTML=h+'<p class="vazio">'+esc(est.erro)+'</p>';return}
  if(!est.d){el.innerHTML=h+'<div class="tabela"><div class="vazio">Carregando…</div></div>';return}
  var l=est.d.linhas||[];
  if(!l.length){el.innerHTML=h+'<div class="tabela"><div class="vazio">Nenhuma linha para validar.</div></div>';return}
  h+='<div class="tabela pl-val"><table><thead><tr><th>Nº do laboratório</th><th>Unidade (planilha)</th><th>Data do pedido</th><th>Nº DH (planilha)</th><th class="r">Qtde</th><th class="r">Valor</th><th>Forma</th><th>Status</th><th class="pv">Por que validar</th><th>Pedidos do sistema que podem ser este</th><th class="r">Ação</th></tr></thead><tbody>';
  l.forEach(function(x){
    var sug=(x.sugestoes||[]).length?(x.sugestoes||[]).map(function(s){return esc(s.num_interno)+(s.enviado_em?' ('+D.dt(s.enviado_em)+')':'')+(s.rascunho?' — rascunho':'')}).join('<br>'):'<span class="fraco">nenhum</span>';
    h+='<tr><td class="num"><b>'+esc(x.num_lab)+'</b></td><td>'+esc(nomeUn(x)||'—')+'</td><td class="num">'+(x.data_pedido?D.dt(x.data_pedido):'—')+'</td><td class="num">'+esc(x.dh||'—')+'</td>'+
      '<td class="r num">'+esc(x.qtde||'—')+'</td><td class="r num" style="white-space:nowrap;overflow:visible;text-overflow:clip">'+valor(x.valor)+'</td><td>'+esc(x.forma||'—')+'</td><td>'+esc(x.status||'—')+'</td>'+
      '<td class="pv">'+esc(x.motivo||'—')+'</td><td class="num sg">'+sug+'</td>'+
      '<td class="r"><button type="button" class="btn sm" data-pl-resolver="'+esc(x.num_lab)+'" title="Ligar a um pedido do sistema ou criar o pedido">Resolver</button></td></tr>';
  });
  el.innerHTML=h+'</tbody></table></div>';
}
async function carrega(){
  est.erro=''; pinta();
  try{est.d=await api('planilha_validar',{})}catch(x){est.erro=x.message}
  pinta();
}
function linha(n){return ((est.d&&est.d.linhas)||[]).filter(function(x){return x.num_lab===n})[0]}
function resumo(x){return '<p class="nota">Linha '+esc(x.num_lab)+' da planilha: '+esc(nomeUn(x)||'unidade não informada')+(x.data_pedido?', pedido de '+D.dt(x.data_pedido):'')+(x.dh?', '+esc(x.dh):'')+'.</p>'}
var JUST='<label class="campo"><span>Justificativa</span><textarea class="ent" id="pl-just" rows="2" maxlength="500"></textarea></label>';
M.telas.planilha={render:pinta,abrir:function(){est.d=null;carrega()}};
M.cliques.push(function(b){
  // "Resolver": uma janela com as duas saídas (ligar a um pedido existente ou criar o pedido)
  if(b.dataset.plResolver){var z=linha(b.dataset.plResolver); if(!z) return true;
    var n=(z.sugestoes||[]).length;
    D.abrirDlg('Resolver a linha '+z.num_lab,'<div class="dlg-corpo">'+resumo(z)+
      (z.motivo?'<p class="nota">Por que validar: '+esc(z.motivo)+'</p>':'')+
      '<p class="nota">'+(n?n+(n>1?' pedidos do sistema podem ser este.':' pedido do sistema pode ser este.'):'Nenhum pedido do sistema parecido.')+' Escolha o que fazer:</p>'+
      '<div class="pl-esc"><button type="button" class="btn" data-pl-ligar="'+esc(z.num_lab)+'">Ligar a um pedido</button><button type="button" class="btn" data-pl-criar="'+esc(z.num_lab)+'">Criar pedido</button></div></div>');
    return true}
  if(b.dataset.plLigar){var x=linha(b.dataset.plLigar); if(!x) return true;
    var ops=(x.sugestoes||[]).map(function(s){return D.opt(s.pedido_id,s.num_interno+' — '+(s.unidade||'')+(s.enviado_em?', enviado em '+D.dt(s.enviado_em):'')+(s.rascunho?' (rascunho)':''),'')}).join('');
    D.abrirDlg('Ligar a um pedido','<form id="f-pl-ligar" data-n="'+esc(x.num_lab)+'" novalidate><div class="dlg-corpo">'+resumo(x)+
      D.campoD('Pedido do sistema',ops?'<select class="ent" id="pl-ped">'+D.opt('','— escolha —','')+ops+'</select>':'<p class="fraco">Nenhum pedido da mesma unidade sem nº do laboratório. Se o pedido existe com outra unidade, corrija a unidade na ficha antes.</p>')+
      JUST+D.rodapeDlg('Ligar'));
    return true}
  if(b.dataset.plCriar){var y=linha(b.dataset.plCriar); if(!y) return true;
    var uns=(est.d.unidades||[]).map(function(u){return D.opt(u.id,u.nome,y.unidade_id||'')}).join('');
    D.abrirDlg('Criar pedido','<form id="f-pl-criar" data-n="'+esc(y.num_lab)+'" novalidate><div class="dlg-corpo">'+resumo(y)+
      '<p class="nota">Use só quando o pedido não existe no sistema. Unidade, data, quantidade e valor vêm da planilha; os itens são conferidos quando chegarem o pedido de venda e a nota.</p>'+
      D.campoD('Unidade','<select class="ent" id="pl-un">'+D.opt('','— escolha —',y.unidade_id||'')+uns+'</select>')+
      JUST+D.rodapeDlg('Criar pedido'));
    return true}
  return false;
});
function envia(acao,dados){
  return api(acao,dados).then(function(r){D.fecharDlg();D.avisar(r.mensagem);carrega()}).catch(function(x){var b=document.querySelector('#dlg button[type=submit]');if(b)b.disabled=false;D.erroDlg(x)});
}
M.envios.push(function(e){
  var f=e.target; if(!/^f-pl-/.test(f.id||'')) return false;
  e.preventDefault();
  var bt=f.querySelector('button[type=submit]'); if(bt&&bt.disabled) return true;
  var just=($('#pl-just').value||'').trim();
  if(f.id==='f-pl-ligar'){var p=$('#pl-ped'); if(!p||!p.value){D.erroDlg('Escolha o pedido.');return true}
    if(just.length<5){D.erroDlg('Escreva a justificativa.');return true}
    bt.disabled=true; envia('planilha_ligar',{num_lab:f.dataset.n,pedido_id:p.value,justificativa:just}); return true}
  if(f.id==='f-pl-criar'){var u=$('#pl-un'); if(!u.value){D.erroDlg('Escolha a unidade.');return true}
    if(just.length<5){D.erroDlg('Escreva a justificativa.');return true}
    bt.disabled=true; envia('planilha_criar',{num_lab:f.dataset.n,unidade_id:u.value,justificativa:just}); return true}
  return true;
});
})();
