-- Testovi za 006: raspodela zaliha samo u okviru projekta.
-- Stanje posle 001–005: lead@ je koordinator, clan@ član FON Hakatona,
-- viewer@ koordinator HZS-a; Pepsi max postoji u fon-hakaton i u hzs.
\set ON_ERROR_STOP on
\set QUIET on

create function pg_temp.as_user(p_sub text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_sub, false);
  execute 'set role authenticated';
end $$;

create function pg_temp.expect_error(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'OK (odbijeno): %', p_what;
    return;
  end;
  raise exception 'NIJE ODBIJENO: %', p_what;
end $$;

-- HZS ima svoju lokaciju.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
insert into "public-logistika".lokacija (naziv, projekat) values ('HZS magacin', 'hzs');
reset role;

-- Član FON Hakatona.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');

-- Raspodela: lokacija mora biti iz istog projekta.
select pg_temp.expect_error($$
  insert into "public-logistika".raspodela (proizvod_id, lokacija_id, kolicina)
  select p.id, l.id, 1 from "public-logistika".proizvod p, "public-logistika".lokacija l
  where p.naziv = 'Voda' and p.projekat = 'fon-hakaton' and l.naziv = 'HZS magacin'$$, 'raspodela u lokaciju drugog projekta');
insert into "public-logistika".raspodela (proizvod_id, lokacija_id, kolicina)
  select p.id, l.id, 10 from "public-logistika".proizvod p, "public-logistika".lokacija l
  where p.naziv = 'Voda' and p.projekat = 'fon-hakaton' and l.naziv = 'AMF 4';
select pg_temp.expect_error($$
  update "public-logistika".raspodela r set lokacija_id = (select id from "public-logistika".lokacija where naziv = 'HZS magacin')
  from "public-logistika".proizvod p where p.id = r.proizvod_id and p.naziv = 'Voda' and p.projekat = 'fon-hakaton'$$, 'raspodela premeštena u drugi projekat');

reset role;
do $$ begin raise notice 'OK: 006 testovi prošli'; end $$;
