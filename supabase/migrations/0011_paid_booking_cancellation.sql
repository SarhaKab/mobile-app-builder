-- Une séance déjà payée ne s'annule plus depuis l'application : l'équipe KFIT l'annule et rembourse
-- depuis Stripe (le remboursement automatique attend une politique d'annulation validée).
create or replace function cancel_booking(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if b.id is null or not (auth.uid() in (b.client_id, b.coach_id) or is_staff()) then
    raise exception 'booking not found';
  end if;
  if b.status <> 'confirmed' then raise exception 'booking cannot be cancelled in its current state'; end if;
  if not is_staff() and exists (select 1 from payments p where p.booking_id = b.id and p.status in ('authorized', 'captured')) then
    raise exception 'paid bookings are cancelled by KFIT support';
  end if;
  update bookings
     set status = case when auth.uid() = b.client_id then 'cancelled_by_client'
                       when auth.uid() = b.coach_id  then 'cancelled_by_coach'
                       else 'cancelled_by_admin' end::booking_status,
         cancel_reason = left(p_reason, 500), cancelled_at = now()
   where id = b.id;
  insert into notifications (user_id, kind, payload)
  select u, 'booking_cancelled', jsonb_build_object('booking_id', b.id)
    from unnest(array[b.client_id, b.coach_id]) u where u is distinct from auth.uid();
end $$;
