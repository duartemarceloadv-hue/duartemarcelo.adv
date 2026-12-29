-- R137: migração de lote ('lote_NNNN' no nome) aplicada sem o schema de cópia pedidos_novo_copia_NNNN.
select m.name as migracao from supabase_migrations.schema_migrations m where m.name ~ 'lote_\d{4}' and not exists (select 1 from information_schema.schemata s where s.schema_name like 'pedidos_novo_copia_' || substring(m.name from 'lote_(\d{4})') || '%');
