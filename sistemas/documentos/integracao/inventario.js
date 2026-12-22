/* Inventário mensal pelo link único, sem login (decisão do dono, 16/12/2026). Servidor: inventario-publico.
   A pessoa escolhe a unidade, digita o nome e a quantidade em estoque de cada item; a resposta vai para o Compras conferir. */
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
    '<div id="iv-erro"></div><div class="acoes-f"><button type="button" class="botao" id="iv-env">Enviar contagem</button></div></div></section>';
}
async function enviar(){
  var bt=$('#iv-env'), e=$('#iv-erro'), itens=[].map.call(document.querySelectorAll('.inv-q'),function(i){return {produto_id:i.dataset.p,qtd:i.value.trim()}});
  var falta=itens.filter(function(i){return i.qtd===''}).length;
  if(!$('#iv-un').value){e.innerHTML='<div class="erro">Escolha a unidade.</div>';return}
  if($('#iv-nome').value.trim().length<3){e.innerHTML='<div class="erro">Digite o seu nome.</div>';return}
  if(falta){e.innerHTML='<div class="erro">Faltam '+falta+' item(ns). Quando não houver, digite 0.</div>';return}
  e.innerHTML=''; bt.disabled=true; bt.textContent='Enviando…';
  try{var r=await api('enviar',{unidade_id:$('#iv-un').value,responsavel:$('#iv-nome').value,obs:$('#iv-obs').value,itens:itens});
    $('#inv').innerHTML='<section class="sec"><div class="cp"><h1>'+(r.repetido?'Contagem recebida, com aviso':'Contagem recebida')+'</h1><p>'+esc(r.mensagem)+'</p><p class="nota">Pode fechar esta página.</p></div></section>'}
  catch(x){bt.disabled=false;bt.textContent='Enviar contagem';e.innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
}
document.addEventListener('click',function(ev){if(ev.target&&ev.target.id==='iv-env')enviar()});
(async function(){try{d=await api('form');tela()}catch(x){$('#inv').innerHTML='<section class="sec"><div class="cp"><p class="erro">'+esc(x.message)+'</p></div></section>'}})();
})();
