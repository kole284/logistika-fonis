-- 001: Logistika panel, faza 1 (uloge, članovi, aktivnosti, sale, agenda, zalihe)
--
-- Sve se pravi u NOVOJ šemi "public-logistika". Van nje se ništa ne pravi,
-- ne menja i ne briše: iz `public` se samo ČITA (public.member, public.is_member()).
-- Nema stranih ključeva prema `public`, da brisanje člana u HR panelu radi kao i do sada.
--
-- Posle pokretanja: Project Settings → Data API → Exposed schemas → DODATI
-- "public-logistika" (postojeće šeme ostaju na listi).

CREATE SCHEMA "public-logistika";

REVOKE ALL ON SCHEMA "public-logistika" FROM public, anon;
GRANT USAGE ON SCHEMA "public-logistika" TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Uloge u logistici (lead = koordinator, member = član)
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".uloga (
  email text PRIMARY KEY
    CHECK (email = lower(btrim(email)) AND char_length(email) <= 254
           AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text NOT NULL CHECK (role IN ('lead', 'member')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Email prijavljenog korisnika iz public.member (samo čitanje); null ako nije član.
CREATE FUNCTION "public-logistika".my_email()
 RETURNS text
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select m.email from public.member m where m.user_id = (select auth.uid());
$$;

-- Super admin platforme (public.member.platform_role, samo čitanje).
CREATE FUNCTION "public-logistika".is_super()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select coalesce(
    (select m.platform_role = 'super' from public.member m where m.user_id = (select auth.uid())),
    false);
$$;

-- 'lead', 'member' ili null. Aplikacija ovo zove kao rpc("my_role").
CREATE FUNCTION "public-logistika".my_role()
 RETURNS text
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select u.role from "public-logistika".uloga u
  where u.email = "public-logistika".my_email();
$$;

CREATE FUNCTION "public-logistika".can_work()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select "public-logistika".is_super()
      or coalesce("public-logistika".my_role() in ('lead', 'member'), false);
$$;

CREATE FUNCTION "public-logistika".can_lead()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select "public-logistika".is_super()
      or coalesce("public-logistika".my_role() = 'lead', false);
$$;

-- Čitanje: svaki član FONIS platforme (postojeća public.is_member(), samo poziv).
CREATE FUNCTION "public-logistika".can_read()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select public.is_member();
$$;

REVOKE ALL ON FUNCTION "public-logistika".my_email() FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".is_super() FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".my_role() FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".can_work() FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".can_lead() FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".can_read() FROM public, anon;
GRANT EXECUTE ON FUNCTION "public-logistika".my_email() TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".is_super() TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".can_work() TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".can_lead() TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".can_read() TO authenticated;

-- updated_at na svakoj izmeni.
CREATE FUNCTION "public-logistika".touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Članovi tima logistike (uključujući pomoćnu logistiku)
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".clan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ime text NOT NULL CHECK (char_length(btrim(ime)) BETWEEN 1 AND 120),
  email text CHECK (email IS NULL OR (email = lower(btrim(email)) AND char_length(email) <= 254)),
  telefon text CHECK (telefon IS NULL OR char_length(telefon) <= 32),
  slika_url text CHECK (slika_url IS NULL OR char_length(slika_url) <= 2048),
  pomocna boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX clan_email_key ON "public-logistika".clan (email) WHERE email IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Aktivnosti (Deadline / Tabela aktivnosti)
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".aktivnost (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv text NOT NULL CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 200),
  opis text CHECK (opis IS NULL OR char_length(opis) <= 5000),
  rok date,
  status text NOT NULL DEFAULT 'ceka_se'
    CHECK (status IN ('ceka_se', 'dodeljeno', 'poslato_na_proveru', 'odobreno')),
  -- "SVI" iz tabele: zadužen je ceo tim, pored pojedinačno zaduženih.
  ceo_tim boolean NOT NULL DEFAULT false,
  -- Timovi sa kojima se radi: hr, cr, pr, it, dizajn, community...
  saradnja text[] NOT NULL DEFAULT '{}',
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  redosled integer NOT NULL DEFAULT 0,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX aktivnost_rok_idx ON "public-logistika".aktivnost (rok);

CREATE TABLE "public-logistika".aktivnost_zaduzeni (
  aktivnost_id uuid NOT NULL REFERENCES "public-logistika".aktivnost(id) ON DELETE CASCADE,
  clan_id uuid NOT NULL REFERENCES "public-logistika".clan(id) ON DELETE CASCADE,
  PRIMARY KEY (aktivnost_id, clan_id)
);
CREATE INDEX aktivnost_zaduzeni_clan_idx ON "public-logistika".aktivnost_zaduzeni (clan_id);

-- ---------------------------------------------------------------------------
-- Sale i ključevi
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".sala (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv text NOT NULL UNIQUE CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 80),
  namena text CHECK (namena IS NULL OR char_length(namena) <= 200),
  koristi_se_od timestamptz,
  koristi_se_do timestamptz,
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (koristi_se_do IS NULL OR koristi_se_od IS NULL OR koristi_se_do > koristi_se_od)
);

-- Ko trenutno drži ključ; nema reda = ključ je na portirnici.
CREATE TABLE "public-logistika".kljuc (
  sala_id uuid PRIMARY KEY REFERENCES "public-logistika".sala(id) ON DELETE CASCADE,
  clan_id uuid REFERENCES "public-logistika".clan(id) ON DELETE SET NULL,
  preuzet_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Agenda
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".agenda_stavka (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv text NOT NULL CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 200),
  pocetak timestamptz NOT NULL,
  kraj timestamptz,
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kraj IS NULL OR kraj > pocetak)
);
CREATE INDEX agenda_stavka_pocetak_idx ON "public-logistika".agenda_stavka (pocetak);

