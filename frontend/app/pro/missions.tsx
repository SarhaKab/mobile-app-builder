import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { listOffers, MissionOffer, respondToOffer } from "@/src/booking-data";
import { formatDateTime } from "@/src/client-data";
import { Button, ErrorText, StackHeader } from "@/src/components/ui";
import { useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Missions proposées au coach : il accepte ou refuse librement, sans pénalité.
// Accepter crée la réservation côté base (respond_to_offer) et prévient le client.
export default function ProMissions() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [offers, setOffers] = useState<MissionOffer[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try { setOffers(await listOffers(user.user_id)); } catch { setOffers((o) => o ?? []); setMsg({ ok: false, text: t("error") }); }
  }, [user, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const answer = async (o: MissionOffer, accept: boolean) => {
    setBusy(o.id + (accept ? "-y" : "-n")); setMsg(null);
    try {
      await respondToOffer(o.id, accept);
      setMsg({ ok: true, text: t(accept ? "missionAccepted" : "missionDeclined") });
    } catch {
      setMsg({ ok: false, text: t("missionGone") });
    } finally {
      setBusy(null);
      await load();
    }
  };

  return (
    <View style={s.root} testID="pro-missions-screen">
      <StackHeader title={t("missionsTitle")} />
      {!offers ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Text style={s.hint}>{t("missionsHint")}</Text>
          {msg && (msg.ok ? <Text style={s.ok} testID="pro-missions-message">{msg.text}</Text> : <ErrorText msg={msg.text} />)}
          {offers.length === 0 ? (
            <View style={s.empty} testID="pro-missions-empty">
              <Ionicons name="flash-outline" size={36} color={colors.muted} />
              <Text style={s.meta}>{t("missionsEmpty")}</Text>
            </View>
          ) : offers.map((o) => (
            <View key={o.id} style={s.card} testID={`offer-${o.id}`}>
              <View style={s.head}>
                <Ionicons name="calendar-outline" size={20} color={colors.brandPrimary} />
                <Text style={s.when}>{o.request ? formatDateTime(o.request.starts_at, lang) : "—"}</Text>
              </View>
              <Text style={s.meta}>
                {o.request?.duration_minutes ?? "—"} {t("minutes")}{o.distance_km != null ? ` · ${o.distance_km} ${t("kmAway")}` : ""}
              </Text>
              {!!o.request?.address_text && <Text style={s.line}>{t("addressLabel")} : {o.request.address_text}</Text>}
              {!!o.request?.goal_note && <Text style={s.line}>{t("goalLabel")} : {o.request.goal_note}</Text>}
              <View style={s.actions}>
                <Button testID={`offer-accept-${o.id}`} icon="checkmark-outline" title={t("acceptMission")} style={{ flex: 1 }}
                  loading={busy === o.id + "-y"} disabled={busy !== null} onPress={() => answer(o, true)} />
                <Button testID={`offer-decline-${o.id}`} variant="secondary" title={t("declineMission")} style={{ flex: 1 }}
                  loading={busy === o.id + "-n"} disabled={busy !== null} onPress={() => answer(o, false)} />
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.md },
  hint: { color: c.muted, fontSize: 13, lineHeight: 19 },
  card: { gap: 6, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  when: { flex: 1, color: c.onSurface, fontSize: 15, fontWeight: "600" },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  line: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  ok: { color: c.success, fontSize: 14, fontWeight: "600" },
  empty: { alignItems: "center", gap: spacing.sm, marginTop: spacing.lg, paddingHorizontal: spacing.lg },
}));
