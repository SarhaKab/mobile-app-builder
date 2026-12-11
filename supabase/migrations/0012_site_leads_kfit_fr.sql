-- Liste d'attente du site kfit.fr (France). Appliquée le 11/12/2026.
alter table public.site_leads drop constraint site_leads_site_check;
alter table public.site_leads add constraint site_leads_site_check check (site = any (array['kfit-ca','kfit-pro','kfit-fr']));
