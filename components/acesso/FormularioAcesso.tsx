"use client";

import Link from "next/link";
import { useActionState } from "react";
import { entrar, type EstadoAcesso } from "@/app/(auth)/acoes";
import { Botao } from "@/components/ui/Botao";
import { useLimparDadosLocais } from "@/hooks/useLimparDadosLocais";
import { CampoAcesso } from "./CampoAcesso";

type Props = {
  /** Mensagem vinda da URL, ex.: link de confirmação expirado. */
  erroInicial?: string;
};

/** Formulário de login. Não há cadastro aberto: as contas são criadas por convite. */
export function FormularioAcesso({ erroInicial }: Props) {
  const limparDadosLocais = useLimparDadosLocais();
  const [estado, acao, enviando] = useActionState<EstadoAcesso, FormData>(
    (anterior, dados) => {
      limparDadosLocais();
      return entrar(anterior, dados);
    },
    { erro: erroInicial },
  );

  return (
    <form action={acao} className="flex flex-col">
      <div className="flex flex-col gap-[11px]">
        <CampoAcesso
          rotulo="Email"
          icone="/icones/email.svg"
          name="email"
          type="email"
          placeholder="entregador@nocorre.com"
          autoComplete="email"
          inputMode="email"
          maxLength={254}
          defaultValue={estado.campos?.email}
        />
        <CampoAcesso
          rotulo="Senha"
          icone="/icones/cadeado.svg"
          name="senha"
          type="password"
          placeholder="***********"
          autoComplete="current-password"
          maxLength={72}
        />
      </div>

      <Link href="/esqueci-senha" className="self-end pt-2 text-xs font-semibold text-cinza-escuro">
        Esqueci minha senha
      </Link>
      <p role="alert" className="min-h-[33px] pt-2 text-xs font-medium text-negativo">
        {estado.erro}
      </p>

      <Botao type="submit" grande disabled={enviando}>
        {enviando ? "Aguarde..." : "Entrar"}
      </Botao>

      <p className="mt-9 text-center text-xs text-cinza-escuro">
        O acesso é por convite. Recebeu um? Use o email do convite e toque em &quot;Esqueci minha senha&quot; para criar
        a sua.
      </p>
    </form>
  );
}
