/**
 * Dígitos do cheque (porte EXATO do `ParcelamentoDialog.tsx` legado, linhas 270-303).
 * D = dígito da agência; C1 = comp+banco+agência; C2 = conta (10 dígitos); C3 = nº do cheque (6).
 */

/** Módulo 11 com pesos 9..2 da direita para a esquerda; resto 10 → X (BB 001), P (Bradesco 237) ou 0. */
export function calcularDigitoAgencia(agencia: string, codigoBanco: string): string {
  if (!agencia || agencia.length === 0) return "";
  let soma = 0;
  let fator = 9;
  for (let i = agencia.length - 1; i >= 0; i--) {
    const digito = parseInt(agencia[i] ?? "0", 10);
    soma += digito * fator;
    fator--;
    if (fator === 1) fator = 9;
  }
  const resto = soma % 11;
  if (resto === 10) {
    if (codigoBanco === "001") return "X";
    if (codigoBanco === "237") return "P";
    return "0";
  }
  if (resto === 11) return "0";
  return resto.toString();
}

/** Módulo 11 com pesos 2..9 da direita para a esquerda; 11 − resto ≥ 10 → 0. */
export function calcularDigitoVerificador(valor: string): string {
  if (!valor || valor.length === 0) return "";
  let soma = 0;
  let fator = 2;
  for (let i = valor.length - 1; i >= 0; i--) {
    const digito = parseInt(valor[i] ?? "0", 10);
    soma += digito * fator;
    fator++;
    if (fator === 10) fator = 2;
  }
  soma = 11 - (soma % 11);
  if (soma >= 10) return "0";
  return soma.toString();
}

const soDigitos = (s: string) => s.replace(/\D/g, "");

/** Agência completada com zeros (4) + D e C1. Sem banco ou agência, devolve os dígitos vazios. */
export function digitosAgencia(comp: string, banco: string, agencia: string) {
  const ag = soDigitos(agencia);
  if (!ag || !banco) return { agencia: ag, agenciaD: "", c1: "" };
  const padded = ag.padStart(4, "0");
  return {
    agencia: padded,
    agenciaD: calcularDigitoAgencia(padded, banco),
    c1: calcularDigitoVerificador(comp + banco + padded),
  };
}

/** Conta completada com zeros (10) + C2. */
export function digitoConta(conta: string) {
  const c = soDigitos(conta);
  if (!c) return { conta: "", c2: "" };
  const padded = c.padStart(10, "0");
  return { conta: padded, c2: calcularDigitoVerificador(padded) };
}

/** Nº do cheque completado com zeros (6) + C3. */
export function digitoNumeroCheque(numero: string) {
  const n = soDigitos(numero);
  if (!n) return { numero: "", c3: "" };
  const padded = n.padStart(6, "0");
  return { numero: padded, c3: calcularDigitoVerificador(padded) };
}
