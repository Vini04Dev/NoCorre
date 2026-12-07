-- O painel do sistema mostra os veículos que as pessoas informaram no Perfil,
-- para saber quais modelos ainda precisam de fotos na Saúde da moto. Como o
-- service_role não tem acesso automático às tabelas neste projeto, a leitura
-- é liberada só nas colunas necessárias (a placa continua fora).
grant select (nome, veiculo, ano_veiculo) on public.perfis to service_role;
