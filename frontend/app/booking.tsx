import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { cancelRequest, CoachBooking, listCoachBookings, listOpenRequests, PendingRequest } from "@/src/booking-data";
import { Booking, cancelBooking, formatDateTime, listMyBookings } from "@/src/client-data";
import { formatMoney } from "@/src/coach";
import { Button, ErrorText, SectionTitle, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { checkoutUrl, onlinePaymentsEnabled, openStripePage, payErrorKey, PaymentState, paymentStates } from "@/src/payments";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Mes séances — réservations KFIT ON DEMAND (table bookings).
// Client : trouver un coach, demandes en attente, séances. Coach : en plus, les séances avec ses clients.
export default function MySessions() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isCoach = user?.role === "coach";
  const isStaff = user?.role === "admin" || user?.role === "support";
  const [list, setList] = useState<Booking[] | null>(null);
  const [pending, setPending] = useState<PendingRequest[]>([]);
  const [coachList, setCoachList] = useState<CoachBooking[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pay, setPay] = useState<Record<string, PaymentState>>({});
  const [payOpen, setPayOpen] = useState(false);
  const { paid } = useLocalSearchParams<{ paid?: string }>();

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [mine, open, asCoach] = await Promise.all([
        listMyBookings(user.user_id),
        listOpenRequests(user.user_id),
        isCoach ? listCoachBookings(user.user_id) : Promise.resolve([] as CoachBooking[]),
      ]);
      setList(mine); setPending(open); setCoachList(asCoach);
      // État de paiement : seule la confirmation signée de Stripe (webhook) passe une séance à « payée ».
      const [states, enabled] = await Promise.all([
        paymentStates([...mine, ...asCoach].map((b) => b.id)),
        onlinePaymentsEnabled(user.market ?? "fr"),
      ]);
      setPay(states); setPayOpen(enabled);
      if (paid === "1") setMsg({ ok: true, text: t("payReturned") });
    } catch {
      setList((l) => l ?? []); setMsg({ ok: false, text: t("error") });
    }
  }, [user, isCoach, t, paid]);

  const payNow = async (id: string) => {
    setBusy(`pay-${id}`); setMsg(null);
    try { await openStripePage(await checkoutUrl(id)); await load(); }
    catch (e) { setMsg({ ok: false, text: t(payErrorKey(e) as TKey) }); }
    finally { setBusy(null); }
  };
  const payBadge = (id: string, status: string) => {
    const st = pay[id];
    if (!st || (st === "unpaid" && status !== "confirmed")) return null;
    const tone = st === "paid" ? colors.success : st === "unpaid" ? colors.warning : colors.muted;
    return <Text style={[s.payBadge, { color: tone }]} testID={`pay-state-${id}`}>{t(`payBk_${st}` as TKey)}</Text>;
  };
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const act = async (id: string, fn: () => Promise<unknown>, okKey: TKey) => {
    setBusy(id); setMsg(null);
    try { await fn(); await load(); setMsg({ ok: true, text: t(okKey) }); }
    catch { setMsg({ ok: false, text: t("error") }); } finally { setBusy(null); }
  };

  const now = Date.now();
  const isUpcoming = (b: { status: string; ends_at: string }) =>
    ["confirmed", "in_progress"].includes(b.status) && new Date(b.ends_at).getTime() > now;
  const upcoming = (list ?? []).filter(isUpcoming).reverse();
  const past = (list ?? []).filter((b) => !upcoming.includes(b));

  const row = (b: Booking) => (
    <View key={b.id} style={s.card} testID={`booking-${b.id}`}>
      <View style={s.head}>
        <Ionicons name="calendar-outline" size={20} color={colors.brandPrimary} />
        <Text style={s.when}>{formatDateTime(b.starts_at, lang)}</Text>
        <Text style={s.status}>{t(`bk_${b.status}` as TKey)}</Text>
      </View>
      <Text style={s.meta}>
        {b.duration_minutes} {t("minutes")}{b.coach?.display_name ? ` · ${t("withCoach")} ${b.coach.display_name}` : ""} · {formatMoney(b.session_price_cents, b.currency)}
      </Text>
      {payBadge(b.id, b.status)}
      {payOpen && b.status === "confirmed" && new Date(b.starts_at).getTime() > now && pay[b.id] !== "paid" && pay[b.id] !== "refunded" && (
        <Button testID={`booking-pay-${b.id}`} icon="card-outline" title={t("payNow")} loading={busy === `pay-${b.id}`}
          disabled={busy !== null} onPress={() => payNow(b.id)} />
      )}
      {pay[b.id] === "paid" && b.status === "confirmed" && <Text style={s.meta}>{t("payCancelSupport")}</Text>}
      {b.status === "confirmed" && new Date(b.starts_at).getTime() > now && pay[b.id] !== "paid" && (
        <Pressable testID={`booking-cancel-${b.id}`} onPress={() => act(b.id, () => cancelBooking(b.id), "sessionCancelled")} disabled={busy !== null} style={s.action}>
          {busy === b.id ? <ActivityIndicator color={colors.error} /> : <Text style={s.cancel}>{t("cancelSession")}</Text>}
        </Pressable>
      )}
    </View>
  );

  const coachRow = (b: CoachBooking) => (
    <View key={b.id} style={s.card} testID={`coach-booking-${b.id}`}>
      <View style={s.head}>
        <Ionicons name="person-outline" size={20} color={colors.brandPrimary} />
        <Text style={s.when}>{formatDateTime(b.starts_at, lang)}</Text>
        <Text style={s.status}>{t(`bk_${b.status}` as TKey)}</Text>
      </View>
      <Text style={s.meta}>
        {t("clientLabel")} : {b.client?.full_name || "—"} · {b.duration_minutes} {t("minutes")} · {formatMoney(b.session_price_cents, b.currency)}
      </Text>
      {payBadge(b.id, b.status)}
      {pay[b.id] === "paid" && b.status === "confirmed" && <Text style={s.meta}>{t("payCancelSupport")}</Text>}
      {b.status === "confirmed" && new Date(b.starts_at).getTime() > now && pay[b.id] !== "paid" && (
        <Pressable testID={`coach-booking-cancel-${b.id}`} onPress={() => act(b.id, () => cancelBooking(b.id), "sessionCancelled")} disabled={busy !== null} style={s.action}>
          {busy === b.id ? <ActivityIndicator color={colors.error} /> : <Text style={s.cancel}>{t("cancelSession")}</Text>}
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={s.root} testID="bookings-screen">
      <StackHeader title={t("bookingsTitle")} />
      {!list ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
          {msg && (msg.ok ? <Text style={s.ok}>{msg.text}</Text> : <ErrorText msg={msg.text} />)}
          {!isStaff && (
            <Button testID="bookings-find-coach" icon="search-outline" title={t("findCoach")} onPress={() => router.push("/find-coach" as any)} />
          )}

          {pending.length > 0 && <SectionTitle>{t("pendingRequests")}</SectionTitle>}
          {pending.map((r) => (
            <View key={r.id} style={s.card} testID={`request-${r.id}`}>
              <View style={s.head}>
                <Ionicons name="hourglass-outline" size={20} color={colors.warning} />
                <Text style={s.when}>{formatDateTime(r.starts_at, lang)}</Text>
              </View>
              <Text style={s.meta}>
                {r.duration_minutes} {t("minutes")}{r.preferred_coach?.display_name ? ` · ${t("withCoach")} ${r.preferred_coach.display_name}` : ""} · {t("waitingCoach")}
              </Text>
              <Pressable testID={`request-cancel-${r.id}`} onPress={() => act(r.id, () => cancelRequest(r.id), "requestCancelled")} disabled={busy !== null} style={s.action}>
                {busy === r.id ? <ActivityIndicator color={colors.error} /> : <Text style={s.cancel}>{t("cancelRequest")}</Text>}
              </Pressable>
            </View>
          ))}

          {list.length === 0 && pending.length === 0 ? (
            <View style={s.empty} testID="bookings-empty">
              <Ionicons name="calendar-clear-outline" size={40} color={colors.muted} />
              <Text style={s.emptyText}>{t("bookingsEmpty")}</Text>
              <Text style={s.meta}>{t("bookingsSoon")}</Text>
            </View>
          ) : (
            <>
              {upcoming.length > 0 && <SectionTitle>{t("bookingsUpcoming")}</SectionTitle>}
              {upcoming.map(row)}
              {past.length > 0 && <SectionTitle>{t("bookingsPast")}</SectionTitle>}
              {past.map(row)}
            </>
          )}

          {isCoach && (
            <>
              <SectionTitle>{t("coachSessionsTitle")}</SectionTitle>
              {coachList.length === 0 ? <Text style={s.meta} testID="coach-bookings-empty">{t("coachSessionsEmpty")}</Text> : coachList.map(coachRow)}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.md },
  card: { gap: 6, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  when: { flex: 1, color: c.onSurface, fontSize: 15, fontWeight: "600" },
  status: { color: c.brandPrimary, fontSize: 12, fontWeight: "600" },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19, textAlign: "left" },
  action: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  cancel: { color: c.error, fontSize: 14, fontWeight: "600" },
  ok: { color: c.success, fontSize: 14, fontWeight: "600" },
  payBadge: { fontSize: 13, fontWeight: "600" },
  empty: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xl, paddingHorizontal: spacing.lg },
  emptyText: { color: c.onSurface, fontSize: 16, fontWeight: "600", textAlign: "center" },
}));
