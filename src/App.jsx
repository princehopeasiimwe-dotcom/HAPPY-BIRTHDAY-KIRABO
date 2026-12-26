import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  BookHeart, BookOpen, Bookmark, Search, Home, Library, NotebookPen, Quote,
  Target, Heart, LogOut, Menu, X, ChevronRight, ChevronLeft, Sparkles,
  Flower2, Clock3, Plus, Trash2, Save, LockKeyhole, Mail, Eye, EyeOff,
  ArrowLeft, Check, Settings, Images, Feather, Headphones, Moon, Sun, BookMarked
} from "lucide-react";
import { SHELF } from "./shelf.js";
import { PROFILE, GALLERY } from "./photos.js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
// Login is switched off while testing. Change to true to turn it back on.
const LOGIN_ENABLED = false;
const supabase = LOGIN_ENABLED && supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;
const DEMO = !supabase;
const BIRTHDAY_LETTER = `Dear Kirabo,

A little place has been made just for you — a home for the stories you love, the characters you meet, and all the feelings that stay with you long after the last page.

May every book bring you a new adventure, every chapter give you a reason to smile, and every story remind you how beautiful it is to have an imagination that can travel anywhere.

Keep reading, keep dreaming, and keep being wonderfully you.

With love,
Someone who wanted to make your world of stories a little more special.`;

const GENRES = ["All stories", "Romance", "Historical", "Drama", "Mystery", "Adventure", "Fantasy"];
const MOODS = ["Thoughtful", "Happy", "Emotional", "Inspired", "Surprised", "Heartbroken", "In love"];
function useLocalStore(key, initial) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initial; } catch { return initial; }
  });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(value)); }, [key, value]);
  return [value, setValue];
}
const authorOf = b => b.authors?.map(a => a.name).join(", ") || b.author || "Unknown author";
const coverOf = b => b.cover || b.cover_url || (b.cover_id ? `https://covers.openlibrary.org/b/id/${b.cover_id}-L.jpg` : "");
const summaryOf = b => b.summary || b.description || "A story waiting to be discovered. Open the book to explore its details.";
// The three built-in classics, mapped to their Project Gutenberg book numbers.
const SAMPLE_IDS = { "demo-1":"1342", "demo-2":"1260", "demo-3":"2641" };
// Works from the ID alone, so bookmarks and "Continue reading" open too.
const getTextUrl = b => {
  const id = SAMPLE_IDS[b.id] || String(b.id);
  return /^\d+$/.test(id) ? `/api/book?id=${id}` : "";
};

// Books are kept on the device once downloaded, so they open without data.
const BOOK_CACHE = "kirabo-books"; // public/sw.js must keep this cache
async function getBookText(book) {
  const url = getTextUrl(book);
  try {
    const saved = await (await caches.open(BOOK_CACHE)).match(url);
    if (saved) return await saved.text();
  } catch { /* offline storage not available in this browser */ }
  const response = await fetch(url);
  if (!response.ok) throw new Error("Book unavailable");
  const copy = response.clone();
  try {
    await (await caches.open(BOOK_CACHE)).put(url, copy);
    navigator.storage?.persist?.(); // ask the browser not to clear saved books
  } catch { /* reading still works without saving */ }
  return response.text();
}
// Exact place in a book, from 0 (start) to 1 (end).
const positionKey = b => `kirabo-position-${SAMPLE_IDS[b.id] || b.id}`;

