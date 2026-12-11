-- =====================================================================
-- KFIT — exigences de l'App Store et de Google Play (décembre 2026)
--
--  * CGU et politique de confidentialité acceptées à l'inscription (version enregistrée).
--  * Signalement d'un coach ou d'une vidéo, traité par l'équipe (contenu publié par des tiers).
--  * Blocage d'un coach par un client : il disparaît de ses recherches et ne reçoit plus ses demandes.
--  * Suppression du compte depuis l'application (Google Play, App Store 5.1.1(v), RGPD) :
--    données personnelles effacées, séances et paiements conservés sans lien avec la personne.
-- =====================================================================

-- ---------------------------------------------------------------- CGU
alter table users
  add column terms_version     text,
  add column terms_accepted_at timestamptz;

create or replace function handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_market text := new.raw_user_meta_data ->> 'market';
  v_terms  text := left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'terms_version', '')), ''), 40);
begin
  if v_market is not null and not exists (select 1 from markets where code = v_market and is_active) then
    v_market := null;
  end if;
  insert into users (id, full_name, lang, market_code, terms_version, terms_accepted_at)
  values (new.id,
          left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80),
          case when new.raw_user_meta_data ->> 'lang' in ('fr', 'en', 'es')
               then new.raw_user_meta_data ->> 'lang' else 'fr' end,
          v_market, v_terms, case when v_terms is not null then now() end)
  on conflict (id) do nothing;
  insert into client_profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke execute on function handle_new_auth_user() from authenticated, anon, public;
grant execute on function handle_new_auth_user() to supabase_auth_admin;

-- Acceptation d'une nouvelle version des CGU par un utilisateur déjà inscrit.
create or replace function accept_terms(p_version text) returns void
language sql security definer set search_path = public as $$
  update users set terms_version = left(btrim(p_version), 40), terms_accepted_at = now()
   where id = auth.uid() and nullif(btrim(p_version), '') is not null;
$$;
revoke execute on function accept_terms(text) from public, anon;
grant execute on function accept_terms(text) to authenticated;

-- ---------------------------------------------------------------- signalements
create table content_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references users(id) on delete set null,
  target_type text not null check (target_type in ('coach', 'video')),
  target_id   uuid not null,
  reason      text not null check (reason in ('inappropriate', 'dangerous', 'harassment', 'fraud', 'copyright', 'other')),
  details     text check (char_length(details) <= 2000),
  status      ticket_status not null default 'open',
  handled_by  uuid references users(id) on delete set null,
  resolution  text check (char_length(resolution) <= 2000),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index content_reports_status on content_reports (status, created_at);
alter table content_reports enable row level security;
create policy content_reports_insert on content_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and handled_by is null and resolution is null);
create policy content_reports_read on content_reports for select to authenticated using (reporter_id = auth.uid() or is_staff());
create policy content_reports_staff on content_reports for update to authenticated using (is_staff()) with check (is_staff());

