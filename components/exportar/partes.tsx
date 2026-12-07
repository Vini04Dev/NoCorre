"use client";

/** Peças visuais comuns de Exportar e Importar. */

export const CARTAO = "rounded-[12px] border border-black/8 bg-white p-3.5 shadow-cartao";

export const CAMPO =
  "w-full min-w-0 rounded-[10px] border border-cinza-claro bg-white px-3 py-2 text-[13px] outline-none focus:border-dourado";

/** Caminhos dos ícones de linha (24×24). */
export const ICONE = {
  documento: "M6 4h12v16H6zM9 9h6M9 13h6",
  pdf: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  planilha: "M4 5h16v14H4zM4 10h16M4 15h16M10 5v14",
  csv: "M4 6h16M4 12h16M4 18h10",
  banco: "M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18",
  baixar: "M12 4v12M7 11l5 5 5-5M4 20h16",
  copia: "M8 8h11v12H8zM5 16V4h11",
};

export function Icone({ d }: { d: string }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-dourado-claro text-marinho">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={d} />
      </svg>
    </span>
  );
}

/** Opção de escolha única em cartão, com título e explicação. `travada` mostra o selo Pro. */
export function Opcao({
  ativo,
  titulo,
  texto,
  d,
  aoEscolher,
  travada,
}: {
  ativo: boolean;
  titulo: string;
  texto: string;
  d: string;
  aoEscolher: () => void;
  travada?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={ativo}
      aria-disabled={travada || undefined}
      onClick={aoEscolher}
      className={`flex items-center gap-3 rounded-[12px] border bg-white p-3 text-left shadow-cartao ${
        ativo ? "border-marinho ring-1 ring-marinho" : "border-black/8"
      } ${travada ? "opacity-60" : ""}`}
    >
      <Icone d={d} />
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-[13px] font-bold">
          {titulo}
          {travada && <span className="rounded bg-marinho px-1.5 py-px text-[9px] font-bold tracking-[0.5px] text-dourado-claro">PRO</span>}
        </span>
        <span className="text-[11px] text-cinza-escuro">{texto}</span>
      </span>
    </button>
  );
}
