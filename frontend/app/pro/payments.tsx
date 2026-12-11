import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, ErrorText, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { coachDashboardUrl, coachOnboardingUrl, coachPaymentStatus, CoachPayState, openStripePage, payErrorKey } from "@/src/payments";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Espace coach — recevoir le paiement de ses séances.
// Le coach ouvre son propre compte Stripe (identité, IBAN vérifiés par Stripe, jamais saisis dans KFIT) ;
// l'argent des séances lui est versé directement.
export default function ProPayments() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [st, setSt] = useState<CoachPayState | null>(null);
  const [busy, setBusy] = useState<"onboard" | "dashboard" | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Rechargé à chaque retour sur l'écran (notamment au retour de Stripe).
  const load = useCallback(async () => {
    setErr(null);
    try { setSt(await coachPaymentStatus()); }
    catch (e) { setSt({ state: "none" }); setErr(t(payErrorKey(e) as TKey)); }
  }, [t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const open = async (kind: "onboard" | "dashboard") => {
    setBusy(kind); setErr(null);
    try {
      await openStripePage(kind === "onboard" ? await coachOnboardingUrl() : await coachDashboardUrl());
      await load();
    } catch (e) {
      setErr(t(payErrorKey(e) as TKey));
    } finally {
      setBusy(null);
    }
  };

  const tone = st?.state === "active" ? colors.success : st?.state === "incomplete" ? colors.warning : colors.muted;
  const icon = st?.state === "active" ? "checkmark-circle" : st?.state === "incomplete" ? "time-outline" : "card-outline";

  return (
    <View style={s.root} testID="pro-payments-screen">
      <StackHeader title={t("payTitle")} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={s.body}>{t("payIntro")}</Text>
        {!st ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 24 }} /> : (
          <View style={s.card} testID={`pro-payments-${st.state}`}>
            <View style={s.head}>
              <Ionicons name={icon} size={22} color={tone} />
              <Text style={[s.state, { color: tone }]}>{t(`payState_${st.state}` as TKey)}</Text>
            </View>
            <Text style={s.meta}>{t(`payStateHint_${st.state}` as TKey)}</Text>
            {st.livemode === false && <Text style={s.test} testID="pro-payments-test-mode">{t("payTestMode")}</Text>}
          </View>
        )}
        <ErrorText msg={err} />
        {st && st.state !== "active" && (
          <Button testID="pro-payments-onboard" icon="open-outline" loading={busy === "onboard"} disabled={busy !== null}
            title={t(st.state === "none" ? "paySetup" : "payContinue")} onPress={() => open("onboard")} />
        )}
        {st?.details_submitted && (
          <Button testID="pro-payments-dashboard" variant="secondary" icon="wallet-outline" loading={busy === "dashboard"}
            disabled={busy !== null} title={t("payDashboard")} onPress={() => open("dashboard")} />
        )}
        <Text style={s.meta}>{t("payPrivacy")}</Text>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22 },
  card: { gap: 6, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  state: { fontSize: 16, fontWeight: "700" },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  test: { color: c.warning, fontSize: 12, fontWeight: "600" },
}));
