/** Documento (CPF/CNPJ), e-mail e CEP da emissão de NFC-e. Funções puras. */

export const soDigitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

function todosIguais(d: string) {
  return /^(\d)\1+$/.test(d);
}

export function validarCPF(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 11 || todosIguais(d)) return false;
  const dv = (fim: number) => {
    let soma = 0;
    for (let i = 0; i < fim; i++) soma += Number(d[i]) * (fim + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export function validarCNPJ(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 14 || todosIguais(d)) return false;
  const dv = (fim: number) => {
    const pesos = fim === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

export function validarCPFouCNPJ(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length === 11) return validarCPF(d);
  if (d.length === 14) return validarCNPJ(d);
  return false;
}

export type TipoDocumento = "CPF" | "CNPJ";

/** "CPF"/"CNPJ" quando o documento está completo (11/14 dígitos); senão null. */
export function tipoDocumento(valor: string): TipoDocumento | null {
  const n = soDigitos(valor).length;
  return n === 11 ? "CPF" : n === 14 ? "CNPJ" : null;
}

/** Máscara progressiva: até 11 dígitos CPF (000.000.000-00); acima, CNPJ (00.000.000/0000-00). */
export function mascararCpfCnpj(valor: string): string {
  const d = soDigitos(valor).slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  }
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

export function mascararCep(valor: string): string {
  const d = soDigitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Erro do documento antes de emitir (null = ok). Vazio é permitido (consumidor não identificado).
 */
export function erroDocumento(valor: string): string | null {
  const d = soDigitos(valor);
  if (!d) return null;
  if (d.length !== 11 && d.length !== 14) return "CPF deve ter 11 dígitos e CNPJ 14 dígitos";
  return validarCPFouCNPJ(d) ? null : "CPF/CNPJ inválido! Verifique o número digitado.";
}
