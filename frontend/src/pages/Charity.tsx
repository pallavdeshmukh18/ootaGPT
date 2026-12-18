import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  HeartHandshake,
  Sparkles,
  Utensils,
  Droplets,
  Leaf,
  MapPin,
  Clock,
  Recycle,
  ShieldCheck,
  Sprout,
  Plus,
  Trash2,
} from "lucide-react";
import { Header, Field, Badge, useData } from "../components/common";
import { Button } from "../components/ui/button";
import { today, number } from "../services/api";
import "./Charity.css";

type DonationEntry = {
  id: string;
  date: string;
  ngoName: string;
  foodItems: string;
  quantityKg: number;
  estimatedMeals: number;
  status: "Delivered" | "Scheduled";
};

const DONATIONS_KEY = "ootagpt_charity_donations_v1";

const HUNGRY_INDIA_FACTS = [
  {
    value: "194.4M",
    title: "Undernourished citizens in India",
    source: "FAO / SOFI",
    detail:
      "Nearly 14% of India’s population experiences chronic undernourishment, making local food recovery vital.",
  },
  {
    value: "68.7M+",
    title: "Tonnes of food wasted every year",
    source: "UNEP Index",
    detail:
      "India wastes tens of millions of tonnes of edible food annually across households, events, and institutional kitchens.",
  },
  {
    value: "₹92,000 Cr",
    title: "Estimated annual food waste value",
    source: "FSSAI / IFWC",
    detail:
      "Up to 40% of food produced in India is lost or wasted before consumption—enough to feed millions daily.",
  },
  {
    value: "105 / 127",
    title: "Global Hunger Index 2024 rank",
    source: "GHI 2024",
    detail:
      "With a score of 27.3, India falls in the ‘Serious’ hunger category, highlighting the urgency of community redistribution.",
  },
  {
    value: "35.5%",
    title: "Children under 5 facing stunting",
    source: "NFHS-5",
    detail:
      "Over one in three young children experience stunted growth, and ~18.7% face wasting due to nutritional gaps.",
  },
  {
    value: "1,285+",
    title: "Meals a month from just 15 kg/day",
    source: "Campus Impact",
    detail:
      "Redirecting 15 kg of untouched mess surplus daily serves ~43 fresh meals every day to nearby shelters.",
  },
];

const PARTNER_NGOS = [
  {
    name: "Robin Hood Army",
    cityCoverage: "400+ cities across India",
    focus: "Zero-funds volunteer surplus pickup",
    pickupWindow: "Within 90 mins of meal service",
    description:
      "Volunteer-driven organization collecting fresh surplus food from hostels, weddings, and restaurants for local communities.",
  },
  {
    name: "Feeding India (by Zomato)",
    cityCoverage: "100+ Indian cities",
    focus: "Daily hunger relief & community kitchens",
    pickupWindow: "Scheduled evening & lunch routes",
    description:
      "Non-profit tackling hunger and malnutrition through surplus food recovery, Hunger Heroes, and daily meal programs.",
  },
  {
    name: "No Food Waste",
    cityCoverage: "South & Central India",
    focus: "Edible food recovery & mobile vans",
    pickupWindow: "24/7 helpline dispatch",
    description:
      "Bridges the gap between excess food from college messes and shelters using dedicated collection vans and quality checks.",
  },
  {
    name: "Roti Bank India",
    cityCoverage: "Mumbai, Delhi NCR & major hubs",
    focus: "Hospital & shelter meal delivery",
    pickupWindow: "Lunch & dinner slots",
    description:
      "Collects untouched, hygienically packed surplus meals from institutional kitchens and delivers them to families outside hospitals.",
  },
];

const INITIAL_DONATIONS: DonationEntry[] = [
  {
    id: "don-1",
    date: today(),
    ngoName: "Robin Hood Army",
    foodItems: "Steamed Rice, Dal Tadka, Mix Veg",
    quantityKg: 18.5,
    estimatedMeals: 53,
    status: "Delivered",
  },
  {
    id: "don-2",
    date: today(),
    ngoName: "Feeding India (by Zomato)",
    foodItems: "Chapati, Paneer Bhurji, Curd",
    quantityKg: 12.0,
    estimatedMeals: 34,
    status: "Scheduled",
  },
];

