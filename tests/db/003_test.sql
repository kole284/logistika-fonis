-- Testovi za 003: kolone mape na sali.
\set ON_ERROR_STOP on
\set QUIET on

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

-- Postojeće sale (iz 001_test) dobile su podrazumevane vrednosti.
do $$ begin
  if exists (select 1 from "public-logistika".sala where zgrada <> 'nova' or sprat <> 0 or mapa_x is not null) then
    raise exception 'pogrešne podrazumevane vrednosti';
  end if;
end $$;

update "public-logistika".sala set zgrada = 'stara', sprat = 1, kapacitet = 60, mapa_x = 2, mapa_y = 3, mapa_w = 6, mapa_h = 4 where naziv = '40';
select pg_temp.expect_error($$update "public-logistika".sala set mapa_x = 1, mapa_y = null, mapa_w = 2, mapa_h = 2 where naziv = 'AMF4'$$, 'delimično ucrtana sala');
select pg_temp.expect_error($$update "public-logistika".sala set mapa_x = 45, mapa_y = 0, mapa_w = 6, mapa_h = 2 where naziv = 'AMF4'$$, 'sala izlazi iz mreže');
select pg_temp.expect_error($$update "public-logistika".sala set zgrada = 'treca' where naziv = 'AMF4'$$, 'nepoznata zgrada');

\echo 'SVI TESTOVI 003 PROŠLI'
