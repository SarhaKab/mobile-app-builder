import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { ErrorText, StackHeader } from "@/src/components/ui";
import { useI18n } from "@/src/i18n";
import { listBlocked, unblockUser } from "@/src/safety";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Coachs bloqués : ils n'apparaissent plus dans les recherches et ne reçoivent plus vos demandes.
export default function Blocked() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<{ id: string; name: string }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try { setList(await listBlocked(user.user_id)); setErr(null); } catch { setErr(t("error")); setList((l) => l ?? []); }
  }, [user, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const unblock = async (id: string) => {
    if (!user) return;
    try { await unblockUser(user.user_id, id); await load(); } catch { setErr(t("error")); }
  };

  return (
    <View style={s.root} testID="blocked-screen">
      <StackHeader title={t("blockedTitle")} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={s.body}>{t("blockedIntro")}</Text>
        <ErrorText msg={err} />
        {!list ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 24 }} /> : list.length === 0 ? (
          <Text style={s.empty} testID="blocked-empty">{t("blockedEmpty")}</Text>
        ) : list.map((b) => (
          <View key={b.id} style={s.row} testID={`blocked-${b.id}`}>
            <Ionicons name="ban-outline" size={20} color={colors.muted} />
            <Text style={s.name}>{b.name}</Text>
            <Pressable testID={`unblock-${b.id}`} onPress={() => unblock(b.id)} style={s.btn} hitSlop={6}>
              <Text style={s.btnText}>{t("unblock")}</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 20 },
  empty: { color: c.muted, fontSize: 14, textAlign: "center", marginTop: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  name: { flex: 1, color: c.onSurface, fontSize: 15, fontWeight: "600" },
  btn: { paddingHorizontal: 12, minHeight: 34, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: c.borderStrong },
  btnText: { color: c.onSurface, fontSize: 13, fontWeight: "600" },
}));
