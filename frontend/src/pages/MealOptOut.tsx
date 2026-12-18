import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Users,
  UserMinus,
  UserCheck,
  UtensilsCrossed,
  Scale,
  RotateCcw,
  Trash2,
  CheckCircle2,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Header, Field, Badge, useData } from "../components/common";
import { Button } from "../components/ui/button";
import { today, number } from "../services/api";
import { days, meals, type Day } from "../types";

type OptOutRecord = {
  id: string;
  studentName: string;
  rollNo: string;
  date: string;
  mealType: string;
  reason: string;
  createdAt: string;
};

const STORAGE_KEY = "ootagpt_meal_opt_outs_v1";
const STRENGTH_KEY = "ootagpt_total_students_v1";

const REASONS = [
  "Eating outside",
  "Going home / Weekend",
  "Late class / Lab",
  "Fasting / Dietary",
  "Outstation / Travel",
  "Other",
];

const REASON_COLORS = [
  "#244d32",
  "#8fbf57",
  "#d9ad75",
  "#729c85",
  "#c2ef7b",
  "#a3b19b",
];

const SEED_NAMES = [
  ["Aarav Sharma", "B-204"],
  ["Diya Nair", "G-112"],
  ["Rohan Kulkarni", "B-309"],
  ["Sneha Reddy", "G-218"],
  ["Kabir Mehta", "B-115"],
  ["Ananya Iyer", "G-305"],
  ["Vikram Joshi", "B-402"],
  ["Meera Krishnan", "G-108"],
  ["Siddharth Rao", "B-221"],
  ["Priya Menon", "G-411"],
  ["Arjun Verma", "B-118"],
  ["Kavya Shetty", "G-224"],
];

function buildInitialRecords(dateStr: string): OptOutRecord[] {
  const counts: Record<string, number> = {
    Breakfast: 38,
    Lunch: 54,
    Snacks: 76,
    Dinner: 46,
  };
  const list: OptOutRecord[] = [];
  let idx = 0;
  for (const meal of meals) {
    const target = counts[meal] || 40;
    for (let i = 0; i < target; i++) {
      const [baseName, room] = SEED_NAMES[idx % SEED_NAMES.length];
      list.push({
        id: `seed-${meal}-${i}`,
        studentName: i < SEED_NAMES.length ? baseName : `${baseName} (${i + 1})`,
        rollNo: `${room}-${100 + idx}`,
        date: dateStr,
        mealType: meal,
        reason: REASONS[(idx + i) % REASONS.length],
        createdAt: new Date(Date.now() - (idx + 1) * 600000).toISOString(),
      });
      idx++;
    }
  }
  return list;
}

