-- Testovi za 002: odobrava samo koordinator. Pokreće se posle 001_test.sql (isti podaci).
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

-- Član: napreduje do provere, ali ne odobrava.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
update "public-logistika".aktivnost set status = 'poslato_na_proveru';
select pg_temp.expect_error($$update "public-logistika".aktivnost set status = 'odobreno'$$, 'član ne odobrava');
select pg_temp.expect_error($$insert into "public-logistika".aktivnost (naziv, status) values ('x', 'odobreno')$$, 'član ne pravi odobrenu');
reset role;

-- Koordinator odobrava.
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
update "public-logistika".aktivnost set status = 'odobreno';
reset role;

-- Član ne vraća odobrenu, ali sme da menja ostala polja.
select pg_temp.as_user('00000000-0000-0000-0000-000000000003');
select pg_temp.expect_error($$update "public-logistika".aktivnost set status = 'dodeljeno'$$, 'član ne vraća odobrenu');
update "public-logistika".aktivnost set napomena = 'gotovo';
do $$ begin
  if not exists (select 1 from "public-logistika".aktivnost where napomena = 'gotovo' and status = 'odobreno') then
    raise exception 'član nije mogao da izmeni napomenu odobrene';
  end if;
end $$;
reset role;

\echo 'SVI TESTOVI 002 PROŠLI'
