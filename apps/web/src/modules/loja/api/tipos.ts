import type { LojaInfo, LojaPdvErro, LojaPdvResposta } from "@easypdv/shared";

export type { LojaInfo };

/** `GET /loja/pdv` (rotas.md §3.1, família A). */
export type LojaResposta = LojaPdvResposta | LojaPdvErro;
