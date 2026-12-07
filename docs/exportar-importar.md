# Exportar e importar

Módulo implementado em **Perfil › Exportar e importar** (`/perfil/dados`).
Este arquivo registra a pesquisa, como o módulo funciona e as decisões tomadas.

## O que os outros apps fazem

| App | Exporta | Importa |
|---|---|---|
| Mobills | PDF, XLS e CSV | XLS, XLSX e CSV |
| Minhas Finanças | Excel, PDF e CSV | OFX (extrato do banco) |
| Minhas Economias | Excel e PDF (na versão paga) | não confirmado |
| Organizze | Excel | não confirmado |

O padrão do mercado é: **PDF** para mostrar a alguém, **planilha** (Excel ou
CSV) para mexer nos números e **OFX** para trazer o extrato do banco. Em
sistemas de conciliação, as boas práticas de importação são: mapear as colunas
do arquivo para os campos do sistema com um teste antes de gravar, conferir
sinal de débito e crédito, separador decimal e formato de data, e avisar de
possível repetição quando data, valor e descrição coincidem com um lançamento
que já existe.

Fontes: [Mobills: exportar dados](https://mobills.zendesk.com/hc/en-us/articles/360051811854-How-to-export-my-data-on-Mobills),
[Mobills: apps de controle financeiro](https://www.mobills.com.br/blog/apps-de-controle-financeiro/),
[Minhas Finanças na App Store](https://apps.apple.com/BR/app/id1662639047),
[Creditas: aplicativos de controle financeiro](https://www.creditas.com/exponencial/aplicativo-controle-financeiro/),
[Odoo: transações bancárias](https://www.odoo.com/documentation/18.0/pt_BR/applications/finance/accounting/bank/transactions.html),
[Contabilidade Zen: duplicatas em CSV e OFX](https://www.contabilidadezen.com.br/blog/como-evitar-duplicatas-na-conciliacao-de-csv-e-ofx/).

## Para que serve no No Corre!

- **Comprovar renda**: o entregador não tem holerite. Um PDF do mês, com o que
  recebeu por cliente, serve para aluguel, crediário e financiamento.
- **Levar os números para a planilha** ou para o contador (MEI).
- **Guardar uma cópia** de tudo e poder trazer de volta.
- **Trazer o histórico** de quem controlava em planilha ou em outro app.

## Exportar

Três escolhas, nesta ordem, com o resumo do que vai sair antes do botão:

1. **O que**: Extrato (linha por linha), Relatório (resumo do período) ou
   Cópia de tudo.
2. **Período**: este mês, mês passado, este ano ou datas escolhidas. A cópia
   de tudo não tem período.
3. **Formato**: PDF, Planilha (Excel) ou CSV. A cópia de tudo usa um formato
   próprio (JSON), que só o No Corre! lê de volta.

No celular o arquivo abre o compartilhar do aparelho (WhatsApp, e-mail,
arquivos); no computador, baixa.

## Importar

Quatro passos, com barra de progresso, e nada é gravado antes do terceiro:

1. **Arquivo**: planilha (CSV ou Excel, com modelo para baixar), extrato do
   banco (OFX) ou cópia do No Corre!.
2. **Colunas**: o app reconhece Data, Descrição, Valor e Categoria e a pessoa
   confere ou troca.
3. **Conferir**: quantos são novos, quantos parecem repetidos (desmarcados por
   padrão) e quantos têm erro. Como toda receita precisa de cliente, a pessoa
   escolhe um cliente para as receitas que vierem sem.
4. **Pronto**: quantos entraram e a opção de desfazer a importação inteira.

## Importar de qualquer app

Não existe um formato único entre apps de finanças, mas quase todos exportam
para **planilha** (CSV ou Excel) e os bancos para **OFX**. Então a importação
não lê "o app X": lê esses formatos e descobre as colunas.

- **Leitores**: CSV (separador vírgula, ponto e vírgula ou tab, detectado
  sozinho; texto em UTF-8 ou no padrão antigo do Excel), Excel (.xlsx/.xls) e
  OFX. Isso cobre o Money Manager (exporta Excel com Data, Conta, Categoria,
  Nota, Valor e Receita/Despesa), Mobills, Organizze, Minhas Finanças,
  planilhas feitas à mão e extratos de banco.
- **Moldes prontos**: para os apps mais usados pelo pessoal (começando pelo
  Money Manager), um molde já sabe o nome das colunas e como o app marca
  receita e despesa. Arquivo de app sem molde cai no mapeamento manual.
- **Mapeamento manual**: a pessoa diz qual coluna é a data, o valor, a
  descrição e a categoria, e como saber se é receita ou despesa (coluna de
  tipo, sinal do valor ou duas colunas). O app lembra o mapeamento para a
  próxima vez.
- **Entendendo os valores**: datas em dd/mm/aaaa, aaaa-mm-dd e com hora;
  valores com vírgula ou ponto decimal, "R$", sinal negativo ou entre
  parênteses. Linha que não dá para entender vai para "com erro", nunca entra
  pela metade.
- **Para onde vai cada linha**: despesa vira despesa (categoria do arquivo
  vira categoria do app, criando se precisar); entrada vira **outra entrada**
  por padrão, porque o app de origem não sabe o que é corre. A pessoa pode
  marcar um grupo como receita do corre e escolher o cliente.
- **Fora do alcance**: cópias de segurança fechadas de cada app (ex.: o
  `.mmbak` do Money Manager é um banco SQLite inteiro). Dá para ler, mas não
  compensa: a exportação em Excel do próprio app traz o mesmo.

### Molde: Money Manager (Realbyte)

Conferido num arquivo real exportado pelo app (Excel, uma aba "Money
Manager", uma linha por lançamento, cabeçalho na primeira linha):

| Coluna | O que traz | Uso no No Corre! |
|---|---|---|
| Dia | data e hora como número do Excel (formato `dd/MM/yyyy HH:mm:ss`) | `data_hora`, no fuso do aparelho |
| Conta (1ª) | nome da conta no app (ex.: "Minha Carteira") | carteira, se a pessoa quiser casar; senão a principal |
| Categoria | texto com emoji na frente (ex.: "🍜 Alimentação") | categoria, sem o emoji; casa com as do app quando o nome bate |
| Subcategoria, Etiqueta | quase sempre vazias | ignoradas |
| Nota | descrição curta | descrição da despesa / da outra entrada; na receita, pista do cliente |
| BRL | valor em número, sempre positivo | valor |
| Receita/Despesa | "Receita" ou "Despesa" | tipo da linha |
| Detalhes | texto extra, raro | junta na observação |
| Montante, Moeda, Conta (2ª) | repetem o valor (como texto e número) e a moeda | ignoradas |

O que o arquivo ensinou:

- **O cabeçalho repete "Conta"** (a segunda é o valor). O leitor precisa ir
  pela posição e pelo conteúdo, não só pelo nome da coluna.
- **Valor sempre positivo**: o tipo vem da coluna Receita/Despesa, não do
  sinal.
- **Categorias com emoji**: tirar o emoji antes de comparar ("🚖 Transporte"
  vira "Transporte"). Categorias que não existem no app são criadas, com
  confirmação.
- **Receita do corre escondida na nota**: entregas aparecem como categoria
  genérica de receita ("Extra") com o nome do estabelecimento na nota. Se a
  nota bate com um cliente cadastrado, a linha vira receita do corre com esse
  cliente (sugerido, a pessoa confirma); o resto vira outra entrada.
- **Nome do arquivo não é o período**: o arquivo dizia o ano todo, mas os
  lançamentos cobriam só alguns meses. A conferência mostra o período real.
- **Gasolina da moto e do carro** vêm na mesma categoria: na conferência, a
  pessoa pode marcar quais despesas são do corre e quais são pessoais, por
  descrição ("Gasolina Moto" do corre, "Gasolina Carro" pessoal).

### Segurança na importação

- O arquivo é lido no aparelho como **texto**, nunca executado. Fórmulas de
  planilha não são calculadas, só o valor salvo é lido.
- Limites antes de ler: tamanho do arquivo (ex.: 5 MB) e de linhas (ex.:
  5.000 por vez), contra arquivo gigante ou "bomba" de compressão no .xlsx.
- Cada campo passa pelas mesmas regras do formulário (tamanho, data válida,
  valor positivo e com teto) antes de ir para o banco.
- A gravação usa o cliente do Supabase, que manda os dados separados do
  comando (sem como virar SQL), e passa pela RLS: só grava na conta de quem
  importou.
- Na tela, todo texto vindo do arquivo é mostrado como texto (o React escapa
  HTML), então `<script>` em uma descrição aparece escrito, não roda.
- **Exportar CSV/Excel**: célula que começa com `=`, `+`, `-`, `@` ou tab
  ganha um apóstrofo na frente, para o Excel não executar fórmula escondida
  numa descrição ("injeção de fórmula").
- Biblioteca de Excel: a versão do SheetJS no npm (0.18.5) tem falhas
  conhecidas; usar a versão corrigida, do site oficial, ou outra leitora
  mantida. Combinar antes de instalar.

## Como foi feito

- **Tudo no aparelho**: os arquivos são gerados e lidos no navegador, sem custo
  de servidor e sem dependência nova. A gravação passa pela RLS, como qualquer
  lançamento.
- **Arquivos** (`lib/arquivos/`): `.xlsx` lido e escrito com um zip próprio
  (`DecompressionStream` para ler, zip sem compressão para escrever) e leitura
  do XML por expressão regular; CSV com ponto e vírgula, vírgula decimal e BOM;
  OFX lido pelas marcas `<STMTTRN>`. O `.xls` antigo é recusado com aviso
  para salvar como `.xlsx` ou CSV. Texto que começa com `= + - @` ganha
  apóstrofo na exportação (proteção contra fórmula).
- **PDF**: página de impressão própria (`window.print` com CSS de impressão,
  `Impressao.tsx`), sem biblioteca.
- **Cópia de tudo**: JSON com 12 tabelas, sem `usuario_id`. Ao trazer de
  volta, entram clientes, categorias e lançamentos.
- **Importar** (`lib/importar.ts`): reconhece as colunas (molde do Money
  Manager ou escolha manual, guardada no aparelho), agrupa por categoria e
  sentido e deixa a pessoa dizer para onde cada grupo vai (receita do corre,
  outra entrada, despesa do corre, despesa pessoal ou ignorar), com ajuste por
  descrição. Receita sem cliente bloqueia o botão até escolher um.
- **Repetidos**: mesma data (dia), mesmo valor em centavos e mesma descrição
  normalizada ficam de fora sozinhos.
- **Desfazer importação**: coluna `importacao_id` em receitas, despesas e
  entradas (migration `20261208090000_importacoes.sql`). A gravação vai em
  lotes de 200 e, se falhar no meio, apaga o que já entrou.
- **Limites**: 5 MB por arquivo e 5000 linhas.

## Decisões tomadas

1. **Grátis ou Pro**: CSV e cópia de tudo são grátis (os dados são da pessoa);
   Excel e PDF são do Pro. Importar é grátis.
2. **Onde fica**: Perfil › Exportar e importar.
3. **OFX**: entra já na primeira versão, com o mesmo fluxo de conferência.
