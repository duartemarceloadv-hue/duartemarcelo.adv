// Fase 4: liga a versão de teste do Início (só nesta página). ?perfil=admin|compras|financeiro|socio|unidade troca a visão para comparar.
window.PREVIA_INICIO = true;
(function () { var m = /[?&]perfil=(admin|compras|financeiro|socio|unidade)\b/.exec(location.search); if (m) window.PREVIA_PERFIL = m[1]; })();
