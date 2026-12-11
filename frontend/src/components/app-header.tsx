// En-tête commun des onglets, sur le modèle de Relève :
//   ☰ (menu de toutes les rubriques, selon le rôle) · titre · 🔔 notifications non lues · profil.
import Ionicons from "@react-native-vector-icons/ionicons";
import { Image } from "expo-image";
import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { IconName, Wordmark } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { unreadCount } from "@/src/notifications";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Entry = { icon: IconName; label: TKey; href: string };
type Section = { title: TKey; entries: Entry[] };

const POLL_MS = 30_000;

export function useMenuSections(): Section[] {
  const { user } = useAuth();
  if (!user) return [];
  const staff = user.role === "admin" || user.role === "support";
  const sections: Section[] = [
    { title: "menuMySpace", entries: [
      { icon: "home-outline", label: "home", href: "/(tabs)" },
      ...(!staff ? [{ icon: "search-outline" as IconName, label: "findCoach" as TKey, href: "/find-coach" }] : []),
      { icon: "calendar-outline", label: "bookingsTitle", href: "/booking" },
      { icon: "barbell-outline", label: "training", href: "/(tabs)/training" },
      { icon: "sparkles-outline", label: "coachTitle", href: "/(tabs)/coach" },
      { icon: "nutrition-outline", label: "nutritionTitle", href: "/nutrition" },
      { icon: "stats-chart-outline", label: "progressTitle", href: "/progress" },
      { icon: "time-outline", label: "workoutHistory", href: "/history" },
    ] },
  ];
  if (!staff) {
    sections.push({ title: "menuPro", entries: [
      { icon: "briefcase-outline", label: user.role === "coach" ? "proSpace" : "becomeCoach", href: "/pro" },
      ...(user.role === "coach" ? [
        { icon: "flash-outline" as IconName, label: "missionsTitle" as TKey, href: "/pro/missions" },
        { icon: "alarm-outline" as IconName, label: "proStepAvailability" as TKey, href: "/pro/availability" },
        { icon: "film-outline" as IconName, label: "myVideos" as TKey, href: "/pro/videos" },
        { icon: "wallet-outline" as IconName, label: "payTitle" as TKey, href: "/pro/payments" },
      ] : []),
    ] });
  } else {
    sections.push({ title: "menuTeam", entries: [
      { icon: "shield-checkmark-outline", label: "adminCoaches", href: "/admin/coaches" },
      { icon: "film-outline", label: "adminVideos", href: "/admin/videos" },
      { icon: "flag-outline", label: "adminReports", href: "/admin/reports" },
      ...(user.role === "admin" ? [{ icon: "settings-outline" as IconName, label: "adminContent" as TKey, href: "/admin" }] : []),
    ] });
  }
  sections.push({ title: "menuAccount", entries: [
    { icon: "person-outline", label: "profile", href: "/(tabs)/profile" },
    { icon: "notifications-outline", label: "notificationsTitle", href: "/notifications" },
    { icon: "lock-closed-outline", label: "privacyTitle", href: "/privacy" },
    { icon: "id-card-outline", label: "contactTitle", href: "/contact" },
    { icon: "help-circle-outline", label: "helpTitle", href: "/assistance" },
    { icon: "document-text-outline", label: "legalTitle", href: "/legal" },
  ] });
  return sections;
}

