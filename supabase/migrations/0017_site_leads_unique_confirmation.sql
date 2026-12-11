-- Une même adresse ne s'inscrit qu'une fois par site et par profil ; trace de l'e-mail de confirmation. Appliquée le 11/12/2026.
create unique index if not exists site_leads_unique_email on public.site_leads (lower(email), site, role);
alter table public.site_leads add column if not exists confirmation_sent_at timestamptz;
