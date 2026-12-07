"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { traduzirErroAuth } from "@/lib/supabase/erros-auth";

export type EstadoAcesso = {
  erro?: string;
  campos?: { email?: string };
};

function texto(dados: FormData, campo: string) {
  return String(dados.get(campo) ?? "").trim();
}

export async function entrar(_anterior: EstadoAcesso, dados: FormData): Promise<EstadoAcesso> {
  const email = texto(dados, "email");
  const senha = String(dados.get("senha") ?? "");

  if (!email || !senha) {
    return { erro: "Preencha email e senha.", campos: { email } };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) {
    return { erro: traduzirErroAuth(error), campos: { email } };
  }

  redirect("/");
}

export type EstadoRecuperacao = { erro?: string; enviado?: boolean; email?: string };

export async function recuperarSenha(
  _anterior: EstadoRecuperacao,
  dados: FormData,
): Promise<EstadoRecuperacao> {
  const email = texto(dados, "email");
  if (!email) return { erro: "Informe seu email." };

  const origem = (await headers()).get("origin") ?? "";
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    // O link entra pela rota de confirmação e segue para a tela de nova senha.
    redirectTo: `${origem}/auth/confirmar?proximo=/redefinir-senha`,
  });
  // Limite de envio é o único erro que vale mostrar. "Email não cadastrado" o
  // Supabase não informa de propósito, para ninguém descobrir quem tem conta.
  if (error?.code === "over_email_send_rate_limit") return { erro: traduzirErroAuth(error), email };
  return { enviado: true, email };
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/entrar");
}
