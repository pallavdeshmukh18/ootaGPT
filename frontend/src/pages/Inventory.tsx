import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Search, X } from "lucide-react";
import { toast } from "sonner";
import {
  Header,
  State,
  useData,
  Field,
  Badge,
  Confirm,
} from "../components/common";
import { Button } from "../components/ui/button";
import { api, today, number } from "../services/api";
import { type Stock } from "../types";
import { inventorySchema } from "../../../backend/src/validators/schemas";
const blank = (): Stock => ({
  _id: "",
  name: "",
  quantity: 0,
  unit: "kg",
  expiryDate: "",
  notes: "",
});
function status(s: Stock) {
  const date = today(),
    soon = new Date(Date.parse(date + "T12:00:00Z") + 3 * 86400000)
      .toISOString()
      .slice(0, 10);
  return s.expiryDate && s.expiryDate < date
    ? "Expired"
    : s.quantity === 0
      ? "Out of stock"
      : s.expiryDate && s.expiryDate <= soon
        ? "Expiring soon"
        : "Available";
}
export default function Inventory() {
  const [search, setSearch] = useState("");
  const { data, loading, error, reload } = useData<Stock[]>("/inventory");
  const [form, setForm] = useState(blank()),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) document.querySelector<HTMLElement>(".editor input")?.focus();
  }, [open]);
  const filtered = data?.filter((i) =>
    i.name.toLowerCase().includes(search.toLowerCase()),
  );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const result = inventorySchema.safeParse({
      ...form,
      expiryDate: form.expiryDate || undefined,
    });
    if (!result.success) {
      toast.error(result.error.issues.map((i) => i.message).join("; "));
      return;
    }
    setBusy(true);
    try {
      await api(
        "/inventory" + (form._id ? "/" + form._id : ""),
        form._id ? "PATCH" : "POST",
        { ...result.data, expiryDate: form.expiryDate || "" },
      );
      toast.success("Ingredient saved");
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
      await api("/inventory/" + id, "DELETE");
      toast.success("Ingredient removed");
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <>
      <Header
        title="Know what’s in your kitchen"
        description="Keep ingredients in sight. Use good stock before it goes to waste."
      >
        <Button
          onClick={() => {
            setForm(blank());
            setOpen(true);
          }}
        >
          <Plus size={17} />
          Add ingredient
        </Button>
      </Header>
      <div className="inventory-overview">
        <div>
          <span className="eyebrow">PANTRY OVERVIEW</span>
          <h2>{data?.length || 0} ingredients on the shelf</h2>
          <p>
            Quantities are updated manually. Different units are kept separate.
          </p>
        </div>
        <div>
          <Badge tone="orange">
            {data?.filter((s) => status(s) === "Expiring soon").length || 0}{" "}
            expiring soon
          </Badge>{" "}
          <Badge tone="red">
            {data?.filter((s) => status(s) === "Expired").length || 0} expired
          </Badge>
        </div>
      </div>
      <div className="search">
        <Search size={18} />
        <input
          aria-label="Search ingredients"
          placeholder="Search your ingredients…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <State
        {...{ loading, error }}
        retry={reload}
        empty={filtered?.length === 0}
      >
        <div className="card no-padding table-scroll">
          <table>
            <thead>
              <tr>
                <th>Ingredient</th>
                <th>Available quantity</th>
                <th>Expiry date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered?.map((s) => {
                const label = status(s);
                return (
                  <tr key={s._id}>
                    <td>
                      <b>{s.name}</b>
                      <small>{s.notes}</small>
                    </td>
                    <td>
                      {number(s.quantity)}{" "}
                      <span className="muted">{s.unit}</span>
                    </td>
                    <td>{s.expiryDate || "—"}</td>
                    <td>
                      <Badge
                        tone={
                          label === "Expired" || label === "Out of stock"
                            ? "red"
                            : label === "Expiring soon"
                              ? "orange"
                              : "green"
                        }
                      >
                        {label}
                      </Badge>
                    </td>
                    <td>
                      <div className="actions">
                        <Button
                          variant="ghost"
                          aria-label={`Edit ${s.name}`}
                          onClick={() => {
                            setForm(s);
                            setOpen(true);
                          }}
                        >
                          <Pencil size={15} />
                        </Button>
                        <Confirm
                          title="Remove this ingredient?"
                          description="This removes the ingredient from your inventory."
                          onConfirm={() => remove(s._id)}
                        >
                          <Button
                            variant="ghost"
                            aria-label={`Remove ${s.name}`}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </Confirm>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </State>
      {open && (
        <section className="card editor">
          <div className="section-heading">
            <h2>{form._id ? "Edit ingredient" : "Add ingredient"}</h2>
            <Button
              aria-label="Close form"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              <X size={18} />
            </Button>
          </div>
          <form onSubmit={save}>
            <div className="form-grid">
              <Field label="Ingredient name">
                <input
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label="Available quantity">
                <input
                  required
                  min="0"
                  type="number"
                  step="0.01"
                  value={form.quantity}
                  onChange={(e) =>
                    setForm({ ...form, quantity: Number(e.target.value) })
                  }
                />
              </Field>
              <Field label="Unit">
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                >
                  {["kg", "g", "litres", "ml", "pieces", "packets"].map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </Field>
              <Field label="Expiry date (optional)">
                <input
                  type="date"
                  value={form.expiryDate || ""}
                  onChange={(e) =>
                    setForm({ ...form, expiryDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Notes (optional)">
                <textarea
                  maxLength={2000}
                  value={form.notes || ""}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </Field>
            </div>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save ingredient"}
            </Button>
          </form>
        </section>
      )}
    </>
  );
}
