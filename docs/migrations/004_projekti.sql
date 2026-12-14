-- 004: Projekti (FON Hakaton, HZS, S2S), kao u HR panelu.
--
-- Po projektu: tim i uloge, članovi, aktivnosti, agenda, zalihe, kupovina,
-- i namena/period/napomena sale. Zajedničko: sale sa mapom i ključevi
-- (fizički su isti za sve projekte).
--
-- Sve izmene su u šemi "public-logistika"; van nje se ništa ne pravi, ne menja
-- i ne briše. Postojeći redovi (uloge) prelaze u projekat fon-hakaton. Brišu
-- se samo naši objekti koji se zamenjuju: stare funkcije bez projekta, okidač
-- iz 002, jedinstveni ključevi koji sada važe po projektu i kolone sale koje
-- prelaze u sala_projekat (podaci se prvo prepisuju).

-- ---------------------------------------------------------------------------
-- Projekti
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".projekat (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]{2,40}$'),
  naziv text NOT NULL CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 80),
  redosled integer NOT NULL DEFAULT 0
);
INSERT INTO "public-logistika".projekat (slug, naziv, redosled) VALUES
  ('fon-hakaton', 'FON Hakaton', 1),
  ('hzs', 'HZS', 2),
  ('s2s', 'S2S', 3);

-- ---------------------------------------------------------------------------
-- Kolona projekat. Postojeći redovi dobijaju fon-hakaton, novi moraju da je navedu.
-- ---------------------------------------------------------------------------

ALTER TABLE "public-logistika".uloga
  ADD COLUMN projekat text NOT NULL DEFAULT 'fon-hakaton' REFERENCES "public-logistika".projekat(slug);
ALTER TABLE "public-logistika".uloga ALTER COLUMN projekat DROP DEFAULT;
ALTER TABLE "public-logistika".uloga
  DROP CONSTRAINT uloga_pkey,
  ADD PRIMARY KEY (email, projekat);

ALTER TABLE "public-logistika".clan
  ADD COLUMN projekat text NOT NULL DEFAULT 'fon-hakaton' REFERENCES "public-logistika".projekat(slug);
ALTER TABLE "public-logistika".clan ALTER COLUMN projekat DROP DEFAULT;
DROP INDEX "public-logistika".clan_email_key;
CREATE UNIQUE INDEX clan_projekat_email_key ON "public-logistika".clan (projekat, email) WHERE email IS NOT NULL;

ALTER TABLE "public-logistika".aktivnost
  ADD COLUMN projekat text NOT NULL DEFAULT 'fon-hakaton' REFERENCES "public-logistika".projekat(slug);
ALTER TABLE "public-logistika".aktivnost ALTER COLUMN projekat DROP DEFAULT;
CREATE INDEX aktivnost_projekat_idx ON "public-logistika".aktivnost (projekat, rok);

ALTER TABLE "public-logistika".agenda_stavka
  ADD COLUMN projekat text NOT NULL DEFAULT 'fon-hakaton' REFERENCES "public-logistika".projekat(slug);
ALTER TABLE "public-logistika".agenda_stavka ALTER COLUMN projekat DROP DEFAULT;
CREATE INDEX agenda_stavka_projekat_idx ON "public-logistika".agenda_stavka (projekat, pocetak);

ALTER TABLE "public-logistika".proizvod
  ADD COLUMN projekat text NOT NULL DEFAULT 'fon-hakaton' REFERENCES "public-logistika".projekat(slug);
ALTER TABLE "public-logistika".proizvod ALTER COLUMN projekat DROP DEFAULT;
ALTER TABLE "public-logistika".proizvod
  DROP CONSTRAINT proizvod_naziv_key,
  ADD CONSTRAINT proizvod_projekat_naziv_key UNIQUE (projekat, naziv);

ALTER TABLE "public-logistika".lokacija
  ADD COLUMN projekat text NOT NULL DEFAULT 'fon-hakaton' REFERENCES "public-logistika".projekat(slug);
ALTER TABLE "public-logistika".lokacija ALTER COLUMN projekat DROP DEFAULT;
ALTER TABLE "public-logistika".lokacija
  DROP CONSTRAINT lokacija_naziv_key,
  ADD CONSTRAINT lokacija_projekat_naziv_key UNIQUE (projekat, naziv);

ALTER TABLE "public-logistika".kupovina
  ADD COLUMN projekat text NOT NULL DEFAULT 'fon-hakaton' REFERENCES "public-logistika".projekat(slug);
ALTER TABLE "public-logistika".kupovina ALTER COLUMN projekat DROP DEFAULT;

-- ---------------------------------------------------------------------------
-- Funkcije po projektu
-- ---------------------------------------------------------------------------

-- 'lead', 'member' ili null u datom projektu. Aplikacija: rpc("my_role", { p_projekat }).
CREATE FUNCTION "public-logistika".my_role(p_projekat text)
 RETURNS text
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select u.role from "public-logistika".uloga u
  where u.email = "public-logistika".my_email() and u.projekat = p_projekat;
