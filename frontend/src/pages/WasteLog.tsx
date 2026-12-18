import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { Header, State, useData, Field, Confirm } from "../components/common";
import { Button } from "../components/ui/button";
import { api, today, number } from "../services/api";
import { days, meals, type Waste, type Day } from "../types";
import { wasteSchema } from "../../../backend/src/validators/schemas";
const blank = () => ({
  _id: "",
  date: today(),
  mealType: "Lunch",
  menuItems: [] as string[],
  studentCount: 0,
  foodPreparedKg: 0,
  plateWasteKg: 0,
  surplusWasteKg: 0,
  preparationWasteKg: 0,
  notes: "",
});
export default function WasteLog() {
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [meal, setMeal] = useState(""),
    [page, setPage] = useState(1),
    [asc, setAsc] = useState(false);
  const query = new URLSearchParams({
    page: String(page),
    limit: "20",
    order: asc ? "asc" : "desc",
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(meal ? { mealType: meal } : {}),
  });
  const { data, loading, error, reload } = useData<{
    items: Waste[];
    total: number;
  }>("/waste-logs?" + query);
  const menu = useData<{ days: Day[] }>("/menu");
  const [form, setForm] = useState<Waste>(blank()),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [menuText, setMenuText] = useState(""),
    [selectedMenuOption, setSelectedMenuOption] = useState("");
  const weeklyDishes = Array.from(
    new Set(
      (menu.data?.days || []).flatMap((d) =>
        meals.flatMap(
          (m) => d[m.toLowerCase() as "breakfast" | "lunch" | "snacks" | "dinner"] || [],
        ),
      ),
    ),
  )
    .map((s) => s.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
  const weeklyMealPresets = (menu.data?.days || []).flatMap((d) =>
    meals.flatMap((m) => {
      const items =
        d[m.toLowerCase() as "breakfast" | "lunch" | "snacks" | "dinner"] || [];
      return items.length ? [{ day: d.day, meal: m, items }] : [];
    }),
  );
  function addDishFromDropdown(value: string) {
    if (!value) return;
    if (value.startsWith("preset:")) {
      const [, day, mealName] = value.split(":");
      const preset = weeklyMealPresets.find(
        (p) => p.day === day && p.meal === mealName,
      );
      if (preset) setMenuText(preset.items.join(", "));
    } else if (value.startsWith("dish:")) {
      const dish = value.slice(5);
      const current = menuText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!current.some((c) => c.toLowerCase() === dish.toLowerCase())) {
        setMenuText([...current, dish].join(", "));
      }
    }
    setSelectedMenuOption("");
  }
  useEffect(() => {
    if (open) document.querySelector<HTMLElement>(".editor input")?.focus();
  }, [open]);
  function populate(date: string, mealType: string) {
    const index = (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
    const items =
      menu.data?.days.find((d) => d.day === days[index])?.[
        mealType.toLowerCase() as "lunch"
      ] || [];
    setMenuText(items.join(", "));
  }
  useEffect(() => {
    setPage(1);
  }, [from, to, meal, asc]);
  function edit(l?: Waste) {
    const v = l || blank();
    setForm(v);
    setMenuText(v.menuItems.join(", "));
    if (!l) populate(v.date, v.mealType);
    setOpen(true);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const result = wasteSchema.safeParse({
      ...form,
      menuItems: menuText.split(",").map((s) => s.trim()),
    });
    if (!result.success) {
      toast.error(result.error.issues.map((i) => i.message).join("; "));
      return;
    }
    setBusy(true);
    try {
      await api(
        "/waste-logs" + (form._id ? "/" + form._id : ""),
        form._id ? "PATCH" : "POST",
        result.data,
      );
      toast.success("Meal log saved");
      setOpen(false);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    try {
      await api("/waste-logs/" + id, "DELETE");
      toast.success("Meal log deleted");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const cooked = form.plateWasteKg + form.surplusWasteKg;
  return (
    <>
      <Header
        title="Every plate tells a story"
        description="Record each meal to understand what’s consumed and what’s left behind."
      >
        <Button onClick={() => edit()}>
          <Plus size={17} />
          Log a meal
        </Button>
      </Header>
      <div className="filters">
        <Field label="From">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="To">
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
        <Field label="Meal">
          <select value={meal} onChange={(e) => setMeal(e.target.value)}>
            <option value="">All meals</option>
            {meals.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Button
          variant="ghost"
          onClick={() => {
            setFrom("");
            setTo("");
            setMeal("");
          }}
        >
          Clear filters
        </Button>
      </div>
      <State {...{ loading, error }} retry={reload} empty={data?.total === 0}>
        <section className="card no-padding">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>
                    <button onClick={() => setAsc(!asc)}>
                      Date {asc ? "↑" : "↓"}
                    </button>
                  </th>
                  <th>Meal / menu</th>
                  <th>Students</th>
                  <th>Prepared</th>
                  <th>Plate</th>
                  <th>Surplus</th>
                  <th>Prep.</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {[...(data?.items || [])]
                  .sort((a, b) =>
                    asc
                      ? a.date.localeCompare(b.date)
                      : b.date.localeCompare(a.date),
                  )
                  .map((l) => (
                    <tr key={l._id}>
                      <td>{l.date}</td>
                      <td>
                        <b>{l.mealType}</b>
                        <small>{l.menuItems.join(", ")}</small>
                        {l.notes && <small>{l.notes}</small>}
                      </td>
                      <td>{l.studentCount}</td>
                      <td>{number(l.foodPreparedKg)} kg</td>
                      <td>{number(l.plateWasteKg)} kg</td>
                      <td>{number(l.surplusWasteKg)} kg</td>
                      <td>{number(l.preparationWasteKg)} kg</td>
                      <td>
                        <div className="actions">
                          <Button
                            variant="ghost"
                            aria-label="Edit log"
                            onClick={() => edit(l)}
                          >
                            <Pencil size={15} />
                          </Button>
                          <Confirm
                            title="Delete this meal log?"
                            description="This permanently removes the record and updates your analytics."
                            onConfirm={() => remove(l._id)}
                          >
                            <Button variant="ghost" aria-label="Delete log">
                              <Trash2 size={15} />
                            </Button>
                          </Confirm>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <span>
              {data?.total} records · Page {page}
            </span>
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={page * 20 >= (data?.total || 0)}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </section>
      </State>
      {open && (
        <section className="card editor">
          <div className="section-heading">
            <h2>{form._id ? "Edit meal log" : "New meal log"}</h2>
            <Button
              variant="ghost"
              aria-label="Close form"
              onClick={() => setOpen(false)}
            >
              <X size={18} />
            </Button>
          </div>
          <form onSubmit={save}>
            <div className="form-grid">
              <Field label="Date">
                <input
                  required
                  type="date"
                  value={form.date}
                  onChange={(e) => {
                    setForm({ ...form, date: e.target.value });
                    populate(e.target.value, form.mealType);
                  }}
                />
              </Field>
              <Field label="Meal type">
                <select
                  value={form.mealType}
                  onChange={(e) => {
                    setForm({ ...form, mealType: e.target.value });
                    populate(form.date, e.target.value);
                  }}
                >
                  {meals.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Field>
              <Field label="Weekly menu items (pick to add)">
                <select
                  aria-label="Weekly menu items"
                  value={selectedMenuOption}
                  onChange={(e) => addDishFromDropdown(e.target.value)}
                >
                  <option value="">
                    Select any dish or meal from this week…
                  </option>
                  {weeklyDishes.length > 0 && (
                    <optgroup label="All dishes this week">
                      {weeklyDishes.map((dish) => (
                        <option key={dish} value={`dish:${dish}`}>
                          + {dish}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {weeklyMealPresets.length > 0 && (
                    <optgroup label="Load a full meal from weekly menu">
                      {weeklyMealPresets.map((p) => (
                        <option
                          key={`${p.day}-${p.meal}`}
                          value={`preset:${p.day}:${p.meal}`}
                        >
                          {p.day} · {p.meal} ({p.items.join(", ")})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </Field>
              <Field label="Menu items (comma separated)">
                <input
                  required
                  value={menuText}
                  onChange={(e) => setMenuText(e.target.value)}
                />
              </Field>
              {(
                [
                  ["studentCount", "Students served", 1, 1],
                  ["foodPreparedKg", "Cooked food prepared (kg)", 0.01, 0.01],
                  ["plateWasteKg", "Plate waste (kg)", 0, 0.01],
                  ["surplusWasteKg", "Surplus waste (kg)", 0, 0.01],
                  ["preparationWasteKg", "Preparation waste (kg)", 0, 0.01],
                ] as const
              ).map(([key, label, min, step]) => (
                <Field key={key} label={label}>
                  <input
                    required
                    type="number"
                    min={min}
                    step={step}
                    value={form[key]}
                    onChange={(e) =>
                      setForm({ ...form, [key]: Number(e.target.value) })
                    }
                  />
                </Field>
              ))}
              <Field label="Notes (optional)">
                <textarea
                  maxLength={2000}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </Field>
            </div>
            <div className="preview">
              <span>
                Cooked food wasted{" "}
                <b>
                  {number(
                    form.foodPreparedKg
                      ? (cooked / form.foodPreparedKg) * 100
                      : 0,
                  )}
                  %
                </b>
              </span>
              <span>
                Estimated consumed{" "}
                <b>{number(form.foodPreparedKg - cooked)} kg</b>
              </span>
              <span>
                Cooked waste / student{" "}
                <b>
                  {number(
                    form.studentCount ? (cooked / form.studentCount) * 1000 : 0,
                  )}{" "}
                  g
                </b>
              </span>
            </div>
            <p className="footnote">
              Preparation waste is separate from cooked food waste. Changing
              date or meal reloads timetable dishes; you can override them.
            </p>
            <Button disabled={busy} type="submit">
              {busy ? "Saving…" : "Save meal log"}
            </Button>
          </form>
        </section>
      )}
    </>
  );
}
