"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, ArrowLeft, ArrowUpRight, Check, CircleAlert, ImagePlus, LoaderCircle, Plus, ReceiptText, Search, Trash2, Wallet } from "lucide-react";
import styles from "@/components/finance-workspace.module.css";
import { FINANCE_CATEGORIES, parseQuickTransaction } from "@/lib/finance.mjs";

type TxType = "expense" | "income" | "transfer" | "allocation";
type Category = { id: string; slug: string; name: string };
type Transaction = { id: string; type: TxType; amount: number | string; category_id: string | null; category?: Category | null; merchant: string; note: string; transaction_date: string; source: string; image_path?: string | null; created_at: string };
type Duplicate = Pick<Transaction, "id" | "amount" | "merchant" | "transaction_date" | "type">;
type Draft = { amount: number | null; type: TxType | null; categoryId: string | null; categoryName?: string; merchant: string; note: string; transactionDate: string; source: "quick" | "receipt"; imagePath?: string; uncertainFields?: string[] };
type WeeklySummary = { weekStart: string; weekEnd: string; spent: number; limit: number | null; remaining: number | null; exceeded: boolean; byCategory: Record<string, number> };

const money = (value: number | string | null | undefined) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value || 0));
const todayWib = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const dateText = (date: string) => date ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T12:00:00+07:00`)) : "Tanggal belum dipastikan";
const typeLabels: Record<TxType, string> = { expense: "Pengeluaran", income: "Pemasukan", transfer: "Transfer", allocation: "Alokasi tabungan" };

function FinanceNav({ active }: { active: "home" | "history" | "monthly" | "settings" }) {
  return <nav className={styles.subnav} aria-label="Menu keuangan">
    <Link prefetch={false} className={active === "home" ? styles.subnavActive : ""} href="/finance">Ringkasan</Link>
    <Link prefetch={false} className={active === "history" ? styles.subnavActive : ""} href="/finance/history">Riwayat</Link>
    <Link prefetch={false} className={active === "monthly" ? styles.subnavActive : ""} href="/finance/monthly">Laporan</Link>
    <Link prefetch={false} className={active === "settings" ? styles.subnavActive : ""} href="/finance/settings">Pengaturan</Link>
  </nav>;
}

function CategorySelect({ categories, type, value, onChange }: { categories: Category[]; type: TxType | null; value: string; onChange: (id: string) => void }) {
  const options = type ? categories.filter((category) => type === "allocation" ? category.slug.startsWith("tabungan-") : !category.slug.startsWith("tabungan-")) : [];
  return <label className={styles.field}>Kategori
    <select value={value} onChange={(event) => onChange(event.target.value)} required>
      <option value="">{!type ? "Pilih tipe dulu" : options.length ? "Pilih kategori" : "Kategori sesuai tipe belum tersedia"}</option>
      {options.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select>
  </label>;
}

export function FinanceDashboard() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [quickText, setQuickText] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [pendingReceiptPath, setPendingReceiptPath] = useState("");
  const [receiptPreview, setReceiptPreview] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);
  const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadDashboard() {
    const dashboardResponse = await fetch("/api/finance/dashboard");
    const dashboardData = await dashboardResponse.json();
    if (!dashboardResponse.ok) throw new Error(dashboardData.error);
    setCategories(dashboardData.categories);
    setSummary(dashboardData.summary);
    setRecent(dashboardData.transactions);
  }

  useEffect(() => { void loadDashboard().catch((cause) => setError(cause instanceof Error ? cause.message : "Ringkasan keuangan gagal dimuat.")).finally(() => setLoading(false)); }, []);
  useEffect(() => () => { if (receiptPreview) URL.revokeObjectURL(receiptPreview); }, [receiptPreview]);

  function editDraft(field: keyof Draft, value: string | number | null) {
    setDraft((current) => current ? { ...current, [field]: value } : current);
  }

  function setNewDraft(value: Draft, matches: Duplicate[] = []) {
    setDraft(value);
    setDuplicates(matches);
    setDuplicateAcknowledged(false);
    setError("");
    setMessage("");
  }

  async function reviewQuick(event: React.FormEvent) {
    event.preventDefault();
    if (!quickText.trim()) return;
    const text = quickText.trim();
    const parsed = parseQuickTransaction(text);
    if ("error" in parsed) { setError(parsed.error || "Nominal belum terbaca."); return; }
    const category = categories.find((item) => item.slug === parsed.categorySlug)
      ?? categories.find((item) => item.slug === "lainnya");
    if (!category) { setError("Kategori belum termuat. Muat ulang halaman lalu coba lagi."); return; }
    setNewDraft({
      ...parsed,
      type: parsed.type as TxType,
      categoryId: category.id,
      categoryName: category.name,
      source: "quick",
      uncertainFields: parsed.uncertainFields,
    });
    // Show the editable confirmation immediately. The server repeats validation
    // and duplicate checks before a confirmed transaction is written.
    void fetch("/api/finance/quick/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (result.draft?.categoryId) setDraft((current) => current?.note === text ? { ...current, categoryId: result.draft.categoryId, categoryName: result.draft.categoryName } : current);
        setDuplicates(result.duplicates ?? []);
      })
      .catch(() => { /* Save repeats the duplicate check on the server. */ });
  }

  async function analyzeReceipt() {
    if (!receiptFile) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };
      const extension = extensions[receiptFile.type];
      if (!extension) throw new Error("Pilih gambar JPEG, PNG, WebP, HEIC, atau HEIF.");
      let path = pendingReceiptPath;
      if (!path) {
        const signedResponse = await fetch("/api/finance/receipt/upload-url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mimeType: receiptFile.type, extension, size: receiptFile.size }) });
        const signed = await signedResponse.json();
        if (!signedResponse.ok) throw new Error(signed.error);
        const { createBrowserClient } = await import("@supabase/ssr");
        const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
        const { error: uploadError } = await supabase.storage.from("finance-receipts").uploadToSignedUrl(signed.path, signed.token, receiptFile, { contentType: receiptFile.type });
        if (uploadError) throw uploadError;
        path = signed.path;
        setPendingReceiptPath(path);
      }
      const analyzeResponse = await fetch("/api/finance/receipt/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path }) });
      const result = await analyzeResponse.json();
      if (!analyzeResponse.ok) throw new Error(result.error);
      setNewDraft(result.draft, result.duplicates);
      setDraft((current) => current ? { ...current, imagePath: path } : current);
      setReceiptPreview(URL.createObjectURL(receiptFile));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Struk gagal diproses."); }
    finally { setBusy(false); }
  }

  async function discardDraft() {
    const imagePath = draft?.imagePath || pendingReceiptPath;
    if (imagePath) {
      setBusy(true);
      try {
        const response = await fetch("/api/finance/receipt/discard", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: imagePath }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Gambar struk sementara belum terhapus."); setBusy(false); return; }
      finally { setBusy(false); }
    }
    setDraft(null); setDuplicates([]); setReceiptFile(null); setPendingReceiptPath(""); setQuickText(""); setReceiptPreview(""); setDuplicateAcknowledged(false);
  }

  async function saveDraft(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || !draft.amount || !draft.type || !draft.categoryId || !draft.transactionDate) { setError("Lengkapi nominal, tipe, kategori, dan tanggal sebelum menyimpan."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/finance/transactions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirmed: true, amount: Number(draft.amount), type: draft.type, categoryId: draft.categoryId, merchant: draft.merchant, note: draft.note, transactionDate: draft.transactionDate, source: draft.source, imagePath: draft.imagePath, duplicateAcknowledged }) });
      const result = await response.json();
      if (response.status === 409 && Array.isArray(result.duplicates)) { setDuplicates(result.duplicates); setDuplicateAcknowledged(false); setError(result.error); return; }
      if (!response.ok) throw new Error(result.error);
      setDraft(null); setDuplicates([]); setReceiptFile(null); setPendingReceiptPath(""); setQuickText(""); setReceiptPreview(""); setDuplicateAcknowledged(false);
      await loadDashboard();
      setMessage(result.imageWarning || "Transaksi sudah disimpan.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Transaksi gagal disimpan."); }
    finally { setBusy(false); }
  }

  const categoryOptions = useMemo(() => categories, [categories]);
  const uncertaintyLabels: Record<string, string> = { amount: "nominal", merchant: "tempat/penerima", transaction_date: "tanggal", type: "tipe", category: "kategori" };

  return <div className={styles.financePage}>
    <header className="page-header">
      <div><p className="eyebrow">KEUANGAN PRIBADI · WIB</p><h1>Uangmu, terlihat jelas.</h1><p className="muted">Catat dulu, periksa, lalu simpan.</p></div>
      <div className={styles.headerLinks}><Link className="outline-link" href="/finance/monthly">Laporan bulanan <ArrowUpRight size={15}/></Link></div>
    </header>
    <FinanceNav active="home"/>
    {error && <div className="notice error-notice" role="alert">{error}</div>}
    {message && <div className="status-message" role="status">{message}</div>}
    <div className={styles.financeGrid}>
      <section className={`${styles.budgetHero} ${styles.span7}`}>
        <div className={styles.heroTop}><span className={styles.heroIcon}><Wallet size={19}/></span><span className={styles.heroEyebrow}>PENGELUARAN MINGGU INI</span><span className={styles.weekRange}>{summary ? `${dateText(summary.weekStart)} — ${dateText(summary.weekEnd)}` : "Minggu ini"}</span></div>
        {loading ? <p className={styles.heroAmount}>Memuat…</p> : <p className={styles.heroAmount}>{money(summary?.spent)}</p>}
        {!summary ? null : summary.limit === null ? <p className={styles.heroSub}>Atur batas mingguan di <Link href="/finance/settings">Pengaturan keuangan</Link>.</p> : <><div className={styles.budgetTrack}><span style={{ width: `${Math.min(100, summary.limit > 0 ? (summary.spent / summary.limit) * 100 : summary.spent > 0 ? 100 : 0)}%` }}/></div><div className={styles.budgetFooter}><span>Batas {money(summary.limit)}</span><strong className={summary.exceeded ? styles.overBudget : ""}>{summary.remaining! < 0 ? `Melebihi ${money(Math.abs(summary.remaining!))}` : `Sisa ${money(summary.remaining)}`}</strong></div></>}
      </section>
      <section className={`${styles.allocationTile} ${styles.span5}`}><span className={styles.heroEyebrow}>PENGELUARAN ≠ ALOKASI</span><strong>Tabungan tidak mengurangi batas belanja.</strong><p>Setoran tabungan dicatat sebagai alokasi terpisah, bukan pengeluaran.</p><Link href="/finance/monthly">Lihat laporan <ArrowUpRight size={14}/></Link></section>

      <section className={`${styles.capturePanel} ${styles.span7}`}>
        <div className={styles.sectionTitle}><span className={styles.captureIcon}><Plus size={17}/></span><div><h2>Catat cepat</h2><p>Satu baris, misalnya “bakso 15rb”.</p></div></div>
        <form className={styles.quickForm} onSubmit={reviewQuick}>
          <label className={styles.srOnly} htmlFor="quick-transaction">Teks transaksi dan nominal</label>
          <input id="quick-transaction" value={quickText} onChange={(event)=>setQuickText(event.target.value)} placeholder="bakso 15rb · kopi 12k · parkir 2000" autoComplete="off"/>
          <button type="submit" className="primary-button" disabled={busy||!quickText.trim()}>{busy?<LoaderCircle size={16} className="spin"/>:"Tinjau"}</button>
        </form>
        <div className={styles.receiptUpload}><span><ImagePlus size={16}/>Atau unggah screenshot / foto struk</span><input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={async(event)=>{const file=event.target.files?.[0]??null;if(pendingReceiptPath){try{await fetch("/api/finance/receipt/discard",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({path:pendingReceiptPath})})}catch{}setPendingReceiptPath("")}setDraft(null);setDuplicates([]);setReceiptPreview("");setReceiptFile(file);setError("");}}/><button type="button" className="outline-link" onClick={analyzeReceipt} disabled={!receiptFile||busy}>{busy?<LoaderCircle size={15} className="spin"/>:<ReceiptText size={15}/>}Baca dengan AI</button><small>Foto disimpan privat sementara. Tidak ada transaksi disimpan sebelum kamu menyetujui kartu.</small></div>
      </section>

      <section className={`${styles.categoryTile} ${styles.span5}`}>
        <div className={styles.sectionTitle}><div><h2>Rincian kategori</h2><p>Pengeluaran minggu ini</p></div><Link href="/finance/history" aria-label="Lihat riwayat"><ArrowUpRight size={16}/></Link></div>
        {summary && Object.keys(summary.byCategory).length ? <div className={styles.categoryTotals}>{Object.entries(summary.byCategory).sort((a,b)=>b[1]-a[1]).map(([name,value])=><div className={styles.categoryTotal} key={name}><span>{name}</span><strong>{money(value)}</strong></div>)}</div> : <p className={styles.muted}>Belum ada pengeluaran minggu ini.</p>}
      </section>

      {draft && <section className={`${styles.confirmation} ${styles.span12}`}>
        <div className={styles.confirmTitle}><div><span className={styles.aiBadge}>{draft.source === "receipt" ? <ReceiptText size={14}/> : <Check size={14}/>}KONFIRMASI</span><h2>Periksa sebelum disimpan</h2></div><button type="button" className={styles.closeButton} onClick={discardDraft} disabled={busy}>Tolak</button></div>
        {draft.uncertainFields?.length ? <div className={styles.uncertainty}><CircleAlert size={16}/><span>Periksa bagian ini: {draft.uncertainFields.map((field)=>uncertaintyLabels[field]||field).join(", ")}.</span></div> : null}
        <form onSubmit={saveDraft}>
          <div className={draft.source === "receipt" ? styles.receiptConfirmGrid : styles.quickConfirmGrid}>
            {draft.source === "receipt" ? <div className={styles.imageColumn}><span>GAMBAR ASLI</span>{receiptPreview&&<img src={receiptPreview} alt="Screenshot atau foto struk asli"/>}<small>AI hanya membaca nominal, tempat, tanggal, dan tipe. Nomor rekening, kartu, dan saldo tidak disimpan.</small></div> : <div className={styles.originalText}><span>TEKS ASLI</span><p>{quickText}</p></div>}
            <div className={styles.draftFields}>
              <div className={styles.fieldGrid}>
                <label className={styles.field}>Nominal (rupiah)<input type="number" min="1" step="1" value={draft.amount ?? ""} onChange={(event)=>editDraft("amount",event.target.value?Number(event.target.value):null)} placeholder="Mis. 15000" required/></label>
                <label className={styles.field}>Tipe<select value={draft.type||""} onChange={(event)=>{const type=(event.target.value||null) as TxType|null;setDraft((current)=>{if(!current)return current;const nextCategory=categories.find((item)=>type==="allocation"?item.slug==="tabungan-jangka-pendek":item.slug==="lainnya");return{...current,type,categoryId:nextCategory?.id??""}})}} required><option value="">Pilih tipe</option><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option><option value="transfer">Transfer (dipisah)</option><option value="allocation">Alokasi tabungan</option></select></label>
                <CategorySelect categories={categoryOptions} type={draft.type} value={draft.categoryId||""} onChange={(id)=>editDraft("categoryId",id)}/>
                <label className={styles.field}>Tanggal<input type="date" value={draft.transactionDate} onChange={(event)=>editDraft("transactionDate",event.target.value)} required/></label>
                <label className={styles.field}>Tempat / penerima<input value={draft.merchant} onChange={(event)=>editDraft("merchant",event.target.value)} placeholder="Nama tempat atau penerima"/></label>
                <label className={`${styles.field} ${styles.fieldWide}`}>Catatan<input value={draft.note} onChange={(event)=>editDraft("note",event.target.value)} placeholder="Opsional"/></label>
              </div>
            </div>
          </div>
          {duplicates.length>0&&<div className={styles.duplicateBox}><strong><CircleAlert size={15}/>Transaksi mirip ditemukan</strong><ul>{duplicates.map((item)=><li key={item.id}>{money(item.amount)} · {dateText(item.transaction_date)} · {item.merchant}</li>)}</ul><label><input type="checkbox" checked={duplicateAcknowledged} onChange={(event)=>setDuplicateAcknowledged(event.target.checked)}/>Saya sudah periksa; ini transaksi berbeda dan tetap ingin menyimpan.</label></div>}
          <div className={styles.confirmActions}><span>Transaksi baru masuk setelah kamu menekan tombol simpan.</span><button type="submit" className="primary-button" disabled={busy||!draft.amount||!draft.type||!draft.categoryId||!draft.transactionDate||(duplicates.length>0&&!duplicateAcknowledged)}>{busy?<LoaderCircle size={15} className="spin"/>:<Check size={15}/>}Setujui dan simpan</button></div>
        </form>
      </section>}

      <section className={`${styles.recentPanel} ${styles.span12}`}><div className={styles.sectionTitle}><div><h2>Transaksi minggu ini</h2><p>Transfer dan alokasi dipisahkan dari batas pengeluaran.</p></div><Link className="outline-link" href="/finance/history">Semua riwayat <ArrowUpRight size={14}/></Link></div>{recent.length?<TransactionRows transactions={recent}/>:<p className={styles.muted}>{loading?"Memuat transaksi…":"Belum ada transaksi minggu ini."}</p>}</section>
    </div>
  </div>;
}

function TransactionRows({ transactions }: { transactions: Transaction[] }) {
  return <div className={styles.transactionList}>{transactions.map((item)=><div className={styles.transactionRow} key={item.id}><div className={styles.transactionMarker} data-type={item.type}/><div className={styles.transactionMain}><strong>{item.merchant||item.note||item.category?.name||"Transaksi"}</strong><span>{dateText(item.transaction_date)} · {item.category?.name||"Lainnya"} · {typeLabels[item.type]}</span></div><strong className={`${styles.transactionAmount} ${item.type === "income" ? styles.incomeAmount : ""}`}>{item.type === "income" ? "+" : item.type === "expense" ? "−" : ""}{money(item.amount)}</strong></div>)}</div>;
}

export function FinanceHistory() {
  const [transactions,setTransactions]=useState<Transaction[]>([]);const[categories,setCategories]=useState<Category[]>([]);const[query,setQuery]=useState("");const[loading,setLoading]=useState(true);const[error,setError]=useState("");const[message,setMessage]=useState("");const[edit,setEdit]=useState<Transaction|null>(null);const[duplicates,setDuplicates]=useState<Duplicate[]>([]);const[duplicateAcknowledged,setDuplicateAcknowledged]=useState(false);const[busy,setBusy]=useState(false);
  async function load(){const[tr,cr]=await Promise.all([fetch(`/api/finance/transactions${query.trim()?`?q=${encodeURIComponent(query.trim())}`:""}`),fetch("/api/finance/categories")]);const[td,cd]=await Promise.all([tr.json(),cr.json()]);if(!tr.ok)throw new Error(td.error);if(!cr.ok)throw new Error(cd.error);setTransactions(td.transactions);setCategories(cd.categories)}
  useEffect(()=>{const timer=setTimeout(()=>{void load().catch(cause=>setError(cause.message)).finally(()=>setLoading(false))},180);return()=>clearTimeout(timer)},[query]);
  async function save(event:React.FormEvent){event.preventDefault();if(!edit)return;setBusy(true);setError("");try{const response=await fetch(`/api/finance/transactions/${edit.id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({type:edit.type,amount:Number(edit.amount),categoryId:edit.category_id,merchant:edit.merchant,note:edit.note,transactionDate:edit.transaction_date,duplicateAcknowledged})});const result=await response.json();if(response.status===409){setDuplicates(result.duplicates||[]);setDuplicateAcknowledged(false);setError(result.error);return}if(!response.ok)throw new Error(result.error);setEdit(null);setDuplicates([]);setMessage("Perubahan tersimpan.");await load()}catch(cause){setError(cause instanceof Error?cause.message:"Transaksi gagal diperbarui.")}finally{setBusy(false)}}
  async function remove(item:Transaction){if(!window.confirm(`Hapus transaksi ${money(item.amount)} — ${item.merchant||item.category?.name}?`))return;setBusy(true);setError("");try{const response=await fetch(`/api/finance/transactions/${item.id}`,{method:"DELETE"});const result=await response.json();if(!response.ok)throw new Error(result.error);setMessage(result.imageWarning||"Transaksi dihapus.");await load()}catch(cause){setError(cause instanceof Error?cause.message:"Transaksi gagal dihapus.")}finally{setBusy(false)}}
  return <div className={styles.financePage}><header className="page-header"><div><p className="eyebrow">KEUANGAN · RIWAYAT</p><h1>Semua transaksi.</h1><p className="muted">Cari, koreksi, atau hapus catatan keuangan.</p></div><Link className="outline-link" href="/finance"><ArrowLeft size={14}/>Ringkasan</Link></header><FinanceNav active="history"/>{error&&<div className="notice error-notice" role="alert">{error}</div>}{message&&<div className="status-message" role="status">{message}</div>}<section className={styles.historyPanel}><label className={styles.searchBox}><Search size={17}/><input value={query} onChange={event=>{setLoading(true);setQuery(event.target.value);setError("")}} placeholder="Cari tempat, catatan, nominal…"/></label>{edit&&<form className={styles.editForm} onSubmit={save}><div className={styles.sectionTitle}><div><h2>Edit transaksi</h2><p>{dateText(edit.transaction_date)}</p></div><button type="button" className={styles.closeButton} onClick={()=>{setEdit(null);setDuplicates([])}}>Batal</button></div><div className={styles.fieldGrid}><label className={styles.field}>Nominal (rupiah)<input type="number" min="1" step="1" value={edit.amount} onChange={event=>setEdit({...edit,amount:Number(event.target.value)})}/></label><label className={styles.field}>Tanggal<input type="date" value={edit.transaction_date} onChange={event=>setEdit({...edit,transaction_date:event.target.value})}/></label><label className={styles.field}>Tipe<select value={edit.type} onChange={event=>setEdit({...edit,type:event.target.value as TxType})}><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option><option value="transfer">Transfer</option><option value="allocation">Alokasi tabungan</option></select></label><CategorySelect categories={categories} type={edit.type} value={edit.category_id||""} onChange={id=>setEdit({...edit,category_id:id})}/><label className={styles.field}>Tempat / penerima<input value={edit.merchant} onChange={event=>setEdit({...edit,merchant:event.target.value})}/></label><label className={`${styles.field} ${styles.fieldWide}`}>Catatan<input value={edit.note} onChange={event=>setEdit({...edit,note:event.target.value})}/></label></div>{duplicates.length>0&&<div className={styles.duplicateBox}><p>Transaksi mirip terdeteksi.</p><label><input type="checkbox" checked={duplicateAcknowledged} onChange={event=>setDuplicateAcknowledged(event.target.checked)}/>Saya sudah memeriksa duplikat.</label></div>}<button className="primary-button" type="submit" disabled={busy||(duplicates.length>0&&!duplicateAcknowledged)}>{busy?<LoaderCircle size={15} className="spin"/>:<Check size={15}/>}Simpan perubahan</button></form>}{loading?<p className={styles.muted}>Memuat transaksi…</p>:transactions.length?<div className={styles.transactionList}>{transactions.map(item=><div className={styles.transactionRow} key={item.id}><div className={styles.transactionMarker} data-type={item.type}/><div className={styles.transactionMain}><strong>{item.merchant||item.note||item.category?.name||"Transaksi"}</strong><span>{dateText(item.transaction_date)} · {item.category?.name||"Lainnya"} · {typeLabels[item.type]}{item.note&&item.merchant?` · ${item.note}`:""}</span></div><strong className={styles.transactionAmount}>{money(item.amount)}</strong><button type="button" className={styles.iconAction} aria-label={`Edit ${item.merchant||"transaksi"}`} onClick={()=>{setEdit({...item,amount:Number(item.amount)});setDuplicates([]);setDuplicateAcknowledged(false)}}>Edit</button><button type="button" className={styles.iconActionDanger} aria-label={`Hapus ${item.merchant||"transaksi"}`} disabled={busy} onClick={()=>remove(item)}><Trash2 size={15}/></button></div>)}</div>:<div className={styles.emptyState}><Wallet size={22}/><strong>Tidak ada transaksi yang cocok.</strong><Link href="/finance">Catat transaksi</Link></div>}</section></div>;
}

