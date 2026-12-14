-- 007: Faza 2, dani projekta: masterplan, smene, prijava pomoćne logistike,
-- oprema od članova i paketi od partnera. Sve po projektu.
--
-- Samo nove tabele, funkcije, okidači i politike u šemi "public-logistika".
-- Postojeće tabele i podaci se ne menjaju; van šeme se ništa ne dira.
--
-- Prava: čita svaki FONIS član, menja logistika projekta (can_work), osim:
-- - prijavu pomoćne logistike pravi svaki FONIS član za sebe, vidi je samo on
--   i logistika (mejl i telefon nisu javni), a status menja samo logistika;
-- - opremu koju donosi, član prijavljuje sam (svojim mejlom).

-- ---------------------------------------------------------------------------
-- Masterplan: koraci dana projekta
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".masterplan_korak (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projekat text NOT NULL REFERENCES "public-logistika".projekat(slug),
  pocetak timestamptz NOT NULL,
  kraj timestamptz,
  naziv text NOT NULL CHECK (char_length(btrim(naziv)) BETWEEN 1 AND 200),
  -- Ko radi: "Logistika", "Pomoćna logistika", "HR"... (slobodan tekst, kao u Excel-u).
  zaduzeni text CHECK (zaduzeni IS NULL OR char_length(zaduzeni) <= 200),
  -- Koliko ljudi treba; null = nije navedeno ("svi slobodni").
  broj_ljudi smallint CHECK (broj_ljudi IS NULL OR broj_ljudi BETWEEN 1 AND 200),
  -- Podzadaci, jedan po redu.
  podzadaci text CHECK (podzadaci IS NULL OR char_length(podzadaci) <= 4000),
  sala_id uuid REFERENCES "public-logistika".sala(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kraj IS NULL OR kraj > pocetak)
);
CREATE INDEX masterplan_korak_projekat_idx ON "public-logistika".masterplan_korak (projekat, pocetak);
CREATE INDEX masterplan_korak_sala_idx ON "public-logistika".masterplan_korak (sala_id);

-- ---------------------------------------------------------------------------
-- Smene
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".smena (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projekat text NOT NULL REFERENCES "public-logistika".projekat(slug),
  pocetak timestamptz NOT NULL,
  kraj timestamptz NOT NULL,
  sef_id uuid REFERENCES "public-logistika".clan(id) ON DELETE SET NULL,
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kraj > pocetak)
);
CREATE INDEX smena_projekat_idx ON "public-logistika".smena (projekat, pocetak);
CREATE INDEX smena_sef_idx ON "public-logistika".smena (sef_id);

CREATE TABLE "public-logistika".smena_clan (
  smena_id uuid NOT NULL REFERENCES "public-logistika".smena(id) ON DELETE CASCADE,
  clan_id uuid NOT NULL REFERENCES "public-logistika".clan(id) ON DELETE CASCADE,
  PRIMARY KEY (smena_id, clan_id)
);
CREATE INDEX smena_clan_clan_idx ON "public-logistika".smena_clan (clan_id);

