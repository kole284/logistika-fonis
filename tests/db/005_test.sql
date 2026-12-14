-- Testovi za 005: admin logistike, spratovi po zgradi, sale sa tabli.
-- Baza je stanje posle 001–004 i njihovih testova.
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

-- Posle migracije: Nikola je admin i nema ulogu koordinatora.
do $$ begin
  if not exists (select 1 from "public-logistika".admin where email = 'nikola.kostic@fonis.rs') then
    raise exception 'nikola nije admin';
  end if;
  if exists (select 1 from "public-logistika".uloga where email = 'nikola.kostic@fonis.rs') then
    raise exception 'nikola je i dalje koordinator';
  end if;
end $$;

-- Sale sa tabli: 33, nijedna ucrtana, spratovi po zgradi.
do $$ begin
  if (select count(*) from "public-logistika".sala where naziv in (
        'Čitaonica 1', 'Čitaonica 2', 'Amfiteatar 1', 'Amfiteatar 5', 'Sala 06', 'Sala 19',
        'Sala 62', 'Sala za sastanke A', 'Sala za sastanke B', 'Biblioteka')) <> 10 then
    raise exception 'sale sa tabli';
  end if;
  if (select count(*) from "public-logistika".sala where naziv like 'Sala %' or naziv like 'Amfiteatar %'
        or naziv like 'Čitaonica %' or naziv in ('Biblioteka', 'Računski centar', 'Studentske organizacije')) <> 33 then
    raise exception 'broj sala sa tabli';
  end if;
  if (select zgrada || sprat from "public-logistika".sala where naziv = 'Čitaonica 1') <> 'stara12' then
    raise exception 'čitaonica 1';
  end if;
  if (select zgrada || sprat from "public-logistika".sala where naziv = 'Čitaonica 2') <> 'nova0' then
    raise exception 'čitaonica 2';
  end if;
  if exists (select 1 from "public-logistika".sala s join "public-logistika".sala_projekat sp on sp.sala_id = s.id
             where s.naziv like 'Sala %') then
    raise exception 'nove sale ne smeju imati namenu';
  end if;
end $$;

-- Spratovi po zgradi (kao koordinator FON Hakatona).
select pg_temp.as_user('00000000-0000-0000-0000-000000000002');
insert into "public-logistika".sala (naziv, zgrada, sprat) values ('T-P2', 'nova', -2), ('T-N3', 'stara', 13);
select pg_temp.expect_error($$insert into "public-logistika".sala (naziv, zgrada, sprat) values ('T-N5', 'nova', 5)$$, 'nova nema 5. sprat');
select pg_temp.expect_error($$insert into "public-logistika".sala (naziv, zgrada, sprat) values ('T-S4', 'stara', 4)$$, 'stara nema 4. sprat');
select pg_temp.expect_error($$insert into "public-logistika".sala (naziv, zgrada, sprat) values ('T-S-2', 'stara', -2)$$, 'stara nema P2');
select pg_temp.expect_error($$insert into "public-logistika".sala (naziv, zgrada, sprat) values ('T-N11', 'nova', 11)$$, 'nova nema nivo 1');
-- Koordinator ne menja tabelu admina.
select pg_temp.expect_error($$insert into "public-logistika".admin (email) values ('lead@fonis.rs')$$, 'lead ne dodaje admina');
do $$ begin
  if "public-logistika".is_admin() then raise exception 'lead je admin'; end if;
  if "public-logistika".can_lead('s2s') then raise exception 'lead vodi s2s'; end if;
end $$;
reset role;

-- Viewer (platforma hr, lead HZS-a iz 004) pre nego što postane admin.
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
do $$ begin
  if "public-logistika".is_admin() then raise exception 'viewer je admin'; end if;
  if "public-logistika".is_super() then raise exception 'viewer je super'; end if;
  if "public-logistika".can_work('fon-hakaton') then raise exception 'viewer radi na fon-hakaton'; end if;
end $$;
select pg_temp.expect_error($$insert into "public-logistika".uloga (email, role, projekat) values ('a@fonis.rs', 'lead', 'fon-hakaton')$$, 'pre admina nema dodavanja koordinatora');
reset role;

-- Admin logistike: sva prava na svim projektima, bez obzira na platformsku ulogu.
insert into "public-logistika".admin (email) values ('viewer@fonis.rs');
select pg_temp.as_user('00000000-0000-0000-0000-000000000004');
do $$ begin
  if not "public-logistika".is_admin() then raise exception 'admin nije admin'; end if;
  if not "public-logistika".is_super() then raise exception 'admin nije super'; end if;
  if not ("public-logistika".can_lead('fon-hakaton') and "public-logistika".can_lead('hzs')
          and "public-logistika".can_lead('s2s') and "public-logistika".can_work_any()) then
    raise exception 'admin nema sva prava';
  end if;
  if (select count(*) from "public-logistika".admin) <> 2 then raise exception 'admin ne čita tabelu admina'; end if;
end $$;
insert into "public-logistika".uloga (email, role, projekat) values ('koord@fonis.rs', 'lead', 'fon-hakaton');
insert into "public-logistika".uloga (email, role, projekat) values ('koord@fonis.rs', 'lead', 's2s');
insert into "public-logistika".aktivnost (naziv, projekat, status) values ('Admin S2S', 's2s', 'odobreno');
select pg_temp.expect_error($$insert into "public-logistika".admin (email) values ('drugi@fonis.rs')$$, 'ni admin ne dodaje admina iz aplikacije');
reset role;

-- Anon ne zove is_admin.
set role anon;
select pg_temp.expect_error($$select "public-logistika".is_admin()$$, 'anon is_admin');
reset role;

-- Čišćenje test podataka ove migracije.
delete from "public-logistika".admin where email = 'viewer@fonis.rs';
do $$ begin raise notice 'OK: 005 testovi prošli'; end $$;
