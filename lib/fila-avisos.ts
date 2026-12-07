/**
 * Fila simples entre avisos que abrem sozinhos: enquanto um aviso em sequência
 * (o convite do Pro, depois da nota de atualização) está aberto, os seguintes
 * (ex.: Feliz Natal) esperam. Vale só para esta aba.
 */
const EVENTO = "nocorre:fila-avisos";
let segurada = false;

export function segurarFilaAvisos() {
  segurada = true;
  window.dispatchEvent(new Event(EVENTO));
}

export function liberarFilaAvisos() {
  segurada = false;
  window.dispatchEvent(new Event(EVENTO));
}

export const filaSegurada = () => segurada;

export function ouvirFilaAvisos(aoMudar: () => void) {
  window.addEventListener(EVENTO, aoMudar);
  return () => window.removeEventListener(EVENTO, aoMudar);
}