-- ---------------------------------------------------------------------------
-- Prijava pomoćne logistike (umesto Google forme)
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".prijava (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projekat text NOT NULL REFERENCES "public-logistika".projekat(slug),
  email text NOT NULL
    CHECK (email = lower(btrim(email)) AND char_length(email) <= 254
           AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  ime text NOT NULL CHECK (char_length(btrim(ime)) BETWEEN 1 AND 120),
  telefon text CHECK (telefon IS NULL OR telefon ~ '^\+?[0-9 /-]{6,32}$'),
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  status text NOT NULL DEFAULT 'nova' CHECK (status IN ('nova', 'prihvacena', 'odbijena')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (projekat, email)
);

-- Smene u kojima prijavljeni može da radi.
CREATE TABLE "public-logistika".prijava_smena (
  prijava_id uuid NOT NULL REFERENCES "public-logistika".prijava(id) ON DELETE CASCADE,
  smena_id uuid NOT NULL REFERENCES "public-logistika".smena(id) ON DELETE CASCADE,
  PRIMARY KEY (prijava_id, smena_id)
);
CREATE INDEX prijava_smena_smena_idx ON "public-logistika".prijava_smena (smena_id);

-- ---------------------------------------------------------------------------
-- Oprema koju donose članovi (produžni, kuvala...)
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".oprema (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projekat text NOT NULL REFERENCES "public-logistika".projekat(slug),
  vrsta text NOT NULL CHECK (vrsta IN ('produzni', 'kuvalo', 'ostalo')),
  -- Oznaka na opremi da se zna čija je: "traka sa imenom", "crveni 5m"...
  oznaka text CHECK (oznaka IS NULL OR char_length(oznaka) <= 120),
  vlasnik text NOT NULL CHECK (char_length(btrim(vlasnik)) BETWEEN 1 AND 120),
  email text CHECK (email IS NULL OR (email = lower(btrim(email)) AND char_length(email) <= 254)),
  sala_id uuid REFERENCES "public-logistika".sala(id) ON DELETE SET NULL,
  doneto boolean NOT NULL DEFAULT false,
  vraceno boolean NOT NULL DEFAULT false,
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX oprema_projekat_idx ON "public-logistika".oprema (projekat);
CREATE INDEX oprema_sala_idx ON "public-logistika".oprema (sala_id);

-- ---------------------------------------------------------------------------
-- Paketi od partnera (sa CR-om)
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".paket (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  projekat text NOT NULL REFERENCES "public-logistika".projekat(slug),
  partner text NOT NULL CHECK (char_length(btrim(partner)) BETWEEN 1 AND 120),
  sadrzaj text NOT NULL CHECK (char_length(btrim(sadrzaj)) BETWEEN 1 AND 500),
  ocekuje_se date,
  prima_id uuid REFERENCES "public-logistika".clan(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'najavljen' CHECK (status IN ('najavljen', 'primljen')),
  primljen_at timestamptz,
  -- Ako paket puni zalihe: proizvod i koliko komada.
  proizvod_id uuid REFERENCES "public-logistika".proizvod(id) ON DELETE SET NULL,
  kolicina integer CHECK (kolicina IS NULL OR kolicina BETWEEN 1 AND 1000000),
  napomena text CHECK (napomena IS NULL OR char_length(napomena) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX paket_projekat_idx ON "public-logistika".paket (projekat, ocekuje_se);
CREATE INDEX paket_prima_idx ON "public-logistika".paket (prima_id);
CREATE INDEX paket_proizvod_idx ON "public-logistika".paket (proizvod_id);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".masterplan_korak
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".smena
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".prijava
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".oprema
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();
CREATE TRIGGER touch BEFORE UPDATE ON "public-logistika".paket
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".touch();

-- ---------------------------------------------------------------------------
-- Pomoćne provere za politike (sve iz ove šeme)
-- ---------------------------------------------------------------------------

-- Član logistike iz datog projekta (null = nije izabran, to je u redu).
CREATE FUNCTION "public-logistika".clan_u_projektu(p_clan uuid, p_projekat text)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select p_clan is null or exists (
    select 1 from "public-logistika".clan c where c.id = p_clan and c.projekat = p_projekat);
$$;

-- Prijava je od prijavljenog korisnika.
CREATE FUNCTION "public-logistika".moja_prijava(p_prijava uuid)
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select exists (
    select 1 from "public-logistika".prijava p
    where p.id = p_prijava and p.email = "public-logistika".my_email());
$$;

REVOKE ALL ON FUNCTION "public-logistika".clan_u_projektu(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION "public-logistika".moja_prijava(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION "public-logistika".clan_u_projektu(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION "public-logistika".moja_prijava(uuid) TO authenticated;

-- Status prijave (prihvaćena, odbijena) menja samo logistika projekta.
CREATE FUNCTION "public-logistika".prijava_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  if current_user = 'authenticated'
     and not "public-logistika".can_work(new.projekat)
     and ((tg_op = 'INSERT' and new.status <> 'nova')
          or (tg_op = 'UPDATE' and new.status is distinct from old.status))
  then
    raise exception 'Status prijave menja logistika' using errcode = '42501';
  end if;
  return new;
end $$;

CREATE TRIGGER prijava_status
  BEFORE INSERT OR UPDATE ON "public-logistika".prijava
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".prijava_status();

-- ---------------------------------------------------------------------------
-- Prava
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".masterplan_korak TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".smena TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".smena_clan TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".prijava TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".prijava_smena TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".oprema TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON "public-logistika".paket TO authenticated;
GRANT ALL ON "public-logistika".masterplan_korak TO service_role;
GRANT ALL ON "public-logistika".smena TO service_role;
GRANT ALL ON "public-logistika".smena_clan TO service_role;
GRANT ALL ON "public-logistika".prijava TO service_role;
GRANT ALL ON "public-logistika".prijava_smena TO service_role;
GRANT ALL ON "public-logistika".oprema TO service_role;
GRANT ALL ON "public-logistika".paket TO service_role;

ALTER TABLE "public-logistika".masterplan_korak ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".smena ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".smena_clan ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".prijava ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".prijava_smena ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".oprema ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public-logistika".paket ENABLE ROW LEVEL SECURITY;

-- Masterplan
CREATE POLICY citanje ON "public-logistika".masterplan_korak
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY dodavanje ON "public-logistika".masterplan_korak
  FOR INSERT TO authenticated WITH CHECK ("public-logistika".can_work(projekat));
CREATE POLICY izmena ON "public-logistika".masterplan_korak
  FOR UPDATE TO authenticated
  USING ("public-logistika".can_work(projekat))
  WITH CHECK ("public-logistika".can_work(projekat));
CREATE POLICY brisanje ON "public-logistika".masterplan_korak
  FOR DELETE TO authenticated USING ("public-logistika".can_work(projekat));

-- Smene: šef je član istog projekta.
CREATE POLICY citanje ON "public-logistika".smena
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY dodavanje ON "public-logistika".smena
  FOR INSERT TO authenticated WITH CHECK (
    "public-logistika".can_work(projekat) AND "public-logistika".clan_u_projektu(sef_id, projekat));
CREATE POLICY izmena ON "public-logistika".smena
  FOR UPDATE TO authenticated
  USING ("public-logistika".can_work(projekat))
  WITH CHECK ("public-logistika".can_work(projekat) AND "public-logistika".clan_u_projektu(sef_id, projekat));
CREATE POLICY brisanje ON "public-logistika".smena
  FOR DELETE TO authenticated USING ("public-logistika".can_work(projekat));

-- Članovi smene: iz istog projekta kao smena.
CREATE POLICY citanje ON "public-logistika".smena_clan
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY dodavanje ON "public-logistika".smena_clan
  FOR INSERT TO authenticated WITH CHECK (
    exists (select 1 from "public-logistika".smena s
            join "public-logistika".clan c on c.id = clan_id and c.projekat = s.projekat
            where s.id = smena_id and "public-logistika".can_work(s.projekat)));
CREATE POLICY brisanje ON "public-logistika".smena_clan
  FOR DELETE TO authenticated USING (
    exists (select 1 from "public-logistika".smena s
            where s.id = smena_id and "public-logistika".can_work(s.projekat)));

-- Prijave: svoja ili logistika projekta.
CREATE POLICY citanje ON "public-logistika".prijava
  FOR SELECT TO authenticated USING (
    email = (SELECT "public-logistika".my_email()) OR "public-logistika".can_work(projekat));
CREATE POLICY dodavanje ON "public-logistika".prijava
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT "public-logistika".can_read())
    AND (email = (SELECT "public-logistika".my_email()) OR "public-logistika".can_work(projekat)));
CREATE POLICY izmena ON "public-logistika".prijava
  FOR UPDATE TO authenticated
  USING (email = (SELECT "public-logistika".my_email()) OR "public-logistika".can_work(projekat))
  WITH CHECK (email = (SELECT "public-logistika".my_email()) OR "public-logistika".can_work(projekat));
CREATE POLICY brisanje ON "public-logistika".prijava
  FOR DELETE TO authenticated USING (
    (email = (SELECT "public-logistika".my_email()) AND status = 'nova')
    OR "public-logistika".can_work(projekat));

-- Smene u prijavi: smena iz projekta prijave; svoja prijava dok je nova, ili logistika.
CREATE POLICY citanje ON "public-logistika".prijava_smena
  FOR SELECT TO authenticated USING (
    "public-logistika".moja_prijava(prijava_id)
    OR exists (select 1 from "public-logistika".prijava p
               where p.id = prijava_id and "public-logistika".can_work(p.projekat)));
CREATE POLICY dodavanje ON "public-logistika".prijava_smena
  FOR INSERT TO authenticated WITH CHECK (
    exists (select 1 from "public-logistika".prijava p
            join "public-logistika".smena s on s.id = smena_id and s.projekat = p.projekat
            where p.id = prijava_id
              and ((p.email = "public-logistika".my_email() and p.status = 'nova')
                   or "public-logistika".can_work(p.projekat))));
CREATE POLICY brisanje ON "public-logistika".prijava_smena
  FOR DELETE TO authenticated USING (
    exists (select 1 from "public-logistika".prijava p
            where p.id = prijava_id
              and ((p.email = "public-logistika".my_email() and p.status = 'nova')
                   or "public-logistika".can_work(p.projekat))));

-- Oprema: svako za svoju opremu (svojim mejlom), logistika za svu.
CREATE POLICY citanje ON "public-logistika".oprema
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY dodavanje ON "public-logistika".oprema
  FOR INSERT TO authenticated WITH CHECK (
    "public-logistika".can_work(projekat)
    OR ((SELECT "public-logistika".can_read()) AND email = (SELECT "public-logistika".my_email())));
CREATE POLICY izmena ON "public-logistika".oprema
  FOR UPDATE TO authenticated
  USING ("public-logistika".can_work(projekat) OR email = (SELECT "public-logistika".my_email()))
  WITH CHECK ("public-logistika".can_work(projekat) OR email = (SELECT "public-logistika".my_email()));
CREATE POLICY brisanje ON "public-logistika".oprema
  FOR DELETE TO authenticated USING (
    "public-logistika".can_work(projekat) OR email = (SELECT "public-logistika".my_email()));

-- Paketi: logistika projekta; primalac i proizvod iz istog projekta.
CREATE POLICY citanje ON "public-logistika".paket
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY dodavanje ON "public-logistika".paket
  FOR INSERT TO authenticated WITH CHECK (
    "public-logistika".can_work(projekat)
    AND "public-logistika".clan_u_projektu(prima_id, projekat)
    AND (proizvod_id IS NULL OR exists (select 1 from "public-logistika".proizvod p
                                        where p.id = proizvod_id and p.projekat = paket.projekat)));
CREATE POLICY izmena ON "public-logistika".paket
  FOR UPDATE TO authenticated
  USING ("public-logistika".can_work(projekat))
  WITH CHECK (
    "public-logistika".can_work(projekat)
    AND "public-logistika".clan_u_projektu(prima_id, projekat)
    AND (proizvod_id IS NULL OR exists (select 1 from "public-logistika".proizvod p
                                        where p.id = proizvod_id and p.projekat = paket.projekat)));
CREATE POLICY brisanje ON "public-logistika".paket
  FOR DELETE TO authenticated USING ("public-logistika".can_work(projekat));
