import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { cortar, type Registros } from "@/lib/importar";

/**
 * Cópia de tudo: um arquivo JSON com todos os dados da pessoa, para guardar
 * ou trazer de volta. A RLS garante que a consulta só devolve o que é dela.
 * Ao trazer de volta, entram clientes, categorias e lançamentos (receitas,
 * despesas e outras entradas); o resto (agenda, metas, contas, carteiras,
 * moto) fica guardado no arquivo, mas não volta sozinho.
 */

export const FORMATO_COPIA = 1;

const TABELAS = [
  "clientes",
  "categorias",
  "receitas",
  "despesas",
  "entradas",
  "carteiras",
  "transferencias",
  "contas_fixas",
  "metas",
  "eventos",
  "moto_componentes",
  "moto_quilometragem",
] as const;

type Tabela = (typeof TABELAS)[number];

export type Copia = {
  app: "No Corre!";
  formato: number;
  exportado_em: string;
  dados: Partial<Record<Tabela, Record<string, unknown>[]>>;
};

/** Todas as linhas de uma tabela, de 1000 em 1000 (o limite por consulta do Supabase). */
async function tudo(supabase: SupabaseClient<Database>, tabela: Tabela) {
  const linhas: Record<string, unknown>[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from(tabela).select("*").order("created_at").order("id").range(de, de + 999);
    // Tabela que ainda não existe (migration não aplicada) só fica de fora.
    if (error) return ["42P01", "PGRST205"].includes(error.code) ? linhas : Promise.reject(new Error(error.message));
    linhas.push(...(data as Record<string, unknown>[]));
    if (data.length < 1000) return linhas;
  }
}

export async function gerarCopia(supabase: SupabaseClient<Database>): Promise<Copia> {
  const dados: Copia["dados"] = {};
  for (const tabela of TABELAS) {
    // usuario_id é o mesmo em tudo e não serve para nada fora do app.
    dados[tabela] = (await tudo(supabase, tabela)).map((linha) => {
      const semDono = { ...linha };
      delete semDono.usuario_id;
      return semDono;
    });
  }
  return { app: "No Corre!", formato: FORMATO_COPIA, exportado_em: new Date().toISOString(), dados };
}

export function ehCopia(texto: string) {
  return /^\s*\{\s*"app"\s*:\s*"No Corre!"/.test(texto.slice(0, 200));
}

// ------------------------------------------------------------------ trazer de volta

const str = (v: unknown, max: number) => (typeof v === "string" ? cortar(v, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 100_000_000 ? Math.round(v * 100) / 100 : null);
const data = (v: unknown) => {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export type CopiaLida = {
  /** Clientes da cópia pelo id antigo (as receitas apontam para eles). */
  clientes: Map<string, { nome: string; tipo: "pessoa_fisica" | "empresa"; telefone: string | null; observacao: string | null }>;
  categorias: { nome: string; tipo: "receita" | "despesa"; do_corre: boolean }[];
  /** Receitas com o nome do cliente no lugar do id: o id muda ao recriar. */
  receitas: (Omit<Registros["receitas"][number], "cliente_id"> & { cliente: string })[];
  despesas: Registros["despesas"];
  entradas: Registros["entradas"];
  exportadoEm: string;
};

/**
 * Lê e valida a cópia campo a campo, com as regras do banco. Linha que não
 * passa fica de fora (não quebra o resto). Nada aqui confia no arquivo.
 */
export function lerCopia(texto: string): CopiaLida {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new Error("O arquivo de cópia está corrompido.");
  }
  const copia = bruto as Partial<Copia>;
  if (copia?.app !== "No Corre!" || typeof copia.dados !== "object" || !copia.dados) throw new Error("Este arquivo não é uma cópia do No Corre!.");
  if (Number(copia.formato) > FORMATO_COPIA) throw new Error("Cópia feita numa versão mais nova do app. Atualize o app e tente de novo.");
  const lista = (t: Tabela) => (Array.isArray(copia.dados?.[t]) ? (copia.dados![t] as Record<string, unknown>[]).slice(0, 20000) : []);

  const clientes: CopiaLida["clientes"] = new Map();
  for (const c of lista("clientes")) {
    const nome = str(c.nome, 100);
    if (typeof c.id === "string" && nome) {
      clientes.set(c.id, {
        nome,
        tipo: c.tipo === "empresa" ? "empresa" : "pessoa_fisica",
        telefone: str(c.telefone, 20) || null,
        observacao: str(c.observacao, 200) || null,
      });
    }
  }
  const categorias = lista("categorias").flatMap((c) => {
    const nome = str(c.nome, 50);
    const tipo = c.tipo === "receita" ? ("receita" as const) : c.tipo === "despesa" ? ("despesa" as const) : null;
    return nome && tipo ? [{ nome, tipo, do_corre: c.do_corre === true }] : [];
  });
  const receitas = lista("receitas").flatMap((r) => {
    const cliente = typeof r.cliente_id === "string" ? clientes.get(r.cliente_id)?.nome : undefined;
    const valor = num(r.valor_unitario);
    const quando = data(r.data_hora);
    const tipo = str(r.tipo, 50);
    const quantidade = Number.isInteger(r.quantidade) && (r.quantidade as number) > 0 && (r.quantidade as number) < 100000 ? (r.quantidade as number) : 1;
    if (!cliente || valor === null || !quando || !tipo) return [];
    return [
      {
        cliente,
        tipo,
        valor_unitario: valor,
        quantidade,
        status_pagamento: r.status_pagamento === "pendente" ? ("pendente" as const) : ("pago" as const),
        forma_pagamento: r.forma_pagamento === "pix" ? ("pix" as const) : r.forma_pagamento === "dinheiro" ? ("dinheiro" as const) : null,
        data_hora: quando,
        observacao: str(r.observacao, 200) || null,
      },
    ];
  });
  const despesas = lista("despesas").flatMap((d) => {
    const valor = num(d.valor_unitario);
    const quando = data(d.data_hora);
    const tipo = str(d.tipo, 50);
    const quantidade = Number.isInteger(d.quantidade) && (d.quantidade as number) > 0 && (d.quantidade as number) < 100000 ? (d.quantidade as number) : 1;
    if (valor === null || !quando || !tipo) return [];
    return [{ tipo, valor_unitario: valor, quantidade, data_hora: quando, observacao: str(d.observacao, 200) || null, do_corre: d.do_corre !== false }];
  });
  const entradas = lista("entradas").flatMap((e) => {
    const valor = num(e.valor);
    const quando = data(e.data_hora);
    const tipo = str(e.tipo, 50);
    const descricao = str(e.descricao, 60) || tipo;
    if (!valor || !quando || !tipo) return [];
    return [{ tipo, descricao, valor, data_hora: quando }];
  });
  return { clientes, categorias, receitas, despesas, entradas, exportadoEm: typeof copia.exportado_em === "string" ? copia.exportado_em : "" };
}
