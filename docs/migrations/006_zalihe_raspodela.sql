-- 006: Raspodela zaliha samo u okviru projekta (tabele postoje od 001,
-- projekat od 004): lokacija mora biti iz istog projekta kao proizvod.
-- Menjaju se samo dve politike u šemi "public-logistika"; ništa van nje.

-- ---------------------------------------------------------------------------
-- Raspodela: proizvod i lokacija iz istog projekta
-- ---------------------------------------------------------------------------

ALTER POLICY dodavanje ON "public-logistika".raspodela WITH CHECK (
  exists (select 1 from "public-logistika".proizvod p
          join "public-logistika".lokacija l on l.id = lokacija_id and l.projekat = p.projekat
          where p.id = proizvod_id and "public-logistika".can_work(p.projekat)));
ALTER POLICY izmena ON "public-logistika".raspodela
  USING (exists (select 1 from "public-logistika".proizvod p
                 where p.id = proizvod_id and "public-logistika".can_work(p.projekat)))
  WITH CHECK (exists (select 1 from "public-logistika".proizvod p
                      join "public-logistika".lokacija l on l.id = lokacija_id and l.projekat = p.projekat
                      where p.id = proizvod_id and "public-logistika".can_work(p.projekat)));
