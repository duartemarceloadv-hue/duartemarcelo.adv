-- R105: o sistema só lê e arquiva a planilha; nada é escrito nela (não verificável por dados).
-- Conferido no código: conectores/index.ts:110 só faz fetch GET do export CSV; nenhuma chamada de escrita à planilha.
select 'nao verificavel por dados' as situacao where false;
