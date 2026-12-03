import React, { useEffect, useMemo, useState } from "react";
import { api, auth, clearTokens, getToken } from "./api";
import { Glasses, Search, Plus, Package, Repeat2, ShieldCheck, LogOut, Menu, X, ArrowUpRight, CircleUserRound, ShoppingBag, Truck, AlertCircle, RefreshCw } from "lucide-react";

const money = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));
const pretty = value => String(value || "").replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase());

function App() {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState("discover");
  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [tradeins, setTradeins] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ email: "", password: "", role: "buyer" });
  const [listingForm, setListingForm] = useState({ title: "", brand: "", condition: "good", description: "", price: "" });
  const [tradeForm, setTradeForm] = useState({ brand: "", model: "", condition: "good", description: "", requested_value: "" });
  const [orderAddress, setOrderAddress] = useState("");
  const [selectedListing, setSelectedListing] = useState(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true
  );
  useEffect(() => {
    const capture = event => { event.preventDefault(); setInstallPrompt(event); };
    const installed = () => { setIsInstalled(true); setInstallPrompt(null); };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", installed);
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}), { once: true });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  const installApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const flash = (message, isError = false) => {
    setNotice(isError ? "" : message); setError(isError ? message : "");
    window.setTimeout(() => { setNotice(""); setError(""); }, 4500);
  };
  const loadPublic = async () => {
    try { setListings(await api("/listings")); } catch (e) { setError(e.message); }
  };
  const loadPrivate = async () => {
    if (!getToken()) return;
    try {
      const [me, os, ts, ds] = await Promise.all([api("/me"), api("/orders"), api("/trade-ins"), api("/disputes")]);
      setUser(me); setOrders(os); setTradeins(ts); setDisputes(ds);
    } catch { clearTokens(); setUser(null); }
  };
  useEffect(() => { loadPublic(); loadPrivate(); }, []);
  const filtered = useMemo(() => listings.filter(x => `${x.title} ${x.brand} ${x.condition}`.toLowerCase().includes(query.toLowerCase())), [listings, query]);

  const submitAuth = async e => {
    e.preventDefault(); setBusy(true);
    try {
      const path = authMode === "login" ? "/auth/login" : "/auth/register";
      await auth(path, authMode === "login" ? { email: authForm.email, password: authForm.password } : authForm);
      await loadPrivate(); setTab("discover"); flash("You're signed in.");
    } catch (e) { flash(e.message, true); } finally { setBusy(false); }
  };
  const logout = async () => {
    try {
      const refresh_token = localStorage.getItem("respec_refresh");
      if (refresh_token) await api(`/auth/logout?refresh_token=${encodeURIComponent(refresh_token)}`, { method: "POST" });
    } catch {}
    clearTokens(); setUser(null); setOrders([]); setTradeins([]); setTab("discover"); flash("Signed out.");
  };
  const createListing = async e => {
    e.preventDefault(); setBusy(true);
    try { await api("/listings", { method: "POST", body: JSON.stringify({ ...listingForm, price: Number(listingForm.price) }) }); setListingForm({ title: "", brand: "", condition: "good", description: "", price: "" }); await loadPublic(); flash("Your eyewear listing is live."); setTab("discover"); }
    catch (e) { flash(e.message, true); } finally { setBusy(false); }
  };
  const placeOrder = async e => {
    e.preventDefault(); if (!selectedListing) return;
    try { await api("/orders", { method: "POST", body: JSON.stringify({ listing_id: selectedListing.id, shipping_address: orderAddress }) }); setSelectedListing(null); setOrderAddress(""); await loadPublic(); await loadPrivate(); flash("Order placed. Payment is not collected in this demo."); }
    catch (e) { flash(e.message, true); }
  };
  const createTrade = async e => {
    e.preventDefault();
    try { await api("/trade-ins", { method: "POST", body: JSON.stringify({ ...tradeForm, requested_value: tradeForm.requested_value ? Number(tradeForm.requested_value) : null }) }); setTradeForm({ brand: "", model: "", condition: "good", description: "", requested_value: "" }); await loadPrivate(); flash("Trade-in request submitted."); setTab("tradein"); }
    catch (e) { flash(e.message, true); }
  };
  const updateOrder = async (id, status) => {
    try { await api(`/orders/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await loadPrivate(); await loadPublic(); flash(`Order ${status}.`); }
    catch (e) { flash(e.message, true); }
  };
  const openDispute = async order => {
    const details = window.prompt("Briefly explain the issue (at least 10 characters):");
    if (!details) return;
    try { await api(`/orders/${order.id}/disputes`, { method: "POST", body: JSON.stringify({ reason: "other", details }) }); await loadPrivate(); flash("Dispute submitted for review."); }
    catch (e) { flash(e.message, true); }
  };

  const nav = [
    ["discover", "Discover", Search], ["orders", "My orders", Package],
    ["tradein", "Trade-in", Repeat2], ...(user?.role === "seller" || user?.role === "admin" ? [["sell", "Sell eyewear", Plus]] : []),
    ...(user?.role === "admin" ? [["admin", "Admin", ShieldCheck]] : [])
  ];
  const changeTab = value => { setTab(value); setMobileNav(false); };

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => changeTab("discover")}><span className="brand-icon"><Glasses size={22}/></span><span>re<span className="brand-accent">spec</span><small>THE CIRCULAR EYEWEAR MARKET</small></span></button>
      <div className="desktop-links">{nav.slice(0, 3).map(([id, label]) => <button key={id} className={tab === id ? "top-link active" : "top-link"} onClick={() => changeTab(id)}>{label}</button>)}</div>
      <div className="top-actions">
        {installPrompt && !isInstalled && <button className="button light small install-button" onClick={installApp}>Install app <ArrowUpRight size={14}/></button>}
        {isInstalled && <span className="installed-label">APP INSTALLED</span>}
        {user ? <><span className="user-chip"><CircleUserRound size={16}/>{user.email.split("@")[0]}</span><button className="icon-button" title="Sign out" onClick={logout}><LogOut size={18}/></button></> : <button className="button dark small" onClick={() => changeTab("account")}>Sign in <ArrowUpRight size={15}/></button>}
        <button className="icon-button mobile-menu" onClick={() => setMobileNav(!mobileNav)}>{mobileNav ? <X/> : <Menu/>}</button>
      </div>
    </header>
    {mobileNav && <div className="mobile-nav">{nav.map(([id, label, Icon]) => <button key={id} onClick={() => changeTab(id)}><Icon size={17}/>{label}</button>)}</div>}
    <main>
      {(notice || error) && <div className={error ? "toast error" : "toast"}><span>{error || notice}</span><button onClick={() => {setError("");setNotice("");}}>×</button></div>}
      {tab === "discover" && <section>
        <div className="hero">
          <div className="hero-copy"><div className="eyebrow"><span/> GOOD VISION. LESS WASTE.</div><h1>See things<br/><em>differently.</em></h1><p>Find pre-loved frames, give your old pair a second life, and make eyewear more circular.</p><div className="hero-actions"><button className="button dark" onClick={() => document.getElementById("marketplace").scrollIntoView({ behavior: "smooth" })}>Explore frames <ArrowUpRight size={16}/></button><button className="button light" onClick={() => changeTab("tradein")}>Trade in a pair <Repeat2 size={16}/></button></div><div className="hero-footnote">A more thoughtful way to find your next favourite frame.</div></div>
          <div className="hero-art"><div className="sun-disc"/><div className="art-caption">PRE-LOVED<br/>LOOKS GOOD.</div><div className="frame-art"><span/><span/><i/><b/></div><div className="art-stamp">RE<br/>USE</div></div>
        </div>
        <div className="section-heading" id="marketplace"><div><div className="eyebrow">THE COLLECTION</div><h2>Frames with a <em>past.</em></h2></div><div className="search-box"><Search size={17}/><input placeholder="Search brand, style, condition..." value={query} onChange={e => setQuery(e.target.value)}/></div></div>
        <div className="results-meta">{filtered.length} {filtered.length === 1 ? "piece" : "pieces"} to discover <button onClick={loadPublic}><RefreshCw size={14}/> Refresh</button></div>
        {filtered.length ? <div className="product-grid">{filtered.map((item, i) => <article className="product-card" key={item.id}>
          <div className={`product-visual visual-${i % 4}`}><span className="condition-tag">{pretty(item.condition)}</span><div className="illustrated-glasses"><i/><i/><b/></div><span className="visual-brand">{item.brand}</span></div>
          <div className="product-info"><div><span className="product-brand">{item.brand}</span><h3>{item.title}</h3></div><strong>{money(item.price)}</strong></div>
          <div className="product-bottom"><span>Seller listed</span><button className="text-button" onClick={() => user ? setSelectedListing(item) : changeTab("account")}>{user ? "View & order" : "Sign in to order"} <ArrowUpRight size={14}/></button></div>
        </article>)}</div> : <div className="empty-state"><Glasses size={30}/><h3>No frames found yet</h3><p>Try another search, or check back when new listings arrive.</p></div>}
      </section>}

      {tab === "account" && <section className="narrow-page"><div className="eyebrow">YOUR RESPEC ACCOUNT</div><h1 className="page-title">{authMode === "login" ? "Welcome back." : "Join the circle."}</h1><p className="muted">Sign in to buy, sell, and track your eyewear journey.</p><form className="panel form-panel" onSubmit={submitAuth}><label>Email address<input type="email" required value={authForm.email} onChange={e => setAuthForm({...authForm,email:e.target.value})} placeholder="you@example.com"/></label><label>Password<input type="password" minLength="10" required value={authForm.password} onChange={e => setAuthForm({...authForm,password:e.target.value})} placeholder="At least 10 characters"/></label>{authMode === "register" && <label>Account type<select value={authForm.role} onChange={e => setAuthForm({...authForm,role:e.target.value})}><option value="buyer">Buyer</option><option value="seller">Seller</option></select></label>}<button className="button dark full" disabled={busy}>{busy ? "Please wait..." : authMode === "login" ? "Sign in" : "Create account"}</button><p className="switch-auth">{authMode === "login" ? "New to ReSpec?" : "Already have an account?"} <button type="button" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>{authMode === "login" ? "Create an account" : "Sign in"}</button></p></form></section>}

      {tab === "sell" && <section className="narrow-page"><div className="eyebrow">GIVE YOUR FRAMES A NEW HOME</div><h1 className="page-title">List your <em>eyewear.</em></h1><p className="muted">Share clear, accurate details. You can add photo uploads once storage is configured.</p><form className="panel form-panel" onSubmit={createListing}><label>Listing title<input required minLength="3" maxLength="120" value={listingForm.title} onChange={e => setListingForm({...listingForm,title:e.target.value})} placeholder="Classic acetate frame"/></label><label>Brand<input required value={listingForm.brand} onChange={e => setListingForm({...listingForm,brand:e.target.value})} placeholder="Brand name"/></label><div className="form-row"><label>Condition<select value={listingForm.condition} onChange={e => setListingForm({...listingForm,condition:e.target.value})}><option value="new">New</option><option value="like_new">Like new</option><option value="good">Good</option><option value="fair">Fair</option></select></label><label>Price (INR)<input type="number" min="1" max="1000000" required value={listingForm.price} onChange={e => setListingForm({...listingForm,price:e.target.value})} placeholder="2500"/></label></div><label>Description<textarea rows="4" value={listingForm.description} onChange={e => setListingForm({...listingForm,description:e.target.value})} placeholder="Tell buyers about the frame, fit, and any signs of wear."/></label><button className="button dark full" disabled={busy}>Publish listing <ArrowUpRight size={16}/></button></form></section>}

      {tab === "orders" && <section><div className="eyebrow">YOUR PURCHASES & SALES</div><h1 className="page-title">Order <em>activity.</em></h1><p className="muted">Follow each order from placement through delivery.</p>{orders.length ? <div className="table-list">{orders.map(o => <article className="order-row" key={o.id}><div className="order-icon"><Package/></div><div className="order-main"><b>Order #{o.id.slice(0,8)}</b><span>{money(o.amount)} · {user?.id === o.buyer_id ? "Purchase" : "Sale"}</span><small>{new Date(o.created_at).toLocaleDateString("en-IN")}</small></div><span className={`status status-${o.status}`}>{pretty(o.status)}</span><div className="order-actions">{o.status === "placed" && o.seller_id === user?.id && <button className="button small dark" onClick={() => updateOrder(o.id,"accepted")}>Accept</button>}{o.status === "placed" && o.buyer_id === user?.id && <button className="button small light" onClick={() => updateOrder(o.id,"cancelled")}>Cancel</button>}{o.status === "delivered" && o.buyer_id === user?.id && <button className="button small dark" onClick={() => updateOrder(o.id,"completed")}>Confirm</button>}{!["completed","cancelled"].includes(o.status) && <button className="text-button" onClick={() => openDispute(o)}>Report issue</button>}</div></article>)}</div> : <div className="empty-state"><ShoppingBag size={30}/><h3>No orders yet</h3><p>Your purchases and sales will appear here.</p><button className="button dark" onClick={() => changeTab("discover")}>Browse frames</button></div>}</section>}

      {tab === "tradein" && <section><div className="eyebrow">KEEP GOOD FRAMES IN CIRCULATION</div><h1 className="page-title">A second life for<br/><em>your old pair.</em></h1><div className="two-column"><div><p className="muted">Tell us about the eyewear you no longer use. Our team can review the details and make an assessment.</p>{user ? <form className="panel form-panel" onSubmit={createTrade}><label>Brand<input required value={tradeForm.brand} onChange={e => setTradeForm({...tradeForm,brand:e.target.value})}/></label><label>Model<input required value={tradeForm.model} onChange={e => setTradeForm({...tradeForm,model:e.target.value})}/></label><div className="form-row"><label>Condition<select value={tradeForm.condition} onChange={e => setTradeForm({...tradeForm,condition:e.target.value})}><option value="new">New</option><option value="like_new">Like new</option><option value="good">Good</option><option value="fair">Fair</option><option value="damaged">Damaged</option></select></label><label>Expected value (INR)<input type="number" min="1" value={tradeForm.requested_value} onChange={e => setTradeForm({...tradeForm,requested_value:e.target.value})}/></label></div><label>Additional details<textarea rows="3" value={tradeForm.description} onChange={e => setTradeForm({...tradeForm,description:e.target.value})}/></label><button className="button dark full">Submit for review</button></form> : <div className="panel callout"><h3>Sign in to start a trade-in</h3><button className="button dark" onClick={() => changeTab("account")}>Sign in / Register</button></div>}</div><div className="trade-art"><Repeat2 size={78}/><span>KEEP IT<br/><em>IN PLAY.</em></span><small>REUSE · REPAIR · REHOME</small></div></div>{user && <><h2 className="subheading">Your trade-in requests</h2>{tradeins.length ? <div className="table-list">{tradeins.map(t => <div className="simple-row" key={t.id}><div><b>{t.brand} {t.model}</b><small>{pretty(t.condition)}</small></div><span className="status">{pretty(t.status)}</span><strong>{t.assessed_value ? money(t.assessed_value) : "Pending assessment"}</strong></div>)}</div> : <p className="muted">No trade-in requests submitted yet.</p>}</>}</section>}

      {tab === "admin" && <section><div className="eyebrow">OPERATIONS CONSOLE</div><h1 className="page-title">Admin <em>overview.</em></h1><div className="stats-grid"><div className="stat-card"><span>Open disputes</span><b>{disputes.filter(d => d.status === "open").length}</b></div><div className="stat-card"><span>Trade-in requests</span><b>{tradeins.length}</b></div><div className="stat-card"><span>Orders visible</span><b>{orders.length}</b></div></div><h2 className="subheading">Disputes</h2>{disputes.length ? disputes.map(d => <div className="simple-row" key={d.id}><div><b>{pretty(d.reason)}</b><small>{d.details}</small></div><span className="status">{pretty(d.status)}</span></div>) : <p className="muted">No disputes found.</p>}<p className="admin-note"><AlertCircle size={16}/> Admin accounts must be provisioned securely by the backend operator. Public registration cannot create an admin.</p></section>}
    </main>
    <footer><div className="footer-brand"><Glasses/> respec</div><span>BETTER FRAMES. BETTER CIRCLES.</span><small>ReSpec marketplace · Demo frontend</small></footer>

    {selectedListing && <div className="modal-backdrop" onClick={() => setSelectedListing(null)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setSelectedListing(null)}><X/></button><div className="eyebrow">READY FOR A NEW OWNER?</div><h2>{selectedListing.title}</h2><p className="muted">{selectedListing.brand} · {pretty(selectedListing.condition)}</p><h3>{money(selectedListing.price)}</h3><form onSubmit={placeOrder}><label>Delivery address<textarea required minLength="10" rows="3" value={orderAddress} onChange={e => setOrderAddress(e.target.value)} placeholder="Full address for delivery"/></label><p className="payment-warning">Demo checkout only: this creates an order record. No payment is taken.</p><button className="button dark full">Place order <ArrowUpRight size={16}/></button></form></div></div>}
  </div>;
}
export default App;
