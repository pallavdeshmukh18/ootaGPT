import { Link } from "react-router-dom";
import { useState } from "react";
import {
  Plus,
  CalendarDays,
  PackageOpen,
  Sparkles,
  ClipboardList,
  Leaf,
  Users,
  Scale,
  Utensils,
  Sprout,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  CartesianGrid,
} from "recharts";
import { Header, State, useData, Badge } from "../components/common";
import { Button } from "../components/ui/button";
import { before, today, number } from "../services/api";
export default function Dashboard() {
  const [range, setRange] = useState("7");
  const q =
    range === "all" ? "" : `?from=${before(Number(range) - 1)}&to=${today()}`;
  const {
    data: d,
    loading,
    error,
    reload,
  } = useData<any>("/analytics/dashboard" + q);
  const colors = ["#c2ef7b", "#f0b376", "#729c85"];
  const rangeLabel =
    range === "all" ? "All recorded meals" : `Last ${range} days`;
  return (
    <div className="dashboard-page">
      <Header
        title="Your kitchen, at a glance."
        eyebrow="THE OOTAGPT OVERVIEW"
        description="A little perspective for your next big meal."
      >
        <select
          aria-label="Date range"
          value={range}
          onChange={(e) => setRange(e.target.value)}
        >
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="all">All time</option>
        </select>
        <Button asChild>
          <Link to="/waste-log">
            <Plus size={17} /> Log a meal
          </Link>
        </Button>
      </Header>
      <State
        {...{ loading, error }}
        retry={reload}
        empty={d?.recordCount === 0}
      >
        {d && (
          <>
            <section className="dashboard-hero">
              <div className="dashboard-hero-copy">
                <span className="dashboard-hero-eyebrow">
                  <Leaf size={14} /> GOOD FOOD. LESS LEFT BEHIND.
                </span>
                <h2>
                  Small changes.
                  <br />
                  <span>Lighter footprints.</span>
                </h2>
                <p>
                  Notice what’s left. Learn what works.
                  <br />
                  Make the next meal a little better.
                </p>
                <Link to="/menu" className="dashboard-hero-cta">
                  <CalendarDays size={16} /> Plan the next week
                </Link>
              </div>
              <div className="dashboard-hero-visual" aria-hidden="true">
                <div className="dashboard-photo-ring" />
                <img src="/images/indian-thali.jpg" alt="" />
                <span className="dashboard-hero-spark">✳</span>
                <div className="dashboard-hero-note">
                  <Sprout size={25} />
                  <div>
                    <small>ONE MEAL AT A TIME</small>
                    <b>A more mindful kitchen.</b>
                  </div>
                </div>
              </div>
              <span className="dashboard-hero-range">
                {rangeLabel} · {d.recordCount} meal records
              </span>
            </section>
            <div className="stats">
              {[
                {
                  label: "Total recorded waste",
                  value: number(d.totalWaste),
                  unit: "kg",
                  icon: Scale,
                  note: "All three waste categories",
                },
                {
                  label: "Waste per student-meal",
                  value: number(d.wastePerStudent * 1000),
                  unit: "g",
                  icon: Leaf,
                  note: "Plate + surplus waste",
                },
                {
                  label: "Student-meals served",
                  value: number(d.students, 0),
                  unit: "",
                  icon: Users,
                  note: `Across ${d.recordCount} recorded meals`,
                },
                {
                  label: "Cooked food wasted",
                  value: number(d.wastePercentage),
                  unit: "%",
                  icon: Utensils,
                  note: "Of total cooked food prepared",
                },
              ].map((s) => (
                <article
                  className={`stat ${s.label === "Total recorded waste" ? "stat-featured" : ""}`}
                  key={s.label}
                >
                  <div className="stat-top">
                    {s.label}
                    <span className="stat-icon">
                      <s.icon size={18} />
                    </span>
                  </div>
                  <strong>
                    {s.value}
                    <small>{s.unit}</small>
                  </strong>
                  <p>{s.note}</p>
                </article>
              ))}
            </div>
            <div className="category-stats">
              {[
                {
                  label: "Total plate waste",
                  value: d.plate,
                  note: "Served, but left uneaten",
                },
                {
                  label: "Total surplus waste",
                  value: d.surplus,
                  note: "Cooked, but left unserved",
                },
                {
                  label: "Total preparation waste",
                  value: d.preparation,
                  note: "Separate from cooked food waste",
                },
              ].map((s) => (
                <article className="stat" key={s.label}>
                  <div className="stat-top">
                    <i
                      className="waste-category-dot"
                      style={{
                        background:
                          colors[
                            s.label.includes("plate")
                              ? 0
                              : s.label.includes("surplus")
                                ? 1
                                : 2
                          ],
                      }}
                    />
                    {s.label}
                  </div>
                  <strong>
                    {number(s.value)}
                    <small>kg</small>
                  </strong>
                  <p>{s.note}</p>
                  <div className="waste-category-track">
                    <i
                      style={{
                        width: `${d.totalWaste ? (s.value / d.totalWaste) * 100 : 0}%`,
                        background:
                          colors[
                            s.label.includes("plate")
                              ? 0
                              : s.label.includes("surplus")
                                ? 1
                                : 2
                          ],
                      }}
                    />
                  </div>
                </article>
              ))}
            </div>
            <div className="chart-grid">
              <section className="card">
                <div className="section-heading">
                  <div>
                    <span className="chart-eyebrow">THE DAILY PICTURE</span>
                    <h2>Waste over time</h2>
                    <p>A daily view of what leaves the kitchen.</p>
                  </div>
                  <Badge>kg</Badge>
                </div>
                <ResponsiveContainer width="100%" height={255}>
                  <AreaChart data={d.daily}>
                    <defs>
                      <linearGradient id="waste" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor="#8fbf57"
                          stopOpacity={0.25}
                        />
                        <stop
                          offset="100%"
                          stopColor="#8fbf57"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#e9ede8" />
                    <XAxis
                      dataKey="name"
                      tickFormatter={(v) => v.slice(5)}
                      tick={{ fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip />
                    <Area
                      isAnimationActive={false}
                      name="Total waste (kg)"
                      dataKey="waste"
                      stroke="#517d38"
                      strokeWidth={3}
                      fill="url(#waste)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </section>
              <section className="card dashboard-distribution">
                <span className="chart-eyebrow">A CLOSER LOOK</span>
                <h2>Where waste happens</h2>
                <p>Three categories. Three ways to improve.</p>
                <div className="dashboard-donut">
                  <span className="dashboard-donut-total">
                    <b>{number(d.totalWaste)}</b>
                    <small>total kg recorded</small>
                  </span>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        isAnimationActive={false}
                        data={[
                          { name: "Plate waste", value: d.plate },
                          { name: "Surplus waste", value: d.surplus },
                          { name: "Preparation waste", value: d.preparation },
                        ]}
                        innerRadius={72}
                        outerRadius={93}
                        paddingAngle={5}
                        stroke="none"
                        cornerRadius={5}
                        dataKey="value"
                      >
                        {colors.map((c) => (
                          <Cell key={c} fill={c} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                {["Plate waste", "Surplus waste", "Preparation waste"].map(
                  (label, i) => (
                    <div className="legend" key={label}>
                      <span>
                        <i style={{ background: colors[i] }} />
                        {label}
                      </span>
                      <b>{number([d.plate, d.surplus, d.preparation][i])} kg</b>
                    </div>
                  ),
                )}
              </section>
            </div>
            <div className="two-col">
              <section className="card">
                <h2>Waste by meal</h2>
                <p>Total recorded waste, including preparation.</p>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={d.byMeal}>
                    <CartesianGrid vertical={false} stroke="#e9ede8" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11 }}
                      axisLine={false}
                    />
                    <YAxis tick={{ fontSize: 11 }} axisLine={false} />
                    <Tooltip />
                    <Bar
                      isAnimationActive={false}
                      dataKey="waste"
                      name="Waste (kg)"
                      fill="#9ec96d"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </section>
              <section className="card">
                <h2>Menu combinations to review</h2>
                <p>
                  Average waste per recorded meal; no dish-level attribution.
                </p>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart
                    data={d.combinations.slice(0, 5).map((v: any) => ({
                      ...v,
                      label:
                        v.name.length > 28 ? v.name.slice(0, 28) + "…" : v.name,
                    }))}
                    layout="vertical"
                    margin={{ left: 10 }}
                  >
                    <XAxis type="number" />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={145}
                      tick={{ fontSize: 10 }}
                    />
                    <Tooltip />
                    <Bar
                      isAnimationActive={false}
                      name="Average waste (kg)"
                      dataKey="averageWaste"
                      fill="#d9ad75"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </section>
            </div>
            <div className="two-col">
              <section className="card">
                <div className="section-heading">
                  <h2>Recent meal logs</h2>
                  <Link to="/waste-log">
                    View all <ClipboardList size={14} />
                  </Link>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Meal / date</th>
                        <th>Students</th>
                        <th>Total waste</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.recent.map((l: any) => (
                        <tr key={l._id}>
                          <td>
                            <b>{l.mealType}</b>
                            <small>{l.date}</small>
                          </td>
                          <td>{l.studentCount}</td>
                          <td>
                            {number(
                              l.plateWasteKg +
                                l.surplusWasteKg +
                                l.preparationWasteKg,
                            )}{" "}
                            kg
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="card">
                <h2>Kitchen notes</h2>
                <div className="note">
                  <Badge tone="orange">Highest waste</Badge>
                  <p>
                    {d.highest?.mealType} · {d.highest?.date}
                  </p>
                  <small>{d.highest?.menuItems.join(", ")}</small>
                </div>
                <div className="note">
                  <Badge>Lowest waste</Badge>
                  <p>
                    {d.lowest?.mealType} · {d.lowest?.date}
                  </p>
                  <small>{d.lowest?.menuItems.join(", ")}</small>
                </div>
                <Link to="/inventory" className="text-link">
                  {d.inventorySummary.total} grocery items ·{" "}
                  {d.inventorySummary.expiring} expiring soon{" "}
                  <PackageOpen size={15} />
                </Link>
                <p>
                  {d.inventorySummary.expired} expired ·{" "}
                  {d.inventorySummary.outOfStock} out of stock
                </p>
              </section>
            </div>
            <div className="dashboard-next">
              <div>
                <span className="chart-eyebrow">KEEP THE GOOD GOING</span>
                <h2>Your next small step.</h2>
              </div>
              <div className="dashboard-quicklinks">
                <Link to="/waste-log">
                  <ClipboardList size={18} />
                  Record a meal
                </Link>
                <Link to="/inventory">
                  <PackageOpen size={18} />
                  Check your pantry
                </Link>
                <Link to="/recommendations">
                  <Sparkles size={18} />
                  Get a fresh perspective
                </Link>
              </div>
            </div>
            <section className="ai-strip">
              <div>
                <span className="eyebrow">PLAN WITH OOTAGPT</span>
                <h2>A more thoughtful menu starts with your data.</h2>
                <p>
                  {d.latestRecommendation?.summary ||
                    "Turn your kitchen records into practical suggestions for the week ahead."}
                </p>
              </div>
              <Button asChild>
                <Link to="/recommendations">
                  Explore recommendations <Sparkles size={16} />
                </Link>
              </Button>
            </section>
          </>
        )}
      </State>
    </div>
  );
}
