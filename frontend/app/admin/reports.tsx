import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { formatDateTime } from "@/src/client-data";
import { Button, Chips, ErrorText, Field, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { ContentReport, listReports, resolveReport } from "@/src/safety";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Administration FlexBridge — signalements de coachs et de vidéos envoyés par les utilisateurs.
// L'équipe ouvre la fiche concernée, agit (retrait de la vidéo, suspension du coach) puis clôt le signalement.
export default function AdminReports() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isStaff = user?.role === "admin" || user?.role === "support";
  const [open, setOpen] = useState(true);
  const [list, setList] = useState<ContentReport[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!isStaff) return;
    setList(null);
    try { setList(await listReports(open)); } catch { setList([]); setMsg({ ok: false, text: t("error") }); }
  }, [isStaff, open, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const decide = async (r: ContentReport, status: "in_review" | "resolved" | "rejected") => {
    const note = (notes[r.id] ?? "").trim();
    if (status !== "in_review" && !note) return setMsg({ ok: false, text: t("adminReasonRequired") });
    setBusy(r.id); setMsg(null);
    try { await resolveReport(r.id, status, note); setMsg({ ok: true, text: t("saved") }); await load(); }
    catch { setMsg({ ok: false, text: t("error") }); }
    finally { setBusy(null); }
  };

  if (!isStaff) {
    return <View style={s.root}><StackHeader title={t("adminReports")} /><Text style={s.empty}>{t("adminOnly")}</Text></View>;
  }

  return (
    <View style={s.root} testID="admin-reports-screen">
      <StackHeader title={t("adminReports")} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Chips testID="admin-reports-filter" label="" value={open ? "open" : "closed"} onChange={(v) => setOpen(v === "open")}
          options={[{ value: "open", label: t("reportsOpen") }, { value: "closed", label: t("reportsClosed") }]} />
        {msg && (msg.ok ? <Text style={s.ok}>{msg.text}</Text> : <ErrorText msg={msg.text} />)}
        {!list ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 24 }} /> : list.length === 0 ? (
          <Text style={s.empty} testID="admin-reports-empty">{t("reportsEmpty")}</Text>
        ) : list.map((r) => (
          <View key={r.id} style={s.card} testID={`admin-report-${r.id}`}>
            <Text style={s.title}>{t(r.target_type === "coach" ? "reportCoach" : "reportVideo")} · {r.target_name || "—"}</Text>
            <Text style={s.meta}>{t(`reportReason_${r.reason}` as TKey)} · {formatDateTime(r.created_at, lang)} · {t(`ticket_${r.status}` as TKey)}</Text>
            {!!r.details && <Text style={s.body}>{r.details}</Text>}
            {!!r.resolution && <Text style={s.meta}>{t("reportResolution")} : {r.resolution}</Text>}
            <Button testID={`admin-report-open-${r.id}`} variant="secondary" icon="open-outline" title={t("reportOpenTarget")}
              onPress={() => router.push((r.target_type === "coach" ? `/admin/coach?id=${r.target_id}` : `/video/${r.target_id}`) as any)} />
            {open && (
              <>
                <Field testID={`admin-report-note-${r.id}`} label={t("reportResolution")} value={notes[r.id] ?? ""}
                  onChangeText={(x) => setNotes({ ...notes, [r.id]: x })} multiline maxLength={2000} />
                <View style={s.row}>
                  {r.status === "open" && (
                    <View style={{ flex: 1 }}><Button testID={`admin-report-review-${r.id}`} variant="secondary" title={t("ticket_in_review")}
                      loading={busy === r.id} onPress={() => decide(r, "in_review")} /></View>
                  )}
                  <View style={{ flex: 1 }}><Button testID={`admin-report-resolve-${r.id}`} title={t("ticket_resolved")}
                    loading={busy === r.id} onPress={() => decide(r, "resolved")} /></View>
                  <View style={{ flex: 1 }}><Button testID={`admin-report-reject-${r.id}`} variant="secondary" title={t("ticket_rejected")}
                    loading={busy === r.id} onPress={() => decide(r, "rejected")} /></View>
                </View>
              </>
            )}
          </View>
        ))}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  empty: { color: c.muted, fontSize: 14, textAlign: "center", marginTop: spacing.xl },
  ok: { color: c.success, fontSize: 14, fontWeight: "600" },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  title: { color: c.onSurface, fontSize: 15, fontWeight: "700" },
  meta: { color: c.muted, fontSize: 12 },
  body: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", gap: spacing.sm },
}));
