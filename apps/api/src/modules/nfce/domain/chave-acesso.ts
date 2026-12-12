/**
 * Chave de acesso da NF-e/NFC-e (44 dígitos), conforme o Manual de Orientação do Contribuinte:
 *
 *   cUF(2) AAMM(4) CNPJ(14) mod(2) serie(3) nNF(9) tpEmis(1) cNF(8) cDV(1)
 *
 * O DV é o módulo 11 com pesos 2..9 aplicados da direita para a esquerda. Funções puras.
 */

export interface PartesDaChave {
  /** Código IBGE da UF do emitente (35 = SP). */
  cUF: number;
  /** Ano e mês da emissão, "AAMM". */
  anoMes: string;
  /** CNPJ do emitente, só dígitos. */
  cnpj: string;
  /** 65 = NFC-e. */
  modelo: number;
  serie: number;
  numero: number;
  /** 1 = emissão normal. */
  tpEmis: number;
  /** Código numérico aleatório de 8 dígitos (diferente do nNF). */
  cNF: number;
}

/** DV módulo 11 da chave (pesos 2..9 da direita para a esquerda; resto 0 ou 1 → DV 0). */
export function dvModulo11(base: string): number {
  if (!/^\d+$/.test(base)) throw new Error("A base do DV deve conter só dígitos.");
  let soma = 0;
  let peso = 2;
  for (let i = base.length - 1; i >= 0; i--) {
    soma += Number(base[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

function digitos(valor: number, tamanho: number, campo: string): string {
  if (!Number.isInteger(valor) || valor < 0 || valor >= 10 ** tamanho) {
    throw new Error(`${campo} fora da faixa (${tamanho} dígitos): ${valor}`);
  }
  return String(valor).padStart(tamanho, "0");
}

/** cNF que a SEFAZ rejeita: igual ao nNF, todos os dígitos iguais ou sequências óbvias. */
export function cnfAceitavel(cNF: number, numero: number): boolean {
  if (!Number.isInteger(cNF) || cNF < 0 || cNF > 99_999_999) return false;
  const s = String(cNF).padStart(8, "0");
  if (cNF === numero % 100_000_000) return false;
  if (/^(\d)\1{7}$/.test(s)) return false;
  if (s === "12345678" || s === "23456789" || s === "87654321" || s === "98765432") return false;
  return true;
}

/** Sorteia um cNF aceitável. `aleatorio` devolve [0, 1), como `Math.random`. */
export function gerarCNF(numero: number, aleatorio: () => number = Math.random): number {
  for (let tentativa = 0; tentativa < 100; tentativa++) {
    const cNF = Math.floor(aleatorio() * 100_000_000);
    if (cnfAceitavel(cNF, numero)) return cNF;
  }
  throw new Error("Não foi possível gerar um cNF válido.");
}

/** Monta a chave de 44 dígitos com o DV calculado. */
export function montarChaveAcesso(p: PartesDaChave): string {
  if (!/^\d{4}$/.test(p.anoMes)) throw new Error(`AAMM inválido: ${p.anoMes}`);
  const mes = Number(p.anoMes.slice(2));
  if (mes < 1 || mes > 12) throw new Error(`Mês inválido no AAMM: ${p.anoMes}`);
  if (!/^\d{14}$/.test(p.cnpj)) throw new Error("CNPJ do emitente deve ter 14 dígitos.");
  if (p.numero < 1) throw new Error("Número da NFC-e deve ser maior que zero.");
  if (!cnfAceitavel(p.cNF, p.numero)) throw new Error("cNF inválido para a chave de acesso.");
  const base =
    digitos(p.cUF, 2, "cUF") +
    p.anoMes +
    p.cnpj +
    digitos(p.modelo, 2, "modelo") +
    digitos(p.serie, 3, "série") +
    digitos(p.numero, 9, "número") +
    digitos(p.tpEmis, 1, "tpEmis") +
    digitos(p.cNF, 8, "cNF");
  return base + String(dvModulo11(base));
}

/** Confere tamanho e DV de uma chave de 44 dígitos. */
export function chaveAcessoValida(chave: string): boolean {
  if (!/^\d{44}$/.test(chave)) return false;
  return dvModulo11(chave.slice(0, 43)) === Number(chave[43]);
}

/** Separa a chave nas partes (útil para conferência e testes). */
export function desmontarChaveAcesso(chave: string): PartesDaChave & { dv: number } {
  if (!/^\d{44}$/.test(chave)) throw new Error("Chave de acesso deve ter 44 dígitos.");
  return {
    cUF: Number(chave.slice(0, 2)),
    anoMes: chave.slice(2, 6),
    cnpj: chave.slice(6, 20),
    modelo: Number(chave.slice(20, 22)),
    serie: Number(chave.slice(22, 25)),
    numero: Number(chave.slice(25, 34)),
    tpEmis: Number(chave.slice(34, 35)),
    cNF: Number(chave.slice(35, 43)),
    dv: Number(chave[43]),
  };
}
