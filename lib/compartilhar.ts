/**
 * Entrega um arquivo gerado no aparelho. No celular abre o compartilhar do
 * sistema (WhatsApp, e-mail, Arquivos); no computador, ou se o aparelho não
 * compartilha arquivo, baixa direto.
 */
export async function entregarArquivo(nome: string, conteudo: BlobPart, tipo: string) {
  const arquivo = new File([conteudo], nome, { type: tipo });
  const toque = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (toque && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: nome });
      return;
    } catch (erro) {
      // Fechar o compartilhar não é erro; qualquer outra falha cai no download.
      if (erro instanceof DOMException && erro.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const TIPO_CSV = "text/csv;charset=utf-8";
export const TIPO_JSON = "application/json";