function App() {
  const [session, setSession] = useState(null);
  const [authChecked, setAuthChecked] = useState(DEMO);
  const [allowed, setAllowed] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState("home");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("All stories");
  const [onlineBooks, setOnlineBooks] = useState(null); // null = showing the shelf
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [bookError, setBookError] = useState("");
  const [selectedBook, setSelectedBook] = useState(null);
  const [readingText, setReadingText] = useState("");
  const [loadingText, setLoadingText] = useState(false);
  const [readerError, setReaderError] = useState("");
  const [journal, setJournal] = useLocalStore("kirabo-demo-journal", []);
  const [quotes, setQuotes] = useLocalStore("kirabo-demo-quotes", []);
  const [bookmarks, setBookmarks] = useLocalStore("kirabo-demo-bookmarks", []);
  const [progress, setProgress] = useLocalStore("kirabo-demo-progress", []);
  const [goal, setGoal] = useLocalStore("kirabo-demo-goal", 12);
  const [journalDraft, setJournalDraft] = useState({ title:"", novel_title:"", body:"", mood:"Thoughtful" });
  const [quoteDraft, setQuoteDraft] = useState({ novel_title:"", quote:"", note:"" });
  const [editingJournal, setEditingJournal] = useState(null);
  const [darkReader, setDarkReader] = useState(false);
  const [fontSize, setFontSize] = useState(18);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(async ({ data }) => {
      const current = data.session;
      setSession(current);
      if (current) await checkAccess(current);
      setAuthChecked(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current);
      if (!current) { setAllowed(false); setAuthChecked(true); }
      else { setTimeout(() => checkAccess(current), 0); }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function checkAccess(current) {
    const { data, error } = await supabase.rpc("is_kirabo_allowed");
    if (error || !data) {
      setAllowed(false);
      setAuthMessage("This account is not on Kirabo's private guest list. Please use the invited email address.");
      await supabase.auth.signOut();
    } else {
      setAllowed(true);
      setAuthMessage("");
      await loadPrivateData(current.user.id);
    }
  }

  async function loadPrivateData(userId) {
    const tables = ["journal_entries", "saved_quotes", "bookmarks", "reading_progress", "reading_goals"];
    const results = await Promise.all(tables.map(table => {
      const orderColumn = table === "reading_goals" ? "year" : table === "reading_progress" ? "updated_at" : "created_at";
      return supabase.from(table).select("*").eq("owner_id", userId).order(orderColumn, { ascending: false }).limit(300);
    }));
    if (results.some(r => r.error)) return;
    setJournal(results[0].data || []);
    setQuotes(results[1].data || []);
    setBookmarks(results[2].data || []);
    setProgress(results[3].data || []);
    if (results[4].data?.[0]) setGoal(results[4].data[0].target_books);
  }

  async function saveRow(table, row, setter, current) {
    if (DEMO) { setter([{ ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() }, ...current]); return true; }
    if (!session?.user?.id) return false;
    const payload = { ...row, owner_id: session.user.id };
    const { data, error } = await supabase.from(table).insert(payload).select().single();
    if (error) { setNotice(error.message); return false; }
    setter([data, ...current]); return true;
  }

  async function deleteRow(table, id, setter, current) {
    if (!DEMO) {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) { setNotice(error.message); return; }
    }
    setter(current.filter(x => x.id !== id));
  }

  async function signIn(e) {
    e.preventDefault(); setBusy(true); setAuthMessage("");
    const method = authMode === "signup" ? "signUp" : "signInWithPassword";
    const { data, error } = await supabase.auth[method]({ email: authEmail.trim(), password: authPassword });
    if (error) setAuthMessage(error.message);
    else if (authMode === "signup" && !data.session) setAuthMessage("Check your email to confirm your account, then sign in.");
    else if (data.session) await checkAccess(data.session);
    setBusy(false);
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setSession(null); setAllowed(false);
  }

  async function fetchBooks(term) {
    if (!term.trim()) return;
    setLoadingBooks(true); setBookError("");
    try {
      const url = `https://gutendex.com/books/?search=${encodeURIComponent(term)}&languages=en`;
      const response = await fetch(url);
      if (!response.ok) throw new Error("The story catalogue is taking a little rest. Please try again.");
      const data = await response.json();
      const mapped = (data.results || []).map(b => ({
        id: String(b.id), title: b.title, authors: b.authors, cover: b.formats?.["image/jpeg"] || "",
        summary: (b.subjects || []).slice(0, 5).join(" · ") || "A public-domain story from Project Gutenberg.",
        subjects: b.subjects || [], formats: b.formats || {}, downloads: b.download_count || 0, source:"Project Gutenberg"
      }));
      setOnlineBooks(mapped.length ? mapped : null);
      if (!mapped.length) setBookError("No exact matches yet. Try another search.");
    } catch (err) { setOnlineBooks(null); setBookError(err.message || "Could not load the catalogue."); }
    finally { setLoadingBooks(false); }
  }

  const filteredBooks = useMemo(() => onlineBooks || SHELF.filter(b => {
    const text = `${b.title} ${authorOf(b)}`.toLowerCase();
    return (!search || text.includes(search.trim().toLowerCase())) &&
      (genre === "All stories" || b.category === genre);
  }), [onlineBooks, search, genre]);

  // Typing or choosing a category goes back to the shelf, which is instant.
  const searchShelf = value => { setSearch(value); setOnlineBooks(null); setBookError(""); };
  const chooseGenre = value => { setGenre(value); searchShelf(""); };

  async function openBook(book) {
    setSelectedBook(book); setReadingText(""); setReaderError(""); setActive("reader");
    const existing = progress.find(p => p.novel_id === String(book.id));
    if (!DEMO && session?.user?.id) {
      const { data } = await supabase.from("reading_progress").select("*").eq("owner_id", session.user.id).eq("novel_id", String(book.id)).maybeSingle();
      if (data) setProgress(prev => [data, ...prev.filter(p => p.novel_id !== String(book.id))]);
    }
    const url = getTextUrl(book);
    if (url) {
      setLoadingText(true);
      try {
        setReadingText(await getBookText(book));
      } catch { setReaderError("This book could not be loaded. If you are offline, connect once and open it so it is saved on this device."); }
      finally { setLoadingText(false); }
    } else {
      setReaderError("This title is available as a catalogue entry, but no plain-text reading edition is provided by the source.");
    }
  }

  async function saveProgress(book, percent, position = 0) {
    const item = { novel_id:String(book.id), novel_title:book.title, cover_url:coverOf(book), author:authorOf(book), progress_percent:percent, last_position:position, updated_at:new Date().toISOString() };
    if (DEMO) setProgress(prev => [{ ...item, id:`${book.id}` }, ...prev.filter(p => p.novel_id !== String(book.id))]);
    else {
      const { data, error } = await supabase.from("reading_progress").upsert({ ...item, owner_id:session.user.id }, { onConflict:"owner_id,novel_id" }).select().single();
      if (!error) setProgress(prev => [data, ...prev.filter(p => p.novel_id !== String(book.id))]);
    }
  }

  function handleReaderScroll(e) {
    if (!selectedBook || !readingText) return;
    const el = e.currentTarget;
    const fraction = Math.min(1, el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight));
    try { localStorage.setItem(positionKey(selectedBook), String(fraction)); } catch { /* storage full */ }
    const percent = Math.ceil(fraction * 100);
    const before = progress.find(p => p.novel_id === String(selectedBook.id))?.progress_percent || 0;
    if (percent !== before) saveProgress(selectedBook, percent, Math.round(el.scrollTop));
  }

  async function addBookmark(book) {
    if (bookmarks.some(b => b.novel_id === String(book.id))) { setNotice("Already in your favourites."); return; }
    const row = { novel_id:String(book.id), novel_title:book.title, cover_url:coverOf(book), author:authorOf(book) };
    await saveRow("bookmarks", row, setBookmarks, bookmarks);
    setNotice("Saved to your favourite stories.");
    if (getTextUrl(book)) getBookText(book).then(() => setNotice("Saved. You can now read it offline."), () => setNotice("Saved to favourites, but not downloaded yet."));
  }

  async function saveJournal(e) {
    e.preventDefault();
    if (!journalDraft.body.trim()) return;
    if (editingJournal) {
      if (!DEMO) {
        const { data, error } = await supabase.from("journal_entries").update({ ...journalDraft, updated_at:new Date().toISOString() }).eq("id", editingJournal).select().single();
        if (error) { setNotice(error.message); return; }
        setJournal(prev => prev.map(x => x.id === editingJournal ? data : x));
      } else setJournal(prev => prev.map(x => x.id === editingJournal ? { ...x, ...journalDraft } : x));
      setEditingJournal(null);
    } else await saveRow("journal_entries", journalDraft, setJournal, journal);
    setJournalDraft({ title:"", novel_title:"", body:"", mood:"Thoughtful" });
    setNotice("Your thoughts have been saved.");
  }

  async function saveQuote(e) {
    e.preventDefault();
    if (!quoteDraft.quote.trim()) return;
    await saveRow("saved_quotes", quoteDraft, setQuotes, quotes);
    setQuoteDraft({ novel_title:"", quote:"", note:"" });
    setNotice("A beautiful line saved.");
  }

  async function saveGoal(value) {
    const n = Math.max(1, Math.min(365, Number(value) || 1)); setGoal(n);
    if (!DEMO && session?.user?.id) {
      const year = new Date().getFullYear();
      await supabase.from("reading_goals").upsert({ owner_id:session.user.id, year, target_books:n }, { onConflict:"owner_id,year" });
    }
  }

  if (!authChecked) return <div className="loading-screen"><div className="flower-loader">✿</div><p>Opening your little world...</p></div>;
  if (!DEMO && (!session || !allowed)) return <AuthScreen mode={authMode} setMode={setAuthMode} email={authEmail} setEmail={setAuthEmail} password={authPassword} setPassword={setAuthPassword} showPassword={showPassword} setShowPassword={setShowPassword} onSubmit={signIn} busy={busy} message={authMessage} />;

  const nav = [
    { id:"home", label:"Home", icon:Home }, { id:"discover", label:"Discover books", icon:Search },
    { id:"library", label:"My bookshelf", icon:Library }, { id:"journal", label:"Reading journal", icon:NotebookPen },
    { id:"quotes", label:"Favourite quotes", icon:Quote }, { id:"goals", label:"Reading goals", icon:Target },
    { id:"gallery", label:"Gallery", icon:Images },
    { id:"surprise", label:"A little surprise", icon:Heart }
  ];

  return <div className="app-shell">
    <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
      <div className="brand"><div className="brand-mark">{PROFILE ? <img src={PROFILE} alt="Kirabo"/> : <BookHeart size={22}/>}</div><div><strong>Kirabo's</strong><span>reading corner</span></div><button className="close-menu" onClick={() => setMobileMenu(false)}><X/></button></div>
      <div className="side-note"><span>✿</span><p>A little world of stories, made just for you.</p></div>
      <nav>{nav.map(item => <button key={item.id} className={`nav-link ${active === item.id || (active === "reader" && item.id === "discover") ? "active" : ""}`} onClick={() => {setActive(item.id);setSelectedBook(null);setMobileMenu(false);}}><item.icon size={18}/><span>{item.label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="mini-flower">♡</div><p>Take your time.<br/>Enjoy every chapter.</p>{!DEMO && <button onClick={signOut} className="logout"><LogOut size={16}/> Sign out</button>}</div>
    </aside>
    {mobileMenu && <button className="mobile-scrim" onClick={() => setMobileMenu(false)} aria-label="Close menu"/>}
    <main className="main-area">
      <header className="topbar"><button className="menu-button" onClick={() => setMobileMenu(true)}><Menu/></button>{PROFILE && <img className="top-photo" src={PROFILE} alt="Kirabo"/>}<div className="breadcrumb">Your personal library <span>/</span> <b>{nav.find(n => n.id === active)?.label || "Now reading"}</b></div><div className="top-actions"><span className="today">{new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})}</span><div className="avatar">K</div></div></header>
      {notice && <button className="toast" onClick={() => setNotice("")}><Check size={15}/>{notice}<X size={14}/></button>}
      {active === "home" && <HomePage books={SHELF} progress={progress} journal={journal} quotes={quotes} goal={goal} onDiscover={() => setActive("discover")} onOpen={openBook} onSurprise={() => setActive("surprise")}/>}
      {active === "discover" && <DiscoverPage books={filteredBooks} search={search} setSearch={searchShelf} genre={genre} setGenre={chooseGenre} loading={loadingBooks} error={bookError} onSearch={() => fetchBooks(search)} onOpen={openBook} onBookmark={addBookmark}/>}
      {active === "reader" && selectedBook && <ReaderPage book={selectedBook} text={readingText} loading={loadingText} error={readerError} progress={progress.find(p => p.novel_id === String(selectedBook.id))?.progress_percent || 0} onBack={() => setActive("discover")} onBookmark={() => addBookmark(selectedBook)} dark={darkReader} setDark={setDarkReader} fontSize={fontSize} setFontSize={setFontSize} onScroll={handleReaderScroll}/>}
      {active === "library" && <LibraryPage bookmarks={bookmarks} progress={progress} onOpen={openBook} onRemove={id => deleteRow("bookmarks",id,setBookmarks,bookmarks)} onDiscover={() => setActive("discover")}/>}
      {active === "journal" && <JournalPage entries={journal} draft={journalDraft} setDraft={setJournalDraft} onSave={saveJournal} onDelete={id => deleteRow("journal_entries",id,setJournal,journal)} onEdit={entry => {setJournalDraft({title:entry.title,novel_title:entry.novel_title,body:entry.body,mood:entry.mood});setEditingJournal(entry.id);window.scrollTo({top:0,behavior:"smooth"});}} editing={!!editingJournal} onCancel={() => {setEditingJournal(null);setJournalDraft({title:"",novel_title:"",body:"",mood:"Thoughtful"});}}/>}
      {active === "quotes" && <QuotesPage quotes={quotes} draft={quoteDraft} setDraft={setQuoteDraft} onSave={saveQuote} onDelete={id => deleteRow("saved_quotes",id,setQuotes,quotes)}/>}
      {active === "goals" && <GoalsPage goal={goal} setGoal={saveGoal} progress={progress} journal={journal} quotes={quotes}/>}
      {active === "gallery" && <GalleryPage/>}
      {active === "surprise" && <SurprisePage/>}
      <footer className="footer">Made with <Heart size={12} fill="currentColor"/> for Kirabo Patience Evans <span>·</span> A little world of stories</footer>
    </main>
  </div>;
}

function AuthScreen({mode,setMode,email,setEmail,password,setPassword,showPassword,setShowPassword,onSubmit,busy,message}) {
  return <div className="auth-page"><div className="auth-card"><div className="auth-flower">✿</div><div className="eyebrow">A PRIVATE LITTLE LIBRARY</div><h1>Welcome to your<br/><em>reading corner.</em></h1><p className="auth-intro">A quiet place for your favourite stories, thoughts and little reading adventures.</p><form onSubmit={onSubmit} className="auth-form"><label>Email address</label><div className="input-wrap"><Mail size={17}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Your invited email" required/></div><label>Password</label><div className="input-wrap"><LockKeyhole size={17}/><input type={showPassword?"text":"password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password" required minLength={6}/><button type="button" onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>{message && <div className="auth-message">{message}</div>}<button className="primary-btn full" disabled={busy}>{busy?"Please wait...":mode==="signup"?"Create my account":"Open my library"} <ChevronRight size={17}/></button></form><p className="auth-switch">{mode==="signup"?"Already have an account?":"Need to create your invited account?"} <button onClick={()=>setMode(mode==="signup"?"login":"signup")}>{mode==="signup"?"Sign in":"Create account"}</button></p><div className="privacy-note"><LockKeyhole size={13}/> A private library, just for Kirabo.</div></div><div className="auth-side"><div className="auth-side-content"><span>✧ &nbsp; ✿ &nbsp; ✧</span><h2>Some stories<br/>feel like home.</h2><p>May you always find a little magic between the pages.</p><div className="auth-book">“There is no charm equal to tenderness of heart.”<small>— Jane Austen</small></div></div></div></div>;
}

function SectionHeading({eyebrow,title,description,action}) { return <div className="section-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</div>; }
function BookCard({book,onOpen,onBookmark,compact=false}) {
  const [broken,setBroken]=useState(false);
  const cover=broken?"":coverOf(book);
  return <article className={`book-card ${compact?"compact":""}`}><button className="cover-button" onClick={()=>onOpen(book)}>{cover?<img src={cover} alt={book.title} loading="lazy" onError={()=>setBroken(true)}/>:<div className="cover-placeholder"><BookOpen size={34}/><span>{book.title}</span></div>}<span className="cover-shade">Read story <ChevronRight size={14}/></span></button><div className="book-info"><h3>{book.title}</h3><p>{authorOf(book)}</p><div className="book-card-bottom"><span>{book.source||"Novel"}</span><button title="Save to favourites" onClick={()=>onBookmark(book)}><Heart size={16}/></button></div></div></article>;
}
function HomePage({books,progress,journal,quotes,goal,onDiscover,onOpen,onSurprise}) {
  const started=progress.filter(p=>p.progress_percent>0);
  return <div className="page-content"><section className="welcome-banner"><div className="banner-copy"><span className="eyebrow">MONDAY, TUESDAY, ANY DAY — YOUR STORY AWAITS</span><h1>Welcome to your<br/><em>little world, Kirabo.</em></h1><p>Make yourself comfortable. There are stories to discover, feelings to collect and pages waiting just for you.</p><button className="primary-btn" onClick={onDiscover}>Find a new story <ChevronRight size={17}/></button></div><div className="banner-art"><div className="art-circle"><span>♡</span><div className="art-book"><BookOpen size={70}/></div><i>✿</i><b>✧</b></div><div className="art-caption">your next chapter awaits</div></div></section>
    <div className="stats-grid"><Stat icon={BookOpen} label="Books in progress" value={started.length}/><Stat icon={NotebookPen} label="Journal entries" value={journal.length}/><Stat icon={Quote} label="Saved quotes" value={quotes.length}/><Stat icon={Target} label="Yearly book goal" value={goal}/></div>
    <section className="content-section"><div className="section-title-row"><div><div className="eyebrow">A LITTLE INSPIRATION</div><h2>Stories to fall into</h2></div><button className="text-link" onClick={onDiscover}>Explore all <ChevronRight size={15}/></button></div><div className="book-grid">{books.slice(0,4).map(book=><BookCard key={book.id} book={book} onOpen={onOpen} onBookmark={()=>{}}/>)}</div></section>
    <section className="home-bottom-grid"><div className="soft-panel"><div className="panel-icon"><BookMarked/></div><div><div className="eyebrow">PICK UP WHERE YOU LEFT OFF</div><h3>Continue your story</h3><p>{started.length?`${started.length} ${started.length>1?"stories":"story"} waiting for you.`:"Your reading journey is just beginning. Find a book you love."}</p><button className="text-link" onClick={()=>started.length?onOpen({...started[0],id:started[0].novel_id,title:started[0].novel_title,cover:started[0].cover_url,authors:[{name:started[0].author}] }):onDiscover()}>{started.length?"Continue reading":"Browse the bookshelf"} <ChevronRight size={15}/></button></div></div><button className="surprise-tile" onClick={onSurprise}><Sparkles size={22}/><span>A little something for you</span><strong>Open your surprise <ChevronRight size={15}/></strong></button></section>
  </div>;
}
function Stat({icon:Icon,label,value}) {return <div className="stat-card"><div className="stat-icon"><Icon size={18}/></div><div><strong>{value}</strong><span>{label}</span></div></div>;}
function DiscoverPage({books,search,setSearch,genre,setGenre,loading,error,onSearch,onOpen,onBookmark}) {
  return <div className="page-content"><SectionHeading eyebrow="FIND YOUR NEXT FAVOURITE" title="The bookshelf" description="A little browsing, a little dreaming, and maybe a story to fall in love with."/><div className="search-row"><div className="search-box"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==="Enter"&&onSearch()} placeholder="Search by title, author or feeling..."/></div><button className="primary-btn" onClick={onSearch}>Search online</button></div><div className="genre-pills">{GENRES.map(g=><button key={g} className={genre===g?"selected":""} onClick={()=>setGenre(g)}>{g}</button>)}</div><div className="section-title-row results-title"><div><div className="eyebrow">CURATED FOR YOUR CURIOSITY</div><h2>{genre==="All stories"?"Lovely stories to explore":genre}</h2></div><span className="result-count">{books.length} stories</span></div>{loading?<div className="empty-state"><div className="flower-loader">✿</div><p>Finding lovely stories...</p></div>:books.length===0?<div className="empty-state">Not on the shelf. Press "Search online" to look further.</div>:<div className="book-grid">{books.map(book=><BookCard key={book.id} book={book} onOpen={onOpen} onBookmark={onBookmark}/>)}</div>}{error&&<p className="inline-note">{error}</p>}<p className="source-note">The shelf appears instantly. "Search online" looks through more of Project Gutenberg using Gutendex, which can be slow. Full-text availability depends on each book's edition and rights notice.</p></div>;
}
function ReaderPage({book,text,loading,error,progress,onBack,onBookmark,dark,setDark,fontSize,setFontSize,onScroll}) {
  const cover=coverOf(book);
  const paper=useRef(null);
  // Jump back to where she stopped once the text is on screen.
  useEffect(()=>{
    const el=paper.current;
    if(!el||!text||loading) return;
    let saved=null;
    try { saved=localStorage.getItem(positionKey(book)); } catch { /* ignore */ }
    el.scrollTop=(saved===null?progress/100:Number(saved))*(el.scrollHeight-el.clientHeight);
  },[text,loading]);
  return <div className={`page-content reader-page ${dark?"reader-dark":""}`}><div className="reader-toolbar"><button className="back-link" onClick={onBack}><ArrowLeft size={16}/> Back to stories</button><div className="reader-tools"><button onClick={()=>setFontSize(v=>Math.max(14,v-1))}>A−</button><span>{fontSize}</span><button onClick={()=>setFontSize(v=>Math.min(26,v+1))}>A+</button><button onClick={()=>setDark(!dark)} title="Toggle reading theme">{dark?<Sun size={17}/>:<Moon size={17}/>}</button><button onClick={onBookmark}><Heart size={17}/></button></div></div><div className="reader-book-heading">{cover&&<img src={cover} alt=""/>}<div><div className="eyebrow">A LITTLE TIME WITH A STORY</div><h1>{book.title}</h1><p>by {authorOf(book)}</p><div className="progress-line"><span style={{width:`${progress}%`}}/></div><small>{progress}% read</small></div></div><div className="reader-paper" ref={paper} onScroll={onScroll}><div className="reader-paper-inner">{loading?<div className="empty-state">Preparing your reading pages...</div>:text?<><div className="reader-source">A PUBLIC-DOMAIN TEXT EDITION</div><h2>{book.title}</h2><p className="reader-byline">by {authorOf(book)}</p><div className="reader-text" style={{fontSize}}>{text.replace(/\r/g,"").split(/\n{2,}/).filter(p=>p.trim()).map((p,i)=><p key={i}>{p.trim()}</p>)}</div><div className="reader-end">✿ &nbsp; You reached the end of the available text &nbsp; ✿</div></>:<div className="reader-unavailable"><BookOpen size={34}/><h3>This story is in the catalogue</h3><p>{error}</p><p>Try another title with an available plain-text edition, or explore the source edition from its catalogue record.</p></div>}</div></div><p className="reader-rights">Please check each book's rights statement and source terms. This reader displays available public-domain text editions only.</p></div>;
}
function LibraryPage({bookmarks,progress,onOpen,onRemove,onDiscover}) {
  const items=bookmarks.map(b=>({...b,id:b.novel_id,title:b.novel_title,cover:b.cover_url,authors:[{name:b.author}]}));
  return <div className="page-content"><SectionHeading eyebrow="THE STORIES YOU KEEP CLOSE" title="My bookshelf" description="All the stories you've saved, gathered in one lovely place."/><div className="library-tabs"><span><Heart size={15}/> Favourite stories ({items.length})</span><span><Clock3 size={15}/> Reading ({progress.length})</span></div>{items.length?<div className="book-grid">{items.map(b=><div className="library-book-wrap" key={b.id}><BookCard book={b} onOpen={onOpen} onBookmark={()=>{}}/><button className="remove-link" onClick={()=>onRemove(bookmarks.find(x=>x.novel_id===String(b.id))?.id)}>Remove from favourites</button></div>)}</div>:<div className="empty-state"><div className="empty-icon"><BookHeart/></div><h3>Your bookshelf is waiting</h3><p>Save a novel you love and it will find a home here.</p><button className="primary-btn" onClick={onDiscover}>Discover stories</button></div>}</div>;
}
function JournalPage({entries,draft,setDraft,onSave,onDelete,onEdit,editing,onCancel}) {
  return <div className="page-content"><SectionHeading eyebrow="THOUGHTS BETWEEN THE PAGES" title="My reading journal" description="A place for your reactions, reflections, favourite moments and feelings."/><div className="journal-layout"><form className="journal-form soft-panel" onSubmit={onSave}><div className="panel-heading"><div className="panel-icon"><Feather/></div><div><h3>{editing?"Edit your thoughts":"Write a little note"}</h3><p>There are no right or wrong words here.</p></div></div><label>Entry title</label><input value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="A thought worth keeping"/><label>Which novel? <span>(optional)</span></label><input value={draft.novel_title} onChange={e=>setDraft({...draft,novel_title:e.target.value})} placeholder="The book you're reading"/><label>How did it make you feel?</label><select value={draft.mood} onChange={e=>setDraft({...draft,mood:e.target.value})}>{MOODS.map(m=><option key={m}>{m}</option>)}</select><label>Your thoughts</label><textarea rows="6" value={draft.body} onChange={e=>setDraft({...draft,body:e.target.value})} placeholder="Write whatever is on your mind..."/><button className="primary-btn full"><Save size={16}/>{editing?"Update entry":"Save to my journal"}</button>{editing&&<button type="button" className="cancel-btn" onClick={onCancel}>Cancel editing</button>}</form><div className="journal-list"><div className="section-title-row"><div><div className="eyebrow">YOUR LITTLE COLLECTION</div><h2>Saved reflections</h2></div><span className="result-count">{entries.length} entries</span></div>{entries.length?entries.map(entry=><article className="journal-entry" key={entry.id}><div className="entry-top"><span className="mood-pill">{entry.mood}</span><span>{new Date(entry.created_at||Date.now()).toLocaleDateString()}</span></div><h3>{entry.title||"A reading thought"}</h3>{entry.novel_title&&<div className="entry-book">{entry.novel_title}</div>}<p>{entry.body}</p><div className="entry-actions"><button onClick={()=>onEdit(entry)}>Edit</button><button onClick={()=>onDelete(entry.id)}><Trash2 size={14}/> Delete</button></div></article>):<div className="empty-state small"><NotebookPen size={28}/><p>Your first reading reflection will look lovely here.</p></div>}</div></div></div>;
}
function QuotesPage({quotes,draft,setDraft,onSave,onDelete}) {
  return <div className="page-content"><SectionHeading eyebrow="WORDS TO KEEP CLOSE" title="Favourite quotes" description="Save the lines that made you pause, smile, sigh or feel something deeply."/><div className="quote-layout"><form className="soft-panel quote-form" onSubmit={onSave}><div className="panel-heading"><div className="panel-icon"><Quote/></div><div><h3>Save a beautiful line</h3><p>Keep the words you want to remember.</p></div></div><label>The quote</label><textarea rows="4" value={draft.quote} onChange={e=>setDraft({...draft,quote:e.target.value})} placeholder="“A beautiful line from your book...”" required/><label>From which novel?</label><input value={draft.novel_title} onChange={e=>setDraft({...draft,novel_title:e.target.value})} placeholder="Novel title"/><label>Why do you love it? <span>(optional)</span></label><input value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})} placeholder="What it means to you"/><button className="primary-btn full"><Plus size={16}/> Keep this quote</button></form><div className="quote-wall">{quotes.length?quotes.map(q=><article className="quote-card" key={q.id}><span className="quote-mark">“</span><blockquote>{q.quote}</blockquote>{q.novel_title&&<div className="quote-book">— {q.novel_title}</div>}{q.note&&<p>{q.note}</p>}<button className="quote-delete" onClick={()=>onDelete(q.id)}><Trash2 size={14}/></button></article>):<div className="empty-state"><Quote size={30}/><h3>Words worth remembering</h3><p>Your saved quotes will bloom here.</p></div>}</div></div></div>;
}
function GoalsPage({goal,setGoal,progress,journal,quotes}) {
  const completed=progress.filter(p=>p.progress_percent>=95).length;
  const percent=Math.min(100,Math.round(completed/Math.max(1,goal)*100));
  return <div className="page-content"><SectionHeading eyebrow="A GENTLE LITTLE CHALLENGE" title="My reading goals" description="No pressure, no rush. Just a little encouragement to make time for stories."/><div className="goal-hero"><div className="goal-copy"><div className="eyebrow">YOUR {new Date().getFullYear()} READING INTENTION</div><h2>{completed} <span>of</span> {goal} books</h2><p>Every page counts. Celebrate the little steps.</p><label>Books you'd love to read this year</label><div className="goal-edit"><input type="number" min="1" max="365" value={goal} onChange={e=>setGoal(e.target.value)}/><span>books</span></div></div><div className="goal-ring" style={{"--progress":`${percent*3.6}deg`}}><div><strong>{percent}%</strong><span>of your goal</span></div></div></div><div className="stats-grid goal-stats"><Stat icon={BookOpen} label="Books nearly finished" value={completed}/><Stat icon={NotebookPen} label="Journal reflections" value={journal.length}/><Stat icon={Quote} label="Quotes collected" value={quotes.length}/><Stat icon={Heart} label="Reading progress records" value={progress.length}/></div><div className="soft-panel encouragement"><Sparkles/><div><h3>A gentle reminder</h3><p>Reading isn't a race. A chapter on a busy day, a whole book on a quiet weekend — it all belongs to your story.</p></div></div></div>;
}
function GalleryPage() {
  const [open, setOpen] = useState(null);
  return <div className="page-content"><SectionHeading eyebrow="LITTLE MOMENTS" title="Gallery" description="Some favourite pictures of you."/>
    {GALLERY.length ? <div className="gallery-grid">{GALLERY.map((src, i) => <button key={src} onClick={() => setOpen(src)}><img src={src} alt={`Kirabo, photo ${i + 1}`} loading="lazy"/></button>)}</div>
      : <div className="empty-state"><Images size={30}/><h3>Pictures coming soon</h3></div>}
    {open && <button className="photo-viewer" onClick={() => setOpen(null)} aria-label="Close photo"><img src={open} alt="Kirabo"/><X className="photo-close"/></button>}
  </div>;
}
function SurprisePage() {
  return <div className="page-content surprise-page"><div className="surprise-card"><div className="surprise-flowers">✿ &nbsp; ❀ &nbsp; ✿</div><div className="eyebrow">A LITTLE SURPRISE, JUST FOR YOU</div><h1>Dear Kirabo,<br/><em>this little corner is yours.</em></h1><div className="surprise-divider">♡</div><p className="letter-text">{BIRTHDAY_LETTER}</p><div className="surprise-signoff">With love, <span>♡</span></div><div className="surprise-bottom">✧ &nbsp; May your next chapter be beautiful. &nbsp; ✧</div></div></div>;
}

export default App;