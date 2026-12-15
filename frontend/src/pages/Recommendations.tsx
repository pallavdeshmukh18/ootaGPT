import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Sparkles,
  CalendarDays,
  Check,
  ShoppingBasket,
  RefreshCw,
  Info,
  Scale,
  Users,
  Utensils,
  ClipboardList,
} from "lucide-react";
import { toast } from "sonner";
import {
  Header,
  State,
  useData,
  Field,
  Badge,
  Confirm,
  MenuTable,
} from "../components/common";
import { Button } from "../components/ui/button";
import { api, number } from "../services/api";
import {
  days,
  meals,
  type Advice,
  type GeneratedSchedule,
  type Day,
} from "../types";
import {
  normalizeMenu,
  UNEXPLAINED_CHANGE_REASON,
} from "../../../backend/src/utils/menu";
import "./Recommendations.css";
const categories: Record<string, string> = {
  plate_waste: "Plate waste",
  surplus_waste: "Surplus waste",
  preparation_waste: "Preparation waste",
  inventory: "Inventory",
  menu: "Menu",
  general: "General",
};
const examples = [
  "Include more South Indian breakfast options.",
  "Avoid paneer this week.",
  "Use available potatoes and tomatoes first.",
  "Keep the current breakfast menu unchanged.",
];
const validStudents = (v: string) =>
  !v || (Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) <= 100000);
const timestamp = (v: string) =>
  new Date(v).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const sameMenu = (a: Day[], b: Day[]) =>
  days.every((day) =>
    meals.every((meal) => {
      const key = meal.toLowerCase() as "breakfast";
      return (
        normalizeMenu(a.find((d) => d.day === day)?.[key] ?? []) ===
        normalizeMenu(b.find((d) => d.day === day)?.[key] ?? [])
      );
    }),
  );
