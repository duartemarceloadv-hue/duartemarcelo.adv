// Cópia de segurança do Pedidos novo para o seu PC. Rode uma vez por semana.
// Guarda: (1) os dados de todas as tabelas (arquivos .ndjson.gz) e (2) todos os arquivos anexados.
// Nada é enviado para fora: ele só LÊ do Supabase e grava na pasta ao lado deste arquivo.
// Pede duas coisas, digitadas na hora (não ficam salvas em lugar nenhum):
//   1) endereço de conexão do banco (Supabase > Connect > "Session pooler", com a senha do banco)
//   2) chave service_role (Supabase > Project Settings > API Keys)
import { createInterface } from "node:readline";
import { mkdirSync, existsSync, statSync, writeFileSync, createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createRequire } from "node:module";

const aqui = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(aqui, "node_modules") + "/");
const PROJETO = "https://xqxjmeioodmdhxhivyqu.supabase.co";
const ESQUEMAS = ["pedidos_novo", "nucleo", "pedidos_copia", "public"];

function pergunta(txt, oculto) {
  return new Promise((ok) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) { rl._writeToOutput = (s) => { if (s.includes(txt)) rl.output.write(s); }; }
    rl.question(txt, (r) => { rl.close(); if (oculto) console.log(""); ok(r.trim()); });
  });
}

const url = process.env.COPIA_DB_URL || await pergunta("Endereço de conexão do banco (postgresql://...): ", true);
const chave = process.env.COPIA_CHAVE || await pergunta("Chave service_role: ", true);
if (!url || !chave) { console.log("Faltou algum dado. Nada foi feito."); process.exit(1); }

const { Client } = require("pg");
const Cursor = require("pg-cursor");
const hoje = new Date().toISOString().slice(0, 10);
const pasta = join(aqui, "copias", hoje);
mkdirSync(join(pasta, "dados"), { recursive: true });
const anexos = join(aqui, "copias", "arquivos-anexados"); // única pasta, só baixa o que ainda não tem
mkdirSync(anexos, { recursive: true });

const db = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await db.connect();

console.log("1/2 Dados das tabelas...");
const { rows: tabelas } = await db.query(
  `select table_schema s, table_name t from information_schema.tables where table_type='BASE TABLE' and table_schema = any($1) order by 1,2`, [ESQUEMAS]);
const resumo = [];
for (const { s, t } of tabelas) {
  const cur = db.query(new Cursor(`select row_to_json(x) j from "${s}"."${t}" x`));
  const gz = createGzip();
  const saida = createWriteStream(join(pasta, "dados", `${s}.${t}.ndjson.gz`));
  const fim = pipeline(gz, saida);
  let n = 0;
  for (;;) {
    const lote = await new Promise((ok, err) => cur.read(2000, (e, r) => (e ? err(e) : ok(r))));
    if (!lote.length) break;
    for (const l of lote) { gz.write(JSON.stringify(l.j) + "\n"); n++; }
  }
  gz.end(); await fim; await new Promise((ok) => cur.close(ok));
  resumo.push(`${s}.${t}: ${n} linhas`);
  console.log(`  ${s}.${t}: ${n}`);
}
writeFileSync(join(pasta, "RESUMO.txt"), `Cópia de ${hoje}\n` + resumo.join("\n") + "\n");

console.log("2/2 Arquivos anexados...");
const { rows: objs } = await db.query(`select bucket_id b, name n, coalesce((metadata->>'size')::bigint,0) tam from storage.objects where name not like '%/.emptyFolderPlaceholder' order by 1,2`);
await db.end();
let baixou = 0, pulou = 0, falhou = 0;
for (const o of objs) {
  const destino = join(anexos, o.b, ...o.n.split("/"));
  if (existsSync(destino) && statSync(destino).size === Number(o.tam)) { pulou++; continue; }
  mkdirSync(dirname(destino), { recursive: true });
  try {
    const r = await fetch(`${PROJETO}/storage/v1/object/${o.b}/${o.n.split("/").map(encodeURIComponent).join("/")}`, { headers: { Authorization: `Bearer ${chave}`, apikey: chave } });
    if (!r.ok) throw new Error(String(r.status));
    await pipeline(Readable.fromWeb(r.body), createWriteStream(destino));
    baixou++;
  } catch (e) { falhou++; console.log(`  falhou: ${o.b}/${o.n} (${e.message})`); }
}
console.log(`Arquivos: ${baixou} baixados, ${pulou} já estavam, ${falhou} falharam (de ${objs.length}).`);
console.log(`Pronto. Dados em: ${pasta}`);
process.exit(falhou ? 2 : 0);
