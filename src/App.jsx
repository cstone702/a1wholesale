import { useState, useRef, useEffect } from "react";

const MAKES = ["Acura","Audi","BMW","Buick","Cadillac","Chevrolet","Chrysler","Dodge","Ford","GMC","Honda","Hyundai","Infiniti","Jeep","Kia","Lexus","Lincoln","Mazda","Mercedes-Benz","Nissan","Ram","Subaru","Tesla","Toyota","Volkswagen","Volvo","Other"];
const CONDITIONS = ["Excellent","Good","Fair","Poor"];
const STATUSES = ["Available","Sold","Pending"];
const ADMIN_PASSWORD = "dealer2024";
const DB_KEY = "a1wholesale_inventory";

const fmt$ = (v) => v != null ? `$${Number(v).toLocaleString()}` : "—";
const fmtMi = (v) => v != null ? `${Number(v).toLocaleString()} mi` : "—";
const profitClr = (p) => p > 0 ? "#16a34a" : p < 0 ? "#dc2626" : "#6b7280";
const emptyForm = { year: new Date().getFullYear(), make: "Ford", model: "", trim: "", miles: "", color: "", vin: "", condition: "Good", status: "Available", askingPrice: "", boughtFor: "", soldFor: "", description: "", features: "", photos: [] };

const db = {
  async load() {
    try { const r = await window.storage.get(DB_KEY); return r ? JSON.parse(r.value) : null; }
    catch { return null; }
  },
  async save(data) {
    try { await window.storage.set(DB_KEY, JSON.stringify(data)); return true; }
    catch { return false; }
  }
};

const CarPlaceholder = ({ style }) => (
  <div style={{ background:"#f1f5f9", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:8, color:"#94a3b8", ...style }}>
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M19 17H5a2 2 0 0 1-2-2v-5l2.7-5.4A1 1 0 0 1 6.6 4h10.8a1 1 0 0 1 .9.6L21 10v5a2 2 0 0 1-2 2z"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/></svg>
    <span style={{fontSize:11,fontWeight:600}}>No Photo</span>
  </div>
);

const Spinner = () => (
  <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"100vh",gap:16,background:"#f8fafc"}}>
    <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    <div style={{width:44,height:44,border:"4px solid #e2e8f0",borderTopColor:"#2563eb",borderRadius:"50%",animation:"spin 0.8s linear infinite"}}/>
    <div style={{fontFamily:"'Oswald',sans-serif",fontSize:20,fontWeight:700,letterSpacing:2,color:"#1e3a5f",textTransform:"uppercase"}}>Loading A1 Wholesale...</div>
  </div>
);

