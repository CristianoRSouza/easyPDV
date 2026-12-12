-- 0004 — Quem aplicou o desconto/acréscimo geral da venda e se ele passou pela liberação 32
-- (desconto acima do teto). Usado no /venda/finalizar: um desconto em R$ que coube no teto ao ser
-- aplicado pode passar dele depois que itens são estornados/reduzidos.

alter table pdv.sales
  add column adjustment_operator_id              bigint references pdv.operators (id),
  add column adjustment_released_by_operator_id  bigint references pdv.operators (id),
  add column adjustment_release_authorization_id bigint references pdv.release_authorizations (id);

comment on column pdv.sales.adjustment_operator_id is 'Operador (sessão) que aplicou o ajuste geral em PUT /venda/desconto. O teto do nível dele vale na finalização. Nulo = sem ajuste.';
comment on column pdv.sales.adjustment_released_by_operator_id is 'Quem liberou o desconto acima do teto (operação 32) ao ser aplicado. Nulo = o desconto não passou por liberação: na finalização ele tem de caber no teto de quem aplicou.';
comment on column pdv.sales.adjustment_release_authorization_id is 'pdv.release_authorizations usada na liberação 32 (nulo sem id_liberacao, modo legado).';
