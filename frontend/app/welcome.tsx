import Ionicons from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Emblem, IconName, Wordmark } from "@/src/components/ui";
import { MARKET_IMAGE, MARKETS, useDeviceMarket } from "@/src/country";
import { LANGS, TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Accueil adapté au pays de l'utilisateur (deviné sur l'appareil, modifiable) : visuel, titre et promesse.
export default function Welcome() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang, setLang } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { market, setMarket } = useDeviceMarket();
  const [picking, setPicking] = useState(false);

  const features: [IconName, TKey, TKey][] = [
    ["play-circle-outline", "welcomeHome", "welcomeHomeSub"],
    ["people-outline", "welcomeOnDemand", "welcomeOnDemandSub"],
    ["sparkles-outline", "welcomeAi", "welcomeAiSub"],
    ["stats-chart-outline", "welcomeProgress", "welcomeProgressSub"],
  ];
  const register = () => router.push({ pathname: "/login", params: { mode: "register" } });

  return (
    <View style={s.root} testID="welcome-screen">
      <ScrollView bounces={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={s.hero}>
          <Image key={market} source={MARKET_IMAGE[market]} style={s.fill} contentFit="cover" transition={400} />
          <LinearGradient colors={[colors.overlay, "transparent", colors.surface]} locations={[0, 0.45, 1]} style={s.fill} />
          <View style={[s.top, { paddingTop: insets.top + spacing.md }]}>
            <View style={s.brandRow}><Emblem size={30} /><Wordmark size={20} /></View>
            <View style={s.langRow}>
              {LANGS.map((l) => (
                <Pressable key={l} testID={`welcome-lang-${l}`} onPress={() => setLang(l)} style={[s.lang, lang === l && s.langOn]}>
                  <Text style={[s.langText, lang === l && s.langTextOn]}>{l.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={s.countryWrap}>
            <Pressable testID="welcome-country" onPress={() => setPicking(!picking)} style={s.country}>
              <Ionicons name="location-outline" size={15} color={colors.onSurface} />
              <Text style={s.countryText}>{t(`country_${market}` as TKey)}</Text>
              <Ionicons name={picking ? "chevron-up" : "chevron-down"} size={14} color={colors.onSurface} />
            </Pressable>
            {picking && (
              <Animated.View entering={FadeIn.duration(150)} style={s.countryList}>
                {MARKETS.map((m) => (
                  <Pressable key={m} testID={`welcome-country-${m}`} onPress={() => { setMarket(m); setPicking(false); }}
                    style={[s.countryItem, m === market && { backgroundColor: colors.surfaceTertiary }]}>
                    <Text style={s.countryItemText}>{t(`country_${m}` as TKey)}</Text>
                    {m === market && <Ionicons name="checkmark" size={16} color={colors.brandPrimary} />}
                  </Pressable>
                ))}
              </Animated.View>
            )}
          </View>
        </View>

        <View style={[s.body, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Animated.Text key={`t-${market}-${lang}`} entering={FadeInDown.duration(500)} style={s.title} testID="welcome-title">
            {t(`welcomeTitle_${market}` as TKey)}
          </Animated.Text>
          <Text style={s.sub}>{t(`welcomeSub_${market}` as TKey)}</Text>

          <View style={s.grid}>
            {features.map(([icon, title, sub], i) => (
              <Animated.View key={title} entering={FadeInDown.delay(100 + i * 70)} style={s.card}>
                <View style={s.cardIcon}><Ionicons name={icon} size={20} color={colors.brandPrimary} /></View>
                <Text style={s.cardTitle} numberOfLines={1}>{t(title)}</Text>
                <Text style={s.cardSub} numberOfLines={2}>{t(sub)}</Text>
              </Animated.View>
            ))}
          </View>

          <View style={s.actions}>
            <Button testID="welcome-get-started-button" title={t("getStarted")} onPress={register} />
            <Button testID="welcome-login-button" variant="secondary" title={t("haveAccount")} onPress={() => router.push("/login")} />
            <Pressable testID="welcome-coach-link" onPress={register} style={s.coachLink} hitSlop={6}>
              <Ionicons name="briefcase-outline" size={15} color={colors.brandPrimary} />
              <Text style={s.coachText}>{t("welcomeCoachCta")}</Text>
            </Pressable>
          </View>
          <Text style={s.tagline}>{t("tagline")} · {t("by")}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  hero: { height: 340 },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.lg },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  langRow: { flexDirection: "row", backgroundColor: c.overlay, borderRadius: radius.pill, padding: 3 },
  lang: { paddingHorizontal: 10, height: 30, justifyContent: "center", borderRadius: radius.pill },
  langOn: { backgroundColor: c.onSurface },
  langText: { color: c.onSurface, fontSize: 12, fontWeight: "600" },
  langTextOn: { color: c.surface },
  countryWrap: { position: "absolute", left: spacing.lg, bottom: spacing.lg, zIndex: 2 },
  country: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, height: 34, borderRadius: radius.pill, backgroundColor: c.overlay, borderWidth: 1, borderColor: c.borderStrong },
  countryText: { color: c.onSurface, fontSize: 13, fontWeight: "600" },
  countryList: { position: "absolute", bottom: 40, left: 0, minWidth: 200, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border, overflow: "hidden" },
  countryItem: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 44 },
  countryItemText: { color: c.onSurface, fontSize: 14 },
  body: { flex: 1, paddingHorizontal: spacing.lg, gap: spacing.md },
  title: { color: c.onSurface, fontSize: 30, fontWeight: "700", lineHeight: 36 },
  sub: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22, marginTop: -4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  card: { width: "47%", flexGrow: 1, padding: spacing.md, gap: 4, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  cardIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.brandTertiary, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  cardTitle: { color: c.onSurface, fontSize: 13, fontWeight: "700", letterSpacing: 0.5 },
  cardSub: { color: c.muted, fontSize: 12, lineHeight: 16 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  coachLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 40 },
  coachText: { color: c.brandPrimary, fontSize: 14, fontWeight: "600" },
  tagline: { color: c.muted, fontSize: 10, letterSpacing: 2.5, textAlign: "center" },
}));
