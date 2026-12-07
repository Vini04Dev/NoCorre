/**
 * Zip mínimo, sem biblioteca: o .xlsx é um zip de arquivos XML. Ler usa o
 * DecompressionStream do navegador ("deflate-raw"); escrever guarda sem
 * compressão (método 0), que todo leitor de zip aceita e dispensa compressor.
 *
 * Limites contra arquivo malicioso ("bomba" de compressão): o total
 * descompactado e cada arquivo têm teto, e só os arquivos pedidos são abertos.
 */

const LIMITE_ARQUIVO = 30 * 1024 * 1024;

export type Zip = Map<string, { metodo: number; inicio: number; compactado: number; tamanho: number }>;

export function abrirZip(dados: Uint8Array): Zip {
  const visao = new DataView(dados.buffer, dados.byteOffset, dados.byteLength);
  // Fim do diretório central: assinatura 0x06054b50, procurada do fim para o começo.
  let fim = -1;
  for (let i = dados.length - 22; i >= Math.max(0, dados.length - 65557); i--) {
    if (visao.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error("O arquivo não é uma planilha válida.");
  const total = visao.getUint16(fim + 10, true);
  let p = visao.getUint32(fim + 16, true);
  const arquivos: Zip = new Map();
  const nomes = new TextDecoder();
  for (let n = 0; n < total; n++) {
    if (p + 46 > dados.length || visao.getUint32(p, true) !== 0x02014b50) throw new Error("Planilha corrompida.");
    const metodo = visao.getUint16(p + 10, true);
    const compactado = visao.getUint32(p + 20, true);
    const tamanho = visao.getUint32(p + 24, true);
    const tamNome = visao.getUint16(p + 28, true);
    const tamExtra = visao.getUint16(p + 30, true);
    const tamComentario = visao.getUint16(p + 32, true);
    const local = visao.getUint32(p + 42, true);
    const nome = nomes.decode(dados.subarray(p + 46, p + 46 + tamNome));
    // Cabeçalho local: o nome e o extra dele podem ter tamanho diferente do central.
    if (local + 30 > dados.length) throw new Error("Planilha corrompida.");
    const inicio = local + 30 + visao.getUint16(local + 26, true) + visao.getUint16(local + 28, true);
    arquivos.set(nome, { metodo, inicio, compactado, tamanho });
    p += 46 + tamNome + tamExtra + tamComentario;
  }
  return arquivos;
}

export async function lerDoZip(dados: Uint8Array, zip: Zip, nome: string): Promise<string | null> {
  const item = zip.get(nome);
  if (!item) return null;
  if (item.tamanho > LIMITE_ARQUIVO) throw new Error("Planilha grande demais para importar.");
  const bruto = dados.slice(item.inicio, item.inicio + item.compactado);
  let bytes: Uint8Array;
  if (item.metodo === 0) bytes = bruto;
  else if (item.metodo === 8) {
    const fluxo = new Blob([bruto]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    bytes = await lerComLimite(fluxo, LIMITE_ARQUIVO);
  } else throw new Error("Formato de planilha não suportado.");
  return new TextDecoder().decode(bytes);
}

/** Lê o fluxo descompactado e para se passar do limite (o tamanho declarado pode mentir). */
async function lerComLimite(fluxo: ReadableStream<Uint8Array>, limite: number) {
  const leitor = fluxo.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > limite) {
      await leitor.cancel();
      throw new Error("Planilha grande demais para importar.");
    }
    partes.push(value);
  }
  const saida = new Uint8Array(total);
  let p = 0;
  for (const parte of partes) {
    saida.set(parte, p);
    p += parte.length;
  }
  return saida;
}

const TABELA_CRC = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

function crc32(dados: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < dados.length; i++) c = TABELA_CRC[(c ^ dados[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Monta um zip sem compressão com os arquivos dados (nome → texto). */
export function criarZip(arquivos: [string, string][]): Uint8Array {
  const codificar = new TextEncoder();
  const locais: Uint8Array[] = [];
  const centrais: Uint8Array[] = [];
  let deslocamento = 0;
  for (const [nome, texto] of arquivos) {
    const bytesNome = codificar.encode(nome);
    const conteudo = codificar.encode(texto);
    const crc = crc32(conteudo);
    const local = new Uint8Array(30 + bytesNome.length + conteudo.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x0800, true); // nomes em UTF-8
    l.setUint32(14, crc, true);
    l.setUint32(18, conteudo.length, true);
    l.setUint32(22, conteudo.length, true);
    l.setUint16(26, bytesNome.length, true);
    local.set(bytesNome, 30);
    local.set(conteudo, 30 + bytesNome.length);
    locais.push(local);

    const central = new Uint8Array(46 + bytesNome.length);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, conteudo.length, true);
    c.setUint32(24, conteudo.length, true);
    c.setUint16(28, bytesNome.length, true);
    c.setUint32(42, deslocamento, true);
    central.set(bytesNome, 46);
    centrais.push(central);
    deslocamento += local.length;
  }
  const tamCentral = centrais.reduce((s, c) => s + c.length, 0);
  const fim = new Uint8Array(22);
  const f = new DataView(fim.buffer);
  f.setUint32(0, 0x06054b50, true);
  f.setUint16(8, arquivos.length, true);
  f.setUint16(10, arquivos.length, true);
  f.setUint32(12, tamCentral, true);
  f.setUint32(16, deslocamento, true);
  const saida = new Uint8Array(deslocamento + tamCentral + 22);
  let p = 0;
  for (const parte of [...locais, ...centrais, fim]) {
    saida.set(parte, p);
    p += parte.length;
  }
  return saida;
}
