import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StackHeader } from "@/src/components/ui";
import { IconName } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { SUPPORT_EMAIL } from "@/src/legal";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Aide et contact — page publique (sans connexion) : c'est l'« URL d'assistance » donnée aux stores.
// Ouverte aussi depuis le menu de l'application.
const SECTIONS: [IconName, TKey, TKey][] = [
  ["mail-outline", "helpContactTitle", "helpContactBody"],
  ["calendar-outline", "helpBookingTitle", "helpBookingBody"],
  ["flag-outline", "helpReportTitle", "helpReportBody"],
  ["key-outline", "helpPasswordTitle", "helpPasswordBody"],
  ["trash-outline", "helpDeleteTitle", "helpDeleteBody"],
];

export default function SupportPage() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={s.root} testID="support-screen">
      <StackHeader title={t("helpTitle")} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        {SECTIONS.map(([icon, title, body]) => (
          <View key={title} style={s.card}>
            <View style={s.head}>
              <Ionicons name={icon} size={20} color={colors.brandPrimary} />
              <Text style={s.h}>{t(title)}</Text>
            </View>
            <Text style={s.p}>{t(body)}</Text>
          </View>
        ))}
        <Pressable testID="support-email" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} style={s.mail}>
          <Ionicons name="mail" size={18} color={colors.onBrandPrimary} />
          <Text style={s.mailText}>{SUPPORT_EMAIL}</Text>
        </Pressable>
        <Pressable testID="support-privacy" onPress={() => router.push("/confidentialite")} style={s.link}>
          <Text style={s.linkText}>{t("legalPrivacy")}</Text>
        </Pressable>
        <Pressable testID="support-legal" onPress={() => router.push("/legal")} style={s.link}>
          <Text style={s.linkText}>{t("legalTerms")} · {t("legalNotice")}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md, maxWidth: 760, width: "100%", alignSelf: "center" },
  card: { gap: 6, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  h: { color: c.onSurface, fontSize: 15, fontWeight: "700" },
  p: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 20 },
  mail: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: 48, borderRadius: radius.pill, backgroundColor: c.brandPrimary },
  mailText: { color: c.onBrandPrimary, fontSize: 15, fontWeight: "700" },
  link: { minHeight: 40, justifyContent: "center", alignItems: "center" },
  linkText: { color: c.muted, fontSize: 13, textDecorationLine: "underline" },
}));
