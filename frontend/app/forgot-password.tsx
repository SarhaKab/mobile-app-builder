import Ionicons from "@react-native-vector-icons/ionicons";
import { useState } from "react";
import { Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { toAuthError } from "@/src/auth";
import { Button, ErrorText, Field, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { supabase, WEB_URL } from "@/src/supabase";
import { makeStyles, spacing, useTheme } from "@/src/theme";

// Mot de passe oublié : Supabase envoie un lien qui ouvre la page /reset-password du site KFIT.
// Le message de confirmation est le même que l'adresse existe ou non (on ne révèle pas qui a un compte).
export default function ForgotPassword() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    const mail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setErr(t("required"));
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${WEB_URL}/reset-password` });
    setBusy(false);
    const code = error ? toAuthError(error).code : null;
    if (code === "rate_limited" || code === "network") return setErr(t(`authErr_${code}` as TKey));
    setSent(true);
  };

  return (
    <View style={s.root} testID="forgot-password-screen">
      <StackHeader title={t("forgotTitle")} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        {sent ? (
          <View style={s.center} testID="forgot-password-sent">
            <Ionicons name="mail-unread-outline" size={52} color={colors.brandPrimary} />
            <Text style={s.body}>{t("forgotSent")}</Text>
          </View>
        ) : (
          <>
            <Text style={s.body}>{t("forgotIntro")}</Text>
            <Field testID="forgot-email-input" label={t("email")} value={email} onChangeText={setEmail}
              autoCapitalize="none" keyboardType="email-address" autoComplete="email" onSubmitEditing={submit} />
            <ErrorText msg={err} />
            <Button testID="forgot-submit" title={t("forgotSubmit")} onPress={submit} loading={busy} />
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  center: { alignItems: "center", gap: spacing.md, marginTop: spacing.xl },
  body: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22 },
}));
