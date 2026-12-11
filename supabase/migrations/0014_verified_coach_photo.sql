-- KFIT — la photo d'un coach affichée aux clients est toujours sa photo vérifiée (selfie Stripe Identity).
-- L'ancienne colonne coach_profiles.photo_path n'est plus modifiable depuis l'application.

create or replace function search_coaches(p_lat double precision, p_lng double precision, p_market text, p_specialty text default null)
returns table(coach_id uuid, display_name text, headline text, photo_path text, specialties text[], hourly_rate_cents integer,
              currency character, rating_avg numeric, rating_count integer, sessions_completed integer, distance_km numeric)
language sql stable security definer set search_path = public, extensions as $$
  with origin as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g),
       m as (select search_radius_km from markets where code = p_market and is_active)
  select c.user_id, c.display_name, c.headline, u.avatar_path, c.specialties,
         c.hourly_rate_cents, c.currency, c.rating_avg, c.rating_count, c.sessions_completed,
         round((min(st_distance(a.center, origin.g)) / 1000)::numeric, 1) as distance_km
    from coach_profiles c
    join users u on u.id = c.user_id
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
   group by c.user_id, u.avatar_path
   order by 11, c.user_id;
$$;

create or replace function guard_coach_photo() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.photo_path is distinct from old.photo_path and not is_trusted_context() then
    raise exception 'the coach photo is the verified identity photo';
  end if;
  return new;
end $$;
drop trigger if exists coach_profiles_photo on coach_profiles;
create trigger coach_profiles_photo before update of photo_path on coach_profiles
  for each row execute function guard_coach_photo();
