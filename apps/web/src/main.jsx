import React, { useEffect, useState, useRef, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Car,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Navigation,
  Plus,
  Radio,
  Route,
  Search,
  ShieldCheck,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import "./styles.css";
import { api, getSession, backend, initializeAuth, mapsConfig, supabase } from "./auth";
import { createStateSync } from "../../../packages/client/state-sync.mjs";
import { createOfferTracker } from '../../../packages/client/ride-alerts.mjs';
const GoogleCityMap = lazy(() =>
  import("./maps/GoogleCityMap").then((module) => ({
    default: module.GoogleCityMap,
  })),
);
const LazyPlaceField = lazy(() =>
  import("./maps/PlaceField").then((module) => ({
    default: module.PlaceField,
  })),
);
import { validPoint, nearbyPoints, getDevicePoint, watchDevicePoint } from "./maps/points.mjs";
import {createLocationPublisher} from '../../../packages/client/location-publisher.mjs';
import { SupabaseLogin, ResetPassword, VerifiedPhone } from "./AuthForms";
import {DriverDocuments} from './DriverDocuments';

const money = (cents) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const statuses = {
  SEARCHING: "Buscando motorista",
  ACCEPTED: "A caminho",
  ARRIVED: "Motorista chegou",
  IN_PROGRESS: "Em andamento",
  COMPLETED: "Finalizada",
  CANCELLED: "Cancelada",
};
const roles = {
  admin: "Administração",
  passenger: "Passageiro",
  driver: "Motorista",
};
const places = [
  { label: "Praça da Sé", lat: -23.5505, lng: -46.6333 },
  { label: "Avenida Paulista · MASP", lat: -23.5614, lng: -46.6559 },
  { label: "Parque Ibirapuera", lat: -23.5874, lng: -46.6576 },
  { label: "Pinacoteca de São Paulo", lat: -23.5345, lng: -46.6339 },
  { label: "Terminal Tietê", lat: -23.5162, lng: -46.6252 },
];
function Badge({ status, children }) {
  return (
    <span className={`badge ${status?.toLowerCase() || ""}`}>
      <i />
      {children || statuses[status]}
    </span>
  );
}
function Empty({ icon: Icon = Route, title, children }) {
  return (
    <div className="empty">
      <Icon size={30} />
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Modal({ title, close, children }) {
  return (
    <div className="modal-backdrop" onClick={close}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="section-heading">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Fechar" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function Login({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("admin@demo.local");
  const [password, setPassword] = useState("demo1234");
  const [name, setName] = useState("");
  const [role, setRole] = useState("passenger");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await api(
        register ? "/auth/register" : "/auth/login",
        "POST",
        { email, password, name, role },
      );
      sessionStorage.setItem("mobilidade-session", JSON.stringify(session));
      onLogin(session);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-layout">
      <section className="login-story">
        <Brand />
        <div>
          <span className="eyebrow light">CADA CAMINHO, UMA POSSIBILIDADE</span>
          <h1>
            A cidade se move.
            <br />A gente conecta.
          </h1>
          <p>Passageiros, motoristas e frota em uma operação mais simples.</p>
          <div className="story-route">
            <span>
              <MapPin /> Seu próximo destino
            </span>
            <div />
            <span>
              <Navigation /> Começa por aqui
            </span>
          </div>
        </div>
        <small>Mobilidade · Primeira versão funcional</small>
      </section>
      <section className="login-form">
        <div className="login-box">
          <span className="eyebrow">BEM-VINDO À MOBILIDADE</span>
          <h2>{register ? "Crie sua conta" : "Tudo pronto para começar?"}</h2>
          <p className="muted">
            {register
              ? "Escolha seu perfil e faça parte da operação."
              : "Entre para acompanhar sua próxima viagem."}
          </p>
          <form onSubmit={submit}>
            {register && (
              <>
                <Field label="Seu nome">
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    maxLength={80}
                  />
                </Field>
                <Field label="Como você vai usar?">
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="passenger">Sou passageiro</option>
                    <option value="driver">Sou motorista</option>
                  </select>
                </Field>
              </>
            )}
            <Field label="E-mail">
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label="Senha">
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete={register ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="primary full" disabled={busy}>
              {busy
                ? "Aguarde…"
                : register
                  ? "Criar conta"
                  : "Entrar na plataforma"}
              <ArrowRight size={18} />
            </button>
          </form>
          <button
            className="text-button full"
            onClick={() => {
              setRegister(!register);
              setError("");
            }}
          >
            {register ? "Já tenho uma conta" : "Criar uma conta"}
          </button>
          <div className="demo-box">
            <span className="eyebrow">EXPLORE A DEMONSTRAÇÃO</span>
            <div className="demo-roles">
              {[
                ["admin", "Administrador"],
                ["passageiro", "Passageiro"],
                ["motorista", "Motorista"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setRegister(false);
                    setEmail(`${key}@demo.local`);
                    setPassword("demo1234");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <small>
              Senha: demo1234 · Dados fictícios · Sem cobranças reais
            </small>
            <small>Use outra aba para testar os perfis ao mesmo tempo.</small>
          </div>
        </div>
      </section>
    </main>
  );
}
function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Navigation size={23} fill="currentColor" />
      </span>
      mobilidade<span className="brand-dot">.</span>
    </div>
  );
}
function App() {
  const [session, setSession] = useState(getSession);
  const [recovering, setRecovering] = useState(
    backend === "supabase" && location.pathname === "/auth/reset",
  );
  const [state, setState] = useState(null);
  const [page, setPage] = useState("overview");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState(null);
  const [syncStatus, setSyncStatus] = useState('connecting');
  const stateSync = useRef(null);
  useEffect(() => {
    const onAuth = () => setSession(getSession());
    window.addEventListener("mobilidade-auth", onAuth);
    return () => window.removeEventListener("mobilidade-auth", onAuth);
  }, []);
  async function refresh() {
    await stateSync.current?.refresh();
  }
  useEffect(() => {
    if (!session) return;
    const offers=createOfferTracker();
    const sync = createStateSync({
      client: backend === 'supabase' ? supabase : null,
      userId: session.userId,
      load: () => api('/state'),
      onState: value => {
        setState(value); setUpdated(new Date()); setError('');
        const fresh=offers.update(value);
        if(fresh.length) {
          setNotice(fresh.length===1?'Nova corrida próxima disponível. Confira sua operação.':`${fresh.length} novas corridas próximas disponíveis.`);
          navigator.vibrate?.([200,100,200]);
        }
      },
      onStatus: setSyncStatus,
      onError: err => {
        if (err.status === 401) {
          sessionStorage.removeItem('mobilidade-session'); setSession(null); setState(null);
        } else setError(err.message);
      },
    });
    stateSync.current = sync;
    const resume = () => { if (document.visibilityState === 'visible') void sync.refresh(); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    return () => {
      sync.stop(); if (stateSync.current === sync) stateSync.current = null;
      document.removeEventListener('visibilitychange', resume); window.removeEventListener('online', resume);
    };
  }, [session?.token]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  async function mutate(path, method, body, message) {
    setBusy(true);
    setError("");
    try {
      const result = await api(path, method, body);
      await refresh();
      if (message) setNotice(message);
      return result;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setBusy(false);
    }
  }
  const act = (...args) =>
    mutate(...args)
      .then(() => true)
      .catch(() => false);
  async function logout() {
    try {
      await api("/auth/logout", "POST");
    } catch {}
    sessionStorage.removeItem("mobilidade-session");
    setSession(null);
    setState(null);
    setPage("overview");
  }
  if (recovering)
    return (
      <ResetPassword
        onDone={() => {
          history.replaceState(null, "", "/");
          setRecovering(false);
          setSession(getSession());
        }}
      />
    );
  if (!session)
    return backend === "supabase" ? (
      <SupabaseLogin onLogin={setSession} Brand={Brand} />
    ) : (
      <Login onLogin={setSession} />
    );
  if (!state)
    return (
      <main className="loading">
        <Brand />
        <p>{error || "Preparando sua operação…"}</p>
        <button onClick={logout}>Voltar ao login</button>
      </main>
    );
  const user = state.user;
  const admin = user.role === "admin";
  const nav = admin
    ? [
        ["overview", LayoutDashboard, "Visão geral"],
        ["rides", Route, "Corridas"],
        ["drivers", Users, "Motoristas"],
        ["fleet", Car, "Frota e locações"],
        ["wallet", Wallet, "Financeiro"],
      ]
    : [
        [
          "overview",
          Navigation,
          user.role === "driver" ? "Minha operação" : "Pedir uma corrida",
        ],
        ["rides", Route, "Minhas corridas"],
        ...(user.role === "driver"
          ? [["wallet", Wallet, "Minha carteira"]]
          : []),
      ];
  const title = nav.find((n) => n[0] === page)?.[2] || "Meu perfil";
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">
          {admin ? "CENTRAL DE OPERAÇÕES" : "SEU ESPAÇO"}
        </div>
        <nav>
          {nav.map(([key, Icon, label]) => (
            <button
              key={key}
              className={page === key ? "nav-item active" : "nav-item"}
              onClick={() => setPage(key)}
            >
              <Icon size={19} />
              {label}
              {key === "drivers" &&
                state.users.some((u) => u.role === "driver" && !u.approved) && (
                  <span className="nav-count">
                    {
                      state.users.filter(
                        (u) => u.role === "driver" && !u.approved,
                      ).length
                    }
                  </span>
                )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="environment">
            <span className="online-dot" />
            <div>
              <strong>
                {backend === "supabase"
                  ? "Banco Supabase conectado"
                  : "Ambiente de demonstração"}
              </strong>
              <small>Pagamentos simulados</small>
            </div>
          </div>
          <button className="nav-item" onClick={() => setPage("profile")}>
            <CircleHelp size={19} />
            Minha conta
          </button>
          <button className="account" onClick={() => setPage("profile")}>
            <span className="avatar">
              {user.name
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </span>
            <span>
              <strong>{user.name}</strong>
              <small>{roles[user.role]}</small>
            </span>
            <ChevronRight size={17} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <span className="live-status">
              <span className="online-dot" />
              {updated
                ? `${syncStatus==='live'?'Ao vivo':syncStatus==='reconnecting'?'Reconectando · atualização periódica':'Atualizado'} às ${updated.toLocaleTimeString("pt-BR")}`
                : "Conectando"}
            </span>
            <button
              className="icon-button"
              aria-label="Meu perfil"
              title="Meu perfil"
              onClick={() => setPage("profile")}
            >
              <User size={19} />
            </button>
            <button
              className="icon-button"
              aria-label="Sair da conta"
              title="Sair"
              onClick={logout}
            >
              <LogOut size={19} />
            </button>
          </div>
        </header>
        <main className="content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {admin ? "SUA OPERAÇÃO, EM MOVIMENTO" : "VAMOS JUNTOS"}
              </span>
              <h1>
                {page === "overview"
                  ? admin
                    ? "Uma visão de cada caminho."
                    : `Olá, ${user.name.split(" ")[0]}.`
                  : title}
              </h1>
              <p>
                {page === "overview"
                  ? admin
                    ? "Acompanhe as viagens, cuide da frota e mantenha tudo conectado."
                    : user.role === "driver"
                      ? "Fique disponível e encontre sua próxima corrida."
                      : "Escolha seu destino. Nós conectamos o caminho."
                  : "Tudo o que você precisa, em um só lugar."}
              </p>
            </div>
            <span className="date-chip">
              {new Date().toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "long",
              })}
            </span>
          </div>
          {error && (
            <div className="alert error" role="alert">
              {error}
              <button aria-label="Fechar erro" onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success" role="status">
              <Check size={18} />
              {notice}
            </div>
          )}
          {page === "overview" &&
            (admin ? (
              <Overview state={state} setPage={setPage} />
            ) : (
              <RideWorkspace state={state} act={act} busy={busy} />
            ))}
          {page === "rides" && <Rides state={state} />}{" "}
          {page === "drivers" && admin && (
            <Drivers state={state} act={act} busy={busy} />
          )}{" "}
          {page === "fleet" && admin && (
            <Fleet state={state} mutate={mutate} act={act} busy={busy} />
          )}{" "}
          {page === "wallet" && <Finance state={state} />}{" "}
          {page === "profile" && (
            <Profile user={user} mutate={mutate} busy={busy} />
          )}
          <footer>
            <span>
              mobilidade. <span>Feito para conectar caminhos.</span>
            </span>
            <span>
              Versão 0.2 ·{" "}
              {backend === "supabase"
                ? "Supabase · valores simulados"
                : "Demonstração local"}
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
function Overview({ state, setPage }) {
  const completed = state.rides.filter((r) => r.status === "COMPLETED");
  const drivers = state.users.filter((u) => u.role === "driver");
  const active = state.rides.filter(
    (r) => !["COMPLETED", "CANCELLED"].includes(r.status),
  );
  const pending = drivers.filter((d) => !d.approved);
  return (
    <>
      <div className="metrics">
        <Metric
          label="Volume de corridas"
          value={state.rides.length}
          icon={Route}
          hint={`${completed.length} finalizadas nesta demonstração`}
        />
        <Metric
          label="Motoristas disponíveis"
          value={drivers.filter((d) => d.online && d.approved).length}
          icon={Users}
          hint={`${drivers.length} motoristas na plataforma`}
        />
        <Metric
          label="Faturamento simulado"
          value={money(completed.reduce((sum, r) => sum + r.fareCents, 0))}
          icon={Wallet}
          hint="Total bruto das viagens finalizadas"
        />
        <Metric
          label="Veículos na frota"
          value={state.vehicles.length.toString().padStart(2, "0")}
          icon={Car}
          hint={`${state.rentals.filter((r) => r.active).length} com locação ativa`}
        />
      </div>
      <div className="overview-grid">
        <section className="card map-card">
          <div className="section-heading">
            <div>
              <h2>
                Operação ao vivo <span className="small-dot" />
              </h2>
              <p>
                {mapsConfig.enabled
                  ? "Localização dos motoristas e das viagens"
                  : "São Paulo · Mapa de demonstração"}
              </p>
            </div>
            <Badge status="accepted">{active.length} em operação</Badge>
          </div>
          <CityMap
            drivers={drivers.filter((d) => d.online && d.approved)}
            rides={active}
          />
          <div className="map-caption">
            <span>
              <i className="legend green" />
              Motoristas disponíveis
            </span>
            <span>
              <i className="legend black" />
              Origem da viagem
            </span>
            <span>
              {mapsConfig.enabled
                ? "Google Maps"
                : "Mapa ilustrativo · Google Maps pendente"}
            </span>
          </div>
        </section>
        <div className="overview-side">
          <section className="card pending-card">
            <div className="section-heading">
              <h2>Precisam de você</h2>
              <span className="number-bubble">{pending.length}</span>
            </div>
            {pending.length ? (
              <>
                <div className="pending-illustration">
                  <ShieldCheck size={25} />
                </div>
                <h3>Novos caminhos esperando</h3>
                <p>
                  {pending.length} motorista(s) aguardando sua aprovação para
                  começar a rodar.
                </p>
                <button
                  className="secondary full"
                  onClick={() => setPage("drivers")}
                >
                  Revisar motoristas
                  <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <Empty icon={ShieldCheck} title="Tudo em dia">
                Nenhuma aprovação pendente.
              </Empty>
            )}
          </section>
          <section className="dark-card">
            <div className="eyebrow light">FROTA CONECTADA</div>
            <Car size={30} />
            <h3>Sua frota, bem cuidada.</h3>
            <p>Gerencie veículos e vincule motoristas em poucos passos.</p>
            <button onClick={() => setPage("fleet")}>
              Gerenciar frota <ArrowUpRight size={17} />
            </button>
          </section>
        </div>
      </div>
      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Últimas corridas</h2>
            <p>Os movimentos mais recentes da sua operação.</p>
          </div>
          <button className="text-button" onClick={() => setPage("rides")}>
            Ver todas
            <ArrowRight size={16} />
          </button>
        </div>
        <RideTable state={state} rides={state.rides.slice(0, 5)} />
      </section>
    </>
  );
}
function Metric({ label, value, icon: Icon, hint }) {
  return (
    <section className="metric card">
      <div>
        <span>{label}</span>
        <Icon size={19} />
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </section>
  );
}
function CityMap(props) {
  return mapsConfig.enabled ? (
    <Suspense
      fallback={
        <div className="city-map map-loading" role="status">
          Carregando mapa…
        </div>
      }
    >
      <GoogleCityMap {...props} />
    </Suspense>
  ) : (
    <IllustratedCityMap {...props} />
  );
}
function PlaceField(props) {
  return (
    <Suspense
      fallback={
        <div className="field">
          <span>{props.label}</span>
          <input disabled placeholder="Carregando busca…" />
        </div>
      }
    >
      <LazyPlaceField {...props} />
    </Suspense>
  );
}
function IllustratedCityMap({ drivers = [], rides = [], origin, destination }) {
  const position = (p) => ({
    left: `${Math.max(8, Math.min(90, 50 + (p.lng + 46.64) * 650))}%`,
    top: `${Math.max(10, Math.min(85, 45 - (p.lat + 23.55) * 620))}%`,
  });
  return (
    <div
      className="city-map"
      aria-label="Mapa ilustrativo de São Paulo, sem rotas viárias reais"
    >
      <svg
        className="map-streets"
        viewBox="0 0 800 500"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <rect width="800" height="500" fill="#eef0e9" />
        <path
          d="M560 -50 Q455 100 570 210 T610 560"
          stroke="#d6e5e5"
          strokeWidth="44"
          fill="none"
        />
        <path
          d="M35 80 L165 35 245 116 170 188 55 160Z M640 300 L750 280 790 385 678 415Z M220 390L340 356 390 468 262 510Z"
          fill="#d8e5d2"
        />
        {Array.from({ length: 17 }, (_, i) => (
          <path
            key={i}
            d={`M${i * 70 - 250} -40 L${i * 70 + 90} 560 M-50 ${i * 57 - 100} L850 ${i * 57 - 290}`}
            stroke="#fff"
            strokeWidth={i % 3 === 0 ? 13 : 7}
            fill="none"
          />
        ))}
        <path
          d="M-10 430Q280 270 810 40 M30 -20Q320 235 805 350"
          stroke="#e1d4b1"
          strokeWidth="17"
          fill="none"
        />
        <path
          d="M-10 430Q280 270 810 40 M30 -20Q320 235 805 350"
          stroke="#fff8e3"
          strokeWidth="11"
          fill="none"
        />
        {(origin || rides[0]?.origin) && (
          <path
            d="M410 240 Q360 320 290 350 T240 420"
            stroke="#24966a"
            strokeWidth="5"
            fill="none"
            strokeDasharray="9 5"
          />
        )}
      </svg>
      <span className="map-label label-1">REPÚBLICA</span>
      <span className="map-label label-2">BELA VISTA</span>
      <span className="map-label label-3">LIBERDADE</span>
      <span className="map-label label-4">SÃO PAULO</span>
      <span className="park-label">
        Parque
        <br />
        da Aclimação
      </span>
      {drivers
        .filter((d) => Number.isFinite(d.lat))
        .map((d) => (
          <span
            key={d.id}
            title={d.name}
            style={position(d)}
            className="map-marker car-marker"
          >
            <Car size={19} />
          </span>
        ))}
      {(origin || rides[0]?.origin) && (
        <span
          title="Origem"
          style={position(origin || rides[0].origin)}
          className="map-marker origin-marker"
        >
          <User size={18} />
        </span>
      )}
      {(destination || rides[0]?.destination) && (
        <span
          title="Destino"
          style={position(destination || rides[0].destination)}
          className="map-marker destination-marker"
        >
          <MapPin size={19} />
        </span>
      )}
      <span className="map-scale">
        Mapa de demonstração · Sem navegação GPS
      </span>
    </div>
  );
}
function RideTable({ state, rides }) {
  if (!rides.length)
    return (
      <Empty title="O próximo caminho começa aqui">
        As corridas aparecerão aqui assim que um passageiro fizer uma
        solicitação.
      </Empty>
    );
  const name = (id) =>
    state.users.find((u) => u.id === id)?.name || "Aguardando";
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>VIAGEM</th>
            <th>PASSAGEIRO</th>
            <th>MOTORISTA</th>
            <th>VALOR ESTIMADO</th>
            <th>STATUS</th>
          </tr>
        </thead>
        <tbody>
          {rides.map((r) => (
            <tr key={r.id}>
              <td>
                <strong>{r.origin.label}</strong>
                <small>
                  <ArrowDownLeft size={12} />
                  {r.destination.label}
                </small>
              </td>
              <td>{name(r.passengerId)}</td>
              <td>{name(r.driverId)}</td>
              <td className="table-money">{money(r.fareCents)}</td>
              <td>
                <Badge status={r.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Rides({ state }) {
  const [filter, setFilter] = useState("ALL");
  return (
    <section className="card">
      <div className="section-heading">
        <h2>
          Histórico de viagens{" "}
          <span className="muted">({state.rides.length})</span>
        </h2>
        <select
          aria-label="Filtrar status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="ALL">Todos os status</option>
          {Object.entries(statuses).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <RideTable
        state={state}
        rides={state.rides.filter(
          (r) => filter === "ALL" || r.status === filter,
        )}
      />
    </section>
  );
}
function Drivers({ state, act, busy }) {
  const [documentDriver,setDocumentDriver]=useState(null);
  const [search, setSearch] = useState("");
  const drivers = state.users.filter(
    (u) =>
      u.role === "driver" &&
      `${u.name} ${u.email}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (<>
    <section className="card">
      <div className="section-heading">
        <div>
          <h2>Quem move a cidade</h2>
          <p>Controle a aprovação e a disponibilidade dos motoristas.</p>
        </div>
        <label className="search-input">
          <Search size={17} />
          <input
            aria-label="Buscar motorista"
            placeholder="Buscar motorista"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {!drivers.length ? (
        <Empty icon={Users} title="Nenhum motorista encontrado">
          Tente buscar por outro nome ou e-mail.
        </Empty>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>MOTORISTA</th>
                <th>CADASTRO</th>
                <th>DISPONIBILIDADE</th>
                <th>AÇÃO</th>
              </tr>
            </thead>
            <tbody>
              {drivers.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.name}</strong>
                    <small>{d.email}</small>
                  </td>
                  <td>
                    <Badge status={d.approved ? "completed" : "searching"}>
                      {d.approved ? "Aprovado" : "Pendente"}
                    </Badge>
                  </td>
                  <td>{d.online ? "Disponível" : "Offline"}</td>
                  <td>
                    {backend==='supabase'&&<button className="secondary" onClick={()=>setDocumentDriver(d.id)}>Documentos</button>}
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        act(
                          `/drivers/${d.id}/approval`,
                          "PATCH",
                          { approved: !d.approved },
                          d.approved
                            ? "Aprovação suspensa."
                            : "Motorista aprovado.",
                        )
                      }
                    >
                      {d.approved ? "Suspender" : "Aprovar motorista"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="info-note">
        <ShieldCheck size={18} />
        {backend==='supabase'?'Novas aprovações exigem CNH e CRLV analisados e aprovados.':'Aprovação manual na demonstração local.'}
      </div>
    </section>
    {documentDriver&&state.users.find(user=>user.id===documentDriver)&&<DriverDocuments key={documentDriver} driver={state.users.find(user=>user.id===documentDriver)} admin close={()=>setDocumentDriver(null)} onApprove={async()=>{if(!await act(`/drivers/${documentDriver}/approval`,'PATCH',{approved:true},'Motorista aprovado.'))throw new Error('Não foi possível liberar o motorista. Confira o aviso do painel.');}}/>}
    </>
  );
}
function Fleet({ state, mutate, act, busy }) {
  const [modal, setModal] = useState(null);
  const [formError, setFormError] = useState("");
  const activeRentals = state.rentals.filter((r) => r.active);
  const freeDrivers = state.users.filter(
    (u) =>
      u.role === "driver" &&
      u.approved &&
      !activeRentals.some((r) => r.driverId === u.id),
  );
  const freeVehicles = state.vehicles.filter(
    (v) => v.active && !activeRentals.some((r) => r.vehicleId === v.id),
  );
  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (modal === "vehicle")
        await mutate(
          "/vehicles",
          "POST",
          { ...form, year: Number(form.year) },
          "Veículo cadastrado.",
        );
      else
        await mutate(
          "/rentals",
          "POST",
          { ...form, dailyCents: Math.round(Number(form.daily) * 100) },
          "Locação ativada.",
        );
      setModal(null);
    } catch (error) {
      setFormError(error.message);
    }
  }
  return (
    <>
      <div className="action-bar">
        <div className="tabs">
          <span className="selected">
            Todos os veículos <b>{state.vehicles.length}</b>
          </span>
        </div>
        <div className="button-group">
          <button
            className="secondary"
            disabled={!freeVehicles.length || !freeDrivers.length}
            title="Requer motorista aprovado e veículo sem locação"
            onClick={() => {
              setModal("rental");
              setFormError("");
            }}
          >
            Vincular locação
          </button>
          <button
            className="primary"
            onClick={() => {
              setModal("vehicle");
              setFormError("");
            }}
          >
            <Plus size={17} />
            Cadastrar veículo
          </button>
        </div>
      </div>
      <div className="fleet-grid">
        {state.vehicles.map((v) => {
          const rental = activeRentals.find((r) => r.vehicleId === v.id);
          const driver = state.users.find((u) => u.id === rental?.driverId);
          return (
            <section key={v.id} className="card vehicle-card">
              <div className="vehicle-image">
                <Car size={86} strokeWidth={1} />
                <span className="plate">{v.plate}</span>
              </div>
              <div className="vehicle-content">
                <div className="section-heading">
                  <h2>{v.model}</h2>
                  <Badge status={rental ? "accepted" : "completed"}>
                    {rental ? "Alugado" : "Disponível"}
                  </Badge>
                </div>
                <p className="muted">{v.year} · Frota da plataforma</p>
                <div className="vehicle-detail">
                  <User size={16} />
                  <span>{driver?.name || "Sem motorista vinculado"}</span>
                </div>
                {rental && (
                  <>
                    <div className="vehicle-detail">
                      <CreditCard size={16} />
                      <span>
                        {money(rental.dailyCents)} / dia · retenção simulada
                      </span>
                    </div>
                    <button
                      className="text-button danger"
                      disabled={busy}
                      onClick={() =>
                        act(
                          `/rentals/${rental.id}/end`,
                          "POST",
                          {},
                          "Locação encerrada.",
                        )
                      }
                    >
                      Encerrar locação
                    </button>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {!state.vehicles.length && (
        <Empty icon={Car} title="Sua frota começa aqui">
          Cadastre o primeiro veículo da plataforma.
        </Empty>
      )}
      {modal && (
        <Modal
          title={modal === "vehicle" ? "Cadastrar veículo" : "Vincular locação"}
          close={() => setModal(null)}
        >
          <form onSubmit={submit}>
            {modal === "vehicle" ? (
              <>
                <Field label="Modelo">
                  <input
                    name="model"
                    placeholder="Ex.: Chevrolet Onix"
                    required
                    maxLength={80}
                  />
                </Field>
                <Field label="Placa">
                  <input
                    name="plate"
                    placeholder="ABC1D23"
                    required
                    maxLength={8}
                  />
                </Field>
                <Field label="Ano">
                  <input
                    type="number"
                    name="year"
                    defaultValue={2024}
                    min={1990}
                    max={new Date().getFullYear() + 1}
                    required
                  />
                </Field>
              </>
            ) : (
              <>
                <Field label="Motorista aprovado">
                  <select name="driverId" required>
                    {freeDrivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Veículo disponível">
                  <select name="vehicleId" required>
                    {freeVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.model} · {v.plate}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Diária (R$)">
                  <input
                    type="number"
                    name="daily"
                    min="0.01"
                    max="1000"
                    step="0.01"
                    defaultValue="80"
                    required
                  />
                </Field>
                <p className="muted">
                  Contrato assinado fora do app. Esta vinculação ativa apenas a
                  retenção demonstrativa sobre as corridas.
                </p>
              </>
            )}
            {formError && (
              <p className="error" role="alert">
                {formError}
              </p>
            )}
            <button className="primary full" disabled={busy}>
              {busy ? "Salvando…" : "Salvar"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function RideWorkspace({ state, act, busy }) {
  const user = state.user;
  const driver = user.role === "driver";
  const [origin, setOrigin] = useState(mapsConfig.enabled ? null : places[0]);
  const [destination, setDestination] = useState(
    mapsConfig.enabled ? null : places[1],
  );
  const [quoteState, setQuoteState] = useState(null);
  const [quoteFailure, setQuoteFailure] = useState(null);
  const [recalculate, setRecalculate] = useState(0);
  const [rideRoute, setRideRoute] = useState(null);
  const journeyKey =
    validPoint(origin) && validPoint(destination)
      ? JSON.stringify([origin, destination])
      : null;
  const selectedQuote = quoteState?.key === journeyKey ? quoteState?.value : null;
  const estimate = selectedQuote?.quoteId && state.rides.some(ride => ride.quoteId === selectedQuote.quoteId) ? null : selectedQuote;
  const quoteError =
    quoteFailure?.key === journeyKey ? quoteFailure?.message : "";
  const sameLocation = nearbyPoints(origin, destination);
  const active = state.rides.find(
    (r) =>
      !["COMPLETED", "CANCELLED"].includes(r.status) &&
      (driver ? r.driverId === user.id : r.passengerId === user.id),
  );
  const available = state.rides.filter((r) => r.status === "SEARCHING");
  const counterpart = state.users.find(
    (u) => u.id === (driver ? active?.passengerId : active?.driverId),
  );
  const [gps, setGps] = useState("");
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsUser,setGpsUser]=useState('');
  useEffect(()=>{
    if(!driver||!user.online||gpsUser!==user.id) return;
    let alive=true, stopCurrent=()=>{};
    function start() {
      stopCurrent();
      if(document.visibilityState!=='visible') return;
      const publisher=createLocationPublisher({send:point=>api('/driver/location','PATCH',point),onError:error=>{if(alive)setGps(error.message);}});
      const unwatch=watchDevicePoint(point=>publisher.push(point),error=>{if(alive)setGps(error.message);});
      stopCurrent=()=>{unwatch();publisher.stop();};
    }
    start();document.addEventListener('visibilitychange',start);
    return ()=>{alive=false;stopCurrent();document.removeEventListener('visibilitychange',start);};
  },[driver,user.online,user.id,gpsUser]);
  useEffect(() => {
    if (!active?.id || active.routeProvider !== 'google') return;
    let alive = true;
    api(`/rides/${active.id}/route`).then(value => {
      if (alive) setRideRoute({id:active.id,...value});
    }).catch(() => { if (alive) setRideRoute({id:active.id,error:'Não foi possível carregar o traçado da viagem.'}); });
    return () => { alive = false; };
  }, [active?.id, active?.routeProvider]);
  useEffect(() => {
    if (!estimate?.quoteId || active) return;
    const delay = Date.parse(estimate.expiresAt) - Date.now();
    const timer = setTimeout(() => {
      setQuoteState(null);
      setQuoteFailure({key:journeyKey,message:'A cotação expirou. Recalcule o trajeto para solicitar.'});
    }, Math.max(0, delay));
    return () => clearTimeout(timer);
  }, [estimate, journeyKey, active?.id]);
  useEffect(() => {
    if (driver || active || !journeyKey || sameLocation) return;
    let ignore = false;
    api("/quotes", "POST", { origin, destination })
      .then((value) => {
        if (!ignore) {
          setQuoteState({ key: journeyKey, value });
          setQuoteFailure(null);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setQuoteState(null);
          setQuoteFailure({ key: journeyKey, message: error.message });
        }
      });
    return () => {
      ignore = true;
    };
  }, [origin, destination, journeyKey, sameLocation, driver, active?.id, recalculate]);
  async function locateOrigin() {
    setGpsBusy(true);
    setGps("");
    try {
      const point = await getDevicePoint();
      setOrigin({ lat: point.lat, lng: point.lng, label: point.label });
      setGps(
        `Origem definida pelo GPS${Number.isFinite(point.accuracy) ? ` · precisão aproximada de ${Math.round(point.accuracy)} m` : ""}.`,
      );
    } catch (error) {
      setGps(error.message);
    } finally {
      setGpsBusy(false);
    }
  }
  async function transmitGps() {
    setGpsBusy(true);
    setGps("");
    try {
      const point = await getDevicePoint();
      const ok = await act(
        "/driver/location",
        "PATCH",
        { lat: point.lat, lng: point.lng },
        "Localização GPS atualizada.",
      );
      if (ok) {
        setGpsUser(user.id);
        setGps("GPS ativo enquanto você estiver disponível e com esta tela aberta.");
      }
    } catch (error) {
      setGps(error.message);
    } finally {
      setGpsBusy(false);
    }
  }
  async function toggleAvailability() {
    setGps("");
    setGpsBusy(true);
    try {
      let point = { lat: user.lat ?? -23.552, lng: user.lng ?? -46.638 };
      if (!user.online && (mapsConfig.enabled || backend==='supabase')) point = await getDevicePoint();
      const ok = await act(
        "/driver/availability",
        "PATCH",
        { online: !user.online, lat: point.lat, lng: point.lng },
        user.online ? "Você está offline." : "Você está disponível.",
      );
      if(ok) setGpsUser(user.online?'':user.id);
    } catch (error) {
      setGps(error.message);
    } finally {
      setGpsBusy(false);
    }
  }
  const next = {
    ACCEPTED: ["ARRIVED", "Cheguei ao local"],
    ARRIVED: ["IN_PROGRESS", "Iniciar corrida"],
    IN_PROGRESS: ["COMPLETED", "Finalizar corrida"],
  };
  return (
    <div className="ride-grid">
      <section className="card ride-controls">
        {driver && (
          <>
            <div className="section-heading">
              <h2>Sua disponibilidade</h2>
              <Badge status={user.online ? "completed" : "cancelled"}>
                {user.online ? "Online" : "Offline"}
              </Badge>
            </div>
            {!user.approved ? (
              <div className="info-note">
                Seu cadastro aguarda aprovação do administrador.
              </div>
            ) : (
              <>
                <button
                  className={user.online ? "secondary full" : "primary full"}
                  disabled={busy || gpsBusy}
                  onClick={toggleAvailability}
                >
                  {user.online ? "Ficar offline" : "Ficar disponível"}
                </button>
                <p className="muted small">
                  {mapsConfig.enabled
                    ? "GPS atualizado enquanto estiver disponível e com esta tela aberta. Chamadas em até 15 km."
                    : "Demonstração iniciada no centro de São Paulo. Chamadas em um raio de 15 km."}
                </p>
                <button
                  className="text-button"
                  disabled={busy || gpsBusy || !user.online}
                  onClick={transmitGps}
                >
                  <Navigation size={15} />
                  {gpsUser===user.id?'Atualizar meu GPS':'Ativar GPS contínuo nesta tela'}
                </button>
                {gps && (
                  <p className="small muted" role="status">
                    {gps}
                  </p>
                )}
              </>
            )}
            <hr />
          </>
        )}
        {active ? (
          <>
            <span className="eyebrow">SUA CORRIDA</span>
            <h2>{statuses[active.status]}</h2>
            <div className="journey">
              <div>
                <span className="journey-dot" />
                <span>
                  <small>ORIGEM</small>
                  <strong>{active.origin.label}</strong>
                </span>
              </div>
              <div>
                <MapPin size={17} />
                <span>
                  <small>DESTINO</small>
                  <strong>{active.destination.label}</strong>
                </span>
              </div>
            </div>
            <div className="fare-row">
              <span>Valor estimado</span>
              <strong>{money(active.fareCents)}</strong>
            </div>
            <p className="small muted">
              {active.distanceKm} km · {active.durationMin} min · {active.routeProvider === 'google' ? 'trajeto de carro, sem cobrança real' : 'estimativa demonstrativa'}
            </p>
            {counterpart && (
              <div className="counterpart">
                <span className="avatar">{counterpart.name[0]}</span>
                <div>
                  <small>{driver ? "Seu passageiro" : "Seu motorista"}</small>
                  <strong>{counterpart.name}</strong>
                </div>
                {counterpart.phone ? (
                  <a
                    className="secondary"
                    href={`https://wa.me/${counterpart.phone}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp
                  </a>
                ) : (
                  <span className="small muted">Sem telefone</span>
                )}
              </div>
            )}
            {driver && next[active.status] && (
              <button
                className="primary full"
                disabled={busy}
                onClick={() =>
                  act(
                    `/rides/${active.id}/status`,
                    "POST",
                    { status: next[active.status][0] },
                    next[active.status][0] === "COMPLETED"
                      ? "Corrida finalizada. Saldo demonstrativo atualizado."
                      : "Status atualizado.",
                  )
                }
              >
                {next[active.status][1]}
                <ArrowRight size={17} />
              </button>
            )}
            {["SEARCHING", "ACCEPTED", "ARRIVED"].includes(active.status) && (
              <button
                className="text-button danger full"
                disabled={busy}
                onClick={() =>
                  act(
                    `/rides/${active.id}/status`,
                    "POST",
                    { status: "CANCELLED" },
                    "Corrida cancelada.",
                  )
                }
              >
                Cancelar corrida
              </button>
            )}
            {active.status === "SEARCHING" && (
              <p className="searching-note">
                <Radio size={17} />
                Aguardando um motorista próximo…
              </p>
            )}
          </>
        ) : driver ? (
          <>
            <h2>Chamadas próximas</h2>
            {available.length ? (
              available.map((r) => (
                <div className="call-card" key={r.id}>
                  <Badge status="SEARCHING" />
                  <h3>{r.origin.label}</h3>
                  <p>
                    <ArrowDownLeft size={14} />
                    {r.destination.label}
                  </p>
                  <div className="fare-row">
                    <span>
                      {r.distanceKm} km · {r.durationMin} min
                    </span>
                    <strong>{money(r.fareCents)}</strong>
                  </div>
                  <button
                    className="primary full"
                    disabled={busy || !user.online || !user.approved}
                    onClick={() =>
                      act(
                        `/rides/${r.id}/accept`,
                        "POST",
                        {},
                        "Corrida aceita! Vá até o passageiro.",
                      )
                    }
                  >
                    Aceitar corrida
                    <ArrowRight size={17} />
                  </button>
                </div>
              ))
            ) : (
              <Empty icon={Radio} title="Aguardando o próximo caminho">
                As solicitações próximas aparecem aqui enquanto você estiver
                disponível.
              </Empty>
            )}
          </>
        ) : (
          <>
            <span className="eyebrow">UMA CATEGORIA. MUITOS CAMINHOS.</span>
            <h2>Para onde vamos?</h2>
            {mapsConfig.enabled ? (
              <>
                <PlaceField
                  label="Local de partida"
                  value={origin}
                  onChange={setOrigin}
                  disabled={busy || gpsBusy}
                />
                <button
                  className="text-button"
                  disabled={busy || gpsBusy}
                  onClick={locateOrigin}
                >
                  <Navigation size={15} />
                  {gpsBusy
                    ? "Obtendo localização…"
                    : "Usar minha localização como origem"}
                </button>
                {gps && (
                  <p className="small muted" role="status">
                    {gps}
                  </p>
                )}
                <PlaceField
                  label="Seu destino"
                  value={destination}
                  onChange={setDestination}
                  disabled={busy}
                />
              </>
            ) : (
              <>
                <Field label="Local de partida">
                  <select
                    value={places.indexOf(origin)}
                    onChange={(e) => setOrigin(places[Number(e.target.value)])}
                  >
                    {places.map((p, i) => (
                      <option key={p.label} value={i}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Seu destino">
                  <select
                    value={places.indexOf(destination)}
                    onChange={(e) =>
                      setDestination(places[Number(e.target.value)])
                    }
                  >
                    {places.map((p, i) => (
                      <option key={p.label} value={i}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="info-note maps-pending">
                  Google Maps aguardando configuração. Estes são locais de
                  teste.
                </div>
              </>
            )}
            {sameLocation && (
              <p className="error" role="alert">
                Escolha um destino a pelo menos 100 metros da origem.
              </p>
            )}
            <div className="category">
              <Car size={35} />
              <div>
                <strong>Mobilidade</strong>
                <small>Conforto para o seu dia a dia</small>
              </div>
              <Check size={19} />
            </div>
            {estimate && (
              <>
                <div className="fare-row">
                  <span>Valor estimado</span>
                  <strong>{money(estimate.fareCents)}</strong>
                </div>
                <p className="muted small">
                  {estimate.distanceKm} km · cerca de {estimate.durationMin} min
                  {estimate.routeProvider === 'google' ? ' · pelas ruas, sem trânsito em tempo real' : ' · aproximação demonstrativa'}
                </p>
              </>
            )}
            {quoteError && <p className="error">{quoteError}</p>}
            {journeyKey && !sameLocation && !estimate && !quoteError && <p className="muted small" role="status">Calculando trajeto e preço…</p>}
            {journeyKey && !sameLocation && (
              <button className="secondary full" disabled={busy || gpsBusy} onClick={() => {
                setQuoteState(null); setQuoteFailure(null); setRecalculate(value => value+1);
              }}>Recalcular trajeto</button>
            )}
            <button
              className="primary full"
              disabled={
                busy || gpsBusy || !journeyKey || !estimate || sameLocation
              }
              onClick={() =>
                act(
                  "/rides",
                  "POST",
                  { origin, destination, quoteId: estimate?.quoteId },
                  "Solicitação enviada aos motoristas próximos.",
                )
              }
            >
              Solicitar corrida
              <ArrowRight size={17} />
            </button>
            <p className="small muted">
              {mapsConfig.enabled
                ? estimate?.routeProvider === 'google'
                  ? "Preço calculado pela distância do trajeto de carro. A cotação vale por 5 minutos; tempo previsto sem trânsito em tempo real."
                  : "Selecione os endereços nas sugestões. A estimativa demonstrativa será substituída ao ativar as rotas."
                : "Locais predefinidos e cálculo aproximado para testar o fluxo."}{" "}
              Nenhuma cobrança será realizada.
            </p>
          </>
        )}
      </section>
      <section className="card map-card">
        <div className="section-heading">
          <div>
            <h2>Seu caminho</h2>
            <p>
              {active
                ? "Acompanhe as etapas da viagem"
                : mapsConfig.enabled
                  ? "Escolha origem e destino"
                  : "São Paulo · Demonstração"}
            </p>
          </div>
          <MapPin size={19} />
        </div>
        <CityMap
          encodedPolyline={active
            ? rideRoute?.id === active.id ? rideRoute.encodedPolyline : active.quoteId === estimate?.quoteId ? estimate?.encodedPolyline : undefined
            : estimate?.encodedPolyline}
          drivers={state.users.filter(
            (u) => u.role === "driver" && u.online !== false,
          )}
          rides={active ? [active] : []}
          origin={!driver && !active ? origin : undefined}
          destination={!driver && !active ? destination : undefined}
        />
        {active && rideRoute?.id === active.id && rideRoute.error && <p className="error">{rideRoute.error}</p>}
        <div className="map-caption">
          <span>
            <i className="legend green" />
            Motorista
          </span>
          <span>
            <i className="legend black" />
            Origem
          </span>
          <span>
            {mapsConfig.enabled
              ? "Posições informadas · atualização periódica"
              : "Posições demonstrativas"}
          </span>
        </div>
      </section>
    </div>
  );
}
function Finance({ state }) {
  const sum = (key) =>
    state.transactions.reduce((total, t) => total + t[key], 0);
  return (
    <>
      <div className="info-note finance-note">
        <CreditCard size={19} />
        Carteira de demonstração. Valores simulados, sem cobrança, transferência
        ou saque real.
      </div>
      <div className="metrics">
        <Metric
          label="Faturamento bruto"
          value={money(sum("grossCents"))}
          icon={Wallet}
          hint="Corridas finalizadas"
        />
        <Metric
          label="Comissão da plataforma"
          value={money(sum("commissionCents"))}
          icon={Activity}
          hint="Regra provisória: 20% por corrida"
        />
        <Metric
          label="Retenção de aluguel"
          value={money(sum("rentalCents"))}
          icon={Car}
          hint="Limitada à diária contratada (dia UTC)"
        />
        <Metric
          label="Saldo líquido simulado"
          value={money(sum("netCents"))}
          icon={CreditCard}
          hint="Após comissão e aluguel"
        />
      </div>
      <section className="card">
        <div className="section-heading">
          <div>
            <h2>Extrato das viagens</h2>
            <p>Entenda cada valor da sua operação.</p>
          </div>
          <Badge status="accepted">Simulado</Badge>
        </div>
        {!state.transactions.length ? (
          <Empty icon={Wallet} title="O primeiro movimento está por vir">
            Finalize uma corrida para ver a composição dos valores.
          </Empty>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>DATA</th>
                  {state.user.role === "admin" && <th>MOTORISTA</th>}
                  <th>BRUTO</th>
                  <th>COMISSÃO</th>
                  <th>ALUGUEL</th>
                  <th>LÍQUIDO</th>
                </tr>
              </thead>
              <tbody>
                {[...state.transactions].reverse().map((t) => (
                  <tr key={t.id}>
                    <td>{new Date(t.createdAt).toLocaleString("pt-BR")}</td>
                    {state.user.role === "admin" && (
                      <td>
                        {state.users.find((u) => u.id === t.driverId)?.name}
                      </td>
                    )}
                    <td>{money(t.grossCents)}</td>
                    <td>{money(t.commissionCents)}</td>
                    <td>{money(t.rentalCents)}</td>
                    <td className="table-money">{money(t.netCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
function Profile({ user, mutate, busy }) {
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await mutate(
        "/profile",
        "PATCH",
        Object.fromEntries(new FormData(event.currentTarget)),
        "Perfil atualizado.",
      );
    } catch (err) {
      setError(err.message);
    }
  }
  return (<>
    <section className="card profile-card">
      <div className="section-heading">
        <div>
          <h2>Seus dados</h2>
          <p>
            {roles[user.role]} · {user.email}
          </p>
        </div>
        <User size={23} />
      </div>
      <form onSubmit={submit}>
        <Field label="Nome">
          <input name="name" defaultValue={user.name} required maxLength={80} />
        </Field>
        <Field label="WhatsApp com código do país">
          <input
            name="phone"
            defaultValue={user.phone}
            placeholder="5511999999999"
            maxLength={20}
            type="tel"
          />
        </Field>
        <p className="muted small">
          O telefone é compartilhado com a outra pessoa após o aceite da
          corrida.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          Salvar alterações
          <Check size={17} />
        </button>
      </form>
      {backend === "supabase" && <VerifiedPhone />}
    </section>
    {user.role==='driver'&&<DriverDocuments key={user.id} driver={user}/>}
    </>
  );
}

initializeAuth()
  .then(() => createRoot(document.getElementById("root")).render(<App />))
  .catch((error) =>
    createRoot(document.getElementById("root")).render(
      <main className="loading">
        <h1>Não foi possível iniciar</h1>
        <p>{error.message}</p>
        <button className="primary" onClick={() => location.reload()}>
          Tentar novamente
        </button>
      </main>,
    ),
  );
