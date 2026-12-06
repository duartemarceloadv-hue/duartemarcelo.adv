/* Leitor de PDF no navegador (pedido do dono, 06/12/2026): ao anexar um PDF com texto, mostra "o que li" para conferir.
   Nada sai do navegador e nada é gravado sozinho: quem confirma é a pessoa. PDF que é foto ou digitalização não tem texto:
   fica só guardado (a leitura por IA, só quando alguém clicar, é uma etapa futura). Biblioteca: vendor/pdfjs (pdf.js 3.11.174, Apache-2.0). */
(function(){
"use strict";
var D=window.DH, esc=D.esc, carregando=null;
var MAX_PAG=6;

function script(src){return new Promise(function(ok,no){var s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=function(){no(new Error('Não consegui carregar o leitor de PDF.'))};document.head.appendChild(s)})}
function lib(){
  if(window.pdfjsLib&&window.pdfjsLib.GlobalWorkerOptions.workerSrc) return Promise.resolve(window.pdfjsLib);
  if(!carregando) carregando=script('vendor/pdfjs/pdf.min.js').then(function(){window.pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdfjs/pdf.worker.min.js';return window.pdfjsLib});
  return carregando;
}
async function texto(buf){
  var L=await lib(), doc=await L.getDocument({data:buf}).promise, out=[];
  for(var p=1;p<=Math.min(doc.numPages,MAX_PAG);p++){
    var pg=await doc.getPage(p), tc=await pg.getTextContent(), linhas=[];
    tc.items.forEach(function(it){
      if(!it.str||!it.str.trim()) return;
      var y=Math.round(it.transform[5]), x=it.transform[4], l=linhas.filter(function(a){return Math.abs(a.y-y)<=2})[0];
      if(!l){l={y:y,t:[]};linhas.push(l)} l.t.push({x:x,s:it.str});
    });
    linhas.sort(function(a,b){return b.y-a.y}).forEach(function(l){out.push(l.t.sort(function(a,b){return a.x-b.x}).map(function(t){return t.s}).join(' '))});
    out.push('');
  }
  return out.join('\n');
}

var MONEY=/\d{1,3}(?:\.\d{3})*,\d{2}/g;
function num(s){return Number(String(s).replace(/\./g,'').replace(',','.'))}
function brl(n){return Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function iso(d){var m=/(\d{2})\/(\d{2})\/(\d{4})/.exec(d||'');return m?m[3]+'-'+m[2]+'-'+m[1]:null}
function unicos(a){return a.filter(function(x,i){return a.indexOf(x)===i})}
function cnpjFmt(d){return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5')}
function primeiro(re,t){var m=re.exec(t);return m?m[1]:null}

// chave de acesso da NF-e: 44 dígitos em grupos de 4; vale a que fecha o dígito verificador (módulo 11)
function dvChave(d){var p=2,soma=0;for(var i=42;i>=0;i--){soma+=Number(d[i])*p;p=p===9?2:p+1}var r=soma%11,dv=(r===0||r===1)?0:11-r;if(dv!==Number(d[43])) return false;
  var mes=Number(d.slice(4,6)), ano=Number(d.slice(2,4)), mod=d.slice(20,22);
  return mes>=1&&mes<=12&&ano>=15&&ano<=40&&(mod==='55'||mod==='65')&&cnpjOk(d.slice(6,20))}
function cnpjOk(c){
  var calc=function(n){var p=n-7,soma=0;for(var i=0;i<n;i++){soma+=Number(c[i])*p;p=p===2?9:p-1}var r=soma%11;return r<2?0:11-r};
  return calc(12)===Number(c[12])&&calc(13)===Number(c[13]);
}
function chave(t){
  var g=t.replace(/\n/g,' ').match(/\b\d{4}\b/g)||[];
  for(var i=0;i+11<=g.length;i++){var d=g.slice(i,i+11).join('');if(d.length===44&&dvChave(d))return d}
  return null;
}
// valor que está logo abaixo do rótulo (o DANFE imprime os rótulos numa linha e os valores na seguinte)
function abaixo(linhas,rotulo,ultimo){
  var i=linhas.findIndex(function(l){return rotulo.test(l)}); if(i<0) return null;
  for(var j=i+1;j<=i+2&&j<linhas.length;j++){var m=linhas[j].match(MONEY); if(m&&m.length) return num(ultimo?m[m.length-1]:m[0])}
  return null;
}
function dataBoleto(fator){
  var f=Number(fator); if(!f) return null;
  var base=Date.UTC(1997,9,7), d=new Date(base+f*864e5);
  if(d.getUTCFullYear()<2020) d=new Date(base+(f+9000)*864e5); // o fator recomeçou em 1000 em 22/02/2025
  return d.toISOString().slice(0,10);
}

function analisar(t){
  var r={tipo:'outro',rotulo:'Documento',campos:[],valor:null,data:null,chave:null,numero:null};
  var plano=t.replace(/\s+/g,' ');
  var k=chave(t);
  if(/DANFE|DOCUMENTO AUXILIAR DA NOTA FISCAL/i.test(plano)&&k){
    r.tipo='nf'; r.rotulo='Nota fiscal (DANFE)'; r.chave=k; r.numero=String(Number(k.slice(25,34)));
    var L=t.split('\n'), vt=abaixo(L,/VALOR TOTAL DA NOTA/i,true), fr=abaixo(L,/VALOR DO FRETE/i,false), tot=vt!=null?vt.toLocaleString('pt-BR',{minimumFractionDigits:2}):null, em=primeiro(/DATA (?:DA )?EMISS[ÃA]O[^\d]{0,30}(\d{2}\/\d{2}\/\d{4})/i,plano)||primeiro(/(\d{2}\/\d{2}\/\d{4})/,plano);
    r.valor=vt; r.data=iso(em);
    r.frete=fr; r.campos=[['Número da nota',r.numero],['Série',String(Number(k.slice(22,25)))],['Emissão',em||'—'],['Valor total da nota',vt!=null?brl(vt):'não achei'],['Frete',fr!=null?brl(fr):'não achei'],['CNPJ de quem emitiu',cnpjFmt(k.slice(6,20))],['Chave de acesso',k.replace(/(\d{4})(?=\d)/g,'$1 ')]];
    var ped=primeiro(/(?:PEDIDO|PED\.?|xPed)[^\d]{0,15}(\d{3,10})/i,plano); if(ped) r.campos.push(['Pedido citado',ped]);
    return r;
  }
  var bol=/(\d{5}[.\s]?\d{5})\s+(\d{5}[.\s]?\d{6})\s+(\d{5}[.\s]?\d{6})\s+(\d)\s+(\d{4})(\d{10})/.exec(plano);
  if(bol){
    r.tipo='boleto'; r.rotulo='Boleto'; r.valor=Number(bol[6])/100; r.data=dataBoleto(bol[5]);
    var venc=primeiro(/VENCIMENTO[^\d]{0,20}(\d{2}\/\d{2}\/\d{4})/i,plano);
    if(venc) r.data=iso(venc);
    r.campos=[['Valor do boleto',brl(r.valor)],['Vencimento',r.data?D.dt(r.data):'não achei'],['Linha digitável',bol[1]+' '+bol[2]+' '+bol[3]+' '+bol[4]+' '+bol[5]+bol[6]]];
    return r;
  }
  if(/COMPROVANTE|COMPROVANTE DE (?:PAGAMENTO|TRANSFER[ÊE]NCIA)|PIX|TRANSFER[ÊE]NCIA|PAGAMENTO EFETUADO|AUTENTICA[ÇC][ÃA]O/i.test(plano)){
    r.tipo='comprovante'; r.rotulo='Comprovante de pagamento';
    var v=primeiro(/VALOR(?: (?:TOTAL|PAGO|DA TRANSFER[ÊE]NCIA|DO PAGAMENTO|DO PIX|DEBITADO))?[^\d]{0,25}(\d{1,3}(?:\.\d{3})*,\d{2})/i,plano)||primeiro(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/,plano);
    var dt=primeiro(/(?:DATA|REALIZAD[OA]|EFETIVAD[OA]|PAGO|PAGAMENTO)[^\d]{0,25}(\d{2}\/\d{2}\/\d{4})/i,plano)||primeiro(/(\d{2}\/\d{2}\/\d{4})/,plano);
    var id=primeiro(/(?:ID (?:DA )?(?:TRANSA[ÇC][ÃA]O|PAGAMENTO)|AUTENTICA[ÇC][ÃA]O|C[ÓO]DIGO DE (?:AUTENTICA[ÇC][ÃA]O|TRANSA[ÇC][ÃA]O)|PROTOCOLO)[^A-Za-z0-9]{0,15}([A-Za-z0-9]{10,})/i,plano);
    r.valor=v?num(v):null; r.data=iso(dt);
    r.campos=[['Valor',v?brl(num(v)):'não achei'],['Data',dt||'não achei']];
    if(id) r.campos.push(['Identificação',id]);
    return r;
  }
  if(/PEDIDO DE VENDA/i.test(plano)){
    r.tipo='pedido_venda'; r.rotulo='Pedido de venda do laboratório';
    var n=primeiro(/(?:N[ºO°.]*\s*(?:DO )?PEDIDO|PEDIDO DE VENDA)[^\d]{0,20}(\d{3,10})/i,plano), vals=(plano.match(MONEY)||[]).map(num), em2=primeiro(/(\d{2}\/\d{2}\/\d{4})/,plano);
    r.numero=n; r.valor=vals.length?Math.max.apply(null,vals):null; r.data=iso(em2);
    r.campos=[['Número do pedido',n||'não achei'],['Data',em2||'não achei'],['Maior valor no documento',r.valor!=null?brl(r.valor):'não achei']];
    return r;
  }
  if(/PRESCRI[ÇC][ÃA]O|RECEITA|SOLICITA[ÇC][ÃA]O DE MEDICAMENTOS/i.test(plano)){
    r.tipo='receita'; r.rotulo='Receita';
    var pacs=unicos((plano.match(/PACIENTE:?\s*([A-ZÀ-Úa-zà-ú' ]{3,60}?)(?=\s{2,}|\s+(?:N[ºo]|Sess|Ativo|\d)|$)/g)||[])).length;
    var un=(plano.match(/(\d[\d.]*)\s*UNDs?/gi)||[]).map(function(x){return Number(x.replace(/\D/g,''))});
    var tt=primeiro(/TOTAL[^\d]{0,10}(\d[\d.]*)\s*UNDs?/i,plano);
    r.campos=[['Total de unidades',tt||(un.length?String(un.reduce(function(a,b){return a+b},0)):'não achei')]];
    if(pacs) r.campos.push(['Páginas com paciente',String(pacs)]);
    return r;
  }
  var vals2=unicos(plano.match(MONEY)||[]).slice(0,5), datas=unicos(plano.match(/\d{2}\/\d{2}\/\d{4}/g)||[]).slice(0,4), cn=unicos((plano.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g)||[])).slice(0,3);
  if(vals2.length) r.campos.push(['Valores no documento',vals2.map(function(x){return 'R$ '+x}).join(' · ')]);
  if(datas.length) r.campos.push(['Datas',datas.join(' · ')]);
  if(cn.length) r.campos.push(['CNPJ',cn.join(' · ')]);
  return r;
}

// devolve {ok,tipo,rotulo,campos,valor,data,...} ou {ok:false,motivo}
async function ler(arq){
  try{
    if(!arq||!/\.pdf$/i.test(arq.name||'')&&arq.type!=='application/pdf') return {ok:false,motivo:'so_pdf'};
    var buf=await (arq.arrayBuffer?arq.arrayBuffer():new Response(arq).arrayBuffer());
    var t=await texto(buf);
    if(t.replace(/\s/g,'').length<40) return {ok:false,motivo:'sem_texto'};
    var r=analisar(t); r.ok=true; return r;
  }catch(e){return {ok:false,motivo:'erro',erro:e.message}}
}

// quadro "o que li" dentro de uma janela; usar(r) é opcional e aparece como botão
function quadro(r,usar,conferencia){
  if(!r.ok){
    var m={sem_texto:'Este PDF é uma foto ou digitalização: não tem texto para ler. O arquivo é guardado normalmente; confira os dados à mão.',so_pdf:'',imagem:'Este arquivo é uma foto: o leitor simples só lê PDF com texto. O arquivo é guardado normalmente; confira os dados à mão.',erro:'Não consegui ler este PDF ('+esc(r.erro||'')+'). O arquivo é guardado normalmente.'}[r.motivo]||'';
    return m?'<div class="li-doc li-aviso">'+m+'</div>':'';
  }
  var h='<div class="li-doc"><b>O que li neste PDF: '+esc(r.rotulo)+'</b><dl class="kv">'+r.campos.map(function(c){return D.kvi(c[0],esc(c[1]))}).join('')+'</dl>';
  (conferencia||[]).forEach(function(c){h+='<p class="'+(c[0]?'li-ok':'li-dif')+'">'+esc(c[1])+'</p>'});
  if(usar) h+='<div class="acoes-f"><button type="button" class="btn sm" id="li-usar">Usar estes valores</button></div>';
  return h+'<p class="fraco">Leitura automática: confira antes de confirmar. Nada foi gravado.</p></div>';
}
function mostrar(inp,html){
  var id='li-'+inp.id, a=document.getElementById(id);
  if(!a){a=document.createElement('div');a.id=id;inp.closest('.campo,label,div').insertAdjacentElement('afterend',a)}
  a.innerHTML=html;
}

// ---- ler pelo Claude, só quando alguém clica e confirma o aviso (a função leitura-api guarda só o registro de uso) ----
var LEIT=D.fornApi.replace('fornecedores-api','leitura-api'), statusIA=null, arqAtual=null, campoAtual=null;
function statusClaude(){return statusIA||(statusIA=D.api('status',{},LEIT).then(function(r){return !!r.ativo}).catch(function(){return false}))}
function b64(f){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok(String(r.result).replace(/^data:[^,]*,/,''))};r.onerror=function(){no(new Error('Não consegui ler o arquivo.'))};r.readAsDataURL(f)})}
function mimeDe(f){var n=(f.name||'').toLowerCase();return f.type||(/\.pdf$/.test(n)?'application/pdf':(/\.png$/.test(n)?'image/png':'image/jpeg'))}
function doClaude(r){return {ok:true,origem:'claude',tipo:r.tipo==='nota_fiscal'?'nf':r.tipo,rotulo:{nota_fiscal:'Nota fiscal',boleto:'Boleto',comprovante:'Comprovante de pagamento',pedido_venda:'Pedido de venda do laboratório',receita:'Receita',outro:'Documento'}[r.tipo]||'Documento',
  numero:r.numero,valor:r.valor,data:r.data,campos:[].concat(r.numero?[['Número',r.numero]]:[],r.valor!=null?[['Valor',brl(r.valor)]]:[],r.data?[['Data',D.dt(r.data)]]:[],r.campos)}}
function botaoClaude(ativo){
  return ativo?'<div class="acoes-f"><button type="button" class="btn sm" id="li-claude">Rodar no Claude</button></div>'
    :'<p class="fraco">Leitura pelo Claude: ainda não foi ativada (o administrador precisa configurar a chave).</p>';
}
function conferir(t,r){
  var c=[];
  if(t.id==='a-arq'&&r.ok&&r.valor!=null){var dig=D.numBR((document.getElementById('a-valor')||{}).value||'');if(!isNaN(dig)){var ig=Math.abs(dig-r.valor)<0.005;c.push([ig,ig?'O valor digitado ('+brl(dig)+') bate com o do documento.':'Atenção: o documento diz '+brl(r.valor)+' e o valor digitado é '+brl(dig)+'.'])}}
  return c;
}
async function pinta(t,r){
  ultimo=r;
  var precisaClaude=!r.ok&&(r.motivo==='sem_texto'||r.motivo==='erro'||r.motivo==='imagem')||(r.ok&&r.tipo==='outro'&&r.origem!=='claude');
  var usar=r.ok&&((t.id==='a-arq'&&r.valor!=null)||(t.id==='nf-arq'&&r.numero))?function(){}:null;
  var h=quadro(r,usar,conferir(t,r));
  if(r.ok&&r.origem==='claude') h=h.replace('Leitura automática:','Lido pelo Claude (pode errar):');
  if(precisaClaude) h+=botaoClaude(await statusClaude());
  mostrar(t,h);
}
async function processa(t){
  var f=t.files[0]; campoAtual=t; arqAtual=f||null;
  if(!f){mostrar(t,'');return}
  var pdf=/\.pdf$/i.test(f.name)||f.type==='application/pdf', img=/\.(jpe?g|png)$/i.test(f.name)||/^image\/(jpeg|png)$/.test(f.type);
  if(!pdf&&!img){mostrar(t,'');return}
  if(img){pinta(t,{ok:false,motivo:'imagem'});return}
  mostrar(t,'<div class="li-doc fraco">Lendo o PDF…</div>');
  var r=await ler(f); if(t.files[0]!==f) return; pinta(t,r);
}
var ultimo=null;
document.addEventListener('change',function(e){var t=e.target;if(t&&t.type==='file'&&/^(a-arq|d-arq|nf-arq)$/.test(t.id)) processa(t)});
document.addEventListener('click',async function(e){
  var id=e.target&&e.target.id;
  if(id==='li-usar'&&ultimo&&ultimo.ok){
    var v=document.getElementById('a-valor'), d=document.getElementById('a-data'), n=document.getElementById('nf-num');
    if(v&&ultimo.valor!=null) v.value=ultimo.valor.toLocaleString('pt-BR',{minimumFractionDigits:2});
    if(d&&ultimo.tipo==='comprovante'&&ultimo.data&&(!d.max||ultimo.data<=d.max)) d.value=ultimo.data; // a data do boleto é o vencimento, não o pagamento
    if(n&&ultimo.numero) n.value=String(ultimo.numero).replace(/\D/g,'');
    e.target.textContent='Valores usados'; e.target.disabled=true;
  }
  if(id==='li-claude'&&arqAtual){
    e.target.closest('.acoes-f').innerHTML='<p><b>Antes de enviar:</b> este documento vai sair do sistema e ser lido pelo Claude (serviço da Anthropic), com custo por leitura. Pode conter dados de clientes, CNPJ e valores. Só é enviado este arquivo, só agora.</p><button type="button" class="btn sm pri" id="li-claude-ok">Enviar e ler</button> <button type="button" class="btn sm" id="li-claude-nao">Não enviar</button>';
  }
  if(id==='li-claude-nao'&&campoAtual){processa(campoAtual)}
  if(id==='li-claude-ok'&&arqAtual&&campoAtual){
    var t=campoAtual, f=arqAtual, caixa=e.target.parentNode; caixa.innerHTML='<span class="fraco">Enviando ao Claude e lendo…</span>';
    try{
      if(f.size>(/pdf/i.test(mimeDe(f))?10:5)*1024*1024) throw new Error('Arquivo grande demais para a leitura (PDF até 10 MB, foto até 5 MB).');
      var r=await D.api('ler',{mime:mimeDe(f),base64:await b64(f)},LEIT);
      if(campoAtual!==t||t.files[0]!==f) return;
      pinta(t,doClaude(r));
    }catch(x){caixa.innerHTML='<div class="erro">'+esc(x.message)+'</div>'}
  }
});
D.leitor={ler:ler,analisar:analisar,texto:texto,quadro:quadro,mostrar:mostrar,brl:brl};
})();