CREATE TABLE "public-logistika".agenda_sala (
  stavka_id uuid NOT NULL REFERENCES "public-logistika".agenda_stavka(id) ON DELETE CASCADE,
  sala_id uuid NOT NULL REFERENCES "public-logistika".sala(id) ON DELETE CASCADE,
  PRIMARY KEY (stavka_id, sala_id)
);
CREATE INDEX agenda_sala_sala_idx ON "public-logistika".agenda_sala (sala_id);

-- ---------------------------------------------------------------------------
-- Zalihe
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".proizvod (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv text NOT NULL UNIQUE CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 120),
  -- Koliko komada ima u pakovanju (24 za sokove), za unos "4×24 + 55".
  pakovanje integer NOT NULL DEFAULT 1 CHECK (pakovanje >= 1),
  stanje integer NOT NULL DEFAULT 0 CHECK (stanje >= 0),
  idealno integer NOT NULL DEFAULT 0 CHECK (idealno >= 0),
  poruciti integer GENERATED ALWAYS AS (greatest(idealno - stanje, 0)) STORED,
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Gde se zalihe nose: AMF 4, pomoćna prostorija 1, sala 17...
CREATE TABLE "public-logistika".lokacija (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv text NOT NULL UNIQUE CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 80),
  sala_id uuid REFERENCES "public-logistika".sala(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE "public-logistika".raspodela (
  proizvod_id uuid NOT NULL REFERENCES "public-logistika".proizvod(id) ON DELETE CASCADE,
  lokacija_id uuid NOT NULL REFERENCES "public-logistika".lokacija(id) ON DELETE CASCADE,
  kolicina integer NOT NULL CHECK (kolicina > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (proizvod_id, lokacija_id)
);
CREATE INDEX raspodela_lokacija_idx ON "public-logistika".raspodela (lokacija_id);

-- Raspodela jednog proizvoda ne sme da pređe njegovo stanje.
CREATE FUNCTION "public-logistika".raspodela_u_okviru_stanja()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare
  v_stanje integer;
  v_ukupno integer;
begin
  select p.stanje into v_stanje from "public-logistika".proizvod p
  where p.id = new.proizvod_id for update;

  select coalesce(sum(r.kolicina), 0) into v_ukupno
  from "public-logistika".raspodela r
  where r.proizvod_id = new.proizvod_id
    and r.lokacija_id <> new.lokacija_id;

  if v_ukupno + new.kolicina > v_stanje then
    raise exception 'Raspodela (%) prelazi stanje (%)', v_ukupno + new.kolicina, v_stanje
      using errcode = '23514';
  end if;
  return new;
end $$;

CREATE TRIGGER raspodela_u_okviru_stanja
  BEFORE INSERT OR UPDATE ON "public-logistika".raspodela
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".raspodela_u_okviru_stanja();

-- Stanje ne sme da padne ispod već raspoređenog.
CREATE FUNCTION "public-logistika".stanje_pokriva_raspodelu()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare
  v_ukupno integer;
begin
  select coalesce(sum(r.kolicina), 0) into v_ukupno
  from "public-logistika".raspodela r where r.proizvod_id = new.id;

  if new.stanje < v_ukupno then
    raise exception 'Stanje (%) je manje od raspoređenog (%)', new.stanje, v_ukupno
      using errcode = '23514';
  end if;
  return new;
end $$;

CREATE TRIGGER stanje_pokriva_raspodelu
  BEFORE UPDATE OF stanje ON "public-logistika".proizvod
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".stanje_pokriva_raspodelu();

CREATE TABLE "public-logistika".kupovina (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv text NOT NULL CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 200),
  proizvod_id uuid REFERENCES "public-logistika".proizvod(id) ON DELETE SET NULL,
  kolicina integer NOT NULL DEFAULT 1 CHECK (kolicina > 0),
  cena_rsd numeric(12, 2) CHECK (cena_rsd IS NULL OR cena_rsd >= 0),
  status text NOT NULL DEFAULT 'predlog'
    CHECK (status IN ('predlog', 'poslato_na_proveru', 'odobreno', 'kupljeno')),
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- updated_at okidači
-- ---------------------------------------------------------------------------

CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".clan
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".aktivnost
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".sala
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".kljuc
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".agenda_stavka
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".proizvod
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".raspodela
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".kupovina
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();

-- ---------------------------------------------------------------------------
-- Prava: čita svaki FONIS član, menja logistika (lead, member) i super admin
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public-logistika" TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA "public-logistika" TO service_role;

ALTER TABLE "public-logistika".uloga ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".clan ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".aktivnost ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".aktivnost_zaduzeni ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".sala ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".kljuc ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".agenda_stavka ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".agenda_sala ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".proizvod ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".lokacija ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".raspodela ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".kupovina ENABLE ROW LEVEL SECURITY;

-- Uloge: lead dodaje i uklanja članove (ne lidere, ne sebe); super sve.
CREATE POLICY citanje ON "public-logistika".uloga
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY dodavanje ON "public-logistika".uloga
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT "public-logistika".is_super())
    OR ((SELECT "public-logistika".can_lead()) AND role = 'member'
        AND email <> (SELECT "public-logistika".my_email())));
