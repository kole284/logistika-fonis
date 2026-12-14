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
- Sve tabele, funkcije i uloge logistike su u posebnoj šemi `public-logistika` (`docs/migrations/`). Migracije sadrže samo `CREATE` unutar te šeme. Nema `ALTER`, `UPDATE`, `DELETE`, `DROP` ni `CREATE OR REPLACE` nad objektima van nje.
- Migracije se pokreću tek posle pregleda. Šema `public-logistika` se **dodaje** u Exposed schemas (Data API), a postojeće šeme ostaju na listi.
- Dok šema ne postoji, svi prijavljeni su `viewer`.
