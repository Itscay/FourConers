import React, { useState, useEffect, useCallback } from "react";
import {
  DollarSign, TrendingUp, TrendingDown, Trophy, LogOut, Plus, Check, X,
  Ticket, Wallet, Lock, User as UserIcon, ChevronRight, Minus, Star,
  Coins, Film, Clock, Swords, Gamepad2, Landmark, Popcorn, Trash2,
  ArrowUpRight, ArrowDownRight, Flame
} from "lucide-react";

const PLAYERS = ["Cay", "Brook", "Yonny", "Leeroy"];
const STARTING_BALANCE = 100000;
const MS_PER_MONTH = 3 * 60 * 60 * 1000;
const JACKPOT_SEED = 5000;
const CATEGORIES = ["FIFA", "COD", "NBA", "NFL", "EPL", "Other"];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const money = (n) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString();
const nowTs = () => Date.now();
const timeAgo = (ts) => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
};

const storage = typeof window !== "undefined" ? window.localStorage : null;

async function getKey(key, fallback) {
  try {
    if (!storage) return fallback;
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

async function setKey(key, value) {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(value));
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
    if (side === "buy") {
      if (balance(currentUser) < cost) {
        flash("Insufficient funds for this purchase.", "err");
        return;
      }
      const nextBalances = { ...wallet.balances, [currentUser]: balance(currentUser) - cost };
      await addTransaction(currentUser, "asset_buy", -cost, `Bought ${qty} ${asset.symbol}`, nextBalances);
      const nextHoldings = {
        ...holdings,
        [currentUser]: {
          ...(holdings[currentUser] || {}),
          [assetId]: { qty: (existing?.qty || 0) + qty, lastCollect: nowTs() },
        },
      };
      setHoldings(nextHoldings);
      await setKey("gp:holdings", nextHoldings);
      flash(`${qty} ${asset.symbol} purchased.`);
    } else {
      const owned = existing?.qty || 0;
      if (owned < qty) {
        flash("You do not own enough shares.", "err");
        return;
      }
      const proceeds = Math.round(asset.price * qty);
      const nextBalances = { ...wallet.balances, [currentUser]: balance(currentUser) + proceeds };
      await addTransaction(currentUser, "asset_sell", proceeds, `Sold ${qty} ${asset.symbol}`, nextBalances);
      const nextHoldings = {
        ...holdings,
        [currentUser]: {
          ...(holdings[currentUser] || {}),
          [assetId]: { qty: owned - qty, lastCollect: nowTs() },
        },
      };
      setHoldings(nextHoldings);
      await setKey("gp:holdings", nextHoldings);
      flash(`${qty} ${asset.symbol} sold.`);
    }
  };

  const collectRent = async (assetId) => {
    const amount = pendingRent(assetId, currentUser);
    if (amount <= 0) return;
    const nextBalances = { ...wallet.balances, [currentUser]: balance(currentUser) + amount };
    const nextHoldings = {
      ...holdings,
      [currentUser]: {
        ...(holdings[currentUser] || {}),
        [assetId]: { ...(holdings[currentUser]?.[assetId] || {}), lastCollect: nowTs() },
      },
    };
    setHoldings(nextHoldings);
    await setKey("gp:holdings", nextHoldings);
    await addTransaction(currentUser, "rent_collected", amount, "Collected rent", nextBalances);
    flash(`Collected ${money(amount)} in rent.`);
  };

  const addToWatchlist = async (assetId) => {
    if (watchlist.includes(assetId)) return;
    const next = [assetId, ...watchlist];
    setWatchlist(next);
    await setKey("gp:watchlist", next);
    flash("Added to watchlist.");
  };

  const removeFromWatchlist = async (assetId) => {
    const next = watchlist.filter((id) => id !== assetId);
    setWatchlist(next);
    await setKey("gp:watchlist", next);
    flash("Removed from watchlist.");
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setTab("dashboard");
    setLoginStage({ name: null, pwd: "", err: "" });
  };

  if (loading) return <div style={{padding:24}}>Loading Four Corners…</div>;
  if (!currentUser) {
    return (
      <div style={{ minHeight: "100vh", background: "linear-gradient(135deg,#07111f,#13253f)", color: "#f8fafc", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ width: 420, maxWidth: "100%", background: "rgba(8,15,32,0.9)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 24, padding: 24, boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: "Oswald, sans-serif", fontSize: 28, marginBottom: 8 }}>Four Corners</div>
          <div style={{ color: "#94a3b8", marginBottom: 20 }}>Pick a name and create a secure wallet.</div>
          <div style={{ display: "grid", gap: 12 }}>
            {PLAYERS.map((name) => (
              <button key={name} onClick={() => chooseName(name)} style={{ textAlign: "left", padding: "14px 16px", borderRadius: 14, border: "1px solid rgba(255,255,255,0.12)", background: loginStage.name === name ? "#1d4ed8" : "rgba(255,255,255,0.06)", color: "white", cursor: "pointer" }}>{name}</button>
            ))}
            <input value={loginStage.pwd} onChange={(e) => setLoginStage((s) => ({ ...s, pwd: e.target.value }))} placeholder="Create a password" style={{ padding: 12, borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} />
            {loginStage.err ? <div style={{ color: "#fda4af" }}>{loginStage.err}</div> : null}
            <button onClick={submitLogin} style={{ padding: 12, borderRadius: 12, background: "#22c55e", color: "#052e16", fontWeight: 700 }}>Enter Four Corners</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#07111f", color: "#f8fafc", fontFamily: "Inter, sans-serif" }}>
      <style>{FONTS}</style>
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: 20 }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0 24px", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
          <div>
            <div style={{ fontFamily: "Oswald, sans-serif", fontSize: 30, letterSpacing: 1.2 }}>FOUR CORNERS</div>
            <div style={{ color: "#94a3b8", fontSize: 13 }}>Social casino • betting • real estate empire</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ padding: "10px 14px", borderRadius: 999, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>{currentUser}</div>
            <button onClick={handleLogout} style={{ padding: "10px 12px", borderRadius: 999, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "white", cursor: "pointer" }}><LogOut size={16} /></button>
          </div>
        </header>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12, margin: "20px 0" }}>
          {[
            { key: "dashboard", label: "Dashboard", icon: <Landmark size={16} /> },
            { key: "betting", label: "Betting", icon: <Ticket size={16} /> },
            { key: "casino", label: "Casino", icon: <Gamepad2 size={16} /> },
            { key: "realestate", label: "Real Estate", icon: <HomeIcon /> },
          ].map((item) => (
            <button key={item.key} onClick={() => setTab(item.key)} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "12px 14px", borderRadius: 14, border: tab === item.key ? "1px solid #38bdf8" : "1px solid rgba(255,255,255,0.12)", background: tab === item.key ? "rgba(56,189,248,0.15)" : "rgba(255,255,255,0.05)", color: "white", cursor: "pointer" }}>{item.icon}{item.label}</button>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16 }}>
          <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}><Wallet size={16} /> Balance</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{money(balance(currentUser))}</div>
            <div style={{ color: "#94a3b8", marginTop: 8 }}>Cash available instantly.</div>
          </div>
          <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}><Coins size={16} /> Jackpot</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{money(jackpot)}</div>
            <div style={{ color: "#94a3b8", marginTop: 8 }}>House pool grows with every spin.</div>
          </div>
          <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}><Trophy size={16} /> Activity</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{wallet.transactions.length}</div>
            <div style={{ color: "#94a3b8", marginTop: 8 }}>Recent moves across the empire.</div>
          </div>
        </div>

        {tab === "dashboard" && (
          <div style={{ display: "grid", gap: 16, marginTop: 20 }}>
            <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ fontWeight: 700, marginBottom: 10 }}>Recent transactions</div>
              {wallet.transactions.length === 0 ? <div style={{ color: "#94a3b8" }}>No activity yet.</div> : wallet.transactions.slice(0, 8).map((tx) => <div key={tx.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.08)" }}><span>{tx.note}</span><span style={{ color: tx.amount >= 0 ? "#4ade80" : "#fda4af" }}>{money(tx.amount)}</span></div>)}
            </div>
          </div>
        )}

        {tab === "betting" && (
          <div style={{ display: "grid", gap: 16, marginTop: 20 }}>
            <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ fontWeight: 700, marginBottom: 12 }}>Create event</div>
              <BetCreator createEvent={createEvent} categories={CATEGORIES} />
            </div>
            <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ fontWeight: 700, marginBottom: 12 }}>Open bets</div>
              {events.map((ev) => <EventCard key={ev.id} event={ev} onBet={(eventId, optionId, amount) => placeBet(eventId, optionId, amount)} onResolve={resolveEvent} />)}
            </div>
          </div>
        )}

        {tab === "casino" && (
          <div style={{ display: "grid", gap: 16, marginTop: 20 }}>
            <CasinoPanel balance={balance(currentUser)} onPayout={casinoPayout} />
          </div>
        )}

        {tab === "realestate" && (
          <div style={{ display: "grid", gap: 16, marginTop: 20 }}>
            <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ fontWeight: 700, marginBottom: 12 }}>Create asset</div>
              <AssetCreator createAsset={createAsset} />
            </div>
            <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>
              <div style={{ fontWeight: 700, marginBottom: 12 }}>Market</div>
              {assets.map((asset) => <AssetCard key={asset.id} asset={asset} onBuy={(assetId, qty) => tradeAsset(assetId, "buy", qty)} onSell={(assetId, qty) => tradeAsset(assetId, "sell", qty)} onWatch={(assetId) => addToWatchlist(assetId)} onUnwatch={(assetId) => removeFromWatchlist(assetId)} watched={watchlist.includes(asset.id)} onCollect={(assetId) => collectRent(assetId)} pendingRent={pendingRent(asset.id, currentUser)} />)}
            </div>
          </div>
        )}

        {toast ? <div style={{ position: "fixed", bottom: 20, right: 20, padding: "12px 16px", borderRadius: 999, background: toast.kind === "err" ? "#ef4444" : "#22c55e", color: "white" }}>{toast.msg}</div> : null}
      </div>
    </div>
  );
}

