-- 0004 — Comandas de demonstração com produtos de `public` (migração 0005, docs/decisoes.md item 12).
--
-- O seed 0002 lançou os itens das comandas 10, 15, 22 e 08 com produtos de pdv.products, que ficou
-- obsoleta. Aqui os itens dessas comandas são refeitos por SNAPSHOT dos produtos de public (códigos
-- 101..124 do banco dev), lidos pela view pdv.catalog_products. Nada é gravado em public.
--
-- Só mexe nas quatro comandas de demonstração da loja 1 e só se todos os itens delas ainda forem do
-- catálogo antigo (product_public_id nulo) — não apaga comanda lançada de verdade. Produto que não
-- existir no catálogo simplesmente não entra.

create temporary table demo_tabs on commit drop as
select t.id, t.number, t.opened_at
  from pdv.tabs t
  join pdv.stores s on s.id = t.store_id
 where s.code = 1 and t.number in ('10', '15', '22', '08')
   and not exists (select 1 from pdv.tab_items i where i.tab_id = t.id and i.product_public_id is not null);

delete from pdv.tab_items i using demo_tabs d where i.tab_id = d.id;

insert into pdv.tab_items (tab_id, line_number, product_id, product_public_id, product_catalog_code, description,
                           unit_symbol, quantity, unit_price, total, status, operator_id, created_at)
select d.id, v.line, null, p.public_id, p.code, p.name, p.unit_symbol, v.qty, p.price, round(v.qty * p.price, 2),
       v.status, o.id, d.opened_at + v.after
  from (values
    ('10', 1, 102, 2::numeric, 'open',      interval '0 minutes'),
    ('10', 2, 110, 2,          'open',      interval '1 minute'),
    ('10', 3, 106, 1,          'open',      interval '15 minutes'),
    ('15', 1, 113, 3,          'open',      interval '0 minutes'),
    ('15', 2, 108, 1,          'open',      interval '5 minutes'),
    ('22', 1, 119, 1,          'open',      interval '0 minutes'),
    ('22', 2, 111, 1,          'open',      interval '0 minutes'),
    ('22', 3, 109, 2,          'cancelled', interval '1 minute'),
    ('08', 1, 105, 1,          'closed',    interval '0 minutes'),
    ('08', 2, 120, 1,          'closed',    interval '2 minutes')
  ) as v (tab_number, line, product_code, qty, status, after)
  join demo_tabs d on d.number = v.tab_number
  join pdv.catalog_products p on p.code = v.product_code
  join pdv.operators o on o.code = 1;
