// Cópia de segurança do Pedidos novo para este PC. Só LÊ do Supabase (função copia-api) e grava na pasta ao lado.
// Guarda (1) os dados de todas as tabelas (.ndjson.gz, uma pasta por data) e (2) todos os anexos (pasta única, só baixa o que falta).
import { mkdirSync, existsSync, statSync, writeFileSync, createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

const aqui = dirname(fileURLToPath(import.meta.url));
const URL_API = "https://xqxjmeioodmdhxhivyqu.supabase.co/functions/v1/copia-api";
const token = process.env.COPIA_TOKEN;
if (!token) { console.log("Falta COPIA_TOKEN."); process.exit(1); }

async function chama(corpo, tentativas = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(URL_API, { method: "POST", headers: { "x-copia-token": token, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      if (r.status === 401) { console.log("Chave recusada (401). Nada feito."); process.exit(1); }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r;
    } catch (e) { if (i >= tentativas) throw e; await new Promise((ok) => setTimeout(ok, 2000 * i)); }
  }
}

const hoje = new Date().toISOString().slice(0, 10);
const pasta = join(aqui, "copias", hoje, "dados");
const anexos = join(aqui, "copias", "arquivos-anexados");
mkdirSync(pasta, { recursive: true }); mkdirSync(anexos, { recursive: true });

console.log("1/2 Dados das tabelas...");
const { tabelas } = await (await chama({ acao: "tabelas" })).json();
const resumo = [];
for (const { s, t } of tabelas) {
  if (s === "pedidos_copia") { console.log(`  ${s}.${t}: pulada (retratos internos, muito pesados; ficam no Supabase)`); continue; }
  const linhas = []; let de = 0, lote = 500;
  for (;;) {
    let j;
    try { j = await (await chama({ acao: "linhas", s, t, de, limite: lote })).json(); }
    catch (e) { if (lote > 20) { lote = Math.floor(lote / 4); continue; } throw e; }
    for (const l of j.linhas) linhas.push(JSON.stringify(l));
    await new Promise((ok) => setTimeout(ok, 400)); // não sobrecarrega o banco
    if (j.linhas.length < lote) break;
    de += j.linhas.length;
  }
  writeFileSync(join(pasta, `${s}.${t}.ndjson.gz`), gzipSync(linhas.join("\n") + (linhas.length ? "\n" : "")));
  resumo.push(`${s}.${t}: ${linhas.length} linhas`);
  console.log(`  ${s}.${t}: ${linhas.length}`);
}
writeFileSync(join(aqui, "copias", hoje, "RESUMO.txt"), `Cópia de ${hoje}\n` + resumo.join("\n") + "\n");

console.log("2/2 Arquivos anexados...");
const { arquivos } = await (await chama({ acao: "arquivos" })).json();
let baixou = 0, pulou = 0, falhou = 0;
for (const o of arquivos) {
  const destino = join(anexos, o.b, ...o.n.split("/"));
  if (existsSync(destino) && statSync(destino).size === Number(o.tam)) { pulou++; continue; }
  mkdirSync(dirname(destino), { recursive: true });
  try {
    const r = await chama({ acao: "arquivo", b: o.b, n: o.n });
    await pipeline(Readable.fromWeb(r.body), createWriteStream(destino));
    baixou++;
  } catch (e) { falhou++; console.log(`  falhou: ${o.b}/${o.n} (${e.message})`); }
}
console.log(`Arquivos: ${baixou} baixados, ${pulou} já estavam, ${falhou} falharam (de ${arquivos.length}).`);
console.log(`Pronto (${new Date().toISOString()}). Dados em: ${join(aqui, "copias", hoje)}`);
process.exit(falhou ? 2 : 0);
