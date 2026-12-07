"use client";

import { useState, useTransition } from "react";
import { convidarPessoa } from "@/app/(app)/admin/acoes";

const CAMPO =
  "w-full min-w-0 rounded-[10px] border border-cinza-claro bg-white px-[14px] py-[10px] text-[13px] outline-none focus:border-dourado";

/**
 * Cria a conta de alguém (o cadastro aberto está fechado). A pessoa recebe um
 * email para criar a própria senha; o ADM nunca fica sabendo dela.
 */
export function ConvidarPessoa() {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [enviando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<{ erro?: string; ok?: string }>({});

  function convidar(evento: React.FormEvent) {
    evento.preventDefault();
    setResultado({});
    iniciar(async () => {
      const resposta = await convidarPessoa(nome, email);
      if (resposta.erro) {
        setResultado({ erro: resposta.erro });
        return;
      }
      setResultado({ ok: `Convite enviado para ${email.trim()}.` });
      setNome("");
      setEmail("");
    });
  }

  return (
    <form
      onSubmit={convidar}
      className="flex flex-col gap-2.5 rounded-[14px] border border-black/8 bg-white px-4 py-3 shadow-cartao"
    >
      <span className="text-[13px] font-semibold">Convidar pessoa</span>
      <input
        aria-label="Nome"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        maxLength={100}
        placeholder="Nome"
        autoComplete="off"
        className={CAMPO}
        required
      />
      <input
        aria-label="Email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        maxLength={254}
        placeholder="Email"
        autoComplete="off"
        className={CAMPO}
        required
      />
      <button
        type="submit"
        disabled={enviando}
        className="self-start rounded-[10px] bg-marinho px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
      >
        {enviando ? "Enviando..." : "Criar conta e enviar convite"}
      </button>
      {resultado.erro && <p className="text-xs text-negativo">{resultado.erro}</p>}
      {resultado.ok && <p className="text-xs text-positivo">{resultado.ok}</p>}
      <p className="text-[11px] text-cinza-escuro">
        A pessoa recebe um email para criar a própria senha. O cadastro aberto está fechado.
      </p>
    </form>
  );
}
