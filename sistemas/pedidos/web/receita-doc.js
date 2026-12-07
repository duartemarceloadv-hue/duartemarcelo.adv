/* Laboratórios › Receitas do mês › documento da receita para assinatura (Word e PDF), montado no navegador.
   Um layout A4 para os dois laboratórios (desenho aprovado): cabeçalho só com o nº do pedido interno, título PRESCRIÇÃO,
   "Solicito para", tabela Nº | ATIVO | QUANTIDADE com TOTAL, posologia (só se o laboratório tiver), local e data, assinatura
   do responsável técnico e rodapé com os dados da clínica (uma vez só). Campo sem dado no cadastro é omitido.
   Entrada: o objeto devolvido pela ação receita_gerar. As bibliotecas (docx, jsPDF) são carregadas por receitas.js, sob demanda. */
(function(){
"use strict";
var MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
function mesTxt(m){var p=String(m||'').split('-');return p.length<2?String(m||''):MESES[+p[1]-1]+'/'+p[0]}
function undTxt(n){return Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2})+' UNDs'}
function dataTxt(iso){var p=String(iso||'').slice(0,10).split('-');return p.length<3?'':p[2]+' / '+p[1]+' / '+p[0]}
function limpo(v){v=v==null?'':String(v).trim();return v}
// nome do cadastro vem às vezes TODO EM MAIÚSCULAS: passa para maiúscula inicial; o prefixo Dr(a). é o do desenho aprovado
function nomeAssina(n){
  n=limpo(n); if(!n) return '';
  if(n===n.toUpperCase()) n=n.toLowerCase().replace(/(^|\s)(\S)/g,function(m,a,b){return a+b.toUpperCase()}).replace(/\s(Da|De|Do|Das|Dos|E)(?=\s)/g,function(m){return m.toLowerCase()});
  return 'Dr(a). '+n.replace(/^Dr\(a\)\.?\s*/i,'');
}
// Modelo único: Word e PDF imprimem exatamente estes textos (nada repetido, nada inventado)
function modelo(D){
  var A=D.assinante||{}, itens=(D.itens||[]).filter(function(x){return x.qtd>0});
  var local=[limpo(D.cidade),dataTxt(D.data)].filter(Boolean).join(', ');
  var ident=[limpo(A.cargo),limpo(A.funcao),[limpo(A.conselho),limpo(A.registro)].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  var l1=limpo(D.cnpj)?'CNPJ '+limpo(D.cnpj):'';
  // o cadastro guarda o endereço como no cartão CNPJ (TUDO EM MAIÚSCULAS, sem acento): no documento vai com iniciais maiúsculas
  var titulo=function(t){t=limpo(t);if(!t||t!==t.toUpperCase())return t;
    return t.toLowerCase().replace(/(^|[\s\-–(,])([a-zà-ú])/g,function(m,p,c){return p+c.toUpperCase()})
      .replace(/\s(De|Da|Do|Das|Dos|E)(?=\s)/g,function(m){return m.toLowerCase()}).replace(/\/([a-z]{2})$/,function(m,u){return '/'+u.toUpperCase()})};
  var l2=[titulo(D.endereco),limpo(D.cep)?'CEP '+limpo(D.cep):''].filter(Boolean).join(' · ');
  return {
    numero:D.referencia?limpo(D.referencia):(D.numero?'PEDIDO INTERNO '+limpo(D.numero):''), mes:D.mes?'Receita de '+mesTxt(D.mes):'', titulo:limpo(D.titulo)||'PRESCRIÇÃO',
    solicitante:limpo(D.razao_social)||limpo(D.unidade),
    itens:itens.map(function(x,i){return {n:String(i+1).padStart(2,'0'),nome:x.nome,qtd:undTxt(x.qtd)}}),
    total:undTxt(itens.reduce(function(t,x){return t+x.qtd},0)),
    posologia:limpo(D.posologia)?'Posologia: '+limpo(D.posologia):'',
    paciente:D.paciente?'Paciente: '+limpo(D.paciente.nome)+(D.paciente.sessoes?' · '+D.paciente.sessoes+(D.paciente.sessoes>1?' sessões':' sessão'):''):'', declaracao:limpo(D.declaracao),
    local:local, nome:nomeAssina(A.nome), ident:ident, rodape:[l1,l2].filter(Boolean), arquivo:D.nome_arquivo
  };
}

/* ---------- PDF (jsPDF, A4 em pontos; medidas do desenho aprovado: 1 px do desenho = 1 pt) ---------- */
var NAVY=[27,58,75],GOLD=[184,150,62],GOLD2=[200,169,110],SOFT=[248,244,234],LINHA=[226,222,212],ZEBRA=[252,250,245],TXT=[24,36,43],MUTED=[93,107,114];
// por paciente: cada um vira uma receita, com os produtos dele
function partes(D){return D.pacientes&&D.pacientes.length?D.pacientes.map(function(p){return Object.assign({},D,{paciente:p,itens:p.itens,pacientes:null})}):[D]}
function pdf(D,anterior){
  if(!anterior&&D.pacientes&&D.pacientes.length){var d=null;partes(D).forEach(function(x){d=pdf(x,d||'novo')});return d}
  var M=modelo(D), J=window.jspdf&&window.jspdf.jsPDF;
  if(!J) throw new Error('A biblioteca de PDF não foi carregada.');
  var doc=anterior&&anterior!=='novo'?anterior:new J({unit:'pt',format:'a4'});
  if(anterior&&anterior!=='novo') doc.addPage();
  var PW=doc.internal.pageSize.getWidth(), PH=doc.internal.pageSize.getHeight();
  var X0=50.6, X1=PW-50.6, W=X1-X0, C=PW/2;
  function cor(c){doc.setTextColor(c[0],c[1],c[2])}
  // jsPDF não conta o espaçamento entre letras ao centralizar/alinhar à direita; o HTML do desenho conta: compensa aqui
  function txt(s,x,y,fs,bold,c,al,cs){doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(fs);cor(c);doc.setCharSpace(cs||0);
    if(cs&&al==='center') x-=s.length*cs/2; else if(cs&&al==='right') x-=s.length*cs;
    doc.text(s,x,y,al?{align:al}:undefined);doc.setCharSpace(0)}
  function base(top,lh,fs){return top+(lh-1.117*fs)/2+0.905*fs}
  function rect(x,y,w,h,c){doc.setFillColor(c[0],c[1],c[2]);doc.rect(x,y,w,h,'F')}
  // cabeçalho: só o nº do pedido interno (e o mês da receita), régua dourada
  txt(M.numero,X1,base(32.7,15.3,11.3),11.3,true,NAVY,'right');
  txt(M.mes,X1,base(48,11.6,8.6),8.6,false,MUTED,'right');
  rect(X0,75,W,2.7,GOLD);
  // título e traço dourado
  txt(M.titulo,C,base(102.7,26.5,19.6),19.6,true,NAVY,'center',3);
  rect(C-20.8,137.5,41.6,3,GOLD);
  // solicito para (só a razão social)
  var fR=12.8, lin=(doc.setFont('helvetica','bold'),doc.setFontSize(fR),doc.splitTextToSize(M.solicitante,W-5.4-15.5-15.5));
  var hS=10.7*2+11.2+3.6+lin.length*17.3, yS=161.9;
  rect(X0,yS,W,hS,SOFT);rect(X0,yS,5.4,hS,GOLD);
  txt('SOLICITO PARA',X0+20.9,base(yS+9,11.2,8.3),8.3,false,MUTED,null,.9);
  lin.forEach(function(t,i){txt(t,X0+20.9,base(yS+10.7+11.2+3.6+i*17.3,17.3,fR),fR,true,TXT)});
  // tabela
  if(M.paciente){txt(M.paciente,X0,yS+hS+20,11.3,true,NAVY);hS+=26}
  var cN=35.7, cQ=101, xA=X0+cN, xQ=X1-cQ, y=yS+hS+19, PAD=10.7, LH=11.6, RP=7.4;
  function cabTab(){
    rect(X0,y,W,28.4,NAVY);
    txt('Nº',X0+cN/2,base(y,28.4,9.2),9.2,true,GOLD,'center');
    txt('ATIVO',xA+PAD,base(y,28.4,9.2),9.2,true,[255,255,255],null,.6);
    txt('QUANTIDADE',X1-PAD,base(y,28.4,9.2),9.2,true,[255,255,255],'right',.6);
    y+=28.4;
  }
  cabTab();
  var LIM=PH-150; // deixa espaço para assinatura e rodapé
  M.itens.forEach(function(it,i){
    doc.setFont('helvetica','normal');doc.setFontSize(10.4);
    var ls=doc.splitTextToSize(it.nome,xQ-xA-PAD-PAD-12), h=Math.max(26.4,ls.length*LH+2*RP);
    if(y+h>LIM-40){doc.addPage();y=40;cabTab()}
    if(i%2) rect(X0,y,W,h,ZEBRA);
    var cy=y+h/2;
    txt(it.n,X0+cN/2,cy+2.2,10.4,true,GOLD,'center');
    ls.forEach(function(t,k){txt(t,xA+PAD,y+h/2-(ls.length*LH)/2+k*LH+LH/2+2.2,10.4,false,TXT)});
    txt(it.qtd,X1-PAD,cy+2.2,10.4,true,NAVY,'right');
    doc.setDrawColor(LINHA[0],LINHA[1],LINHA[2]);doc.setLineWidth(.9);doc.line(X0,y+h,X1,y+h);
    y+=h;
  });
  // total
  rect(X0,y,W,2.4,NAVY);
  txt('TOTAL',xA+PAD,y+2.4+11.4+3.6,10.4,true,TXT);
  txt(M.total,X1-PAD,y+2.4+11.4+3.6,10.4,true,NAVY,'right');
  y+=2.4+26.4;
  if(M.posologia){y+=9.5;txt(M.posologia,X0,y+9.5,9.5,false,TXT);y+=14}
  if(M.declaracao){doc.setFontSize(8.6);var dl=doc.splitTextToSize(M.declaracao,W);y+=8;dl.forEach(function(t){y+=11;txt(t,X0,y,8.6,false,MUTED)})}
  if(M.local){y+=9.7;txt(M.local,X1,y+9.5,9.5,false,TXT,'right');y+=13}
  // assinatura (fixa na parte de baixo; desce uma folha se a tabela for longa)
  var yA=741.8;
  if(y+30>yA){doc.addPage();}
  doc.setDrawColor(NAVY[0],NAVY[1],NAVY[2]);doc.setLineWidth(1.5);doc.line(C-W/4,yA,C+W/4,yA);
  if(M.nome) txt(M.nome,C,base(yA+5,15.3,11.3),11.3,true,NAVY,'center');
  if(M.ident) txt(M.ident,C,base(yA+8+15.3-1.8,12.4,9.2),9.2,false,MUTED,'center');
  // rodapé: régua dourada e os dados da clínica, uma vez só
  if(M.rodape.length){
    var yR=PH-23.8-21.6-7.7-.15;
    doc.setDrawColor(GOLD2[0],GOLD2[1],GOLD2[2]);doc.setLineWidth(1.5);doc.line(X0,yR,X1,yR);
    M.rodape.forEach(function(t,i){txt(t,C,base(yR+7.7+i*10.8,10.8,7.7),7.7,false,MUTED,'center')});
  }
  return doc;
}
function baixarPdf(D){var M=modelo(D);pdf(D).save(M.arquivo+'.pdf')}

/* ---------- Word (docx 8.5.0): mesmo conteúdo e mesmas medidas, A4 ---------- */
function docx(D){
  var X0=window.docx;
  if(!X0) throw new Error('A biblioteca de Word não foi carregada.');
  return new X0.Document({styles:{default:{document:{run:{font:'Arial'}}}},sections:partes(D).map(secao)});
}
function secao(D){
  var M=modelo(D), X=window.docx;
  if(!X) throw new Error('A biblioteca de Word não foi carregada.');
  var navy='1B3A4B',gold='B8963E',gold2='C8A96E',soft='F8F4EA',txt='18242B',muted='5D6B72',linha='E2DED4',zebra='FCFAF5',F='Arial',FULL=9882;
  var NB={style:X.BorderStyle.NONE,size:0,color:'FFFFFF'},sem={top:NB,bottom:NB,left:NB,right:NB};
  function run(t,o){o=o||{};return new X.TextRun({text:t,font:F,size:o.sz||21,bold:!!o.b,color:o.c||txt,characterSpacing:o.cs})}
  function par(runs,o){o=o||{};return new X.Paragraph({alignment:o.al||X.AlignmentType.LEFT,spacing:{before:o.bf||0,after:o.af||0,line:o.line||260},border:o.border,indent:o.indent,keepNext:o.keepNext,children:Array.isArray(runs)?runs:[runs]})}
  function cel(children,o){o=o||{};return new X.TableCell({width:{size:o.w,type:X.WidthType.DXA},shading:o.fill?{type:X.ShadingType.CLEAR,fill:o.fill,color:'auto'}:undefined,borders:o.borders||sem,verticalAlign:X.VerticalAlign.CENTER,
    margins:{top:o.mt==null?150:o.mt,bottom:o.mb==null?150:o.mb,left:o.ml==null?214:o.ml,right:o.mr==null?214:o.mr},children:children})}
  var R=X.AlignmentType.RIGHT, CEN=X.AlignmentType.CENTER;
  var corpo=[];
  // cabeçalho
  corpo.push(par(run(M.numero,{sz:23,b:true,c:navy}),{al:R}));
  corpo.push(par(run(M.mes,{sz:17,c:muted}),{al:R,border:{bottom:{style:X.BorderStyle.SINGLE,size:22,color:gold,space:10}}}));
  corpo.push(par(run(M.titulo,{sz:39,b:true,c:navy,cs:60}),{al:CEN,bf:760,af:120}));
  corpo.push(par(run('',{sz:4}),{al:CEN,line:60,af:340,indent:{left:4520,right:4520},border:{bottom:{style:X.BorderStyle.SINGLE,size:24,color:gold,space:0}}}));
  // solicito para
  corpo.push(new X.Table({width:{size:FULL,type:X.WidthType.DXA},columnWidths:[FULL],layout:X.TableLayoutType.FIXED,rows:[new X.TableRow({children:[
    cel([par(run('SOLICITO PARA',{sz:17,c:muted,cs:18}),{af:70}),par(run(M.solicitante,{sz:26,b:true}))],{w:FULL,fill:soft,borders:{top:NB,bottom:NB,right:NB,left:{style:X.BorderStyle.SINGLE,size:43,color:gold}},mt:210,mb:210,ml:300})]})]}));
  corpo.push(par(run('',{sz:4}),{line:60,af:300}));
  if(M.paciente) corpo.push(par(run(M.paciente,{sz:23,b:true,c:navy}),{af:200}));
  // tabela
  var cw=[714,7148,2020], lb={top:NB,left:NB,right:NB,bottom:{style:X.BorderStyle.SINGLE,size:4,color:linha}};
  var rows=[new X.TableRow({tableHeader:true,cantSplit:true,children:[
    cel([par(run('Nº',{sz:18,b:true,c:gold}),{al:CEN})],{w:cw[0],fill:navy,mt:170,mb:170,ml:60,mr:60}),
    cel([par(run('ATIVO',{sz:18,b:true,c:'FFFFFF',cs:12}))],{w:cw[1],fill:navy,mt:170,mb:170}),
    cel([par(run('QUANTIDADE',{sz:18,b:true,c:'FFFFFF',cs:12}),{al:R})],{w:cw[2],fill:navy,mt:170,mb:170})]})];
  M.itens.forEach(function(it,i){var fill=i%2?zebra:undefined;rows.push(new X.TableRow({cantSplit:true,children:[
    cel([par(run(it.n,{b:true,c:gold}),{al:CEN})],{w:cw[0],fill:fill,borders:lb,ml:60,mr:60}),
    cel([par(run(it.nome))],{w:cw[1],fill:fill,borders:lb}),
    cel([par(run(it.qtd,{b:true,c:navy}),{al:R})],{w:cw[2],fill:fill,borders:lb})]}))});
  var tb={top:{style:X.BorderStyle.SINGLE,size:18,color:navy},left:NB,right:NB,bottom:NB};
  rows.push(new X.TableRow({cantSplit:true,children:[
    cel([par(run(''))],{w:cw[0],borders:tb,ml:60,mr:60}),
    cel([par(run('TOTAL',{b:true}))],{w:cw[1],borders:tb}),
    cel([par(run(M.total,{b:true,c:navy}),{al:R})],{w:cw[2],borders:tb})]}));
  corpo.push(new X.Table({width:{size:FULL,type:X.WidthType.DXA},columnWidths:cw,layout:X.TableLayoutType.FIXED,rows:rows}));
  if(M.posologia) corpo.push(par(run(M.posologia,{sz:19}),{bf:190}));
  if(M.declaracao) corpo.push(par(run(M.declaracao,{sz:17,c:muted}),{bf:150}));
  if(M.local) corpo.push(par(run(M.local,{sz:19}),{al:R,bf:214}));
  // rodapé do Word: assinatura (sempre embaixo) + régua dourada + dados da clínica
  var rod=[par(run(''),{line:240,indent:{left:2470,right:2470},border:{top:{style:X.BorderStyle.SINGLE,size:12,color:navy,space:1}},af:130})];
  if(M.nome) rod.push(par(run(M.nome,{sz:23,b:true,c:navy}),{al:CEN,af:0}));
  if(M.ident) rod.push(par(run(M.ident,{sz:18,c:muted}),{al:CEN,af:0}));
  M.rodape.forEach(function(t,i){rod.push(par(run(t,{sz:15,c:muted}),{al:CEN,line:216,bf:i?0:(M.ident||M.nome?240:0),
    border:i?undefined:{top:{style:X.BorderStyle.SINGLE,size:12,color:gold2,space:6}}}))});
  return {
    properties:{page:{size:{width:11906,height:16838},margin:{top:654,bottom:1900,left:1012,right:1012,header:400,footer:480}}},
    footers:{default:new X.Footer({children:rod})},children:corpo};
}
async function baixarDocx(D){
  var M=modelo(D), blob=await window.docx.Packer.toBlob(docx(D));
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=M.arquivo+'.docx';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},4000);
}
window.DH=window.DH||{};
window.DH.receitaDoc={modelo:modelo,pdf:pdf,docx:docx,baixarPdf:baixarPdf,baixarDocx:baixarDocx};
})();
