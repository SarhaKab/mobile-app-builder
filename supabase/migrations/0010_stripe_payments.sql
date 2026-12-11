-- =====================================================================
-- KFIT — paiement des séances avec Stripe Connect (compte plateforme : FlexBridge)
--
--  * Chaque coach indépendant ouvre son propre compte Stripe (Express) : il reçoit l'argent de ses séances
--    directement, la séance est vendue « pour son compte » (on_behalf_of).
--  * Aucune commission KFIT tant que le drapeau booking_commission est coupé ET qu'aucune validation
--    juridique n'est enregistrée (platform_fees.legal_validation_ref).
--  * Les écritures (comptes coach, paiements) ne viennent que des fonctions serveur (clé service) :
--    aucun utilisateur ne peut marquer une séance « payée » lui-même.
-- =====================================================================

create table coach_payment_accounts (
  coach_id          uuid primary key references coach_profiles(user_id) on delete cascade,
  provider          text not null default 'stripe',
  account_id        text not null unique,
  livemode          boolean not null,
  details_submitted boolean not null default false,
  charges_enabled   boolean not null default false,
  payouts_enabled   boolean not null default false,
  requirements_due  text[] not null default '{}',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
alter table coach_payment_accounts enable row level security;
create policy coach_payment_accounts_read on coach_payment_accounts for select to authenticated
  using (coach_id = auth.uid() or is_staff());

-- Événements Stripe déjà traités (un webhook peut arriver plusieurs fois).
create table payment_events (
  id          text primary key,
  type        text not null,
  livemode    boolean not null,
  received_at timestamptz not null default now()
);
alter table payment_events enable row level security;

alter table payments
  add column checkout_id           text unique,
  add column application_fee_cents integer not null default 0 check (application_fee_cents >= 0),
  add column livemode              boolean,
  add column paid_at               timestamptz;
create unique index payments_provider_payment on payments (provider_payment_id) where provider_payment_id is not null;
-- Une séance ne peut être payée qu'une fois.
create unique index payments_booking_paid on payments (booking_id) where status in ('authorized', 'captured');

-- Drapeau actif pour un marché (la ligne du marché l'emporte sur la ligne générale).
create or replace function feature_enabled(p_key text, p_market text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select enabled from feature_flags where key = p_key and market_code = p_market),
    (select enabled from feature_flags where key = p_key and market_code is null),
    false);
$$;

-- Commission KFIT applicable (en points de base) : 0 tant qu'elle n'est pas activée ET validée juridiquement.
create or replace function booking_fee_bps(p_market text) returns integer
language sql stable security definer set search_path = public as $$
  select case when not feature_enabled('booking_commission', p_market) then 0 else coalesce((
    select rate_bps from platform_fees
     where market_code = p_market and kind = 'booking_commission' and is_active
       and nullif(btrim(coalesce(legal_validation_ref, '')), '') is not null
     order by created_at desc limit 1), 0) end;
$$;

-- État de paiement des séances de l'appelant (client, coach ou équipe) : paid, refunded, pending ou unpaid.
create or replace function booking_payment_states(p_bookings uuid[])
returns table (booking_id uuid, state text)
language sql stable security definer set search_path = public as $$
  select b.id,
         case
           when exists (select 1 from payments p where p.booking_id = b.id and p.status = 'captured') then 'paid'
           when exists (select 1 from payments p where p.booking_id = b.id and p.status in ('refunded', 'partially_refunded')) then 'refunded'
           when exists (select 1 from payments p where p.booking_id = b.id and p.status = 'pending') then 'pending'
           else 'unpaid'
         end
    from bookings b
   where b.id = any (p_bookings)
     and (b.client_id = auth.uid() or b.coach_id = auth.uid() or is_staff());
$$;

revoke execute on function feature_enabled(text, text) from public, anon;
revoke execute on function booking_fee_bps(text) from public, anon;
revoke execute on function booking_payment_states(uuid[]) from public, anon;
grant execute on function feature_enabled(text, text) to authenticated, service_role;
grant execute on function booking_fee_bps(text) to authenticated, service_role;
grant execute on function booking_payment_states(uuid[]) to authenticated, service_role;

-- Paiement en ligne ouvert en France (phase de test : les fonctions refusent toute clé Stripe réelle
-- tant que le secret STRIPE_ALLOW_LIVE n'est pas mis à « true »).
insert into feature_flags (key, market_code, enabled, description)
values ('online_payments', 'fr', true, 'Paiement des séances par Stripe (FlexBridge) — mode test')
on conflict do nothing;
