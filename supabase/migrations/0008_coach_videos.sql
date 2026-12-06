-- =====================================================================
-- KFIT HOME — vidéos proposées par les coachs partenaires
--
--  * Seul un coach validé par KFIT peut proposer une vidéo, depuis son espace coach.
--  * Le fichier va dans « videos/coach-submissions/<coach>/ » : invisible des clients
--    tant que la vidéo n'est pas validée par l'équipe KFIT.
--  * Le coach certifie ses droits sur la vidéo (version du texte enregistrée).
--  * Validation ou refus motivé par l'équipe ; le coach est notifié.
-- =====================================================================

create type video_review as enum ('submitted', 'approved', 'rejected');

alter table videos
  add column review_status      video_review,          -- null : vidéo gérée par l'administration
  add column review_note        text check (char_length(review_note) <= 1000),
  add column submitted_at       timestamptz,
  add column reviewed_by        uuid references users(id),
  add column reviewed_at        timestamptz,
  add column rights_version     text,
  add column rights_accepted_at timestamptz,
  add column content_language   text check (content_language in ('fr', 'en', 'es'));
create index videos_coach on videos (coach_id, created_at desc) where coach_id is not null;
create index videos_review on videos (review_status, submitted_at) where review_status is not null;

create or replace function is_approved_coach() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from coach_profiles where user_id = auth.uid() and status = 'approved');
$$;

-- Ce qu'un coach peut faire sur ses propres vidéos ; l'équipe passe par review_video().
create or replace function guard_video() returns trigger
language plpgsql set search_path = public as $$
begin
  if is_staff() or is_trusted_context() then return new; end if;
  if tg_op = 'INSERT' then
    if not is_approved_coach() or new.coach_id is distinct from auth.uid() then
      raise exception 'only verified coaches can submit videos';
    end if;
    if new.storage_path is null or new.storage_path not like 'coach-submissions/' || auth.uid()::text || '/%' then
      raise exception 'invalid video file';
    end if;
    if coalesce(btrim(new.rights_version), '') = '' then
      raise exception 'rights certification required';
    end if;
    new.is_published := false; new.is_premium := false; new.program_id := null; new.position := 0;
    new.review_status := 'submitted'; new.submitted_at := now(); new.rights_accepted_at := now();
    new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
    return new;
  end if;
  -- UPDATE : le coach corrige le titre, la description, le niveau ou l'objectif d'une vidéo non validée.
  if old.coach_id is distinct from auth.uid() or old.review_status not in ('submitted', 'rejected') then
    raise exception 'video can no longer be edited';
  end if;
  if (new.coach_id, new.storage_path, new.is_published, new.is_premium, new.program_id, new.position,
      new.rights_version, new.rights_accepted_at, new.reviewed_by, new.reviewed_at)
     is distinct from
     (old.coach_id, old.storage_path, old.is_published, old.is_premium, old.program_id, old.position,
      old.rights_version, old.rights_accepted_at, old.reviewed_by, old.reviewed_at) then
    raise exception 'protected video fields cannot be modified';
  end if;
  new.review_status := 'submitted'; new.submitted_at := now(); new.review_note := null;
  return new;
end $$;
create trigger videos_guard before insert or update on videos for each row execute function guard_video();

create policy videos_coach_read on videos for select to authenticated using (coach_id = auth.uid());
create policy videos_coach_insert on videos for insert to authenticated with check (coach_id = auth.uid());
create policy videos_coach_update on videos for update to authenticated
  using (coach_id = auth.uid() and not is_published) with check (coach_id = auth.uid());
create policy videos_coach_delete on videos for delete to authenticated
  using (coach_id = auth.uid() and not is_published);

-- Décision de l'équipe KFIT sur une vidéo proposée par un coach.
create or replace function review_video(p_video uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v videos; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not is_staff() then raise exception 'KFIT staff only'; end if;
  select * into v from videos where id = p_video for update;
  if v.id is null or v.review_status is null then raise exception 'video not found'; end if;
  if not p_approve and v_note is null then raise exception 'a written reason is required'; end if;
  update videos
     set review_status = case when p_approve then 'approved' else 'rejected' end::video_review,
         is_published = p_approve, review_note = left(v_note, 1000),
         reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_video;
  if v.coach_id is not null then
    insert into notifications (user_id, kind, payload)
    values (v.coach_id, 'video_review', jsonb_build_object('video_id', v.id, 'approved', p_approve, 'note', v_note));
  end if;
end $$;

revoke execute on function guard_video() from authenticated, anon, public;
revoke execute on function review_video(uuid, boolean, text), is_approved_coach() from public, anon;
grant execute on function review_video(uuid, boolean, text), is_approved_coach() to authenticated, service_role;

create trigger audit_videos_review after update of review_status, is_published on videos
  for each row execute function audit_row('id');

-- ---------------------------------------------------------------- stockage
-- Lecture : vidéos administrées (hors brouillons) ; vidéos de coach uniquement une fois validées,
-- sauf pour le coach lui-même et l'équipe KFIT.
drop policy if exists videos_read on storage.objects;
create policy videos_read on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (
    public.is_admin()
    or (name not like 'drafts/%' and name not like 'coach-submissions/%')
    or (name like 'coach-submissions/%' and (
          (storage.foldername(name))[2] = auth.uid()::text
          or public.is_staff()
          or exists (select 1 from public.videos v where v.storage_path = name and v.is_published)))));

create policy coach_video_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'videos'
    and (storage.foldername(name))[1] = 'coach-submissions'
    and (storage.foldername(name))[2] = auth.uid()::text
    and lower(storage.extension(name)) in ('mp4', 'mov', 'm4v')
    and public.is_approved_coach());

create policy coach_video_remove on storage.objects for delete to authenticated
  using (bucket_id = 'videos'
    and (storage.foldername(name))[1] = 'coach-submissions'
    and (storage.foldername(name))[2] = auth.uid()::text
    and not exists (select 1 from public.videos v where v.storage_path = name and v.is_published));

-- 300 Mo par fichier (la limite globale du projet, réglée dans le tableau de bord Supabase, doit être au moins égale).
update storage.buckets set file_size_limit = 314572800 where id = 'videos';
