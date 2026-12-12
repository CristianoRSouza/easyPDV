/** Token no formato do `TokenService` da API (assinatura falsa: o BFF não a valida). */
export function fakeJwt(claims: Record<string, unknown>): string {
  const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  return `${enc({ alg: "HS256" })}.${enc(claims)}.assinatura`;
}

export const agoraSec = () => Math.floor(Date.now() / 1000);

export const tokenValido = (extra: Record<string, unknown> = {}) =>
  fakeJwt({ sub: "12", nm: "MARIA", tm: 7, st: 1, iat: agoraSec(), exp: agoraSec() + 3600, ...extra });
