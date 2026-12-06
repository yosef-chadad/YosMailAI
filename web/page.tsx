import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  HardDrive,
  Inbox,
  KeyRound,
  LockKeyhole,
  Mail,
  Menu,
  MessageCircle,
  Monitor,
  Play,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  downloadPersonalBot,
  downloadStandaloneWizard,
  getManifest,
  type Manifest,
} from "./download";
import { TechDotWaveCanvas } from "./components/TechDotWaveCanvas";
import { YosMailLogo } from "./components/YosMailLogo";
import { SnapSweepHeadline } from "./components/SnapSweepHeadline";
import { VenomActionButton } from "./components/VenomActionButton";
import { GooeyWizardButton } from "./components/GooeyWizardButton";
import { RadialShareMenu } from "./components/RadialShareMenu";

const GITHUB_REPO_URL = "https://github.com/yosef-chadad/mailai";
const GITHUB_PROFILE_URL = "https://github.com/yosef-chadad";
const SITE_URL = "https://yosmailai.vercel.app";

const EXAMPLES = [
  {
    label: "לתכנן את היום",
    subject: "עושים קצת סדר ביום",
    question: "יש לי יום עמוס. תעזור לי לבחור מה לעשות קודם.",
    answer:
      "בשמחה. נתחיל במשימה החשובה ביותר, נקדיש לה זמן רצוף, ונשאיר מרווח קטן בין שאר המשימות.",
    lines: ["קודם — מה שחייב לקרות היום.", "אחר כך — משימה אחת בכל פעם."],
  },
  {
    label: "לנסח הודעה",
    subject: "כשהמילים לא מסתדרות",
    question: "תנסח לי הודעת תודה קצרה על העזרה בפרויקט.",
    answer:
      "תודה רבה על העזרה בפרויקט! הזמן, המחשבה וההשקעה שלך עשו הבדל גדול. שמחתי לעבוד יחד.",
    lines: ["אפשר להמשיך: ״תעשה את זה קצת יותר אישי״.", "אותה שיחה. באותה תיבה."],
  },
  {
    label: "להבין נושא",
    subject: "שאלה קטנה, תשובה ברורה",
    question: "תסביר לי בקצרה מה ההבדל בין RAM לאחסון.",
    answer:
      "RAM הוא שולחן העבודה הזמני של המחשב. האחסון הוא הארון שבו הקבצים נשמרים גם כשמכבים אותו.",
    lines: ["יותר RAM — יותר מקום לעבוד במקביל.", "יותר אחסון — יותר מקום לשמור קבצים."],
  },
];

