-- =====================================================================
-- KFIT — sortie d'Emergent : l'ancien serveur FastAPI (hébergé par Emergent) n'est plus utilisé.
-- Coach IA et plan nutrition passent par des fonctions Supabase (ai-coach, ai-nutrition) ;
-- progrès, objectifs et tableau de bord lisent directement la base (RLS).
-- =====================================================================

-- Plafonds d'utilisation de l'IA, par utilisateur (protège contre les abus et les coûts).
create table ai_usage (
  user_id  uuid not null references users(id) on delete cascade,
  kind     text not null check (kind in ('coach', 'nutrition')),
  bucket   text not null,           -- 'm:YYYYMMDDHH24MI' (minute) ou 'd:YYYYMMDD' (jour)
  count    integer not null default 0,
  primary key (user_id, kind, bucket)
);
alter table ai_usage enable row level security;   -- aucune politique : accès par la fonction ci-dessous uniquement

-- Compte un appel et refuse au-delà du plafond. Appelée par les fonctions IA avec le jeton de l'utilisateur.
create or replace function consume_ai_quota(p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare
  per_minute int := case p_kind when 'coach' then 5 when 'nutrition' then 2 end;
  per_day    int := case p_kind when 'coach' then 50 when 'nutrition' then 5 end;
  n int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if per_minute is null then raise exception 'unknown quota kind'; end if;
  insert into ai_usage as u (user_id, kind, bucket, count)
  values (auth.uid(), p_kind, 'm:' || to_char(now(), 'YYYYMMDDHH24MI'), 1)
  on conflict (user_id, kind, bucket) do update set count = u.count + 1
  returning count into n;
  if n > per_minute then raise exception 'ai_quota_minute'; end if;
  insert into ai_usage as u (user_id, kind, bucket, count)
  values (auth.uid(), p_kind, 'd:' || to_char(now(), 'YYYYMMDD'), 1)
  on conflict (user_id, kind, bucket) do update set count = u.count + 1
  returning count into n;
  if n > per_day then raise exception 'ai_quota_day'; end if;
  -- ménage : compteurs de plus de deux jours
  delete from ai_usage where user_id = auth.uid() and kind = p_kind
     and bucket < 'd:' || to_char(now() - interval '2 days', 'YYYYMMDD') and bucket like 'd:%';
  delete from ai_usage where user_id = auth.uid() and kind = p_kind
     and bucket < 'm:' || to_char(now() - interval '10 minutes', 'YYYYMMDDHH24MI') and bucket like 'm:%';
end $$;

revoke execute on function consume_ai_quota(text) from public, anon;
grant execute on function consume_ai_quota(text) to authenticated, service_role;
