import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";

import { useAuth } from "@/src/auth";
import { getConsents, Purpose, setConsent } from "@/src/client-data";
import { Button, ErrorText } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

/** État du consentement pour une finalité : undefined pendant le chargement. */
export function useConsent(purpose: Purpose) {
  const { user } = useAuth();
  const [granted, setGranted] = useState<boolean | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    if (!user) return;
    let live = true;
    getConsents(user.user_id).then((c) => live && setGranted(c[purpose])).catch(() => live && setGranted(false));
    return () => { live = false; };
  }, [user, purpose]));
  const grant = useCallback(async () => {
    if (!user) return;
    await setConsent(user.user_id, purpose, true);
    setGranted(true);
  }, [user, purpose]);
  return { granted, grant };
}

/** Information claire avant tout traitement de données sensibles, avec accord explicite. */
export function ConsentCard({ purpose, onGrant }: { purpose: Purpose; onGrant: () => Promise<void> }) {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <View style={s.card} testID={`consent-${purpose}`}>
      <Ionicons name="shield-checkmark-outline" size={28} color={colors.brandPrimary} />
      <Text style={s.title}>{t(`consent_${purpose}_title` as TKey)}</Text>
      <Text style={s.body}>{t(`consent_${purpose}_body` as TKey)}</Text>
      <ErrorText msg={err} />
      <Button testID={`consent-${purpose}-accept`} title={t("consentAccept")} loading={busy}
        onPress={async () => {
          setBusy(true); setErr(null);
          try { await onGrant(); } catch { setErr(t("error")); } finally { setBusy(false); }
        }} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  title: { color: c.onSurface, fontSize: 20, fontWeight: "700" },
  body: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22 },
}));
