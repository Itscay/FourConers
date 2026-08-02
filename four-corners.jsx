import React, { useState, useEffect, useCallback } from "react";
import {
  DollarSign, TrendingUp, TrendingDown, Trophy, LogOut, Plus, Check, X,
  Ticket, Wallet, Lock, User as UserIcon, ChevronRight, Minus, Star,
  Coins, Film, Clock, Swords, Gamepad2, Landmark, Popcorn, Trash2,
  ArrowUpRight, ArrowDownRight, Flame
} from "lucide-react";

const PLAYERS = ["Cay", "Brook", "Yonny", "Leeroy"];
const STARTING_BALANCE = 100000;
const MS_PER_MONTH = 3 * 60 * 60 * 1000; // 3 real hours = 1 in-game month of rent
const JACKPOT_SEED = 5000;
const CATEGORIES = ["FIFA", "COD", "NBA", "NFL", "EPL", "Other"];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const money = (n) =>
  (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString();
const nowTs = () => Date.now();
const timeAgo = (ts) => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
};

async function getKey(key, fallback) {
  try {
    const r = await window.storage.get(key, true);
    return r ? JSON.parse(r.value) : fallback;
  } catch (e) {
    return fallback;
  }
}
async function setKey(key, value) {
  try {
    await window.storage.set(key, JSON.stringify(value), true);
    return true;
  } catch (e) {
    return false;
  }
}

const FONTS = `
@import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&display=swap');
`;

