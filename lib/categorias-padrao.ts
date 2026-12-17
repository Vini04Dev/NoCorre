import type { Enums } from "@/types/database";

export type TipoCategoria = Enums<"tipo_categoria">;

/**
 * Receita do corre que não depende de entrega: o fixo que o estabelecimento
 * paga (semanal, mensal) além ou no lugar do valor por entrega. Entra no saldo
 * do corre, mas não conta como entrega. Salário de outro emprego (CLT) não é
 * do corre: vai em Outra entrada.
 */
export const CATEGORIA_FIXO = "Fixo";

/** Gorjeta é receita do corre, mas não é um serviço feito: não conta como entrega. */
export const CATEGORIA_GORJETA = "Gorjeta";

/** A receita tem quantidade que importa mostrar (o fixo não tem). */
export function temQuantidade(tipo: string) {
  return tipo !== CATEGORIA_FIXO;
}

/**
 * O lançamento conta como entrega/serviço (quantidade) nos totais, metas e
 * relatórios? Entrega, corrida e as categorias criadas pela pessoa contam;
 * fixo e gorjeta não.
 */
export function contaComoEntrega(tipo: string) {
  return tipo !== CATEGORIA_FIXO && tipo !== CATEGORIA_GORJETA;
}

/** Categoria das despesas que pagam uma conta das Metas; o app preenche sozinho. */
export const CATEGORIA_CONTAS = "Contas";

/**
 * Categorias sugeridas, iguais para todo mundo. Ficam no código e não no banco;
 * a tabela `categorias` guarda só as que cada pessoa cria.
 */
export const CATEGORIAS_PADRAO: Record<TipoCategoria, string[]> = {
  receita: ["Entrega", "Corrida", CATEGORIA_GORJETA, CATEGORIA_FIXO],
  // Diária é o que a central cobra do entregador por dia: despesa, não receita.
  despesa: ["Combustível", "Alimentação", "Peças", "EPI", "Diária da central", "Mercado", CATEGORIA_CONTAS],
};

/**
 * Categorias padrão que são custo do trabalho: aparecem em Despesas › Do corre.
 * Alimentação conta como do corre (o lanche do turno); a compra do mês vai em
 * Mercado, que é pessoal. Cada despesa ainda pode trocar no formulário.
 */
const DO_CORRE = new Set(["Combustível", "Alimentação", "Peças", "EPI", "Diária da central"]);

/**
 * Padrão de "do corre" para uma categoria de despesa: as padrão pelo conjunto
 * acima; as criadas pela pessoa pelo que ela marcou; texto livre novo, pessoal.
 */
export function doCorrePadrao(tipo: string, criadas: { nome: string; tipo: TipoCategoria; do_corre?: boolean }[] = []) {
  const nome = tipo.trim();
  if (DO_CORRE.has(nome)) return true;
  const criada = criadas.find((c) => c.tipo === "despesa" && c.nome.toLowerCase() === nome.toLowerCase());
  return criada?.do_corre ?? false;
}

/** Origens mais comuns de dinheiro fora do corre (muitos entregadores têm outra renda). */
export const TIPOS_ENTRADA = ["Salário", "Bolsa", "Benefício", "Ajuda da família", "Venda", "Outro"];

export const ROTULO_TIPO_CATEGORIA: Record<TipoCategoria, string> = {
  receita: "Receita",
  despesa: "Despesa",
};
