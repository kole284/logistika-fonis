-- Minimalna imitacija Supabase okruženja i postojećeg HR panela, SAMO za lokalni test.
-- Nikad se ne pokreće na pravoj bazi.
DO $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

-- public.member kao posle HR migracija 010–014 (samo kolone koje logistika čita).
CREATE TABLE public.member (
  email text PRIMARY KEY,
  user_id uuid UNIQUE,
  platform_role text NOT NULL DEFAULT 'viewer' CHECK (platform_role IN ('super', 'hr', 'viewer'))
);
CREATE FUNCTION public.is_member() RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  select exists (select 1 from public.member m where m.user_id = (select auth.uid()));
$$;
GRANT EXECUTE ON FUNCTION public.is_member() TO authenticated;

INSERT INTO public.member (email, user_id, platform_role) VALUES
  ('super@fonis.rs',  '00000000-0000-0000-0000-000000000001', 'super'),
  ('lead@fonis.rs',   '00000000-0000-0000-0000-000000000002', 'viewer'),
  ('clan@fonis.rs',   '00000000-0000-0000-0000-000000000003', 'viewer'),
  ('viewer@fonis.rs', '00000000-0000-0000-0000-000000000004', 'hr');
