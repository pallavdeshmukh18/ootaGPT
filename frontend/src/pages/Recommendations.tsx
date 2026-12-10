import { useState } from "react";
import { Sparkles, Check, ShoppingBasket } from "lucide-react";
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
import { type Advice } from "../types";
export default function Recommendations() {
  const {
    data: r,
    loading,
    error,
    reload,
  } = useData<Advice>("/recommendations/latest");
  const [expected, setExpected] = useState(""),
    [instructions, setInstructions] = useState(""),
    [busy, setBusy] = useState(false),
    [generationError, setGenerationError] = useState("");
  async function generate() {
    setBusy(true);
    setGenerationError("");
    try {
      await api("/recommendations/generate", "POST", {
        ...(expected ? { expectedStudents: Number(expected) } : {}),
        additionalInstructions: instructions,
      });
      toast.success("Recommendations generated");
      reload();
    } catch (e) {
      setGenerationError((e as Error).message);
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    try {
      await api("/recommendations/" + r?._id + "/apply", "POST", {
        confirmed: true,
      });
      toast.success("Suggested menu is now your active timetable");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <>
      <Header
        eyebrow="YOUR KITCHEN, WITH A LITTLE INTELLIGENCE"
        title="Better planning starts here"
        description="Practical suggestions from your records, menu and available groceries."
      >
        <Badge>Powered by Groq</Badge>
      </Header>
      <section className="card">
        <div className="section-heading">
          <div>
            <h2>
              <Sparkles size={19} /> Give the next week a fresh perspective
            </h2>
            <p>
              Uses up to 30 days of records. Your data is analysed before it
              reaches the AI.
            </p>
          </div>
        </div>
        <div className="form-grid">
          <Field label="Expected students per meal (optional)">
            <input
              type="number"
              min="1"
              step="1"
              max="100000"
              placeholder="Use historical average attendance"
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
            />
          </Field>
          <Field label="Instructions or constraints (optional)">
            <textarea
              maxLength={2000}
              placeholder="e.g. Vegetarian meals, lighter dinners on weekends…"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </Field>
        </div>
        <Button
          disabled={
            busy ||
            (!!expected &&
              (!Number.isInteger(Number(expected)) ||
                Number(expected) <= 0 ||
                Number(expected) > 100000))
          }
          onClick={generate}
        >
          <Sparkles size={16} />
          {busy
            ? "Analysing your kitchen…"
            : r
              ? "Regenerate recommendations"
              : "Generate recommendations"}
        </Button>
        {generationError && (
          <p role="alert" className="error-text">
            {generationError}
          </p>
        )}
        <p className="footnote">
          Generated suggestions need your judgement. No menu changes until you
          approve. Nutrition and exact ingredient requirements are not assessed.
        </p>
      </section>
      <State {...{ loading, error }} retry={reload}>
        {r ? (
          <>
            <section className="analysis-summary">
              <span className="eyebrow">
                AI-GENERATED SUGGESTIONS ·{" "}
                {new Date(r.createdAt).toLocaleString("en-IN")}
              </span>
              <h2>A plan for the week ahead</h2>
              <p>{r.summary}</p>
              <small>
                Evidence window: {r.dataRange.from} – {r.dataRange.to} ·{" "}
                {r.dataRange.recordCount} meal records
              </small>
            </section>
            <h2 className="subheading">Key insights</h2>
            <div className="insights">
              {r.insights.map((i, n) => (
                <article className="card" key={n}>
                  <Badge>{i.category.replaceAll("_", " ")}</Badge>
                  <h3>{i.title}</h3>
                  <p>{i.description}</p>
                </article>
              ))}
            </div>
            <h2 className="subheading">Actions for your kitchen</h2>
            {[
              "plate_waste",
              "surplus_waste",
              "preparation_waste",
              "inventory",
              "menu",
              "general",
            ].map((category) => {
              const items = r.recommendations.filter(
                (i) => i.category === category,
              );
              return (
                items.length > 0 && (
                  <section className="card" key={category}>
                    <h2 className="capitalize">
                      {category.replaceAll("_", " ")}
                    </h2>
                    {items.map((i, n) => (
                      <div className="recommendation" key={n}>
                        <div className="section-heading">
                          <h3>{i.title}</h3>
                          <Badge
                            tone={i.priority === "high" ? "orange" : "green"}
                          >
                            {i.priority} priority
                          </Badge>
                        </div>
                        <p>{i.description}</p>
                        <small>Why: {i.reason}</small>
                      </div>
                    ))}
                  </section>
                )
              );
            })}
            <section className="card">
              <h2>Cooking quantity suggestions</h2>
              <p>
                Historical consumption × expected students × configured buffer.
                A heuristic, not a trained prediction.
              </p>
              {r.quantitySuggestions.length ? (
                <div className="insights">
                  {r.quantitySuggestions.map((q) => (
                    <div className="quantity" key={q.mealType}>
                      <h3>{q.mealType}</h3>
                      <strong>{number(q.recommendedCookedFoodKg)} kg</strong>
                      <p>For {q.expectedStudents} students</p>
                      <small>{q.reason}</small>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="note">
                  At least three historical records per meal are needed for
                  numerical suggestions.
                </p>
              )}
            </section>
            <section className="card no-padding">
              <div className="section-heading padded">
                <div>
                  <h2>Suggested weekly timetable</h2>
                  <p>Review the meals and reasoning before applying.</p>
                </div>
                <Confirm
                  title="Replace your active weekly menu?"
                  description="The suggested seven-day timetable will replace the current menu. Historical meal logs remain unchanged."
                  onConfirm={apply}
                >
                  <Button>
                    <Check size={16} />
                    Apply suggested menu
                  </Button>
                </Confirm>
              </div>
              <MenuTable value={r.weeklyMenu} />
            </section>
            <section className="card">
              <h2>
                <ShoppingBasket size={19} /> Suggested grocery purchases
              </h2>
              {r.suggestedPurchases.length ? (
                r.suggestedPurchases.map((p, i) => (
                  <div className="note" key={i}>
                    <b>{p.ingredient}</b>
                    <p>{p.reason}</p>
                  </div>
                ))
              ) : (
                <p>No additional purchases suggested.</p>
              )}
              <p className="footnote">
                Confirm actual quantities and recipe needs before purchasing.
                Existing inventory may not cover the proposed menu.
              </p>
            </section>
          </>
        ) : (
          <div className="state">
            <Sparkles />
            <h3>Your kitchen has a story to tell</h3>
            <p>
              Generate your first recommendations. Without waste records,
              suggestions will use only the menu and inventory.
            </p>
          </div>
        )}
      </State>
    </>
  );
}
