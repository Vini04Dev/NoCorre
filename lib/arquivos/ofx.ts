/**
 * Extrato de banco em OFX (o formato que os bancos brasileiros exportam). Vem
 * em SGML (tags sem fechar) ou XML; os dois são lidos procurando cada
 * <STMTTRN> e os campos dentro dele. Valor negativo é saída.
 */

export type TransacaoOfx = {
  data: Date;
  valor: number;
  descricao: string;
  /** Identificador que o banco dá à transação: o mesmo em dois arquivos é a mesma transação. */
  id: string;
};

function campo(bloco: string, nome: string) {
  // SGML: <MEMO>texto (até a próxima tag ou fim da linha). XML: <MEMO>texto</MEMO>.
  const m = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, "i"));
  return m ? m[1].trim() : "";
}

/** 20261207143000[-3:BRT] → data local. */
function dataOfx(texto: string) {
  const m = texto.match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?/);
  if (!m) return null;
  const [, a, me, d, h = "12", mi = "00", s = "00"] = m;
  const data = new Date(Number(a), Number(me) - 1, Number(d), Number(h), Number(mi), Number(s));
  return Number.isNaN(data.getTime()) ? null : data;
}

export function ehOfx(texto: string) {
  return /<OFX>|OFXHEADER:/i.test(texto.slice(0, 2000));
}

export function lerOfx(texto: string): TransacaoOfx[] {
  const lista: TransacaoOfx[] = [];
  for (const m of texto.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi)) {
    const bloco = m[1];
    const data = dataOfx(campo(bloco, "DTPOSTED"));
    const valor = Number(campo(bloco, "TRNAMT").replace(",", "."));
    if (!data || !Number.isFinite(valor) || valor === 0) continue;
    const descricao = campo(bloco, "MEMO") || campo(bloco, "NAME") || "Transação do banco";
    lista.push({ data, valor, descricao: descricao.replace(/&amp;/g, "&"), id: campo(bloco, "FITID") });
    if (lista.length > 5000) throw new Error("O extrato tem mais de 5000 transações. Exporte um período menor.");
  }
  return lista;
}
