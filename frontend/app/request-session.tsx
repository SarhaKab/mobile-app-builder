import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { requestSession, startTimesFor, WeeklySlot } from "@/src/booking-data";
import { formatMoney, hhmm, listSlots } from "@/src/coach";
import { Button, Chips, ErrorText, Field, StackHeader } from "@/src/components/ui";
import { TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

// Demander une séance à un coach : jour, heure (parmi ses disponibilités), durée, adresse.
// La base vérifie à nouveau le créneau et la zone avant de proposer la mission au coach.
const DURATIONS = [60, 90, 120, 30] as const;
const DAYS_AHEAD = 14;

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export default function RequestSession() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<{ coach: string; name: string; rate: string; currency: string; lat: string; lng: string }>();
  const rate = parseInt(p.rate ?? "0", 10);
  const [slots, setSlots] = useState<WeeklySlot[] | null>(null);
  const [duration, setDuration] = useState<string>("60");
  const [day, setDay] = useState<string | undefined>(undefined);
  const [time, setTime] = useState<string | undefined>(undefined);
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!p.coach) return;
    listSlots(p.coach).then(setSlots).catch(() => { setSlots([]); setMsg({ ok: false, text: t("error") }); });
  }, [p.coach, t]);

  const minutes = parseInt(duration, 10);
  const notBefore = useMemo(() => new Date(Date.now() + 60 * 60 * 1000), []);
  // Jours des deux prochaines semaines où le coach a au moins un horaire possible.
  const days = useMemo(() => {
    if (!slots) return [];
    const today = new Date();
    const out: Date[] = [];
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      if (startTimesFor(d, slots, minutes, notBefore).length > 0) out.push(d);
    }
    return out;
  }, [slots, minutes, notBefore]);
  const selectedDay = days.find((d) => dayKey(d) === day);
  const times = selectedDay && slots ? startTimesFor(selectedDay, slots, minutes, notBefore) : [];
  const start = times.find((d) => String(d.getTime()) === time);

  // Si le choix devient impossible (autre durée, autre jour), on le retire.
  useEffect(() => { if (day && !selectedDay) setDay(undefined); }, [day, selectedDay]);
  useEffect(() => { if (time && !start) setTime(undefined); }, [time, start]);

  const send = async () => {
    if (!user || !start || !p.coach) return;
    setBusy(true); setMsg(null);
    try {
      await requestSession({
        clientId: user.user_id, market: user.market || "fr", coachId: p.coach, startsAt: start, durationMinutes: minutes,
        address: address.trim() || null, note: note.trim() || null, lat: parseFloat(p.lat), lng: parseFloat(p.lng),
      });
      setMsg({ ok: true, text: t("requestSent") });
      setTimeout(() => router.replace("/booking" as any), 1500);
    } catch (e) {
      const code = (e as Error).message;
      setMsg({ ok: false, text: t(code === "coach_unavailable" ? "coachUnavailable" : code.includes("identity_verification_required") ? "idRequiredBooking" : "error") });
    } finally {
      setBusy(false);
    }
  };

  const dayLabel = (d: Date) => d.toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" });
  const timeLabel = (d: Date) => d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });

  return (
    <View style={s.root} testID="request-session-screen">
      <StackHeader title={t("requestTitle")} />
      {!slots ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /> : (
        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={s.card}>
            <Text style={s.name}>{p.name}</Text>
            <Text style={s.price}>{formatMoney(rate, p.currency)} {t("perHour")}</Text>
            {slots.length > 0 && (
              <>
                <Text style={s.label}>{t("coachAvailability")}</Text>
                {slots.map((x, i) => (
                  <Text key={i} style={s.meta}>{t(`day_${x.weekday}` as TKey)} · {hhmm(x.start_time)} – {hhmm(x.end_time)}</Text>
                ))}
              </>
            )}
          </View>

          <Chips testID="request-duration" label={t("chooseDuration")} value={duration} onChange={setDuration}
            options={DURATIONS.map((m) => ({ value: String(m), label: `${m} ${t("minutes")}` }))} />

          {days.length === 0 ? <Text style={s.meta} testID="request-no-day">{t("noSlotDay")}</Text> : (
            <Chips testID="request-day" label={t("chooseDay")} value={day} onChange={setDay}
              options={days.map((d) => ({ value: dayKey(d), label: dayLabel(d) }))} />
          )}

          {selectedDay && (
            <Chips testID="request-time" label={t("chooseTime")} value={time} onChange={setTime}
              options={times.map((d) => ({ value: String(d.getTime()), label: timeLabel(d) }))} />
          )}

          <Field testID="request-address" label={t("sessionAddress")} placeholder={t("sessionAddressHint")}
            value={address} onChangeText={setAddress} maxLength={300} />
          <Field testID="request-note" label={t("sessionNote")} value={note} onChangeText={setNote} maxLength={500} multiline />

          {start && (
            <View style={s.total} testID="request-total">
              <Text style={s.meta}>{t("sessionTotal")}</Text>
              <Text style={s.name}>{formatMoney(Math.round((rate * minutes) / 60), p.currency)}</Text>
            </View>
          )}

          {msg && (msg.ok ? <Text style={s.ok} testID="request-sent">{msg.text}</Text> : <ErrorText msg={msg.text} />)}
          {/* Identité vérifiée obligatoire avant la première demande (la base le vérifie aussi). */}
          {!user?.identityVerified ? (
            <View style={s.card} testID="request-identity-required">
              <Text style={s.label}>{t("idRequiredTitle")}</Text>
              <Text style={s.meta}>{t("idRequiredBooking")}</Text>
              <Button testID="request-verify" icon="shield-checkmark-outline" title={t("idStart")}
                onPress={() => router.push({ pathname: "/verification", params: { next: "1" } } as any)} />
            </View>
          ) : (
            <Button testID="request-send" icon="send-outline" title={t("sendRequest")} loading={busy}
              disabled={!start || address.trim().length < 4 || msg?.ok === true} onPress={send} />
          )}
        </KeyboardAwareScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.lg, gap: spacing.md },
  card: { gap: 4, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border },
  name: { color: c.onSurface, fontSize: 18, fontWeight: "700" },
  price: { color: c.brandPrimary, fontSize: 14, fontWeight: "600" },
  label: { color: c.onSurfaceTertiary, fontSize: 12, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", marginTop: spacing.sm },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  total: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceTertiary },
  ok: { color: c.success, fontSize: 14, fontWeight: "600" },
}));
