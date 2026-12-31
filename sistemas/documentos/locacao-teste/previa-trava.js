/* prévia de teste: trava na saída (fetch). Só passam: leituras, login e a função/pasta de teste da Locação. Carregar ANTES de supabase.js e app.js */
(function(){
  var orig=window.fetch.bind(window),LER={};
  // mesma lista de leituras do app.js (LEITURA_API), mais as leituras do Documentos usadas na prévia
  'acesso_catalogo aprovacoes busca cad_pendencias cad_pessoa cad_pessoas cad_unidade cad_unidades cadastro datas estoque ficha filtros historico inicio inventario inventarios lista meses notas_lista np_opcoes np_receitas omie_status opcoes pagamentos painel pedido pedidos pedidos_livres precos_cobrar precos_historico precos_lista produtos receita receitas resumo resumo_lab sessao sol_ficha sol_lista sol_opcoes sol_receitas termo_alertas termo_ficha termo_lista termo_pessoas termo_rts termo_validade termos unidades usuario_ficha usuarios_lista acesso arquivo abrir_arquivo consulta cobrancas_lista processos processo'.split(' ').forEach(function(a){LER[a]=1});
  function pode(u,m,corpo){
    var p=u.pathname;
    if(m==='GET'||m==='HEAD')return true;
    if(p==='/functions/v1/locacao-teste-api')return true;
    if(p.indexOf('/functions/v1/')===0){var a='';try{a=JSON.parse(corpo).acao}catch(e){}return LER.hasOwnProperty(a)}
    if(p.indexOf('/storage/v1/')===0)return /^\/storage\/v1\/object\/upload\/sign\/locacao-teste\//.test(p);
    if(p.indexOf('/auth/v1/')===0)return m==='POST'&&/^\/auth\/v1\/(token|logout|factors\/[^/]+\/(challenge|verify))$/.test(p);
    return p==='/rest/v1/rpc/pedidos_copia_situacao';
  }
  window.fetch=function(alvo,op){
    var pedido=typeof Request!=='undefined'&&alvo instanceof Request,u=new URL(pedido?alvo.url:String(alvo),location.href),m=String((op&&op.method)||(pedido&&alvo.method)||'GET').toUpperCase();
    if(pode(u,m,op&&op.body))return orig(alvo,op);
    return Promise.resolve(new Response(JSON.stringify({erro:'Prévia de teste: só a aba Locação grava (na área de teste).'}),{status:403,headers:{'Content-Type':'application/json'}}));
  };
})();
