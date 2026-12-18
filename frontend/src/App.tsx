import { lazy, Suspense, useState } from "react";
import {
  BrowserRouter,
  NavLink,
  Routes,
  Route,
  Navigate,
  Link,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  CalendarDays,
  ClipboardList,
  PackageOpen,
  Sparkles,
  Leaf,
  Menu,
  X,
  House,
  Calendar,
  UserMinus,
  HeartHandshake,
} from "lucide-react";
import { Toaster } from "sonner";
import Dashboard from "./pages/Dashboard";
import WeeklyMenu from "./pages/WeeklyMenu";
import WasteLog from "./pages/WasteLog";
import Inventory from "./pages/Inventory";
import Recommendations from "./pages/Recommendations";
import MealOptOut from "./pages/MealOptOut";
import Charity from "./pages/Charity";
import { productName } from "./types";
const Landing = lazy(() => import("./pages/Landing"));
function Workspace() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const pageName =
    (
      {
        "/dashboard": "Overview",
        "/menu": "Weekly Menu",
        "/waste-log": "Daily Waste Log",
        "/inventory": "Grocery Inventory",
        "/recommendations": "AI Recommendations",
        "/meal-opt-out": "Meal Opt-Out",
        "/charity": "Food Rescue & NGOs",
      } as Record<string, string>
    )[location.pathname] || "Workspace";
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  return (
    <div className="app-shell">
      <Toaster richColors position="bottom-right" />
      <button
        className="mobile-toggle"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
      {open && (
        <button
          className="nav-backdrop"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={open ? "sidebar open" : "sidebar"}>
        <a className="brand" href="/">
          <span className="brand-icon">
            <Leaf size={24} />
          </span>
          {productName}
          <span className="brand-dot">.</span>
        </a>
        <p className="brand-tagline">GOOD FOOD. LESS WASTE.</p>
        <span className="nav-label">WORKSPACE</span>
        <nav>
          {[
            { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
            { to: "/menu", label: "Weekly Menu", icon: CalendarDays },
            { to: "/waste-log", label: "Daily Waste Log", icon: ClipboardList },
            { to: "/inventory", label: "Grocery Inventory", icon: PackageOpen },
            {
              to: "/recommendations",
              label: "AI Recommendations",
              icon: Sparkles,
            },
            {
              to: "/meal-opt-out",
              label: "Meal Opt-Out",
              icon: UserMinus,
            },
            {
              to: "/charity",
              label: "Food Rescue & NGOs",
              icon: HeartHandshake,
            },
          ].map((i) => (
            <NavLink
              end={i.to === "/dashboard"}
              key={i.to}
              aria-label={i.label}
              to={i.to}
              onClick={() => setOpen(false)}
            >
              <i.icon size={19} />
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="purpose">
            <Leaf size={22} />
            <h3>
              Small changes.
              <br />
              Meaningful impact.
            </h3>
            <p>A more mindful kitchen, one meal at a time.</p>
            <NavLink to="/recommendations">
              Plan a better week <Sparkles size={15} />
            </NavLink>
          </div>
          <div className="facility">
            <span>OM</span>
            <div>
              <b>Your college mess</b>
              <small>Manager workspace</small>
            </div>
            <i />
          </div>
        </div>
      </aside>
      <div className="workspace">
        <div className="topbar">
          <span>
            <span className="workspace-breadcrumb-icon">
              <Leaf size={15} />
            </span>{" "}
            Your kitchen <span className="slash">/</span> <b>{pageName}</b>
          </span>
          <div className="topbar-tools">
            <span className="workspace-date">
              <Calendar size={14} />
              {dateLabel}
            </span>
            <Link
              to="/"
              className="workspace-home"
              aria-label="Visit landing page"
            >
              <House size={16} />
              <span>Back to home</span>
            </Link>
          </div>
        </div>
        <main>
          <Routes>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/menu" element={<WeeklyMenu />} />
            <Route path="/waste-log" element={<WasteLog />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/meal-opt-out" element={<MealOptOut />} />
            <Route path="/charity" element={<Charity />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
        <footer>
          OotaGPT · Thoughtful meals, lighter footprints.
          <span>
            LOCAL / TRUSTED DEMO <Leaf size={12} />
          </span>
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <Suspense
              fallback={
                <div style={{ minHeight: "100vh", background: "#102b22" }} />
              }
            >
              <Landing />
            </Suspense>
          }
        />
        <Route path="*" element={<Workspace />} />
      </Routes>
    </BrowserRouter>
  );
}
