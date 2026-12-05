# quality-programada (publicada v1, verify_jwt false, só com x-cron)
Lê a "Data Programada" na página de rastreio da Quality para cada NF do Centro Paulista e grava em `pedidos_novo.nf_programada`.
Chamada por `pedidos_novo.chamar_programada(nf)`; pg_cron `quality-data-programada` (a cada 2 h).
Falta salvar aqui o código-fonte publicado (ler com get_edge_function antes de alterar).
