import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { CoachVideo, listVideosToReview, reviewVideo, ReviewStatus } from "@/src/coach-videos";
import { Button, Chips, ErrorText, Field, StackHeader } from "@/src/components/ui";
import { VideoPlayer } from "@/src/components/video-player";
import { loc } from "@/src/home";
import { TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Administration FlexBridge — validation des vidéos proposées par les coachs.
// La personne regarde la vidéo avant de décider ; un refus exige une note pour le coach.
export default function AdminVideos() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const isStaff = user?.role === "admin" || user?.role === "support";
  const [status, setStatus] = useState<ReviewStatus>("submitted");
  const [list, setList] = useState<CoachVideo[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!isStaff) return;
    setList(null);
    try { setList(await listVideosToReview(status)); } catch { setList([]); setMsg({ ok: false, text: t("error") }); }
  }, [isStaff, status, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const decide = async (v: CoachVideo, approve: boolean) => {
    const note = (notes[v.id] ?? "").trim();
    if (!approve && !note) return setMsg({ ok: false, text: t("adminReasonRequired") });
    setBusy(v.id); setMsg(null);
    try { await reviewVideo(v.id, approve, note || null); setMsg({ ok: true, text: t("adminVideoDone") }); await load(); }
    catch { setMsg({ ok: false, text: t("error") }); } finally { setBusy(null); }
  };

  if (!isStaff) {
    return (
      <View style={s.root} testID="admin-videos-denied">
        <StackHeader title={t("adminVideos")} />
        <Text style={s.denied}>{t("staffOnly")}</Text>
      </View>
    );
  }
  return (
    <View style={s.root} testID="admin-videos-screen">
      <StackHeader title={t("adminVideos")} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Chips testID="admin-videos-status" value={status} onChange={setStatus}
          options={(["submitted", "approved", "rejected"] as const).map((v) => ({ value: v, label: t(`vs_${v}` as TKey) }))} />
        {msg && (msg.ok ? <Text style={s.ok}>{msg.text}</Text> : <ErrorText msg={msg.text} />)}
        {!list ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 24 }} /> :
          list.length === 0 ? <Text style={s.meta} testID="admin-videos-empty">{t("adminVideosEmpty")}</Text> : list.map((v) => (
            <View key={v.id} style={s.card} testID={`admin-video-${v.id}`}>
              <Text style={s.title}>{loc(v.title, lang) || "—"}</Text>
              <Text style={s.meta}>
                {[v.coach?.display_name ? `${t("videoBy")} ${v.coach.display_name}` : null, v.level ? t(v.level as TKey) : null,
                  v.goal ? t(`goal_${v.goal}` as TKey) : null, v.content_language?.toUpperCase(),
                  v.duration_seconds ? `${Math.round(v.duration_seconds / 60) || 1} ${t("minutes")}` : null].filter(Boolean).join(" · ")}
              </Text>
              {!!v.template && (
                <View style={s.check} testID={`admin-video-template-${v.id}`}>
                  <Text style={s.checkTitle}>{t("adminVideoChecklist")}</Text>
                  <Text style={s.meta}>
                    {t("videoDuration")} : {Math.round(v.template.min_seconds / 60)}–{Math.round(v.template.max_seconds / 60)} {t("minutes")} · {t(`eqp_${v.template.equipment_policy}` as TKey)}
                  </Text>
                  {(v.template.content[lang] ?? v.template.content.fr ?? []).map((line) => <Text key={line} style={s.body}>☐ {line}</Text>)}
                  <Text style={s.meta}>
                    {t("videoEquipment")} : {v.equipment?.length ? v.equipment.map((e) => t(`eq_${e}` as TKey)).join(", ") : t("eqp_none")}
                  </Text>
                </View>
              )}
              {!!loc(v.description, lang) && <Text style={s.body}>{loc(v.description, lang)}</Text>}
              {!!v.review_note && <Text style={s.meta}>{t("proReason")} : {v.review_note}</Text>}
              {open === v.id && <VideoPlayer path={v.storage_path} />}
              <Pressable testID={`admin-video-watch-${v.id}`} onPress={() => setOpen(open === v.id ? null : v.id)} style={s.action}>
                <Text style={s.actionText}>{t(open === v.id ? "hidePreview" : "previewVideo")}</Text>
              </Pressable>
              {v.review_status === "submitted" && (
                <>
                  <Field testID={`admin-video-note-${v.id}`} label={t("adminVideoNote")} value={notes[v.id] ?? ""} multiline maxLength={1000}
                    onChangeText={(x) => setNotes({ ...notes, [v.id]: x })} />
                  <Button testID={`admin-video-approve-${v.id}`} title={t("adminVideoApprove")} icon="checkmark-circle-outline"
                    onPress={() => decide(v, true)} loading={busy === v.id} disabled={busy !== null} />
                  <Button testID={`admin-video-reject-${v.id}`} variant="secondary" title={t("adminVideoReject")}
                    onPress={() => decide(v, false)} disabled={busy !== null} />
                </>
              )}
              {v.review_status === "approved" && (
                <Button testID={`admin-video-unpublish-${v.id}`} variant="secondary" title={t("adminVideoReject")}
                  onPress={() => decide(v, false)} disabled={busy !== null} />
              )}
            </View>
          ))}
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  denied: { color: c.muted, textAlign: "center", marginTop: 40, paddingHorizontal: spacing.lg },
  content: { padding: spacing.md, gap: spacing.md },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  title: { color: c.onSurface, fontSize: 16, fontWeight: "600" },
  body: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 20 },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  action: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  actionText: { color: c.brandPrimary, fontSize: 14, fontWeight: "600" },
  ok: { color: c.success, fontSize: 14, fontWeight: "600" },
  check: { gap: 4, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: c.surfaceTertiary },
  checkTitle: { color: c.onSurface, fontSize: 13, fontWeight: "700" },
}));
