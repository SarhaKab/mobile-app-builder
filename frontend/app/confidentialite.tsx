import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StackHeader } from "@/src/components/ui";
import { useI18n } from "@/src/i18n";
import { LEGAL, LEGAL_DATE } from "@/src/legal";
import { makeStyles, spacing } from "@/src/theme";

import { LegalSections } from "./legal";

// Politique de confidentialité seule, à une adresse dédiée (/confidentialite) : c'est ce lien qui est donné
// à l'App Store et à Google Play. Page publique, sans connexion.
export default function PrivacyPolicyPage() {
  const s = useStyles();
  const { t, lang } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={s.root} testID="privacy-policy-screen">
      <StackHeader title={t("legalPrivacy")} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <Text style={s.meta}>KFIT · {t("legalVersion")} {LEGAL_DATE[lang]}</Text>
        <LegalSections sections={LEGAL[lang].privacy} />
        <Pressable testID="privacy-policy-terms" onPress={() => router.push("/legal")} style={s.link}>
          <Text style={s.linkText}>{t("legalTerms")} · {t("legalNotice")}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.sm, maxWidth: 760, width: "100%", alignSelf: "center" },
  meta: { color: c.muted, fontSize: 12 },
  link: { minHeight: 44, justifyContent: "center", alignItems: "center", marginTop: spacing.lg },
  linkText: { color: c.muted, fontSize: 13, textDecorationLine: "underline" },
}));
