/* prévia de teste (Locação, 31/12/2026): abre na aba Locação, com o menu aberto e a faixa roxa */
window.LOC_TESTE=true; /* usa a área de teste (locacao-teste-api) */
if(!location.hash||location.hash==='#inicio'){try{history.replaceState(null,'','#doc-locacao')}catch(e){location.hash='#doc-locacao'}}
try{if(!localStorage.getItem('dh-previa-menu')){localStorage.setItem('dh-menu','amp');localStorage.setItem('dh-previa-menu','1')}}catch(e){}
document.addEventListener('DOMContentLoaded',function(){
  var st=document.createElement('style');st.textContent='.previa-faixa{background:#5b3fa8;color:#fff;font:600 13px/1.3 system-ui,sans-serif;text-align:center;padding:6px 12px;position:sticky;top:0;z-index:60}';document.head.appendChild(st);
  var b=document.createElement('div');b.className='previa-faixa';b.textContent='Prévia de teste — aba Locação na área de teste. Os outros módulos não gravam nada nesta prévia.';document.body.insertBefore(b,document.body.firstChild)});