create or replace function resolve_content_report(p_report uuid, p_status ticket_status, p_resolution text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'KFIT staff only'; end if;
  if p_status not in ('in_review', 'resolved', 'rejected') then raise exception 'unsupported decision'; end if;
  update content_reports
     set status = p_status, resolution = left(nullif(btrim(coalesce(p_resolution, '')), ''), 2000),
         handled_by = auth.uid(), resolved_at = case when p_status in ('resolved', 'rejected') then now() end
   where id = p_report;
end $$;
revoke execute on function resolve_content_report(uuid, ticket_status, text) from public, anon;
grant execute on function resolve_content_report(uuid, ticket_status, text) to authenticated;

-- ---------------------------------------------------------------- blocages
create table user_blocks (
  user_id    uuid not null references users(id) on delete cascade,
  blocked_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
alter table user_blocks enable row level security;
create policy user_blocks_own on user_blocks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Les coachs bloqués (dans un sens ou dans l'autre) n'apparaissent plus dans la recherche.
create or replace function search_coaches(p_lat double precision, p_lng double precision, p_market text, p_specialty text default null)
returns table (coach_id uuid, display_name text, headline text, photo_path text, specialties text[],
               hourly_rate_cents integer, currency character, rating_avg numeric, rating_count integer,
               sessions_completed integer, distance_km numeric)
language sql stable security definer set search_path = public, extensions as $$
  with origin as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g),
       m as (select search_radius_km from markets where code = p_market and is_active)
  select c.user_id, c.display_name, c.headline, c.photo_path, c.specialties,
         c.hourly_rate_cents, c.currency, c.rating_avg, c.rating_count, c.sessions_completed,
         round((min(st_distance(a.center, origin.g)) / 1000)::numeric, 1) as distance_km
    from coach_profiles c
    join coach_service_areas a on a.coach_id = c.user_id
    cross join origin cross join m
   where c.market_code = p_market
     and c.status = 'approved'
     and not c.is_paused
     and c.hourly_rate_cents is not null
     and st_dwithin(a.center, origin.g, m.search_radius_km * 1000)
     and st_dwithin(a.center, origin.g, a.radius_km * 1000)
     and (p_specialty is null or p_specialty = any (c.specialties))
     and not exists (select 1 from user_blocks ub
                      where (ub.user_id = auth.uid() and ub.blocked_id = c.user_id)
                         or (ub.user_id = c.user_id and ub.blocked_id = auth.uid()))
   group by c.user_id
   order by 11, c.user_id;
$$;

create or replace function create_mission_offers(p_request uuid, p_lat double precision, p_lng double precision)
returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare r service_requests; m markets; v_policy integer; v_count integer;
        v_origin extensions.geography; v_local timestamp; v_end timestamp;
begin
  select * into r from service_requests where id = p_request for update;
  if r.id is null or r.client_id <> auth.uid() then raise exception 'request not found'; end if;
  if r.status <> 'open' then raise exception 'request is not open'; end if;
  select * into m from markets where code = r.market_code;
  v_origin := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  update service_requests set location = v_origin where id = r.id;
  select max(version) into v_policy from algorithm_policies
   where published_at is not null and (market_code is null or market_code = r.market_code);
  v_local := r.starts_at at time zone m.timezone;
  v_end   := v_local + make_interval(mins => r.duration_minutes);

  insert into mission_offers (request_id, coach_id, policy_version, distance_km, expires_at)
  select r.id, c.user_id, v_policy,
         round((min(st_distance(a.center, v_origin)) / 1000)::numeric, 2),
         least(r.starts_at, now() + interval '24 hours')
    from coach_profiles c
    join coach_service_areas a on a.coach_id = c.user_id
   where c.market_code = r.market_code
     and c.status = 'approved' and not c.is_paused and c.hourly_rate_cents is not null
     and c.user_id <> r.client_id
     and (r.preferred_coach_id is null or c.user_id = r.preferred_coach_id)
     and (r.specialty is null or r.specialty = any (c.specialties))
     and st_dwithin(a.center, v_origin, m.search_radius_km * 1000)
     and st_dwithin(a.center, v_origin, a.radius_km * 1000)
     and v_end::date = v_local::date
     and not exists (select 1 from user_blocks ub
                      where (ub.user_id = r.client_id and ub.blocked_id = c.user_id)
                         or (ub.user_id = c.user_id and ub.blocked_id = r.client_id))
     and exists (select 1 from coach_availability av
                  where av.coach_id = c.user_id
                    and av.weekday = extract(dow from v_local)
                    and av.start_time <= v_local::time and av.end_time >= v_end::time)
     and not exists (select 1 from bookings b
                      where b.coach_id = c.user_id and b.status in ('confirmed', 'in_progress')
                        and tstzrange(b.starts_at, b.ends_at) &&
                            tstzrange(r.starts_at, r.starts_at + make_interval(mins => r.duration_minutes)))
   group by c.user_id
  on conflict (request_id, coach_id) do nothing;
  get diagnostics v_count = row_count;

  insert into notifications (user_id, kind, payload)
  select mo.coach_id, 'mission_offer', jsonb_build_object('request_id', r.id)
    from mission_offers mo where mo.request_id = r.id and mo.status = 'offered';
  return v_count;
end $$;

-- ---------------------------------------------------------------- suppression du compte
-- Appelée uniquement par la fonction serveur « delete-account » (clé service).
-- Refusée tant qu'une séance est à venir ou en cours (le client ou le coach doit d'abord l'annuler),
-- et pour les comptes de l'équipe KFIT. Renvoie les fichiers de justificatifs à effacer du stockage.
create or replace function anonymize_account(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_role user_role;
  v_files text[];
begin
  select role into v_role from users where id = p_user and deleted_at is null;
  if v_role is null then raise exception 'account_not_found'; end if;
  if v_role in ('admin', 'support') then raise exception 'staff_account'; end if;
  if exists (select 1 from bookings b where (b.client_id = p_user or b.coach_id = p_user)
               and b.status in ('confirmed', 'in_progress') and b.ends_at > now()) then
    raise exception 'active_booking';
  end if;

  -- Demandes et propositions en attente
  update service_requests set status = 'cancelled' where client_id = p_user and status = 'open';
  update mission_offers set status = 'withdrawn' where coach_id = p_user and status = 'offered';
  update payments set status = 'cancelled' where user_id = p_user and status = 'pending';

  -- Données personnelles du client
  delete from ai_messages where user_id = p_user;
  delete from ai_usage where user_id = p_user;
  delete from client_health_data where user_id = p_user;
  delete from nutrition_plans where user_id = p_user;
  delete from progress_entries where user_id = p_user;
  delete from workout_history where user_id = p_user;
  delete from favorites where user_id = p_user;
  delete from program_enrollments where user_id = p_user;
  delete from notifications where user_id = p_user;
  delete from consents where user_id = p_user;
  delete from user_blocks where user_id = p_user or blocked_id = p_user;
  delete from client_profiles where user_id = p_user;

  -- Données du coach : justificatifs effacés, vidéos retirées, profil anonymisé et retiré des recherches
  select coalesce(array_agg(storage_path), '{}') into v_files from coach_documents where coach_id = p_user;
  delete from coach_documents where coach_id = p_user;
  delete from coach_qualifications where coach_id = p_user;
  delete from coach_availability where coach_id = p_user;
  delete from coach_service_areas where coach_id = p_user;
  update videos set is_published = false where coach_id = p_user;
  update coach_profiles
     set display_name = '', headline = null, bio = null, photo_path = null, specialties = '{}',
         experience_summary = null, is_paused = true, status = 'suspended', status_reason = 'account_deleted'
   where user_id = p_user;

  update users set full_name = '', avatar_path = null, deleted_at = now() where id = p_user;
  return jsonb_build_object('role', v_role, 'document_files', to_jsonb(v_files));
end $$;
revoke all on function anonymize_account(uuid) from public, anon, authenticated;
grant execute on function anonymize_account(uuid) to service_role;
