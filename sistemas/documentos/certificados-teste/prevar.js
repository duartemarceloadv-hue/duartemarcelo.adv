/* prévia de teste (etapa 3): abre no módulo Documentos regulatórios, com o menu aberto */
if(!location.hash||location.hash==='#inicio'){try{history.replaceState(null,'','#doc-inicio')}catch(e){location.hash='#doc-inicio'}}
try{if(!localStorage.getItem('dh-previa-menu')){localStorage.setItem('dh-menu','amp');localStorage.setItem('dh-previa-menu','1')}}catch(e){}
document.addEventListener('DOMContentLoaded',function(){var b=document.createElement('div');b.className='previa-faixa';b.textContent='Prévia de teste — Certificados com os dados da carga de teste; Acessos ainda com exemplos. Nada é gravado no sistema real.';document.body.insertBefore(b,document.body.firstChild)});