export default function App() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState({});
  const [wallet, setWallet] = useState({ balances: {}, transactions: [] });
  const [events, setEvents] = useState([]);
  const [bets, setBets] = useState([]);
  const [assets, setAssets] = useState([]);
  const [holdings, setHoldings] = useState({});
  const [watchlist, setWatchlist] = useState([]);
  const [jackpot, setJackpot] = useState(JACKPOT_SEED);

  const [currentUser, setCurrentUser] = useState(null);
  const [tab, setTab] = useState("dashboard");
  const [loginStage, setLoginStage] = useState({ name: null, pwd: "", err: "" });
  const [toast, setToast] = useState(null);

  const flash = (msg, kind = "ok") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    (async () => {
      const [u, w, ev, bt, as, ho, wl, jp] = await Promise.all([
        getKey("gp:users", {}),
        getKey("gp:wallet", { balances: {}, transactions: [] }),
        getKey("gp:events", []),
        getKey("gp:bets", []),
        getKey("gp:assets", []),
        getKey("gp:holdings", {}),
        getKey("gp:watchlist", []),
        getKey("gp:jackpot", JACKPOT_SEED),
      ]);
      let seededAssets = as;
      if (!as || as.length === 0) {
        seededAssets = [
          { id: uid(), name: "Sunset Duplex", symbol: "SDX", price: 22000, rent: 420, createdBy: "House", history: [{ ts: nowTs(), price: 22000 }] },
          { id: uid(), name: "Leeroy Lofts", symbol: "LRL", price: 48000, rent: 950, createdBy: "House", history: [{ ts: nowTs(), price: 48000 }] },
          { id: uid(), name: "Clubhouse Flats", symbol: "CHF", price: 95000, rent: 2100, createdBy: "House", history: [{ ts: nowTs(), price: 95000 }] },
        ];
        await setKey("gp:assets", seededAssets);
      }
      setUsers(u || {});
      setWallet(w || { balances: {}, transactions: [] });
      setEvents(ev || []);
      setBets(bt || []);
      setAssets(seededAssets || []);
      setHoldings(ho || {});
      setWatchlist(wl || []);
      setJackpot(jp ?? JACKPOT_SEED);
      setLoading(false);
    })();
  }, []);

  const addTransaction = async (user, type, amount, note, nextBalances) => {
    const tx = { id: uid(), user, type, amount, balance: nextBalances[user], note, ts: nowTs() };
    const nextWallet = { balances: nextBalances, transactions: [tx, ...wallet.transactions].slice(0, 500) };
    setWallet(nextWallet);
    await setKey("gp:wallet", nextWallet);
    return nextWallet;
  };

  const chooseName = (name) => setLoginStage({ name, pwd: "", err: "" });

  const submitLogin = async () => {
    const { name, pwd } = loginStage;
    if (!pwd || pwd.length < 3) {
      setLoginStage((s) => ({ ...s, err: "Password needs at least 3 characters." }));
      return;
    }
    if (users[name]) {
      if (users[name].password !== pwd) {
        setLoginStage((s) => ({ ...s, err: "Wrong password." }));
        return;
      }
      setCurrentUser(name);
      setTab("dashboard");
    } else {
      const nextUsers = { ...users, [name]: { password: pwd, createdAt: nowTs() } };
      setUsers(nextUsers);
      await setKey("gp:users", nextUsers);
      const nextBalances = { ...wallet.balances, [name]: STARTING_BALANCE };
      await addTransaction(name, "bonus", STARTING_BALANCE, "Welcome to Four Corners — starting stack", nextBalances);
      setCurrentUser(name);
      setTab("dashboard");
      flash(`Account opened. ${money(STARTING_BALANCE)} credited.`);
    }
  };

  const balance = (name) => wallet.balances[name] ?? 0;

  // ---------- BETTING ----------
  const createEvent = async (title, category, options) => {
    const ev = {
      id: uid(), title, category,
      options: options.map((o) => ({ id: uid(), label: o.label, odds: parseFloat(o.odds) })),
      status: "open", winningOptionId: null, createdBy: currentUser, ts: nowTs(),
    };
    const next = [ev, ...events];
    setEvents(next);
    await setKey("gp:events", next);
    flash("Event opened for betting.");
  };

  const placeBet = async (eventId, optionId, amount) => {
    amount = Math.floor(amount);
    if (amount <= 0 || amount > balance(currentUser)) {
      flash("Bet amount is invalid.", "err");
      return;
    }
    const ev = events.find((e) => e.id === eventId);
    const opt = ev.options.find((o) => o.id === optionId);
    const nextBalances = { ...wallet.balances, [currentUser]: balance(currentUser) - amount };
    await addTransaction(currentUser, "bet_placed", -amount, `Bet on "${ev.title}" — ${opt.label}`, nextBalances);
    const bet = { id: uid(), eventId, user: currentUser, optionId, amount, potential: Math.round(amount * opt.odds), status: "pending", ts: nowTs() };
    const nextBets = [bet, ...bets];
    setBets(nextBets);
    await setKey("gp:bets", nextBets);
    flash(`Bet placed: ${money(amount)} on ${opt.label}`);
  };

  const resolveEvent = async (eventId, winningOptionId) => {
    const ev = events.find((e) => e.id === eventId);
    const relatedBets = bets.filter((b) => b.eventId === eventId);
    let nextBalances = { ...wallet.balances };
    let nextTx = [...wallet.transactions];
    const nextBets = [...bets];
    for (const b of relatedBets) {
      const idx = nextBets.findIndex((x) => x.id === b.id);
      if (b.optionId === winningOptionId) {
        nextBalances[b.user] = (nextBalances[b.user] ?? 0) + b.potential;
        nextTx.unshift({ id: uid(), user: b.user, type: "bet_won", amount: b.potential, balance: nextBalances[b.user], note: `Won bet on "${ev.title}"`, ts: nowTs() });
        nextBets[idx] = { ...b, status: "won" };
      } else {
        nextBets[idx] = { ...b, status: "lost" };
      }
    }
    const nextWallet = { balances: nextBalances, transactions: nextTx.slice(0, 500) };
    setWallet(nextWallet);
    await setKey("gp:wallet", nextWallet);
    setBets(nextBets);
    await setKey("gp:bets", nextBets);
    const nextEvents = events.map((e) => (e.id === eventId ? { ...e, status: "resolved", winningOptionId } : e));
    setEvents(nextEvents);
    await setKey("gp:events", nextEvents);
    flash("Event settled. Payouts sent.");
  };

  // ---------- CASINO ----------
  const casinoPayout = async (wager, payout, label, isSlotSpin, hitJackpot) => {
    let finalPayout = payout;
    let nextJackpot = jackpot;
    if (isSlotSpin) {
      const contribution = Math.round(wager * 0.05);
      nextJackpot = jackpot + contribution;
      if (hitJackpot) {
        finalPayout = payout + nextJackpot;
        label = label + ` + jackpot ${money(nextJackpot)}`;
        nextJackpot = JACKPOT_SEED;
      }
      setJackpot(nextJackpot);
      await setKey("gp:jackpot", nextJackpot);
    }
    const nextBalances = { ...wallet.balances, [currentUser]: balance(currentUser) - wager + finalPayout };
    const net = finalPayout - wager;
    await addTransaction(currentUser, net >= 0 ? "casino_win" : "casino_loss", net, label, nextBalances);
    return finalPayout;
  };

  // ---------- INVESTMENTS (real estate) ----------
  const pendingRent = (assetId, user) => {
    const h = holdings[user]?.[assetId];
    const asset = assets.find((a) => a.id === assetId);
    if (!h || !asset || h.qty <= 0) return 0;
    const elapsedMonths = (nowTs() - h.lastCollect) / MS_PER_MONTH;
    return Math.floor(asset.rent * h.qty * elapsedMonths);
  };

  const createAsset = async (name, symbol, price, rent) => {
    const asset = { id: uid(), name, symbol: symbol.toUpperCase(), price: parseFloat(price), rent: parseFloat(rent) || 0, createdBy: currentUser, history: [{ ts: nowTs(), price: parseFloat(price) }] };
    const next = [asset, ...assets];
    setAssets(next);
    await setKey("gp:assets", next);
    flash(`${asset.symbol} listed on the market.`);
  };

  const simulateTick = async () => {
    const next = assets.map((a) => {
      const pct = (Math.random() - 0.47) * 0.1;
      const price = Math.max(500, +(a.price * (1 + pct)).toFixed(2));
      return { ...a, price, history: [...a.history, { ts: nowTs(), price }].slice(-60) };
    });
    setAssets(next);
    await setKey("gp:assets", next);
    flash("Property values shifted.");
  };

  const tradeAsset = async (assetId, side, qty) => {
    qty = Math.floor(qty);
    const asset = assets.find((a) => a.id === assetId);
    if (!asset || qty <= 0) return;
    const cost = Math.round(asset.price * qty);
    const existing = holdings[currentUser]?.[assetId];
    const myQty = existing?.qty ?? 0;
    let nextBalances = { ...wallet.balances };
    let accruedNote = "";
    const pending = pendingRent(assetId, currentUser);

    if (side === "buy") {
      if (cost > balance(currentUser)) return flash("Not enough balance.", "err");
      nextBalances[currentUser] = balance(currentUser) - cost + pending;
      accruedNote = pending > 0 ? ` (+${money(pending)} rent collected)` : "";
      await addTransaction(currentUser, "invest_buy", -cost + pending, `Bought ${qty} ${asset.symbol}${accruedNote}`, nextBalances);
    } else {
      if (qty > myQty) return flash("You don't own that many.", "err");
      nextBalances[currentUser] = balance(currentUser) + cost + pending;
      accruedNote = pending > 0 ? ` (+${money(pending)} rent collected)` : "";
      await addTransaction(currentUser, "invest_sell", cost + pending, `Sold ${qty} ${asset.symbol}${accruedNote}`, nextBalances);
    }
    const nextQty = side === "buy" ? myQty + qty : myQty - qty;
    const nextHoldings = { ...holdings, [currentUser]: { ...(holdings[currentUser] || {}), [assetId]: { qty: nextQty, lastCollect: nowTs() } } };
    setHoldings(nextHoldings);
    await setKey("gp:holdings", nextHoldings);
    flash(side === "buy" ? "Property purchased." : "Property sold.");
  };

  const collectRent = async (assetId) => {
    const pending = pendingRent(assetId, currentUser);
    if (pending <= 0) return flash("No rent to collect yet.", "err");
    const asset = assets.find((a) => a.id === assetId);
    const nextBalances = { ...wallet.balances, [currentUser]: balance(currentUser) + pending };
    await addTransaction(currentUser, "rent_collect", pending, `Rent collected from ${asset.symbol}`, nextBalances);
    const h = holdings[currentUser][assetId];
    const nextHoldings = { ...holdings, [currentUser]: { ...holdings[currentUser], [assetId]: { ...h, lastCollect: nowTs() } } };
    setHoldings(nextHoldings);
    await setKey("gp:holdings", nextHoldings);
    flash(`Collected ${money(pending)} rent.`);
  };

  // ---------- WATCHLIST ----------
  const addWatch = async (title, type, notes) => {
    const item = { id: uid(), title, type, status: "want", rating: 0, notes, addedBy: currentUser, ts: nowTs() };
    const next = [item, ...watchlist];
    setWatchlist(next);
    await setKey("gp:watchlist", next);
  };
  const updateWatch = async (id, patch) => {
    const next = watchlist.map((w) => (w.id === id ? { ...w, ...patch } : w));
    setWatchlist(next);
    await setKey("gp:watchlist", next);
  };
  const removeWatch = async (id) => {
    const next = watchlist.filter((w) => w.id !== id);
    setWatchlist(next);
    await setKey("gp:watchlist", next);
  };

  if (loading) {
    return (
      <Shell>
        <div className="flex items-center justify-center h-full text-[var(--cream-dim)] font-mono text-sm">
          opening the book...
        </div>
      </Shell>
    );
  }

  if (!currentUser) {
    return (
      <Shell>
        <LoginScreen users={users} loginStage={loginStage} chooseName={chooseName} submitLogin={submitLogin} setLoginStage={setLoginStage} />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-col h-full">
        <TopBar currentUser={currentUser} balance={balance(currentUser)} onLogout={() => { setCurrentUser(null); setLoginStage({ name: null, pwd: "", err: "" }); }} />
        <TabBar tab={tab} setTab={setTab} />
        <div className="flex-1 overflow-y-auto px-4 pb-6 pt-4">
          {tab === "dashboard" && (
            <Dashboard wallet={wallet} balances={wallet.balances} currentUser={currentUser} bets={bets} events={events} setTab={setTab} assets={assets} holdings={holdings} jackpot={jackpot} />
          )}
          {tab === "book" && (
            <Sportsbook currentUser={currentUser} events={events} bets={bets} balance={balance(currentUser)} createEvent={createEvent} placeBet={placeBet} resolveEvent={resolveEvent} />
          )}
          {tab === "casino" && (
            <Casino currentUser={currentUser} balance={balance(currentUser)} casinoPayout={casinoPayout} jackpot={jackpot} />
          )}
          {tab === "market" && (
            <Market currentUser={currentUser} assets={assets} holdings={holdings} balance={balance(currentUser)} createAsset={createAsset} simulateTick={simulateTick} tradeAsset={tradeAsset} pendingRent={pendingRent} collectRent={collectRent} />
          )}
          {tab === "watchlist" && (
            <Watchlist currentUser={currentUser} watchlist={watchlist} addWatch={addWatch} updateWatch={updateWatch} removeWatch={removeWatch} />
          )}
          {tab === "activity" && (
            <Activity currentUser={currentUser} transactions={wallet.transactions} />
          )}
        </div>
      </div>
      {toast && (
        <div className={`fixed bottom-4 left-1/2 -translate-x-1/2 px-4 py-2.5 rounded-md font-mono text-sm shadow-lg border ${toast.kind === "err" ? "bg-[#3a1616] border-[var(--red)] text-[#f2c9c9]" : "bg-[#1c342a] border-[var(--gold)] text-[var(--paper)]"}`}>
          {toast.msg}
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div
      className="w-full h-full min-h-[600px] flex flex-col"
      style={{
        background: "var(--felt)",
        fontFamily: "Inter, sans-serif",
        color: "var(--paper)",
        "--felt": "#142720",
        "--felt-2": "#1b3329",
        "--felt-3": "#20392d",
        "--paper": "#EDE6D6",
        "--gold": "#D4AF5A",
        "--red": "#C44536",
        "--teal": "#4C8C7D",
        "--ink": "#1C1C1C",
        "--cream-dim": "#B9B0A0",
      }}
    >
      <style>{FONTS}{`
        .disp { font-family: 'Oswald', sans-serif; letter-spacing: 0.02em; }
        .num { font-family: 'IBM Plex Mono', monospace; }
        .ticket {
          background: var(--paper);
          color: var(--ink);
          border-radius: 10px;
          position: relative;
          box-shadow: 0 2px 0 rgba(0,0,0,0.25);
        }
        .ticket::before, .ticket::after {
          content: "";
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          width: 16px;
          height: 16px;
          background: var(--felt);
          border-radius: 50%;
        }
        .ticket::before { left: -8px; }
        .ticket::after { right: -8px; }
        .ticket-stub {
          border-left: 2px dashed rgba(28,28,28,0.25);
        }
        .scrollbar-thin::-webkit-scrollbar { height: 6px; width: 6px; }
        .scrollbar-thin::-webkit-scrollbar-thumb { background: var(--felt-3); border-radius: 3px; }
      `}</style>
      {children}
    </div>
  );
}

function LoginScreen({ users, loginStage, chooseName, submitLogin, setLoginStage }) {
  const isNew = loginStage.name && !users[loginStage.name];
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
      <div className="text-center mb-10">
        <div className="disp text-[var(--gold)] text-xs tracking-[0.35em] mb-2">PRIVATE BOOK &middot; HOUSE RULES</div>
        <h1 className="disp text-5xl font-semibold text-[var(--paper)]">FOUR CORNERS</h1>
        <p className="text-[var(--cream-dim)] text-sm mt-2">The book, the felt, and the market — all in one clubhouse.</p>
      </div>

      {!loginStage.name ? (
        <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
          {PLAYERS.map((p) => (
            <button
              key={p}
              onClick={() => chooseName(p)}
              className="ticket px-4 py-6 flex flex-col items-center gap-2 hover:-translate-y-0.5 transition-transform"
            >
              <UserIcon size={22} />
              <span className="disp text-lg">{p}</span>
              <span className="num text-[10px] text-[var(--felt-3)] opacity-70">
                {users[p] ? "member" : "new player"}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="ticket ticket-stub w-full max-w-sm p-6">
          <div className="flex items-center gap-2 mb-1">
            <Lock size={16} />
            <span className="disp text-lg">{loginStage.name}</span>
          </div>
          <p className="text-xs text-[var(--felt-3)] opacity-70 mb-4">
            {isNew ? "First time here — set a password to open your account." : "Enter your password."}
          </p>
          <input
            type="password"
            autoFocus
            value={loginStage.pwd}
            onChange={(e) => setLoginStage((s) => ({ ...s, pwd: e.target.value, err: "" }))}
            onKeyDown={(e) => e.key === "Enter" && submitLogin()}
            placeholder="password"
            className="w-full num text-sm px-3 py-2 rounded border border-[var(--felt)] bg-white/70 focus:outline-none focus:ring-2 focus:ring-[var(--gold)] mb-3"
          />
          {loginStage.err && <div className="text-[var(--red)] text-xs mb-3">{loginStage.err}</div>}
          <div className="flex gap-2">
            <button onClick={() => chooseName(null)} className="flex-1 py-2 rounded text-sm border border-[var(--felt)]/30 hover:bg-black/5">Back</button>
            <button onClick={submitLogin} className="flex-1 py-2 rounded text-sm font-semibold bg-[var(--felt)] text-[var(--paper)] hover:bg-[var(--felt-3)]">
              {isNew ? "Open account" : "Enter"}
            </button>
          </div>
          {isNew && <p className="text-[10px] text-[var(--felt-3)]/60 mt-3">Just for fun between the four of you — don't reuse a real password.</p>}
        </div>
      )}
    </div>
  );
}

function TopBar({ currentUser, balance, onLogout }) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-[var(--gold)] flex items-center justify-center text-[var(--felt)] disp font-bold">4C</div>
        <div>
          <div className="disp text-sm leading-none">FOUR CORNERS</div>
          <div className="text-[10px] text-[var(--cream-dim)] leading-none mt-0.5">{currentUser}</div>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 bg-[var(--felt-2)] px-3 py-1.5 rounded-full border border-white/10">
          <Wallet size={14} className="text-[var(--gold)]" />
          <span className="num text-sm font-semibold">{money(balance)}</span>
        </div>
        <button onClick={onLogout} className="text-[var(--cream-dim)] hover:text-[var(--paper)]">
          <LogOut size={18} />
        </button>
      </div>
    </div>
  );
}

const TABS = [
  { id: "dashboard", label: "Home", icon: Flame },
  { id: "book", label: "Sportsbook", icon: Ticket },
  { id: "casino", label: "Casino", icon: Gamepad2 },
  { id: "market", label: "Real Estate", icon: Landmark },
  { id: "watchlist", label: "Watchlist", icon: Popcorn },
  { id: "activity", label: "Activity", icon: Clock },
];

function TabBar({ tab, setTab }) {
  return (
    <div className="flex overflow-x-auto scrollbar-thin border-b border-white/10 px-2">
      {TABS.map((t) => {
        const Icon = t.icon;
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs disp tracking-wide whitespace-nowrap border-b-2 transition-colors ${
              active ? "border-[var(--gold)] text-[var(--gold)]" : "border-transparent text-[var(--cream-dim)] hover:text-[var(--paper)]"
            }`}
          >
            <Icon size={15} />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

function SectionTitle({ children, sub }) {
  return (
    <div className="mb-3">
      <h2 className="disp text-xl">{children}</h2>
      {sub && <p className="text-xs text-[var(--cream-dim)] mt-0.5">{sub}</p>}
    </div>
  );
}

// ---------------- DASHBOARD ----------------
function Dashboard({ balances, currentUser, bets, events, setTab, assets, holdings, jackpot }) {
  const propertyValue = (name) => {
    const h = holdings[name] || {};
    return Object.entries(h).reduce((sum, [aid, hold]) => {
      const a = assets.find((x) => x.id === aid);
      return sum + (a ? a.price * (hold.qty || 0) : 0);
    }, 0);
  };
  const ranked = PLAYERS.map((p) => {
    const bal = balances[p] ?? 0;
    const props = propertyValue(p);
    return { name: p, bal, props, net: bal + props };
  }).sort((a, b) => b.net - a.net);
  const myPending = bets.filter((b) => b.user === currentUser && b.status === "pending");
  const openEvents = events.filter((e) => e.status === "open");

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle sub="Cash plus property value, ranked">Leaderboard</SectionTitle>
        <div className="ticket p-0 overflow-hidden">
          {ranked.map((r, i) => (
            <div key={r.name} className={`flex items-center justify-between px-4 py-3 ${i !== ranked.length - 1 ? "border-b border-black/10" : ""} ${r.name === currentUser ? "bg-[var(--gold)]/15" : ""}`}>
              <div className="flex items-center gap-3">
                <span className="num text-xs w-4 text-center opacity-60">{i + 1}</span>
                {i === 0 && <Trophy size={14} className="text-[var(--gold)]" />}
                <div>
                  <div className="disp text-sm leading-none">{r.name}{r.name === currentUser ? " (you)" : ""}</div>
                  {r.props > 0 && <div className="text-[10px] opacity-50 mt-0.5">{money(r.bal)} cash + {money(r.props)} property</div>}
                </div>
              </div>
              <span className="num text-sm font-semibold">{money(r.net)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => setTab("book")} className="ticket ticket-stub p-4 text-left">
          <Ticket size={18} className="mb-2" />
          <div className="disp text-sm">{openEvents.length} open bet{openEvents.length !== 1 ? "s" : ""}</div>
          <div className="text-[11px] opacity-60">Sportsbook</div>
        </button>
        <button onClick={() => setTab("casino")} className="ticket ticket-stub p-4 text-left">
          <Flame size={18} className="mb-2 text-[var(--red)]" />
          <div className="disp text-sm">{money(jackpot)}</div>
          <div className="text-[11px] opacity-60">Slots jackpot</div>
        </button>
      </div>

      <div>
        <SectionTitle sub="Latest board openings">Open events</SectionTitle>
        {openEvents.length === 0 ? (
          <EmptyState text="No events on the board. Open one from Sportsbook." />
        ) : (
          <div className="space-y-2">
            {openEvents.slice(0, 3).map((ev) => (
              <div key={ev.id} className="ticket p-3 flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-wide opacity-50">{ev.category}</div>
                  <div className="disp text-sm">{ev.title}</div>
                </div>
                <ChevronRight size={16} onClick={() => setTab("book")} className="cursor-pointer" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="ticket ticket-stub p-5 text-center text-sm opacity-60">{text}</div>
  );
}

// ---------------- SPORTSBOOK ----------------
function Sportsbook({ currentUser, events, bets, balance, createEvent, placeBet, resolveEvent }) {
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: "", category: "FIFA", options: [{ label: "", odds: "1.9" }, { label: "", odds: "1.9" }] });

  const submit = () => {
    if (!form.title.trim() || form.options.some((o) => !o.label.trim() || !o.odds)) return;
    createEvent(form.title.trim(), form.category, form.options);
    setForm({ title: "", category: "FIFA", options: [{ label: "", odds: "1.9" }, { label: "", odds: "1.9" }] });
    setShowCreate(false);
  };

  const open = events.filter((e) => e.status === "open");
  const resolved = events.filter((e) => e.status === "resolved");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <SectionTitle sub="FIFA, COD, and real-life games — set the line yourselves">Sportsbook</SectionTitle>
        <button onClick={() => setShowCreate((s) => !s)} className="flex items-center gap-1 text-xs disp bg-[var(--gold)] text-[var(--felt)] px-3 py-2 rounded-full font-semibold">
          <Plus size={14} /> New event
        </button>
      </div>

      {showCreate && (
        <div className="ticket p-4 space-y-3">
          <input placeholder="Event title, e.g. Yonny vs Leeroy — FIFA rematch" value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            className="w-full text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
          <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            className="w-full text-sm px-3 py-2 rounded border border-black/15 bg-white/70">
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          {form.options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input placeholder={`Option ${i + 1} label`} value={o.label}
                onChange={(e) => setForm((f) => ({ ...f, options: f.options.map((op, j) => j === i ? { ...op, label: e.target.value } : op) }))}
                className="flex-1 text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
              <input placeholder="odds" value={o.odds} type="number" step="0.1"
                onChange={(e) => setForm((f) => ({ ...f, options: f.options.map((op, j) => j === i ? { ...op, odds: e.target.value } : op) }))}
                className="w-20 num text-sm px-2 py-2 rounded border border-black/15 bg-white/70" />
            </div>
          ))}
          <div className="flex gap-2">
            {form.options.length < 4 && (
              <button onClick={() => setForm((f) => ({ ...f, options: [...f.options, { label: "", odds: "2.0" }] }))} className="text-xs px-3 py-1.5 rounded border border-black/15">+ option</button>
            )}
            {form.options.length > 2 && (
              <button onClick={() => setForm((f) => ({ ...f, options: f.options.slice(0, -1) }))} className="text-xs px-3 py-1.5 rounded border border-black/15">- option</button>
            )}
          </div>
          <button onClick={submit} className="w-full py-2 rounded text-sm font-semibold bg-[var(--felt)] text-[var(--paper)]">Open for betting</button>
        </div>
      )}

      <div className="space-y-3">
        {open.length === 0 && <EmptyState text="No open events yet. Be the first to open one." />}
        {open.map((ev) => (
          <EventCard key={ev.id} ev={ev} bets={bets} currentUser={currentUser} balance={balance} placeBet={placeBet} resolveEvent={resolveEvent} />
        ))}
      </div>

      {resolved.length > 0 && (
        <div>
          <SectionTitle sub="Past results">Settled</SectionTitle>
          <div className="space-y-2">
            {resolved.slice(0, 8).map((ev) => {
              const win = ev.options.find((o) => o.id === ev.winningOptionId);
              return (
                <div key={ev.id} className="ticket p-3 flex items-center justify-between opacity-80">
                  <div>
                    <div className="text-xs uppercase tracking-wide opacity-50">{ev.category}</div>
                    <div className="disp text-sm">{ev.title}</div>
                  </div>
                  <div className="num text-xs bg-[var(--gold)]/30 px-2 py-1 rounded">{win?.label} won</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function EventCard({ ev, bets, currentUser, balance, placeBet, resolveEvent }) {
  const [chosen, setChosen] = useState(null);
  const [amount, setAmount] = useState("");
  const myBets = bets.filter((b) => b.eventId === ev.id && b.user === currentUser);

  return (
    <div className="ticket p-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-[10px] uppercase tracking-wide opacity-50">{ev.category} &middot; opened by {ev.createdBy}</div>
          <div className="disp text-base">{ev.title}</div>
        </div>
        <Swords size={16} className="opacity-40" />
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${ev.options.length}, minmax(0,1fr))` }}>
        {ev.options.map((o) => (
          <button key={o.id} onClick={() => setChosen(o.id)}
            className={`px-2 py-2 rounded text-xs border ${chosen === o.id ? "border-[var(--felt)] bg-[var(--felt)] text-[var(--paper)]" : "border-black/15 bg-white/60"}`}>
            <div className="disp">{o.label}</div>
            <div className="num opacity-70">{o.odds}x</div>
          </button>
        ))}
      </div>
      {chosen && (
        <div className="flex gap-2 mt-3">
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="wager"
            className="flex-1 num text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
          <button onClick={() => { placeBet(ev.id, chosen, parseFloat(amount) || 0); setAmount(""); setChosen(null); }}
            disabled={!amount}
            className="px-4 py-2 rounded text-sm font-semibold bg-[var(--gold)] text-[var(--felt)] disabled:opacity-40">
            Place bet
          </button>
        </div>
      )}
      {myBets.length > 0 && (
        <div className="mt-3 pt-3 border-t border-black/10 space-y-1">
          {myBets.map((b) => {
            const opt = ev.options.find((o) => o.id === b.optionId);
            return (
              <div key={b.id} className="flex justify-between text-xs num opacity-75">
                <span>{money(b.amount)} on {opt?.label}</span>
                <span>to win {money(b.potential)}</span>
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-3 pt-3 border-t border-black/10 flex flex-wrap gap-1.5">
        <span className="text-[10px] opacity-50 self-center mr-1">Settle:</span>
        {ev.options.map((o) => (
          <button key={o.id} onClick={() => resolveEvent(ev.id, o.id)}
            className="text-[10px] px-2 py-1 rounded border border-black/15 hover:bg-black/5">
            {o.label} won
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------- CASINO ----------------
function Casino({ currentUser, balance, casinoPayout, jackpot }) {
  const [game, setGame] = useState("coin");
  return (
    <div className="space-y-5">
      <SectionTitle sub="The house games, but you're the house">Casino</SectionTitle>
      <div className="flex gap-2">
        {[["coin", "Coinflip"], ["dice", "Dice"], ["slots", "Slots"]].map(([id, label]) => (
          <button key={id} onClick={() => setGame(id)}
            className={`px-3 py-1.5 rounded-full text-xs disp ${game === id ? "bg-[var(--gold)] text-[var(--felt)]" : "border border-white/20 text-[var(--cream-dim)]"}`}>
            {label}
          </button>
        ))}
      </div>
      {game === "coin" && <Coinflip balance={balance} casinoPayout={casinoPayout} />}
      {game === "dice" && <DiceGame balance={balance} casinoPayout={casinoPayout} />}
      {game === "slots" && <Slots balance={balance} casinoPayout={casinoPayout} jackpot={jackpot} />}
    </div>
  );
}

function Coinflip({ balance, casinoPayout }) {
  const [wager, setWager] = useState(100);
  const [pick, setPick] = useState("heads");
  const [result, setResult] = useState(null);
  const [flipping, setFlipping] = useState(false);

  const flip = async () => {
    if (wager <= 0 || wager > balance) return;
    setFlipping(true);
    setResult(null);
    await new Promise((r) => setTimeout(r, 700));
    const outcome = Math.random() < 0.5 ? "heads" : "tails";
    const won = outcome === pick;
    const payout = won ? Math.round(wager * 1.95) : 0;
    setResult({ outcome, won, payout });
    await casinoPayout(wager, payout, `Coinflip (${pick}) — ${won ? "won" : "lost"}`);
    setFlipping(false);
  };

  return (
    <div className="ticket p-5 text-center">
      <div className={`w-20 h-20 mx-auto rounded-full flex items-center justify-center disp text-sm mb-4 border-4 border-[var(--felt)] ${flipping ? "animate-pulse" : ""}`} style={{ background: "var(--gold)" }}>
        {flipping ? "..." : result ? result.outcome.toUpperCase() : "?"}
      </div>
      <div className="flex justify-center gap-2 mb-3">
        {["heads", "tails"].map((p) => (
          <button key={p} onClick={() => setPick(p)} className={`px-4 py-1.5 rounded-full text-xs disp ${pick === p ? "bg-[var(--felt)] text-[var(--paper)]" : "border border-black/15"}`}>{p}</button>
        ))}
      </div>
      <div className="flex gap-2 justify-center items-center mb-3">
        <input type="number" value={wager} onChange={(e) => setWager(parseInt(e.target.value) || 0)} className="w-28 num text-sm px-3 py-2 rounded border border-black/15 bg-white/70 text-center" />
        <span className="text-xs opacity-60">pays 1.95x</span>
      </div>
      <button onClick={flip} disabled={flipping || wager <= 0 || wager > balance} className="px-6 py-2 rounded-full text-sm font-semibold bg-[var(--gold)] text-[var(--felt)] disabled:opacity-40">
        {flipping ? "Flipping..." : "Flip"}
      </button>
      {result && !flipping && (
        <div className={`num text-sm mt-3 ${result.won ? "text-[#2f5d3a]" : "text-[var(--red)]"}`}>
          {result.won ? `Won ${money(result.payout - wager)}` : `Lost ${money(wager)}`}
        </div>
      )}
    </div>
  );
}

function DiceGame({ balance, casinoPayout }) {
  const [wager, setWager] = useState(100);
  const [guess, setGuess] = useState("over");
  const [target, setTarget] = useState(50);
  const [rolling, setRolling] = useState(false);
  const [result, setResult] = useState(null);

  const roll = async () => {
    if (wager <= 0 || wager > balance) return;
    setRolling(true);
    setResult(null);
    await new Promise((r) => setTimeout(r, 600));
    const roll = Math.floor(Math.random() * 100) + 1;
    const won = guess === "over" ? roll > target : roll < target;
    const chance = guess === "over" ? (100 - target) / 100 : target / 100;
    const mult = chance > 0 ? +(0.97 / chance).toFixed(2) : 0;
    const payout = won ? Math.round(wager * mult) : 0;
    setResult({ roll, won, payout, mult });
    await casinoPayout(wager, payout, `Dice roll ${guess} ${target} — ${won ? "won" : "lost"}`);
    setRolling(false);
  };

  return (
    <div className="ticket p-5">
      <div className="text-center num text-3xl mb-4">{rolling ? "···" : result ? result.roll : "--"}</div>
      <div className="flex gap-2 justify-center mb-3">
        {["under", "over"].map((g) => (
          <button key={g} onClick={() => setGuess(g)} className={`px-4 py-1.5 rounded-full text-xs disp ${guess === g ? "bg-[var(--felt)] text-[var(--paper)]" : "border border-black/15"}`}>{g}</button>
        ))}
      </div>
      <div className="flex items-center gap-2 mb-3 justify-center">
        <span className="text-xs opacity-60">target</span>
        <input type="number" min="2" max="98" value={target} onChange={(e) => setTarget(Math.min(98, Math.max(2, parseInt(e.target.value) || 50)))} className="w-16 num text-sm px-2 py-1.5 rounded border border-black/15 bg-white/70 text-center" />
        <span className="text-xs opacity-50">({guess === "over" ? +(0.97/((100-target)/100)).toFixed(2) : +(0.97/(target/100)).toFixed(2)}x)</span>
      </div>
      <div className="flex gap-2 justify-center items-center mb-3">
        <input type="number" value={wager} onChange={(e) => setWager(parseInt(e.target.value) || 0)} className="w-28 num text-sm px-3 py-2 rounded border border-black/15 bg-white/70 text-center" />
      </div>
      <div className="text-center">
        <button onClick={roll} disabled={rolling || wager <= 0 || wager > balance} className="px-6 py-2 rounded-full text-sm font-semibold bg-[var(--gold)] text-[var(--felt)] disabled:opacity-40">
          {rolling ? "Rolling..." : "Roll"}
        </button>
      </div>
      {result && !rolling && (
        <div className={`num text-sm mt-3 text-center ${result.won ? "text-[#2f5d3a]" : "text-[var(--red)]"}`}>
          {result.won ? `Won ${money(result.payout - wager)}` : `Lost ${money(wager)}`}
        </div>
      )}
    </div>
  );
}

const SYMBOLS = ["🍒", "🍋", "🔔", "⭐", "💎", "7️⃣"];
const SLOT_MULT = { "🍒🍒🍒": 2, "🍋🍋🍋": 3, "🔔🔔🔔": 5, "⭐⭐⭐": 10, "💎💎💎": 20, "7️⃣7️⃣7️⃣": 50 };

function Slots({ balance, casinoPayout, jackpot }) {
  const [wager, setWager] = useState(50);
  const [reels, setReels] = useState(["🍒", "🍋", "🔔"]);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);

  const spin = async () => {
    if (wager <= 0 || wager > balance) return;
    setSpinning(true);
    setResult(null);
    for (let i = 0; i < 8; i++) {
      setReels([0, 0, 0].map(() => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]));
      await new Promise((r) => setTimeout(r, 90));
    }
    const final = [0, 0, 0].map(() => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]);
    setReels(final);
    const key = final.join("");
    const hitJackpot = key === "7️⃣7️⃣7️⃣";
    const mult = SLOT_MULT[key] || (final[0] === final[1] || final[1] === final[2] || final[0] === final[2] ? 1.3 : 0);
    const basePayout = Math.round(wager * mult);
    const finalPayout = await casinoPayout(wager, basePayout, `Slots ${key} — ${mult > 0 ? "won" : "lost"}`, true, hitJackpot);
    setResult({ payout: finalPayout, mult, hitJackpot });
    setSpinning(false);
  };

  return (
    <div className="ticket p-5 text-center">
      <div className="flex items-center justify-center gap-1.5 mb-3 num text-xs">
        <Flame size={13} className="text-[var(--red)]" />
        <span className="opacity-70">jackpot</span>
        <span className="font-semibold">{money(jackpot)}</span>
      </div>
      <div className="flex justify-center gap-2 mb-4">
        {reels.map((s, i) => (
          <div key={i} className="w-16 h-16 rounded-lg bg-white/70 border-2 border-[var(--felt)] flex items-center justify-center text-3xl">{s}</div>
        ))}
      </div>
      <div className="flex gap-2 justify-center items-center mb-3">
        <input type="number" value={wager} onChange={(e) => setWager(parseInt(e.target.value) || 0)} className="w-28 num text-sm px-3 py-2 rounded border border-black/15 bg-white/70 text-center" />
      </div>
      <button onClick={spin} disabled={spinning || wager <= 0 || wager > balance} className="px-6 py-2 rounded-full text-sm font-semibold bg-[var(--gold)] text-[var(--felt)] disabled:opacity-40">
        {spinning ? "Spinning..." : "Spin"}
      </button>
      {result && !spinning && (
        <div className={`num text-sm mt-3 ${result.mult > 0 ? "text-[#2f5d3a]" : "text-[var(--red)]"}`}>
          {result.hitJackpot ? `JACKPOT! Won ${money(result.payout - wager)}` : result.mult > 0 ? `Won ${money(result.payout - wager)} (${result.mult}x)` : `Lost ${money(wager)}`}
        </div>
      )}
      <div className="text-[10px] opacity-50 mt-3">7️⃣7️⃣7️⃣ pays 50x plus the jackpot &middot; 💎💎💎 pays 20x &middot; any pair pays 1.3x &middot; every spin feeds the pot</div>
    </div>
  );
}

// ---------------- MARKET ----------------
function Market({ currentUser, assets, holdings, balance, createAsset, simulateTick, tradeAsset, pendingRent, collectRent }) {
  const [showCreate, setShowCreate] = useState(false);
  const [nf, setNf] = useState({ name: "", symbol: "", price: "", rent: "" });
  const myHold = holdings[currentUser] || {};
  const [, forceTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 15000);
    return () => clearInterval(id);
  }, []);

  const submit = () => {
    if (!nf.name.trim() || !nf.symbol.trim() || !nf.price) return;
    createAsset(nf.name.trim(), nf.symbol.trim(), nf.price, nf.rent || 0);
    setNf({ name: "", symbol: "", price: "", rent: "" });
    setShowCreate(false);
  };

  const owned = Object.entries(myHold).filter(([, h]) => h.qty > 0);
  const totalMonthlyRent = owned.reduce((sum, [aid, h]) => {
    const a = assets.find((x) => x.id === aid);
    return sum + (a ? a.rent * h.qty : 0);
  }, 0);
  const totalPending = owned.reduce((sum, [aid]) => sum + pendingRent(aid, currentUser), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <SectionTitle sub="Properties that pay you rent, plus a market that moves">Real Estate</SectionTitle>
        <div className="flex gap-2">
          <button onClick={simulateTick} className="text-xs disp border border-white/20 text-[var(--cream-dim)] px-3 py-2 rounded-full">Shift market</button>
          <button onClick={() => setShowCreate((s) => !s)} className="flex items-center gap-1 text-xs disp bg-[var(--gold)] text-[var(--felt)] px-3 py-2 rounded-full font-semibold">
            <Plus size={14} /> List property
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="ticket p-4 space-y-2">
          <input placeholder="Property name, e.g. Brook's Brownstone" value={nf.name} onChange={(e) => setNf((f) => ({ ...f, name: e.target.value }))} className="w-full text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
          <div className="flex gap-2">
            <input placeholder="symbol e.g. BKB" value={nf.symbol} onChange={(e) => setNf((f) => ({ ...f, symbol: e.target.value }))} className="flex-1 text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
            <input placeholder="price" type="number" value={nf.price} onChange={(e) => setNf((f) => ({ ...f, price: e.target.value }))} className="w-24 num text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
            <input placeholder="rent/mo" type="number" value={nf.rent} onChange={(e) => setNf((f) => ({ ...f, rent: e.target.value }))} className="w-24 num text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
          </div>
          <button onClick={submit} className="w-full py-2 rounded text-sm font-semibold bg-[var(--felt)] text-[var(--paper)]">List it</button>
        </div>
      )}

      <div>
        <SectionTitle sub="What you own, and what it's earning">Your portfolio</SectionTitle>
        {owned.length === 0 ? (
          <EmptyState text="No properties yet. Buy into one below." />
        ) : (
          <div className="ticket p-0 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-[var(--gold)]/15 border-b border-black/10">
              <span className="text-xs opacity-70">{money(totalMonthlyRent)}/mo income &middot; {money(totalPending)} ready to collect</span>
            </div>
            {owned.map(([aid, h]) => {
              const a = assets.find((x) => x.id === aid);
              if (!a) return null;
              const pending = pendingRent(aid, currentUser);
              return (
                <div key={aid} className="flex items-center justify-between px-4 py-2.5 border-b border-black/10 last:border-0">
                  <div>
                    <div className="disp text-sm">{a.symbol} &times; {h.qty}</div>
                    <div className="text-[10px] opacity-50">{money(a.rent * h.qty)}/mo</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="num text-sm">{money(a.price * h.qty)}</span>
                    {pending > 0 && (
                      <button onClick={() => collectRent(aid)} className="text-[10px] px-2 py-1 rounded-full bg-[#2f5d3a] text-white whitespace-nowrap">
                        collect {money(pending)}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-3">
        {assets.map((a) => (
          <AssetCard key={a.id} a={a} balance={balance} myHold={myHold[a.id]} tradeAsset={tradeAsset} pendingRent={pendingRent} collectRent={collectRent} currentUser={currentUser} />
        ))}
      </div>
    </div>
  );
}

function AssetCard({ a, balance, myHold, tradeAsset, pendingRent, collectRent, currentUser }) {
  const [qty, setQty] = useState("");
  const myQty = myHold?.qty || 0;
  const first = a.history[0]?.price ?? a.price;
  const chg = first ? ((a.price - first) / first) * 100 : 0;
  const up = chg >= 0;
  const maxP = Math.max(...a.history.map((h) => h.price), a.price);
  const minP = Math.min(...a.history.map((h) => h.price), a.price);
  const pts = a.history.map((h, i) => {
    const x = (i / Math.max(1, a.history.length - 1)) * 100;
    const y = maxP === minP ? 50 : 100 - ((h.price - minP) / (maxP - minP)) * 100;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="ticket p-4">
      <div className="flex items-center justify-between mb-1">
        <div>
          <div className="disp text-sm">{a.name} <span className="opacity-50">({a.symbol})</span></div>
          <div className="text-[10px] opacity-50">listed by {a.createdBy} &middot; {money(a.rent)}/mo per unit</div>
        </div>
        <div className="text-right">
          <div className="num text-sm font-semibold">{money(a.price)}</div>
          <div className={`num text-[11px] flex items-center gap-0.5 justify-end ${up ? "text-[#2f5d3a]" : "text-[var(--red)]"}`}>
            {up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />} {Math.abs(chg).toFixed(1)}%
          </div>
        </div>
      </div>
      <svg viewBox="0 0 100 40" className="w-full h-10 my-2" preserveAspectRatio="none">
        <polyline points={pts} fill="none" stroke={up ? "#2f5d3a" : "var(--red)"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex gap-2 items-center">
        <input type="number" placeholder="qty" value={qty} onChange={(e) => setQty(e.target.value)} className="w-20 num text-sm px-2 py-1.5 rounded border border-black/15 bg-white/70" />
        <button onClick={() => { tradeAsset(a.id, "buy", parseFloat(qty) || 0); setQty(""); }} className="flex-1 py-1.5 rounded text-xs font-semibold bg-[#2f5d3a] text-white">Buy</button>
        <button onClick={() => { tradeAsset(a.id, "sell", parseFloat(qty) || 0); setQty(""); }} disabled={myQty <= 0} className="flex-1 py-1.5 rounded text-xs font-semibold bg-[var(--red)] text-white disabled:opacity-30">Sell</button>
      </div>
      {myQty > 0 && <div className="text-[10px] opacity-50 mt-1.5">you own {myQty} &middot; earning {money(a.rent * myQty)}/mo</div>}
    </div>
  );
}

// ---------------- WATCHLIST ----------------
const WATCH_STATUS = [["want", "Want to watch"], ["watching", "Watching"], ["done", "Watched"]];

function Watchlist({ currentUser, watchlist, addWatch, updateWatch, removeWatch }) {
  const [form, setForm] = useState({ title: "", type: "movie", notes: "" });
  const [filter, setFilter] = useState("all");

  const submit = () => {
    if (!form.title.trim()) return;
    addWatch(form.title.trim(), form.type, form.notes.trim());
    setForm({ title: "", type: "movie", notes: "" });
  };

  const shown = filter === "all" ? watchlist : watchlist.filter((w) => w.status === filter);

  return (
    <div className="space-y-5">
      <SectionTitle sub="What the club's watching together">Watchlist</SectionTitle>

      <div className="ticket p-4 space-y-2">
        <input placeholder="Movie or series title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className="w-full text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
        <div className="flex gap-2">
          <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} className="flex-1 text-sm px-3 py-2 rounded border border-black/15 bg-white/70">
            <option value="movie">Movie</option>
            <option value="series">Series</option>
          </select>
          <button onClick={submit} className="px-4 py-2 rounded text-sm font-semibold bg-[var(--felt)] text-[var(--paper)]">Add</button>
        </div>
        <input placeholder="note (optional)" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="w-full text-sm px-3 py-2 rounded border border-black/15 bg-white/70" />
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setFilter("all")} className={`text-xs px-3 py-1.5 rounded-full ${filter === "all" ? "bg-[var(--gold)] text-[var(--felt)]" : "border border-white/20 text-[var(--cream-dim)]"}`}>All</button>
        {WATCH_STATUS.map(([id, label]) => (
          <button key={id} onClick={() => setFilter(id)} className={`text-xs px-3 py-1.5 rounded-full ${filter === id ? "bg-[var(--gold)] text-[var(--felt)]" : "border border-white/20 text-[var(--cream-dim)]"}`}>{label}</button>
        ))}
      </div>

      <div className="space-y-2">
        {shown.length === 0 && <EmptyState text="Nothing here yet." />}
        {shown.map((w) => (
          <div key={w.id} className="ticket p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wide opacity-50">{w.type} &middot; added by {w.addedBy}</div>
                <div className="disp text-sm">{w.title}</div>
                {w.notes && <div className="text-xs opacity-60 mt-1">{w.notes}</div>}
              </div>
              <button onClick={() => removeWatch(w.id)} className="opacity-40 hover:opacity-100"><Trash2 size={14} /></button>
            </div>
            <div className="flex items-center justify-between mt-3">
              <div className="flex gap-1">
                {WATCH_STATUS.map(([id, label]) => (
                  <button key={id} onClick={() => updateWatch(w.id, { status: id })}
                    className={`text-[10px] px-2 py-1 rounded-full ${w.status === id ? "bg-[var(--felt)] text-[var(--paper)]" : "border border-black/15"}`}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} size={14} onClick={() => updateWatch(w.id, { rating: n === w.rating ? 0 : n })}
                    className={`cursor-pointer ${n <= w.rating ? "fill-[var(--gold)] text-[var(--gold)]" : "text-black/20"}`} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- ACTIVITY ----------------
const TYPE_LABEL = {
  bonus: "Starting stack", bet_placed: "Bet placed", bet_won: "Bet won",
  casino_win: "Casino win", casino_loss: "Casino loss",
  invest_buy: "Bought property", invest_sell: "Sold property", rent_collect: "Rent collected",
};

function Activity({ currentUser, transactions }) {
  const [scope, setScope] = useState("mine");
  const shown = scope === "mine" ? transactions.filter((t) => t.user === currentUser) : transactions;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <SectionTitle sub="Every bet, spin, and trade — logged">Activity</SectionTitle>
        <div className="flex gap-1.5">
          <button onClick={() => setScope("mine")} className={`text-xs px-3 py-1.5 rounded-full ${scope === "mine" ? "bg-[var(--gold)] text-[var(--felt)]" : "border border-white/20 text-[var(--cream-dim)]"}`}>My activity</button>
          <button onClick={() => setScope("all")} className={`text-xs px-3 py-1.5 rounded-full ${scope === "all" ? "bg-[var(--gold)] text-[var(--felt)]" : "border border-white/20 text-[var(--cream-dim)]"}`}>Everyone</button>
        </div>
      </div>
      {shown.length === 0 ? (
        <EmptyState text="No activity yet." />
      ) : (
        <div className="ticket p-0 overflow-hidden">
          {shown.slice(0, 100).map((t, i) => (
            <div key={t.id} className={`flex items-center justify-between px-4 py-3 ${i !== shown.length - 1 ? "border-b border-black/10" : ""}`}>
              <div>
                <div className="text-sm disp">{scope === "all" ? `${t.user} — ` : ""}{TYPE_LABEL[t.type] || t.type}</div>
                <div className="text-[10px] opacity-50">{t.note} &middot; {timeAgo(t.ts)}</div>
              </div>
              <div className={`num text-sm font-semibold ${t.amount >= 0 ? "text-[#2f5d3a]" : "text-[var(--red)]"}`}>
                {t.amount >= 0 ? "+" : ""}{money(t.amount)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
