-- Testovi za 007: masterplan, smene, prijave, oprema, paketi.
-- Stanje posle 001–006: lead@ koordinator i clan@ član FON Hakatona;
-- viewer@ je koordinator HZS-a, a u FON Hakatonu je samo viewer.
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

-- Član FON Hakatona pravi masterplan i smenu.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
insert into "public-logistika".masterplan_korak (projekat, pocetak, kraj, naziv, zaduzeni, broj_ljudi, podzadaci)
  values ('fon-hakaton', '2026-12-12 07:45+01', '2026-12-12 08:20+01', 'Donošenje pića i hrane', 'Logistika', 4, 'Preneti piće u salu 12');
select pg_temp.expect_error($$insert into "public-logistika".masterplan_korak (projekat, pocetak, naziv) values ('hzs', now(), 'Tuđe')$$, 'masterplan u tuđem projektu');
select pg_temp.expect_error($$insert into "public-logistika".masterplan_korak (projekat, pocetak, kraj, naziv) values ('fon-hakaton', now(), now() - interval '1 hour', 'Unazad')$$, 'kraj pre početka');
insert into "public-logistika".smena (projekat, pocetak, kraj, sef_id)
  select 'fon-hakaton', '2026-12-12 07:30+01', '2026-12-12 11:00+01', id from "public-logistika".clan where projekat = 'fon-hakaton' limit 1;
insert into "public-logistika".smena_clan (smena_id, clan_id)
  select s.id, c.id from "public-logistika".smena s, "public-logistika".clan c
  where s.projekat = 'fon-hakaton' and c.projekat = 'fon-hakaton';
select pg_temp.expect_error($$
  insert into "public-logistika".smena (projekat, pocetak, kraj, sef_id)
  select 'fon-hakaton', now(), now() + interval '1 hour', id from "public-logistika".clan where projekat = 'hzs' limit 1$$, 'šef smene iz drugog projekta');
select pg_temp.expect_error($$
  insert into "public-logistika".smena_clan (smena_id, clan_id)
  select s.id, c.id from "public-logistika".smena s, "public-logistika".clan c
  where s.projekat = 'fon-hakaton' and c.projekat = 'hzs' limit 1$$, 'član smene iz drugog projekta');
reset role;

-- Viewer u FON Hakatonu: ne menja masterplan i smene, ali se prijavljuje za pomoćnu logistiku.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
select pg_temp.expect_error($$insert into "public-logistika".masterplan_korak (projekat, pocetak, naziv) values ('fon-hakaton', now(), 'X')$$, 'viewer ne menja masterplan');
select pg_temp.expect_error($$insert into "public-logistika".smena (projekat, pocetak, kraj) values ('fon-hakaton', now(), now() + interval '1 hour')$$, 'viewer ne pravi smenu');
insert into "public-logistika".prijava (projekat, email, ime, telefon) values ('fon-hakaton', 'viewer@fonis.rs', 'Vera Viewer', '+381 64 123 456');
insert into "public-logistika".prijava_smena (prijava_id, smena_id)
  select p.id, s.id from "public-logistika".prijava p, "public-logistika".smena s
  where p.email = 'viewer@fonis.rs' and s.projekat = 'fon-hakaton';
select pg_temp.expect_error($$insert into "public-logistika".prijava (projekat, email, ime) values ('fon-hakaton', 'neko@fonis.rs', 'Neko')$$, 'prijava u tuđe ime');
select pg_temp.expect_error($$insert into "public-logistika".prijava (projekat, email, ime) values ('fon-hakaton', 'viewer@fonis.rs', 'Dupla')$$, 'dupla prijava');
select pg_temp.expect_error($$update "public-logistika".prijava set status = 'prihvacena' where email = 'viewer@fonis.rs'$$, 'sam sebe prihvata');
update "public-logistika".prijava set telefon = '+381 64 999 999' where email = 'viewer@fonis.rs';
-- Oprema: svoju prijavljuje sam, tuđu ne.
insert into "public-logistika".oprema (projekat, vrsta, oznaka, vlasnik, email) values ('fon-hakaton', 'produzni', 'crveni 5m', 'Vera Viewer', 'viewer@fonis.rs');
select pg_temp.expect_error($$insert into "public-logistika".oprema (projekat, vrsta, vlasnik, email) values ('fon-hakaton', 'kuvalo', 'Neko', 'neko@fonis.rs')$$, 'oprema u tuđe ime');
select pg_temp.expect_error($$insert into "public-logistika".paket (projekat, partner, sadrzaj) values ('fon-hakaton', 'Pepsi', 'sokovi')$$, 'viewer ne unosi paket');
reset role;

-- Član logistike ne vidi tuđu prijavu iz HZS-a, ali vidi prijave svog projekta i prihvata ih.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
do $$ begin
  if (select count(*) from "public-logistika".prijava where projekat = 'fon-hakaton') <> 1 then raise exception 'član ne vidi prijavu'; end if;
  if (select count(*) from "public-logistika".prijava_smena) <> 1 then raise exception 'član ne vidi smene prijave'; end if;
end $$;
update "public-logistika".prijava set status = 'prihvacena' where email = 'viewer@fonis.rs';
insert into "public-logistika".paket (projekat, partner, sadrzaj, proizvod_id, kolicina)
  select 'fon-hakaton', 'Pepsi', '6 gajbi', id, 144 from "public-logistika".proizvod where projekat = 'fon-hakaton' and naziv = 'Pepsi max';
select pg_temp.expect_error($$
  insert into "public-logistika".paket (projekat, partner, sadrzaj, proizvod_id)
  select 'fon-hakaton', 'Pepsi', 'x', id from "public-logistika".proizvod where projekat = 'hzs' limit 1$$, 'paket za proizvod drugog projekta');
update "public-logistika".oprema set vraceno = true where email = 'viewer@fonis.rs';
reset role;

-- Prihvaćenu prijavu vlasnik više ne briše; smene u njoj ne menja.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
delete from "public-logistika".prijava where email = 'viewer@fonis.rs';
delete from "public-logistika".prijava_smena;
reset role;
do $$ begin
  if not exists (select 1 from "public-logistika".prijava where email = 'viewer@fonis.rs' and status = 'prihvacena') then
    raise exception 'prihvaćena prijava je obrisana';
  end if;
  if (select count(*) from "public-logistika".prijava_smena) <> 1 then raise exception 'smene prihvaćene prijave izmenjene'; end if;
end $$;

-- Ko nije član FONIS-a (nije u public.member) ne vidi ništa i ne prijavljuje se.
select pg_temp.as_user('00000000-0000-0000-0000-000000000099');
do $$ begin
  if exists (select 1 from "public-logistika".masterplan_korak) then raise exception 'nečlan vidi masterplan'; end if;
end $$;
select pg_temp.expect_error($$insert into "public-logistika".prijava (projekat, email, ime) values ('fon-hakaton', 'x@gmail.com', 'X')$$, 'nečlan se prijavljuje');
reset role;

set role anon;
select pg_temp.expect_error($$select * from "public-logistika".prijava$$, 'anon čita prijave');
reset role;

do $$ begin raise notice 'OK: 007 testovi prošli'; end $$;
