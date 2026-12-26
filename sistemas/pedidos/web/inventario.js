/* Inventário mensal pelo link único, sem login (decisão do dono, 16/12/2026). Servidor: inventario-publico.
   A pessoa escolhe a unidade, digita o nome e a quantidade em estoque de cada item; a resposta vai para o Compras conferir.
   (26/12/2026) Depois da contagem, ou direto pelo atalho, a unidade também pede reposição ao Compras: a solicitação vira pedido de compra. */
(function(){
"use strict";
var URL_API='https://xqxjmeioodmdhxhivyqu.supabase.co/functions/v1/inventario-publico';
var K=new URLSearchParams(location.search).get('k')||'';
var $=function(s){return document.querySelector(s)}, d=null;
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
async function api(acao,dados){var r=await fetch(URL_API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({acao:acao,k:K},dados||{}))});var j=await r.json().catch(function(){return {erro:'Sem resposta do servidor.'}});if(!r.ok)throw new Error(j.erro||'Erro.');return j}
function campo(rot,html){return '<label class="campo"><span class="rot">'+esc(rot)+'</span>'+html+'</label>'}
function tela(){
  var cats={}, ordem=[]; d.itens.forEach(function(i){var c=i.categoria||'Itens';if(!cats[c]){cats[c]=[];ordem.push(c)}cats[c].push(i)});
  $('#inv').innerHTML='<h1>Inventário de '+esc(d.mes_nome)+'</h1><p class="nota">Conte o que está no estoque da unidade hoje. Preencha todos os itens; quando não houver, digite 0.</p>'+
    '<section class="sec"><div class="sh"><h2>Quem está contando</h2></div><div class="cp"><div class="duas">'+
      campo('Unidade','<select class="ent" id="iv-un"><option value="">— escolha —</option>'+d.unidades.map(function(u){return '<option value="'+esc(u.id)+'">'+esc(u.nome)+'</option>'}).join('')+'</select>')+
      campo('Seu nome','<input class="ent" id="iv-nome" maxlength="120" autocomplete="name">')+'</div></div></section>'+
    '<section class="sec"><div class="sh"><h2>Quantidade em estoque</h2></div><div class="tabela"><table class="inv-t"><thead><tr><th>Item</th><th class="r">Quantidade</th></tr></thead><tbody>'+
      ordem.map(function(c){return '<tr class="inv-g"><td colspan="2">'+esc(c)+'</td></tr>'+cats[c].map(function(i){return '<tr><td>'+esc(i.descricao)+(i.apresentacao?' <small class="fraco">'+esc(i.apresentacao)+'</small>':'')+'</td><td class="r"><input class="ent inv-q" data-p="'+esc(i.id)+'" inputmode="numeric" aria-label="Quantidade de '+esc(i.descricao)+'"></td></tr>'}).join('')}).join('')+
    '</tbody></table></div><div class="cp">'+campo('Observação (opcional: avaria, validade vencendo, etc.)','<textarea class="ent" id="iv-obs" maxlength="1000" rows="2"></textarea>')+
    '<div id="iv-erro"></div><div class="acoes-f"><button type="button" class="botao" id="iv-env">Enviar contagem</button></div>'+
    '<p class="nota">Só precisa pedir um item agora, sem fazer a contagem? <button type="button" class="link" id="iv-pedir0" style="background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit">Pedir reposição</button></p></div></section>';
}
async function enviar(){
  var bt=$('#iv-env'), e=$('#iv-erro'), itens=[].map.call(document.querySelectorAll('.inv-q'),function(i){return {produto_id:i.dataset.p,qtd:i.value.trim()}});
  var falta=itens.filter(function(i){return i.qtd===''}).length;
  if(!$('#iv-un').value){e.innerHTML='<div class="erro">Escolha a unidade.</div>';return}
  if($('#iv-nome').value.trim().length<3){e.innerHTML='<div class="erro">Digite o seu nome.</div>';return}
  if(falta){e.innerHTML='<div class="erro">Faltam '+falta+' item(ns). Quando não houver, digite 0.</div>';return}
  e.innerHTML=''; bt.disabled=true; bt.textContent='Enviando…';
  try{var r=await api('enviar',{unidade_id:$('#iv-un').value,responsavel:$('#iv-nome').value,obs:$('#iv-obs').value,itens:itens});
    $('#inv').innerHTML='<section class="sec"><div class="cp"><h1>'+(r.repetido?'Contagem recebida, com aviso':'Contagem recebida')+'</h1><p>'+esc(r.mensagem)+'</p><div class="acoes-f"><button type="button" class="botao" id="iv-pedir1" data-un="'+esc($('#iv-un').value)+'" data-nome="'+esc($('#iv-nome').value)+'">Pedir reposição agora</button></div><p class="nota">Se não precisa pedir nada, pode fechar esta página.</p></div></section>'}
  catch(x){bt.disabled=false;bt.textContent='Enviar contagem';e.innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}
/* ---------- Pedir reposição (26/12/2026) ---------- */
var P={un:'',nome:'',cat:null};
async function abrirPedir(un,nome){
  P.un=un||''; P.nome=nome||P.nome||'';
  $('#inv').innerHTML='<p class="vazio">Carregando…</p>';
  try{P.cat=await api('catalogo',{unidade_id:P.un});telaPedir()}
  catch(x){$('#inv').innerHTML='<section class="sec"><div class="cp"><p class="erro">'+esc(x.message)+'</p></div></section>'}
}
function telaPedir(){
  var c=P.cat, un=P.un;
  var h='<h1>Pedir reposição</h1><p class="nota">Digite a quantidade do que a unidade precisa. O que ficar em branco não entra no pedido. O Compras confere e envia ao fornecedor.</p>'+
    '<section class="sec"><div class="sh"><h2>Quem está pedindo</h2></div><div class="cp"><div class="duas">'+
      campo('Unidade','<select class="ent" id="pd-un"><option value="">— escolha —</option>'+c.unidades.map(function(u){return '<option value="'+esc(u.id)+'"'+(u.id===un?' selected':'')+'>'+esc(u.nome)+'</option>'}).join('')+'</select>')+
      campo('Seu nome','<input class="ent" id="pd-nome" maxlength="120" autocomplete="name" value="'+esc(P.nome)+'">')+'</div></div></section>';
  if(!un) h+='<p class="nota">Escolha a unidade para ver o estoque e os itens.</p>';
  else c.fornecedores.forEach(function(f){
    h+='<section class="sec"><div class="sh"><h2>'+esc(f.nome)+'</h2></div><div class="tabela"><table class="inv-t"><thead><tr><th>Item</th><th class="r">Em estoque</th><th class="r">Quero pedir</th></tr></thead><tbody>'+
      f.itens.map(function(i){
        var baixo=i.estoque!=null&&i.estoque<=0;
        return '<tr><td>'+esc(i.descricao)+(i.apresentacao?' <small class="fraco">'+esc(i.apresentacao)+'</small>':'')+(i.multiplo>1?' <small class="fraco">(caixa de '+i.multiplo+')</small>':'')+'</td>'+
          '<td class="r'+(baixo?' fraco':'')+'">'+(i.estoque==null?'<span class="fraco">sem contagem</span>':(baixo?'<b>zerado</b>':i.estoque))+'</td>'+
          '<td class="r"><input class="ent pd-q" inputmode="numeric" style="width:84px;text-align:right" data-p="'+esc(i.id)+'" aria-label="Quantidade de '+esc(i.descricao)+'"></td></tr>'}).join('')+
      '</tbody></table></div></section>';
  });
  if(un) h+='<section class="sec"><div class="sh"><h2>Urgência</h2></div><div class="cp">'+
    '<label class="campo"><span class="rot"><input type="checkbox" id="pd-urg"> É urgente (falta no estoque)</span></label>'+
    '<label class="campo"><span class="rot">Se for urgente, explique por quê</span><textarea class="ent" id="pd-motivo" maxlength="300" rows="2"></textarea></label>'+
    '<label class="campo"><span class="rot">Observação (opcional)</span><textarea class="ent" id="pd-obs" maxlength="1000" rows="2"></textarea></label>'+
    '<div id="pd-erro"></div><div class="acoes-f"><button type="button" class="botao" id="pd-env">Solicitar ao Compras</button></div></div></section>';
  $('#inv').innerHTML=h;
}
async function enviarPedido(){
  var bt=$('#pd-env'), e=$('#pd-erro'), un=$('#pd-un').value, nome=$('#pd-nome').value;
  var itens=[].map.call(document.querySelectorAll('.pd-q'),function(i){return {produto_id:i.dataset.p,qtd:i.value.trim()}}).filter(function(i){return i.qtd!==''&&i.qtd!=='0'});
  if(!un){e.innerHTML='<div class="erro">Escolha a unidade.</div>';return}
  if(nome.trim().length<3){e.innerHTML='<div class="erro">Digite o seu nome.</div>';return}
  if(!itens.length){e.innerHTML='<div class="erro">Digite a quantidade de pelo menos um item.</div>';return}
  var urg=$('#pd-urg').checked, motivo=$('#pd-motivo').value;
  if(urg&&motivo.trim().length<5){e.innerHTML='<div class="erro">Para pedido urgente, explique o motivo.</div>';return}
  e.innerHTML=''; bt.disabled=true; bt.textContent='Enviando…';
  try{var r=await api('solicitar',{unidade_id:un,responsavel:nome,urgente:urg,motivo:motivo,obs:$('#pd-obs').value,itens:itens});
    $('#inv').innerHTML='<section class="sec"><div class="cp"><h1>Solicitação recebida</h1><p>'+esc(r.mensagem)+'</p><p class="nota">Pode fechar esta página.</p></div></section>'}
  catch(x){bt.disabled=false;bt.textContent='Solicitar ao Compras';e.innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}
document.addEventListener('click',function(ev){var id=ev.target&&ev.target.id;
  if(id==='iv-env')enviar();
  else if(id==='iv-pedir0')abrirPedir($('#iv-un')?$('#iv-un').value:'',$('#iv-nome')?$('#iv-nome').value:'');
  else if(id==='iv-pedir1')abrirPedir(ev.target.dataset.un,ev.target.dataset.nome);
  else if(id==='pd-env')enviarPedido()});
document.addEventListener('change',function(ev){if(ev.target&&ev.target.id==='pd-un'){P.nome=$('#pd-nome').value;abrirPedir(ev.target.value,P.nome)}});
(async function(){try{d=await api('form');tela()}catch(x){$('#inv').innerHTML='<section class="sec"><div class="cp"><p class="erro">'+esc(x.message)+'</p></div></section>'}})();
})();