export function AppHeader() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const sections = useMenuSections();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(() => {
    if (user) unreadCount(user.user_id).then(setUnread).catch(() => {});
  }, [user]);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh, pathname]);

  const titles: Record<string, TKey> = { "/training": "training", "/coach": "coachTitle", "/profile": "profile" };
  const titleKey = titles[pathname];

  const go = (href: string) => { setOpen(false); router.push(href as any); };

  return (
    <View style={[s.bar, { paddingTop: insets.top }]} testID="app-header">
      <View style={s.row}>
        <Pressable testID="header-menu" accessibilityLabel={t("menu")} onPress={() => setOpen(true)} style={s.iconBtn} hitSlop={8}>
          <Ionicons name="menu" size={24} color={colors.onSurface} />
        </Pressable>
        <View style={s.center}>
          {titleKey ? <Text style={s.title} numberOfLines={1}>{t(titleKey)}</Text> : <Wordmark size={17} />}
        </View>
        <View style={s.right}>
          <Pressable testID="header-notifications" accessibilityLabel={t("notificationsTitle")} onPress={() => router.push("/notifications" as any)} style={s.iconBtn} hitSlop={6}>
            <Ionicons name="notifications-outline" size={22} color={colors.onSurface} />
            {unread > 0 && (
              <View style={s.badge} testID="header-unread"><Text style={s.badgeText}>{unread > 9 ? "9+" : unread}</Text></View>
            )}
          </Pressable>
          <Pressable testID="header-profile" accessibilityLabel={t("profile")} onPress={() => router.push("/(tabs)/profile" as any)} style={s.iconBtn} hitSlop={6}>
            {user?.picture ? <Image source={user.picture} style={s.avatar} /> : (
              <View style={[s.avatar, s.avatarFallback]}><Text style={s.initial}>{user?.name?.[0]?.toUpperCase() ?? "K"}</Text></View>
            )}
          </Pressable>
        </View>
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)} testID="header-menu-backdrop">
          <Animated.View entering={FadeIn.duration(150)} style={[s.panel, { marginTop: insets.top + 52 }]}>
            <Pressable onPress={() => {}}>
              <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ paddingVertical: spacing.sm }}>
                {sections.map((sec) => (
                  <View key={sec.title} style={s.section}>
                    <Text style={s.sectionTitle}>{t(sec.title).toUpperCase()}</Text>
                    {sec.entries.map((e) => (
                      <Pressable key={e.href} testID={`menu-${e.href.replace(/[^a-z]/g, "-")}`} onPress={() => go(e.href)}
                        style={({ pressed }) => [s.item, pressed && { backgroundColor: colors.surfaceTertiary }]}>
                        <Ionicons name={e.icon} size={19} color={colors.brandPrimary} />
                        <Text style={s.itemText}>{t(e.label)}</Text>
                        {e.href === "/notifications" && unread > 0 && <Text style={s.count}>{unread}</Text>}
                      </Pressable>
                    ))}
                  </View>
                ))}
                <Pressable testID="menu-logout" onPress={async () => { setOpen(false); await logout(); }}
                  style={({ pressed }) => [s.item, s.logout, pressed && { backgroundColor: colors.surfaceTertiary }]}>
                  <Ionicons name="log-out-outline" size={19} color={colors.error} />
                  <Text style={[s.itemText, { color: colors.error }]}>{t("logout")}</Text>
                </Pressable>
              </ScrollView>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bar: { backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.divider },
  row: { height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.sm },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  center: { flex: 1, alignItems: "center" },
  title: { color: c.onSurface, fontSize: 17, fontWeight: "700" },
  right: { flexDirection: "row", alignItems: "center" },
  badge: { position: "absolute", top: 6, right: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.error, alignItems: "center", justifyContent: "center" },
  badgeText: { color: c.onError, fontSize: 10, fontWeight: "700" },
  avatar: { width: 30, height: 30, borderRadius: 15 },
  avatarFallback: { backgroundColor: c.brandSecondary, alignItems: "center", justifyContent: "center" },
  initial: { color: c.onBrandSecondary, fontSize: 13, fontWeight: "700" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
  panel: { marginLeft: spacing.sm, width: 290, maxWidth: "88%", borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border, overflow: "hidden" },
  section: { paddingBottom: spacing.xs, marginBottom: spacing.xs, borderBottomWidth: 1, borderBottomColor: c.divider },
  sectionTitle: { color: c.muted, fontSize: 11, fontWeight: "600", letterSpacing: 1.5, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: 4 },
  item: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 44 },
  itemText: { flex: 1, color: c.onSurface, fontSize: 15 },
  count: { color: c.onError, backgroundColor: c.error, fontSize: 11, fontWeight: "700", minWidth: 20, textAlign: "center", paddingHorizontal: 5, paddingVertical: 1, borderRadius: radius.pill, overflow: "hidden" },
  logout: { marginTop: spacing.xs },
}));
