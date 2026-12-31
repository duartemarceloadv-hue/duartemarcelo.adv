/* prévia de teste: fora da aba Locação nada é gravado; só leituras passam (a Locação usa a sua função de teste) */
(function(){var D=window.DH;if(!D||!D.api)return;var orig=D.api,LER=['eu','sessao','unidades','painel','ficha','arquivo','consulta','cobrancas_lista','processos','processo','inicio','lista','busca'];
D.api=function(a,d,u){if(u&&/locacao-teste-api/.test(u))return orig.apply(this,arguments);if(LER.indexOf(a)<0)return Promise.reject(new Error('Prévia de teste: só a aba Locação grava (na área de teste).'));return orig.apply(this,arguments)};})();
