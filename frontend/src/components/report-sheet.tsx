// Fenêtre « Signaler » : motif, précisions facultatives et, pour un coach, possibilité de le bloquer.
import Ionicons from "@react-native-vector-icons/ionicons";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";

import { useAuth } from "@/src/auth";
import { Button, ErrorText, Field } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { blockUser, REPORT_REASONS, ReportReason, reportContent, ReportTarget } from "@/src/safety";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Props = {
  target: { type: ReportTarget; id: string; name: string; coachId?: string } | null;
  onClose: () => void;
  /** Appelé après le blocage d'un coach (pour le retirer de la liste affichée). */
  onBlocked?: (coachId: string) => void;
};

export function ReportSheet({ target, onClose, onBlocked }: Props) {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const close = () => { setReason(null); setDetails(""); setBlock(false); setErr(null); setDone(false); onClose(); };
  const coachId = target?.type === "coach" ? target.id : target?.coachId;

  const send = async () => {
    if (!user || !target) return;
    if (!reason) return setErr(t("reportPickReason"));
    setBusy(true); setErr(null);
    try {
      await reportContent(user.user_id, target.type, target.id, reason, details);
      if (block && coachId) { await blockUser(user.user_id, coachId); onBlocked?.(coachId); }
      setDone(true);
    } catch {
      setErr(t("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!target} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={s.backdrop} onPress={close}>
        <Pressable style={s.sheet} onPress={() => {}} testID="report-sheet">
          <ScrollView contentContainerStyle={{ gap: spacing.md }}>
            <View style={s.head}>
              <Ionicons name="flag-outline" size={20} color={colors.error} />
              <Text style={s.title} numberOfLines={2}>{t("reportTitle")} · {target?.name}</Text>
            </View>
            {done ? (
              <>
                <Text style={s.body} testID="report-sent">{t(block ? "reportSentBlocked" : "reportSent")}</Text>
                <Button testID="report-close" title={t("close")} onPress={close} />
              </>
            ) : (
              <>
                <Text style={s.body}>{t("reportIntro")}</Text>
                <View style={s.reasons}>
                  {REPORT_REASONS.map((r) => (
                    <Pressable key={r} testID={`report-reason-${r}`} onPress={() => setReason(r)} style={[s.reason, reason === r && s.reasonOn]}>
                      <Text style={[s.reasonText, reason === r && s.reasonTextOn]}>{t(`reportReason_${r}` as TKey)}</Text>
                    </Pressable>
                  ))}
                </View>
                <Field testID="report-details" label={t("reportDetails")} value={details} onChangeText={setDetails} multiline maxLength={2000} />
                {!!coachId && (
                  <Pressable testID="report-block" onPress={() => setBlock(!block)} style={s.blockRow} accessibilityRole="checkbox" accessibilityState={{ checked: block }}>
                    <Ionicons name={block ? "checkbox" : "square-outline"} size={22} color={block ? colors.brandPrimary : colors.muted} />
                    <Text style={s.blockText}>{t("reportAlsoBlock")}</Text>
                  </Pressable>
                )}
                <ErrorText msg={err} />
                <Button testID="report-submit" icon="flag-outline" title={t("reportSend")} onPress={send} loading={busy} />
                <Button testID="report-cancel" variant="secondary" title={t("cancel")} onPress={close} />
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
  sheet: { maxHeight: "88%", padding: spacing.lg, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { flex: 1, color: c.onSurface, fontSize: 17, fontWeight: "700" },
  body: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 20 },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  reason: { paddingHorizontal: 12, minHeight: 36, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: c.borderStrong },
  reasonOn: { backgroundColor: c.brandPrimary, borderColor: c.brandPrimary },
  reasonText: { color: c.onSurfaceSecondary, fontSize: 13 },
  reasonTextOn: { color: c.onBrandPrimary, fontWeight: "600" },
  blockRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 40 },
  blockText: { flex: 1, color: c.onSurface, fontSize: 14 },
}));
