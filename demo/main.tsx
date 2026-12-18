import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { type AsyncSource, Periscope, type PeriscopeLayout, wordPrefixMatch } from "../src";
import "../src/styles.css";
import "./demo.css";
import { COMMANDS, type IconName, iconPaths, REGIONS, type Region } from "./data";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {iconPaths(name).map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

type Look = "default" | "custom" | "unstyled";
type Which = "commands" | "regions" | "server" | null;
type Server = "works" | "fails" | "hangs";

/**
 * A fake server for the async demo: it answers after 300 to 900ms, so
 * answers can arrive out of order. "fails" rejects every search; "hangs"
 * never answers, so the 4 second timeout fires. Typing "error" also fails.
 */
function fakeServer(mode: Server): AsyncSource<Region> {
  return (query, signal) =>
    new Promise((resolve, reject) => {
      if (mode === "hangs") return;
      const t = setTimeout(() => {
        if (mode === "fails" || query.toLowerCase().includes("error")) reject(new Error("The server answered 503."));
        else resolve(REGIONS.filter((r) => wordPrefixMatch(r.name, query)));
      }, 300 + Math.random() * 600);
      signal.addEventListener("abort", () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
}

const RECENT = ["inbox", "files", "settings", "calendar", "reports", "profile"];

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="seg">
      <legend>{label}</legend>
      <div className="seg-row">
        {options.map((o) => (
          <label key={o.value} className={o.value === value ? "on" : undefined}>
            <input type="radio" name={label} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function App() {
  const [which, setWhich] = useState<Which>(null);
  const [layout, setLayout] = useState<PeriscopeLayout>("auto");
  const [look, setLook] = useState<Look>("default");
  const [picked, setPicked] = useState<string>("");
  const [server, setServer] = useState<Server>("works");
  const source = useMemo(() => fakeServer(server), [server]);

  // Ctrl K (Cmd K on a Mac) opens the command search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setWhich("commands");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const common = {
    layout,
    unstyled: look === "unstyled",
    className: look === "custom" ? "demo-custom" : look === "unstyled" ? "demo-own" : undefined,
    onClose: () => setWhich(null),
  };

  return (
    <>
      <main className="page">
        <header className="hero">
          <h1>Periscope</h1>
          <p className="lead">
            Periscope is a UI pattern for search and pick lists on a phone. The search field sits at
            the bottom of a sheet, under your thumb, and the results rise upward from it, best match
            nearest the field. Scroll up to see more; type to zoom in. On a wide screen it becomes a
            command palette with the field on top.
          </p>
        </header>

        <section className="try" aria-label="Try it">
          <button type="button" className="big" onClick={() => setWhich("commands")}>
            <Icon name="search" /> Go to a page <kbd>Ctrl K</kbd>
          </button>
          <button type="button" className="big secondary" onClick={() => setWhich("regions")}>
            <Icon name="globe" /> Pick a country
          </button>
          <button type="button" className="big secondary" onClick={() => setWhich("server")}>
            <Icon name="cloud" /> Search a server
          </button>
          <p className="picked" aria-live="polite">{picked ? `You picked: ${picked}` : "Nothing picked yet."}</p>
        </section>

        <section className="options" aria-label="Options">
          <Segmented<PeriscopeLayout>
            label="Layout"
            value={layout}
            onChange={setLayout}
            options={[
              { value: "auto", label: "Auto" },
              { value: "sheet", label: "Sheet" },
              { value: "modal", label: "Modal" },
            ]}
          />
          <Segmented<Look>
            label="Look"
            value={look}
            onChange={setLook}
            options={[
              { value: "default", label: "Default" },
              { value: "custom", label: "CSS variables" },
              { value: "unstyled", label: "Unstyled" },
            ]}
          />
          <Segmented<Server>
            label="Fake server"
            value={server}
            onChange={setServer}
            options={[
              { value: "works", label: "Works" },
              { value: "fails", label: "Fails" },
              { value: "hangs", label: "Hangs" },
            ]}
          />
        </section>

        <section className="how">
          <h2>The pattern</h2>
          <ul>
            <li>The field is at the bottom of the sheet, where a thumb rests.</li>
            <li>Results stack upward from the field. The best match is the row nearest it.</li>
            <li>The list starts at the bottom. A chevron at the top shows while more rows are hidden above.</li>
            <li>The keyboard opens only when you tap the field, and the sheet rides on top of it.</li>
            <li>On a wide screen it is a modal with the field on top.</li>
            <li>It is an ARIA combobox: focus stays in the field, Up and Down move the highlight, Enter picks, Escape closes.</li>
            <li>
              Suggestions can come from a server. "Search a server" uses a fake one that answers in
              300 to 900ms: it shows a loading row, then the answer, and on a failure an error with a
              Retry button. Type "error", or set Fake server to Fails or Hangs, to see the error.
            </li>
          </ul>
          <p>
            This page uses <code>@prmichaelsen/periscope</code>, a React implementation of the
            pattern. The <a href="https://github.com/prmichaelsen/periscope">README</a> describes the
            pattern in enough detail to build it in any framework.
          </p>
        </section>
      </main>

      <nav className="thumb-bar" aria-label="Quick search">
        <button type="button" onClick={() => setWhich("commands")}>
          <Icon name="search" size={20} /> Search
        </button>
      </nav>

      <Periscope
        {...common}
        open={which === "commands"}
        title="Go to"
        placeholder="Go to a page"
        items={COMMANDS}
        idleItems={COMMANDS.filter((c) => RECENT.includes(c.id))}
        getKey={(c) => c.id}
        getLabel={(c) => c.label}
        onSelect={(c) => setPicked(c.label)}
        renderItem={(c) => (
          <>
            <Icon name={c.icon} />
            <span className="row-label">{c.label}</span>
            <span className="row-hint">{c.hint}</span>
          </>
        )}
      />

      <Periscope<Region>
        {...common}
        open={which === "server"}
        title="Server search"
        placeholder="Search countries on a server"
        source={source}
        timeoutMs={4000}
        getKey={(r) => r.code}
        getLabel={(r) => r.name}
        onSelect={(r) => setPicked(r.name)}
        renderItem={(r) => (
          <>
            <span className="code">{r.code}</span>
            <span className="row-label">{r.name}</span>
          </>
        )}
      />

      <Periscope<Region>
        {...common}
        open={which === "regions"}
        title="Country"
        placeholder="Search countries"
        items={REGIONS}
        getKey={(r) => r.code}
        getLabel={(r) => r.name}
        onSelect={(r) => setPicked(r.name)}
        renderItem={(r) => (
          <>
            <span className="code">{r.code}</span>
            <span className="row-label">{r.name}</span>
          </>
        )}
      />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
