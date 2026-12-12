-- Segundo liberador da demo. Com só o CARLOS (supervisor), a liberação dupla (cancelar venda)
-- nunca fechava: a 2ª etapa exige um operador diferente do da 1ª.
insert into pdv.operators (code, name, password_hash, access_level_id, skip_double_release, is_active)
select 6, 'ANA SOUZA', crypt('8888', gen_salt('bf', 10)), al.id, false, true
  from pdv.access_levels al
 where al.code = 9
on conflict do nothing;