$$;

-- Sve moje uloge: { "fon-hakaton": "lead", ... }, za početnu stranu.
CREATE FUNCTION "public-logistika".my_roles()
 RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select coalesce(jsonb_object_agg(u.projekat, u.role), '{}'::jsonb)
  from "public-logistika".uloga u
  where u.email = "public-logistika".my_email();
$$;

CREATE FUNCTION "public-logistika".can_work(p_projekat text)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select "public-logistika".is_super()
      or coalesce("public-logistika".my_role(p_projekat) in ('lead', 'member'), false);
$$;

CREATE FUNCTION "public-logistika".can_lead(p_projekat text)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select "public-logistika".is_super()
      or coalesce("public-logistika".my_role(p_projekat) = 'lead', false);
$$;

-- Zajedničke sale i ključevi: menja ko radi logistiku na bilo kom projektu.
CREATE FUNCTION "public-logistika".can_work_any()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select "public-logistika".is_super()
      or exists (select 1 from "public-logistika".uloga u
                 where u.email = "public-logistika".my_email());
$$;

REVOKE ALL ON FUNCTION "public-logistika".my_role(text) FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".my_roles() FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".can_work(text) FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".can_lead(text) FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".can_work_any() FROM public, anon;
GRANT EXECUTE ON FUNCTION "public-logistika".my_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".my_roles() TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".can_work(text) TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".can_lead(text) TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".can_work_any() TO authenticated;

-- ---------------------------------------------------------------------------
-- Sala je zajednička; namena, period i napomena su po projektu.
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".sala_projekat (
  sala_id uuid NOT NULL REFERENCES "public-logistika".sala(id) ON DELETE CASCADE,
  projekat text NOT NULL REFERENCES "public-logistika".projekat(slug),
  namena text CHECK (namena IS NULL OR char_length(namena) <= 200),
  koristi_se_od timestamptz,
  koristi_se_do timestamptz,
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sala_id, projekat),
  CHECK (koristi_se_do IS NULL OR koristi_se_od IS NULL OR koristi_se_do > koristi_se_od)
);

INSERT INTO "public-logistika".sala_projekat (sala_id, projekat, namena, koristi_se_od, koristi_se_do, napomena)
  SELECT s.id, 'fon-hakaton', s.namena, s.koristi_se_od, s.koristi_se_do, s.napomena
  FROM "public-logistika".sala s
  WHERE s.namena IS NOT NULL OR s.koristi_se_od IS NOT NULL OR s.koristi_se_do IS NOT NULL OR s.napomena IS NOT NULL;

ALTER TABLE "public-logistika".sala
  DROP COLUMN namena,
  DROP COLUMN koristi_se_od,
  DROP COLUMN koristi_se_do,
  DROP COLUMN napomena;

CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".sala_projekat
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();

-- ---------------------------------------------------------------------------
-- Aktivnost odobrava koordinator tog projekta (zamenjuje okidač iz 002).
-- ---------------------------------------------------------------------------

DROP TRIGGER odobrava_koordinator ON "public-logistika".aktivnost;
DROP FUNCTION "public-logistika".odobrava_koordinator();

CREATE FUNCTION "public-logistika".odobrava_koordinator()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  if current_user = 'authenticated'
     and (
       (tg_op = 'INSERT' and new.status = 'odobreno')
       or (tg_op = 'UPDATE' and new.status is distinct from old.status
           and 'odobreno' in (new.status, old.status))
     )
     and not "public-logistika".can_lead(new.projekat)
  then
    raise exception 'Samo koordinator logistike može da odobri aktivnost ili da vrati odobrenu'
      using errcode = '42501';
  end if;
  return new;
end $$;

CREATE TRIGGER odobrava_koordinator
  BEFORE INSERT OR UPDATE OF status ON "public-logistika".aktivnost
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".odobrava_koordinator();

-- ---------------------------------------------------------------------------
-- Prava
-- ---------------------------------------------------------------------------

GRANT SELECT ON "public-logistika".projekat TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".sala_projekat TO authenticated;
GRANT ALL ON "public-logistika".projekat TO service_role;
GRANT ALL ON "public-logistika".sala_projekat TO service_role;

ALTER TABLE "public-logistika".projekat ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".sala_projekat ENABLE ROW LEVEL SECURITY;

-- Projekte čitaju svi; menjaju se samo migracijom.
CREATE POLICY citanje ON "public-logistika".projekat
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));

-- Uloge: koordinator projekta dodaje i uklanja članove tog projekta (ne lidere, ne sebe).
ALTER POLICY dodavanje ON "public-logistika".uloga WITH CHECK (
  (SELECT "public-logistika".is_super())
  OR ("public-logistika".can_lead(projekat) AND role = 'member'
      AND email <> (SELECT "public-logistika".my_email())));
