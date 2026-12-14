-- 003: Mapa sala. Svaka sala dobija zgradu, sprat, kapacitet i pravougaonik
-- na mreži sprata (logistika ga ucrtava u panelu). Menja se samo tabela
-- "public-logistika".sala (dodaju se kolone); ništa van šeme.

ALTER TABLE "public-logistika".sala
  ADD COLUMN zgrada text NOT NULL DEFAULT 'nova'
    CHECK (zgrada IN ('nova', 'stara')),
  ADD COLUMN sprat smallint NOT NULL DEFAULT 0
    CHECK (sprat BETWEEN -1 AND 6),
  ADD COLUMN kapacitet integer
    CHECK (kapacitet IS NULL OR kapacitet BETWEEN 1 AND 2000),
  -- Pravougaonik na mreži 48 × 30 polja; null = sala još nije ucrtana.
  ADD COLUMN mapa_x smallint CHECK (mapa_x IS NULL OR mapa_x BETWEEN 0 AND 47),
  ADD COLUMN mapa_y smallint CHECK (mapa_y IS NULL OR mapa_y BETWEEN 0 AND 29),
  ADD COLUMN mapa_w smallint CHECK (mapa_w IS NULL OR mapa_w BETWEEN 1 AND 48),
  ADD COLUMN mapa_h smallint CHECK (mapa_h IS NULL OR mapa_h BETWEEN 1 AND 30),
  ADD CONSTRAINT sala_mapa_cela CHECK (
    (mapa_x IS NULL AND mapa_y IS NULL AND mapa_w IS NULL AND mapa_h IS NULL)
    OR (mapa_x IS NOT NULL AND mapa_y IS NOT NULL AND mapa_w IS NOT NULL AND mapa_h IS NOT NULL
        AND mapa_x + mapa_w <= 48 AND mapa_y + mapa_h <= 30)
  );
