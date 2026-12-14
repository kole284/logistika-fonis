# FONIS Logistika panel

Panel za logistiku FONIS projekata (FON Hakaton, HZS, S2S): aktivnosti i rokovi, agenda, sale, zalihe, masterplan, smene, pomoćna logistika, oprema i paketi.

Kao u HR panelu, početna strana nudi projekte, a svaki ima svoj deo (`/fon-hakaton`, `/hzs`, `/s2s`). Tim, uloge, aktivnosti, agenda i zalihe su po projektu. Logistika ne kupuje: tabela `kupovina` iz 001 postoji, ali je panel ne koristi. Sale sa mapom FON-a i ključevi su zajednički; namena, period i napomena sale su po projektu.

Stack i auth su preuzeti iz HR panela (`strahinjasokolovic1/hr-app`): Next.js 16, Tailwind 4 + shadcn, Supabase (isti FONIS projekat), Google prijava za `@fonis.rs`. Hosting je na Vercel-u.

## Pokretanje

```bash
cp .env.example .env.local   # iste vrednosti kao NEXT_PUBLIC_SUPABASE_*_S2S u hr-app
npm install
npm run dev
```

`npm run typecheck`, `npm test`, `npm run lint`.

## Baza: postojeći podaci se ne diraju

- Iz `public` šeme panel samo čita (`auth.getUser`, `public.my_access()`, `public.is_member()`).
- Sve tabele, funkcije i uloge logistike su u posebnoj šemi `public-logistika` (`docs/migrations/`). Migracije prave i menjaju samo objekte u toj šemi. Nema `UPDATE` ni `TRUNCATE`. `DELETE FROM` i `CREATE OR REPLACE FUNCTION` su dozvoljeni samo nad `"public-logistika"`. Nema ni stranih ključeva prema `public`. `DROP` je dozvoljen samo za naše funkcije, indekse, okidače, politike i kolone/ograničenja naših tabela, nikad za tabelu ili šemu.
- `npm test` (`src/lib/migrations.test.ts`) pada ako neka migracija cilja nešto van `public-logistika`.
- `tests/db/run.sh "<psql konekcija>"` pušta migracije na privremenu lokalnu Postgres bazu sa imitacijom Supabase-a, proverava RLS i pravila i potvrđuje da su `public` i `auth` šema posle migracija identične kao pre.
- Migracije se pokreću tek posle pregleda. Šema `public-logistika` se **dodaje** u Exposed schemas (Data API), a postojeće šeme ostaju na listi.
- Dok šema ne postoji, svi prijavljeni su `viewer`.
- Admin logistike (`"public-logistika".admin`, za sada Nikola Kostić) ima sva prava na svim projektima, kao super admin platforme, ali samo u ovom panelu. Admin se dodaje samo migracijom ili iz SQL editora.
- Koordinatora (`lead`) projekta dodaje admin logistike ili super admin platforme (`insert into "public-logistika".uloga (email, role, projekat)`). Posle toga koordinator sam dodaje članove svog projekta.
- Spratovi po zgradi, kao na tablama u holu. Nova zgrada: P2 (-2), P1 (-1), prizemlje (0), 1–4. sprat. Stara zgrada: nivo -1 (-1), prizemlje (0), nivo 1–3 (u bazi 11–13), 1–3. sprat.

## Primenjene migracije (Supabase projekat S2S)

| Migracija | Datum | Rezultat |
|---|---|---|
| `001_logistika_faza1.sql` | 14.12.2026. | šema `public-logistika`: 12 tabela, sve sa RLS, 48 politika, 9 funkcija; `public.member` netaknut (18 redova) |
| `002_odobrava_koordinator.sql` | 14.12.2026. | trigger na `aktivnost`: odobrava samo koordinator; provereno simulacijom (rollback) |
| `003_mapa_sala.sql` | 14.12.2026. | kolone zgrada, sprat, kapacitet i mapa_* na `sala`; provereno simulacijom (rollback): lead upisuje, mapa van mreže i pola mape odbijeni, viewer blokiran |
| `004_projekti.sql` | 14.12.2026. | projekti fon-hakaton, hzs, s2s; uloge Nikole i Matije prešle u fon-hakaton; 53 politike; provereno simulacijom (rollback): lead radi na svom projektu, HZS blokiran |
| `005_admin_i_sale.sql` | 14.12.2026. | admin logistike (Nikola), Nikolina uloga koordinatora obrisana; spratovi po zgradi; 33 sale sa tabli; provereno simulacijom (rollback): admin vodi sva tri projekta, 4. sprat stare zgrade odbijen, admin se ne dodaje iz aplikacije |
| `006_zalihe_raspodela.sql` | 14.12.2026. | raspodela samo na lokacije istog projekta (2 politike); provereno simulacijom (rollback): lokacija HZS-a i raspodela preko stanja odbijene |
| `007_faza2.sql` | 14.12.2026. | masterplan, smene, prijava pomoćne logistike, oprema, paketi (7 tabela, 3 funkcije, RLS); provereno simulacijom (rollback): član se prijavljuje i upisuje svoju opremu, a ne menja status, smene, pakete ni tuđu opremu; lead prihvata prijavu |
