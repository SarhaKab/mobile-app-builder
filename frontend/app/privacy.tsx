import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { getConsents, Purpose, PURPOSES, setConsent } from "@/src/client-data";
import { ErrorText, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Confidentialité — l'utilisateur donne ou retire chaque consentement à tout moment.
// Chaque décision est horodatée et versionnée (table consents) ; retirer un accord arrête la fonction concernée.
export default function Privacy() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<Record<Purpose, boolean> | null>(null);
  const [busy, setBusy] = useState<Purpose | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!user) return;
    getConsents(user.user_id).then(setState).catch(() => setErr(t("error")));
  }, [user, t]));

  const toggle = async (p: Purpose) => {
    if (!user || !state) return;
    setBusy(p); setErr(null);
    try { await setConsent(user.user_id, p, !state[p]); setState({ ...state, [p]: !state[p] }); }
    catch { setErr(t("error")); } finally { setBusy(null); }
  };

  return (
    <View style={s.root} testID="privacy-screen">
      <StackHeader title={t("privacyTitle")} />
      {!state ? (err ? <View style={s.content}><ErrorText msg={err} /></View> : <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />) : (
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Text style={s.intro}>{t("privacyIntro")}</Text>
          <ErrorText msg={err} />
          {PURPOSES.map((p) => (
            <View key={p} style={s.row} testID={`privacy-${p}`}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.label}>{t(`purpose_${p}` as TKey)}</Text>
                <Text style={[s.state, { color: state[p] ? colors.success : colors.muted }]}>{t(state[p] ? "consentOn" : "consentOff")}</Text>
              </View>
              <Pressable testID={`privacy-toggle-${p}`} onPress={() => toggle(p)} disabled={busy !== null} style={s.action}>
                {busy === p ? <ActivityIndicator color={colors.brandPrimary} /> : (
                  <Text style={[s.actionText, state[p] && { color: colors.error }]}>{t(state[p] ? "consentWithdraw" : "consentGive")}</Text>
                )}
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  intro: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 21 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary },
  label: { color: c.onSurface, fontSize: 15, fontWeight: "600" },
  state: { fontSize: 12, fontWeight: "600" },
  action: { minHeight: 44, minWidth: 80, alignItems: "flex-end", justifyContent: "center" },
  actionText: { color: c.brandPrimary, fontSize: 14, fontWeight: "600" },
}));
