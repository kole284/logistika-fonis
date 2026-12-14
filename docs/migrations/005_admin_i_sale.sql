-- 005: Admin logistike, spratovi po zgradi i sale sa tabli na FON-u.
--
-- Sve izmene su u šemi "public-logistika"; van nje se ništa ne pravi, ne menja
-- i ne briše (public.member i platformske uloge HR panela ostaju kakve jesu).
--
-- 1) Admin logistike: sva prava na svim projektima (kao super admin platforme,
--    ali samo u ovom panelu). Prvi admin je Nikola Kostić, koji pravi panel;
--    njegova uloga koordinatora FON Hakatona se briše, koordinator je Matija.
-- 2) Spratovi po zgradi, sa tabli u holu:
--    nova:  P2 (-2), P1 (-1), prizemlje (0), 1–4. sprat
--    stara: nivo -1 (-1), prizemlje (0), nivo 1–3 (11–13), 1–3. sprat
-- 3) Sale i amfiteatri sa tabli (bez kabineta i službi). Nisu ucrtane na mapu.

-- ---------------------------------------------------------------------------
-- Admin logistike
-- ---------------------------------------------------------------------------

CREATE TABLE "public-logistika".admin (
  email text PRIMARY KEY
    CHECK (email = lower(btrim(email)) AND char_length(email) <= 254
           AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO "public-logistika".admin (email) VALUES ('nikola.kostic@fonis.rs');

GRANT SELECT ON "public-logistika".admin TO authenticated;
GRANT ALL ON "public-logistika".admin TO service_role;
ALTER TABLE "public-logistika".admin ENABLE ROW LEVEL SECURITY;
-- Čitaju svi članovi; menja se samo migracijom ili iz SQL editora.
CREATE POLICY citanje ON "public-logistika".admin
  FOR SELECT TO authenticated USING ((SELECT "public-logistika".can_read()));

-- Da li je prijavljeni admin logistike. Aplikacija: rpc("is_admin").
CREATE FUNCTION "public-logistika".is_admin()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select exists (select 1 from "public-logistika".admin a
                 where a.email = "public-logistika".my_email());
$$;
REVOKE ALL ON FUNCTION "public-logistika".is_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION "public-logistika".is_admin() TO authenticated;

-- is_super() (iz 001) sada važi i za admina logistike, pa sva pravila koja ga
-- koriste (uloge, can_work, can_lead, can_work_any) važe i za admina.
-- Iz public.member se i dalje samo čita.
CREATE OR REPLACE FUNCTION "public-logistika".is_super()
 RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select coalesce(
    (select m.platform_role = 'super' from public.member m where m.user_id = (select auth.uid())),
    false)
    or "public-logistika".is_admin();
$$;

-- Nikola je admin, ne koordinator FON Hakatona.
DELETE FROM "public-logistika".uloga
  WHERE email = 'nikola.kostic@fonis.rs' AND projekat = 'fon-hakaton';

-- ---------------------------------------------------------------------------
-- Spratovi po zgradi
-- ---------------------------------------------------------------------------

ALTER TABLE "public-logistika".sala
  DROP CONSTRAINT sala_sprat_check,
  ADD CONSTRAINT sala_sprat_check CHECK (
    (zgrada = 'nova' AND sprat BETWEEN -2 AND 4)
    OR (zgrada = 'stara' AND sprat IN (-1, 0, 1, 2, 3, 11, 12, 13)));

-- ---------------------------------------------------------------------------
-- Sale sa tabli (raspon „Sala 11–19“ je upisan kao sale 11, 12, … 19)
-- ---------------------------------------------------------------------------

INSERT INTO "public-logistika".sala (naziv, zgrada, sprat) VALUES
  -- Nova zgrada
  ('Čitaonica 2', 'nova', 0),
  ('Amfiteatar 4', 'nova', 1),
  ('Sala 40', 'nova', 1),
  ('Amfiteatar 5', 'nova', 2),
  ('Sala 50', 'nova', 2),
  ('Sala 60', 'nova', 3),
  ('Sala 61', 'nova', 3),
  ('Sala 62', 'nova', 3),
  ('Sala za sastanke B', 'nova', 4),
  -- Stara zgrada: nivo -1
  ('Amfiteatar 1', 'stara', -1),
  ('Sala 06', 'stara', -1),
  ('Sala 07', 'stara', -1),
  ('Sala 08', 'stara', -1),
  ('Sala 09', 'stara', -1),
  ('Računski centar', 'stara', -1),
  ('Studentske organizacije', 'stara', -1),
  -- Stara zgrada: prizemlje
  ('Sala 11', 'stara', 0),
  ('Sala 12', 'stara', 0),
  ('Sala 13', 'stara', 0),
  ('Sala 14', 'stara', 0),
  ('Sala 15', 'stara', 0),
  ('Sala 16', 'stara', 0),
  ('Sala 17', 'stara', 0),
  ('Sala 18', 'stara', 0),
  ('Sala 19', 'stara', 0),
  -- Stara zgrada: nivoi 1–3
  ('Amfiteatar 2', 'stara', 11),
  ('Amfiteatar 3', 'stara', 12),
  ('Čitaonica 1', 'stara', 12),
  ('Biblioteka', 'stara', 12),
  -- Stara zgrada: spratovi
  ('Sala 20', 'stara', 1),
  ('Sala 21', 'stara', 1),
  ('Sala 30', 'stara', 2),
  ('Sala za sastanke A', 'stara', 3);
