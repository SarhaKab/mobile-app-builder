-- =====================================================================
-- KFIT — décembre 2026 : France prioritaire, justificatifs renforcés, vidéos cadrées
--
--  * Marché national « France » (EUR, 20 € HT de l'heure au maximum), en plus de Tulum.
--  * Justificatifs obligatoires définis par marché (table market_required_documents) :
--    pièce d'identité, photo, CV, diplôme, assurance RC pro, attestation de premiers secours,
--    justificatif d'activité indépendante ; en France, carte professionnelle d'éducateur sportif.
--  * Vidéos des coachs : uniquement à partir du catalogue KFIT (video_templates) — titre imposé,
--    contenu attendu, matériel nécessaire ou non. L'équipe vérifie la conformité avant publication.
--  * Le pays détecté à l'inscription est enregistré dans le profil (modifiable).
-- La valeur 'pro_card' du type document_type est ajoutée par la migration 0009_a (étape séparée,
-- car PostgreSQL n'autorise pas l'utilisation d'une nouvelle valeur dans la transaction qui la crée).
-- =====================================================================

-- ---------------------------------------------------------------- marchés
alter table markets add column price_tax_label text check (price_tax_label in ('HT', 'TTC'));

insert into markets (code, name, country_code, currency, display_currencies, timezone,
                     search_radius_km, max_hourly_rate_cents, min_hourly_rate_cents, is_active, price_tax_label)
values ('fr', 'France', 'FR', 'EUR', '{EUR}', 'Europe/Paris', 10, 2000, null, true, 'HT')
on conflict (code) do nothing;

-- Le pays détecté à l'inscription (métadonnée « market ») est conservé s'il correspond à un marché actif.
create or replace function handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_market text := new.raw_user_meta_data ->> 'market';
begin
  if v_market is not null and not exists (select 1 from markets where code = v_market and is_active) then
    v_market := null;
  end if;
  insert into users (id, full_name, lang, market_code)
  values (new.id,
          left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80),
          case when new.raw_user_meta_data ->> 'lang' in ('fr', 'en', 'es')
               then new.raw_user_meta_data ->> 'lang' else 'fr' end,
          v_market)
  on conflict (id) do nothing;
  insert into client_profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke execute on function handle_new_auth_user() from authenticated, anon, public;
grant execute on function handle_new_auth_user() to supabase_auth_admin;

-- ---------------------------------------------------------------- justificatifs obligatoires par marché
create table market_required_documents (
  market_code text not null references markets(code) on delete cascade,
  type        document_type not null,
  primary key (market_code, type)
);
alter table market_required_documents enable row level security;
create policy required_docs_read on market_required_documents for select to authenticated using (true);
create policy required_docs_admin on market_required_documents for all to authenticated using (is_admin()) with check (is_admin());

insert into market_required_documents (market_code, type)
select m.code, t.type::document_type
  from markets m
  cross join unnest(array['identity', 'professional_photo', 'cv', 'diploma', 'liability_insurance',
                          'first_aid', 'independent_status_proof']) as t(type)
 where m.code in ('mx-tulum', 'fr')
union all
select 'fr', 'pro_card'::document_type
on conflict do nothing;

create or replace function coach_required_documents_for(p_market text) returns document_type[]
language plpgsql stable security definer set search_path = public as $$
begin
  return coalesce((select array_agg(type order by type) from market_required_documents where market_code = p_market), '{}');
end $$;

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
    ) m)
  end;
$$;