export default function MealOptOut() {
  const currentToday = today();
  const menu = useData<{ days: Day[] }>("/menu");

  const [totalStudents, setTotalStudents] = useState<number>(() => {
    const saved = localStorage.getItem(STRENGTH_KEY);
    const parsed = saved ? Number(saved) : 420;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 420;
  });

  const [records, setRecords] = useState<OptOutRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore corrupt storage
    }
    return buildInitialRecords(currentToday);
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }, [records]);

  useEffect(() => {
    localStorage.setItem(STRENGTH_KEY, String(totalStudents));
  }, [totalStudents]);

  const [selectedDate, setSelectedDate] = useState(currentToday);
  const [selectedMeal, setSelectedMeal] = useState<string>("Lunch");
  const [studentName, setStudentName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [reason, setReason] = useState(REASONS[0]);
  const [filterMeal, setFilterMeal] = useState<string>("All");

  // Resolve dishes for selected date & meal from the active weekly menu
  const mealDishes = useMemo(() => {
    if (!menu.data?.days?.length || !selectedDate) return [];
    const dayIndex = (new Date(selectedDate + "T12:00:00Z").getUTCDay() + 6) % 7;
    const dayName = days[dayIndex];
    const dayRow = menu.data.days.find((d) => d.day === dayName);
    if (!dayRow) return [];
    return (
      dayRow[
        selectedMeal.toLowerCase() as "breakfast" | "lunch" | "snacks" | "dinner"
      ] || []
    );
  }, [menu.data, selectedDate, selectedMeal]);

  const dateRecords = useMemo(
    () => records.filter((r) => r.date === selectedDate),
    [records, selectedDate],
  );

  const selectedMealOptOuts = useMemo(
    () => dateRecords.filter((r) => r.mealType === selectedMeal),
    [dateRecords, selectedMeal],
  );

  const optedOutCount = Math.min(selectedMealOptOuts.length, totalStudents);
  const eatingCount = Math.max(0, totalStudents - optedOutCount);
  const optOutPct = totalStudents ? (optedOutCount / totalStudents) * 100 : 0;
  const estFoodSavedKg = optedOutCount * 0.35; // ~350g cooked food per student-meal

  const mealChartData = useMemo(
    () =>
      meals.map((m) => {
        const skipped = Math.min(
          dateRecords.filter((r) => r.mealType === m).length,
          totalStudents,
        );
        const eating = Math.max(0, totalStudents - skipped);
        return {
          name: m,
          Eating: eating,
          "Not Having Meal": skipped,
          pct: totalStudents ? (skipped / totalStudents) * 100 : 0,
        };
      }),
    [dateRecords, totalStudents],
  );

  const reasonData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of selectedMealOptOuts) {
      map.set(r.reason, (map.get(r.reason) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [selectedMealOptOuts]);

  const visibleRoster = useMemo(() => {
    const list =
      filterMeal === "All"
        ? dateRecords
        : dateRecords.filter((r) => r.mealType === filterMeal);
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [dateRecords, filterMeal]);

  function handleOptOut(e: FormEvent) {
    e.preventDefault();
    const cleanName = studentName.trim();
    const cleanRoll = rollNo.trim();
    if (!cleanName || !cleanRoll) {
      toast.error("Please enter your name and room / roll number.");
      return;
    }
    const existing = records.find(
      (r) =>
        r.date === selectedDate &&
        r.mealType === selectedMeal &&
        r.rollNo.toLowerCase() === cleanRoll.toLowerCase(),
    );
    if (existing) {
      toast.info(
        `${cleanName} (${cleanRoll}) is already marked as not having ${selectedMeal}.`,
      );
      return;
    }
    const entry: OptOutRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      studentName: cleanName,
      rollNo: cleanRoll,
      date: selectedDate,
      mealType: selectedMeal,
      reason,
      createdAt: new Date().toISOString(),
    };
    setRecords((prev) => [entry, ...prev]);
    setStudentName("");
    setRollNo("");
    toast.success(
      `Marked "${cleanName}" as NOT having ${selectedMeal} on ${selectedDate}. Kitchen headcount updated!`,
    );
  }

  function removeOptOut(id: string) {
    setRecords((prev) => prev.filter((r) => r.id !== id));
    toast.success("Student marked as eating again.");
  }

  function resetDemoData() {
    setRecords(buildInitialRecords(currentToday));
    setSelectedDate(currentToday);
    setTotalStudents(420);
    toast.success("Reset to default campus demo attendance.");
  }

  return (
    <div>
      <Header
        eyebrow="STUDENT MEAL CHOICE"
        title="Skip a meal, save a plate."
        description="Students can independently mark when they are not having a meal so the kitchen knows the exact headcount."
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label
            htmlFor="total-strength"
            style={{ fontSize: 12, color: "#627a50", fontWeight: 500 }}
          >
            Total students:
          </label>
          <input
            id="total-strength"
            type="number"
            min={10}
            max={10000}
            value={totalStudents}
            onChange={(e) =>
              setTotalStudents(Math.max(1, Number(e.target.value) || 1))
            }
            style={{ width: 92, padding: "8px 10px" }}
          />
        </div>
        <Button variant="outline" onClick={resetDemoData}>
          <RotateCcw size={15} />
          Reset demo
        </Button>
      </Header>

      <section className="card">
        <div className="section-heading">
          <div>
            <h2>I’m not having this meal</h2>
            <p>
              Select your meal and submit your choice. Headcount and kitchen
              prep estimates update immediately.
            </p>
          </div>
          <Badge tone="green">
            <CheckCircle2 size={13} style={{ marginRight: 4 }} />
            Live student portal
          </Badge>
        </div>

        <form onSubmit={handleOptOut}>
          <div className="form-grid">
            <Field label="Meal date">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                required
              />
            </Field>
            <Field label="Meal">
              <select
                value={selectedMeal}
                onChange={(e) => setSelectedMeal(e.target.value)}
              >
                {meals.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Student name">
              <input
                type="text"
                placeholder="e.g. Aarav Sharma"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                maxLength={60}
                required
              />
            </Field>
            <Field label="Roll no. / Hostel room">
              <input
                type="text"
                placeholder="e.g. B-204"
                value={rollNo}
                onChange={(e) => setRollNo(e.target.value)}
                maxLength={30}
                required
              />
            </Field>
            <Field label="Reason (optional)">
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {mealDishes.length > 0 && (
            <div
              style={{
                marginTop: 14,
                padding: "12px 14px",
                borderRadius: 10,
                background: "#f5f7f0",
                border: "1px solid #e1e7d8",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span
                style={{ fontSize: 12, fontWeight: 600, color: "#506747" }}
              >
                Menu for {selectedMeal}:
              </span>
              {mealDishes.map((dish, i) => (
                <span className="dish" key={i}>
                  {dish}
                </span>
              ))}
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            <Button type="submit">
              <UtensilsCrossed size={16} />
              Mark: I’m not having {selectedMeal}
            </Button>
          </div>
        </form>
      </section>

      <div className="stats">
        <article className="stat">
          <div className="stat-top">
            Total registered students
            <span className="stat-icon">
              <Users size={18} />
            </span>
          </div>
          <strong>{number(totalStudents, 0)}</strong>
          <p>Active mess subscribers</p>
        </article>
        <article className="stat stat-featured">
          <div className="stat-top">
            Expected to eat ({selectedMeal})
            <span className="stat-icon">
              <UserCheck size={18} />
            </span>
          </div>
          <strong>
            {number(eatingCount, 0)}
            <small> ({number(100 - optOutPct, 1)}%)</small>
          </strong>
          <p>Confirmed headcount for kitchen prep</p>
        </article>
        <article className="stat">
          <div className="stat-top">
            Not having meal ({selectedMeal})
            <span className="stat-icon">
              <UserMinus size={18} />
            </span>
          </div>
          <strong>
            {number(optedOutCount, 0)}
            <small> ({number(optOutPct, 1)}%)</small>
          </strong>
          <p>Students opted out on {selectedDate}</p>
        </article>
        <article className="stat">
          <div className="stat-top">
            Estimated food saved
            <span className="stat-icon">
              <Scale size={18} />
            </span>
          </div>
          <strong>
            {number(estFoodSavedKg, 1)}
            <small> kg</small>
          </strong>
          <p>Based on ~350 g per skipped plate</p>
        </article>
      </div>

      <div className="chart-grid">
        <section className="card">
          <div className="section-heading">
            <div>
              <span className="chart-eyebrow">DAILY HEADCOUNT</span>
              <h2>Eating vs. Opted Out ({selectedDate})</h2>
              <p>Live attendance split across all four meals of the day.</p>
            </div>
            <Badge>students</Badge>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={mealChartData}>
              <CartesianGrid vertical={false} stroke="#e9ede8" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar
                isAnimationActive={false}
                dataKey="Eating"
                stackId="a"
                fill="#244d32"
                radius={[0, 0, 4, 4]}
              />
              <Bar
                isAnimationActive={false}
                dataKey="Not Having Meal"
                stackId="a"
                fill="#f0b376"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section className="card dashboard-distribution">
          <span className="chart-eyebrow">WHY STUDENTS SKIP</span>
          <h2>Opt-out reasons ({selectedMeal})</h2>
          <p>Top reasons shared by students skipping {selectedMeal}.</p>
          {reasonData.length > 0 ? (
            <>
              <div className="dashboard-donut">
                <span className="dashboard-donut-total">
                  <b>{optedOutCount}</b>
                  <small>opted out</small>
                </span>
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={reasonData}
                      innerRadius={65}
                      outerRadius={86}
                      paddingAngle={4}
                      stroke="none"
                      cornerRadius={4}
                      dataKey="value"
                    >
                      {reasonData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={REASON_COLORS[idx % REASON_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {reasonData.slice(0, 4).map((item, idx) => (
                <div className="legend" key={item.name}>
                  <span>
                    <i
                      style={{
                        background: REASON_COLORS[idx % REASON_COLORS.length],
                      }}
                    />
                    {item.name}
                  </span>
                  <b>{item.value}</b>
                </div>
              ))}
            </>
          ) : (
            <p style={{ marginTop: 24 }}>
              No students have opted out of {selectedMeal} on {selectedDate}.
            </p>
          )}
        </section>
      </div>

      <div className="category-stats" style={{ marginBottom: 21 }}>
        {mealChartData.map((m) => (
          <article className="stat" key={m.name}>
            <div className="stat-top">{m.name}</div>
            <strong>
              {m.Eating}
              <small> / {totalStudents} eating</small>
            </strong>
            <p>
              {m["Not Having Meal"]} opted out ({number(m.pct, 1)}%)
            </p>
            <div className="waste-category-track">
              <i
                style={{
                  width: `${Math.min(100, m.pct)}%`,
                  background: "#f0b376",
                }}
              />
            </div>
          </article>
        ))}
      </div>

      <section className="card no-padding">
        <div className="section-heading padded">
          <div>
            <h2>Student opt-out responses ({selectedDate})</h2>
            <p>
              {visibleRoster.length} recorded opt-out
              {visibleRoster.length === 1 ? "" : "s"} shown
            </p>
          </div>
          <select
            aria-label="Filter opt-outs by meal"
            value={filterMeal}
            onChange={(e) => setFilterMeal(e.target.value)}
          >
            <option value="All">All meals</option>
            {meals.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Roll / Room</th>
                <th>Meal</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleRoster.slice(0, 25).map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.studentName}</b>
                  </td>
                  <td>{r.rollNo}</td>
                  <td>{r.mealType}</td>
                  <td>{r.reason}</td>
                  <td>
                    <Badge tone="orange">Not having meal</Badge>
                  </td>
                  <td>
                    <Button
                      variant="ghost"
                      aria-label={`Remove opt-out for ${r.studentName}`}
                      onClick={() => removeOptOut(r.id)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </td>
                </tr>
              ))}
              {visibleRoster.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: 28 }}>
                    All {totalStudents} students are currently expected for{" "}
                    {filterMeal === "All" ? "this date" : filterMeal}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
