-- 002: Aktivnost odobrava (i vraća iz odobrenog) samo koordinator logistike
-- ili super admin. Aplikacija to već proverava; ovo je isto pravilo u bazi,
-- za slučaj da neko zaobiđe aplikaciju (direktan API poziv).
-- Važi samo za prijavljene korisnike (rola authenticated); SQL editor i
-- service_role nisu ograničeni.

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
     and not "public-logistika".can_lead()
  then
    raise exception 'Samo koordinator logistike može da odobri aktivnost ili da vrati odobrenu'
      using errcode = '42501';
  end if;
  return new;
end $$;

CREATE TRIGGER odobrava_koordinator
  BEFORE INSERT OR UPDATE OF status ON "public-logistika".aktivnost
  FOR EACH ROW EXECUTE FUNCTION "public-logistika".odobrava_koordinator();
