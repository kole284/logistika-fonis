# FONIS Logistika panel

Panel za logistiku FON Hakatona: aktivnosti i rokovi, agenda, sale, zalihe, masterplan, smene, pomoćna logistika, oprema i paketi.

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
- Sve tabele, funkcije i uloge logistike su u posebnoj šemi `public-logistika` (`docs/migrations/`). Migracije prave i menjaju samo objekte u toj šemi. Nema `UPDATE`, `DELETE`, `DROP`, `TRUNCATE` ni `CREATE OR REPLACE`, a nema ni stranih ključeva prema `public`.
- `npm test` (`src/lib/migrations.test.ts`) pada ako neka migracija cilja nešto van `public-logistika`.
- `tests/db/run.sh "<psql konekcija>"` pušta migracije na privremenu lokalnu Postgres bazu sa imitacijom Supabase-a, proverava RLS i pravila i potvrđuje da su `public` i `auth` šema posle migracija identične kao pre.
- Migracije se pokreću tek posle pregleda. Šema `public-logistika` se **dodaje** u Exposed schemas (Data API), a postojeće šeme ostaju na listi.
- Dok šema ne postoji, svi prijavljeni su `viewer`.
- Posle prve migracije prvog koordinatora logistike (`lead`) dodaje super admin platforme. Posle toga koordinator sam dodaje članove.

## Primenjene migracije (Supabase projekat S2S)

| Migracija | Datum | Rezultat |
|---|---|---|
| `001_logistika_faza1.sql` | 14.12.2026. | šema `public-logistika`: 12 tabela, sve sa RLS, 48 politika, 9 funkcija; `public.member` netaknut (18 redova) |
| `002_odobrava_koordinator.sql` | 14.12.2026. | trigger na `aktivnost`: odobrava samo koordinator; provereno simulacijom (rollback) |
| `003_mapa_sala.sql` | 14.12.2026. | kolone zgrada, sprat, kapacitet i mapa_* na `sala`; provereno simulacijom (rollback): lead upisuje, mapa van mreže i pola mape odbijeni, viewer blokiran |