function BetCreator({ createEvent, categories }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [options, setOptions] = useState([{ label: "", odds: "1.8" }, { label: "", odds: "1.8" }]);
  const submit = () => {
    const valid = options.filter((o) => o.label.trim());
    if (!title.trim() || valid.length < 2) return;
    createEvent(title.trim(), category, valid);
    setTitle("");
    setOptions([{ label: "", odds: "1.8" }, { label: "", odds: "1.8" }]);
  };
  return <div style={{ display: "grid", gap: 10 }}><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event title" style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /><select value={category} onChange={(e) => setCategory(e.target.value)} style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }}>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>{options.map((o, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 90px", gap: 8 }}><input value={o.label} onChange={(e) => setOptions((prev) => prev.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x))} placeholder={`Option ${i + 1}`} style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /><input value={o.odds} onChange={(e) => setOptions((prev) => prev.map((x, idx) => idx === i ? { ...x, odds: e.target.value } : x))} placeholder="odds" style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /></div>)}<button onClick={submit} style={{ padding: 10, borderRadius: 10, background: "#22c55e", color: "#052e16", fontWeight: 700 }}>Open event</button></div>;
}

function EventCard({ event, onBet, onResolve }) {
  const [amount, setAmount] = useState(1000);
  const [selected, setSelected] = useState(event.options[0]?.id);
  const submit = () => onBet(event.id, selected, amount);
  return <div style={{ padding: 14, borderRadius: 14, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", marginBottom: 10 }}><div style={{ fontWeight: 700, marginBottom: 6 }}>{event.title}</div><div style={{ color: "#94a3b8", fontSize: 13, marginBottom: 10 }}>{event.category}</div>{event.options.map((opt) => <button key={opt.id} onClick={() => setSelected(opt.id)} style={{ marginRight: 8, marginBottom: 8, padding: "8px 10px", borderRadius: 999, border: selected === opt.id ? "1px solid #38bdf8" : "1px solid rgba(255,255,255,0.12)", background: selected === opt.id ? "rgba(56,189,248,0.2)" : "rgba(255,255,255,0.06)", color: "white" }}>{opt.label} · {opt.odds}x</button>)}<div style={{ display: "grid", gridTemplateColumns: "1fr 100px auto", gap: 8, marginTop: 8 }}><input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" style={{ padding: 8, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /><button onClick={submit} style={{ padding: 8, borderRadius: 10, background: "#22c55e", color: "#052e16", fontWeight: 700 }}>Bet</button>{event.status === "open" ? <button onClick={() => onResolve(event.id, selected)} style={{ padding: 8, borderRadius: 10, background: "#f59e0b", color: "black", fontWeight: 700 }}>Settle</button> : null}</div></div>;
}

function CasinoPanel({ balance, onPayout }) {
  const [wager, setWager] = useState(1000);
  const [result, setResult] = useState("Spin for a win.");
  const play = async () => {
    const wagerAmount = Math.max(100, Math.floor(Number(wager) || 0));
    if (wagerAmount > balance) { setResult("Not enough funds."); return; }
    const roll = Math.random();
    let payout = 0;
    let label = "Spin";
    if (roll < 0.2) { payout = wagerAmount * 2; label = "Double"; }
    else if (roll < 0.4) { payout = wagerAmount * 3; label = "Triple"; }
    else if (roll < 0.6) { payout = wagerAmount * 5; label = "Fivefold"; }
    else if (roll < 0.8) { payout = wagerAmount * 8; label = "Eightfold"; }
    else { payout = wagerAmount * 12; label = "Jackpot"; }
    const hitJackpot = roll > 0.8;
    await onPayout(wagerAmount, payout, label, true, hitJackpot);
    setResult(`${label} payout: ${money(payout)}`);
  };
  return <div style={{ padding: 18, borderRadius: 20, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}><div style={{ fontWeight: 700, marginBottom: 12 }}>Casino</div><input value={wager} onChange={(e) => setWager(e.target.value)} type="number" style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white", width: "100%", marginBottom: 10 }} /><button onClick={play} style={{ padding: 10, borderRadius: 10, background: "#22c55e", color: "#052e16", fontWeight: 700 }}>Spin</button><div style={{ marginTop: 12, color: "#94a3b8" }}>{result}</div></div>;
}

function AssetCreator({ createAsset }) {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [price, setPrice] = useState(10000);
  const [rent, setRent] = useState(200);
  const submit = () => {
    if (!name.trim() || !symbol.trim()) return;
    createAsset(name.trim(), symbol.trim(), price, rent);
    setName("");
    setSymbol("");
    setPrice(10000);
    setRent(200);
  };
  return <div style={{ display: "grid", gap: 10 }}><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Asset name" style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /><input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="Ticker" style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}><input value={price} onChange={(e) => setPrice(e.target.value)} type="number" placeholder="Price" style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /><input value={rent} onChange={(e) => setRent(e.target.value)} type="number" placeholder="Rent" style={{ padding: 10, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /></div><button onClick={submit} style={{ padding: 10, borderRadius: 10, background: "#22c55e", color: "#052e16", fontWeight: 700 }}>List asset</button></div>;
}

function AssetCard({ asset, onBuy, onSell, onWatch, onUnwatch, watched, onCollect, pendingRent }) {
  const [qty, setQty] = useState(1);
  return <div style={{ padding: 14, borderRadius: 14, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.04)", marginBottom: 10 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><div><div style={{ fontWeight: 700 }}>{asset.name}</div><div style={{ color: "#94a3b8", fontSize: 13 }}>{asset.symbol}</div></div><div style={{ textAlign: "right" }}><div>{money(asset.price)}</div><div style={{ color: "#94a3b8", fontSize: 13 }}>{money(asset.rent)}/mo</div></div></div><div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center" }}><input value={qty} onChange={(e) => setQty(e.target.value)} type="number" style={{ width: 80, padding: 8, borderRadius: 10, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.06)", color: "white" }} /><button onClick={() => onBuy(asset.id, Number(qty))} style={{ padding: 8, borderRadius: 10, background: "#22c55e", color: "#052e16", fontWeight: 700 }}>Buy</button><button onClick={() => onSell(asset.id, Number(qty))} style={{ padding: 8, borderRadius: 10, background: "#fb923c", color: "white", fontWeight: 700 }}>Sell</button>{watched ? <button onClick={() => onUnwatch(asset.id)} style={{ padding: 8, borderRadius: 10, background: "#ef4444", color: "white", fontWeight: 700 }}>Unwatch</button> : <button onClick={() => onWatch(asset.id)} style={{ padding: 8, borderRadius: 10, background: "#3b82f6", color: "white", fontWeight: 700 }}>Watch</button>}<button onClick={() => onCollect(asset.id)} style={{ padding: 8, borderRadius: 10, background: "#8b5cf6", color: "white", fontWeight: 700 }}>Collect {money(pendingRent)}</button></div></div>;
}

function HomeIcon() {
  return <Landmark size={16} />;
}