export function FinanceMonthlyReport() {
  const [month,setMonth]=useState(todayWib().slice(0,7));const[report,setReport]=useState<any>(null);const[loading,setLoading]=useState(true);const[error,setError]=useState("");
  useEffect(()=>{let cancelled=false;setLoading(true);void fetch(`/api/finance/reports/monthly?month=${month}`).then(async response=>{const result=await response.json();if(!response.ok)throw new Error(result.error);if(!cancelled)setReport(result.report)}).catch(cause=>{if(!cancelled)setError(cause.message)}).finally(()=>{if(!cancelled)setLoading(false)});return()=>{cancelled=true}},[month]);
  return <div className={styles.financePage}><header className="page-header"><div><p className="eyebrow">KEUANGAN · LAPORAN</p><h1>Ringkasan bulanan.</h1><p className="muted">Minggu yang melintasi bulan dihitung penuh saat mengecek batas.</p></div><a className="outline-link" href={`/api/finance/reports/monthly/csv?month=${month}`}><ArrowDownToLine size={15}/>Unduh CSV</a></header><FinanceNav active="monthly"/>{error&&<div className="notice error-notice" role="alert">{error}</div>}<section className={styles.reportPanel}><div className={styles.monthSelector}><label className={styles.field}>Pilih bulan<input type="month" value={month} onChange={event=>setMonth(event.target.value)}/></label><span>{loading?"Menghitung laporan…":report?dateText(`${report.month}-01`):""}</span></div>{report&&<><div className={styles.reportMetrics}><div><span>Total pengeluaran</span><strong>{money(report.expenseTotal)}</strong></div><div><span>Pemasukan</span><strong>{money(report.incomeTotal)}</strong></div><div><span>Alokasi tabungan</span><strong>{money(report.allocationTotal)}</strong></div><div><span>Minggu melewati batas</span><strong>{report.overBudgetWeekCount}</strong></div></div><div className={styles.reportColumns}><section><h2>Pengeluaran per kategori</h2>{Object.entries(report.categoryTotals).length?<div className={styles.categoryTotals}>{Object.entries(report.categoryTotals).sort((a:any,b:any)=>b[1]-a[1]).map(([name,value]:any)=><div className={styles.categoryTotal} key={name}><span>{name}</span><strong>{money(value)}</strong></div>)}</div>:<p className={styles.muted}>Belum ada pengeluaran pada bulan ini.</p>}<h2>Minggu melewati batas</h2>{report.overBudgetWeeks.length?<ul className={styles.overWeeks}>{report.overBudgetWeeks.map((week:string)=><li key={week}>Minggu mulai {dateText(week)}</li>)}</ul>:<p className={styles.muted}>Tidak ada minggu yang melewati batas atau batas mingguan belum diatur.</p>}</section><section><h2>Transaksi bulan ini</h2>{report.transactions.length?<TransactionRows transactions={report.transactions}/>:<p className={styles.muted}>Belum ada transaksi bulan ini.</p>}</section></div></>}</section></div>;
}

