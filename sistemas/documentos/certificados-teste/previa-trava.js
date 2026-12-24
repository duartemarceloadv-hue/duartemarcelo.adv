/* prévia de teste: no módulo Documentos só a leitura funciona; qualquer gravação é recusada aqui, antes de sair do navegador */
(function(){var D=window.DH;if(!D||!D.api)return;var orig=D.api,LER=['eu','painel','ficha','arquivo','consulta','cobrancas_lista','processos','processo'];
D.api=function(a,d,u){if(u===D.docApi&&LER.indexOf(a)<0)return Promise.reject(new Error('Prévia de teste: nada é gravado.'));return orig.apply(this,arguments)};})();
