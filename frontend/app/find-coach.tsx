import { Image } from "expo-image";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { CoachResult, searchCoaches } from "@/src/booking-data";
import { photoUrls } from "@/src/identity";
import { ReportSheet } from "@/src/components/report-sheet";
import { formatMoney } from "@/src/coach";
import { ConsentCard, useConsent } from "@/src/components/consent";
import { Button, ErrorText, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Trouver un coach (KFIT ON DEMAND, côté client).
// La position n'est lue qu'une fois, à la demande, après consentement « geolocation ».
// La base ne renvoie que des coachs validés par KFIT, non en pause, dont la zone couvre le client.
export default function FindCoach() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { granted, grant } = useConsent("geolocation");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [coaches, setCoaches] = useState<CoachResult[] | null>(null);
  const [reporting, setReporting] = useState<CoachResult | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const market = user?.market || "fr";

  const locate = async () => {
    setBusy(true); setErr(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") { setErr(t("locationDenied")); return; }
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const here = { lat: p.coords.latitude, lng: p.coords.longitude };
      setPos(here);
      const found = await searchCoaches(here.lat, here.lng, market);
      setCoaches(found);
      // Photos vérifiées (selfie Stripe Identity) des coachs trouvés : liens temporaires.
      setPhotos(await photoUrls(Object.fromEntries(found.map((c) => [c.coach_id, c.photo_path]))));
    } catch {
      setErr(t("error"));
    } finally {
      setBusy(false);
    }
  };

  const open = (c: CoachResult) => {
    if (!pos) return;
    router.push({
      pathname: "/request-session",
      params: {
        coach: c.coach_id, name: c.display_name, rate: String(c.hourly_rate_cents), currency: c.currency,
        lat: String(pos.lat), lng: String(pos.lng),
      },
    } as any);
  };

  return (
    <View style={s.root} testID="find-coach-screen">
      <StackHeader title={t("findCoach")} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        {granted === undefined ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />
          : !granted ? <ConsentCard purpose="geolocation" onGrant={grant} /> : (
            <>
              <Text style={s.body}>{t("findCoachIntro")}</Text>
              <Button testID="find-coach-locate" icon="navigate-outline" title={t("useMyLocation")} loading={busy} onPress={locate} />
              <ErrorText msg={err} />
              {coaches && coaches.length === 0 && (
                <View style={s.empty} testID="find-coach-empty">
                  <Ionicons name="search-outline" size={36} color={colors.muted} />
                  <Text style={s.meta}>{t("noCoachNearby")}</Text>
                </View>
              )}
              {coaches?.map((c) => (
                <Pressable key={c.coach_id} testID={`coach-${c.coach_id}`} onPress={() => open(c)}
                  style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}>
                  {photos[c.coach_id] ? <Image source={photos[c.coach_id]} style={s.avatar} contentFit="cover" testID={`coach-photo-${c.coach_id}`} />
                    : <View style={s.avatar}><Text style={s.initial}>{c.display_name?.[0]?.toUpperCase() ?? "K"}</Text></View>}
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.name}>{c.display_name}</Text>
                    {!!c.headline && <Text style={s.meta} numberOfLines={2}>{c.headline}</Text>}
                    {c.specialties?.length > 0 && (
                      <Text style={s.meta} numberOfLines={1}>{c.specialties.map((x) => t(`sp_${x}` as TKey) || x).join(" · ")}</Text>
                    )}
                    <Text style={s.price}>
                      {formatMoney(c.hourly_rate_cents, c.currency)} {t("perHour")} · {c.distance_km} {t("kmAway")}
                      {c.rating_count > 0 ? ` · ★ ${c.rating_avg}` : ""}
                    </Text>
                  </View>
                  <Pressable testID={`coach-report-${c.coach_id}`} accessibilityLabel={t("reportTitle")} onPress={() => setReporting(c)} hitSlop={8} style={{ padding: 6 }}>
                    <Ionicons name="flag-outline" size={18} color={colors.muted} />
                  </Pressable>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              ))}
              <ReportSheet target={reporting ? { type: "coach", id: reporting.coach_id, name: reporting.display_name } : null}
                onClose={() => setReporting(null)}
                onBlocked={(id) => setCoaches((list) => list?.filter((x) => x.coach_id !== id) ?? null)} />
            </>
          )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22 },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  empty: { alignItems: "center", gap: spacing.sm, marginTop: spacing.lg, paddingHorizontal: spacing.lg },
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.brandPrimary, alignItems: "center", justifyContent: "center" },
  initial: { color: c.onBrandPrimary, fontSize: 18, fontWeight: "700" },
  name: { color: c.onSurface, fontSize: 16, fontWeight: "700" },
  price: { color: c.brandPrimary, fontSize: 13, fontWeight: "600" },
}));
