-- KFIT — vérification d'identité (Stripe Identity) et photo de profil obligatoire.
--
-- Principe : la photo de profil est le selfie pris en direct pendant la vérification Stripe Identity,
-- que Stripe a comparé à la pièce d'identité (document authentique + même visage). Elle correspond
-- donc forcément à l'identité fournie ; personne ne peut la remplacer par une autre photo.
--  - coach  : vérification obligatoire avant de soumettre son dossier (exigence « identity ») ;
--  - client : vérification obligatoire avant sa première demande de séance.
-- Seuls les serveurs KFIT (webhook Stripe) écrivent le résultat ; l'application ne peut que le lire.

-- ------------------------------------------------------------------ suivi des vérifications
create table if not exists identity_verifications (
  user_id      uuid primary key references users(id) on delete cascade,
  session_id   text not null unique,
  status       text not null default 'requires_input'
               check (status in ('requires_input', 'processing', 'verified', 'canceled')),
  last_error   text,
  livemode     boolean not null default false,
  consented_at timestamptz not null default now(),
  verified_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table identity_verifications enable row level security;
drop policy if exists identity_read_own on identity_verifications;
create policy identity_read_own on identity_verifications for select
  using (user_id = auth.uid() or is_staff());
revoke insert, update, delete on identity_verifications from anon, authenticated;

alter table users add column if not exists identity_verified_at timestamptz;

-- La photo et la date de vérification ne sont modifiables que par les serveurs KFIT.
create or replace function guard_users() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.id <> old.id then raise exception 'id is immutable'; end if;
  if new.role is distinct from old.role and not (is_admin() or is_trusted_context()) then
    raise exception 'role change not allowed';
  end if;
  if (new.avatar_path, new.identity_verified_at) is distinct from (old.avatar_path, old.identity_verified_at)
     and not is_trusted_context() then
    raise exception 'profile photo and identity are set by the identity verification only';
  end if;
  return new;
end $$;

create or replace function is_identity_verified(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from users where id = p_user and identity_verified_at is not null and avatar_path is not null);
$$;
revoke all on function is_identity_verified(uuid) from public, anon;
grant execute on function is_identity_verified(uuid) to authenticated, service_role;

-- ------------------------------------------------------------------ photos de profil
-- Ancien envoi libre d'une photo dans le dossier public : supprimé (la photo doit venir de la vérification).
drop policy if exists avatar_upload on storage.objects;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Lecture : la personne elle-même, l'équipe KFIT, les personnes qui partagent une séance avec elle,
-- et tout utilisateur connecté pour les coachs validés (visibles dans la recherche).
-- Aucune écriture depuis l'application : seul le serveur (service_role) dépose les photos.
drop policy if exists profile_photos_read on storage.objects;
create policy profile_photos_read on storage.objects for select to authenticated using (
  bucket_id = 'profile-photos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or is_staff()
    or shares_booking_with(((storage.foldername(name))[1])::uuid)
    or exists (select 1 from coach_profiles c
                where c.user_id::text = (storage.foldername(name))[1] and c.status = 'approved')
  )
);

/** Photos de profil à afficher : coachs validés, ou personnes avec qui l'on partage une séance. */
create or replace function profile_photos(p_users uuid[])
returns table (user_id uuid, avatar_path text)
language sql stable security definer set search_path = public as $$
  select u.id, u.avatar_path from users u
   where u.id = any (p_users) and u.avatar_path is not null and u.deleted_at is null
     and (u.id = auth.uid() or is_staff() or shares_booking_with(u.id)
          or exists (select 1 from coach_profiles c where c.user_id = u.id and c.status = 'approved'));
$$;
revoke all on function profile_photos(uuid[]) from public, anon;
grant execute on function profile_photos(uuid[]) to authenticated;

-- ------------------------------------------------------------------ coach : exigence « identity »
create or replace function coach_missing_requirements(p_coach uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select case when auth.uid() = p_coach or is_staff() then (
    select coalesce(array_agg(x order by x), '{}') from (
      select 'doc_' || t::text as x
        from unnest(coach_required_documents_for((select market_code from coach_profiles where user_id = p_coach))) t
       where not exists (select 1 from coach_documents d
                          where d.coach_id = p_coach and d.type = t and d.state <> 'rejected')
      union all select 'display_name' from coach_profiles where user_id = p_coach and btrim(display_name) = ''
      union all select 'bio' from coach_profiles where user_id = p_coach and char_length(btrim(coalesce(bio, ''))) < 40
      union all select 'specialties' from coach_profiles where user_id = p_coach and cardinality(specialties) = 0
      union all select 'hourly_rate' from coach_profiles where user_id = p_coach and hourly_rate_cents is null
      union all select 'service_area' where not exists (select 1 from coach_service_areas where coach_id = p_coach and center is not null)
      union all select 'availability' where not exists (select 1 from coach_availability where coach_id = p_coach)
      union all select 'identity' where not is_identity_verified(p_coach)
    ) m)
  end;
$$;

-- ------------------------------------------------------------------ client : avant toute demande de séance
create or replace function guard_service_request_identity() returns trigger
language plpgsql set search_path = public as $$
begin
  if not is_trusted_context() and not is_identity_verified(new.client_id) then
    raise exception 'identity_verification_required';
  end if;
  return new;
end $$;
drop trigger if exists service_requests_identity on service_requests;
create trigger service_requests_identity before insert on service_requests
  for each row execute function guard_service_request_identity();

-- ------------------------------------------------------------------ suppression de compte
-- Le suivi de vérification est effacé ; la photo est retirée du stockage par la fonction delete-account.
create or replace function clear_identity_on_anonymize() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from identity_verifications where user_id = new.id;
    new.identity_verified_at := null;
  end if;
  return new;
end $$;
drop trigger if exists users_clear_identity on users;
create trigger users_clear_identity before update of deleted_at on users
  for each row execute function clear_identity_on_anonymize();