export default function App() {
  const [inventory, setInventory] = useState([]);
  const [dbReady, setDbReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState("public");
  const [adminView, setAdminView] = useState("dashboard");
  const [formMode, setFormMode] = useState("add");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState(false);
  const [selectedCar, setSelectedCar] = useState(null);
  const [filterStatus, setFilterStatus] = useState("Available");
  const [searchQ, setSearchQ] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toast, setToast] = useState(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const editFileRef = useRef();
  const [winW, setWinW] = useState(typeof window !== "undefined" ? window.innerWidth : 1024);

  useEffect(() => {
    const h = () => setWinW(window.innerWidth);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  const isMobile = winW < 640;

  // Load from database on mount
  useEffect(() => {
    db.load().then(data => {
      setInventory(data && data.length > 0 ? data : []);
      setDbReady(true);
    });
  }, []);

  // Auto-save whenever inventory changes
  useEffect(() => {
    if (!dbReady) return;
    setSaving(true);
    db.save(inventory).then(() => setTimeout(() => setSaving(false), 700));
  }, [inventory, dbReady]);

  const toast$ = (msg, type="success") => { setToast({msg,type}); setTimeout(()=>setToast(null),3000); };

  const soldCars = inventory.filter(c => c.status === "Sold" && c.soldFor != null);
  const totalProfit = soldCars.reduce((s,c) => s + c.soldFor - c.boughtFor, 0);
  const totalRevenue = soldCars.reduce((s,c) => s + c.soldFor, 0);
  const available = inventory.filter(c => c.status === "Available");
  const stockValue = available.reduce((s,c) => s + Number(c.boughtFor||0), 0);
  const avgProfit = soldCars.length ? Math.round(totalProfit / soldCars.length) : 0;
  const pubCars = inventory.filter(c => c.status !== "Sold");
  const adminFiltered = inventory
    .filter(c => filterStatus === "All" || c.status === filterStatus)
    .filter(c => { const q=searchQ.toLowerCase(); return !q || [c.make,c.model,c.trim,c.color,c.vin,String(c.year)].some(v=>v?.toLowerCase().includes(q)); });

  const handleLogin = () => {
    if (pwInput === ADMIN_PASSWORD) { setMode("admin"); setPwError(false); setPwInput(""); }
    else { setPwError(true); setTimeout(()=>setPwError(false),2000); }
  };

  const handlePhotos = (files) => {
    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = e => setForm(f => ({ ...f, photos: [...(f.photos||[]), e.target.result] }));
      reader.readAsDataURL(file);
    });
  };
  const removePhoto = (idx) => setForm(f => ({ ...f, photos: f.photos.filter((_,i)=>i!==idx) }));

  const saveForm = () => {
    if (!form.make || !form.model || !form.year || !form.boughtFor) { toast$("Fill in Make, Model, Year & Purchase Price.", "error"); return; }
    const parsed = {
      ...form,
      year: Number(form.year), miles: Number(form.miles)||0,
      askingPrice: form.askingPrice !== "" ? Number(form.askingPrice) : null,
      boughtFor: Number(form.boughtFor),
      soldFor: form.soldFor !== "" ? Number(form.soldFor) : null,
      features: typeof form.features === "string" ? form.features.split(",").map(s=>s.trim()).filter(Boolean) : (form.features||[]),
      photos: form.photos || [],
    };
    if (formMode === "add") {
      setInventory(p => [{ ...parsed, id: Date.now() }, ...p]);
      toast$("✅ Vehicle saved!");
    } else {
      setInventory(p => p.map(c => c.id === editingId ? { ...parsed, id: c.id } : c));
      toast$("✅ Vehicle updated!");
    }
    setAdminView("inventory");
  };

  const openEdit = (car) => {
    setFormMode("edit"); setEditingId(car.id);
    setForm({ ...car, boughtFor: car.boughtFor??"", soldFor: car.soldFor??"", askingPrice: car.askingPrice??"", features: Array.isArray(car.features) ? car.features.join(", ") : (car.features||""), photos: car.photos||[] });
    setAdminView("form");
  };
  const openAdd = () => { setFormMode("add"); setForm(emptyForm); setAdminView("form"); };
  const confirmDelete = () => { setInventory(p=>p.filter(c=>c.id!==deleteTarget.id)); setDeleteTarget(null); toast$("Vehicle removed.", "info"); };

  if (!dbReady) return <Spinner />;

  return (
    <div style={{fontFamily:"'DM Sans',sans-serif",minHeight:"100vh",background:"#f8fafc",color:"#1e293b"}}>
      <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@600;700&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"/>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"/>
      <style>{`
        *{box-sizing:border-box;margin:0;padding:0}
        input,select,textarea{font-family:'DM Sans',sans-serif}
        ::-webkit-scrollbar{width:5px}::-webkit-scrollbar-track{background:#f1f5f9}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}
        .pub-card{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.07);transition:all .25s;cursor:pointer}
        .pub-card:hover{transform:translateY(-4px);box-shadow:0 12px 32px rgba(0,0,0,.14)}
        .tag{display:inline-block;background:#f1f5f9;color:#475569;font-size:12px;font-weight:600;padding:4px 10px;border-radius:20px}
        .badge{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;padding:3px 10px;border-radius:20px}
        .badge-available{background:#dcfce7;color:#15803d;border:1px solid #bbf7d0}
        .badge-sold{background:#dbeafe;color:#1d4ed8;border:1px solid #bfdbfe}
        .badge-pending{background:#fef9c3;color:#a16207;border:1px solid #fef08a}
        .btn-primary{background:linear-gradient(135deg,#1e3a5f,#2563eb);border:none;color:#fff;font-family:'DM Sans',sans-serif;font-size:15px;font-weight:700;padding:13px 28px;border-radius:9px;cursor:pointer;transition:all .2s}
        .btn-primary:hover{transform:translateY(-1px);box-shadow:0 6px 20px rgba(37,99,235,.35)}
        .btn-ghost{background:transparent;border:2px solid rgba(255,255,255,.4);color:#fff;font-family:'DM Sans',sans-serif;font-size:14px;font-weight:600;padding:10px 22px;border-radius:8px;cursor:pointer;transition:all .2s}
        .btn-ghost:hover{background:rgba(255,255,255,.1)}
        .a-btn-primary{background:linear-gradient(135deg,#1e40af,#2563eb);border:none;color:#fff;font-family:'DM Sans',sans-serif;font-size:14px;font-weight:700;padding:10px 22px;border-radius:8px;cursor:pointer;transition:all .2s}
        .a-btn-primary:hover{box-shadow:0 5px 16px rgba(37,99,235,.3)}
        .a-btn-sec{background:#f1f5f9;border:1px solid #e2e8f0;color:#475569;font-family:'DM Sans',sans-serif;font-size:14px;font-weight:600;padding:9px 18px;border-radius:8px;cursor:pointer;transition:all .2s}
        .a-btn-sec:hover{background:#e2e8f0}
        .a-btn-red{background:#fef2f2;border:1px solid #fecaca;color:#dc2626;font-family:'DM Sans',sans-serif;font-size:13px;font-weight:600;padding:7px 14px;border-radius:7px;cursor:pointer}
        .a-btn-red:hover{background:#fee2e2}
        .a-btn-blue{background:#eff6ff;border:1px solid #bfdbfe;color:#2563eb;font-family:'DM Sans',sans-serif;font-size:13px;font-weight:600;padding:7px 14px;border-radius:7px;cursor:pointer}
        .a-btn-blue:hover{background:#dbeafe}
        .form-inp{width:100%;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:8px;color:#1e293b;font-size:14px;padding:11px 14px;outline:none;transition:border-color .2s}
        .form-inp:focus{border-color:#2563eb;background:#fff}
        .form-inp::placeholder{color:#94a3b8}
        .form-label{display:block;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#94a3b8;margin-bottom:7px}
        .admin-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px}
        .stat-card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:20px 22px}
        .row-tr{border-bottom:1px solid #f1f5f9;transition:background .15s}
        .row-tr:hover{background:#f8fafc}
        .row-tr:last-child{border-bottom:none}
        .nav-tab{background:none;border:none;font-family:'DM Sans',sans-serif;font-size:14px;font-weight:600;color:#64748b;padding:8px 16px;border-radius:7px;cursor:pointer;transition:all .2s}
        .nav-tab:hover{color:#1e293b;background:#f1f5f9}
        .nav-tab.act{color:#2563eb;background:#eff6ff}
        .filter-btn{background:#fff;border:1.5px solid #e2e8f0;color:#64748b;font-family:'DM Sans',sans-serif;font-size:13px;font-weight:600;padding:7px 16px;border-radius:20px;cursor:pointer;transition:all .2s}
        .filter-btn.act{background:#eff6ff;border-color:#93c5fd;color:#2563eb}
        .modal-bg{position:fixed;inset:0;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;z-index:200;backdrop-filter:blur(6px);padding:16px}
        .modal-box{background:#fff;border-radius:18px;overflow:hidden;max-width:860px;width:100%;max-height:92vh;overflow-y:auto;box-shadow:0 24px 80px rgba(0,0,0,.25)}
        .toast{position:fixed;bottom:24px;right:16px;z-index:300;background:#1e293b;color:#fff;border-radius:10px;padding:13px 20px;font-weight:600;font-size:14px;box-shadow:0 8px 28px rgba(0,0,0,.3);animation:toastIn .3s ease;max-width:calc(100vw - 32px)}
        .toast.error{background:#dc2626}.toast.info{background:#2563eb}
        .upload-zone{border:2px dashed #cbd5e1;border-radius:10px;padding:22px;text-align:center;cursor:pointer;transition:all .2s;background:#f8fafc}
        .upload-zone:hover{border-color:#2563eb;background:#eff6ff}
        .photo-thumb{width:80px;height:60px;object-fit:cover;border-radius:7px;border:2px solid #e2e8f0;cursor:pointer}
        .photo-thumb.active-t{border-color:#2563eb;box-shadow:0 0 0 2px #93c5fd}
        .db-pulse{width:7px;height:7px;border-radius:50%;background:#22c55e;display:inline-block;margin-right:5px;animation:pulse 2s infinite}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes toastIn{from{transform:translateX(60px);opacity:0}to{transform:translateX(0);opacity:1}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
        .fade-up{animation:fadeUp .5s ease both}
        @media(max-width:640px){
          .pub-nav{flex-wrap:wrap !important;gap:8px !important;padding:12px 0 !important}
          .hero-inner{padding:36px 0 48px !important}
          .hero-title{font-size:34px !important}
          .hero-sub{font-size:14px !important;padding:0 8px !important}
          .hero-btns{flex-direction:column !important;align-items:stretch !important;width:100% !important;max-width:340px !important}
          .hero-btns>*{width:100% !important;text-align:center !important}
          .stats-bar-inner{gap:12px !important;flex-wrap:wrap !important;justify-content:center !important}
          .inv-section{padding:28px 12px !important}
          .inv-grid{grid-template-columns:1fr !important}
          .contact-inner{padding:40px 16px !important}
          .contact-btns{flex-direction:column !important;align-items:stretch !important;width:100% !important;max-width:320px !important;margin:0 auto !important}
          .contact-btns>*{width:100% !important;text-align:center !important}
          .modal-box{border-radius:16px 16px 0 0 !important;position:fixed !important;bottom:0 !important;left:0 !important;right:0 !important;max-width:100% !important;max-height:92vh !important}
          .modal-bg{align-items:flex-end !important;padding:0 !important}
          .modal-photo{height:220px !important}
          .modal-detail-inner{padding:16px 14px !important}
          .modal-stats-grid{grid-template-columns:1fr 1fr !important}
          .admin-nav{height:auto !important;flex-wrap:wrap !important;padding:10px 12px !important;gap:6px !important}
          .admin-nav-logo{flex:1 !important}
          .admin-nav-tabs{order:3 !important;width:100% !important;display:flex !important;border-top:1px solid #e2e8f0 !important;padding-top:8px !important;gap:4px !important}
          .admin-nav-tabs .nav-tab{flex:1 !important;text-align:center !important;font-size:12px !important;padding:8px 4px !important}
          .admin-nav-right{display:flex !important;gap:6px !important}
          .admin-nav-right button{font-size:12px !important;padding:7px 10px !important}
          .admin-content{padding:14px 10px !important}
          .stat-grid{grid-template-columns:1fr 1fr !important;gap:10px !important}
          .stat-card{padding:14px 12px !important}
          .form-2col{grid-template-columns:1fr !important}
          .inv-header{flex-direction:column !important;align-items:stretch !important;gap:10px !important}
          .inv-header .a-btn-primary{width:100% !important;text-align:center !important;padding:13px !important}
          .filter-row{flex-direction:column !important;align-items:stretch !important;gap:8px !important}
          .filter-row input{width:100% !important}
          .filter-btns{overflow-x:auto !important;gap:6px !important;padding-bottom:2px !important}
          .filter-btn{white-space:nowrap !important;flex-shrink:0 !important}
          .login-card{padding:30px 20px !important;width:94% !important}
          .dash-profit-tbl th:nth-child(2),.dash-profit-tbl td:nth-child(2){display:none}
        }
      `}</style>

      {toast && <div className={`toast ${toast.type||""}`}>{toast.msg}</div>}

      {saving && (
        <div style={{position:"fixed",top:10,right:14,zIndex:400,background:"#fff",border:"1px solid #e2e8f0",borderRadius:20,padding:"5px 12px",fontSize:12,fontWeight:600,color:"#64748b",boxShadow:"0 2px 8px rgba(0,0,0,.08)",display:"flex",alignItems:"center",gap:6}}>
          <div style={{width:8,height:8,borderRadius:"50%",border:"2px solid #2563eb",borderTopColor:"transparent",animation:"spin 0.6s linear infinite"}}/>
          Saving...
        </div>
      )}

      {/* ══ PUBLIC SITE ══ */}
      {mode === "public" && (
        <div>
          <div style={{background:"linear-gradient(145deg,#0f1f3d 0%,#1e3a5f 50%,#1e40af 100%)",color:"#fff",padding:"0 24px",minHeight:420,display:"flex",flexDirection:"column"}}>
            <div className="pub-nav" style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"18px 0",borderBottom:"1px solid rgba(255,255,255,.1)"}}>
              <div className="admin-nav-logo" style={{display:"flex",alignItems:"center",gap:12}}>
                <div style={{fontSize:26}}>🚘</div>
                <div>
                  <div style={{fontFamily:"'Oswald'",fontSize:22,fontWeight:700,letterSpacing:2,textTransform:"uppercase"}}>A1 Wholesale</div>
                  <div style={{fontSize:11,color:"rgba(255,255,255,.5)",letterSpacing:1}}>Wholesale Prices. Real Deals. No Runaround.</div>
                </div>
              </div>
              <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",justifyContent:"flex-end"}}>
                <a href="tel:4238029499" style={{color:"rgba(255,255,255,.85)",textDecoration:"none",fontSize:14,fontWeight:600}}>📞 423-802-9499</a>
                <button className="btn-ghost" style={{fontSize:12,padding:"7px 14px"}} onClick={()=>setMode("login")}>Admin</button>
              </div>
            </div>
            <div className="hero-inner" style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center",padding:"52px 0 64px"}}>
              <div className="fade-up" style={{fontSize:12,letterSpacing:3,textTransform:"uppercase",color:"#93c5fd",fontWeight:700,marginBottom:14}}>Chattanooga, TN</div>
              <h1 className="hero-title fade-up" style={{fontFamily:"'Oswald'",fontSize:56,fontWeight:700,letterSpacing:2,textTransform:"uppercase",lineHeight:1.05,marginBottom:16,animationDelay:".1s"}}>Find Your<br/><span style={{color:"#fbbf24"}}>Next Vehicle</span></h1>
              <p className="hero-sub fade-up" style={{fontSize:17,color:"rgba(255,255,255,.7)",maxWidth:460,marginBottom:36,animationDelay:".2s"}}>We keep it simple — good cars, honest prices, no pressure.</p>
              <div className="hero-btns fade-up" style={{display:"flex",gap:14,flexWrap:"wrap",justifyContent:"center",animationDelay:".3s"}}>
                <button className="btn-primary" style={{fontSize:16,padding:"14px 34px"}} onClick={()=>document.getElementById("inv-sec").scrollIntoView({behavior:"smooth"})}>Browse Inventory</button>
                <a href="tel:4238029499" style={{textDecoration:"none"}}><button className="btn-ghost" style={{padding:"14px 28px",fontSize:15}}>📞 Call Now</button></a>
              </div>
            </div>
          </div>

          <div style={{background:"#1e293b",color:"#fff",padding:"14px 24px"}}>
            <div className="stats-bar-inner" style={{maxWidth:1100,margin:"0 auto",display:"flex",gap:36,flexWrap:"wrap",justifyContent:"center"}}>
              {[[`🚗`,`${pubCars.length} Vehicle${pubCars.length!==1?"s":""} In Stock`],["💵","Budget-Friendly Prices"],["🤝","No Pressure. Straight Talk."],["📞","Call & We'll Work With You"]].map(([icon,label],i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:8,fontSize:13,color:"rgba(255,255,255,.75)",fontWeight:500}}><span>{icon}</span><span>{label}</span></div>
              ))}
            </div>
          </div>

          <div id="inv-sec" className="inv-section" style={{maxWidth:1140,margin:"0 auto",padding:"52px 24px"}}>
            <div style={{textAlign:"center",marginBottom:36}}>
              <h2 style={{fontFamily:"'Oswald'",fontSize:38,fontWeight:700,letterSpacing:1,textTransform:"uppercase",marginBottom:10}}>Our Inventory</h2>
              <p style={{color:"#64748b",fontSize:15}}>Affordable vehicles priced for real budgets. Titles and conditions vary — call us with questions.</p>
            </div>
            {pubCars.length === 0 ? (
              <div style={{textAlign:"center",padding:"72px 24px",color:"#94a3b8"}}>
                <div style={{fontSize:52,marginBottom:16}}>🚘</div>
                <div style={{fontSize:20,fontWeight:700,marginBottom:8,color:"#64748b"}}>New inventory coming soon!</div>
                <div>Call us to get first pick on incoming vehicles.</div>
                <a href="tel:4238029499" style={{textDecoration:"none"}}><button className="btn-primary" style={{marginTop:24,fontSize:15}}>📞 423-802-9499</button></a>
              </div>
            ) : (
              <div className="inv-grid" style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(320px,1fr))",gap:22}}>
                {pubCars.map(car => (
                  <div key={car.id} className="pub-card fade-up" onClick={()=>{setSelectedCar(car);setPhotoIdx(0);}}>
                    {car.photos?.length>0 ? <img src={car.photos[0]} alt="" style={{width:"100%",height:210,objectFit:"cover"}}/> : <CarPlaceholder style={{height:210,width:"100%"}}/>}
                    <div style={{padding:"18px 20px"}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                        <div>
                          <div style={{fontFamily:"'Oswald'",fontSize:21,fontWeight:700}}>{car.year} {car.make}</div>
                          <div style={{fontSize:14,color:"#475569"}}>{car.model} {car.trim}</div>
                        </div>
                        <span className={`badge badge-${car.status.toLowerCase()}`}>{car.status}</span>
                      </div>
                      <div style={{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap"}}>
                        <span className="tag">🛣 {fmtMi(car.miles)}</span>
                        {car.color&&<span className="tag">🎨 {car.color}</span>}
                        <span className="tag">⭐ {car.condition}</span>
                      </div>
                      {car.description&&<p style={{fontSize:13,color:"#64748b",lineHeight:1.6,marginBottom:14,display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{car.description}</p>}
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                        {car.askingPrice?<div style={{fontFamily:"'Oswald'",fontSize:26,fontWeight:700,color:"#1e3a5f"}}>{fmt$(car.askingPrice)}</div>:<div style={{color:"#64748b",fontWeight:600}}>Call for Price</div>}
                        <button className="btn-primary" style={{fontSize:13,padding:"9px 16px"}} onClick={e=>{e.stopPropagation();setSelectedCar(car);setPhotoIdx(0);}}>Details</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="contact-inner" style={{background:"#0f1f3d",color:"#fff",padding:"60px 24px",textAlign:"center"}}>
            <h2 style={{fontFamily:"'Oswald'",fontSize:36,fontWeight:700,letterSpacing:1,textTransform:"uppercase",marginBottom:12}}>Ready to Buy?</h2>
            <p style={{color:"rgba(255,255,255,.65)",fontSize:16,marginBottom:36,maxWidth:420,margin:"0 auto 36px"}}>Give us a call or stop by. We'll work with your budget.</p>
            <div className="contact-btns" style={{display:"flex",gap:16,justifyContent:"center",flexWrap:"wrap"}}>
              <a href="tel:4238029499" style={{textDecoration:"none"}}><button className="btn-primary" style={{fontSize:16,padding:"14px 32px"}}>📞 423-802-9499</button></a>
              <button className="btn-ghost" style={{fontSize:14,padding:"14px 20px"}}>📍 5104 TN-58, Chattanooga, TN 37416</button>
            </div>
          </div>
          <div style={{background:"#080f1e",color:"rgba(255,255,255,.3)",textAlign:"center",padding:"16px",fontSize:12}}>
            © {new Date().getFullYear()} A1 Wholesale · All Rights Reserved
          </div>
        </div>
      )}

      {/* ══ CAR DETAIL MODAL ══ */}
      {selectedCar && mode==="public" && (
        <div className="modal-bg" onClick={()=>setSelectedCar(null)}>
          <div className="modal-box" onClick={e=>e.stopPropagation()}>
            <div style={{position:"relative",background:"#0f1f3d"}}>
              {selectedCar.photos?.length>0
                ?<><img src={selectedCar.photos[photoIdx]} className="modal-photo" alt="" style={{width:"100%",height:360,objectFit:"cover"}}/>
                   {selectedCar.photos.length>1&&(<>
                     <button onClick={()=>setPhotoIdx(i=>(i-1+selectedCar.photos.length)%selectedCar.photos.length)} style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",background:"rgba(0,0,0,.55)",border:"none",color:"#fff",borderRadius:"50%",width:38,height:38,fontSize:20,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>‹</button>
                     <button onClick={()=>setPhotoIdx(i=>(i+1)%selectedCar.photos.length)} style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",background:"rgba(0,0,0,.55)",border:"none",color:"#fff",borderRadius:"50%",width:38,height:38,fontSize:20,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>›</button>
                     <div style={{position:"absolute",bottom:10,left:0,right:0,display:"flex",gap:6,justifyContent:"center"}}>
                       {selectedCar.photos.map((_,i)=><div key={i} onClick={()=>setPhotoIdx(i)} style={{width:7,height:7,borderRadius:"50%",background:i===photoIdx?"#fff":"rgba(255,255,255,.4)",cursor:"pointer"}}/>)}
                     </div>
                   </>)}
                 </>
                :<CarPlaceholder style={{height:280,width:"100%"}}/>}
              <button onClick={()=>setSelectedCar(null)} style={{position:"absolute",top:12,right:12,background:"rgba(0,0,0,.6)",border:"none",color:"#fff",borderRadius:"50%",width:36,height:36,fontSize:20,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>×</button>
            </div>
            {selectedCar.photos?.length>1&&(
              <div style={{display:"flex",gap:8,padding:"10px 14px",overflowX:"auto",background:"#f8fafc",borderBottom:"1px solid #e2e8f0"}}>
                {selectedCar.photos.map((p,i)=><img key={i} src={p} className={`photo-thumb ${i===photoIdx?"active-t":""}`} onClick={()=>setPhotoIdx(i)} alt=""/>)}
              </div>
            )}
            <div className="modal-detail-inner" style={{padding:"24px 28px"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:10,marginBottom:18}}>
                <div>
                  <div style={{fontFamily:"'Oswald'",fontSize:28,fontWeight:700}}>{selectedCar.year} {selectedCar.make} {selectedCar.model}</div>
                  <div style={{fontSize:14,color:"#64748b"}}>{selectedCar.trim}{selectedCar.color?` · ${selectedCar.color}`:""}</div>
                </div>
                <div style={{textAlign:"right"}}>
                  {selectedCar.askingPrice?<div style={{fontFamily:"'Oswald'",fontSize:32,fontWeight:700,color:"#1e3a5f"}}>{fmt$(selectedCar.askingPrice)}</div>:<div style={{fontSize:17,fontWeight:700,color:"#1e3a5f"}}>Call for Price</div>}
                  <span className={`badge badge-${selectedCar.status.toLowerCase()}`}>{selectedCar.status}</span>
                </div>
              </div>
              <div className="modal-stats-grid" style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:18}}>
                {[["🛣 Mileage",fmtMi(selectedCar.miles)],["🎨 Color",selectedCar.color||"N/A"],["⭐ Condition",selectedCar.condition],["🔑 VIN (last 6)",selectedCar.vin?selectedCar.vin.slice(-6):"N/A"]].map(([k,v])=>(
                  <div key={k} style={{background:"#f8fafc",border:"1px solid #e2e8f0",borderRadius:10,padding:"10px 14px",flex:"1 1 130px"}}>
                    <div style={{fontSize:10,fontWeight:700,letterSpacing:1,textTransform:"uppercase",color:"#94a3b8",marginBottom:3}}>{k}</div>
                    <div style={{fontWeight:700,fontSize:14}}>{v}</div>
                  </div>
                ))}
              </div>
              {selectedCar.description&&<div style={{marginBottom:16}}><div style={{fontSize:12,fontWeight:700,color:"#1e293b",marginBottom:6,textTransform:"uppercase",letterSpacing:.5}}>About This Vehicle</div><p style={{color:"#475569",lineHeight:1.75,fontSize:14}}>{selectedCar.description}</p></div>}
              {selectedCar.features?.length>0&&(
                <div style={{marginBottom:20}}>
                  <div style={{fontSize:12,fontWeight:700,color:"#1e293b",marginBottom:8,textTransform:"uppercase",letterSpacing:.5}}>Features</div>
                  <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{selectedCar.features.map((f,i)=><span key={i} style={{background:"#dbeafe",color:"#1d4ed8",fontSize:12,fontWeight:600,padding:"4px 12px",borderRadius:20}}>{f}</span>)}</div>
                </div>
              )}
              <div style={{background:"#eff6ff",borderRadius:12,padding:"16px 18px",display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10}}>
                <div><div style={{fontWeight:700,fontSize:14,color:"#1e3a5f",marginBottom:3}}>Interested in this vehicle?</div><div style={{fontSize:13,color:"#3b82f6"}}>Call or text us to set up a time.</div></div>
                <a href="tel:4238029499" style={{textDecoration:"none"}}><button className="btn-primary" style={{fontSize:14,padding:"11px 22px"}}>📞 423-802-9499</button></a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══ LOGIN ══ */}
      {mode==="login"&&(
        <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:"linear-gradient(135deg,#0f1f3d,#1e40af)",padding:16}}>
          <div className="login-card" style={{background:"#fff",borderRadius:18,padding:"44px 40px",width:380,boxShadow:"0 24px 80px rgba(0,0,0,.35)"}}>
            <div style={{textAlign:"center",marginBottom:28}}>
              <div style={{fontSize:38,marginBottom:10}}>🔐</div>
              <div style={{fontFamily:"'Oswald'",fontSize:22,fontWeight:700,letterSpacing:1,textTransform:"uppercase",marginBottom:4}}>Admin Login</div>
              <div style={{color:"#94a3b8",fontSize:13}}>A1 Wholesale</div>
            </div>
            <div style={{marginBottom:18}}>
              <label className="form-label">Password</label>
              <input className="form-inp" type="password" placeholder="Enter admin password" value={pwInput} onChange={e=>setPwInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleLogin()} style={{border:pwError?"1.5px solid #dc2626":undefined}}/>
              {pwError&&<div style={{color:"#dc2626",fontSize:13,marginTop:5,fontWeight:600}}>Incorrect password.</div>}
            </div>
            <button className="btn-primary" style={{width:"100%",fontSize:15,padding:14,marginBottom:12}} onClick={handleLogin}>Sign In</button>
            <button className="a-btn-sec" style={{width:"100%",fontSize:14,padding:11}} onClick={()=>setMode("public")}>← Back to Site</button>
          </div>
        </div>
      )}

      {/* ══ ADMIN PANEL ══ */}
      {mode==="admin"&&(
        <div style={{minHeight:"100vh",background:"#f1f5f9"}}>
          <div className="admin-nav" style={{background:"#fff",borderBottom:"1px solid #e2e8f0",padding:"0 22px",display:"flex",alignItems:"center",gap:8,height:60,position:"sticky",top:0,zIndex:50}}>
            <div className="admin-nav-logo" style={{display:"flex",alignItems:"center",gap:10,marginRight:12}}>
              <div style={{background:"#1e40af",borderRadius:8,width:32,height:32,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>🚘</div>
              <div style={{fontFamily:"'Oswald'",fontSize:16,fontWeight:700,letterSpacing:1,textTransform:"uppercase",color:"#1e293b"}}>A1 Wholesale <span style={{color:"#2563eb"}}>Admin</span></div>
            </div>
            <div className="admin-nav-tabs" style={{display:"flex",gap:4}}>
              <button className={`nav-tab ${adminView==="dashboard"?"act":""}`} onClick={()=>setAdminView("dashboard")}>Dashboard</button>
              <button className={`nav-tab ${adminView==="inventory"||adminView==="form"?"act":""}`} onClick={()=>setAdminView("inventory")}>Inventory</button>
            </div>
            <div style={{flex:1}}/>
            <div className="admin-nav-right" style={{display:"flex",gap:6,alignItems:"center"}}>
              <span style={{fontSize:11,color:"#64748b",display:"flex",alignItems:"center"}}><span className="db-pulse"/>Saved</span>
              <button className="a-btn-sec" style={{fontSize:13}} onClick={()=>setMode("public")}>← Site</button>
              <button className="a-btn-red" style={{fontSize:13}} onClick={()=>setMode("login")}>Logout</button>
            </div>
          </div>

          <div className="admin-content" style={{maxWidth:1280,margin:"0 auto",padding:"26px 18px"}}>

            {/* DASHBOARD */}
            {adminView==="dashboard"&&(
              <div>
                <div style={{marginBottom:22}}>
                  <div style={{fontFamily:"'Oswald'",fontSize:26,fontWeight:700,textTransform:"uppercase",letterSpacing:1,marginBottom:3}}>Business Dashboard</div>
                  <div style={{color:"#64748b",fontSize:13}}>Your live profit and inventory summary.</div>
                </div>
                <div className="stat-grid" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12,marginBottom:22}}>
                  {[
                    {label:"Total Profit",val:fmt$(totalProfit),sub:`${soldCars.length} sold`,color:"#16a34a",icon:"💰",bg:"#dcfce7"},
                    {label:"In Stock",val:available.length,sub:fmt$(stockValue)+" invested",color:"#2563eb",icon:"🚘",bg:"#dbeafe"},
                    {label:"Revenue",val:fmt$(totalRevenue),sub:"All time",color:"#d97706",icon:"📈",bg:"#fef9c3"},
                    {label:"Avg Profit",val:soldCars.length?fmt$(avgProfit):"—",sub:"Per sale",color:"#7c3aed",icon:"⚡",bg:"#ede9fe"},
                  ].map((s,i)=>(
                    <div key={i} className="stat-card" style={{borderTop:`4px solid ${s.color}`}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                        <div>
                          <div style={{fontSize:10,fontWeight:700,letterSpacing:1,textTransform:"uppercase",color:"#94a3b8",marginBottom:5}}>{s.label}</div>
                          <div style={{fontFamily:"'Oswald'",fontSize:26,fontWeight:700,color:s.color,lineHeight:1}}>{s.val}</div>
                          <div style={{fontSize:11,color:"#94a3b8",marginTop:4}}>{s.sub}</div>
                        </div>
                        <div style={{fontSize:20,background:s.bg,borderRadius:10,width:40,height:40,display:"flex",alignItems:"center",justifyContent:"center"}}>{s.icon}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="admin-card">
                  <div style={{padding:"14px 18px",borderBottom:"1px solid #f1f5f9",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div style={{fontWeight:700,fontSize:15}}>Profit by Vehicle</div>
                    <span style={{fontSize:12,color:"#94a3b8"}}>{soldCars.length} sold</span>
                  </div>
                  {soldCars.length===0
                    ?<div style={{padding:48,textAlign:"center",color:"#94a3b8"}}>No sold vehicles yet.</div>
                    :<div style={{overflowX:"auto"}}>
                      <table className="dash-profit-tbl" style={{width:"100%",borderCollapse:"collapse",minWidth:500}}>
                        <thead><tr style={{borderBottom:"1px solid #f1f5f9"}}>
                          {["Vehicle","Photo","Bought","Sold","Profit","Margin"].map(h=><th key={h} style={{padding:"10px 14px",textAlign:"left",fontSize:11,fontWeight:700,letterSpacing:1,textTransform:"uppercase",color:"#94a3b8"}}>{h}</th>)}
                        </tr></thead>
                        <tbody>
                          {soldCars.map(car=>{
                            const profit=car.soldFor-car.boughtFor;
                            const margin=((profit/car.boughtFor)*100).toFixed(1);
                            return (
                              <tr key={car.id} className="row-tr">
                                <td style={{padding:"12px 14px"}}><div style={{fontWeight:700,fontSize:14}}>{car.year} {car.make} {car.model}</div><div style={{fontSize:11,color:"#94a3b8"}}>{car.trim}</div></td>
                                <td style={{padding:"12px 14px"}}>{car.photos?.[0]?<img src={car.photos[0]} style={{width:54,height:40,objectFit:"cover",borderRadius:6}} alt=""/>:<span style={{fontSize:11,color:"#94a3b8"}}>—</span>}</td>
                                <td style={{padding:"12px 14px",color:"#64748b"}}>{fmt$(car.boughtFor)}</td>
                                <td style={{padding:"12px 14px",fontWeight:600}}>{fmt$(car.soldFor)}</td>
                                <td style={{padding:"12px 14px"}}><span style={{color:profitClr(profit),fontFamily:"'Oswald'",fontWeight:700,fontSize:17}}>{profit>=0?"+":""}{fmt$(profit)}</span></td>
                                <td style={{padding:"12px 14px",color:profitClr(profit),fontWeight:600}}>{profit>=0?"+":""}{margin}%</td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr style={{borderTop:"2px solid #e2e8f0",background:"#f8fafc"}}>
                            <td colSpan={2} style={{padding:"11px 14px",fontWeight:700,color:"#64748b",fontSize:12,textTransform:"uppercase"}}>Total</td>
                            <td style={{padding:"11px 14px",color:"#64748b",fontWeight:600}}>{fmt$(soldCars.reduce((s,c)=>s+c.boughtFor,0))}</td>
                            <td style={{padding:"11px 14px",fontWeight:600}}>{fmt$(totalRevenue)}</td>
                            <td style={{padding:"11px 14px"}}><span style={{color:profitClr(totalProfit),fontFamily:"'Oswald'",fontWeight:700,fontSize:18}}>{totalProfit>=0?"+":""}{fmt$(totalProfit)}</span></td>
                            <td style={{padding:"11px 14px",color:profitClr(totalProfit),fontWeight:600}}>{soldCars.length&&totalRevenue?((totalProfit/soldCars.reduce((s,c)=>s+c.boughtFor,0))*100).toFixed(1):0}%</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  }
                </div>
              </div>
            )}

            {/* INVENTORY */}
            {adminView==="inventory"&&(
              <div>
                <div className="inv-header" style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:18,flexWrap:"wrap",gap:12}}>
                  <div>
                    <div style={{fontFamily:"'Oswald'",fontSize:24,fontWeight:700,textTransform:"uppercase",letterSpacing:1,marginBottom:2}}>Inventory</div>
                    <div style={{color:"#64748b",fontSize:13}}>{inventory.length} total vehicles</div>
                  </div>
                  <button className="a-btn-primary" onClick={openAdd} style={{fontSize:14,padding:"11px 22px"}}>+ Add Vehicle</button>
                </div>
                <div className="filter-row" style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap",alignItems:"center"}}>
                  <input className="form-inp" placeholder="Search make, model, VIN..." value={searchQ} onChange={e=>setSearchQ(e.target.value)} style={{width:240,padding:"8px 14px"}}/>
                  <div className="filter-btns" style={{display:"flex",gap:6}}>
                    {["All","Available","Pending","Sold"].map(s=><button key={s} className={`filter-btn ${filterStatus===s?"act":""}`} onClick={()=>setFilterStatus(s)}>{s}</button>)}
                  </div>
                </div>
                {adminFiltered.length===0
                  ?<div className="admin-card" style={{padding:56,textAlign:"center",color:"#94a3b8"}}>No vehicles found.</div>
                  :isMobile
                    ?<div style={{display:"flex",flexDirection:"column",gap:10}}>
                        {adminFiltered.map(car=>{
                          const profit=car.soldFor!=null?car.soldFor-car.boughtFor:null;
                          return (
                            <div key={car.id} className="admin-card" style={{padding:14,display:"flex",gap:12,alignItems:"flex-start"}}>
                              {car.photos?.[0]?<img src={car.photos[0]} style={{width:76,height:58,objectFit:"cover",borderRadius:8,flexShrink:0}} alt=""/>:<CarPlaceholder style={{width:76,height:58,borderRadius:8,flexShrink:0}}/>}
                              <div style={{flex:1,minWidth:0}}>
                                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:3}}>
                                  <div style={{fontWeight:700,fontSize:15,lineHeight:1.2}}>{car.year} {car.make} {car.model}</div>
                                  <span className={`badge badge-${car.status.toLowerCase()}`} style={{marginLeft:6,flexShrink:0,fontSize:10}}>{car.status}</span>
                                </div>
                                <div style={{fontSize:12,color:"#94a3b8",marginBottom:5}}>{car.trim} · {fmtMi(car.miles)}</div>
                                <div style={{display:"flex",gap:10,fontSize:13,marginBottom:8,flexWrap:"wrap"}}>
                                  {car.askingPrice&&<span style={{color:"#1e3a5f",fontWeight:700}}>{fmt$(car.askingPrice)}</span>}
                                  <span style={{color:"#64748b"}}>Cost: {fmt$(car.boughtFor)}</span>
                                  {profit!=null&&<span style={{color:profitClr(profit),fontWeight:700}}>{profit>=0?"+":""}{fmt$(profit)}</span>}
                                </div>
                                <div style={{display:"flex",gap:8}}>
                                  <button className="a-btn-blue" style={{flex:1,textAlign:"center",padding:"8px 6px",fontSize:13}} onClick={()=>openEdit(car)}>✏️ Edit</button>
                                  <button className="a-btn-red" style={{flex:1,textAlign:"center",padding:"8px 6px",fontSize:13}} onClick={()=>setDeleteTarget(car)}>🗑 Delete</button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    :<div className="admin-card" style={{overflowX:"auto"}}>
                        <table style={{width:"100%",borderCollapse:"collapse",minWidth:900}}>
                          <thead><tr style={{borderBottom:"1px solid #f1f5f9"}}>
                            {["Photo","Vehicle","Miles","Status","Asking","Bought","Sold","Profit","Actions"].map(h=><th key={h} style={{padding:"11px 13px",textAlign:"left",fontSize:11,fontWeight:700,letterSpacing:1,textTransform:"uppercase",color:"#94a3b8",whiteSpace:"nowrap"}}>{h}</th>)}
                          </tr></thead>
                          <tbody>
                            {adminFiltered.map(car=>{
                              const profit=car.soldFor!=null?car.soldFor-car.boughtFor:null;
                              return (
                                <tr key={car.id} className="row-tr">
                                  <td style={{padding:"11px 13px"}}>{car.photos?.[0]?<img src={car.photos[0]} style={{width:66,height:48,objectFit:"cover",borderRadius:7}} alt=""/>:<CarPlaceholder style={{width:66,height:48,borderRadius:7}}/>}</td>
                                  <td style={{padding:"11px 13px"}}><div style={{fontWeight:700,whiteSpace:"nowrap"}}>{car.year} {car.make} {car.model}</div><div style={{fontSize:11,color:"#94a3b8"}}>{car.trim}</div></td>
                                  <td style={{padding:"11px 13px",color:"#64748b",whiteSpace:"nowrap"}}>{fmtMi(car.miles)}</td>
                                  <td style={{padding:"11px 13px"}}><span className={`badge badge-${car.status.toLowerCase()}`}>{car.status}</span></td>
                                  <td style={{padding:"11px 13px",whiteSpace:"nowrap",fontWeight:600,color:"#1e3a5f"}}>{fmt$(car.askingPrice)}</td>
                                  <td style={{padding:"11px 13px",color:"#64748b",whiteSpace:"nowrap"}}>{fmt$(car.boughtFor)}</td>
                                  <td style={{padding:"11px 13px",whiteSpace:"nowrap"}}>{fmt$(car.soldFor)}</td>
                                  <td style={{padding:"11px 13px",whiteSpace:"nowrap"}}>{profit!=null?<span style={{color:profitClr(profit),fontFamily:"'Oswald'",fontWeight:700,fontSize:15}}>{profit>=0?"+":""}{fmt$(profit)}</span>:<span style={{color:"#d1d5db"}}>—</span>}</td>
                                  <td style={{padding:"11px 13px"}}><div style={{display:"flex",gap:6}}><button className="a-btn-blue" onClick={()=>openEdit(car)}>Edit</button><button className="a-btn-red" onClick={()=>setDeleteTarget(car)}>Delete</button></div></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                }
              </div>
            )}

            {/* FORM */}
            {adminView==="form"&&(
              <div>
                <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:22}}>
                  <button className="a-btn-sec" onClick={()=>setAdminView("inventory")}>← Back</button>
                  <div style={{fontFamily:"'Oswald'",fontSize:20,fontWeight:700,textTransform:"uppercase",letterSpacing:1}}>{formMode==="add"?"Add New Vehicle":`Edit: ${form.year} ${form.make} ${form.model}`}</div>
                </div>
                <div className="form-2col" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:18,maxWidth:920}}>
                  <div style={{display:"flex",flexDirection:"column",gap:15}}>
                    <div className="admin-card" style={{padding:18}}>
                      <div style={{fontWeight:700,fontSize:12,textTransform:"uppercase",letterSpacing:1,color:"#2563eb",marginBottom:15}}>Vehicle Info</div>
                      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:11}}>
                        <div><label className="form-label">Year *</label><input className="form-inp" type="number" value={form.year} onChange={e=>setForm(f=>({...f,year:e.target.value}))} min={1980} max={2030}/></div>
                        <div><label className="form-label">Make *</label><select className="form-inp" value={form.make} onChange={e=>setForm(f=>({...f,make:e.target.value}))}>{MAKES.map(m=><option key={m}>{m}</option>)}</select></div>
                        <div><label className="form-label">Model *</label><input className="form-inp" placeholder="e.g. F-150" value={form.model} onChange={e=>setForm(f=>({...f,model:e.target.value}))}/></div>
                        <div><label className="form-label">Trim</label><input className="form-inp" placeholder="e.g. XLT" value={form.trim} onChange={e=>setForm(f=>({...f,trim:e.target.value}))}/></div>
                        <div><label className="form-label">Mileage</label><input className="form-inp" type="number" placeholder="45000" value={form.miles} onChange={e=>setForm(f=>({...f,miles:e.target.value}))}/></div>
                        <div><label className="form-label">Color</label><input className="form-inp" placeholder="e.g. White" value={form.color} onChange={e=>setForm(f=>({...f,color:e.target.value}))}/></div>
                        <div style={{gridColumn:"1/-1"}}><label className="form-label">VIN</label><input className="form-inp" placeholder="17-digit VIN" value={form.vin} onChange={e=>setForm(f=>({...f,vin:e.target.value}))}/></div>
                        <div><label className="form-label">Condition</label><select className="form-inp" value={form.condition} onChange={e=>setForm(f=>({...f,condition:e.target.value}))}>{CONDITIONS.map(c=><option key={c}>{c}</option>)}</select></div>
                        <div><label className="form-label">Status</label><select className="form-inp" value={form.status} onChange={e=>setForm(f=>({...f,status:e.target.value}))}>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></div>
                      </div>
                    </div>
                    <div className="admin-card" style={{padding:18}}>
                      <div style={{fontWeight:700,fontSize:12,textTransform:"uppercase",letterSpacing:1,color:"#2563eb",marginBottom:15}}>Public Description</div>
                      <div style={{marginBottom:11}}><label className="form-label">Description (shown to buyers)</label><textarea className="form-inp" rows={4} placeholder="Condition, history, standout features..." value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} style={{resize:"vertical"}}/></div>
                      <div><label className="form-label">Features (comma-separated)</label><input className="form-inp" placeholder="Backup Camera, Bluetooth..." value={form.features} onChange={e=>setForm(f=>({...f,features:e.target.value}))}/></div>
                    </div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:15}}>
                    <div className="admin-card" style={{padding:18}}>
                      <div style={{fontWeight:700,fontSize:12,textTransform:"uppercase",letterSpacing:1,color:"#2563eb",marginBottom:15}}>Photos</div>
                      <div className="upload-zone" onClick={()=>editFileRef.current.click()}>
                        <div style={{fontSize:28,marginBottom:6}}>📷</div>
                        <div style={{fontWeight:600,color:"#475569",marginBottom:3,fontSize:14}}>Tap to upload photos</div>
                        <div style={{fontSize:12,color:"#94a3b8"}}>JPG, PNG · Multiple allowed</div>
                        <input ref={editFileRef} type="file" accept="image/*" multiple style={{display:"none"}} onChange={e=>handlePhotos(e.target.files)}/>
                      </div>
                      {form.photos?.length>0&&(
                        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}>
                          {form.photos.map((p,i)=>(
                            <div key={i} style={{position:"relative"}}>
                              <img src={p} style={{width:80,height:60,objectFit:"cover",borderRadius:8,border:"2px solid #e2e8f0"}} alt=""/>
                              <button onClick={()=>removePhoto(i)} style={{position:"absolute",top:-6,right:-6,background:"#dc2626",border:"none",color:"#fff",borderRadius:"50%",width:20,height:20,fontSize:12,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:700}}>×</button>
                              {i===0&&<div style={{position:"absolute",bottom:2,left:2,background:"rgba(37,99,235,.85)",color:"#fff",fontSize:9,fontWeight:700,padding:"1px 5px",borderRadius:4}}>MAIN</div>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="admin-card" style={{padding:18}}>
                      <div style={{fontWeight:700,fontSize:12,textTransform:"uppercase",letterSpacing:1,color:"#2563eb",marginBottom:15}}>Pricing — Private, not shown publicly</div>
                      <div style={{display:"flex",flexDirection:"column",gap:11}}>
                        {[["Asking Price (shown on site)","askingPrice","0"],["What You Paid *","boughtFor","0"],["Sold For (fill when sold)","soldFor","Leave blank if unsold"]].map(([lbl,key,ph])=>(
                          <div key={key}>
                            <label className="form-label">{lbl}</label>
                            <div style={{position:"relative"}}><span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",color:"#94a3b8"}}>$</span><input className="form-inp" type="number" placeholder={ph} value={form[key]} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))} style={{paddingLeft:28}}/></div>
                          </div>
                        ))}
                      </div>
                      {form.boughtFor&&(
                        <div style={{marginTop:14,background:"#f8fafc",border:"1px solid #e2e8f0",borderRadius:10,padding:13}}>
                          <div style={{fontSize:10,fontWeight:700,letterSpacing:1,textTransform:"uppercase",color:"#94a3b8",marginBottom:9}}>Live Profit Preview</div>
                          {(()=>{
                            const bought=Number(form.boughtFor)||0;
                            const sold=Number(form.soldFor)||0;
                            const profit=form.soldFor!==""?sold-bought:null;
                            const margin=profit!=null&&bought?((profit/bought)*100).toFixed(1):null;
                            return (
                              <div>
                                <div style={{display:"flex",justifyContent:"space-between",fontSize:13,color:"#64748b",marginBottom:4}}><span>Cost:</span><span style={{fontWeight:600,color:"#1e293b"}}>{fmt$(bought)}</span></div>
                                <div style={{display:"flex",justifyContent:"space-between",fontSize:13,color:"#64748b",marginBottom:10}}><span>Sale:</span><span style={{fontWeight:600,color:"#1e293b"}}>{form.soldFor!==""?fmt$(sold):"Not sold yet"}</span></div>
                                {profit!=null&&<div style={{borderTop:"1px solid #e2e8f0",paddingTop:10,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                                  <span style={{fontWeight:700,fontSize:14}}>Profit:</span>
                                  <div style={{textAlign:"right"}}>
                                    <div style={{color:profitClr(profit),fontFamily:"'Oswald'",fontWeight:700,fontSize:24}}>{profit>=0?"+":""}{fmt$(profit)}</div>
                                    {margin&&<div style={{fontSize:11,color:profitClr(profit)}}>{profit>=0?"+":""}{margin}% margin</div>}
                                  </div>
                                </div>}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                    <button className="a-btn-primary" style={{width:"100%",fontSize:15,padding:14,borderRadius:10}} onClick={saveForm}>
                      {formMode==="add"?"💾 Save to Database":"✅ Update Vehicle"}
                    </button>
                    <button className="a-btn-sec" style={{width:"100%",padding:12,textAlign:"center"}} onClick={()=>setAdminView("inventory")}>Cancel</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DELETE CONFIRM */}
      {deleteTarget&&(
        <div className="modal-bg" onClick={()=>setDeleteTarget(null)}>
          <div style={{background:"#fff",borderRadius:16,padding:"30px 26px",maxWidth:360,width:"92%",boxShadow:"0 20px 60px rgba(0,0,0,.25)"}} onClick={e=>e.stopPropagation()}>
            <div style={{textAlign:"center",fontSize:42,marginBottom:12}}>⚠️</div>
            <h3 style={{fontFamily:"'Oswald'",fontSize:22,fontWeight:700,textAlign:"center",marginBottom:8,textTransform:"uppercase"}}>Remove Vehicle?</h3>
            <p style={{color:"#64748b",textAlign:"center",marginBottom:22,fontSize:14}}>Permanently remove <strong style={{color:"#1e293b"}}>{deleteTarget.year} {deleteTarget.make} {deleteTarget.model}</strong>?</p>
            <div style={{display:"flex",gap:10}}>
              <button className="a-btn-sec" style={{flex:1,padding:12}} onClick={()=>setDeleteTarget(null)}>Cancel</button>
              <button className="a-btn-red" style={{flex:1,fontSize:14,padding:12}} onClick={confirmDelete}>Yes, Remove</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
