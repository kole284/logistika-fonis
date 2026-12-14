-- Testovi za 001_logistika_faza1.sql. Svaki blok mora da prođe; greška prekida skriptu.
\set ON_ERROR_STOP on
\set QUIET on

create function pg_temp.as_user(p_sub text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_sub, false);
  execute 'set role authenticated';
end $$;

-- Očekuje grešku iz naredbe.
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

-- Super admin dodaje koordinatora (lead) i člana.
select pg_temp.as_user('00000000-0000-0000-0000-000000000001');
insert into "public-logistika".uloga (email, role) values ('lead@fonis.rs', 'lead');
reset role;

-- Lead dodaje člana, ali ne lidera i ne sebe.
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
insert into "public-logistika".uloga (email, role) values ('clan@fonis.rs', 'member');
select pg_temp.expect_error($$insert into "public-logistika".uloga (email, role) values ('viewer@fonis.rs', 'lead')$$, 'lead ne može da doda lidera');
reset role;

-- Član logistike unosi podatke.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
do $$ begin
  if "public-logistika".my_role() is distinct from 'member' then raise exception 'my_role nije member'; end if;
  if not "public-logistika".can_work() or "public-logistika".can_lead() then raise exception 'pogrešna prava člana'; end if;
end $$;
insert into "public-logistika".clan (ime, email) values ('Dušan Ivković', 'dusan@fonis.rs');
insert into "public-logistika".aktivnost (naziv, rok, ceo_tim, saradnja) values ('Forma za pomoćnu logistiku', '2026-12-01', true, '{hr}');
insert into "public-logistika".aktivnost_zaduzeni
  select a.id, c.id from "public-logistika".aktivnost a, "public-logistika".clan c;
insert into "public-logistika".sala (naziv, namena) values ('40', 'takmičenje'), ('AMF4', 'otvaranje i zatvaranje');
insert into "public-logistika".agenda_stavka (naziv, pocetak, kraj) values ('Otvaranje', '2026-12-12 10:00+01', '2026-12-12 10:15+01');
insert into "public-logistika".agenda_sala
  select s.id, sa.id from "public-logistika".agenda_stavka s, "public-logistika".sala sa where sa.naziv = 'AMF4';
insert into "public-logistika".proizvod (naziv, pakovanje, stanje, idealno) values ('Pepsi max', 24, 111, 255), ('Voda', 24, 31, 511);
do $$ begin
  if (select poruciti from "public-logistika".proizvod where naziv = 'Pepsi max') <> 144 then raise exception 'poruciti pepsi max'; end if;
  if (select poruciti from "public-logistika".proizvod where naziv = 'Voda') <> 480 then raise exception 'poruciti voda'; end if;
end $$;
insert into "public-logistika".lokacija (naziv) values ('AMF 4'), ('Pomoćna prostorija 1');
insert into "public-logistika".raspodela
  select p.id, l.id, 96 from "public-logistika".proizvod p, "public-logistika".lokacija l
  where p.naziv = 'Pepsi max' and l.naziv = 'AMF 4';
select pg_temp.expect_error($$
  insert into "public-logistika".raspodela
  select p.id, l.id, 20 from "public-logistika".proizvod p, "public-logistika".lokacija l
  where p.naziv = 'Pepsi max' and l.naziv = 'Pomoćna prostorija 1'$$, 'raspodela preko stanja (96 + 20 > 111)');
select pg_temp.expect_error($$update "public-logistika".proizvod set stanje = 50 where naziv = 'Pepsi max'$$, 'stanje ispod raspoređenog');
select pg_temp.expect_error($$update "public-logistika".aktivnost set status = 'gotovo'$$, 'nepoznat status');
select pg_temp.expect_error($$insert into "public-logistika".agenda_stavka (naziv, pocetak, kraj) values ('x', now(), now() - interval '1 hour')$$, 'kraj pre početka');
insert into "public-logistika".kupovina (naziv, kolicina, cena_rsd) values ('Tube', 120, 0);
select pg_temp.expect_error($$insert into "public-logistika".uloga (email, role) values ('viewer@fonis.rs', 'member')$$, 'član ne dodeljuje uloge');
reset role;

-- Viewer (FONIS član bez uloge) samo čita.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
do $$ begin
  if (select count(*) from "public-logistika".aktivnost) <> 1 then raise exception 'viewer ne vidi aktivnosti'; end if;
  if "public-logistika".can_work() then raise exception 'viewer ne sme da radi'; end if;
end $$;
select pg_temp.expect_error($$insert into "public-logistika".sala (naziv) values ('99')$$, 'viewer ne unosi');
update "public-logistika".aktivnost set napomena = 'x';
do $$ begin
  if exists (select 1 from "public-logistika".aktivnost where napomena = 'x') then raise exception 'viewer je izmenio'; end if;
end $$;
reset role;

-- Neko ko nije u public.member ne vidi ništa.
select pg_temp.as_user('00000000-0000-0000-0000-000000000099');
do $$ begin
  if (select count(*) from "public-logistika".aktivnost) <> 0 then raise exception 'ne-član vidi podatke'; end if;
end $$;
reset role;

-- anon nema pristup šemi.
set role anon;
select pg_temp.expect_error($$select * from "public-logistika".aktivnost$$, 'anon nema pristup');
reset role;

\echo 'SVI TESTOVI PROŠLI'
