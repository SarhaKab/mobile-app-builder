import Ionicons from "@react-native-vector-icons/ionicons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { aiErrorKey, aiNutrition, latestNutritionPlan, NutritionPlan } from "@/src/ai";
import { useAuth } from "@/src/auth";
import { getAllergies, setAllergies } from "@/src/client-data";
import { ConsentCard, useConsent } from "@/src/components/consent";
import { Button, Chips, ErrorText, Field, SectionTitle, StackHeader } from "@/src/components/ui";
import { Goal, GOALS } from "@/src/home";
import { TKey, useI18n } from "@/src/i18n";
import { makeStyles, radius, spacing, useTheme } from "@/src/theme";

type Form = { goal: Goal; sex: string; age: string; weight: string; height: string; activity: string; diet: string };

// KFIT AI — suggestions nutritionnelles générales (fonction Supabase « ai-nutrition »).
// Données de santé : accord explicite demandé avant toute saisie. Réservé aux adultes. Avertissement affiché avec chaque plan.
export default function Nutrition() {
  const s = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { granted, grant } = useConsent("health_data");
  const [plan, setPlan] = useState<NutritionPlan | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [allergies, setAllergiesText] = useState("");
  const [f, setF] = useState<Form>({ goal: (user?.goal as Goal) ?? "fitness_recovery", sex: "male", age: "", weight: "", height: "", activity: "moderate", diet: "omnivore" });
  const set = (k: keyof Form) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const opts = (keys: string[]) => keys.map((k) => ({ value: k, label: t(k as TKey) }));

  useEffect(() => {
    if (!user || !granted) return;
    Promise.all([latestNutritionPlan(user.user_id), getAllergies(user.user_id)]).then(([last, al]) => {
      setPlan(last?.plan ?? null);
      setAllergiesText(al.join(", "));
      if (last?.input) {
        const i = last.input;
        setF((x) => ({
          ...x, ...(i.goal ? { goal: i.goal as Goal } : {}), ...(i.sex ? { sex: i.sex } : {}), ...(i.activity ? { activity: i.activity } : {}),
          ...(i.diet ? { diet: i.diet } : {}), age: i.age ? String(i.age) : "", weight: i.weight ? String(i.weight) : "", height: i.height ? String(i.height) : "",
        }));
      }
    }).catch(() => setPlan(null));
  }, [user, granted]);

  const generate = async () => {
    if (!user) return;
    const age = parseInt(f.age, 10), weight = parseFloat(f.weight.replace(",", ".")), height = parseFloat(f.height.replace(",", "."));
    if (age > 0 && age < 18) return setErr(t("adultsOnly"));
    if (!(age >= 18 && age < 100 && weight >= 30 && weight <= 300 && height >= 120 && height <= 230)) return setErr(t("required"));
    setErr(null); setLoading(true);
    try {
      const list = allergies.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 20).map((a) => a.slice(0, 60));
      await setAllergies(user.user_id, list);
      setPlan(await aiNutrition({ ...f, age, weight, height }));
      setEditing(false);
    } catch (e) {
      setErr(t(aiErrorKey(e) as TKey));
    } finally {
      setLoading(false);
    }
  };

  const showForm = plan === null || editing;
  const disclaimer = (
    <View style={s.disclaimer} testID="nutrition-disclaimer">
      <Ionicons name="information-circle-outline" size={18} color={colors.warning} />
      <Text style={s.disclaimerText}>{t("aiDisclaimer")}</Text>
    </View>
  );

  return (
    <View style={s.root} testID="nutrition-screen">
      <StackHeader title={t("nutritionTitle")} />
      {granted === false ? (
        <View style={s.content}><ConsentCard purpose="health_data" onGrant={grant} /></View>
      ) : granted === undefined || plan === undefined ? <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /> : (
        <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.lg }]}>
          {disclaimer}
          {showForm ? (
            <>
              <Chips testID="nutrition-goal" label={t("goal")} value={f.goal} onChange={set("goal")}
                options={GOALS.map((g) => ({ value: g, label: t(`goal_${g}` as TKey) }))} />
              <Chips testID="nutrition-sex" label={t("sex")} value={f.sex} onChange={set("sex")} options={opts(["male", "female"])} />
              <View style={s.row}>
                <View style={{ flex: 1 }}><Field testID="nutrition-age-input" label={t("age")} value={f.age} onChangeText={set("age")} keyboardType="number-pad" maxLength={2} /></View>
                <View style={{ flex: 1 }}><Field testID="nutrition-weight-input" label={t("weight")} value={f.weight} onChangeText={set("weight")} keyboardType="decimal-pad" maxLength={5} /></View>
                <View style={{ flex: 1 }}><Field testID="nutrition-height-input" label={t("height")} value={f.height} onChangeText={set("height")} keyboardType="number-pad" maxLength={3} /></View>
              </View>
              <Text style={s.muted}>{t("adultsOnly")}</Text>
              <Chips testID="nutrition-activity" label={t("activity")} value={f.activity} onChange={set("activity")} options={opts(["low", "moderate", "high"])} />
              <Chips testID="nutrition-diet" label={t("diet")} value={f.diet} onChange={set("diet")} options={opts(["omnivore", "vegetarian", "vegan"])} />
              <Field testID="nutrition-allergies-input" label={t("allergiesLabel")} value={allergies} onChangeText={setAllergiesText} maxLength={300} />
              <Text style={s.muted}>{t("allergiesHint")}</Text>
              <ErrorText msg={err} />
              <Button testID="nutrition-generate-button" icon="sparkles" title={loading ? t("generating") : t("generate")} onPress={generate} loading={loading} />
            </>
          ) : plan && (
            <>
              <View style={s.hero} testID="nutrition-plan-result">
                <Ionicons name="sparkles" size={20} color={colors.brandPrimary} />
                <Text style={s.kcal} testID="nutrition-calories">{plan.calories}</Text>
                <Text style={s.muted}>{t("kcal")} {t("perDay")}</Text>
                <Text style={s.summary}>{plan.summary}</Text>
              </View>
              <View style={s.row}>
                {([["protein", plan.protein], ["carbs", plan.carbs], ["fats", plan.fats]] as const).map(([k, v]) => (
                  <View key={k} style={s.macro}><Text style={s.macroVal}>{v} g</Text><Text style={s.muted}>{t(k)}</Text></View>
                ))}
              </View>
              <SectionTitle>{t("meals")}</SectionTitle>
              {plan.meals.map((m, i) => (
                <View key={i} style={s.card}>
                  <View style={s.mealHead}><Text style={s.mealName}>{m.name}</Text><Text style={s.muted}>{m.time} · {m.calories} {t("kcal")}</Text></View>
                  {m.items.map((it, j) => <Text key={j} style={s.item}>• {it}</Text>)}
                </View>
              ))}
              <SectionTitle>{t("tips")}</SectionTitle>
              {plan.tips.map((tip, i) => (
                <View key={i} style={s.tip}><Ionicons name="checkmark" size={16} color={colors.brandPrimary} /><Text style={s.item}>{tip}</Text></View>
              ))}
              <ErrorText msg={err} />
              <Button testID="nutrition-adjust-button" icon="options-outline" title={t("adjust")} onPress={() => setEditing(true)} />
            </>
          )}
        </KeyboardAwareScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.surface },
  content: { padding: spacing.md, gap: spacing.md },
  row: { flexDirection: "row", gap: spacing.sm },
  muted: { color: c.muted, fontSize: 13 },
  hero: { alignItems: "center", padding: spacing.lg, borderRadius: radius.lg, backgroundColor: c.surfaceSecondary, borderWidth: 1, borderColor: c.border, gap: 4 },
  kcal: { color: c.onSurface, fontSize: 44, fontWeight: "700" },
  summary: { color: c.onSurfaceSecondary, fontSize: 14, textAlign: "center", lineHeight: 20, marginTop: spacing.sm },
  macro: { flex: 1, padding: spacing.md, borderRadius: radius.md, backgroundColor: c.brandTertiary, alignItems: "center" },
  macroVal: { color: c.onSurface, fontSize: 18, fontWeight: "700" },
  card: { padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceSecondary, gap: 6 },
  mealHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  mealName: { color: c.onSurface, fontSize: 16, fontWeight: "600", flexShrink: 1 },
  item: { color: c.onSurfaceSecondary, fontSize: 14, lineHeight: 20, flex: 1 },
  tip: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  disclaimer: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.border },
  disclaimerText: { flex: 1, color: c.onSurfaceSecondary, fontSize: 12, lineHeight: 18 },
}));
