-- Marca de importação nos lançamentos, para desfazer uma importação inteira.
-- Cada importação gera um uuid no aparelho e grava em todas as linhas que
-- trouxe; desfazer apaga as linhas com aquela marca. Lançamento feito à mão
-- fica com null. Não precisa de política nova: as de receitas, despesas e
-- entradas já limitam tudo ao dono (usuario_id = auth.uid()).

alter table public.receitas add column importacao_id uuid;
alter table public.despesas add column importacao_id uuid;
alter table public.entradas add column importacao_id uuid;

comment on column public.receitas.importacao_id is 'Importação que trouxe a linha (null = lançada no app).';
comment on column public.despesas.importacao_id is 'Importação que trouxe a linha (null = lançada no app).';
comment on column public.entradas.importacao_id is 'Importação que trouxe a linha (null = lançada no app).';

create index receitas_importacao_idx on public.receitas (importacao_id) where importacao_id is not null;
create index despesas_importacao_idx on public.despesas (importacao_id) where importacao_id is not null;
create index entradas_importacao_idx on public.entradas (importacao_id) where importacao_id is not null;