const sizeLabel = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [setupMode, setSetupMode] = useState<"site" | "wizard">("site");
  const [activation, setActivation] = useState<"code" | "sender">("code");
  const [code, setCode] = useState("2468");
  const [sender, setSender] = useState("");
  const [botEmail, setBotEmail] = useState("");
  const [stage, setStage] = useState(1);

  const [exampleIdx, setExampleIdx] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [previewTab, setPreviewTab] = useState(0);
  const [autoWin, setAutoWin] = useState(true);

  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [error, setError] = useState("");
  const [copiedSample, setCopiedSample] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const creatorRef = useRef<HTMLElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    getManifest()
      .then((m) => setManifest(m))
      .catch(() => {});
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const scrollToCreator = () => {
    creatorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setMenuOpen(false);
  };

  const selectExample = (i: number) => {
    setExampleIdx(i);
    setThinking(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setThinking(false), 1100);
  };

  const pickRandomCode = () => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    setCode(String(arr[0] % 10000).padStart(4, "0"));
    setError("");
  };

  const validEmail = (val: string) =>
    val.length <= 254 &&
    /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/.test(
      val.trim()
    );

  const nextActivationStep = () => {
    if (activation === "code" && !/^[0-9]{4}$/.test(code)) {
      setError("בחר קוד אישי שמורכב בדיוק מארבע ספרות באנגלית.");
      return;
    }
    if (activation === "sender" && !validEmail(sender)) {
      setError("הזן כתובת מייל מורשית תקינה.");
      return;
    }
    setError("");
    setStage(2);
  };

  const prepareSiteDownload = async () => {
    if (!validEmail(botEmail)) {
      setError("הזן כתובת Gmail תקינה שתשמש את הבוט.");
      return;
    }
    setError("");
    try {
      const m = await getManifest();
      setManifest(m);
      setStage(3);
      setStatusNotice("");
    } catch {
      setError("חבילת ההורדה מתעדכנת כרגע. נסה שוב בעוד כמה שניות.");
    }
  };

  const handlePersonalDownload = async (onProgress: (n: number) => void) => {
    setError("");
    try {
      await downloadPersonalBot(
        {
          activation_mode: activation,
          trigger_code: code,
          address: botEmail,
          allowed_sender: sender,
        },
        onProgress
      );
      setStatusNotice(
        "קובץ ההתקנה האישי ירד בהצלחה! פתחו אותו, הכניסו סיסמת אפליקציה של Google ותוך דקה הבוט באוויר."
      );
    } catch {
      setError("הורדת החבילה האישית נכשלה. ודא חיבור רשת ונסה שוב.");
      throw new Error("download failed");
    }
  };

  const handleDirectWizardDownload = async (onProgress: (n: number) => void) => {
    setError("");
    try {
      await downloadStandaloneWizard(onProgress);
      setStatusNotice(
        "אשף ההתקנה העצמאי (YosMailAI-Setup.exe) ירד למחשב! הריצו אותו והזינו את המייל והקוד ישירות בתוכנה."
      );
    } catch {
      setError("הורדת האשף העצמאי נכשלה. נסה שוב בעוד רגע.");
      throw new Error("wizard download failed");
    }
  };

  const copySample = async () => {
    try {
      await navigator.clipboard.writeText(
        `תעזור לי לתכנן את היום.${activation === "code" ? " " + code : ""}`
      );
      setCopiedSample(true);
      window.setTimeout(() => setCopiedSample(false), 2200);
    } catch {}
  };

  const currentExample = EXAMPLES[exampleIdx];
  const displayCode = /^[0-9]{4}$/.test(code) ? code : "2468";
  const exeFilename =
    activation === "sender" ? "YosMailAI-Personal.exe" : `YosMailAI-${displayCode}.exe`;
  const packageSize = manifest ? sizeLabel(manifest.bytes) : "53.6 MB";

  const faqs = [
    {
      q: "מה ההבדל בין הגדרת הבוט באתר לבין הורדת האשף העצמאי?",
      a: "אפשר לבחור מה נוח: באפשרות הראשונה מזינים קוד ומייל כאן באתר ומורידים EXE שמגיע כבר מוכן עם הפרטים שלך. באפשרות השנייה מורידים מיד אשף התקנה נקי בלי להזין כלום באתר, וממלאים את המייל, הקוד וסיסמת האפליקציה ישירות בתוך התוכנה.",
    },
    {
      q: "איך יוצרים סיסמת אפליקציה או טוקן API במקום הנכון?",
      a: "בתוך התוכנה מופיעים קישורים ישירים: לתיבת המייל נפתחת ישירות כתובת Google App Passwords הרשמית (myaccount.google.com/apppasswords — מחייב אימות דו-שלבי פעיל), ולמי שבוחר במסלול API נפתחת כתובת Google AI Studio הרשמית ליצירת מפתח.",
    },
    {
      q: "האם חובה להזין מפתח Gemini API?",
      a: "לא. באשף התוכנה יש שני מסלולים: התחברות חינמית לחשבון Gemini בדפדפן Chrome ללא מפתח API, או חיבור עם מפתח Gemini API משלך למי שמעדיף.",
    },
    {
      q: "איפה נשמרות הסיסמאות והשיחות שלי?",
      a: "סיסמת האפליקציה ומפתח ה-API נשמרים מוצפנים על המחשב המקומי בלבד דרך מנגנון DPAPI של Windows. האתר עצמו הוא ממשק סטטי בלבד ואינו שומר או רואה את הסיסמאות שלך.",
    },
    {
      q: "איך מתחילים שיחה חדשה או עוצרים את הבוט?",
      a: "במצב קוד, הוספת 0 בסוף הקוד (למשל 24680) פותחת שיחה נקייה. במצב שולח מורשה, שליחת ההודעה /new מאפסת הקשר. תמיד אפשר לעצור או לפתוח מחדש דרך הסמל של Yos! ליד השעון.",
    },
  ];

  return (
    <div className="site-root">
      <TechDotWaveCanvas />

      {/* Header */}
      <header className="nav-shell">
        <nav className="nav-pill corner-accent" aria-label="ניווט ראשי">
          <a href="#top" className="nav-brand" aria-label="YosmailAI!">
            <YosMailLogo variant="nav" />
          </a>

          <div className="nav-links">
            <a href="#how">איך זה עובד</a>
            <a href="#create">התקנה והגדרה</a>
            <a href="#features">יכולות הבוט</a>
            <a href="#faq">שאלות ותשובות</a>
          </div>

          <div className="nav-actions">
            <div className="nav-desktop-actions">
              <VenomActionButton
                compact
                doneLabel="אשף ההורדה התחיל!"
                onAction={handleDirectWizardDownload}
              >
                <Download size={15} />
                <span>הורד אשף (הזנה בתוכנה)</span>
              </VenomActionButton>

                <a
                  href={GITHUB_PROFILE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="nav-github-btn"
                  aria-label="חשבון GitHub של יוסי"
                  title="חשבון GitHub של יוסי"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                  </svg>
                  <span>GitHub</span>
                </a>
            </div>

            <button
              type="button"
              className="nav-mobile-btn"
              aria-label="פתח תפריט"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </nav>

        {menuOpen && (
          <div className="mobile-drawer corner-accent">
            <a href="#how" onClick={() => setMenuOpen(false)}>
              איך זה עובד
            </a>
            <a href="#create" onClick={() => setMenuOpen(false)}>
              התקנה והגדרה
            </a>
            <a href="#features" onClick={() => setMenuOpen(false)}>
              יכולות הבוט
            </a>
            <a href="#faq" onClick={() => setMenuOpen(false)}>
              שאלות ותשובות
            </a>
          </div>
        )}
      </header>

      <main id="top" className="main-flow">
        {/* HERO */}
        <section className="hero-section">
          <div className="hero-inner">
            <div className="hero-kicker">
              <span className="kicker-dot" aria-hidden="true" />
              <span>עוזר AI אישי ל-Gmail על Windows 10 / 11</span>
            </div>

            <YosMailLogo variant="hero" />

            <h1 className="hero-title">
              ה-AI שלך.{" "}
              <span className="hero-title-subtle">עכשיו עונה ישר מהמייל.</span>
            </h1>

            <SnapSweepHeadline />

            <p className="hero-desc">
              בוחרים קוד בן 4 ספרות או שולח מורשה — מכינים חבילה כאן באתר, או
              שפשוט מורידים ישר את האשף הנקי וממלאים הכול במחשב.
            </p>

            <div className="hero-ctas">
              <VenomActionButton
                doneLabel="מוכנים לבחור מצב!"
                onAction={async () => {
                  setSetupMode("site");
                  scrollToCreator();
                }}
              >
                <Settings2 size={18} />
                <span>הגדר מייל וקוד באתר והורד</span>
              </VenomActionButton>

              <GooeyWizardButton
                doneLabel="YosMailAI-Setup.exe ירד!"
                onAction={handleDirectWizardDownload}
              >
                <Download size={18} />
                <span>הורד אשף עצמאי ({packageSize})</span>
              </GooeyWizardButton>
            </div>

            <div className="hero-meta">
              <span>רץ מקומית במחשב Windows שלך</span>
              <span className="sep">•</span>
              <span>הסיסמאות והטוקנים נשמרים אצלך בלבד</span>
              <span className="sep">•</span>
              <span>תומך בחיבור Gemini בדפדפן או ב-API</span>
            </div>
          </div>

          {/* Interactive Live Inbox Simulation Stage */}
          <div className="studio-stage-wrap">
            <div className="studio-topbar">
              <span className="studio-caption">
                סימולציה חיה של שיחת מייל עם הבוט — נסו לבחור נושא לדוגמה:
              </span>
              <div className="demo-pills">
                {EXAMPLES.map((ex, i) => (
                  <button
                    key={ex.label}
                    type="button"
                    className={`studio-toggle-btn ${exampleIdx === i ? "is-on" : ""}`}
                    onClick={() => selectExample(i)}
                  >
                    <span>{ex.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="studio-frame is-translated corner-accent">
              <div className="studio-chrome">
                <div className="chrome-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="chrome-title">YosmailAI! — Live Inbox Bridge</div>
                <span className="chrome-pill is-live">מחובר לתיבה</span>
              </div>

              <div className="inbox-sim-body">
                <div className="inbox-msg is-user">
                  <div className="msg-head">
                    <Inbox size={15} />
                    <strong>אתה • עכשיו</strong>
                  </div>
                  <h3>{currentExample.subject}</h3>
                  <p>
                    {currentExample.question}{" "}
                    {activation === "code" && <kbd dir="ltr">{displayCode}</kbd>}
                  </p>
                </div>

                <div className="inbox-msg is-bot" aria-live="polite">
                  <div className="msg-head">
                    <Sparkles size={15} />
                    <strong>YosmailAI!</strong>
                    <span className="msg-badge">
                      {thinking ? "מנסח תשובה..." : "נשלחה תשובה למייל"}
                    </span>
                    {!thinking && <CheckCheck size={14} />}
                  </div>
                  {thinking ? (
                    <div className="thinking-bars">
                      <span />
                      <span />
                    </div>
                  ) : (
                    <>
                      <p>{currentExample.answer}</p>
                      <ul className="bot-bullets">
                        {currentExample.lines.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how" className="section-wrap">
          <div className="section-header">
            <span className="section-kicker">01 / איך זה עובד</span>
            <h2>בלי להרים שרת ובלי סקריפטים ידניים</h2>
            <p>
              מורידים קובץ התקנה אחד של Windows. תוך דקה הבוט מאזין לתיבת המייל
              שבחרת ועונה להודעות שמכילות את הקוד או מגיעות מהכתובת שלך.
            </p>
          </div>

          <div className="steps-3grid">
            <article className="step-card corner-accent">
              <div className="step-head">
                <span className="step-num">01</span>
                <KeyRound size={20} />
              </div>
              <h3>בוחרים איך להפעיל</h3>
              <p>
                קוד 4 ספרות שאפשר לצרף לכל מייל, או הגבלה למייל מורשה אחד בלבד
                ללא צורך בקוד.
              </p>
            </article>

            <article className="step-card corner-accent">
              <div className="step-head">
                <span className="step-num">02</span>
                <Mail size={20} />
              </div>
              <h3>מגדירים באתר או ישר באשף</h3>
              <p>
                ממלאים כאן באתר ומורידים חבילה מותאמת אישית — או מורידים אשף נקי
                ומזינים מייל וסיסמה ישירות על המחשב.
              </p>
            </article>

            <article className="step-card corner-accent">
              <div className="step-head">
                <span className="step-num">03</span>
                <Send size={20} />
              </div>
              <h3>מחברים Gemini ומתחילים</h3>
              <p>
                התחברות חד-פעמית ל-Gemini בדפדפן Chrome (או מפתח API עם קישור
                ישיר ל-AI Studio), והבוט רץ ברקע ליד השעון.
              </p>
            </article>
          </div>
        </section>

        {/* TWO OPTIONS CREATOR / DOWNLOAD HUB (#create) */}
        <section id="create" ref={creatorRef} className="section-wrap">
          <div className="section-header">
            <span className="section-kicker">02 / שתי דרכים להתקנה</span>
            <h2>בוחרים איך נוח לכם להתחיל</h2>
            <p>
              מעדיפים להכין מראש באתר, או פשוט להוריד קובץ אשף נקי ולהזין הכול
              ישירות בחלון ההתקנה? שתי האופציות מורידות את אותה גרסה בדוקה.
            </p>
          </div>

          <div className="mode-switch-bar corner-accent">
            <button
              type="button"
              className={`mode-tab ${setupMode === "site" ? "is-on" : ""}`}
              onClick={() => {
                setSetupMode("site");
                setError("");
              }}
            >
              <Settings2 size={17} />
              <span>אופציה 1: הגדרת קוד ומייל כאן באתר</span>
            </button>

            <button
              type="button"
              className={`mode-tab ${setupMode === "wizard" ? "is-on" : ""}`}
              onClick={() => {
                setSetupMode("wizard");
                setError("");
              }}
            >
              <HardDrive size={17} />
              <span>אופציה 2: הורדת אשף נקי (הזנת פרטים באשף)</span>
            </button>
          </div>

          <div className="creator-split">
            <div className="builder-panel corner-accent">
              {setupMode === "wizard" ? (
                <div className="wizard-direct-card">
                  <div className="dl-card-top">
                    <span className="dl-badge">התקנה עצמאית נקייה</span>
                    <span className="dl-size">{packageSize}</span>
                  </div>

                  <h3>הורד ישר את האשף, ותגדיר הכול במחשב</h3>
                  <p>
                    אין צורך להקליד שום פרט בדפדפן. הקובץ <code>YosMailAI-Setup.exe</code>{" "}
                    מתקין את הממשק המלא, ושם תוכלו לבחור קוד או שולח מורשה, להזין את
                    כתובת ה-Gmail וסיסמת האפליקציה, ולפתוח קישור ישיר ליצירת הטוקן.
                  </p>

                  <ul className="dl-list">
                    <li>
                      <Check size={16} /> כפתור ישיר מתוך האשף ל-Google App Passwords
                    </li>
                    <li>
                      <Check size={16} /> בחירה בין Gemini ב-Chrome לבין מפתח API מ-AI Studio
                    </li>
                    <li>
                      <Check size={16} /> קיצור בשולחן העבודה והפעלה אוטומטית עם Windows
                    </li>
                  </ul>

                  <div className="builder-actions-row">
                    <VenomActionButton
                      doneLabel="YosMailAI-Setup.exe הורד!"
                      onAction={handleDirectWizardDownload}
                    >
                      <Download size={18} />
                      <span>הורד את האשף עכשיו ({packageSize})</span>
                    </VenomActionButton>
                  </div>
                </div>
              ) : (
                <div className="builder-content">
                  <div className="builder-steps">
                    {["שיטת הפעלה", "כתובת המייל", "הורדה מוכנה"].map((label, i) => (
                      <span
                        key={label}
                        className={`b-step ${stage === i + 1 ? "is-current" : stage > i + 1 ? "is-done" : ""}`}
                      >
                        <b>{stage > i + 1 ? <Check size={12} /> : i + 1}</b>
                        <span>{label}</span>
                      </span>
                    ))}
                  </div>

                  {stage === 1 && (
                    <div className="stage-box">
                      <h3>איך הבוט יידע מתי לענות?</h3>
                      <div className="activation-radios">
                        <label className={`mode-radio ${activation === "code" ? "is-selected" : ""}`}>
                          <input
                            type="radio"
                            name="act"
                            checked={activation === "code"}
                            onChange={() => {
                              setActivation("code");
                              setError("");
                            }}
                          />
                          <div>
                            <strong>עם קוד 4 ספרות</strong>
                            <small>כל מי שכותב את הקוד במייל מקבל תשובה</small>
                          </div>
                          <KeyRound size={18} />
                        </label>

                        <label className={`mode-radio ${activation === "sender" ? "is-selected" : ""}`}>
                          <input
                            type="radio"
                            name="act"
                            checked={activation === "sender"}
                            onChange={() => {
                              setActivation("sender");
                              setError("");
                            }}
                          />
                          <div>
                            <strong>רק ממייל מורשה ספציפי</strong>
                            <small>ללא קוד — עונה רק למיילים מהכתובת שלך</small>
                          </div>
                          <Mail size={18} />
                        </label>
                      </div>

                      {activation === "code" ? (
                        <div className="field-group">
                          <label htmlFor="personal-code">הקוד האישי (4 ספרות)</label>
                          <div className="code-row">
                            <input
                              id="personal-code"
                              value={code}
                              dir="ltr"
                              maxLength={4}
                              inputMode="numeric"
                              onChange={(e) => {
                                setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 4));
                                setError("");
                              }}
                            />
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={pickRandomCode}
                              aria-label="הגרל קוד"
                              title="הגרל קוד"
                            >
                              <RefreshCw size={16} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="field-group">
                          <label htmlFor="allowed-sender">כתובת המייל שמורשית להפעיל את הבוט</label>
                          <input
                            id="allowed-sender"
                            type="email"
                            dir="ltr"
                            placeholder="yourname@gmail.com"
                            value={sender}
                            onChange={(e) => {
                              setSender(e.target.value);
                              setError("");
                            }}
                          />
                        </div>
                      )}

                      <div className="stage-footer">
                        <button type="button" className="btn-primary-tech" onClick={nextActivationStep}>
                          <span>המשך לכתובת הבוט</span>
                          <ArrowLeft size={16} />
                        </button>
                      </div>
                    </div>
                  )}

                  {stage === 2 && (
                    <div className="stage-box">
                      <h3>באיזה מייל Gmail הבוט ישתמש?</h3>
                      <p className="stage-sub">
                        זה המייל שאליו שולחים בקשות. סיסמת האפליקציה מוזנת רק במחשב עצמו.
                      </p>

                      <div className="field-group">
                        <label htmlFor="bot-email">כתובת Gmail של הבוט</label>
                        <input
                          id="bot-email"
                          type="email"
                          dir="ltr"
                          placeholder="mybot@gmail.com"
                          value={botEmail}
                          onChange={(e) => {
                            setBotEmail(e.target.value);
                            setError("");
                          }}
                        />
                      </div>

                      <div className="setup-chip">
                        <ShieldCheck size={15} />
                        <span>
                          {activation === "code" ? (
                            <>הפעלה בקוד <b dir="ltr">{displayCode}</b></>
                          ) : (
                            <>שולח מורשה: <b dir="ltr">{sender}</b></>
                          )}
                        </span>
                      </div>

                      <div className="stage-footer">
                        <button type="button" className="btn-primary-tech" onClick={prepareSiteDownload}>
                          <span>הכן הורדה אישית</span>
                          <ArrowLeft size={16} />
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => setStage(1)}>
                          חזרה לשלב 1
                        </button>
                      </div>
                    </div>
                  )}

                  {stage === 3 && (
                    <div className="stage-box">
                      <h3>החבילה האישית מוכנה</h3>
                      <div className="file-card">
                        <FileArchive size={24} />
                        <div className="file-meta">
                          <strong dir="ltr">{exeFilename}</strong>
                          <span>{packageSize} · Windows 10/11 · v{manifest?.version ?? "1.6.0"}</span>
                        </div>
                        <button type="button" className="btn-ghost-sm" onClick={() => setStage(2)}>
                          ערוך פרטים
                        </button>
                      </div>

                      <div className="builder-actions-row">
                        <VenomActionButton
                          doneLabel="הקובץ האישי הורד!"
                          onAction={handlePersonalDownload}
                        >
                          <Download size={18} />
                          <span>הורד את הקובץ המוכן ({exeFilename})</span>
                        </VenomActionButton>
                      </div>

                      <div className="sample-box">
                        <span>דוגמה להודעה ראשונה:</span>
                        <code>
                          תעזור לי לתכנן את היום.{activation === "code" ? ` ${displayCode}` : ""}
                        </code>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={copySample}
                          aria-label="העתק הודעת דוגמה"
                        >
                          {copiedSample ? <Check size={15} /> : <Copy size={15} />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div role="alert" className="builder-alert is-err">
                  {error}
                </div>
              )}
              {statusNotice && !error && (
                <div role="status" className="builder-alert is-ok">
                  <Check size={16} />
                  <span>{statusNotice}</span>
                </div>
              )}
            </div>

            {/* Interactive Desktop Wizard Visual Preview (matches our updated MailAI.cs dark-matte UI!) */}
            <aside className="wizard-preview-card corner-accent">
              <div className="preview-top">
                <span>תצוגת ממשק המחשב החדש</span>
                <div className="preview-tabs">
                  {["מייל וטוקן", "חיבור Gemini", "הפעלה"].map((t, i) => (
                    <button
                      key={t}
                      type="button"
                      className={previewTab === i ? "is-on" : ""}
                      onClick={() => setPreviewTab(i)}
                    >
                      {i + 1}. {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="desktop-mock">
                <div className="mock-side">
                  <span className="mock-code-lbl">
                    {activation === "sender" ? "שולח מורשה" : "קוד אישי"}
                  </span>
                  <strong dir="ltr">
                    {activation === "sender" ? "ללא קוד" : displayCode}
                  </strong>
                  <small>כל הסיסמאות מוצפנות מקומית</small>
                </div>

                <div className="mock-main">
                  {previewTab === 0 ? (
                    <>
                      <div className="mock-field">
                        <span>כתובת Gmail</span>
                        <div dir="ltr">{botEmail.trim() || "yourbot@gmail.com"}</div>
                      </div>
                      <div className="mock-field">
                        <span>סיסמת אפליקציה</span>
                        <div dir="ltr">•••• •••• •••• ••••</div>
                      </div>
                      <a
                        className="mock-link"
                        href="https://myaccount.google.com/apppasswords"
                        target="_blank"
                        rel="noreferrer"
                      >
                        יצירת סיסמת אפליקציה ב-Google <ExternalLink size={12} />
                      </a>
                    </>
                  ) : previewTab === 1 ? (
                    <>
                      <div className="mock-choice is-active">
                        <strong>Gemini בדפדפן Chrome</strong>
                        <small>התחברות חינמית ללא API Key</small>
                      </div>
                      <div className="mock-choice">
                        <strong>Gemini API Key</strong>
                        <small>קישור ישיר ל-Google AI Studio</small>
                      </div>
                      <a
                        className="mock-link"
                        href="https://aistudio.google.com/app/apikey"
                        target="_blank"
                        rel="noreferrer"
                      >
                        פתיחת דף יצירת API Key <ExternalLink size={12} />
                      </a>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="mock-check"
                        onClick={() => setAutoWin((v) => !v)}
                      >
                        <span className={autoWin ? "is-checked" : ""}>
                          {autoWin && <Check size={12} />}
                        </span>
                        <span>הפעל אוטומטית עם Windows</span>
                      </button>
                      <div className="mock-check is-static">
                        <span className="is-checked">
                          <Check size={12} />
                        </span>
                        <span>סמל קבוע ליד השעון</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </aside>
          </div>

          <div className="share-bar corner-accent">
            <div className="share-text">
              <Monitor size={18} />
              <span>רוצים לבדוק את קוד המקור ב-GitHub, להוריד ישירות או לשתף את הדף?</span>
            </div>
            <RadialShareMenu
              siteUrl={SITE_URL}
              githubUrl={GITHUB_REPO_URL}
              onDirectWizard={scrollToCreator}
            />
          </div>
        </section>

        {/* FEATURES */}
        <section id="features" className="section-wrap">
          <div className="section-header">
            <span className="section-kicker">03 / מה יש בפנים</span>
            <h2>הבוט זוכר את ההקשר ונשאר רק במחשב שלך</h2>
          </div>

          <div className="features-grid">
            <article className="feat-card corner-accent">
              <MessageCircle size={20} />
              <h3>זוכר המשך שיחה במייל</h3>
              <p>
                כל שרשור ממשיך מאיפה שעצר, מופרד לפי כתובת שולח. רוצים שיחה חדשה?
                מוסיפים <kbd>0</kbd> לקוד או שולחים <kbd>/new</kbd>.
              </p>
            </article>

            <article className="feat-card corner-accent">
              <LockKeyhole size={20} />
              <h3>הצפנת Windows DPAPI</h3>
              <p>
                סיסמת האפליקציה של Gmail ומפתח ה-API לעולם לא עוזבים את החשבון
                שלך ב-Windows.
              </p>
            </article>

            <article className="feat-card corner-accent">
              <Code2 size={20} />
              <h3>קוד נקי ו-Chrome משופר</h3>
              <p>
                תיקון טעינת הפייתון המוטמע וייצוב הדפדפן הרקע מונעים תקיעות והפלת
                שירות אחרי ההתקנה.
              </p>
            </article>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="section-wrap">
          <div className="section-header">
            <span className="section-kicker">04 / תשובות קצרות</span>
            <h2>שאלות נפוצות</h2>
          </div>

          <div className="faq-list">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className={`faq-item corner-accent ${isOpen ? "is-open" : ""}`}>
                  <button
                    type="button"
                    className="faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                  >
                    <span>{item.q}</span>
                    <span className="faq-plus" aria-hidden="true">
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen && <div className="faq-panel">{item.a}</div>}
                </div>
              );
            })}
          </div>
        </section>

        {/* CLOSING */}
        <section className="closing-section corner-accent">
          <div className="closing-badge">
            <ShieldCheck size={16} />
            <span>ללא שרת מתווך · מופעל אצלך במחשב</span>
          </div>
          <h2>המייל הבא שלך כבר יקבל תשובה חכמה</h2>
          <p>בחרו מסלול הגדרה והורידו את האשף המשודרג ל-Windows.</p>
          <div className="closing-actions">
            <VenomActionButton
              doneLabel="YosMailAI-Setup.exe הורד!"
              onAction={handleDirectWizardDownload}
            >
              <Sparkles size={17} />
              <span>הורד את YosmailAI! ({packageSize})</span>
            </VenomActionButton>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <YosMailLogo variant="nav" />
          <div className="footer-credit">
            <span>בנוי ומתוחזק על ידי</span>
            <YosMailLogo variant="company" />
          </div>
          <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer">
            GitHub Repository
          </a>
        </div>
      </footer>
    </div>
  );
}
