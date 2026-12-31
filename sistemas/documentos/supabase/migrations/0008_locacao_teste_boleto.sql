-- Locação (área de teste): boleto também pode ser anexado nas solicitações.
alter table locacao_teste.solicitacao_anexo drop constraint solicitacao_anexo_tipo_check;
alter table locacao_teste.solicitacao_anexo add constraint solicitacao_anexo_tipo_check check (tipo in ('guia','boleto','comprovante','documento'));
