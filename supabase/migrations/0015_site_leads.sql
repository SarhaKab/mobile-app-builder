-- KFIT — demandes envoyées depuis les sites vitrines (kfitai.com : liste d'attente Canada ;
-- kfit.pro : coachs et salles de sport qui veulent devenir partenaires).
-- Le public peut seulement envoyer une demande (insertion contrôlée) ; seule l'équipe KFIT les lit.
create table if not exists site_leads (
  id         uuid primary key default gen_random_uuid(),
  site       text not null check (site in ('kfit-ca', 'kfit-pro')),
  role       text not null check (role in ('client', 'coach', 'gym')),
  name       text check (char_length(name) <= 120),
  email      text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  city       text check (char_length(city) <= 120),
  company    text check (char_length(company) <= 160),
  message    text check (char_length(message) <= 2000),
  lang       text not null default 'fr' check (lang in ('fr', 'en', 'es')),
  consent    boolean not null check (consent),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
alter table site_leads enable row level security;

drop policy if exists site_leads_public_insert on site_leads;
create policy site_leads_public_insert on site_leads for insert to anon, authenticated
  with check (consent and handled_at is null);
drop policy if exists site_leads_staff on site_leads;
create policy site_leads_staff on site_leads for all to authenticated
  using (is_staff()) with check (is_staff());

revoke all on site_leads from anon;
grant insert (site, role, name, email, city, company, message, lang, consent) on site_leads to anon, authenticated;
grant select, update, delete on site_leads to authenticated;

-- Une même adresse ne s'inscrit qu'une fois par site et par rôle.
create unique index if not exists site_leads_unique on site_leads (site, role, lower(email));
