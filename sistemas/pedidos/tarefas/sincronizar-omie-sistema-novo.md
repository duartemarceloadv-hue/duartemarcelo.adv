# Tarefa "Sincronizar Portal Omie – sistema novo" (texto modelo)

Antes de criar a tarefa no computador, substituir: `<CHAVE_X_OMIE>` = a mesma chave x-omie da tarefa atual "Sincronizar Portal Omie"; `<CONTA_1>`/`<CONTA_2>` = as duas contas do portal; `<ID_DO_CHROME>` = o deviceId do Chrome da tarefa atual. Agendar seg a sex 12h40 (depois da tarefa antiga).

```text
Sincronizar o Portal Omie (notas, parcelas, boletos e pagamentos do laboratório Centro Paulista) com o SISTEMA NOVO de pedidos Dr. Hair (https://pedidos-novo-drhair.netlify.app, Supabase xqxjmeioodmdhxhivyqu). Esta tarefa NÃO mexe no sistema antigo (a tarefa "Sincronizar Portal Omie" cuida dele até ser desligado). São DUAS contas do portal (<CONTA_1> e <CONTA_2>) e AMBAS devem ser rodadas. Hoje uma fica no Chrome do usuário (extensão Claude in Chrome, "Browser 1", deviceId <ID_DO_CHROME>) e a outra no navegador embutido do Claude (ferramentas mcp__remote-devices__Claude_Browser__*). Não presuma qual está em qual: o script coletor devolve o e-mail.

SEGURANÇA: nunca faça login, nunca digite senha, nunca crie conta. Use só sessões já abertas. Se cair na tela de login (app.omie.com.br/login) ou o coletor der erro 'portal:', pule aquela conta e avise. Somente leitura no portal: nunca clique em pagar/exportar; os únicos cliques permitidos são "Download da DANFE", "Download do XML" e o botão de boleto "Download e impressão". Se só uma conta estiver logada (as duas mostrarem o mesmo e-mail), rode-a uma vez e avise qual conta precisa de login. O coletor envia a sessão da conta (access_token e refresh_token) SOMENTE ao sistema novo (xqxjmeioodmdhxhivyqu.supabase.co); nunca mostre, copie ou escreva essas chaves no resumo, em arquivo ou em mensagem.

PASSO 1 — em cada navegador: abrir https://portal.omie.com.br/historico-financeiro, esperar ~3s e rodar o COLETOR (javascript). Ele envia as notas ao sistema novo e devolve email, lidos, links (nota → link_view), novo (notas, baixas, notas sem pedido, erros) e conexao (ok, leitura, lidos, token_exp: teste de leitura do sistema novo com a sessão da conta, para ele passar a sincronizar sozinho, sem navegador).
COLETOR:
<<<
const u=JSON.parse(localStorage.getItem('omie_portal_user')||'{}');
const H={Authorization:'Bearer '+localStorage.getItem('access_token')};const base='https://portalapi.omie.com.br/api/portal/omie/history/';const F={filter:"",fornecedor:{logo_url:"",cnpj_cpf:"26.896.460/0001-33",razao_social:"FARMACIA DE MANIPULAÇÃO DE SOROCABA LTDA"},destinatario:null,data_emissao:"any",data_inicial:"",data_final:"",origem:"todas",status_nota:[]};const ob=encodeURIComponent('{"field":"status_nota","sort":"desc"}');let all=[];for(let o=0;o<3000;o+=50){const r=await fetch(base+`docs?offset=${o}&limit=50&orderBy=${ob}&filter=${encodeURIComponent(JSON.stringify(F))}&version=v2`,{headers:H}).then(r=>r.json());if(!Array.isArray(r.data))throw new Error('portal: '+JSON.stringify(r).slice(0,200));all.push(...r.data);if(r.data.length<50)break}const seen=new Set();all=all.filter(x=>{const k=x.type+x.data.numero_nota+x.data.data_emissao;if(seen.has(k))return false;seen.add(k);return true});const strip=o=>JSON.parse(JSON.stringify(o,(k,v)=>k==='logo_url'?undefined:v));const lote='auto-'+new Date().toISOString().slice(0,10)+'-'+(JSON.parse(localStorage.getItem('omie_portal_user')||'{}').email||'x').slice(0,5);const K={'content-type':'application/json','x-omie':'<CHAVE_X_OMIE>'};const post=(url,b)=>fetch(url,{method:'POST',headers:K,body:JSON.stringify(b)}).then(r=>r.json()).catch(e=>({erro:String(e)}));const NOVO='https://xqxjmeioodmdhxhivyqu.supabase.co/functions/v1/omie';let nv=[];for(let i=0;i<all.length;i+=25){nv.push(await post(NOVO,{lote,docs:all.slice(i,i+25).map(strip)}))}const cx=await post(NOVO,{conexao:{email:u.email||u.user?.email,token:localStorage.getItem('access_token'),refresh_token:localStorage.getItem('refresh_token')}});
({email:u.email||u.user?.email,lidos:all.length,links:Object.fromEntries(all.map(x=>[String(+x.data.numero_nota),x.link_view])),novo:{notas:nv.reduce((s,r)=>s+(r.notas||0),0),baixas:nv.reduce((s,r)=>s+(r.baixas||0),0),erros:nv.flatMap(r=>r.erros||[r.erro].filter(Boolean)),semPedido:nv.flatMap(r=>r.semPedido||[])},conexao:cx})
>>>

PASSO 2 — decidir quais notas abrir: rode no Supabase (projeto xqxjmeioodmdhxhivyqu, execute_sql, SOMENTE esta consulta de leitura):
select n.numero nf, n.situacao_omie st, n.xml_id is not null tem_xml, n.danfe_id is not null tem_pdf from pedidos_novo.nota_fiscal n where n.laboratorio_id='CP' and not coalesce(n.cancelada,false) and (n.omie_em at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date and exists(select 1 from pedidos_novo.nota_pedido np where np.nota_id=n.id)
Abrir a página de TODA nota que não esteja paga (st<>'pago') ou que não tenha XML/PDF, na conta cujo coletor trouxe aquela nota.
NOTAS SEM PEDIDO (lista novo.semPedido do coletor): abrir também com WX=true, WD=true. O sistema lê o nº do pedido impresso no XML da NF e liga a NF a esse pedido. Se continuar sem pedido, só avise no resumo.

PASSO 3 — para cada nota: NAVEGAR (carregamento completo, nunca trocar de nota sem recarregar) para https://portal.omie.com.br/view/<link_view> e então rodar o SCRIPT DA NOTA com NF='<número>', WX=!tem_xml, WD=!tem_pdf. Ele lê as parcelas da tela, baixa XML/DANFE que faltam (confere que o número dentro do XML é o da nota), baixa os boletos das parcelas não pagas e anexa tudo ao pedido no sistema novo. Use lotes de no máximo 8 notas por chamada; se uma chamada estourar o tempo, refaça só a nota que faltou.
SCRIPT DA NOTA (envolver em: const NF='...',WX=...,WD=...; antes do código):
<<<
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
window.__cap=[];window.open=u=>{window.__cap.push(String(u));return null};const oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){this.addEventListener('load',()=>window.__cap.push(String(u)));return oo.apply(this,arguments)};HTMLAnchorElement.prototype.click=function(){};
const b64=async b=>{const u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)};
async function pega(f){window.__cap=[];f();for(let i=0;i<25;i++){await sleep(300);const c=window.__cap.find(c=>/cdn\.omie\.com\.br/.test(c));if(c)return await (await fetch(c)).blob()}return null}
let ok=false;for(let i=0;i<50;i++){await sleep(300);if(document.querySelector('main')?.innerText.includes('NF-e '+NF)&&[...document.querySelectorAll('div.small')].some(e=>/Download da DANFE/.test(e.innerText))){ok=true;break}}
const out={nf:NF,err:[],parc:[]},files=[];
if(!ok)out.err.push('não carregou');else{await sleep(600);
 const main=document.querySelector('main').innerText;const cob=(main.split('Cobranças')[1]||'').split('Notas, recibos e outros')[0];
 {const T=cob.split(/\n+/).map(x=>x.trim()).filter(Boolean);let last=0;for(let i=0;i<T.length;i++)if(T[i]==='Parcela'){out.parc.push(`${T[i+1]} venc ${T[i+3]} ${T[i+5]} [${T.slice(last,i).filter(x=>!/^(Boletos, Pix|Download$)/.test(x)).join(', ')}]`);last=i+6}}
 if(WX){const xm=[...document.querySelectorAll('div.small')].find(e=>/Download do XML/.test(e.innerText));const x=await pega(()=>xm.click());const t=x&&await x.text();
  if(!t||!t.includes('<nNF>'+NF+'</nNF>'))out.err.push('XML não confere');else files.push({nf:NF,nome:`NF-e ${NF} - XML.xml`,tipo:'application/xml',b64:btoa(unescape(encodeURIComponent(t)))})}
 if(WD){const dn=[...document.querySelectorAll('div.small')].find(e=>/Download da DANFE/.test(e.innerText));const p=await pega(()=>dn.click());if(p&&p.size>1000)files.push({nf:NF,nome:`NF-e ${NF} - DANFE.pdf`,tipo:'application/pdf',b64:await b64(p)});else out.err.push('DANFE falhou')}
 const bts=[...document.querySelectorAll('main button')].filter(b=>(b.getAttribute('title')||'').includes('Download e impress'));
 for(const bt of bts){let c=bt;for(let i=0;i<8&&!/Parcela/.test(c.innerText||'');i++)c=c.parentElement;const t=c.innerText;if(/\bPago\b|\bPaga\b/i.test(t))continue;
  const pm=t.match(/Parcela\s+(\d+)\/(\d+)/),vm=t.match(/Vencimento\s+(\d\d)\/(\d\d)\/(\d{4})/);const p=await pega(()=>bt.click());
  if(p&&p.size>1000)files.push({nf:NF,nome:`Boleto NF ${NF} - parcela ${pm?pm[1]+'-'+pm[2]:'?'} - venc ${vm?vm[1]+'.'+vm[2]+'.'+vm[3]:'?'}.pdf`,tipo:'application/pdf',b64:await b64(p)});else out.err.push('boleto falhou')}
 const hs=new Set(files.map(f=>f.b64.slice(-200)));if(hs.size!==files.length)out.err.push('arquivos repetidos');
 else if(files.length){const r=await fetch('https://xqxjmeioodmdhxhivyqu.supabase.co/functions/v1/omie',{method:'POST',headers:{'content-type':'application/json','x-omie':'<CHAVE_X_OMIE>'},body:JSON.stringify({lote:'anexos-auto',anexar:files})}).then(r=>r.json()).catch(e=>({erros:[String(e)]}));out.novos=(r.anexados||[]).filter(x=>!/já existia/.test(x)).map(x=>x.split(': ')[1]);out.err.push(...(r.erros||[]));if(r.divergentes?.length)out.div=r.divergentes}}
out
>>>

PASSO 4 — fechar as abas que você abriu no Chrome. RESUMO curto em português, por conta: notas lidas, notas recebidas pelo sistema novo, baixas, notas abertas, arquivos anexados, notas sem pedido, erros e o resultado da conexão (ok/leitura/lidos/validade da sessão; NUNCA as chaves). Contas que precisam de login. Notifique o usuário se houver conta deslogada, erro, nota sem pedido ou conexão com ok=false.

```