export default function Charity() {
  const analytics = useData<{ surplus?: number; totalWaste?: number }>(
    "/analytics/dashboard",
  );
  const [dailyRedirectKg, setDailyRedirectKg] = useState(20);
  const [donations, setDonations] = useState<DonationEntry[]>(() => {
    try {
      const raw = localStorage.getItem(DONATIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_DONATIONS;
  });

  useEffect(() => {
    localStorage.setItem(DONATIONS_KEY, JSON.stringify(donations));
  }, [donations]);

  const [ngoName, setNgoName] = useState(PARTNER_NGOS[0].name);
  const [foodItems, setFoodItems] = useState("");
  const [quantityKg, setQuantityKg] = useState("10");
  const [donationDate, setDonationDate] = useState(today());

  const totalDonatedKg = useMemo(
    () => donations.reduce((sum, d) => sum + d.quantityKg, 0),
    [donations],
  );
  const totalMealsShared = useMemo(
    () => donations.reduce((sum, d) => sum + d.estimatedMeals, 0),
    [donations],
  );

  // Impact calculator derivations
  const calcMealsPerDay = Math.round(dailyRedirectKg / 0.35);
  const calcPeoplePerMonth = calcMealsPerDay * 30;
  const calcWaterLitres = dailyRedirectKg * 1000;
  const calcCo2Kg = dailyRedirectKg * 2.5;

  const messSurplusKg = analytics.data?.surplus ?? 0;
  const potentialMessMeals = Math.round(messSurplusKg / 0.35);

  function logDonation(e: FormEvent) {
    e.preventDefault();
    const kg = Number(quantityKg);
    if (!foodItems.trim() || !Number.isFinite(kg) || kg <= 0) {
      toast.error("Enter valid food items and a positive quantity in kg.");
      return;
    }
    const entry: DonationEntry = {
      id: `don-${Date.now()}`,
      date: donationDate,
      ngoName,
      foodItems: foodItems.trim(),
      quantityKg: kg,
      estimatedMeals: Math.max(1, Math.round(kg / 0.35)),
      status: "Scheduled",
    };
    setDonations((prev) => [entry, ...prev]);
    setFoodItems("");
    toast.success(
      `Scheduled ${kg} kg pickup with ${ngoName} (~${entry.estimatedMeals} meals)!`,
    );
  }

  function toggleStatus(id: string) {
    setDonations((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              status: d.status === "Delivered" ? "Scheduled" : "Delivered",
            }
          : d,
      ),
    );
  }

  function removeDonation(id: string) {
    setDonations((prev) => prev.filter((d) => d.id !== id));
    toast.success("Donation entry removed.");
  }

  return (
    <div className="charity-page">
      <Header
        eyebrow="GOLDEN IMPACT · ZERO HUNGER"
        title="Food Rescue, NGOs & Reuse"
        description="Turn untouched surplus into nourishment. Bridge your campus kitchen with India’s food-rescue networks."
      >
        <Badge tone="orange">
          <Sparkles size={13} style={{ marginRight: 4 }} />
          Golden Initiative
        </Badge>
      </Header>

      <section className="golden-hero">
        <div>
          <span className="golden-eyebrow">
            <HeartHandshake size={14} /> HUNGRY INDIA · CAMPUS ACTION
          </span>
          <h2>
            Every surplus plate can <span>nourish a life.</span>
          </h2>
          <p>
            In a country where millions sleep hungry each night while tonnes of
            cooked food go unserved, your college mess can be a beacon of
            compassion. Track recoverable surplus, partner with verified NGOs,
            and upcycle safe leftovers responsibly.
          </p>
        </div>
        <div className="golden-metrics-box">
          <div className="golden-metric">
            <small>Campus food donated</small>
            <strong>{number(totalDonatedKg, 1)} kg</strong>
          </div>
          <div className="golden-metric">
            <small>Meals shared with NGOs</small>
            <strong>{number(totalMealsShared, 0)}</strong>
          </div>
          <div className="golden-metric">
            <small>Recorded mess surplus</small>
            <strong>{number(messSurplusKg, 1)} kg</strong>
          </div>
          <div className="golden-metric">
            <small>Recoverable meal potential</small>
            <strong>{number(potentialMessMeals, 0)} plates</strong>
          </div>
        </div>
      </section>

      <div className="section-heading" style={{ marginBottom: 14 }}>
        <div>
          <h2>Hungry India: Why Food Rescue Matters</h2>
          <p>
            Key national facts on hunger, malnutrition, and food waste across
            India.
          </p>
        </div>
      </div>

      <section className="india-facts-grid">
        {HUNGRY_INDIA_FACTS.map((fact) => (
          <article className="fact-card" key={fact.title}>
            <div className="fact-card-top">
              <span className="fact-value">{fact.value}</span>
              <span className="fact-source">{fact.source}</span>
            </div>
            <h3>{fact.title}</h3>
            <p>{fact.detail}</p>
          </article>
        ))}
      </section>

      <section className="card calculator-card">
        <div className="section-heading">
          <div>
            <h2>Golden Impact Calculator</h2>
            <p>
              Slide to see how much hunger and environmental footprint your
              kitchen can offset by redirecting untouched surplus.
            </p>
          </div>
          <Sparkles size={20} color="#c89624" />
        </div>

        <div className="calc-slider-wrap">
          <div className="calc-slider-header">
            <label htmlFor="surplus-slider" style={{ fontWeight: 600 }}>
              Surplus food redirected per day:
            </label>
            <b>{dailyRedirectKg} kg / day</b>
          </div>
          <input
            id="surplus-slider"
            className="calc-slider"
            type="range"
            min={5}
            max={150}
            step={5}
            value={dailyRedirectKg}
            onChange={(e) => setDailyRedirectKg(Number(e.target.value))}
          />
        </div>

        <div className="calc-results">
          <div className="calc-pill">
            <small>
              <Utensils size={13} style={{ display: "inline", marginRight: 4 }} />
              Meals served / day
            </small>
            <strong>{number(calcMealsPerDay, 0)} plates</strong>
          </div>
          <div className="calc-pill">
            <small>
              <HeartHandshake
                size={13}
                style={{ display: "inline", marginRight: 4 }}
              />
              Meals / month
            </small>
            <strong>{number(calcPeoplePerMonth, 0)}</strong>
          </div>
          <div className="calc-pill">
            <small>
              <Droplets size={13} style={{ display: "inline", marginRight: 4 }} />
              Water footprint saved / day
            </small>
            <strong>{number(calcWaterLitres, 0)} L</strong>
          </div>
          <div className="calc-pill">
            <small>
              <Leaf size={13} style={{ display: "inline", marginRight: 4 }} />
              CO₂e prevented / day
            </small>
            <strong>{number(calcCo2Kg, 1)} kg</strong>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Partner NGOs & Food Rescue Networks</h2>
            <p>
              Verified Indian organizations that collect untouched surplus food
              from college campuses.
            </p>
          </div>
        </div>
        <div className="ngo-grid">
          {PARTNER_NGOS.map((ngo) => (
            <article className="ngo-card" key={ngo.name}>
              <div>
                <h3>{ngo.name}</h3>
                <p>{ngo.description}</p>
              </div>
              <div className="ngo-meta">
                <span>
                  <MapPin size={11} style={{ display: "inline", marginRight: 4 }} />
                  {ngo.cityCoverage}
                </span>
                <span>
                  <Clock size={11} style={{ display: "inline", marginRight: 4 }} />
                  {ngo.pickupWindow}
                </span>
              </div>
              <div>
                <Button
                  variant="outline"
                  onClick={() => {
                    setNgoName(ngo.name);
                    document
                      .getElementById("donation-form-card")
                      ?.scrollIntoView({ behavior: "smooth" });
                    toast.info(`Selected ${ngo.name} for pickup scheduling.`);
                  }}
                >
                  Schedule pickup with {ngo.name}
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="card" id="donation-form-card">
        <div className="section-heading">
          <div>
            <h2>Schedule an NGO Pickup & Donation Ledger</h2>
            <p>
              Log surplus food handed over to partner NGOs and track total
              community meals served.
            </p>
          </div>
        </div>
        <form onSubmit={logDonation}>
          <div className="form-grid">
            <Field label="Date">
              <input
                type="date"
                value={donationDate}
                onChange={(e) => setDonationDate(e.target.value)}
                required
              />
            </Field>
            <Field label="NGO Partner">
              <select
                value={ngoName}
                onChange={(e) => setNgoName(e.target.value)}
              >
                {PARTNER_NGOS.map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Surplus food items">
              <input
                type="text"
                placeholder="e.g. Rice, Sambar, Chapati"
                value={foodItems}
                onChange={(e) => setFoodItems(e.target.value)}
                required
              />
            </Field>
            <Field label="Quantity (kg)">
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={quantityKg}
                onChange={(e) => setQuantityKg(e.target.value)}
                required
              />
            </Field>
          </div>
          <div style={{ marginTop: 14 }}>
            <Button type="submit">
              <Plus size={16} />
              Log donation pickup
            </Button>
          </div>
        </form>

        <div className="table-scroll" style={{ marginTop: 20 }}>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>NGO Partner</th>
                <th>Food items</th>
                <th>Quantity</th>
                <th>Est. meals</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {donations.map((d) => (
                <tr key={d.id}>
                  <td>{d.date}</td>
                  <td>
                    <b>{d.ngoName}</b>
                  </td>
                  <td>{d.foodItems}</td>
                  <td>{number(d.quantityKg, 1)} kg</td>
                  <td>{d.estimatedMeals} meals</td>
                  <td>
                    <button
                      type="button"
                      onClick={() => toggleStatus(d.id)}
                      style={{ background: "none", border: "none", padding: 0 }}
                      title="Click to toggle status"
                    >
                      <Badge
                        tone={d.status === "Delivered" ? "green" : "orange"}
                      >
                        {d.status}
                      </Badge>
                    </button>
                  </td>
                  <td>
                    <Button
                      variant="ghost"
                      aria-label={`Delete donation ${d.foodItems}`}
                      onClick={() => removeDonation(d.id)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="section-heading" style={{ marginBottom: 14 }}>
        <div>
          <h2>Circular Kitchen: Safe Reuse Hierarchy</h2>
          <p>
            Follow FSSAI “Save Food, Share Food” principles before anything goes
            to waste.
          </p>
        </div>
      </div>

      <section className="reuse-grid">
        <article className="reuse-card">
          <Badge tone="green">
            <ShieldCheck size={13} style={{ marginRight: 4 }} />
            Tier 1 · Safe Donation
          </Badge>
          <h3 style={{ marginTop: 10 }}>Untouched Surplus Food</h3>
          <ul>
            <li>Keep hot food above 60°C or chill below 5°C.</li>
            <li>Pack in clean, food-grade covered containers within 2 hours.</li>
            <li>Never mix served plate leftovers with fresh surplus.</li>
          </ul>
        </article>
        <article className="reuse-card">
          <Badge tone="orange">
            <Recycle size={13} style={{ marginRight: 4 }} />
            Tier 2 · Kitchen Upcycling
          </Badge>
          <h3 style={{ marginTop: 10 }}>Smart Next-Meal Reuse</h3>
          <ul>
            <li>Excess steamed rice → Lemon rice, Tamarind rice, or Veg pulao.</li>
            <li>Surplus plain dal → Dal paratha stuffing or soup base.</li>
            <li>Extra bread & idli → Bread upma, Idli fry, or crisp croutons.</li>
          </ul>
        </article>
        <article className="reuse-card">
          <Badge>
            <Sprout size={13} style={{ marginRight: 4 }} />
            Tier 3 · Compost & Biogas
          </Badge>
          <h3 style={{ marginTop: 10 }}>Unavoidable Prep Waste</h3>
          <ul>
            <li>Route vegetable peels and coffee/tea grounds to compost pits.</li>
            <li>Feed organic slurry into campus biogas digesters.</li>
            <li>Use nutrient-rich compost for hostel & campus gardens.</li>
          </ul>
        </article>
      </section>
    </div>
  );
}
