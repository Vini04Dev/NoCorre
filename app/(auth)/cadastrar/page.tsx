import { redirect } from "next/navigation";

/**
 * O cadastro aberto foi fechado: as contas novas são criadas pelo ADM no painel
 * do sistema (convite). Links antigos para /cadastrar caem no login. Fechar só
 * a tela não basta: "Allow new users to sign up" também fica desligado no
 * Supabase, senão dá para criar conta chamando a API direto.
 */
export default function Pagina() {
  redirect("/entrar");
}
