import { useState } from "react";
import { Link } from "react-router-dom";
import { useReducedMotion } from "motion/react";
import {
  LayoutDashboard,
  Mouse,
  Leaf,
  Menu,
  X,
  Sparkles,
  CalendarDays,
  ClipboardList,
  PackageOpen,
  ChartNoAxesCombined,
  Check,
  Plus,
  Minus,
  Utensils,
  MoveDown,
  Heart,
  ScanLine,
} from "lucide-react";
import BlurText from "../components/react-bits/BlurText";
import Magnet from "../components/react-bits/Magnet";
import SpotlightCard from "../components/react-bits/SpotlightCard";
import "./Landing.css";
const previews = {
  "Weekly menu": {
    eyebrow: "MONDAY · YOUR WEEK, SORTED",
    title: "A good week starts with a good menu.",
    rows: [
      ["Breakfast", "Poha · Banana · Tea"],
      ["Lunch", "Dal · Rice · Chapati · Aloo Sabzi"],
      ["Snacks", "Samosa · Tea"],
      ["Dinner", "Rajma · Rice · Cucumber salad"],
    ],
    link: "/menu",
    action: "Plan your week",
  },
  "Waste logs": {
    eyebrow: "EVERY MEAL IS A DATA POINT",
    title: "A little attention to what’s left.",
    rows: [
      ["Plate waste", "Served, but left uneaten"],
      ["Surplus waste", "Prepared, but left unserved"],
      ["Preparation waste", "Trimmings from the kitchen"],
      ["A clearer picture", "Record attendance and prepared quantities"],
    ],
    link: "/waste-log",
    action: "Record a meal",
  },
  "Your pantry": {
    eyebrow: "KNOW WHAT’S ON THE SHELF",
    title: "Good ingredients deserve a plan.",
    rows: [
      ["Rice & grains", "Track each ingredient in its own unit"],
      ["Fresh produce", "Keep expiry dates in sight"],
      ["Running low?", "Spot empty stock before meal prep"],
      ["You’re in control", "Update quantities as your kitchen changes"],
    ],
    link: "/inventory",
    action: "Explore inventory",
  },
};
const faqs = [
  [
    "What does “oota” mean?",
    "Oota means a meal or food in Kannada. For us, it’s a reminder that behind every data point is a meal worth caring about.",
  ],
  [
    "How does the AI actually help?",
    "OotaGPT calculates attendance, consumption and waste trends first. Groq then uses that evidence, your current menu and your pantry to suggest a seven-day menu and practical changes. Cooking quantity suggestions come from backend calculations, not AI arithmetic.",
  ],
  [
    "Will it change my menu automatically?",
    "Never. Review the suggested timetable and its reasoning, then explicitly confirm before it replaces your active menu. Historical meal logs keep their original menu snapshots.",
  ],
  [
    "Can I use it without AI?",
    "Yes. Your dashboard, weekly timetable, waste logs and inventory work with MongoDB alone. Add Groq credentials on the backend when you want recommendations.",
  ],
  [
    "Is this ready for a public deployment?",
    "This version is built for local or trusted college-project demonstrations. Authentication is not included. Inventory is updated manually, and waste is measured per meal rather than per individual dish.",
  ],
];
export default function Landing() {
  const [navOpen, setNavOpen] = useState(false),
    [active, setActive] = useState<keyof typeof previews>("Weekly menu"),
    [faq, setFaq] = useState<number | null>(null);
  const reduced = useReducedMotion();
  const preview = previews[active];
  return (
    <div className="landing">
      <a href="#landing-content" className="landing-skip">
        Skip to content
      </a>
      <div className="landing-dark">
        <header className="landing-nav landing-wrap">
          <Link to="/" className="landing-brand" aria-label="OotaGPT home">
            <span>
              <Leaf size={25} />
            </span>
            OotaGPT<span className="landing-brand-period">.</span>
          </Link>
          <button
            className="landing-mobile-menu"
            aria-label={navOpen ? "Close menu" : "Open menu"}
            aria-expanded={navOpen}
            onClick={() => setNavOpen(!navOpen)}
          >
            {navOpen ? <X /> : <Menu />}
          </button>
          <nav
            aria-label="Main navigation"
            className={navOpen ? "landing-links is-open" : "landing-links"}
          >
            <a href="#why-oota" onClick={() => setNavOpen(false)}>
              Why OotaGPT
            </a>
            <a href="#how-it-works" onClick={() => setNavOpen(false)}>
              How it works
            </a>
            <a href="#inside" onClick={() => setNavOpen(false)}>
              The workspace
            </a>
          </nav>
          <Link to="/dashboard" className="landing-nav-cta">
            Open dashboard <LayoutDashboard size={16} />
          </Link>
        </header>
        <main id="landing-content" className="landing-main">
          <section
            className="landing-hero landing-wrap"
            aria-labelledby="hero-title"
          >
            <div className="landing-hero-copy">
              <div className="landing-pill">
                <span className="landing-mini-leaf">
                  <Leaf size={13} />
                </span>{" "}
                BUILT FOR THE NEXT GENERATION OF MESSES
              </div>
              <h1 id="hero-title">
                <span>Full plates.</span>
                <span className="landing-lime">Less waste.</span>
                <span>Better days.</span>
              </h1>
              <p>
                Big appetites. Smarter kitchens. Meet the mess management system
                that puts good food—and a little intelligence—first.
              </p>
              <div className="landing-hero-actions">
                <Magnet padding={35} magnetStrength={8} disabled={!!reduced}>
                  <Link to="/dashboard" className="landing-cta">
                    Let’s make a difference <Leaf size={18} />
                  </Link>
                </Magnet>
                <a href="#how-it-works" className="landing-secondary">
                  <span>
                    <Mouse size={17} />
                  </span>
                  See how it works
                </a>
              </div>
              <div className="landing-hero-note">
                <span>
                  <Check size={13} /> Your kitchen. Your call.
                </span>
                <span>
                  <Check size={13} /> Built for Indian college messes.
                </span>
              </div>
            </div>
            <div className="landing-hero-art">
              <div className="landing-orbit orbit-one" />
              <div className="landing-orbit orbit-two" />
              <div className="landing-orbit-caption">
                GOOD FOOD DESERVES A BETTER PLAN
              </div>
              <div className="landing-food">
                <img
                  src="/images/indian-thali.jpg"
                  width="1400"
                  height="933"
                  alt="An Indian thali with chapati, dal and vegetables"
                  fetchPriority="high"
                />
              </div>
              <div className="landing-floating-note note-top">
                <span className="landing-note-icon">
                  <Sparkles size={20} />
                </span>
                <div>
                  <small>A LITTLE INTELLIGENCE</small>
                  <strong>A more thoughtful menu.</strong>
                </div>
                <span className="landing-note-check">
                  <Check size={15} />
                </span>
              </div>
              <div className="landing-floating-note note-bottom">
                <div className="landing-note-ring">
                  <Leaf size={23} />
                </div>
                <div>
                  <small>LESS LEFT BEHIND.</small>
                  <strong>More to look forward to.</strong>
                </div>
              </div>
              <span className="landing-food-tag">
                Made for real kitchens. <Heart size={13} />
              </span>
              <span className="landing-art-spark spark-one" aria-hidden="true">
                <Leaf strokeWidth={1.35} />
              </span>
              <span className="landing-art-spark spark-two" aria-hidden="true">
                <Leaf strokeWidth={1.35} />
              </span>
            </div>
          </section>
          <div className="landing-bottomline landing-wrap">
            <span>LESS GUESSWORK. MORE GOOD.</span>
            <div>
              <span>Plan thoughtfully</span>
              <i />
              <span>Cook confidently</span>
              <i />
              <span>Waste mindfully</span>
            </div>
            <span className="landing-scroll-cue">
              SCROLL TO EXPLORE <MoveDown size={13} />
            </span>
          </div>
        </main>
      </div>
      <div className="landing-ticker" aria-hidden="true">
        <div>
          {[0, 1, 2, 3].map((i) => (
            <span key={i}>
              GOOD FOOD{" "}
              <span aria-hidden="true">
                <Leaf strokeWidth={1.35} />
              </span>{" "}
              SMARTER CHOICES{" "}
              <span aria-hidden="true">
                <Leaf strokeWidth={1.35} />
              </span>{" "}
              LIGHTER FOOTPRINTS{" "}
              <span aria-hidden="true">
                <Leaf strokeWidth={1.35} />
              </span>
            </span>
          ))}
        </div>
      </div>
      <section id="why-oota" className="landing-section landing-wrap">
        <div className="landing-section-intro">
          <div>
            <span className="landing-eyebrow">
              A LITTLE CARE GOES A LONG WAY
            </span>
            <h2>
              Your mess has potential.
              <br />
              <span>Let’s not waste it.</span>
            </h2>
          </div>
          <p>
            The best kitchens don’t just cook well. They notice what’s left,
            learn what works, and make the next meal a little better.
          </p>
        </div>
        <div className="landing-feature-grid">
          {[
            {
              icon: ScanLine,
              title: "See the whole plate.",
              text: "Plate waste, unserved surplus, preparation waste. Track all three separately and understand where to start.",
              link: "/waste-log",
              label: "Meet your waste log",
              className: "feature-track",
              art: (
                <div className="landing-waste-art">
                  <div>
                    <span>PLATE</span>
                    <i style={{ width: "73%" }} />
                  </div>
                  <div>
                    <span>SURPLUS</span>
                    <i style={{ width: "51%" }} />
                  </div>
                  <div>
                    <span>PREPARATION</span>
                    <i style={{ width: "32%" }} />
                  </div>
                  <small>Three categories. One clearer picture.</small>
                </div>
              ),
            },
            {
              icon: CalendarDays,
              title: "A week worth planning.",
              text: "Bring your menu, pantry and past meals together. Give every day a plan, with room for your judgement.",
              link: "/menu",
              label: "Explore weekly menus",
              className: "feature-plan",
              art: (
                <div className="landing-week-art">
                  {["M", "T", "W", "T", "F", "S", "S"].map((v, i) => (
                    <div key={i}>
                      <span>{v}</span>
                      <span className={i === 2 ? "selected" : ""}>
                        {i === 2 ? <Leaf size={19} /> : <Check size={15} />}
                      </span>
                    </div>
                  ))}
                </div>
              ),
            },
            {
              icon: Sparkles,
              title: "Intelligence. With intention.",
              text: "Turn real kitchen records into practical AI suggestions. You stay in charge of every menu change.",
              link: "/recommendations",
              label: "Discover recommendations",
              className: "feature-ai",
              art: (
                <div className="landing-ai-art">
                  <Sparkles size={26} />
                  <div>
                    <span>Historical patterns</span>
                    <span>Current pantry</span>
                    <span>Your preferences</span>
                  </div>
                  <div className="landing-ai-label">
                    A MORE THOUGHTFUL NEXT MEAL
                  </div>
                </div>
              ),
            },
          ].map((f) => (
            <SpotlightCard
              key={f.title}
              className={`landing-feature ${f.className}`}
              theme="light"
              spotlightColor="rgba(119, 166, 65, 0.5)"
            >
              <div className="landing-feature-icon">
                <f.icon size={22} />
              </div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
              {f.art}
              <Link to={f.link}>
                {f.label}
                <f.icon size={16} />
              </Link>
            </SpotlightCard>
          ))}
        </div>
      </section>
      <section id="how-it-works" className="landing-how">
        <div className="landing-wrap">
          <div className="landing-how-top">
            <div>
              <span className="landing-eyebrow">
                SMALL HABITS. A SMARTER KITCHEN.
              </span>
              <h2>
                From “how much?”
                <br />
                to <span>“just enough.”</span>
              </h2>
            </div>
            <div className="landing-how-statement">
              <BlurText
                text="Notice. Understand. Make the next meal better."
                delay={70}
                animateBy="words"
                direction="bottom"
                className="landing-reveal-copy"
              />
              <p>A simple loop for a kitchen that keeps learning.</p>
            </div>
          </div>
          <div className="landing-steps">
            {[
              {
                icon: ClipboardList,
                title: "Record the real picture.",
                text: "Log the meal, students served, food prepared and what was left. A few numbers give the next decision a better foundation.",
              },
              {
                icon: ChartNoAxesCombined,
                title: "Find the patterns.",
                text: "Explore trends by meal and menu combination. Keep preparation waste separate and let clear calculations tell the story.",
              },
              {
                icon: Utensils,
                title: "Make the next meal count.",
                text: "Review suggested dishes and cooking quantities. Choose what works for your kitchen, then approve your next weekly menu.",
              },
            ].map((s) => (
              <article key={s.title}>
                <span className="landing-step-icon">
                  <s.icon size={23} />
                </span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section id="inside" className="landing-section landing-wrap">
        <div className="landing-section-intro">
          <div>
            <span className="landing-eyebrow">LESS ADMIN. MORE APPETITE.</span>
            <h2>
              A calmer kitchen.
              <br />
              <span>One thoughtful workspace.</span>
            </h2>
          </div>
          <p>
            No scattered sheets. No complicated setup. Your timetable, waste
            records, groceries and recommendations, together at last.
          </p>
        </div>
        <div className="landing-product">
          <div className="landing-product-bar">
            <div>
              <i />
              <i />
              <i />
            </div>
            <span>ootagpt / your kitchen, organised</span>
            <span className="landing-preview-label">ILLUSTRATIVE PREVIEW</span>
          </div>
          <div className="landing-product-body">
            <aside>
              <div className="landing-preview-logo">
                <Leaf size={20} />
                OotaGPT.
              </div>
              <span className="landing-preview-aside-title">YOUR KITCHEN</span>
              {Object.keys(previews).map((key) => (
                <button
                  key={key}
                  aria-pressed={active === key}
                  className={active === key ? "active" : ""}
                  onClick={() => setActive(key as keyof typeof previews)}
                >
                  {key === "Weekly menu" ? (
                    <CalendarDays size={17} />
                  ) : key === "Waste logs" ? (
                    <ClipboardList size={17} />
                  ) : (
                    <PackageOpen size={17} />
                  )}
                  <span>{key}</span>
                </button>
              ))}
              <div className="landing-preview-foot">
                <Leaf size={27} />
                <p>
                  Good food.
                  <br />
                  Less left behind.
                </p>
              </div>
            </aside>
            <div className="landing-preview-content" key={active}>
              <span className="landing-eyebrow">{preview.eyebrow}</span>
              <h3>{preview.title}</h3>
              <div className="landing-preview-rows">
                {preview.rows.map(([title, desc], i) => (
                  <div key={title}>
                    <span className="landing-preview-row-icon">
                      {active === "Weekly menu" ? (
                        ["☀", "◒", "◌", "☾"][i]
                      ) : (
                        <Leaf size={17} />
                      )}
                    </span>
                    <b>{title}</b>
                    <span>{desc}</span>
                    <Check size={14} />
                  </div>
                ))}
              </div>
              <div className="landing-preview-bottom">
                <span>
                  <Check size={14} /> Simple by design. Thoughtful by nature.
                </span>
                <Link to={preview.link}>{preview.action}</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="landing-faq landing-wrap">
        <div>
          <span className="landing-eyebrow">GOOD QUESTIONS.</span>
          <h2>
            A little more
            <br />
            <span>food for thought.</span>
          </h2>
          <p>
            Built with practical kitchens in mind.
            <br />
            Here’s what you should know.
          </p>
        </div>
        <div className="landing-faq-list">
          {faqs.map(([q, a], i) => (
            <div
              className={
                faq === i ? "landing-faq-item expanded" : "landing-faq-item"
              }
              key={q}
            >
              <h3>
                <button
                  id={`faq-question-${i}`}
                  aria-expanded={faq === i}
                  aria-controls={`faq-answer-${i}`}
                  onClick={() => setFaq(faq === i ? null : i)}
                >
                  {q}
                  {faq === i ? <Minus size={18} /> : <Plus size={18} />}
                </button>
              </h3>
              <div
                id={`faq-answer-${i}`}
                role="region"
                aria-labelledby={`faq-question-${i}`}
                hidden={faq !== i}
              >
                <p>{a}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="landing-final">
        <div className="landing-wrap">
          <div className="landing-final-sprout">
            <Leaf size={38} />
          </div>
          <span className="landing-eyebrow">EVERY MEAL IS A FRESH START.</span>
          <h2>
            Good for your mess.
            <br />
            <span>Better for what’s next.</span>
          </h2>
          <p>
            Give your kitchen a little intelligence.
            <br />
            And your food the thought it deserves.
          </p>
          <Magnet disabled={!!reduced} padding={30} magnetStrength={8}>
            <Link className="landing-cta" to="/dashboard">
              Let’s get cooking <Utensils size={18} />
            </Link>
          </Magnet>
          <small>Your workspace is ready. Start with one meal.</small>
          <span className="landing-final-decoration" aria-hidden="true">
            <Leaf strokeWidth={1} />
          </span>
        </div>
      </section>
      <footer className="landing-footer landing-wrap">
        <Link className="landing-brand" to="/">
          <Leaf size={25} />
          OotaGPT.
        </Link>
        <p>Thoughtful meals. Lighter footprints.</p>
        <div>
          <a href="#why-oota">Our purpose</a>
          <Link to="/dashboard">Your dashboard</Link>
          <a href="#landing-content">Back to top</a>
        </div>
        <span>MADE WITH CARE. FOR FOOD THAT MATTERS.</span>
      </footer>
    </div>
  );
}
