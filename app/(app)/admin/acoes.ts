"use server";

import { headers } from "next/headers";
import type { MetricasUsuario } from "@/lib/admin";
import { ehAdmin } from "@/lib/admin-servidor";
import { obterClaims } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Registros de uma pessoa, para o detalhe no painel do sistema. Server action:
 * qualquer um pode chamar pela rede, então confere de novo se é o ADM antes de
 * usar a Secret key (a página esconder o botão não basta).
 */
export async function buscarDetalheUsuario(id: string): Promise<{ dados?: MetricasUsuario; erro?: string }> {
  if (!(await ehAdmin())) return { erro: "Acesso restrito à administração." };
  if (!UUID.test(id)) return { erro: "Usuário inválido." };
  const supabase = criarClienteAdmin();
  if (!supabase) return { erro: "Defina SUPABASE_SECRET_KEY no servidor." };
  const [metricas, perfil] = await Promise.all([
    supabase.rpc("metricas_usuario_admin", { p_usuario: id }),
    supabase.from("perfis").select("plano").eq("id", id).maybeSingle(),
  ]);
  if (metricas.error) return { erro: metricas.error.message };
  // Sem a migration do plano, a coluna não existe: o detalhe sai sem o plano.
  const plano = perfil.error ? undefined : perfil.data?.plano;
  return { dados: { ...(metricas.data as MetricasUsuario), plano } };
}

/**
 * Alterna o plano da própria conta do ADM (Pro ↔ Grátis), para testar o app
 * dos dois jeitos. O id vem da sessão validada no servidor, nunca do navegador.
 */
export async function alternarMeuPlano(): Promise<{ plano?: "gratis" | "pro"; erro?: string }> {
  if (!(await ehAdmin())) return { erro: "Acesso restrito à administração." };
  const id = (await obterClaims())?.sub;
  if (typeof id !== "string" || !UUID.test(id)) return { erro: "Sessão inválida." };
  const supabase = criarClienteAdmin();
  if (!supabase) return { erro: "Defina SUPABASE_SECRET_KEY no servidor." };
  const { data, error } = await supabase.from("perfis").select("plano").eq("id", id).maybeSingle();
  if (error || !data) return { erro: error?.message ?? "Perfil não encontrado." };
  const plano = data.plano === "pro" ? "gratis" : "pro";
  const resposta = await supabase.from("perfis").update({ plano }).eq("id", id);
  return resposta.error ? { erro: resposta.error.message } : { plano };
}

/**
 * Liga ou desliga o Pro de uma pessoa. Só o servidor muda o plano: a pessoa
 * não tem permissão de update nessa coluna (migration 20261111100000).
 */
export async function definirPlano(id: string, plano: "gratis" | "pro"): Promise<{ erro?: string }> {
  if (!(await ehAdmin())) return { erro: "Acesso restrito à administração." };
  if (!UUID.test(id) || (plano !== "gratis" && plano !== "pro")) return { erro: "Dados inválidos." };
  const supabase = criarClienteAdmin();
  if (!supabase) return { erro: "Defina SUPABASE_SECRET_KEY no servidor." };
  const { error } = await supabase.from("perfis").update({ plano }).eq("id", id);
  return error ? { erro: error.message } : {};
}

const EMAIL = /^[^\s@<>()[\]\,;:"]{1,64}@[^\s@<>()[\]\,;:"]+\.[a-z]{2,}$/i;

/**
 * Convida uma pessoa: com o cadastro aberto desligado, só o ADM cria contas.
 * A conta nasce com o email já confirmado e sem senha conhecida (nem o ADM
 * sabe), e a pessoa recebe o email de "criar senha" do próprio Supabase, o
 * mesmo fluxo do "Esqueci minha senha". Ninguém precisa trocar senha por
 * mensagem.
 */
export async function convidarPessoa(nome: string, email: string): Promise<{ erro?: string }> {
  if (!(await ehAdmin())) return { erro: "Acesso restrito à administração." };
  const nomeLimpo = nome.trim();
  const emailLimpo = email.trim().toLowerCase();
  if (!nomeLimpo || nomeLimpo.length > 100) return { erro: "Informe um nome de até 100 letras." };
  if (emailLimpo.length > 254 || !EMAIL.test(emailLimpo)) return { erro: "Email inválido." };
  const admin = criarClienteAdmin();
  if (!admin) return { erro: "Defina SUPABASE_SECRET_KEY no servidor." };

  const criado = await admin.auth.admin.createUser({
    email: emailLimpo,
    email_confirm: true,
    // Senha longa e aleatória que ninguém vê: a pessoa define a dela pelo link.
    password: `${crypto.randomUUID()}${crypto.randomUUID()}`,
    // O trigger criar_perfil lê esse "nome" para preencher a tabela perfis.
    user_metadata: { nome: nomeLimpo },
  });
  if (criado.error) {
    return { erro: criado.error.code === "email_exists" ? "Já existe uma conta com esse email." : criado.error.message };
  }

  const origem = (await headers()).get("origin") ?? "";
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.resetPasswordForEmail(emailLimpo, {
    redirectTo: `${origem}/auth/confirmar?proximo=/redefinir-senha`,
  });
  if (error) return { erro: `Conta criada, mas o email não saiu (${error.message}). Peça para a pessoa usar "Esqueci minha senha".` };
  return {};
}
