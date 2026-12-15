import { useEffect, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-alert-dialog";
import { AlertCircle, Inbox, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";
import { api } from "../services/api";
import { normalizeMenu } from "../../../backend/src/utils/menu";
import { days, meals, type Day } from "../types";
export function useData<T>(path: string) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, version]);
  useEffect(() => {
    if (path !== "/menu") return;
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener("ootagpt:menu-updated", refresh);
    return () => window.removeEventListener("ootagpt:menu-updated", refresh);
  }, [path]);
  return { data, error, loading, reload: () => setVersion((v) => v + 1) };
}
export function State({
  loading,
  error,
  empty,
  retry,
  children,
}: {
  loading?: boolean;
  error?: string;
  empty?: boolean;
  retry?: () => void;
  children: ReactNode;
}) {
  if (loading)
    return (
      <div className="skeletons" aria-label="Loading">
        <div />
        <div />
        <div />
      </div>
    );
  if (error)
    return (
      <div className="state">
        <AlertCircle />
        <h3>We couldn’t load this view</h3>
        <p>{error}</p>
        <Button variant="outline" onClick={retry}>
          <RefreshCw size={16} />
          Try again
        </Button>
      </div>
    );
  if (empty)
    return (
      <div className="state">
        <Inbox />
        <h3>A fresh start</h3>
        <p>
          No records yet. Add your first entry or run the demo seed to get
          started.
        </p>
      </div>
    );
  return <>{children}</>;
}
export function Header({
  eyebrow = "MESS OPERATIONS",
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="header-actions">{children}</div>
    </header>
  );
}
export function Confirm({
  title,
  description,
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  onConfirm: () => Promise<void>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false),
    [open, setOpen] = useState(false);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!busy) setOpen(v);
      }}
    >
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="dialog">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          <div className="actions">
            <Dialog.Cancel asChild>
              <Button variant="outline" disabled={busy}>
                Cancel
              </Button>
            </Dialog.Cancel>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Working…" : "Confirm"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function MenuTable({
  value,
  onChange,
  comparison,
  showPrevious = false,
}: {
  value: Day[];
  onChange?: (v: Day[]) => void;
  comparison?: Day[];
  showPrevious?: boolean;
}) {
  return (
    <div className="table-scroll">
      <table className="menu-table">
        <thead>
          <tr>
            <th>Day</th>
            {meals.map((m) => (
              <th key={m}>{m}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => {
            const row = value.find((d) => d.day === day);
            return (
              <tr key={day}>
                <th>
                  {day}
                  <small>{row?.reason}</small>
                </th>
                {meals.map((m) => {
                  const key = m.toLowerCase() as "breakfast";
                  const previous =
                    comparison?.find((d) => d.day === day)?.[key] ?? [];
                  const changed =
                    comparison !== undefined &&
                    normalizeMenu(previous) !== normalizeMenu(row?.[key] ?? []);
                  return (
                    <td
                      key={m}
                      className={changed ? "schedule-cell-changed" : undefined}
                      data-changed={changed || undefined}
                    >
                      {changed && (
                        <span className="sr-only">Changed meal. </span>
                      )}
                      {changed && showPrevious && (
                        <small className="schedule-previous">
                          Was: {previous.join(", ") || "No active meal"}
                        </small>
                      )}
                      {onChange ? (
                        <textarea
                          aria-label={`${day} ${m} dishes, comma separated`}
                          value={row?.[key].join(", ") || ""}
                          onChange={(e) =>
                            onChange(
                              value.map((d) =>
                                d.day === day
                                  ? {
                                      ...d,
                                      [key]: e.target.value
                                        .split(",")
                                        .map((s) => s.trimStart()),
                                    }
                                  : d,
                              ),
                            )
                          }
                        />
                      ) : (
                        row?.[key].map((dish, i) => (
                          <span className="dish" key={i}>
                            {dish}
                          </span>
                        ))
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Badge({
  children,
  tone = "green",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
