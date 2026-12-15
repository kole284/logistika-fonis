-- Testovi za 008: spisak Google formi po projektu.
-- lead@ koordinator i clan@ član FON Hakatona; viewer@ je u FON Hakatonu samo viewer.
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

-- Upis ide samo kroz Edge funkciju (service_role).
set role service_role;
insert into "public-logistika".forma (google_form_id, projekat, vlasnik_email, napravio) values
  ('formaClana_0123456789', 'fon-hakaton', 'clan@fonis.rs', '00000000-0000-0000-0000-000000000003'),
  ('formaLeada_0123456789', 'fon-hakaton', 'lead@fonis.rs', '00000000-0000-0000-0000-000000000002'),
  ('formaDruga_0123456789', 'fon-hakaton', 'lead@fonis.rs', '00000000-0000-0000-0000-000000000002');
select pg_temp.expect_error($$insert into "public-logistika".forma (google_form_id, projekat, vlasnik_email) values ('a/b', 'fon-hakaton', 'x@fonis.rs')$$, 'neispravan ID forme');
select pg_temp.expect_error($$insert into "public-logistika".forma (google_form_id, projekat, vlasnik_email) values ('formaNepoznata_0123', 'nepostoji', 'x@fonis.rs')$$, 'nepoznat projekat');
reset role;

-- Član: vidi spisak, ne upisuje direktno, skida samo svoju.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
do $$ begin
  if (select count(*) from "public-logistika".forma) <> 3 then raise exception 'član ne vidi spisak'; end if;
end $$;
select pg_temp.expect_error($$insert into "public-logistika".forma (google_form_id, projekat, vlasnik_email, napravio) values ('formaDirektno_0123', 'fon-hakaton', 'clan@fonis.rs', '00000000-0000-0000-0000-000000000003')$$, 'direktan upis mimo Edge funkcije');
select pg_temp.expect_error($$update "public-logistika".forma set vlasnik_email = 'clan@fonis.rs'$$, 'izmena vlasnika');
delete from "public-logistika".forma where google_form_id = 'formaLeada_0123456789';
delete from "public-logistika".forma where google_form_id = 'formaClana_0123456789';
reset role;
do $$ begin
  if not exists (select 1 from "public-logistika".forma where google_form_id = 'formaLeada_0123456789') then
    raise exception 'član je skinuo tuđu formu';
  end if;
  if exists (select 1 from "public-logistika".forma where google_form_id = 'formaClana_0123456789') then
    raise exception 'član nije skinuo svoju formu';
  end if;
end $$;

-- Viewer: vidi, ne skida.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
do $$ begin
  if (select count(*) from "public-logistika".forma) <> 2 then raise exception 'viewer ne vidi spisak'; end if;
end $$;
delete from "public-logistika".forma;
reset role;
do $$ begin
  if (select count(*) from "public-logistika".forma) <> 2 then raise exception 'viewer je skinuo formu'; end if;
end $$;

-- Koordinator skida bilo koju formu svog projekta.
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
delete from "public-logistika".forma where google_form_id = 'formaDruga_0123456789';
reset role;
do $$ begin
  if (select count(*) from "public-logistika".forma) <> 1 then raise exception 'koordinator nije skinuo formu'; end if;
end $$;

-- Nečlan i anon ne vide ništa.
select pg_temp.as_user('00000000-0000-0000-0000-000000000099');
do $$ begin
  if exists (select 1 from "public-logistika".forma) then raise exception 'nečlan vidi forme'; end if;
end $$;
reset role;
set role anon;
select pg_temp.expect_error($$select * from "public-logistika".forma$$, 'anon čita forme');
reset role;

do $$ begin raise notice 'OK: 008 testovi prošli'; end $$;
