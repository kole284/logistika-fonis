-- 008: Google forme po projektu, kao u HR panelu.
--
-- U bazi je samo spisak: koja Google forma pripada kom projektu i čija je
-- (vlasnik_email, sa njegovog naloga se čita). Naslov, pitanja i odgovori se
-- čitaju uživo iz Google-a (Edge funkcija `logistika-forms`). HR-ova tabela
-- public.form i funkcija `forms` se ne diraju.
--
-- Prava: spisak čita svaki FONIS član; formu pravi logistika projekta
-- (can_work), upis ide samo kroz Edge funkciju (service_role); sa spiska
-- skida onaj ko ju je napravio ili koordinator projekta. Forma u Google-u ostaje.
--
-- Samo nova tabela i politike u šemi "public-logistika"; van nje se ništa ne dira.

CREATE TABLE "public-logistika".forma (
  google_form_id text PRIMARY KEY CHECK (google_form_id ~ '^[A-Za-z0-9_-]{10,200}$'),
  projekat text NOT NULL REFERENCES "public-logistika".projekat(slug),
  vlasnik_email text NOT NULL
    CHECK (vlasnik_email = lower(btrim(vlasnik_email)) AND char_length(vlasnik_email) <= 254
           AND vlasnik_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- auth.uid() onoga ko ju je napravio (bez FK, da se auth šema ne vezuje).
  napravio uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX forma_projekat_idx ON "public-logistika".forma (projekat, created_at DESC);

GRANT SELECT, DELETE ON "public-logistika".forma TO authenticated;
GRANT ALL ON "public-logistika".forma TO service_role;
ALTER TABLE "public-logistika".forma ENABLE ROW LEVEL SECURITY;

CREATE POLICY citanje ON "public-logistika".forma
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));
CREATE POLICY brisanje ON "public-logistika".forma
  FOR DELETE TO authenticated USING (
    (napravio = (SELECT auth.uid()) AND "public-logistika".can_work(projekat))
    OR "public-logistika".can_lead(projekat));
