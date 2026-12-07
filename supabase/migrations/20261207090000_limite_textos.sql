-- Limite de tamanho nos textos livres que ainda não tinham (eram "text" sem
-- teto). O app já corta nos campos, mas a API aceita qualquer coisa de quem
-- tem a Publishable key: sem o limite no banco, alguém poderia gravar textos
-- enormes na própria conta e pesar no banco (que é compartilhado).
-- Todas as outras colunas de texto já são varchar(n).

alter table public.clientes
  add constraint clientes_observacao_tamanho check (char_length(observacao) <= 200),
  add constraint clientes_foto_tamanho check (char_length(foto) <= 200);

alter table public.receitas
  add constraint receitas_observacao_tamanho check (char_length(observacao) <= 200);

alter table public.despesas
  add constraint despesas_observacao_tamanho check (char_length(observacao) <= 200);

alter table public.perfis
  add constraint perfis_foto_tamanho check (char_length(foto) <= 200);
