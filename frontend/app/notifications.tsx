import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { formatDateTime } from "@/src/client-data";
import { ErrorText, IconName, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { listNotifications, markAllRead, Notification, notificationTarget } from "@/src/notifications";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

const ICONS: Record<string, IconName> = {
  coach_status: "shield-checkmark-outline", video_review: "film-outline", booking_confirmed: "calendar-outline",
  booking_cancelled: "close-circle-outline", mission_offer: "flash-outline",
  payment_confirmed: "card-outline", payment_received: "wallet-outline",
  identity_verified: "checkmark-circle-outline", identity_failed: "alert-circle-outline",
};

export default function Notifications() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Notification[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Ouvrir l'écran marque toutes les notifications comme lues (elles restent affichées en surbrillance cette fois-ci).
  const load = useCallback(async () => {
    if (!user) return;
    try {
      setItems(await listNotifications(user.user_id));
      await markAllRead(user.user_id);
    } catch {
      setErr(t("error")); setItems((i) => i ?? []);
    }
  }, [user, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const text = (n: Notification) => {
    const p = n.payload ?? {};
    switch (n.kind) {
      case "coach_status": return t("notif_coach_status").replace("{status}", t(`cs_${p.status}` as TKey) ?? String(p.status));
      case "video_review": return t(p.approved ? "notif_video_ok" : "notif_video_ko");
      case "booking_confirmed": return t("notif_booking_confirmed");
      case "booking_cancelled": return t("notif_booking_cancelled");
      case "mission_offer": return t("notif_mission_offer");
      case "payment_confirmed": return t("notif_payment_confirmed");
      case "payment_received": return t("notif_payment_received");
      case "identity_verified": return t("notif_identity_verified");
      case "identity_failed": return t("notif_identity_failed");
      default: return t("notif_generic");
    }
  };
  const detail = (n: Notification) => (n.kind === "coach_status" ? n.payload?.reason : n.kind === "video_review" ? n.payload?.note : null) as string | null;

  return (
    <View style={s.root} testID="notifications-screen">
      <StackHeader title={t("notificationsTitle")} />
      <ErrorText msg={err} />
      {!items ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={[s.list, { paddingBottom: insets.bottom + spacing.lg }]}
          ListEmptyComponent={<Text style={s.empty} testID="notifications-empty">{t("notifEmpty")}</Text>}
          renderItem={({ item }) => {
            const target = notificationTarget(item);
            const note = detail(item);
            return (
              <Pressable testID={`notification-${item.id}`} disabled={!target} onPress={() => target && router.push(target as any)}
                style={({ pressed }) => [s.card, !item.read_at && s.unread, pressed && { opacity: 0.8 }]}>
                <View style={s.icon}><Ionicons name={ICONS[item.kind] ?? "notifications-outline"} size={20} color={colors.brandPrimary} /></View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.text}>{text(item)}</Text>
                  {!!note && <Text style={s.note} numberOfLines={3}>{note}</Text>}
                  <Text style={s.date}>{formatDateTime(item.created_at, lang)}</Text>
                </View>
                {!!target && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  list: { padding: spacing.md, gap: spacing.sm },
  empty: { color: c.muted, fontSize: 14, textAlign: "center", marginTop: spacing.xl },
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  unread: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  text: { color: c.onSurface, fontSize: 15, fontWeight: "600", lineHeight: 20 },
  note: { color: c.onSurfaceSecondary, fontSize: 13, lineHeight: 18 },
  date: { color: c.muted, fontSize: 12 },
}));
