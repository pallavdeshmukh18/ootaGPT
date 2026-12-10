import { useEffect, useState } from "react";
import { Save, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Header, State, MenuTable, useData } from "../components/common";
import { Button } from "../components/ui/button";
import { api } from "../services/api";
import { days, type Day } from "../types";
import { menuSchema } from "../../../backend/src/validators/schemas";
export default function WeeklyMenu() {
  const { data, loading, error, reload } = useData<{ days: Day[] }>("/menu");
  const [value, setValue] = useState<Day[]>([]),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    setValue(
      data?.days ||
        days.map((day) => ({
          day,
          breakfast: [],
          lunch: [],
          snacks: [],
          dinner: [],
        })),
    );
    setDirty(false);
  }, [data]);
  async function save() {
    const result = menuSchema.safeParse({ days: value });
    if (!result.success) {
      toast.error(
        "Each meal needs at least one nonempty dish. Use commas to separate dishes.",
      );
      return;
    }
    setBusy(true);
    try {
      await api("/menu", "PUT", result.data);
      toast.success("Weekly menu saved");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header
        title="A week of good food"
        description="Your active mess timetable. Edit dishes with a comma between each item."
      >
        <Button variant="outline" onClick={reload}>
          <RotateCcw size={16} />
          Reset edits
        </Button>
        <Button disabled={busy || !dirty} onClick={save}>
          <Save size={16} />
          {busy ? "Saving…" : "Save timetable"}
        </Button>
      </Header>
      <State {...{ loading, error }} retry={reload}>
        <div className="card no-padding">
          <div className="section-heading padded">
            <div>
              <h2>Weekly timetable</h2>
              <p>One active menu, Monday through Sunday</p>
            </div>
            <span className="badge">
              {dirty ? "Unsaved changes" : "Current menu"}
            </span>
          </div>
          <MenuTable
            value={value}
            onChange={(v) => {
              setValue(v);
              setDirty(true);
            }}
          />
        </div>
        <p className="footnote">
          Changes apply to future meal entry suggestions. Existing waste logs
          keep their original menu snapshot.
        </p>
      </State>
    </>
  );
}