function Quantities({ result }: { result: Advice }) {
  const rows = result.quantityComparisons;
  return (
    <section className="card ai-compact-section">
      <div className="section-heading">
        <div>
          <h2>Recommended Cooking Quantities</h2>
          <p>
            Historical consumption with a configured buffer. A heuristic, not a
            trained prediction.
          </p>
        </div>
        <Utensils size={18} />
      </div>
      {rows?.length ? (
        <div className="table-scroll">
          <table className="ai-quantity-table">
            <thead>
              <tr>
                <th>Meal type</th>
                <th>Expected students</th>
                <th>
                  Historical prepared
                  <br />
                  (same attendance)
                </th>
                <th>Recommended</th>
                <th>Suggested adjustment</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q) => (
                <tr key={q.mealType}>
                  <td>
                    <b>{q.mealType}</b>
                    <small>{q.records} source records</small>
                  </td>
                  <td>{number(q.expectedStudents, 0)}</td>
                  <td>
                    {number(q.comparablePreparedKg, 2)} kg
                    <small>
                      Recorded average:{" "}
                      {number(q.historicalAveragePreparedKg, 2)} kg for{" "}
                      {number(q.historicalAverageStudents)} students
                    </small>
                  </td>
                  <td>
                    <b>{number(q.recommendedCookedFoodKg, 2)} kg</b>
                  </td>
                  <td>
                    {q.adjustmentKg < 0
                      ? "Reduce"
                      : q.adjustmentKg > 0
                        ? "Increase"
                        : "No change"}
                    {q.adjustmentKg !== 0 &&
                      ` ${number(Math.abs(q.adjustmentKg), 2)} kg`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : result.quantitySuggestions?.length ? (
        <>
          <p className="ai-notice">
            This older result has cooking suggestions but no comparable
            preparation snapshot. Regenerate the analysis to compare quantities
            at the same attendance.
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Meal</th>
                  <th>Students</th>
                  <th>Recommended quantity</th>
                </tr>
              </thead>
              <tbody>
                {result.quantitySuggestions.map((q) => (
                  <tr key={q.mealType}>
                    <td>{q.mealType}</td>
                    <td>{q.expectedStudents}</td>
                    <td>{number(q.recommendedCookedFoodKg, 2)} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="ai-notice">
          At least three historical records per meal with positive consumption
          are needed. No numerical estimates have been invented.
        </p>
      )}
    </section>
  );
}
function Purchases({
  items,
}: {
  items: { ingredient: string; reason: string }[];
}) {
  return (
    <>
      <ul className="ai-purchase-list">
        {items.map((p, i) => (
          <li key={i}>
            <b>{p.ingredient}</b>
            <span>{p.reason}</span>
          </li>
        ))}
      </ul>
      <p className="ai-small-note">
        Suggested ingredients only. Exact recipes and purchase quantities have
        not been verified.
      </p>
    </>
  );
}
function InventorySuggestions({ result }: { result: Advice }) {
  const inventory = result.inventoryOverview;
  return (
    <section className="card ai-compact-section">
      <div className="section-heading">
        <div>
          <h2>Inventory Recommendations</h2>
          <p>Recorded quantities and expiry dates at analysis time.</p>
        </div>
        <ShoppingBasket size={18} />
      </div>
      {inventory ? (
        <>
          <div className="ai-stock-grid">
            <div>
              <h3>Use soon</h3>
              {inventory.expiring.length ? (
                <ul className="ai-stock-list">
                  {inventory.expiring.map((i, n) => (
                    <li key={n}>
                      <b>{i.name}</b>
                      <span>
                        {number(i.quantity, 2)} {i.unit}
                      </span>
                      <small>Expires {i.expiryDate}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No usable stock is approaching expiry.</p>
              )}
            </div>
            <div>
              <h3>Available for planning</h3>
              {inventory.available.length ? (
                <ul className="ai-stock-list">
                  {inventory.available.map((i, n) => (
                    <li key={n}>
                      <b>{i.name}</b>
                      <span>
                        {number(i.quantity, 2)} {i.unit}
                      </span>
                      {i.expiryDate && <small>Expires {i.expiryDate}</small>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No other usable stock recorded.</p>
              )}
            </div>
          </div>
          {inventory.outOfStock.length > 0 && (
            <p className="ai-small-note">
              Out of stock: {inventory.outOfStock.map((i) => i.name).join(", ")}
              . Check requirements before replenishing.
            </p>
          )}
          {inventory.expiredCount > 0 && (
            <p className="ai-notice">
              {inventory.expiredCount} expired ingredient(s) excluded from
              usable inventory.
            </p>
          )}
        </>
      ) : (
        <p className="ai-notice">
          This older result has no saved inventory snapshot. Regenerate for
          current stock evidence.
        </p>
      )}
      {result.suggestedPurchases?.length > 0 && (
        <div className="ai-purchases">
          <h3>May need replenishment</h3>
          <Purchases items={result.suggestedPurchases} />
        </div>
      )}
    </section>
  );
}
export default function Recommendations() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "schedule" ? "schedule" : "insights";
  const insights = useData<Advice>("/recommendations/latest"),
    schedules = useData<GeneratedSchedule>("/recommendations/schedule/latest"),
    menu = useData<{ days: Day[] }>("/menu");
  const [generatedInsights, setGeneratedInsights] = useState<Advice | null>(
      null,
    ),
    [generatedSchedule, setGeneratedSchedule] =
      useState<GeneratedSchedule | null>(null);
  const r = generatedInsights ?? insights.data,
    s = generatedSchedule ?? schedules.data;
  const [insightExpected, setInsightExpected] = useState(""),
    [insightInstructions, setInsightInstructions] = useState(""),
    [scheduleExpected, setScheduleExpected] = useState(""),
    [instructions, setInstructions] = useState("");
  const [insightBusy, setInsightBusy] = useState(false),
    [scheduleBusy, setScheduleBusy] = useState(false),
    [insightError, setInsightError] = useState(""),
    [scheduleError, setScheduleError] = useState(""),
    [applying, setApplying] = useState(false),
    [appliedId, setAppliedId] = useState(""),
    [compare, setCompare] = useState(false),
    [comparisonSource, setComparisonSource] = useState("saved"),
    [revise, setRevise] = useState(true);
  const insightLock = useRef(false),
    scheduleLock = useRef(false),
    applyLock = useRef(false),
    scheduleEdited = useRef(false);
  useEffect(() => {
    if (schedules.data && !scheduleEdited.current) {
      setInstructions(schedules.data.additionalInstructions ?? "");
      setScheduleExpected(
        schedules.data.expectedStudents
          ? String(schedules.data.expectedStudents)
          : "",
      );
    }
  }, [schedules.data]);
  const switchTab = (value: string) =>
    setParams(value === "schedule" ? { tab: "schedule" } : {}, {
      replace: true,
    });
  async function generateInsights(e: FormEvent) {
    e.preventDefault();
    if (insightLock.current || !validStudents(insightExpected)) return;
    insightLock.current = true;
    setInsightBusy(true);
    setInsightError("");
    try {
      const result = await api<Advice>("/recommendations/generate", "POST", {
        ...(insightExpected
          ? { expectedStudents: Number(insightExpected) }
          : {}),
        additionalInstructions: insightInstructions,
      });
      setGeneratedInsights(result);
      toast.success("Recommendations generated");
    } catch (e) {
      setInsightError((e as Error).message);
      toast.error((e as Error).message);
    } finally {
      insightLock.current = false;
      setInsightBusy(false);
    }
  }
  async function generateTimetable(e: FormEvent) {
    e.preventDefault();
    if (scheduleLock.current || !validStudents(scheduleExpected)) return;
    scheduleLock.current = true;
    setScheduleBusy(true);
    setScheduleError("");
    try {
      const result = await api<GeneratedSchedule>(
        "/recommendations/schedule/generate",
        "POST",
        {
          ...(scheduleExpected
            ? { expectedStudents: Number(scheduleExpected) }
            : {}),
          additionalInstructions: instructions,
          ...(s && revise ? { previousScheduleId: s._id } : {}),
        },
      );
      setGeneratedSchedule(result);
      setRevise(true);
      setAppliedId("");
      toast.success("Schedule generated. Review before applying.");
    } catch (e) {
      setScheduleError((e as Error).message);
      toast.error((e as Error).message);
    } finally {
      scheduleLock.current = false;
      setScheduleBusy(false);
    }
  }
  async function applySchedule(id: string, kind: "schedule" | "insights") {
    if (applyLock.current) return;
    applyLock.current = true;
    setApplying(true);
    try {
      await api(
        `/recommendations/${kind === "schedule" ? "schedule/" : ""}${id}/apply`,
        "POST",
        { confirmed: true },
      );
      setAppliedId(id);
      setComparisonSource("saved");
      window.dispatchEvent(new Event("ootagpt:menu-updated"));
      toast.success("Active weekly menu updated");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      applyLock.current = false;
      setApplying(false);
    }
  }
  const activeChanged =
      !!s && !!menu.data && !sameMenu(s.activeMenuSnapshot, menu.data.days),
    matchesActive =
      !!s && !!menu.data && sameMenu(s.weeklyMenu, menu.data.days);
  const explainedChanges =
    s?.changes
      .filter((c) => c.reason !== UNEXPLAINED_CHANGE_REASON)
      .slice(0, 6) ?? [];
  const otherChanges =
    s?.changes.filter(
      (c) =>
        !explainedChanges.some(
          (e) => e.day === c.day && e.mealType === c.mealType,
        ),
    ) ?? [];
  const findings = r?.analysisOverview
    ? (r.keyFindings ?? r.insights ?? [])
    : (r?.insights ?? []);
  return (
    <div className="recommendations-page">
      <Header
        eyebrow="YOUR KITCHEN, WITH A LITTLE INTELLIGENCE"
        title="Better planning starts here"
        description="Review the evidence. Choose the actions. Build your next weekly timetable."
      >
        <Badge>AI-assisted planning</Badge>
      </Header>
      <div
        className="ai-tabs"
        role="tablist"
        aria-label="Recommendation workflows"
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            const next =
              e.key === "Home"
                ? "insights"
                : e.key === "End"
                  ? "schedule"
                  : tab === "insights"
                    ? "schedule"
                    : "insights";
            switchTab(next);
            document.getElementById(`tab-${next}`)?.focus();
          }
        }}
      >
        <button
          role="tab"
          id="tab-insights"
          aria-selected={tab === "insights"}
          aria-controls="panel-insights"
          tabIndex={tab === "insights" ? 0 : -1}
          onClick={() => switchTab("insights")}
        >
          <Sparkles size={17} />
          AI Insights
        </button>
        <button
          role="tab"
          id="tab-schedule"
          aria-selected={tab === "schedule"}
          aria-controls="panel-schedule"
          tabIndex={tab === "schedule" ? 0 : -1}
          onClick={() => switchTab("schedule")}
        >
          <CalendarDays size={17} />
          Generate Schedule
        </button>
      </div>
      {tab === "insights" ? (
        <div id="panel-insights" role="tabpanel" aria-labelledby="tab-insights">
          <form className="card ai-generator" onSubmit={generateInsights}>
            <div className="section-heading">
              <div>
                <h2>Turn recorded meals into practical actions</h2>
                <p>
                  Uses up to 30 days of waste records and your current pantry.
                  Numerical comparisons are calculated on the backend.
                </p>
              </div>
            </div>
            <div className="ai-input-grid">
              <Field label="Expected students per meal (optional)">
                <input
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  value={insightExpected}
                  onChange={(e) => setInsightExpected(e.target.value)}
                  placeholder="Historical average per meal"
                />
              </Field>
              <Field label="Analysis instructions (optional)">
                <textarea
                  maxLength={2000}
                  value={insightInstructions}
                  onChange={(e) => setInsightInstructions(e.target.value)}
                  aria-label="Analysis instructions (optional)"
                  placeholder="e.g. Focus on dinner surplus and weekend attendance"
                />
              </Field>
            </div>
            <div className="ai-generator-actions">
              <Button
                type="submit"
                disabled={insightBusy || !validStudents(insightExpected)}
              >
                {insightBusy ? (
                  <RefreshCw size={16} className="ai-spinning" />
                ) : (
                  <Sparkles size={16} />
                )}{" "}
                {insightBusy
                  ? "Analysing recorded meals…"
                  : r
                    ? "Regenerate recommendations"
                    : "Generate recommendations"}
              </Button>
              {r && <small>Saved {timestamp(r.createdAt)}</small>}
            </div>
            {insightError && (
              <p role="alert" className="error-text">
                {insightError}
              </p>
            )}
          </form>
          <State
            loading={insights.loading && !r}
            error={!r ? insights.error : undefined}
            retry={insights.reload}
          >
            {r ? (
              <>
                <section className="card ai-overview">
                  <div className="section-heading">
                    <div>
                      <h2>Analysis Overview</h2>
                      <p>
                        {r.dataRange?.from} – {r.dataRange?.to} · saved evidence
                        snapshot
                      </p>
                    </div>
                    <ClipboardList size={18} />
                  </div>
                  {r.analysisOverview ? (
                    <div className="ai-overview-metrics">
                      {[
                        {
                          label: "Recorded meals analysed",
                          value: number(r.analysisOverview.recordCount, 0),
                          icon: ClipboardList,
                        },
                        {
                          label: "Average students / meal",
                          value: r.analysisOverview.recordCount
                            ? number(r.analysisOverview.averageStudents)
                            : "—",
                          icon: Users,
                        },
                        {
                          label: "Cooked food wastage",
                          value: r.analysisOverview.recordCount
                            ? number(r.analysisOverview.wastePercentage) + "%"
                            : "—",
                          icon: Utensils,
                        },
                        {
                          label: "Total recorded waste",
                          value:
                            number(r.analysisOverview.totalWasteKg) + " kg",
                          icon: Scale,
                        },
                      ].map((m) => (
                        <div key={m.label}>
                          <span>
                            <m.icon size={15} />
                            {m.label}
                          </span>
                          <strong>{m.value}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="ai-notice">
                      Older saved analysis ·{" "}
                      {r.dataRange?.recordCount ?? "Unknown"} meal records.
                      Regenerate to save deterministic overview metrics and
                      cooking comparisons.
                    </p>
                  )}
                  {r.dataRange?.recordCount === 0 && (
                    <p className="ai-notice">
                      <Info size={15} />
                      No historical waste records were available. Waste-based
                      findings and quantity estimates cannot be supported;
                      inventory and menu suggestions may still be useful.
                    </p>
                  )}
                  <details className="ai-summary">
                    <summary>AI analysis summary</summary>
                    <p>{r.summary}</p>
                  </details>
                </section>
                <section className="card ai-compact-section">
                  <div className="section-heading">
                    <h2>Key Findings</h2>
                    <small>
                      {r.analysisOverview
                        ? "Calculated from recorded evidence"
                        : "Saved AI findings"}
                    </small>
                  </div>
                  {findings.length ? (
                    <div className="ai-findings">
                      {findings.slice(0, 3).map((f, i) => (
                        <article key={i}>
                          <span>{categories[f.category] ?? f.category}</span>
                          <h3>{f.title}</h3>
                          <p>{f.description}</p>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="ai-notice">
                      No significant findings are supported by the available
                      records.
                    </p>
                  )}
                </section>
                <section className="ai-actions-section">
                  <div className="section-heading">
                    <div>
                      <h2>Recommended Actions</h2>
                      <p>
                        AI suggestions for operator review, ordered by priority.
                      </p>
                    </div>
                  </div>
                  {r.recommendations.length ? (
                    <div className="ai-action-grid">
                      {[...r.recommendations]
                        .sort(
                          (a, b) =>
                            (({ high: 0, medium: 1, low: 2 })[
                              a.priority as "high"
                            ] ?? 3) -
                            ({ high: 0, medium: 1, low: 2 }[
                              b.priority as "high"
                            ] ?? 3),
                        )
                        .slice(0, 6)
                        .map((a, i) => (
                          <article className="card ai-action" key={i}>
                            <div className="ai-action-heading">
                              <span>
                                {categories[a.category] ?? a.category}
                              </span>
                              <Badge
                                tone={
                                  a.priority === "high" ? "orange" : "green"
                                }
                              >
                                {a.priority} priority
                              </Badge>
                            </div>
                            <h3>{a.title}</h3>
                            <p className="ai-action-evidence">
                              <b>Evidence</b>
                              {a.reason}
                            </p>
                            <p className="ai-action-step">
                              <b>Action</b>
                              {a.description}
                            </p>
                          </article>
                        ))}
                    </div>
                  ) : (
                    <p className="ai-notice">
                      No actionable recommendations were supported. Add meal
                      records or usable inventory, then generate again.
                    </p>
                  )}
                </section>
                <Quantities result={r} />
                <InventorySuggestions result={r} />
                {r.weeklyMenu?.length === 7 && (
                  <details className="card ai-legacy-menu">
                    <summary>Menu suggestion from this analysis</summary>
                    <p>
                      For a new timetable or a revision with custom
                      instructions, use Generate Schedule.
                    </p>
                    <MenuTable value={r.weeklyMenu} />
                    <Confirm
                      title="Replace your active weekly menu?"
                      description="The suggested timetable from this analysis will replace your active menu. Historical waste logs remain unchanged."
                      onConfirm={() => applySchedule(r._id, "insights")}
                    >
                      <Button variant="outline" disabled={applying}>
                        Apply suggested menu
                      </Button>
                    </Confirm>
                  </details>
                )}
              </>
            ) : (
              <div className="state">
                <Sparkles />
                <h3>Your kitchen has a story to tell</h3>
                <p>
                  Generate an analysis to see recorded evidence and practical
                  actions. You can generate a schedule independently in the
                  other tab.
                </p>
              </div>
            )}
          </State>
        </div>
      ) : (
        <div id="panel-schedule" role="tabpanel" aria-labelledby="tab-schedule">
          <form className="card ai-generator" onSubmit={generateTimetable}>
            <div className="section-heading">
              <div>
                <h2>
                  {s
                    ? "Refine your next weekly timetable"
                    : "Plan your next weekly timetable"}
                </h2>
                <p>
                  Uses the active menu, recorded waste and attendance, safe
                  grocery stock and your latest preferences. No prior analysis
                  is required.
                </p>
              </div>
            </div>
            <div className="ai-input-grid">
              <Field label="Expected students per meal (optional)">
                <input
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  placeholder="Historical average per meal"
                  value={scheduleExpected}
                  onChange={(e) => {
                    scheduleEdited.current = true;
                    setScheduleExpected(e.target.value);
                  }}
                />
              </Field>
              <Field label="Additional instructions">
                <textarea
                  maxLength={2000}
                  aria-label="Additional instructions"
                  placeholder="Describe any changes you want in the new mess schedule..."
                  value={instructions}
                  onChange={(e) => {
                    scheduleEdited.current = true;
                    setInstructions(e.target.value);
                  }}
                />
              </Field>
            </div>
            <div className="ai-examples" aria-label="Example instructions">
              {examples.map((example) => (
                <button
                  type="button"
                  key={example}
                  onClick={() => {
                    scheduleEdited.current = true;
                    setInstructions((previous) =>
                      previous.trim()
                        ? previous.trim() + "\n" + example
                        : example,
                    );
                  }}
                  disabled={
                    scheduleBusy ||
                    instructions.length + example.length + 1 > 2000
                  }
                >
                  {example}
                </button>
              ))}
            </div>
            {s && (
              <label className="ai-checkbox">
                <input
                  type="checkbox"
                  checked={revise}
                  onChange={(e) => setRevise(e.target.checked)}
                  disabled={scheduleBusy}
                />
                Use previous proposal as the revision baseline
              </label>
            )}
            <div className="ai-generator-actions">
              <Button
                type="submit"
                disabled={
                  scheduleBusy ||
                  (schedules.loading && !s) ||
                  !validStudents(scheduleExpected)
                }
              >
                {scheduleBusy ? (
                  <RefreshCw size={16} className="ai-spinning" />
                ) : (
                  <CalendarDays size={16} />
                )}{" "}
                {scheduleBusy
                  ? "Planning all seven days…"
                  : s && revise
                    ? "Regenerate Schedule"
                    : "Generate Schedule"}
              </Button>
              <small>
                {s && revise
                  ? "Your latest instructions revise the saved proposal."
                  : "Leave instructions empty to plan from the available data."}
              </small>
            </div>
            {scheduleBusy && (
              <p className="ai-small-note" role="status">
                Checking all 28 meal slots. Your previous schedule stays
                available while this runs.
              </p>
            )}
            {scheduleError && (
              <p role="alert" className="error-text">
                {scheduleError}
              </p>
            )}
          </form>
          <State
            loading={schedules.loading && !s}
            error={!s ? schedules.error : undefined}
            retry={schedules.reload}
          >
            {s ? (
              <>
                <section className="card ai-schedule-result">
                  <div className="section-heading">
                    <div>
                      <h2>Proposed Weekly Timetable</h2>
                      <p>
                        Generated {timestamp(s.createdAt)} ·{" "}
                        {s.previousScheduleId
                          ? "Revised proposal"
                          : "New proposal"}
                      </p>
                    </div>
                    <Confirm
                      title="Apply this schedule?"
                      description="Applying this schedule will replace the active weekly mess timetable. Historical waste logs will remain unchanged."
                      onConfirm={() => applySchedule(s._id, "schedule")}
                    >
                      <Button
                        disabled={applying || scheduleBusy || matchesActive}
                      >
                        <Check size={16} />
                        {applying
                          ? "Applying…"
                          : matchesActive
                            ? "Schedule applied"
                            : "Apply Schedule"}
                      </Button>
                    </Confirm>
                  </div>
                  <div className="ai-schedule-summary">
                    <span>
                      <b>{s.modifiedMeals}</b> modified meals
                    </span>
                    <span>
                      <b>{s.unchangedMeals}</b> unchanged meals
                    </span>
                    <small>
                      28 slots · compared with the active menu at generation
                    </small>
                  </div>
                  <p className="ai-schedule-description">{s.summary}</p>
                  {s.dataRange?.recordCount === 0 && (
                    <p className="ai-notice">
                      <Info size={15} />
                      This schedule was not informed by historical waste
                      records. It uses the menu, inventory and instructions
                      available at generation.
                    </p>
                  )}
                  {s.unmetConstraints.length > 0 && (
                    <div className="ai-unmet" role="note">
                      <h3>Instructions that could not be satisfied</h3>
                      <ul>
                        {s.unmetConstraints.map((v, i) => (
                          <li key={i}>{v}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {matchesActive || appliedId === s._id ? (
                    <p className="ai-applied" role="status">
                      <Check size={15} />
                      This proposal is now the active weekly menu.
                    </p>
                  ) : (
                    activeChanged && (
                      <p className="ai-notice">
                        The active menu has changed since this proposal was
                        generated. Use the comparison selector to inspect the
                        current active menu. Counts above refer to the saved
                        generation snapshot; review before replacing the current
                        timetable.
                      </p>
                    )
                  )}
                  <div className="ai-schedule-toolbar">
                    <div className="ai-comparison-controls">
                      <label className="ai-checkbox">
                        <input
                          type="checkbox"
                          checked={compare}
                          onChange={(e) => setCompare(e.target.checked)}
                        />
                        {comparisonSource === "current"
                          ? "Compare with current active menu"
                          : "Compare with active menu at generation"}
                      </label>
                      {activeChanged && !matchesActive && (
                        <select
                          aria-label="Menu comparison baseline"
                          value={comparisonSource}
                          onChange={(e) => setComparisonSource(e.target.value)}
                        >
                          <option value="saved">
                            Active menu at generation
                          </option>
                          <option value="current">Current active menu</option>
                        </select>
                      )}
                    </div>
                    <span>
                      <i />
                      Changed meal
                    </span>
                  </div>
                  <MenuTable
                    value={s.weeklyMenu}
                    comparison={
                      comparisonSource === "current" && menu.data
                        ? menu.data.days
                        : s.activeMenuSnapshot
                    }
                    showPrevious={compare}
                  />
                  <details className="ai-used-instructions">
                    <summary>Instructions used for this schedule</summary>
                    <p>
                      {s.additionalInstructions?.trim() ||
                        "No additional instructions. Planned using the available menu and inventory."}
                    </p>
                    {s.expectedStudents && (
                      <small>
                        Expected students: {s.expectedStudents} per meal.
                      </small>
                    )}
                  </details>
                </section>
                <section className="card ai-compact-section">
                  <div className="section-heading">
                    <h2>Key Changes</h2>
                    <small>Actual timetable differences</small>
                  </div>
                  {s.changes.length ? (
                    <>
                      <div className="ai-key-changes">
                        {explainedChanges.map((c, i) => (
                          <article key={i}>
                            <h3>
                              {c.day} · {c.mealType}
                            </h3>
                            <p>
                              <span>
                                {c.previousMenu.join(", ") || "No active meal"}
                              </span>{" "}
                              → <b>{c.suggestedMenu.join(", ")}</b>
                            </p>
                            <small>{c.reason}</small>
                          </article>
                        ))}
                      </div>
                      {explainedChanges.length === 0 && (
                        <p className="ai-notice">
                          {s.modifiedMeals} meal slots changed. The timetable
                          shows the actual differences; no additional change
                          explanations were supplied.
                        </p>
                      )}
                      {otherChanges.length > 0 && (
                        <details className="ai-more-changes">
                          <summary>
                            View {otherChanges.length} other modified meals
                          </summary>
                          {otherChanges.map((c, i) => (
                            <p key={i}>
                              <b>
                                {c.day} {c.mealType}:
                              </b>{" "}
                              {c.previousMenu.join(", ") || "No active meal"} →{" "}
                              {c.suggestedMenu.join(", ")}
                            </p>
                          ))}
                        </details>
                      )}
                    </>
                  ) : (
                    <p className="ai-notice">
                      No meal changes were needed. All 28 active meal slots are
                      retained.
                    </p>
                  )}
                </section>
                <section className="card ai-compact-section">
                  <h2>Suggested Grocery Purchases</h2>
                  {s.suggestedPurchases.length ? (
                    <Purchases items={s.suggestedPurchases} />
                  ) : (
                    <p className="ai-notice">
                      No additional ingredients were suggested. Exact recipe
                      needs and inventory sufficiency have not been verified.
                    </p>
                  )}
                </section>
              </>
            ) : (
              <div className="state">
                <CalendarDays />
                <h3>A fresh week, on your terms</h3>
                <p>
                  Add a preference or start with the current menu and pantry.
                  Generate a complete seven-day proposal, then review before
                  applying it.
                </p>
              </div>
            )}
          </State>
        </div>
      )}
    </div>
  );
}
