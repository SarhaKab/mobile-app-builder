import Ionicons from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { Button, ErrorText, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { identityErrorKey, identityStatus, IdentityStatus, startIdentity } from "@/src/identity";
import { openStripePage } from "@/src/payments";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Vérification d'identité (Stripe Identity) : pièce d'identité officielle + selfie en direct comparé au visage
// de la pièce. Le selfie vérifié devient la photo de profil : elle correspond donc forcément à l'identité fournie.
// Obligatoire pour les coachs (dossier) et pour les clients avant leur première demande de séance.
export default function Verification() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user, refresh } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ done?: string; next?: string }>();
  const [st, setSt] = useState<IdentityStatus | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const polls = useRef(0);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const next = await identityStatus();
      setSt(next);
      if (next.state === "verified" && !user?.identityVerified) await refresh();
    } catch (e) {
      setSt({ state: "none" }); setErr(t(identityErrorKey(e) as TKey));
    }
  }, [t, user?.identityVerified, refresh]);
  useFocusEffect(useCallback(() => { polls.current = 0; load(); }, [load]));

  // Au retour de Stripe, le résultat arrive quelques secondes plus tard : on revérifie un moment.
  useEffect(() => {
    if (st?.state !== "processing" && !(params.done && st?.state === "requires_input" && !st.error)) return;
    if (polls.current >= 20) return;
    const id = setTimeout(() => { polls.current += 1; load(); }, 4000);
    return () => clearTimeout(id);
  }, [st, params.done, load]);

  const start = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await startIdentity();
      if (r.url) await openStripePage(r.url);
      await load();
    } catch (e) {
      setErr(t(identityErrorKey(e) as TKey));
    } finally {
      setBusy(false);
    }
  };

  const state = st?.state ?? "none";
  const tone = state === "verified" ? colors.success : state === "processing" ? colors.warning : st?.error ? colors.error : colors.muted;
  const icon = state === "verified" ? "checkmark-circle" : state === "processing" ? "time-outline" : st?.error ? "alert-circle-outline" : "id-card-outline";
  const errKey = st?.error ? (`idFail_${st.error}` as TKey) : null;
  const errText = errKey ? (t(errKey) ?? t("idFail_other")) : null;
  const canStart = state === "none" || state === "requires_input" || state === "canceled";

  return (
    <View style={s.root} testID="verification-screen">
      <StackHeader title={t("idTitle")} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        {!st ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 24 }} /> : (
          <>
            <View style={s.card} testID={`verification-${state}`}>
              <View style={s.head}>
                {state === "verified" && user?.picture
                  ? <Image source={user.picture} style={s.photo} contentFit="cover" />
                  : <Ionicons name={icon} size={26} color={tone} />}
                <Text style={[s.state, { color: tone }]}>{t(`idState_${state}` as TKey)}</Text>
              </View>
              <Text style={s.body}>{t(`idHint_${state}` as TKey)}</Text>
              {!!errText && <Text style={[s.body, { color: colors.error }]} testID="verification-error">{errText}</Text>}
            </View>

            {canStart && (
              <>
                <View style={s.card}>
                  <Text style={s.label}>{t("idHowTitle")}</Text>
                  {(["idHow1", "idHow2", "idHow3"] as TKey[]).map((k, i) => (
                    <View key={k} style={s.step}>
                      <Text style={s.num}>{i + 1}</Text>
                      <Text style={[s.body, { flex: 1 }]}>{t(k)}</Text>
                    </View>
                  ))}
                  <Text style={s.meta}>{t("idPrivacy")}</Text>
                </View>
                <Pressable testID="verification-consent" onPress={() => setAgreed((v) => !v)} style={s.consent} accessibilityRole="checkbox"
                  accessibilityState={{ checked: agreed }}>
                  <Ionicons name={agreed ? "checkbox" : "square-outline"} size={22} color={agreed ? colors.brandPrimary : colors.muted} />
                  <Text style={[s.body, { flex: 1 }]}>{t("idConsent")}</Text>
                </Pressable>
                <Button testID="verification-start" icon="shield-checkmark-outline" loading={busy} disabled={!agreed || busy}
                  title={t(state === "none" ? "idStart" : "idRetry")} onPress={start} />
              </>
            )}
            {state === "verified" && params.next && (
              <Button testID="verification-continue" icon="arrow-forward" title={t("idContinue")} onPress={() => router.back()} />
            )}
            <ErrorText msg={err} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  photo: { width: 56, height: 56, borderRadius: 28 },
  state: { fontSize: 17, fontWeight: "700", flex: 1 },
  label: { color: c.onSurface, fontSize: 15, fontWeight: "700" },
  body: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22 },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  step: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  num: { color: c.brandPrimary, fontWeight: "800", fontSize: 15, width: 18 },
  consent: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
}));
