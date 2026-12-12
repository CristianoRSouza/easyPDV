/** Regras puras do catálogo. */

/**
 * O front legado converte -1→601 e -2→602 e manda os convertidos de volta nas preferências.
 * A API aceita os dois e grava -1/-2 (decisoes.md item 11).
 */
export function normalizarCodigoForma(codigo: number): number {
  if (codigo === 601) return -1;
  if (codigo === 602) return -2;
  return codigo;
}

/** Descrição do DCP (tipo do plano de cartão) — `CartaoPOSDialog` só lê o código. */
export function descricaoDcp(dcp: number): string {
  switch (dcp) {
    case 1:
      return "DEBITO";
    case 2:
      return "CREDITO A VISTA";
    case 3:
      return "PARCELADO LOJA";
    case 4:
      return "PARCELADO ADM";
    default:
      return `DCP ${dcp}`;
  }
}

/** `descricao_completa` da conta da empresa: "CONTA MOVIMENTO - 001 BANCO DO BRASIL AG 1234 CC 12345-6". */
export function descricaoContaEmpresa(c: {
  description: string;
  bank_code: string;
  bank_name: string;
  branch: string;
  account: string;
  account_check_digit: string | null;
}): string {
  const conta = c.account_check_digit ? `${c.account}-${c.account_check_digit}` : c.account;
  return `${c.description} - ${c.bank_code} ${c.bank_name} AG ${c.branch} CC ${conta}`;
}

/** Número decimal do banco como texto do legado ("2.5", "0"). */
export function decimalComoTexto(n: number): string {
  return String(Number(n));
}

/** `tempoAberto` da comanda: minutos inteiros desde o primeiro movimento (nunca negativo). */
export function minutosDesde(inicio: Date, agora: Date): number {
  return Math.max(0, Math.floor((agora.getTime() - inicio.getTime()) / 60_000));
}
