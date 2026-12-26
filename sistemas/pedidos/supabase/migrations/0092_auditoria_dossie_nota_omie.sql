-- Auditoria 0007 (11/12/2026): completar o dossiê. Só o esquema auditoria muda; pedidos_novo não é tocado.
-- Nova fonte 'omie_nota': o XML da nota baixado do portal Omie (anexos da nota), lido inteiro.
alter table auditoria.dossie_doc drop constraint dossie_doc_fonte_check;
alter table auditoria.dossie_doc add constraint dossie_doc_fonte_check check (fonte in
  ('receita','pedido','nota_xml','nota_danfe','omie_nota','omie_titulo','omie_cobranca','planilha','comprovante','boleto','legado_doc'));