create or replace function review_coach(p_coach uuid, p_status coach_status, p_reason text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_reason text := nullif(btrim(coalesce(p_reason, '')), ''); v_market text;
begin
  if not is_staff() then raise exception 'KFIT staff only'; end if;
  if p_status not in ('approved', 'rejected', 'documents_missing', 'suspended') then
    raise exception 'unsupported decision';
  end if;
  select market_code into v_market from coach_profiles where user_id = p_coach;
  if v_market is null then raise exception 'coach not found'; end if;
  if p_status <> 'approved' and v_reason is null then
    raise exception 'a written reason is required';
  end if;
  if p_status = 'approved' then
    if cardinality(coach_missing_requirements(p_coach)) > 0 then
      raise exception 'coach file is incomplete';
    end if;
    if exists (select 1 from unnest(coach_required_documents_for(v_market)) t
                where not exists (select 1 from coach_documents d
                                   where d.coach_id = p_coach and d.type = t and d.state = 'approved')) then
      raise exception 'every required document must be approved first';
    end if;
  end if;
  update coach_profiles
     set status = p_status,
         status_reason = case when p_status = 'approved' then null else left(v_reason, 1000) end,
         verified_at = case when p_status = 'approved' then now() else verified_at end,
         verified_by = case when p_status = 'approved' then auth.uid() else verified_by end
   where user_id = p_coach;
  insert into notifications (user_id, kind, payload)
  values (p_coach, 'coach_status', jsonb_build_object('status', p_status, 'reason', v_reason));
end $$;

drop function if exists coach_required_documents();
revoke execute on function coach_required_documents_for(text) from public, anon;
grant execute on function coach_required_documents_for(text) to authenticated, service_role;

-- ---------------------------------------------------------------- catalogue des vidéos
create table video_templates (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique,
  goal                fitness_goal not null,          -- rubrique KFIT HOME
  level               fitness_level not null,
  title               jsonb not null,                 -- titre imposé {fr,en,es}
  content             jsonb not null,                 -- contenu attendu {fr:[…],en:[…],es:[…]}
  min_seconds         integer not null check (min_seconds > 0),
  max_seconds         integer not null check (max_seconds >= min_seconds),
  equipment_policy    text not null check (equipment_policy in ('none', 'optional', 'required')),
  suggested_equipment text[] not null default '{}',
  position            integer not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now()
);
alter table video_templates enable row level security;
create policy video_templates_read on video_templates for select to authenticated using (is_active or is_staff());
create policy video_templates_admin on video_templates for all to authenticated using (is_admin()) with check (is_admin());

alter table videos
  add column template_id uuid references video_templates(id) on delete set null,
  add column equipment   text[] not null default '{}'
    check (equipment <@ array['mat', 'dumbbells', 'kettlebell', 'resistance_band', 'bench', 'pullup_bar', 'jump_rope',
                              'step', 'fitball', 'medicine_ball', 'suspension_trainer', 'foam_roller', 'chair']::text[]);

create or replace function guard_video() returns trigger
language plpgsql set search_path = public as $$
declare tpl record;
begin
  if is_staff() or is_trusted_context() then return new; end if;

  if tg_op = 'UPDATE' then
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
  else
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
    new.rights_accepted_at := now(); new.reviewed_by := null; new.reviewed_at := null;
  end if;

  -- Toute vidéo de coach suit une fiche du catalogue : titre, rubrique et niveau imposés, matériel cohérent.
  select * into tpl from video_templates where id = new.template_id and is_active;
  if tpl.id is null then raise exception 'choose a video from the KFIT catalogue'; end if;
  new.title := tpl.title; new.goal := tpl.goal; new.level := tpl.level;
  if tpl.equipment_policy = 'none' and cardinality(new.equipment) > 0 then
    raise exception 'this video must be done without equipment';
  end if;
  if tpl.equipment_policy = 'required' and cardinality(new.equipment) = 0 then
    raise exception 'this video requires equipment';
  end if;

  new.review_status := 'submitted'; new.submitted_at := now(); new.review_note := null;
  return new;
end $$;
revoke execute on function guard_video() from authenticated, anon, public;

insert into video_templates (slug, goal, level, title, content, min_seconds, max_seconds, equipment_policy, suggested_equipment, position) values
  ('wl-hiit-bodyweight', 'weight_loss', 'intermediate', '{"fr": "HIIT brûle-graisses au poids du corps", "en": "Bodyweight fat-burning HIIT", "es": "HIIT quema grasa con peso corporal"}'::jsonb, '{"fr": ["4 à 6 exercices en intervalles (ex. 30 s d''effort / 30 s de repos)", "Rythme annoncé à voix haute pendant chaque intervalle"], "en": ["4 to 6 interval exercises (e.g. 30 s work / 30 s rest)", "Timing called out loud during each interval"], "es": ["4 a 6 ejercicios en intervalos (p. ej. 30 s de esfuerzo / 30 s de descanso)", "Ritmo indicado en voz alta en cada intervalo"]}'::jsonb, 900, 1500, 'none', '{}', 0),
  ('wl-low-impact-cardio', 'weight_loss', 'beginner', '{"fr": "Cardio doux sans sauts", "en": "Low-impact cardio (no jumping)", "es": "Cardio suave sin saltos"}'::jsonb, '{"fr": ["Enchaînements sans saut, adaptés aux articulations fragiles", "Intensité progressive puis retour au calme"], "en": ["Jump-free sequences, gentle on the joints", "Gradually rising intensity, then cool-down"], "es": ["Secuencias sin saltos, suaves para las articulaciones", "Intensidad progresiva y vuelta a la calma"]}'::jsonb, 1200, 1800, 'none', '{}', 1),
  ('wl-circuit-full-body', 'weight_loss', 'intermediate', '{"fr": "Circuit complet avec petit matériel", "en": "Full-body circuit with light equipment", "es": "Circuito completo con material ligero"}'::jsonb, '{"fr": ["3 à 4 tours d''un circuit de 5 à 8 exercices", "Alternative sans matériel montrée pour chaque exercice"], "en": ["3 to 4 rounds of a 5 to 8 exercise circuit", "No-equipment alternative shown for each exercise"], "es": ["3 a 4 vueltas de un circuito de 5 a 8 ejercicios", "Alternativa sin material para cada ejercicio"]}'::jsonb, 1500, 2400, 'optional', '{dumbbells,kettlebell,mat}', 2),
  ('mg-upper-body', 'muscle_gain', 'intermediate', '{"fr": "Haut du corps : pectoraux, dos et épaules", "en": "Upper body: chest, back and shoulders", "es": "Tren superior: pecho, espalda y hombros"}'::jsonb, '{"fr": ["Séries et répétitions annoncées pour chaque exercice", "Placement du dos et des épaules expliqué en détail"], "en": ["Sets and reps announced for each exercise", "Back and shoulder position explained in detail"], "es": ["Series y repeticiones indicadas para cada ejercicio", "Posición de espalda y hombros explicada en detalle"]}'::jsonb, 1800, 2700, 'required', '{dumbbells,bench,resistance_band}', 3),
  ('mg-lower-body', 'muscle_gain', 'intermediate', '{"fr": "Bas du corps : jambes et fessiers", "en": "Lower body: legs and glutes", "es": "Tren inferior: piernas y glúteos"}'::jsonb, '{"fr": ["Squats, fentes et extensions de hanches avec consignes de genoux", "Progression : version poids du corps puis chargée"], "en": ["Squats, lunges and hip extensions with knee cues", "Progression: bodyweight version, then loaded"], "es": ["Sentadillas, zancadas y extensiones de cadera con indicaciones de rodillas", "Progresión: peso corporal y luego con carga"]}'::jsonb, 1800, 2700, 'optional', '{dumbbells,kettlebell,resistance_band}', 4),
  ('mg-strength-advanced', 'muscle_gain', 'advanced', '{"fr": "Force avancée : tirage et poussée", "en": "Advanced strength: pull and push", "es": "Fuerza avanzada: tracción y empuje"}'::jsonb, '{"fr": ["Exercices polyarticulaires avec temps de repos indiqués", "Mise en garde claire sur les charges et l''exécution"], "en": ["Compound exercises with stated rest times", "Clear warning about loads and technique"], "es": ["Ejercicios multiarticulares con tiempos de descanso indicados", "Advertencia clara sobre cargas y técnica"]}'::jsonb, 2100, 3000, 'required', '{pullup_bar,dumbbells,kettlebell}', 5),
  ('st-core', 'strengthening', 'beginner', '{"fr": "Gainage et sangle abdominale", "en": "Core and abdominal strength", "es": "Core y abdominales"}'::jsonb, '{"fr": ["Planches, gainages latéraux et exercices de stabilité", "Respiration et position du bas du dos expliquées"], "en": ["Planks, side planks and stability work", "Breathing and lower-back position explained"], "es": ["Planchas, planchas laterales y estabilidad", "Respiración y posición lumbar explicadas"]}'::jsonb, 600, 1200, 'optional', '{mat}', 6),
  ('st-back-posture', 'strengthening', 'beginner', '{"fr": "Renforcement du dos et posture", "en": "Back strength and posture", "es": "Fortalecimiento de espalda y postura"}'::jsonb, '{"fr": ["Exercices pour le haut du dos et les muscles posturaux", "Conseils pour la posture au quotidien"], "en": ["Upper-back and postural muscle exercises", "Everyday posture tips"], "es": ["Ejercicios para la espalda alta y la musculatura postural", "Consejos de postura para el día a día"]}'::jsonb, 900, 1500, 'optional', '{resistance_band,mat}', 7),
  ('st-bands-full-body', 'strengthening', 'intermediate', '{"fr": "Renforcement global aux élastiques", "en": "Full-body resistance band workout", "es": "Fortalecimiento global con bandas"}'::jsonb, '{"fr": ["Choix de la résistance de l''élastique expliqué", "Ancrages sécurisés montrés avant chaque exercice"], "en": ["How to choose band resistance explained", "Safe anchoring shown before each exercise"], "es": ["Cómo elegir la resistencia de la banda", "Anclajes seguros mostrados antes de cada ejercicio"]}'::jsonb, 1200, 1800, 'required', '{resistance_band}', 8),
  ('ca-jump-rope', 'cardio', 'intermediate', '{"fr": "Cardio à la corde à sauter", "en": "Jump rope cardio", "es": "Cardio con comba"}'::jsonb, '{"fr": ["Technique de base puis variantes progressives", "Réglage de la longueur de corde et choix du sol"], "en": ["Basic technique, then progressive variations", "Rope length and surface advice"], "es": ["Técnica básica y variantes progresivas", "Ajuste de la cuerda y elección del suelo"]}'::jsonb, 900, 1500, 'required', '{jump_rope}', 9),
  ('ca-shadow-boxing', 'cardio', 'intermediate', '{"fr": "Cardio boxe (shadow boxing)", "en": "Shadow boxing cardio", "es": "Cardio boxeo (shadow boxing)"}'::jsonb, '{"fr": ["Garde, déplacements et enchaînements de coups dans le vide", "Rounds chronométrés avec récupération active"], "en": ["Guard, footwork and punch combinations in the air", "Timed rounds with active recovery"], "es": ["Guardia, desplazamientos y combinaciones al aire", "Asaltos cronometrados con recuperación activa"]}'::jsonb, 1200, 1800, 'none', '{}', 10),
  ('ca-run-intervals', 'cardio', 'intermediate', '{"fr": "Fractionné en course à pied", "en": "Running interval session", "es": "Series de carrera"}'::jsonb, '{"fr": ["Séance en extérieur : échauffement, fractions et récupérations", "Allure expliquée en sensations (essoufflement, parole)"], "en": ["Outdoor session: warm-up, intervals and recoveries", "Pace explained by feel (breathing, talk test)"], "es": ["Sesión al aire libre: calentamiento, series y recuperaciones", "Ritmo explicado por sensaciones (respiración, poder hablar)"]}'::jsonb, 1500, 2400, 'none', '{}', 11),
  ('mo-morning', 'mobility', 'beginner', '{"fr": "Réveil musculaire et mobilité du matin", "en": "Morning wake-up and mobility", "es": "Activación y movilidad matinal"}'::jsonb, '{"fr": ["Mouvements lents de la nuque aux chevilles", "Accessible à tous, sans matériel"], "en": ["Slow movements from neck to ankles", "Accessible to everyone, no equipment"], "es": ["Movimientos lentos del cuello a los tobillos", "Accesible para todos, sin material"]}'::jsonb, 600, 900, 'none', '{}', 12),
  ('mo-hips-lower-back', 'mobility', 'beginner', '{"fr": "Mobilité des hanches et du bas du dos", "en": "Hip and lower-back mobility", "es": "Movilidad de caderas y zona lumbar"}'::jsonb, '{"fr": ["Exercices d''ouverture des hanches et de mobilité du bassin", "Amplitude progressive, sans douleur"], "en": ["Hip-opening and pelvic mobility exercises", "Gradual range of motion, pain-free"], "es": ["Ejercicios de apertura de cadera y movilidad pélvica", "Amplitud progresiva, sin dolor"]}'::jsonb, 900, 1500, 'optional', '{mat,foam_roller}', 13),
  ('mo-recovery-stretch', 'mobility', 'beginner', '{"fr": "Étirements de récupération après séance", "en": "Post-workout recovery stretches", "es": "Estiramientos de recuperación"}'::jsonb, '{"fr": ["Étirements tenus 20 à 30 secondes par groupe musculaire", "Respiration calme guidée"], "en": ["Stretches held 20 to 30 seconds per muscle group", "Guided calm breathing"], "es": ["Estiramientos de 20 a 30 segundos por grupo muscular", "Respiración tranquila guiada"]}'::jsonb, 600, 1200, 'optional', '{mat,foam_roller}', 14),
  ('fr-restart', 'fitness_recovery', 'beginner', '{"fr": "Reprise du sport en douceur", "en": "Gentle return to exercise", "es": "Vuelta al deporte suave"}'::jsonb, '{"fr": ["Exercices simples pour reprendre confiance", "Conseils pour doser l''effort et progresser semaine après semaine"], "en": ["Simple exercises to rebuild confidence", "Tips to pace effort and progress week by week"], "es": ["Ejercicios sencillos para recuperar confianza", "Consejos para dosificar el esfuerzo y progresar"]}'::jsonb, 900, 1500, 'none', '{}', 15),
  ('fr-chair', 'fitness_recovery', 'beginner', '{"fr": "Remise en forme sur chaise (seniors)", "en": "Chair-based fitness (seniors)", "es": "Puesta en forma en silla (mayores)"}'::jsonb, '{"fr": ["Exercices assis et debout avec appui sur la chaise", "Équilibre et prévention des chutes"], "en": ["Seated and standing exercises with chair support", "Balance and fall prevention"], "es": ["Ejercicios sentado y de pie con apoyo en la silla", "Equilibrio y prevención de caídas"]}'::jsonb, 900, 1500, 'required', '{chair}', 16),
  ('fr-active-walk', 'fitness_recovery', 'beginner', '{"fr": "Marche active et respiration", "en": "Active walking and breathing", "es": "Marcha activa y respiración"}'::jsonb, '{"fr": ["Marche à allure modérée avec variations de rythme", "Exercices de respiration en fin de séance"], "en": ["Moderate-pace walk with rhythm changes", "Breathing exercises at the end"], "es": ["Marcha a ritmo moderado con cambios de ritmo", "Ejercicios de respiración al final"]}'::jsonb, 1200, 1800, 'none', '{}', 17)
on conflict (slug) do nothing;

-- Les vidéos de coach sont limitées à 20 minutes et 300 Mo (stockage « videos ») : les fiches suivent la même limite.
update video_templates set min_seconds = least(min_seconds, 900), max_seconds = 1200 where max_seconds > 1200;
