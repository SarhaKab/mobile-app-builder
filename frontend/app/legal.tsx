import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { LEGAL, LEGAL_DATE, LegalDoc, Section } from "@/src/legal";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Conditions d'utilisation, confidentialité et mentions légales — page publique (sans connexion).
const TABS: { id: LegalDoc; label: TKey }[] = [
  { id: "terms", label: "legalTerms" },
  { id: "privacy", label: "legalPrivacy" },
  { id: "notice", label: "legalNotice" },
];

export function LegalSections({ sections }: { sections: Section[] }) {
  const s = useStyles();
  return (
    <>
      {sections.map((sec) => (
        <View key={sec.title} style={s.section}>
          <Text style={s.h}>{sec.title}</Text>
          {sec.paragraphs.map((p, i) => <Text key={i} style={s.p}>{p}</Text>)}
        </View>
      ))}
    </>
  );
}

export default function LegalPage() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<LegalDoc>(TABS.some((x) => x.id === params.tab) ? (params.tab as LegalDoc) : "terms");

  return (
    <View style={s.root} testID="legal-screen">
      <StackHeader title={t("legalTitle")} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={s.tabs}>
          {TABS.map((x) => (
            <Pressable key={x.id} testID={`legal-tab-${x.id}`} onPress={() => setTab(x.id)}
              style={[s.tab, tab === x.id && { backgroundColor: colors.surfaceTertiary }]}>
              <Text style={[s.tabText, tab === x.id && s.tabOn]} numberOfLines={1}>{t(x.label)}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={s.meta}>{t("legalVersion")} {LEGAL_DATE[lang]}</Text>
        <LegalSections sections={LEGAL[lang][tab]} />
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.sm, maxWidth: 760, width: "100%", alignSelf: "center" },
  tabs: { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  tab: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, paddingHorizontal: 6 },
  tabText: { color: c.muted, fontSize: 13, fontWeight: "600" },
  tabOn: { color: c.onSurface },
  meta: { color: c.muted, fontSize: 12, marginTop: spacing.xs },
  section: { marginTop: spacing.md, gap: 6 },
  h: { color: c.brandPrimary, fontSize: 16, fontWeight: "700" },
  p: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 21 },
}));
