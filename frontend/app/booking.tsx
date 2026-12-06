import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { Booking, cancelBooking, formatDateTime, listMyBookings } from "@/src/client-data";
import { formatMoney } from "@/src/coach";
import { ErrorText, SectionTitle, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Mes séances — réservations KFIT ON DEMAND du client (table bookings).
// Remplace l'ancien écran de créneaux fixes de l'ancien serveur. La recherche d'un coach et la
// demande de séance arrivent avec l'étape suivante de KFIT ON DEMAND : rien n'est simulé ici.
export default function MySessions() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Booking[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try { setList(await listMyBookings(user.user_id)); } catch { setList((l) => l ?? []); setMsg({ ok: false, text: t("error") }); }
  }, [user, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const cancel = async (b: Booking) => {
    setBusy(b.id); setMsg(null);
    try { await cancelBooking(b.id); await load(); setMsg({ ok: true, text: t("sessionCancelled") }); }
    catch { setMsg({ ok: false, text: t("error") }); } finally { setBusy(null); }
  };

  const now = Date.now();
  const upcoming = (list ?? []).filter((b) => ["confirmed", "in_progress"].includes(b.status) && new Date(b.ends_at).getTime() > now).reverse();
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
      {b.status === "confirmed" && new Date(b.starts_at).getTime() > now && (
        <Pressable testID={`booking-cancel-${b.id}`} onPress={() => cancel(b)} disabled={busy !== null} style={s.action}>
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
          {list.length === 0 ? (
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
  empty: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xl, paddingHorizontal: spacing.lg },
  emptyText: { color: c.onSurface, fontSize: 16, fontWeight: "600", textAlign: "center" },
}));