CREATE POLICY izmena ON "public-logistika".uloga
  FOR UPDATE TO authenticated
  USING ((SELECT "public-logistika".is_super()))
  WITH CHECK ((SELECT "public-logistika".is_super()));
CREATE POLICY brisanje ON "public-logistika".uloga
  FOR DELETE TO authenticated USING (
    (SELECT "public-logistika".is_super())
    OR ((SELECT "public-logistika".can_lead()) AND role = 'member'
        AND email <> (SELECT "public-logistika".my_email())));

-- Ostale tabele: isto pravilo za sve.
DO $$
declare
  t text;
begin
  foreach t in array array[
    'clan', 'aktivnost', 'aktivnost_zaduzeni', 'sala', 'kljuc', 'agenda_stavka',
    'agenda_sala', 'proizvod', 'lokacija', 'raspodela', 'kupovina'
  ] loop
    execute format(
      'CREATE POLICY citanje ON "public-logistika".%I FOR SELECT TO authenticated
         USING ((SELECT "public-logistika".can_read()))', t);
    execute format(
      'CREATE POLICY dodavanje ON "public-logistika".%I FOR INSERT TO authenticated
         WITH CHECK ((SELECT "public-logistika".can_work()))', t);
    execute format(
      'CREATE POLICY izmena ON "public-logistika".%I FOR UPDATE TO authenticated
         USING ((SELECT "public-logistika".can_work()))
         WITH CHECK ((SELECT "public-logistika".can_work()))', t);
    execute format(
      'CREATE POLICY brisanje ON "public-logistika".%I FOR DELETE TO authenticated
         USING ((SELECT "public-logistika".can_work()))', t);
  end loop;
end $$;
