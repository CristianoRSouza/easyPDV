import { SetMetadata } from "@nestjs/common";

export const ROTA_PUBLICA = "rota-publica";
/** Libera a rota sem token (status, login). Todo o resto exige o Bearer do operador. */
export const Publico = () => SetMetadata(ROTA_PUBLICA, true);