export function FinanceSettings() {
  const [categories,setCategories]=useState<Category[]>([]);const[limit,setLimit]=useState("");const[weekStart,setWeekStart]=useState("");const[keepImage,setKeepImage]=useState(false);const[newName,setNewName]=useState("");const[renameId,setRenameId]=useState("");const[renameValue,setRenameValue]=useState("");const[busy,setBusy]=useState(true);const[saving,setSaving]=useState(false);const[error,setError]=useState("");const[message,setMessage]=useState("");
  async function load(){const[cr,br,sr]=await Promise.all([fetch("/api/finance/categories"),fetch("/api/finance/budget"),fetch("/api/finance/settings")]);const[cd,bd,sd]=await Promise.all([cr.json(),br.json(),sr.json()]);if(!cr.ok)throw new Error(cd.error);if(!br.ok)throw new Error(bd.error);if(!sr.ok)throw new Error(sd.error);setCategories(cd.categories);setLimit(bd.weeklyLimit===null?"":String(bd.weeklyLimit));setWeekStart(bd.weekStart);setKeepImage(sd.keepReceiptImage)}
  useEffect(()=>{void load().catch(cause=>setError(cause.message)).finally(()=>setBusy(false))},[]);
  async function saveBudget(event:React.FormEvent){event.preventDefault();setSaving(true);setError("");try{const response=await fetch("/api/finance/budget",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({weeklyLimit:Number(limit)})});const result=await response.json();if(!response.ok)throw new Error(result.error);setMessage("Batas mingguan tersimpan.")}catch(cause){setError(cause instanceof Error?cause.message:"Batas gagal disimpan.")}finally{setSaving(false)}}
  async function saveReceiptPreference(value:boolean){setKeepImage(value);setSaving(true);setError("");try{const response=await fetch("/api/finance/settings",{method:"PUT",headers:{"content-type":"application/json"},body:JSON.stringify({keepReceiptImage:value})});const result=await response.json();if(!response.ok)throw new Error(result.error);setMessage(value?"Gambar struk akan disimpan privat setelah transaksi disetujui.":"Gambar struk akan dihapus otomatis setelah transaksi disetujui.")}catch(cause){setKeepImage(!value);setError(cause instanceof Error?cause.message:"Pengaturan gagal disimpan.")}finally{setSaving(false)}}
  async function addCategory(event:React.FormEvent){event.preventDefault();setSaving(true);setError("");try{const response=await fetch("/api/finance/categories",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:newName})});const result=await response.json();if(!response.ok)throw new Error(result.error);setCategories([...categories,result.category]);setNewName("");setMessage("Kategori ditambahkan.")}catch(cause){setError(cause instanceof Error?cause.message:"Kategori gagal ditambahkan.")}finally{setSaving(false)}}
  async function saveCategory(event:React.FormEvent){event.preventDefault();setSaving(true);setError("");try{const response=await fetch(`/api/finance/categories/${renameId}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({name:renameValue})});const result=await response.json();if(!response.ok)throw new Error(result.error);setCategories(categories.map(category=>category.id===renameId?result.category:category));setRenameId("");setMessage("Nama kategori diperbarui.")}catch(cause){setError(cause instanceof Error?cause.message:"Kategori gagal diubah.")}finally{setSaving(false)}}
  return <div className={styles.financePage}><header className="page-header"><div><p className="eyebrow">KEUANGAN · PENGATURAN</p><h1>Atur batas dan kategori.</h1><p className="muted">Perubahan batas berlaku mulai minggu ini.</p></div><Link className="outline-link" href="/finance"><ArrowLeft size={14}/>Ringkasan</Link></header><FinanceNav active="settings"/>{error&&<div className="notice error-notice" role="alert">{error}</div>}{message&&<div className="status-message" role="status">{message}</div>}{busy?<p className={styles.muted}>Memuat pengaturan…</p>:<div className={styles.settingsGrid}><form className={`${styles.settingPanel} ${styles.span7}`} onSubmit={saveBudget}><div className={styles.sectionTitle}><div><h2>Batas pengeluaran mingguan</h2><p>Minggu Senin sampai Minggu · mulai {dateText(weekStart)}</p></div></div><label className={styles.field}>Batas (rupiah)<input type="number" min="0" step="1" value={limit} onChange={event=>setLimit(event.target.value)} placeholder="Contoh: 500000" required/></label><button className="primary-button" type="submit" disabled={saving}>{saving?<LoaderCircle size={15} className="spin"/>:<Check size={15}/>}Simpan batas</button></form><section className={`${styles.settingPanel} ${styles.span5}`}><h2>Penyimpanan foto struk</h2><p className={styles.muted}>Foto asli disimpan privat hanya sesuai pilihan ini.</p><label className={styles.preference}><input type="checkbox" checked={keepImage} disabled={saving} onChange={event=>void saveReceiptPreference(event.target.checked)}/><span>Simpan gambar struk setelah disetujui</span></label><p className={styles.privacyCopy}>{keepImage?"Aktif: gambar tetap di bucket privat dan transaksi hanya menyimpan referensinya.":"Mati: gambar sumber dihapus otomatis setelah transaksi berhasil disimpan."}</p></section><section className={`${styles.settingPanel} ${styles.span12}`}><div className={styles.sectionTitle}><div><h2>Kategori</h2><p>Kategori awal siap dipakai; nama bisa kamu ubah.</p></div></div><div className={styles.categoryManager}>{categories.map(category=><div className={styles.manageCategory} key={category.id}>{renameId===category.id?<form onSubmit={saveCategory}><input aria-label={`Nama ${category.name}`} value={renameValue} onChange={event=>setRenameValue(event.target.value)}/><button type="submit" className="small-add" disabled={saving}>Simpan</button><button type="button" className={styles.iconAction} onClick={()=>setRenameId("")}>Batal</button></form>:<><span>{category.name}</span><button type="button" className={styles.iconAction} onClick={()=>{setRenameId(category.id);setRenameValue(category.name)}}>Ubah nama</button></>}</div>)}</div><form className={styles.addCategoryForm} onSubmit={addCategory}><label className={styles.field}>Nama kategori baru<input value={newName} onChange={event=>setNewName(event.target.value)} placeholder="Contoh: transportasi" maxLength={80} required/></label><button className="outline-link" type="submit" disabled={saving||!newName.trim()}><Plus size={14}/>Tambah kategori</button></form></section></div>}</div>;
}
