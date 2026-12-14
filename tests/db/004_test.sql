-- Testovi za 004: projekti. Baza je stanje posle 001–003 i njihovih testova.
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

-- Postojeći podaci su prešli u fon-hakaton, namena sale je u sala_projekat.
do $$ begin
  if (select count(*) from "public-logistika".projekat) <> 3 then raise exception 'projekti'; end if;
  if exists (select 1 from "public-logistika".uloga where projekat <> 'fon-hakaton') then raise exception 'uloge'; end if;
  if exists (select 1 from "public-logistika".aktivnost where projekat <> 'fon-hakaton') then raise exception 'aktivnosti'; end if;
  if (select namena from "public-logistika".sala_projekat sp join "public-logistika".sala s on s.id = sp.sala_id
      where s.naziv = '40' and sp.projekat = 'fon-hakaton') is distinct from 'takmičenje' then
    raise exception 'namena sale nije prepisana';
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema = 'public-logistika' and table_name = 'sala' and column_name = 'namena') then
    raise exception 'sala još ima namenu';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public-logistika' and p.proname in ('my_role', 'can_work', 'can_lead') and p.pronargs = 0) then
    raise exception 'stare funkcije bez projekta su ostale';
  end if;
end $$;

-- Viewer još nema nijednu ulogu: ne menja zajedničke sale.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
do $$ begin
  if "public-logistika".can_work_any() then raise exception 'viewer can_work_any'; end if;
  if "public-logistika".my_roles() <> '{}'::jsonb then raise exception 'viewer my_roles'; end if;
end $$;
select pg_temp.expect_error($$insert into "public-logistika".sala (naziv) values ('V1')$$, 'bez uloge nema izmene sala');
reset role;

-- Super admin postavlja koordinatora HZS-a.
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
insert into "public-logistika".uloga (email, role, projekat) values ('viewer@fonis.rs', 'lead', 'hzs');
select pg_temp.expect_error($$insert into "public-logistika".uloga (email, role) values ('x@fonis.rs', 'member')$$, 'uloga bez projekta');
reset role;

-- Koordinator FON Hakatona: samo svoj projekat.
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
do $$ begin
  if "public-logistika".my_role('fon-hakaton') is distinct from 'lead' then raise exception 'lead fon-hakaton'; end if;
  if "public-logistika".my_role('hzs') is not null then raise exception 'lead nema hzs'; end if;
  if "public-logistika".can_work('hzs') then raise exception 'lead radi na hzs'; end if;
  if "public-logistika".my_roles() <> '{"fon-hakaton": "lead"}'::jsonb then raise exception 'my_roles lead'; end if;
end $$;
insert into "public-logistika".uloga (email, role, projekat) values ('novi@fonis.rs', 'member', 'fon-hakaton');
select pg_temp.expect_error($$insert into "public-logistika".uloga (email, role, projekat) values ('novi2@fonis.rs', 'member', 'hzs')$$, 'lead ne dodaje u tuđi projekat');
-- RLS: brisanje tuđe uloge ne javlja grešku, samo ne pogodi nijedan red.
delete from "public-logistika".uloga where email = 'viewer@fonis.rs' and projekat = 'hzs';
reset role;
do $$ begin
  if not exists (select 1 from "public-logistika".uloga where email = 'viewer@fonis.rs' and projekat = 'hzs') then
    raise exception 'lead je obrisao ulogu iz tuđeg projekta';
  end if;
end $$;

-- Član FON Hakatona.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
insert into "public-logistika".aktivnost (naziv, projekat) values ('Ketering', 'fon-hakaton');
select pg_temp.expect_error($$insert into "public-logistika".aktivnost (naziv, projekat) values ('Tuđe', 'hzs')$$, 'član ne unosi u tuđi projekat');
select pg_temp.expect_error($$insert into "public-logistika".aktivnost (naziv) values ('Bez projekta')$$, 'aktivnost bez projekta');
select pg_temp.expect_error($$update "public-logistika".aktivnost set status = 'odobreno' where naziv = 'Ketering'$$, 'član ne odobrava');
-- Zajednička sala: menja je svako ko radi logistiku na bilo kom projektu.
update "public-logistika".sala set kapacitet = 70 where naziv = '40';
update "public-logistika".sala_projekat set namena = 'obroci'
  where projekat = 'fon-hakaton' and sala_id = (select id from "public-logistika".sala where naziv = 'AMF4');
select pg_temp.expect_error($$insert into "public-logistika".sala_projekat (sala_id, projekat, namena)
  select id, 'hzs', 'x' from "public-logistika".sala where naziv = 'AMF4'$$, 'član ne menja namenu u tuđem projektu');
reset role;
do $$ begin
  if (select kapacitet from "public-logistika".sala where naziv = '40') <> 70 then raise exception 'član nije izmenio salu'; end if;
  if not exists (select 1 from "public-logistika".sala_projekat where namena = 'obroci') then raise exception 'član nije izmenio namenu'; end if;
end $$;

-- Koordinator HZS-a: radi na HZS-u, FON Hakaton samo vidi.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
insert into "public-logistika".clan (ime, email, projekat) values ('Dušan Ivković', 'dusan@fonis.rs', 'hzs');
insert into "public-logistika".aktivnost (naziv, projekat, status) values ('Majice', 'hzs', 'odobreno');
insert into "public-logistika".proizvod (naziv, projekat) values ('Pepsi max', 'hzs');
insert into "public-logistika".aktivnost_zaduzeni
  select a.id, c.id from "public-logistika".aktivnost a, "public-logistika".clan c
  where a.naziv = 'Majice' and c.projekat = 'hzs';
select pg_temp.expect_error($$insert into "public-logistika".aktivnost_zaduzeni
  select a.id, c.id from "public-logistika".aktivnost a, "public-logistika".clan c
  where a.naziv = 'Majice' and c.projekat = 'fon-hakaton' limit 1$$, 'član drugog projekta ne može biti zadužen');
select pg_temp.expect_error($$insert into "public-logistika".aktivnost_zaduzeni
  select a.id, c.id from "public-logistika".aktivnost a, "public-logistika".clan c
  where a.naziv = 'Ketering' and c.projekat = 'hzs'$$, 'zaduženje na tuđoj aktivnosti');
update "public-logistika".aktivnost set napomena = 'hzs je ovo menjao' where naziv = 'Ketering';
do $$ begin
  if "public-logistika".can_work('fon-hakaton') then raise exception 'hzs radi na fon-hakaton'; end if;
  if (select count(*) from "public-logistika".aktivnost) < 3 then raise exception 'ne vidi sve aktivnosti'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from "public-logistika".aktivnost where napomena = 'hzs je ovo menjao') then
    raise exception 'koordinator HZS-a je izmenio aktivnost FON Hakatona';
  end if;
end $$;

\echo 'SVI TESTOVI 004 PROŠLI'
