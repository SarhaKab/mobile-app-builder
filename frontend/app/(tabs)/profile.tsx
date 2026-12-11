import Ionicons from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { GOALS } from "@/src/home";
import { Button, Chips } from "@/src/components/ui";
import { detectMarket, MARKETS } from "@/src/country";
import { confirmAsync, inform } from "@/src/dialogs";
import { deleteMyAccount } from "@/src/safety";
import { Lang, TKey, useI18n } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

export default function Profile() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user, updateProfile, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [out, setOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  if (!user) return null;

  // Suppression du compte (exigence App Store / Google Play) : confirmation explicite, puis déconnexion.
  const removeAccount = async () => {
    const ok = await confirmAsync(t("deleteTitle"), t("deleteWarning"), t("deleteConfirm"), t("cancel"), true);
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteMyAccount();
      inform(t("deleteDoneTitle"), t("deleteDone"));
      await logout();
    } catch (e: any) {
      inform(t("deleteTitle"), t(`delErr_${e?.message ?? "failed"}` as TKey) || t("delErr_failed"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={s.root} testID="profile-screen">
      <ScrollView contentContainerStyle={[s.content, { paddingTop: spacing.lg, paddingBottom: bottomChrome + spacing.lg }]}>
        <View style={s.top}>
          {user.picture ? <Image source={user.picture} style={s.avatar} /> : (
            <View style={[s.avatar, s.avatarFallback]}><Text style={s.initial}>{user.name[0]?.toUpperCase()}</Text></View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={s.name} testID="profile-name">{user.name}</Text>
            <Text style={s.email} testID="profile-email">{user.email}</Text>
            <Text style={s.role} testID="profile-role">{t(`role_${user.role}` as TKey)}</Text>
          </View>
        </View>

        {/* Photo de profil = selfie vérifié avec la pièce d'identité (Stripe Identity). */}
        <Pressable testID="profile-identity" onPress={() => router.push("/verification")} style={s.idRow}>
          <Ionicons name={user.identityVerified ? "checkmark-circle" : "id-card-outline"} size={20}
            color={user.identityVerified ? colors.success : colors.warning} />
          <Text style={[s.linkText, { flex: 1, color: user.identityVerified ? colors.success : colors.warning }]}>
            {t(user.identityVerified ? "idProfileDone" : "idProfileTodo")}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>

        <Chips testID="profile-goal" label={t("goal")} value={user.goal as any} onChange={(g) => updateProfile({ goal: g })}
          options={GOALS.map((v) => ({ value: v, label: t(`goal_${v}` as TKey) }))} />
        <Chips testID="profile-lang" label={t("language")} value={user.lang} onChange={(l: Lang) => updateProfile({ lang: l })}
          options={[{ value: "en", label: "English" }, { value: "es", label: "Español" }, { value: "fr", label: "Français" }]} />
        <Chips testID="profile-country" label={t("country")} value={user.market ?? detectMarket()} onChange={(m) => updateProfile({ market: m })}
          options={MARKETS.map((m) => ({ value: m, label: t(`country_${m}` as TKey) }))} />

        <View style={s.secure}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.success} />
          <Text style={s.secureText}>{t("security")}</Text>
        </View>
        <Button testID="profile-logout-button" variant="secondary" icon="log-out-outline" title={t("logout")} loading={out}
          onPress={async () => { setOut(true); await logout(); }} />
        <View style={s.links}>
          <Pressable testID="profile-blocked" onPress={() => router.push("/blocked")} style={s.link}>
            <Ionicons name="ban-outline" size={18} color={colors.muted} />
            <Text style={s.linkText}>{t("blockedTitle")}</Text>
          </Pressable>
          <Pressable testID="profile-legal" onPress={() => router.push("/legal")} style={s.link}>
            <Ionicons name="document-text-outline" size={18} color={colors.muted} />
            <Text style={s.linkText}>{t("legalTitle")}</Text>
          </Pressable>
          <Pressable testID="profile-delete-account" onPress={removeAccount} disabled={deleting} style={s.link}>
            <Ionicons name="trash-outline" size={18} color={colors.error} />
            <Text style={[s.linkText, { color: colors.error }]}>{deleting ? t("deleting") : t("deleteTitle")}</Text>
          </Pressable>
        </View>
        <Text style={s.brand}>KFIT · {t("by")}</Text>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.md, gap: spacing.lg },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: { backgroundColor: c.brandSecondary, alignItems: "center", justifyContent: "center" },
  initial: { color: c.onBrandSecondary, fontSize: 26, fontWeight: "700" },
  name: { color: c.onSurface, fontSize: 22, fontWeight: "700" },
  email: { color: c.muted, fontSize: 14 },
  role: { alignSelf: "flex-start", marginTop: 6, color: c.onBrandTertiary, backgroundColor: c.brandTertiary, fontSize: 11, fontWeight: "600", letterSpacing: 1, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, overflow: "hidden" },
  group: { borderRadius: radius.md, backgroundColor: c.surfaceSecondary, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 56 },
  rowText: { flex: 1, color: c.onSurface, fontSize: 15 },
  secure: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  idRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceSecondary },
  links: { gap: 2, marginTop: spacing.sm },
  link: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  linkText: { color: c.onSurfaceSecondary, fontSize: 14 },
  secureText: { color: c.muted, fontSize: 13 },
  brand: { color: c.muted, fontSize: 11, letterSpacing: 3, textAlign: "center" },
}));
