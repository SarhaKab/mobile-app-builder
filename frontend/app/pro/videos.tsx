import Ionicons from "@react-native-vector-icons/ionicons";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { getCoach } from "@/src/coach";
import {
  checkVideo, CoachVideo, deleteMyVideo, Equipment, EQUIPMENT, listMyVideos, listTemplates, PickedVideo, submitVideo, updateMyVideo,
  VideoError, VideoMeta, VideoTemplate,
} from "@/src/coach-videos";
import { Button, Chips, ErrorText, Field, SectionTitle, StackHeader } from "@/src/components/ui";
import { VideoPlayer } from "@/src/components/video-player";
import { Goal, GOALS, loc } from "@/src/home";
import { Lang, TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Espace coach — vidéos proposées à KFIT HOME.
// Réservé aux coachs validés. Chaque vidéo reste invisible des clients tant que l'équipe KFIT ne l'a pas validée.
export default function ProVideos() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [approved, setApproved] = useState<boolean | undefined>(undefined);
  const [videos, setVideos] = useState<CoachVideo[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<CoachVideo | null>(null);
  const [templates, setTemplates] = useState<VideoTemplate[]>([]);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [description, setDescription] = useState("");
  const [goal, setGoal] = useState<Goal>("strengthening");
  const [videoLang, setVideoLang] = useState<Lang>(lang);
  const [file, setFile] = useState<PickedVideo | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const coach = await getCoach(user.user_id);
      const ok = coach?.status === "approved";
      setApproved(ok);
      if (ok) {
        const [list, tpls] = await Promise.all([listMyVideos(user.user_id), listTemplates()]);
        setVideos(list); setTemplates(tpls);
      }
    } catch {
      setApproved((a) => a ?? false); setMsg({ ok: false, text: t("error") });
    }
  }, [user, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const template = useMemo(() => templates.find((x) => x.id === templateId) ?? null, [templates, templateId]);
  const resetForm = () => { setEditing(null); setTemplateId(null); setEquipment([]); setDescription(""); setFile(null); setRights(false); };
  const minutes = (sec: number) => Math.round(sec / 60);
  const errText = (e: unknown) => {
    if (!(e instanceof VideoError)) return t("error");
    const text = t(`vidErr_${e.code}` as TKey);
    return template ? text.replace("{min}", String(minutes(template.min_seconds))).replace("{max}", String(minutes(template.max_seconds))) : text;
  };
  const chooseTemplate = (tpl: VideoTemplate) => {
    setTemplateId(tpl.id);
    // Matériel : rien pour « sans matériel », sinon le coach coche ce qu'il utilise réellement.
    setEquipment((cur) => (tpl.equipment_policy === "none" ? [] : cur.filter((x) => EQUIPMENT.includes(x))));
  };
  const toggleEquipment = (e: Equipment) => setEquipment((cur) => (cur.includes(e) ? cur.filter((x) => x !== e) : [...cur, e]));

  const pick = async () => {
    setMsg(null);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], allowsEditing: false, quality: 1 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    const picked: PickedVideo = { uri: a.uri, fileName: a.fileName, mimeType: a.mimeType, fileSize: a.fileSize, duration: a.duration };
    try { checkVideo(picked); setFile(picked); } catch (e) { setFile(null); setMsg({ ok: false, text: errText(e) }); }
  };

  const save = async () => {
    if (!user) return;
    setMsg(null);
    if (!template) return setMsg({ ok: false, text: t("vidErr_template") });
    const meta: VideoMeta = { template, equipment, description: description.trim().slice(0, 1000), lang: videoLang };
    setBusy("save");
    try {
      if (editing) {
        await updateMyVideo(editing, meta);
        setMsg({ ok: true, text: t("videoUpdated") });
      } else {
        if (!file) return setMsg({ ok: false, text: t("required") });
        if (!rights) return setMsg({ ok: false, text: t("rightsRequired") });
        await submitVideo(user.user_id, file, meta);
        setMsg({ ok: true, text: t("videoSubmitted") });
      }
      resetForm();
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (v: CoachVideo) => {
    setBusy(v.id); setMsg(null);
    try { await deleteMyVideo(v); if (editing?.id === v.id) resetForm(); await load(); }
    catch { setMsg({ ok: false, text: t("error") }); } finally { setBusy(null); }
  };

  const edit = (v: CoachVideo) => {
    const l = (v.content_language ?? lang) as Lang;
    setEditing(v); setVideoLang(l); setDescription(v.description[l] ?? loc(v.description, lang));
    if (v.goal) setGoal(v.goal);
    setTemplateId(v.template_id); setEquipment(v.equipment ?? []);
    setFile(null); setMsg(null);
  };

  const tone = (st: CoachVideo["review_status"]) => (st === "approved" ? colors.success : st === "rejected" ? colors.error : colors.warning);

  return (
    <View style={s.root} testID="pro-videos-screen">
      <StackHeader title={t("myVideos")} />
      {approved === undefined ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /> : !approved ? (
        <View style={s.content}><Text style={s.body} testID="pro-videos-locked">{t("videosNotApproved")}</Text></View>
      ) : (
        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Text style={s.body}>{t("videosIntro")}</Text>

          {videos.length === 0 ? <Text style={s.meta} testID="pro-videos-empty">{t("videosEmpty")}</Text> : videos.map((v) => (
            <View key={v.id} style={s.card} testID={`pro-video-${v.id}`}>
              <Text style={s.title}>{loc(v.title, lang) || "—"}</Text>
              <Text style={[s.status, { color: tone(v.review_status) }]}>{t(`vs_${v.review_status}` as TKey)}</Text>
              {!!v.review_note && <Text style={s.meta}>{t("proReason")} : {v.review_note}</Text>}
              {open === v.id && <VideoPlayer path={v.storage_path} />}
              <View style={s.actions}>
                <Pressable testID={`pro-video-preview-${v.id}`} onPress={() => setOpen(open === v.id ? null : v.id)} style={s.action}>
                  <Text style={s.actionText}>{t(open === v.id ? "hidePreview" : "previewVideo")}</Text>
                </Pressable>
                {!v.is_published && (
                  <>
                    <Pressable testID={`pro-video-edit-${v.id}`} onPress={() => edit(v)} style={s.action}>
                      <Text style={s.actionText}>{t("editVideo")}</Text>
                    </Pressable>
                    <Pressable testID={`pro-video-delete-${v.id}`} onPress={() => remove(v)} disabled={busy !== null} style={s.action}>
                      {busy === v.id ? <ActivityIndicator color={colors.error} /> : <Text style={[s.actionText, { color: colors.error }]}>{t("deleteVideo")}</Text>}
                    </Pressable>
                  </>
                )}
              </View>
            </View>
          ))}

          <SectionTitle>{editing ? t("editVideo") : t("addVideo")}</SectionTitle>
          <Text style={s.meta}>{t("videoCatalogueHint")}</Text>
          <Chips testID="pro-video-goal" label={t("videoRubric")} value={goal} onChange={(g) => { setGoal(g); setTemplateId(null); }}
            options={GOALS.map((g) => ({ value: g, label: t(`goal_${g}` as TKey) }))} />

          <Text style={s.label}>{t("videoTemplate")}</Text>
          {templates.filter((x) => x.goal === goal).map((tpl) => {
            const on = tpl.id === templateId;
            return (
              <Pressable key={tpl.id} testID={`pro-video-template-${tpl.slug}`} onPress={() => chooseTemplate(tpl)}
                style={({ pressed }) => [s.tpl, on && s.tplOn, pressed && { opacity: 0.85 }]}>
                <View style={s.tplHead}>
                  <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? colors.brandPrimary : colors.muted} />
                  <Text style={s.tplTitle}>{loc(tpl.title, lang)}</Text>
                </View>
                <Text style={s.tplMeta}>
                  {t(tpl.level as TKey)} · {minutes(tpl.min_seconds)}–{minutes(tpl.max_seconds)} {t("minutes")} · {t(`eqp_${tpl.equipment_policy}` as TKey)}
                </Text>
                {on && (
                  <View style={s.expected} testID="pro-video-expected">
                    <Text style={s.label}>{t("videoExpected")}</Text>
                    {(tpl.content[lang] ?? tpl.content.fr ?? []).map((line) => (
                      <View key={line} style={s.expLine}>
                        <Ionicons name="checkmark-circle-outline" size={16} color={colors.brandPrimary} />
                        <Text style={s.expText}>{line}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Pressable>
            );
          })}

          {template && (
            template.equipment_policy === "none" ? (
              <Text style={s.meta} testID="pro-video-no-equipment">{t("eqNoneAllowed")}</Text>
            ) : (
              <View style={{ gap: spacing.sm }}>
                <Text style={s.label}>{t("videoEquipment")} · {t(`eqp_${template.equipment_policy}` as TKey)}</Text>
                <View style={s.eqWrap}>
                  {[...template.suggested_equipment, ...EQUIPMENT.filter((e) => !template.suggested_equipment.includes(e))].map((e) => {
                    const on = equipment.includes(e);
                    return (
                      <Pressable key={e} testID={`pro-video-eq-${e}`} onPress={() => toggleEquipment(e)} style={[s.eq, on && s.eqOn]}>
                        <Text style={[s.eqText, on && s.eqTextOn]}>{t(`eq_${e}` as TKey)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {template.equipment_policy === "required" && equipment.length === 0 && <Text style={s.meta}>{t("eqPickRequired")}</Text>}
              </View>
            )
          )}

          <Chips testID="pro-video-lang" label={t("videoLanguage")} value={videoLang} onChange={setVideoLang}
            options={[{ value: "fr", label: "Français" }, { value: "en", label: "English" }, { value: "es", label: "Español" }]} />
          <Field testID="pro-video-description" label={t("videoDescription")} value={description} onChangeText={setDescription} multiline maxLength={1000} />

          {!editing && (
            <>
              <Button testID="pro-video-pick" variant="secondary" icon="film-outline" title={t(file ? "changeVideo" : "pickVideo")} onPress={pick} disabled={busy !== null} />
              {file && (
                <Text style={s.meta} testID="pro-video-selected">
                  ✓ {t("videoSelected")}{file.duration ? ` · ${Math.round(file.duration / 60000) || 1} min` : ""}{file.fileSize ? ` · ${Math.round(file.fileSize / 1048576)} Mo` : ""}
                </Text>
              )}
              <Text style={s.meta}>{t("videoLimits")}</Text>
              <Pressable testID="pro-video-rights" onPress={() => setRights(!rights)} style={s.check}>
                <Ionicons name={rights ? "checkbox" : "square-outline"} size={22} color={rights ? colors.brandPrimary : colors.muted} />
                <Text style={s.checkText}>{t("rightsText")}</Text>
              </Pressable>
            </>
          )}

          {msg && (msg.ok ? <Text style={s.ok} testID="pro-video-message">{msg.text}</Text> : <ErrorText msg={msg.text} />)}
          {busy === "save" && !editing && <Text style={s.meta}>{t("uploading")}</Text>}
          <Button testID="pro-video-submit" icon="cloud-upload-outline" title={t(editing ? "saveVideo" : "submitVideo")} onPress={save}
            loading={busy === "save"} disabled={busy !== null} />
          {editing && <Button testID="pro-video-cancel-edit" variant="ghost" title={t("cancel")} onPress={resetForm} />}
        </KeyboardAwareScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { color: c.onSurfaceSecondary, fontSize: 15, lineHeight: 22 },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  card: { gap: 6, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  title: { color: c.onSurface, fontSize: 16, fontWeight: "600" },
  status: { fontSize: 13, fontWeight: "600" },
  actions: { flexDirection: "row", gap: spacing.md },
  action: { minHeight: 44, justifyContent: "center" },
  actionText: { color: c.brandPrimary, fontSize: 14, fontWeight: "600" },
  check: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", paddingVertical: spacing.xs },
  checkText: { flex: 1, color: c.onSurfaceSecondary, fontSize: 13, lineHeight: 19 },
  ok: { color: c.success, fontSize: 14, fontWeight: "600" },
  label: { color: c.onSurfaceSecondary, fontSize: 13, fontWeight: "600" },
  tpl: { gap: 6, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  tplOn: { borderColor: c.brandPrimary, backgroundColor: c.brandTertiary },
  tplHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  tplTitle: { flex: 1, color: c.onSurface, fontSize: 15, fontWeight: "600", lineHeight: 20 },
  tplMeta: { color: c.muted, fontSize: 12, marginLeft: 28 },
  expected: { gap: 6, marginTop: spacing.xs, marginLeft: 28 },
  expLine: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
  expText: { flex: 1, color: c.onSurfaceSecondary, fontSize: 13, lineHeight: 18 },
  eqWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  eq: { paddingHorizontal: 12, minHeight: 36, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: c.borderStrong },
  eqOn: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  eqText: { color: c.onSurfaceSecondary, fontSize: 13 },
  eqTextOn: { color: c.onBrandPrimary, fontWeight: "600" },
}));
