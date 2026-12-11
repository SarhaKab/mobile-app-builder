import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { toAuthError } from "@/src/auth";
import { Button, ErrorText, Field, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { supabase } from "@/src/supabase";
import { makeStyles, spacing, useTheme } from "@/src/theme";

// Nouveau mot de passe — page ouverte par le lien de l'e-mail « mot de passe oublié » (site web).
// Le lien porte une session de récupération dans l'adresse (#access_token=…&type=recovery) :
// elle sert uniquement à enregistrer le nouveau mot de passe, puis l'utilisateur se reconnecte.
type Phase = "checking" | "ready" | "invalid" | "done";

export default function ResetPassword() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (Platform.OS !== "web") return setPhase("invalid");
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const access = hash.get("access_token");
      const refresh = hash.get("refresh_token");
      if (hash.get("type") !== "recovery" || !access || !refresh) return setPhase("invalid");
      const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
      // Le jeton ne reste pas dans l'adresse (historique, partage d'écran).
      window.history.replaceState(null, "", window.location.pathname);
      setPhase(error ? "invalid" : "ready");
    })();
  }, []);

  const submit = async () => {
    if (password.length < 8) return setErr(t("pwHint"));
    if (password !== confirm) return setErr(t("resetMismatch"));
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setErr(t(`authErr_${toAuthError(error).code}` as TKey));
    await supabase.auth.signOut();
    setPhase("done");
  };

  return (
    <View style={s.root} testID="reset-password-screen">
      <StackHeader title={t("resetTitle")} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        {phase === "checking" && <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />}
        {phase === "invalid" && (
          <View style={s.center} testID="reset-password-invalid">
            <Ionicons name="alert-circle-outline" size={48} color={colors.warning} />
            <Text style={s.body}>{t("resetInvalid")}</Text>
            <Button testID="reset-password-new-link" title={t("forgotSubmit")} onPress={() => router.replace("/forgot-password")} />
          </View>
        )}
        {phase === "ready" && (
          <>
            <Text style={s.body}>{t("resetIntro")}</Text>
            <Field testID="reset-password-input" label={t("password")} value={password} onChangeText={setPassword}
              secureTextEntry autoComplete="new-password" placeholder={t("pwHint")} />
            <Field testID="reset-password-confirm" label={t("resetConfirm")} value={confirm} onChangeText={setConfirm}
              secureTextEntry autoComplete="new-password" onSubmitEditing={submit} />
            <ErrorText msg={err} />
            <Button testID="reset-password-submit" title={t("resetSubmit")} onPress={submit} loading={busy} />
          </>
        )}
        {phase === "done" && (
          <View style={s.center} testID="reset-password-done">
            <Ionicons name="checkmark-circle" size={52} color={colors.success} />
            <Text style={s.body}>{t("resetDone")}</Text>
            <Button testID="reset-password-login" title={t("login")} onPress={() => router.replace("/login")} />
          </View>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md, maxWidth: 560, width: "100%", alignSelf: "center" },
  center: { alignItems: "center", gap: spacing.md, marginTop: spacing.xl },
  body: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22, textAlign: "center" },
}));