ALTER POLICY brisanje ON "public-logistika".uloga USING (
  (SELECT "public-logistika".is_super())
  OR ("public-logistika".can_lead(projekat) AND role = 'member'
      AND email <> (SELECT "public-logistika".my_email())));

-- Tabele sa kolonom projekat: menja tim tog projekta.
DO $$
declare
  t text;
begin
  foreach t in array array['clan', 'aktivnost', 'agenda_stavka', 'proizvod', 'lokacija', 'kupovina'] loop
    execute format(
      'ALTER POLICY dodavanje ON "public-logistika".%I
         WITH CHECK ("public-logistika".can_work(projekat))', t);
    execute format(
      'ALTER POLICY izmena ON "public-logistika".%I
         USING ("public-logistika".can_work(projekat))
         WITH CHECK ("public-logistika".can_work(projekat))', t);
    execute format(
      'ALTER POLICY brisanje ON "public-logistika".%I
         USING ("public-logistika".can_work(projekat))', t);
  end loop;
end $$;

CREATE POLICY citanje ON "public-logistika".sala_projekat
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY dodavanje ON "public-logistika".sala_projekat
  FOR INSERT TO authenticated WITH CHECK ("public-logistika".can_work(projekat));
CREATE POLICY izmena ON "public-logistika".sala_projekat
  FOR UPDATE TO authenticated
  USING ("public-logistika".can_work(projekat))
  WITH CHECK ("public-logistika".can_work(projekat));
CREATE POLICY brisanje ON "public-logistika".sala_projekat
  FOR DELETE TO authenticated USING ("public-logistika".can_work(projekat));

-- Zajedničke sale i ključevi.
DO $$
declare
  t text;
begin
  foreach t in array array['sala', 'kljuc'] loop
    execute format(
      'ALTER POLICY dodavanje ON "public-logistika".%I
         WITH CHECK ((SELECT "public-logistika".can_work_any()))', t);
    execute format(
      'ALTER POLICY izmena ON "public-logistika".%I
         USING ((SELECT "public-logistika".can_work_any()))
         WITH CHECK ((SELECT "public-logistika".can_work_any()))', t);
    execute format(
      'ALTER POLICY brisanje ON "public-logistika".%I
         USING ((SELECT "public-logistika".can_work_any()))', t);
  end loop;
end $$;

-- Vezne tabele: pravo nasleđuju od roditelja.
ALTER POLICY dodavanje ON "public-logistika".aktivnost_zaduzeni WITH CHECK (
  exists (select 1 from "public-logistika".aktivnost a
          join "public-logistika".clan c on c.id = clan_id and c.projekat = a.projekat
          where a.id = aktivnost_id and "public-logistika".can_work(a.projekat)));
ALTER POLICY izmena ON "public-logistika".aktivnost_zaduzeni
  USING (exists (select 1 from "public-logistika".aktivnost a
                 where a.id = aktivnost_id and "public-logistika".can_work(a.projekat)))
  WITH CHECK (exists (select 1 from "public-logistika".aktivnost a
                      join "public-logistika".clan c on c.id = clan_id and c.projekat = a.projekat
                      where a.id = aktivnost_id and "public-logistika".can_work(a.projekat)));
ALTER POLICY brisanje ON "public-logistika".aktivnost_zaduzeni USING (
  exists (select 1 from "public-logistika".aktivnost a
          where a.id = aktivnost_id and "public-logistika".can_work(a.projekat)));

DO $$
declare
  r record;
begin
  for r in select * from (values
    ('agenda_sala', 'agenda_stavka', 'stavka_id'),
    ('raspodela', 'proizvod', 'proizvod_id')
  ) v(t, parent, fk) loop
    execute format(
      'ALTER POLICY dodavanje ON "public-logistika".%I WITH CHECK (
         exists (select 1 from "public-logistika".%I p where p.id = %I and "public-logistika".can_work(p.projekat)))',
      r.t, r.parent, r.fk);
    execute format(
      'ALTER POLICY izmena ON "public-logistika".%I
         USING (exists (select 1 from "public-logistika".%I p where p.id = %I and "public-logistika".can_work(p.projekat)))
         WITH CHECK (exists (select 1 from "public-logistika".%I p where p.id = %I and "public-logistika".can_work(p.projekat)))',
      r.t, r.parent, r.fk, r.parent, r.fk);
    execute format(
      'ALTER POLICY brisanje ON "public-logistika".%I USING (
         exists (select 1 from "public-logistika".%I p where p.id = %I and "public-logistika".can_work(p.projekat)))',
      r.t, r.parent, r.fk);
  end loop;
end $$;

-- Stare funkcije bez projekta više niko ne koristi.
DROP FUNCTION "public-logistika".can_work();
DROP FUNCTION "public-logistika".can_lead();
DROP FUNCTION "public-logistika".my_role();
