/* Laboratórios › Resumo do pedido para o laboratório (Word e PDF), montado no navegador.
   Modelo aprovado pelo dono em 08/12/2026: escrito como um e-mail ao laboratório, para ir junto com as receitas.
   Sem logo, sem nome da empresa no texto, sem assinatura de pessoa e sem valores.
   Topo "Para / Assunto", texto curto, quadro com nº do pedido, unidade, faturar para, entregar em, prescrição e anexo,
   tabela por paciente (receita por paciente) ou por produto (receita da unidade) com o total, descrição dos produtos e fecho.
   Entrada: o objeto devolvido pela ação resumo_lab (receitas-api). Bibliotecas (jsPDF, docx) carregadas sob demanda por app.js. */
(function(){
"use strict";
function limpo(v){return v==null?'':String(v).replace(/\s+/g,' ').trim()}
function n(x){return Number(x).toLocaleString('pt-BR',{maximumFractionDigits:2})}
function dataBR(iso){var p=String(iso||'').slice(0,10).split('-');return p.length<3?'':p[2]+'/'+p[1]+'/'+p[0]}
function cnpjTxt(c){var d=String(c||'').replace(/\D/g,'');return d.length===14?d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):limpo(c)}
// o cadastro guarda o endereço como no cartão CNPJ (TUDO EM MAIÚSCULAS): no documento vai com iniciais maiúsculas
function titulo(t){t=limpo(t);if(!t||t!==t.toUpperCase())return t;
  return t.toLowerCase().replace(/(^|[\s\-–—(,\/])([a-zà-ú])/g,function(m,p,c){return p+c.toUpperCase()})
    .replace(/\s(De|Da|Do|Das|Dos|E)(?=\s)/g,function(m){return m.toLowerCase()}).replace(/\/([a-z]{2})(?=$|\s)/gi,function(m,u){return '/'+u.toUpperCase()})}
// nome curto do produto (cabeçalho da coluna) e o resto da descrição (apresentação)
function partesProd(d){d=limpo(d);var i=d.indexOf(':');if(i>0)return [d.slice(0,i).trim(),d.slice(i+1).trim()];
  i=d.indexOf(' — ');return i>0?[d.slice(0,i).trim(),d.slice(i+3).trim()]:[d,'']}
function curto(d){return partesProd(d)[0]}

/* ---------- conteúdo (Word e PDF imprimem exatamente estes textos) ---------- */
function modelo(D){
  var lab=limpo(D.lab_nome)||'Laboratório', un=limpo(D.unidade), num=limpo(D.numero)||'(sem número)';
  var pacs=D.pacientes&&D.pacientes.length?D.pacientes:null, nPac=D.qtd_pacientes||0;
  var assunto='Pedido '+num+' — '+un+' — '+(nPac?nPac+(nPac>1?' receitas individuais':' receita individual'):'receita da unidade');
  var texto='Segue o pedido '+num+' da unidade '+un+(nPac?', com '+nPac+(nPac>1?' receitas individuais':' receita individual'):'')+'. '+
    (nPac?(nPac>1?'As receitas assinadas seguem em anexo'+(pacs?', na mesma ordem da tabela abaixo. A quantidade de cada produto é o total do paciente para todas as sessões.':'.'):'A receita assinada segue em anexo.'):
      ((D.arquivos||[]).length>1?'As receitas assinadas seguem em anexo.':'A receita assinada segue em anexo.'));
  var dados=[['Nº do pedido',num],['Unidade',un]];
  if(limpo(D.razao_social)||D.cnpj) dados.push(['Faturar para',[limpo(D.razao_social),D.cnpj?'CNPJ '+cnpjTxt(D.cnpj):''].filter(Boolean).join(' — ')]);
  var end=[titulo(D.endereco),limpo(D.cep)?'CEP '+limpo(D.cep):''].filter(Boolean).join(' — ');
  if(end) dados.push(['Entregar em',end]);
  (D.prescricoes||[]).forEach(function(p,i,l){dados.push([i?'':'Prescrição',[limpo(p.nome),limpo(p.registro),dataBR(p.data)].filter(Boolean).join(' — ')])});
  var arqs=D.arquivos||[];
  if(arqs.length) dados.push(['Anexo',arqs.length>3?arqs.length+' arquivos de receita':arqs.join(' · ')]);
  // produtos na ordem do pedido (alfabética); produto que só existe nas receitas entra no fim
  var prods=(D.itens||[]).map(function(x){return {id:x.id,nome:x.nome,qtd:x.qtd}}), porId={};
  prods.forEach(function(p){porId[p.id]=p});
  var tab;
  if(pacs){
    pacs.forEach(function(q){q.itens.forEach(function(i){if(!porId[i.id]){porId[i.id]={id:i.id,nome:i.nome,qtd:0};prods.push(porId[i.id])}})});
    var soma={}; prods.forEach(function(p){soma[p.id]=0});
    var linhas=pacs.map(function(q,k){var m={},t=0;q.itens.forEach(function(i){m[i.id]=(m[i.id]||0)+i.qtd});
      var cel=prods.map(function(p){var v=m[p.id];if(v){soma[p.id]+=v;t+=v}return v?n(v):'—'});
      return [String(k+1),limpo(q.nome),q.sessoes?String(q.sessoes):'—'].concat(cel,[n(t)])});
    var totR=prods.reduce(function(t,p){return t+soma[p.id]},0), totP=prods.reduce(function(t,p){return t+p.qtd},0);
    var difere=prods.some(function(p){return p.qtd!==soma[p.id]});
    var rodape=[['','Total das receitas',''].concat(prods.map(function(p){return n(soma[p.id])}),[n(totR)])];
    if(difere) rodape.push(['','Total do pedido',''].concat(prods.map(function(p){return n(p.qtd)}),[n(totP)]));
    tab={tipo:'pac',cab:['Nº','Paciente','Sessões'].concat(prods.map(function(p){return curto(p.nome)}),['Total']),linhas:linhas,rodape:rodape,
      nota:difere?'O pedido tem quantidades diferentes da soma das receitas: vale a linha "Total do pedido".':''};
  }else{
    tab={tipo:'prod',cab:['Produto','Apresentação','Quantidade'],linhas:prods.map(function(p){var pp=partesProd(p.nome);return [pp[0],pp[1]||'—',n(p.qtd)]}),
      rodape:[['Total do pedido','',n(prods.reduce(function(t,p){return t+p.qtd},0))]],nota:''};
  }
  var leg=pacs?prods.map(function(p){var pp=partesProd(p.nome);return pp[0]+(pp[1]?' ('+pp[1]+')':'')}).join(' · '):'';
  return {para:lab,assunto:assunto,saudacao:'Olá, equipe da '+lab.replace(/\s*\(.*\)\s*$/,'')+'.',texto:texto,dados:dados,tab:tab,legenda:leg,
    fecho:'Por favor, confirmem o recebimento e informem o número do pedido no laboratório e a previsão de envio.',
    despedida:['Atenciosamente,','Operações'],arquivo:limpo(D.nome_arquivo)||'RESUMO_PEDIDO'};
}

/* ---------- PDF (jsPDF, A4 em pontos) ---------- */
var AZ=[29,90,133], TXT=[28,36,48], MUT=[91,101,115], ZEB=[245,247,249], LIN=[223,228,234], TOT=[234,241,246];
function pdf(D){
  var M=modelo(D), J=window.jspdf&&window.jspdf.jsPDF;
  if(!J) throw new Error('A biblioteca de PDF não foi carregada.');
  var deitado=M.tab.tipo==='pac'&&M.tab.cab.length>10;
  var doc=new J({unit:'pt',format:'a4',orientation:deitado?'landscape':'portrait'});
  var PW=doc.internal.pageSize.getWidth(), PH=doc.internal.pageSize.getHeight(), X0=40, X1=PW-40, W=X1-X0, y=44, FIM=PH-40;
  function f(fs,b,c){doc.setFont('helvetica',b?'bold':'normal');doc.setFontSize(fs);c=c||TXT;doc.setTextColor(c[0],c[1],c[2])}
  function caixa(x,yy,w,h,c){doc.setFillColor(c[0],c[1],c[2]);doc.rect(x,yy,w,h,'F')}
  function quebra(h){if(y+h>FIM){doc.addPage();y=44;return true}return false}
  function paragrafo(t,fs,b,c,lh){f(fs,b,c);var ls=doc.splitTextToSize(t,W);ls.forEach(function(l){quebra(lh);doc.text(l,X0,y);y+=lh})}
  // topo: Para / Assunto e régua
  f(7.5,false,MUT);doc.text('PARA',X0,y);f(10,false);doc.text(M.para,X0+52,y);y+=15;
  f(7.5,false,MUT);doc.text('ASSUNTO',X0,y);f(10,false);var as=doc.splitTextToSize(M.assunto,W-52);as.forEach(function(l){doc.text(l,X0+52,y);y+=13});
  y+=4;doc.setDrawColor(AZ[0],AZ[1],AZ[2]);doc.setLineWidth(1.5);doc.line(X0,y,X1,y);y+=22;
  paragrafo(M.saudacao,10.5,false,null,14);y+=4;
  paragrafo(M.texto,10.5,false,null,14);y+=8;
  // dados
  M.dados.forEach(function(d){f(9,false);var ls=doc.splitTextToSize(d[1],W-90);quebra(ls.length*12);f(9,false,MUT);doc.text(d[0],X0,y);f(9,false);ls.forEach(function(l,i){doc.text(l,X0+90,y+i*12)});y+=ls.length*12+1});
  y+=10;
  // tabela
  var T=M.tab, nc=T.cab.length, larg;
  if(T.tipo==='pac'){var fixo=[22,0,46],tot=36,resto=W-fixo[0]-fixo[2]-tot,np=nc-4;
    // largura do nome: o maior nome cabe; o que sobrar vai para os produtos (mínimo de 44 pt cada)
    f(8.5,false);var maxN=Math.max.apply(null,T.linhas.map(function(l){return doc.getTextWidth(l[1])}).concat([60]))+10;
    var nome=Math.min(maxN,resto-np*44); if(nome<90) nome=90;
    var pw=(resto-nome)/np; larg=[fixo[0],nome,fixo[2]];for(var k=0;k<np;k++)larg.push(pw);larg.push(tot);}
  else larg=[W*0.3,W*0.52,W*0.18];
  var dir=function(j){return T.tipo==='pac'?j>=2:j===2};
  var xs=[X0];larg.forEach(function(w,i){xs.push(xs[i]+w)});
  function linha(cel,opt){
    var fs=opt.fs||8.5, pad=4, lh=fs*1.25;
    f(fs,opt.b,opt.c);
    var ls=cel.map(function(t,j){return doc.splitTextToSize(String(t),larg[j]-2*pad)});
    var h=Math.max.apply(null,ls.map(function(l){return l.length}))*lh+2*pad+1;
    if(!opt.cab&&quebra(h)) linha(T.cab,{cab:true,b:true,c:[255,255,255],fs:7.5,fill:AZ});
    if(opt.fill) caixa(X0,y,W,h,opt.fill);
    f(fs,opt.b,opt.c);
    ls.forEach(function(l,j){l.forEach(function(t,i){var yy=y+pad+fs*0.95+i*lh;if(dir(j))doc.text(t,xs[j+1]-pad,yy,{align:'right'});else doc.text(t,xs[j]+pad,yy)})});
    if(opt.tot){doc.setDrawColor(AZ[0],AZ[1],AZ[2]);doc.setLineWidth(1.2);doc.line(X0,y,X1,y)}
    else{doc.setDrawColor(LIN[0],LIN[1],LIN[2]);doc.setLineWidth(.6);doc.line(X0,y+h,X1,y+h)}
    y+=h;
  }
  quebra(60);
  linha(T.cab,{cab:true,b:true,c:[255,255,255],fs:7.5,fill:AZ});
  T.linhas.forEach(function(l,i){linha(l,{fill:i%2?ZEB:null,bold:false})});
  T.rodape.forEach(function(l,i){linha(l,{b:true,fill:TOT,tot:!i})});
  y+=8;
  if(T.nota) paragrafo(T.nota,8.5,true,TXT,11);
  if(M.legenda){f(8,false);var tl=doc.splitTextToSize('Produtos: '+M.legenda,W);tl.forEach(function(l,i){quebra(10.5);f(8,false,MUT);doc.text(l,X0,y);y+=10.5});y+=6}
  y+=6;paragrafo(M.fecho,10.5,false,null,14);y+=6;
  M.despedida.forEach(function(t){paragrafo(t,10.5,false,null,14)});
  return doc;
}
function baixarPdf(D){pdf(D).save(modelo(D).arquivo+'.pdf')}

/* ---------- Word (docx 8.5.0): mesmo conteúdo, A4 ---------- */
function docx(D){
  var M=modelo(D), X=window.docx;
  if(!X) throw new Error('A biblioteca de Word não foi carregada.');
  var az='1D5A85',txt='1C2430',mut='5B6573',zeb='F5F7F9',lin='DFE4EA',tot='EAF1F6',F='Arial';
  var T=M.tab, deitado=T.tipo==='pac'&&T.cab.length>10, FULL=deitado?15025:10318;
  var NB={style:X.BorderStyle.NONE,size:0,color:'FFFFFF'},sem={top:NB,bottom:NB,left:NB,right:NB};
  function run(t,o){o=o||{};return new X.TextRun({text:String(t),font:F,size:o.sz||21,bold:!!o.b,color:o.c||txt})}
  function par(runs,o){o=o||{};return new X.Paragraph({alignment:o.al||X.AlignmentType.LEFT,spacing:{before:o.bf||0,after:o.af==null?120:o.af,line:o.line||264},border:o.border,keepNext:o.keepNext,children:Array.isArray(runs)?runs:[runs]})}
  function cel(t,o){o=o||{};return new X.TableCell({width:{size:o.w,type:X.WidthType.DXA},shading:o.fill?{type:X.ShadingType.CLEAR,fill:o.fill,color:'auto'}:undefined,
    borders:o.borders||sem,verticalAlign:X.VerticalAlign.CENTER,margins:{top:50,bottom:50,left:60,right:60},
    children:[par(run(t,{sz:o.sz||18,b:o.b,c:o.c}),{al:o.dir?X.AlignmentType.RIGHT:X.AlignmentType.LEFT,af:0,line:240})]})}
  var corpo=[];
  corpo.push(par([run('PARA   ',{sz:15,c:mut}),run(M.para,{sz:20})],{af:40}));
  corpo.push(par([run('ASSUNTO   ',{sz:15,c:mut}),run(M.assunto,{sz:20})],{af:200,border:{bottom:{style:X.BorderStyle.SINGLE,size:12,color:az,space:8}}}));
  corpo.push(par(run(M.saudacao),{bf:200}));
  corpo.push(par(run(M.texto),{af:160}));
  var dw=[1800,FULL-1800];
  corpo.push(new X.Table({width:{size:FULL,type:X.WidthType.DXA},columnWidths:dw,layout:X.TableLayoutType.FIXED,rows:M.dados.map(function(d){return new X.TableRow({children:[
    cel(d[0],{w:dw[0],c:mut,sz:18}),cel(d[1],{w:dw[1],sz:18})]})})}));
  corpo.push(par(run(''),{af:120}));
  // larguras da tabela (em DXA), na mesma lógica do PDF
  var cw;
  if(T.tipo==='pac'){var np=T.cab.length-4, maxN=Math.max.apply(null,T.linhas.map(function(l){return l[1].length}).concat([12]));
    var nome=Math.min(Math.max(maxN*95,1700),FULL-450-760-700-np*900), pw=Math.floor((FULL-450-nome-760-700)/np);
    cw=[450,nome,760];for(var k=0;k<np;k++)cw.push(pw);cw.push(FULL-cw.reduce(function(a,b){return a+b},0));}
  else cw=[Math.round(FULL*0.3),Math.round(FULL*0.52),FULL-Math.round(FULL*0.3)-Math.round(FULL*0.52)];
  var dir=function(j){return T.tipo==='pac'?j>=2:j===2};
  var lb={top:NB,left:NB,right:NB,bottom:{style:X.BorderStyle.SINGLE,size:4,color:lin}}, tb={top:{style:X.BorderStyle.SINGLE,size:12,color:az},left:NB,right:NB,bottom:NB};
  var rows=[new X.TableRow({tableHeader:true,cantSplit:true,children:T.cab.map(function(t,j){return cel(t,{w:cw[j],fill:az,c:'FFFFFF',b:true,sz:15,dir:dir(j)})})})];
  T.linhas.forEach(function(l,i){rows.push(new X.TableRow({cantSplit:true,children:l.map(function(t,j){return cel(t,{w:cw[j],fill:i%2?zeb:undefined,borders:lb,dir:dir(j),b:T.tipo==='pac'&&j===l.length-1})})}))});
  T.rodape.forEach(function(l,i){rows.push(new X.TableRow({cantSplit:true,children:l.map(function(t,j){return cel(t,{w:cw[j],fill:tot,borders:i?sem:tb,b:true,dir:dir(j)})})}))});
  corpo.push(new X.Table({width:{size:FULL,type:X.WidthType.DXA},columnWidths:cw,layout:X.TableLayoutType.FIXED,rows:rows}));
  if(T.nota) corpo.push(par(run(T.nota,{sz:17,b:true}),{bf:100}));
  if(M.legenda) corpo.push(par([run('Produtos: ',{sz:16,b:true,c:mut}),run(M.legenda,{sz:16,c:mut})],{bf:100,af:200}));
  else corpo.push(par(run(''),{af:120}));
  corpo.push(par(run(M.fecho)));
  corpo.push(par(run(M.despedida[0]),{af:0}));
  corpo.push(par(run(M.despedida[1])));
  var pg=deitado?{width:11906,height:16838,orientation:X.PageOrientation.LANDSCAPE}:{width:11906,height:16838};
  return new X.Document({styles:{default:{document:{run:{font:F}}}},sections:[{properties:{page:{size:pg,margin:{top:794,bottom:794,left:794,right:794}}},children:corpo}]});
}
async function baixarDocx(D){
  var blob=await window.docx.Packer.toBlob(docx(D));
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=modelo(D).arquivo+'.docx';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},4000);
}
window.DH=window.DH||{};
window.DH.resumoLab={modelo:modelo,pdf:pdf,docx:docx,baixarPdf:baixarPdf,baixarDocx:baixarDocx};
})();
