using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MailAI {
 static class Program {
  static string ReadPackage(string path) {
   try {
    using (var f = File.OpenRead(path)) {
     if (f.Length < 12) return "";
     f.Seek(-12, SeekOrigin.End);
     using (var b = new BinaryReader(f)) {
      int length = b.ReadInt32();
      if (Encoding.ASCII.GetString(b.ReadBytes(8)) != "MAILAI13" || length < 2 || length > 4096 || f.Length < length + 12) return "";
      f.Seek(-12 - length, SeekOrigin.End);
      return Convert.ToBase64String(b.ReadBytes(length));
     }
    }
   } catch {
    return "";
   }
  }

  [STAThread]
  static void Main(string[] args) {
   bool created;
   using (var m = new Mutex(true, "Local\\MailAIControlV1", out created)) {
    if (!created) {
     MessageBox.Show("YosmailAI כבר פתוח ליד השעון של Windows.", "YosmailAI!");
     return;
    }
    Application.EnableVisualStyles();
    Application.SetCompatibleTextRenderingDefault(false);
    string code = "2468", setup = "";
    bool bg = false;
    string layoutTest = "";
    for (int i = 0; i < args.Length; i++) {
     if (args[i] == "--code" && i + 1 < args.Length && Regex.IsMatch(args[i + 1], "^[0-9]{4}$")) code = args[i + 1];
     if (args[i] == "--background") bg = true;
     if (args[i] == "--layout-test" && i + 1 < args.Length) layoutTest = args[i + 1];
     if (args[i] == "--package" && i + 1 < args.Length) setup = ReadPackage(args[i + 1]);
     if (args[i] == "--setup" && i + 1 < args.Length) setup = args[i + 1];
     if (args[i] == "--setup-file" && i + 1 < args.Length && File.Exists(args[i + 1]) && new FileInfo(args[i + 1]).Length <= 4096)
      setup = Convert.ToBase64String(File.ReadAllBytes(args[i + 1]));
    }
    var form = new MainForm(code, bg, setup);
    if (layoutTest != "") form.Shown += (sender, e) => form.LayoutSmokeTest(layoutTest);
    Application.Run(form);
   }
  }
 }

 class Card : Panel {
  public Card() {
   DoubleBuffered = true;
   BackColor = Color.FromArgb(26, 29, 36);
  }
  protected override void OnPaint(PaintEventArgs e) {
   e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
   var r = new Rectangle(0, 0, Width - 1, Height - 1);
   using (var grad = new LinearGradientBrush(r, Color.FromArgb(110, 44, 156, 146), Color.FromArgb(110, 37, 88, 148), 25f))
   using (var pen = new Pen(grad, 1.2f))
    e.Graphics.DrawRectangle(pen, r);
   base.OnPaint(e);
  }
 }

 class Tick : CheckBox {
  public Tick() {
   SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
   Cursor = Cursors.Hand;
   Font = new Font("Segoe UI", 11);
   AccessibleRole = AccessibleRole.CheckButton;
  }
  protected override void OnPaint(PaintEventArgs e) {
   e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
   var r = new Rectangle(Width - 34, 18, 24, 24);
   using (var brush = new SolidBrush(Checked ? MainForm.Mint : Color.FromArgb(28, 32, 39)))
    e.Graphics.FillRectangle(brush, r);
   using (var pen = new Pen(Color.FromArgb(62, 72, 86)))
    e.Graphics.DrawRectangle(pen, r);
   if (Checked)
    using (var p = new Pen(Color.FromArgb(245, 248, 250), 2.5f))
     e.Graphics.DrawLines(p, new[] { new Point(Width - 29, 30), new Point(Width - 23, 35), new Point(Width - 15, 24) });
   TextRenderer.DrawText(e.Graphics, Text, Font, new Rectangle(0, 0, Width - 47, Height), ForeColor, TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.WordBreak);
   if (Focused) ControlPaint.DrawFocusRectangle(e.Graphics, ClientRectangle);
  }
 }

 class MainForm : Form {
  public static Color Mint = Color.FromArgb(44, 156, 146);
  static Color AccentBlue = Color.FromArgb(37, 88, 148);
  static Color Bg = Color.FromArgb(18, 20, 23), White = Color.FromArgb(243, 244, 246), Muted = Color.FromArgb(156, 163, 175);

  readonly string app = AppDomain.CurrentDomain.BaseDirectory;
  readonly string data = Environment.GetEnvironmentVariable("MAILAI_DATA") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MailAI", "Data");
  readonly bool staging = Environment.GetEnvironmentVariable("MAILAI_SETUP_STAGE") == "1";

  Dictionary<string, object> cfg = new Dictionary<string, object>();
  JavaScriptSerializer json = new JavaScriptSerializer();

  FlowLayoutPanel body = new FlowLayoutPanel(), side = new FlowLayoutPanel(), header = new FlowLayoutPanel(), footer = new FlowLayoutPanel(), canvas = new FlowLayoutPanel(), actions = new FlowLayoutPanel();
  Panel frame = new Panel(), viewport = new Panel();
  TableLayoutPanel shell = new TableLayoutPanel();
  Label brand, tagline, compactStep, title, sub, status, badge;
  PictureBox logoBox;
  Button next, back, stop;
  TextBox email, password, code, allowedSenderInput, api;
  ComboBox mode, activationModeCombo;
  CheckBox startup, shortcut;
  NotifyIcon tray;
  Process worker, checkProcess;
  bool busy = false, mailOK = false, aiOK = false, exit = false, fromWebsitePreset = false;
  int page = 0;
  DateTime launched;
  System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer(), bootRetry = new System.Windows.Forms.Timer();
  bool automaticStartup = false;
  Action<ProcessStartInfo> externalLauncher = info => Process.Start(info);

  static Image LoadLogoImage(string baseDir) {
   try {
    using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.png")) {
     if (s != null) return Image.FromStream(s);
    }
   } catch { }
   try {
    string disk = Path.Combine(baseDir, "logo.png");
    if (File.Exists(disk)) return Image.FromFile(disk);
   } catch { }
   return null;
  }

  public MainForm(string initialCode, bool background, string setup) {
   Directory.CreateDirectory(data);
   cfg["activation_mode"] = "code";
   cfg["allowed_sender"] = "";
   cfg["trigger_code"] = initialCode;
   cfg["address"] = "";
   cfg["app_password"] = "";
   cfg["backend"] = "browser";
   cfg["api_key"] = "";
   cfg["startup"] = false;
   cfg["shortcut"] = true;
   LoadSettings();

   if (setup != "") {
    try {
     var intent = json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(Convert.FromBase64String(setup)));
     string address = intent.ContainsKey("address") ? Convert.ToString(intent["address"]).Trim().ToLowerInvariant() : "";
     if (!string.IsNullOrEmpty(address)) {
      if (S("address") != address) cfg["app_password"] = "";
      foreach (string k in new[] { "address", "trigger_code", "activation_mode", "allowed_sender" }) {
       if (intent.ContainsKey(k) && intent[k] != null) cfg[k] = Convert.ToString(intent[k]);
      }
      fromWebsitePreset = true;
     }
     cfg["backend"] = "browser";
    } catch {
     MessageBox.Show("הגדרות ההורדה אינן תקינות. תוכלו להזין את הפרטים ישירות כאן באשף.", "YosmailAI!");
    }
   }

   Icon appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
   if (appIcon != null) Icon = appIcon;
   Text = "YosmailAI! 1.6.0 — העוזר האישי שלך במייל";
   BuildShell();

   tray = new NotifyIcon { Icon = appIcon ?? SystemIcons.Application, Text = "YosmailAI! — העוזר האישי שלך במייל", Visible = true };
   var menu = new ContextMenuStrip();
   menu.Items.Add("פתיחת YosmailAI!", null, (s, e) => OpenWindow());
   menu.Items.Add("עצירת הבוט", null, async (s, e) => await Stop());
   menu.Items.Add("יציאה", null, async (s, e) => { await Stop(); exit = true; Close(); });
   tray.ContextMenuStrip = menu;
   tray.DoubleClick += (s, e) => OpenWindow();

   FormClosing += (s, e) => {
    if (busy && checkProcess != null) {
     try {
      using (var kill = Process.Start(new ProcessStartInfo("taskkill.exe", "/PID " + checkProcess.Id + " /T /F") { UseShellExecute = false, CreateNoWindow = true })) {
       kill.WaitForExit(5000);
      }
     } catch { }
    }
    if (!exit && Running()) {
     e.Cancel = true;
     Hide();
     tray.ShowBalloonTip(3000, "YosmailAI!", "הבוט ממשיך לפעול ליד השעון.", ToolTipIcon.Info);
    } else {
     tray.Visible = false;
     tray.Dispose();
    }
   };

   timer.Interval = 3000;
   timer.Tick += (s, e) => RefreshStatus();
   timer.Start();

   bootRetry.Interval = 30000;
   bootRetry.Tick += async (sender, e) => {
    if (automaticStartup && !busy && !Running()) await Launch();
   };

   Render();
   Shown += async (s, e) => {
    FitWindow();
    Render();
    if (background && File.Exists(Path.Combine(data, "settings.dat"))) {
     automaticStartup = true;
     if (!staging && ValidateMail() == null) Options();
     bootRetry.Start();
     Hide();
     page = 2;
     Render();
     await Launch();
    }
   };
  }

  bool arranging = false;
  FlowLayoutPanel Stack(int padding = 0) {
   return new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, WrapContents = false, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Margin = Padding.Empty, Padding = new Padding(padding) };
  }
  Label TextLabel(string value, float size, Color color) {
   return new Label { Text = value, Font = new Font("Segoe UI", size), ForeColor = color, AutoSize = true, UseMnemonic = false, RightToLeft = RightToLeft.Yes, TextAlign = ContentAlignment.MiddleLeft, Margin = new Padding(0, 0, 0, 10) };
  }
  Button ActionButton(string value, bool primary = false) {
   var b = new Button {
    Text = value,
    AutoSize = true,
    AutoSizeMode = AutoSizeMode.GrowAndShrink,
    MinimumSize = new Size(148, 42),
    Padding = new Padding(18, 8, 18, 8),
    Font = new Font("Segoe UI", 10, FontStyle.Bold),
    BackColor = primary ? Mint : Color.FromArgb(30, 34, 42),
    ForeColor = White,
    FlatStyle = FlatStyle.Flat,
    Cursor = Cursors.Hand,
    Margin = new Padding(0, 0, 10, 0),
    UseMnemonic = false
   };
   b.FlatAppearance.BorderSize = 1;
   b.FlatAppearance.BorderColor = primary ? AccentBlue : Color.FromArgb(52, 58, 70);
   return b;
  }

  void BuildShell() {
   AutoScaleMode = AutoScaleMode.None;
   ClientSize = new Size(1100, 720);
   FormBorderStyle = FormBorderStyle.Sizable;
   MaximizeBox = MinimizeBox = true;
   MinimumSize = new Size(780, 600);
   StartPosition = FormStartPosition.CenterScreen;
   BackColor = Bg;
   ForeColor = White;
   Font = new Font("Segoe UI", 10);

   shell.Dock = DockStyle.Fill;
   shell.ColumnCount = 2;
   shell.RowCount = 1;
   shell.Margin = Padding.Empty;
   shell.Padding = Padding.Empty;
   shell.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
   shell.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 224));
   shell.RowStyles.Add(new RowStyle(SizeType.Percent, 100));

   frame.Dock = DockStyle.Fill;
   side.Dock = DockStyle.Fill;
   frame.Margin = side.Margin = Padding.Empty;
   side.BackColor = Color.FromArgb(22, 25, 31);
   side.Width = 224;
   side.FlowDirection = FlowDirection.TopDown;
   side.WrapContents = false;
   side.Padding = new Padding(20, 26, 20, 20);
   side.AutoScroll = true;

   shell.Controls.Add(frame, 0, 0);
   shell.Controls.Add(side, 1, 0);
   Controls.Add(shell);

   header.FlowDirection = FlowDirection.LeftToRight;
   header.WrapContents = false;
   header.AutoSize = true;
   header.AutoSizeMode = AutoSizeMode.GrowAndShrink;
   header.Dock = DockStyle.Top;
   header.BackColor = Color.FromArgb(21, 24, 29);
   header.Padding = new Padding(28, 14, 28, 12);

   var brandGroup = Stack();
   Image logoImg = LoadLogoImage(app);
   if (logoImg != null) {
    logoBox = new PictureBox { Image = logoImg, SizeMode = PictureBoxSizeMode.Zoom, Size = new Size(170, 52), BackColor = Color.Transparent, Margin = new Padding(0, 0, 0, 2) };
    brandGroup.Controls.Add(logoBox);
    brand = TextLabel("YosmailAI!", 14, White);
    brand.Visible = false;
    tagline = TextLabel("הבינה שלך. בתיבה שלך.", 8, Muted);
    tagline.Margin = Padding.Empty;
    brandGroup.Controls.Add(tagline);
   } else {
    brand = TextLabel("YosmailAI!", 19, White);
    brand.RightToLeft = RightToLeft.No;
    brand.TextAlign = ContentAlignment.MiddleLeft;
    brand.Margin = new Padding(0, 0, 0, 3);
    tagline = TextLabel("YOUR AI. YOUR INBOX.", 7, Muted);
    tagline.RightToLeft = RightToLeft.No;
    tagline.Margin = Padding.Empty;
    brandGroup.Controls.AddRange(new Control[] { brand, tagline });
   }

   header.Controls.Add(brandGroup);
   compactStep = TextLabel("", 9.5f, Mint);
   compactStep.Margin = new Padding(24, 16, 0, 0);
   header.Controls.Add(compactStep);

   footer.FlowDirection = FlowDirection.TopDown;
   footer.WrapContents = false;
   footer.AutoSize = true;
   footer.AutoSizeMode = AutoSizeMode.GrowAndShrink;
   footer.Padding = new Padding(28, 10, 28, 16);
   footer.Dock = DockStyle.Bottom;
   footer.BackColor = Color.FromArgb(20, 23, 28);

   status = TextLabel("", 9.5f, Muted);
   status.MinimumSize = new Size(0, 22);
   actions.FlowDirection = FlowDirection.LeftToRight;
   actions.WrapContents = true;
   actions.AutoSize = true;
   actions.AutoSizeMode = AutoSizeMode.GrowAndShrink;
   actions.Margin = Padding.Empty;

   next = ActionButton("בדיקת חיבור ←", true);
   next.Click += async (sender, e) => await Next();
   back = ActionButton("חזרה");
   back.Click += (sender, e) => { if (!busy && page > 0) { Sync(); page--; Render(); } };
   stop = ActionButton("עצור בוט");
   stop.Click += async (sender, e) => await Stop();

   actions.Controls.AddRange(new Control[] { next, back, stop });
   footer.Controls.AddRange(new Control[] { status, actions });

   viewport.Dock = DockStyle.Fill;
   viewport.AutoScroll = true;
   canvas = Stack();
   canvas.Dock = DockStyle.Top;
   canvas.Padding = new Padding(28, 14, 28, 22);
   body = Stack();
   title = TextLabel("", 19, White);
   sub = TextLabel("", 10, Muted);
   sub.Margin = new Padding(0, 0, 0, 18);
   canvas.Controls.AddRange(new Control[] { title, sub, body });
   viewport.Controls.Add(canvas);

   frame.Controls.Add(viewport);
   frame.Controls.Add(footer);
   frame.Controls.Add(header);

   badge = TextLabel("", 22, Mint);
   Resize += (sender, e) => LayoutShell();
   viewport.SizeChanged += (sender, e) => LayoutShell();
   DpiChanged += (sender, e) => { Sync(); Render(); };
  }

  void FitWindow() {
   var area = Screen.FromControl(this).WorkingArea;
   MinimumSize = new Size(Math.Min(780, area.Width - 32), Math.Min(600, area.Height - 32));
   Size = new Size(Math.Min(1120, area.Width - 48), Math.Min(760, area.Height - 48));
   Location = new Point(area.Left + (area.Width - Width) / 2, area.Top + (area.Height - Height) / 2);
   LayoutShell();
  }

  void Stretch(Control parent, int width) {
   foreach (Control c in parent.Controls) {
    if (ReferenceEquals(c, logoBox)) continue;
    int available = Math.Max(100, width - c.Margin.Horizontal);
    var label = c as Label;
    if (label != null) {
     label.MaximumSize = new Size(available, 0);
     label.MinimumSize = new Size(available, 0);
    } else if (c is Panel) {
     c.Width = available;
     Stretch(c, available - c.Padding.Horizontal);
    } else if (c is CheckBox) {
     c.MaximumSize = new Size(available, 0);
    } else {
     c.Width = available;
    }
   }
  }

  void LayoutShell() {
   if (arranging || title == null || next == null) return;
   arranging = true;
   try {
    side.Visible = ClientSize.Width >= 1000;
    shell.ColumnStyles[1].Width = side.Visible ? 224 : 0;
    shell.PerformLayout();
    frame.PerformLayout();
    Stretch(side, side.ClientSize.Width - side.Padding.Horizontal - SystemInformation.VerticalScrollBarWidth);
    int available = Math.Max(240, viewport.ClientSize.Width - canvas.Padding.Horizontal - SystemInformation.VerticalScrollBarWidth);
    Stretch(canvas, available);
    canvas.Width = Math.Max(1, viewport.ClientSize.Width - SystemInformation.VerticalScrollBarWidth);
    status.MaximumSize = new Size(Math.Max(240, footer.ClientSize.Width - footer.Padding.Horizontal), 0);
    actions.MaximumSize = new Size(Math.Max(240, footer.ClientSize.Width - footer.Padding.Horizontal), 0);
    canvas.PerformLayout();
    footer.PerformLayout();
   } finally {
    arranging = false;
   }
  }

  string S(string k) { return cfg.ContainsKey(k) ? Convert.ToString(cfg[k]) : ""; }
  bool B(string k) { return cfg.ContainsKey(k) && Convert.ToBoolean(cfg[k]); }

  TextBox Input(string label, string value, bool secret = false) {
   var group = Stack();
   group.Margin = new Padding(0, 0, 0, 14);
   group.Controls.Add(TextLabel(label, 9.5f, Muted));
   var card = new Card { Padding = new Padding(12, 9, 12, 9), Margin = Padding.Empty };
   var input = new TextBox { Text = value, BorderStyle = BorderStyle.None, BackColor = card.BackColor, ForeColor = White, Font = new Font("Segoe UI", 10.5f), UseSystemPasswordChar = secret, RightToLeft = RightToLeft.No, Dock = DockStyle.Fill };
   card.Height = input.PreferredHeight + card.Padding.Vertical;
   card.Controls.Add(input);
   group.Controls.Add(card);
   body.Controls.Add(group);
   return input;
  }

  const string AppPasswordPage = "https://myaccount.google.com/apppasswords";
  const string TwoStepPage = "https://myaccount.google.com/signinoptions/two-step-verification";
  const string ApiKeyPage = "https://aistudio.google.com/app/apikey";
  const string AppPasswordHelp = "https://support.google.com/accounts/answer/185833?hl=iw";

  string AppPasswordTarget() { return AppPasswordPage; }

  ProcessStartInfo ExternalStart(string target) {
   var uri = new Uri(target);
   if (uri.Scheme != "https" || !uri.Host.EndsWith(".google.com", StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException("Unexpected link destination");
   foreach (var folder in new[] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) }) {
    var chrome = Path.Combine(folder, "Google", "Chrome", "Application", "chrome.exe");
    if (File.Exists(chrome)) return new ProcessStartInfo(chrome, "--new-window \"" + target + "\"") { UseShellExecute = false };
   }
   return new ProcessStartInfo(target) { UseShellExecute = true };
  }

  void Link(string label, string url) {
   bool appPassword = new Uri(url).AbsolutePath == "/apppasswords";
   var button = ActionButton(label);
   button.Name = appPassword ? "app-password-link" : "external-link";
   button.ForeColor = Mint;
   button.Margin = new Padding(0, 0, 0, 12);
   button.Click += (sender, e) => {
    string target = appPassword ? AppPasswordTarget() : url;
    try { externalLauncher(ExternalStart(target)); }
    catch { MessageBox.Show(appPassword ? AppPasswordPage : target, "YosmailAI! — פתיחת קישור Google"); }
   };
   body.Controls.Add(button);
  }

  CheckBox Preference(string text, bool value) {
   var box = new CheckBox { Text = text, Checked = value, AutoSize = true, ForeColor = White, Font = new Font("Segoe UI", 10), RightToLeft = RightToLeft.Yes, FlatStyle = FlatStyle.Standard, UseMnemonic = false, Margin = new Padding(0, 0, 0, 16) };
   body.Controls.Add(box);
   return box;
  }

  void Render() {
   body.SuspendLayout();
   while (body.Controls.Count > 0) {
    var old = body.Controls[0];
    body.Controls.Remove(old);
    old.Dispose();
   }
   side.Controls.Clear();
   email = password = code = allowedSenderInput = api = null;
   mode = activationModeCombo = null;
   startup = shortcut = null;
   back.Visible = page > 0;
   back.Enabled = next.Enabled = !busy;
   stop.Visible = Running();
   status.Text = "";

   compactStep.Text = new[] { "שלב 1 מתוך 3 · הגדרות ומייל", "שלב 2 מתוך 3 · חיבור הבינה", "שלב 3 מתוך 3 · סיום והפעלה" }[page];
   side.Controls.Add(TextLabel("הבינה שלך.\nבתיבה שלך.", 20, White));
   side.Controls.Add(TextLabel("מגדירים פעם אחת.\nממשיכים פשוט לשלוח מייל.", 9.5f, Muted));
   for (int i = 0; i < 3; i++) {
    var label = TextLabel((i + 1) + " · " + new[] { "הגדרות ומייל", "חיבור הבינה", "התקנה והפעלה" }[i], 10, i == page ? Mint : Muted);
    label.Margin = new Padding(0, 12, 0, 10);
    side.Controls.Add(label);
   }
   side.Controls.Add(TextLabel(S("activation_mode") == "sender" ? "שולח מורשה" : "הקוד האישי שלך", 9, Muted));
   badge = TextLabel(S("activation_mode") == "sender" ? "ללא קוד" : S("trigger_code"), 22, Mint);
   side.Controls.Add(badge);
   Stretch(side, side.Width - side.Padding.Horizontal - SystemInformation.VerticalScrollBarWidth);

   if (page == 0) {
    title.Text = fromWebsitePreset ? "הפרטים מהאתר נטענו — נשאר רק לחבר." : "מגדירים ומחברים את התיבה שלך.";
    sub.Text = "אפשר לערוך כאן את כתובת הבוט, שיטת ההפעלה (קוד או מייל מורשה) וסיסמת האפליקציה של Google.";

    body.Controls.Add(TextLabel("שיטת הפעלת הבוט", 9.5f, Muted));
    activationModeCombo = new ComboBox {
     DropDownStyle = ComboBoxStyle.DropDownList,
     BackColor = Color.FromArgb(26, 29, 36),
     ForeColor = White,
     Font = new Font("Segoe UI", 10.5f),
     RightToLeft = RightToLeft.Yes,
     Margin = new Padding(0, 0, 0, 14)
    };
    activationModeCombo.Items.AddRange(new object[] { "קוד אישי (4 ספרות בכל הודעה)", "רק ממייל מורשה ספציפי (ללא קוד)" });
    activationModeCombo.SelectedIndex = S("activation_mode") == "sender" ? 1 : 0;
    activationModeCombo.SelectedIndexChanged += (sender, e) => {
     Sync();
     cfg["activation_mode"] = activationModeCombo.SelectedIndex == 1 ? "sender" : "code";
     Render();
    };
    body.Controls.Add(activationModeCombo);

    if (S("activation_mode") == "sender") {
     allowedSenderInput = Input("כתובת המייל המורשית להפעיל את הבוט (לדוגמה שלך)", S("allowed_sender"));
    } else {
     code = Input("קוד ההפעלה האישי (4 ספרות)", S("trigger_code"));
    }

    email = Input("כתובת Gmail שתשמש את הבוט", S("address"));
    password = Input("סיסמת אפליקציה של Google (16 תווים ללא רווחים)", S("app_password"), true);

    Link("יצירת סיסמת אפליקציה ב-Google (טוקן מייל) ↗", AppPasswordPage);
    Link("הפעלת אימות דו-שלבי (חובה אם המסך חסום) ↗", TwoStepPage);
    body.Controls.Add(TextLabel("שימו לב: סיסמת אפליקציה אינה הסיסמה הרגילה של החשבון. צריך אימות דו-שלבי פעיל.", 9, Muted));
    Link("הסבר רשמי של Google ↗", AppPasswordHelp);
    next.Text = "בדיקת מייל והמשך ←";
   } else if (page == 1) {
    title.Text = "מחברים את מנוע ה-Gemini.";
    sub.Text = "בוחרים בין התחברות לדפדפן Chrome (חינמי, ללא מפתח) לבין חיבור ישיר עם מפתח API.";
    body.Controls.Add(TextLabel("מסלול החיבור", 9.5f, Muted));
    mode = new ComboBox {
     DropDownStyle = ComboBoxStyle.DropDownList,
     BackColor = Color.FromArgb(26, 29, 36),
     ForeColor = White,
     Font = new Font("Segoe UI", 10.5f),
     RightToLeft = RightToLeft.Yes,
     Margin = new Padding(0, 0, 0, 18)
    };
    mode.Items.AddRange(new object[] { "Gemini בדפדפן — ללא מפתח API", "Gemini API — עם המפתח שלך" });
    mode.SelectedIndex = S("backend") == "api" ? 1 : 0;
    mode.SelectedIndexChanged += (sender, e) => {
     Sync();
     cfg["backend"] = mode.SelectedIndex == 1 ? "api" : "browser";
     aiOK = false;
     Render();
    };
    body.Controls.Add(mode);

    if (S("backend") == "api") {
     api = Input("מפתח Gemini API", S("api_key"), true);
     Link("יצירת מפתח / טוקן ב-Google AI Studio ↗", ApiKeyPage);
     body.Controls.Add(TextLabel("המפתח נשמר מוצפן במחשב שלך בלבד (DPAPI).", 9, Muted));
    } else {
     var login = ActionButton("פתיחת Gemini והתחברות ב-Chrome ↗", true);
     login.Click += async (sender, e) => await ConnectBrowser();
     body.Controls.Add(login);
     body.Controls.Add(TextLabel("1. לחץ על הכפתור והתחבר לחשבון Google ב-Chrome שנפתח.\n2. חכה שיופיע תיבת הכתיבה של Gemini — החלון יזהה לבד וייסגר.\n3. אפשר ללחוץ מיד על 'התקן והפעל'.", 9.5f, Muted));
    }
    next.Text = "בדיקה והמשך ←";
   } else {
    title.Text = Running() ? "YosmailAI! פועל בתיבה שלך." : "הכל מחובר ומאומת — אפשר להפעיל.";
    sub.Text = S("activation_mode") == "sender" ? "הבוט יענה להודעות המגיעות מהשולח המורשה בלבד." : "כל מייל שמכיל את הקוד האישי שלך ייענה אוטומטית על ידי הבוט.";
    startup = Preference("הפעלת הבוט אוטומטית עם הפעלת Windows", B("startup"));
    shortcut = Preference("שמירת קיצור דרך בשולחן העבודה", B("shortcut"));
    body.Controls.Add(TextLabel("כתובת הבוט: " + S("address"), 11, White));
    body.Controls.Add(TextLabel(S("activation_mode") == "sender" ? "שולח מורשה: " + S("allowed_sender") : "דוגמה להודעה: תסכם לי את המייל הזה " + S("trigger_code"), 10, Mint));
    body.Controls.Add(TextLabel(S("activation_mode") == "sender" ? "שיחה חדשה: /new" : "איפוס לשיחה חדשה: " + S("trigger_code") + "0", 10, Muted));
    next.Text = Running() ? "הבוט פועל" : staging ? "התקן והפעל ✦" : "הרץ את הבוט ✦";
    next.Enabled = !busy && !Running();
   }
   body.ResumeLayout(true);
   LayoutShell();
  }

  public void LayoutSmokeTest(string directory) {
   Directory.CreateDirectory(directory);
   var errors = new List<string>();
   for (int stage = 0; stage < 3; stage++) {
    page = stage;
    Render();
    foreach (var size in new[] { new Size(1120, 760), new Size(820, 640) }) {
     Size = size;
     for (int n = 0; n < 4; n++) { LayoutShell(); Application.DoEvents(); }
     CheckOverlap(shell, errors);
     CheckWidths(shell, errors);
     if (viewport.HorizontalScroll.Visible) errors.Add("Horizontal scrollbar " + size + " page " + stage);
     using (var bitmap = new Bitmap(Width, Height)) {
      DrawToBitmap(bitmap, new Rectangle(0, 0, Width, Height));
      bitmap.Save(Path.Combine(directory, "page-" + stage + "-" + size.Width + ".png"));
     }
    }
   }
   CheckStartupAndLink(errors);
   File.WriteAllText(Path.Combine(directory, "layout-result.json"), json.Serialize(new { errors = errors }));
   Environment.ExitCode = errors.Count == 0 ? 0 : 1;
   exit = true;
   Close();
  }

  void CheckStartupAndLink(List<string> errors) {
   page = 0;
   Render();
   var opened = new List<ProcessStartInfo>();
   externalLauncher = info => opened.Add(info);
   foreach (Control c in body.Controls) if (c.Name == "app-password-link") ((Button)c).PerformClick();
   if (opened.Count != 1) errors.Add("App password button did not invoke browser");
   else {
    var launch = opened[0];
    string destination = launch.UseShellExecute ? launch.FileName : launch.Arguments;
    if (!destination.Contains(AppPasswordPage)) errors.Add("Incorrect app password link");
    if (!launch.UseShellExecute && !launch.Arguments.StartsWith("--new-window ")) errors.Add("Missing new-window browser argument");
   }
   cfg["app_password"] = "abcdefghijklmnop";
   cfg["startup"] = true;
   cfg["shortcut"] = false;
   Save();
   using (var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")) {
    object previous = key.GetValue("MailAI");
    try {
     Options();
     string expected = "\"" + Application.ExecutablePath + "\" --background";
     if (Convert.ToString(key.GetValue("MailAI")) != expected) errors.Add("Invalid Windows startup command");
     cfg["startup"] = false;
     Options();
     if (key.GetValue("MailAI") != null) errors.Add("Cannot disable Windows startup");
    } finally {
     if (previous == null) key.DeleteValue("MailAI", false);
     else key.SetValue("MailAI", previous);
     cfg["startup"] = true;
     Save();
    }
   }
  }

  void CheckWidths(Control parent, List<string> errors) {
   foreach (Control c in parent.Controls) {
    if (!c.Visible) continue;
    if (c.Right > parent.ClientSize.Width - parent.Padding.Right + 1)
     errors.Add("Width overflow: " + c.GetType().Name + " in " + parent.GetType().Name);
    if (c is Panel) CheckWidths(c, errors);
   }
  }

  void CheckOverlap(Control parent, List<string> errors) {
   for (int i = 0; i < parent.Controls.Count; i++) {
    var a = parent.Controls[i];
    if (!a.Visible) continue;
    for (int j = i + 1; j < parent.Controls.Count; j++) {
     var b = parent.Controls[j];
     if (b.Visible && a.Bounds.IntersectsWith(b.Bounds)) errors.Add(parent.GetType().Name + ": " + a.Text + " / " + b.Text);
    }
    if (a is Panel) CheckOverlap(a, errors);
   }
  }

  void Sync() {
   if (email != null) {
    string address = email.Text.Trim().ToLowerInvariant();
    if (S("address") != address) mailOK = false;
    cfg["address"] = address;
   }
   if (code != null) cfg["trigger_code"] = code.Text.Trim();
   if (allowedSenderInput != null) cfg["allowed_sender"] = allowedSenderInput.Text.Trim().ToLowerInvariant();
   if (password != null) {
    string pass = password.Text.Replace(" ", "").Trim();
    if (S("app_password") != pass) mailOK = false;
    cfg["app_password"] = pass;
   }
   if (api != null) {
    if (S("api_key") != api.Text.Trim()) aiOK = false;
    cfg["api_key"] = api.Text.Trim();
   }
   if (startup != null) {
    cfg["startup"] = startup.Checked;
    cfg["shortcut"] = shortcut.Checked;
   }
   badge.Text = S("activation_mode") == "sender" ? "ללא קוד" : S("trigger_code");
  }

  void Save() {
   var encrypted = ProtectedData.Protect(Encoding.UTF8.GetBytes(json.Serialize(cfg)), null, DataProtectionScope.CurrentUser);
   string temp = Path.Combine(data, "settings.tmp"), path = Path.Combine(data, "settings.dat");
   File.WriteAllBytes(temp, encrypted);
   if (File.Exists(path)) File.Delete(path);
   File.Move(temp, path);
  }

  void LoadSettings() {
   try {
    string path = Path.Combine(data, "settings.dat");
    if (!File.Exists(path)) return;
    var raw = ProtectedData.Unprotect(File.ReadAllBytes(path), null, DataProtectionScope.CurrentUser);
    foreach (var pair in json.Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(raw))) cfg[pair.Key] = pair.Value;
   } catch {
    MessageBox.Show("לא ניתן לפתוח את ההגדרות הקודמות. אפשר להתחבר מחדש.", "YosmailAI!");
   }
  }

  string ValidateMail() {
   if (S("activation_mode") == "sender" && !Regex.IsMatch(S("allowed_sender"), @"^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$"))
    return "יש להזין כתובת מייל תקינה לשולח המורשה.";
   if (!Regex.IsMatch(S("address"), @"^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$"))
    return "יש להזין כתובת Gmail תקינה של הבוט.";
   if (!Regex.IsMatch(S("app_password"), "^[A-Za-z0-9]{16}$"))
    return "יש להזין סיסמת אפליקציה בת 16 תווים (ללא רווחים), ולא את הסיסמה הרגילה.";
   if (S("activation_mode") != "sender" && !Regex.IsMatch(S("trigger_code"), "^[0-9]{4}$"))
    return "קוד ההפעלה צריך להכיל בדיוק 4 ספרות באנגלית (לדוגמה 2468).";
   return null;
  }

  void Busy(bool on, string message) {
   if (IsDisposed || Disposing) return;
   busy = on;
   next.Enabled = back.Enabled = body.Enabled = !on;
   UseWaitCursor = on;
   status.ForeColor = Muted;
   status.Text = message;
  }

  async Task<bool> Check(string flag) {
   Save();
   return await Task.Run(() => {
    var info = new ProcessStartInfo(Path.Combine(app, "python", "python.exe"), "\"" + Path.Combine(app, "mailai.py") + "\" " + flag) {
     UseShellExecute = false,
     CreateNoWindow = true,
     RedirectStandardOutput = true,
     RedirectStandardError = true,
     WorkingDirectory = app
    };
    using (var p = Process.Start(info)) {
     checkProcess = p;
     var stdout = p.StandardOutput.ReadToEndAsync();
     var stderr = p.StandardError.ReadToEndAsync();
     if (!p.WaitForExit(flag == "--wait-login" ? 620000 : 110000)) {
      p.Kill();
      p.WaitForExit();
      return false;
     }
     Task.WaitAll(stdout, stderr);
     checkProcess = null;
     return p.ExitCode == 0 && stdout.Result.Contains(flag == "--check-mail" ? "MAIL_OK" : "AI_OK");
    }
   });
  }

  async Task Next() {
   if (busy || Running()) return;
   Sync();
   string error = ValidateMail();
   if (error != null) { status.Text = error; return; }
   try {
    if (page == 0) {
     Busy(true, "בודק התחברות ל-Gmail (ללא שליחת הודעות)...");
     mailOK = await Check("--check-mail");
     if (mailOK) {
      page = 1;
      Render();
      status.ForeColor = Mint;
      status.Text = "חיבור המייל אושר! כעת בחרו חיבור ל-Gemini.";
     } else {
      status.Text = "חיבור המייל נכשל. בדקו שהמייל וסיסמת האפליקציה (16 תווים) נכונים ושיש אינטרנט.";
     }
    } else if (page == 1) {
     if (S("backend") == "api" && S("api_key").Length < 20) {
      status.Text = "יש להזין מפתח Gemini API תקין (מהקישור ל-AI Studio).";
      return;
     }
     Busy(true, "מאמת את החיבור ל-Gemini...");
     aiOK = await Check(S("backend") == "api" ? "--check-ai" : "--wait-login");
     if (aiOK) {
      page = 2;
      Render();
     } else {
      status.Text = S("backend") == "api" ? "מפתח ה-API לא אושר. בדקו שהמפתח תקין." : "החיבור בדפדפן לא זוהה. לחצו 'פתיחת Gemini והתחברות' והשלימו התחברות.";
     }
    } else {
     await Launch();
    }
   } catch {
    status.Text = "הבדיקה נכשלה. בדקו את חיבור האינטרנט ונסו שוב.";
   } finally {
    Busy(false, status.Text);
    next.Enabled = !Running();
   }
  }

  async Task Launch() {
   if (Running()) return;
   Sync();
   string error = ValidateMail();
   if (error != null) { status.Text = error; return; }
   try {
    Busy(true, "בודק חיבורים לפני ההפעלה...");
    if (!mailOK) mailOK = await Check("--check-mail");
    if (!mailOK) {
     status.Text = "נדרש חיבור מחדש למייל.";
     if (!automaticStartup) tray.ShowBalloonTip(4000, "YosmailAI!", status.Text, ToolTipIcon.Warning);
     return;
    }
    if (!aiOK) aiOK = await Check("--check-ai");
    if (!aiOK) {
     status.Text = "נדרשת התחברות מחדש ל-Gemini.";
     if (!automaticStartup) tray.ShowBalloonTip(4000, "YosmailAI!", status.Text, ToolTipIcon.Warning);
     return;
    }
    Save();
    if (staging) {
     Environment.ExitCode = 42;
     exit = true;
     Close();
     return;
    }
    Options();
    string path = Path.Combine(data, "STOP");
    if (File.Exists(path)) File.Delete(path);
    launched = DateTime.UtcNow;
    worker = Process.Start(new ProcessStartInfo(Path.Combine(app, "python", "pythonw.exe"), "\"" + Path.Combine(app, "mailai.py") + "\" --run") {
     UseShellExecute = false,
     CreateNoWindow = true,
     WorkingDirectory = app
    });
    page = 2;
    Render();
    status.ForeColor = Mint;
    status.Text = "● הבוט פעיל כעת ובודק הודעות חדשות בתיבה!";
   } catch {
    status.Text = "ההפעלה נכשלה. נסו להתחבר מחדש.";
   } finally {
    Busy(false, status.Text);
    next.Enabled = !Running();
    stop.Visible = Running();
   }
  }

  bool Running() {
   try { return worker != null && !worker.HasExited; }
   catch { return false; }
  }

  void RefreshStatus() {
   if (busy) return;
   if (Running()) {
    string p = Path.Combine(data, "status.json");
    if (File.Exists(p) && File.GetLastWriteTimeUtc(p) >= launched && DateTime.UtcNow - File.GetLastWriteTimeUtc(p) < TimeSpan.FromSeconds(65)) {
     status.ForeColor = Mint;
     status.Text = "● YosmailAI! פעיל ובודק הודעות חדשות. אפשר למזער לחלוטין.";
    }
    stop.Visible = true;
    next.Enabled = false;
   } else if (worker != null) {
    status.Text = "הבוט נעצר. אפשר לבדוק חיבורים ולהריץ שוב.";
    next.Enabled = true;
    next.Text = "הרץ את הבוט ✦";
    stop.Visible = false;
    worker.Dispose();
    worker = null;
    mailOK = aiOK = false;
   }
  }

  async Task Stop() {
   automaticStartup = false;
   bootRetry.Stop();
   if (!Running()) return;
   status.Text = "עוצר את הבוט...";
   File.WriteAllText(Path.Combine(data, "STOP"), "stop");
   var child = worker;
   await Task.Run(() => {
    try {
     if (!child.WaitForExit(10000)) {
      using (var killer = Process.Start(new ProcessStartInfo("taskkill.exe", "/PID " + child.Id + " /T /F") { UseShellExecute = false, CreateNoWindow = true })) {
       killer.WaitForExit(5000);
      }
      if (!child.HasExited) child.Kill();
      child.WaitForExit();
     }
    } catch { }
   });
   RefreshStatus();
  }

  void Options() {
   using (var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")) {
    if (B("startup")) key.SetValue("MailAI", "\"" + Application.ExecutablePath + "\" --background");
    else key.DeleteValue("MailAI", false);
   }
   string path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "YosmailAI.lnk");
   if (B("shortcut")) {
    var type = Type.GetTypeFromProgID("WScript.Shell");
    object shell = Activator.CreateInstance(type);
    object link = type.InvokeMember("CreateShortcut", System.Reflection.BindingFlags.InvokeMethod, null, shell, new object[] { path });
    var t = link.GetType();
    t.InvokeMember("TargetPath", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { Application.ExecutablePath });
    t.InvokeMember("WorkingDirectory", System.Reflection.BindingFlags.SetProperty, null, link, new object[] { app });
    t.InvokeMember("Save", System.Reflection.BindingFlags.InvokeMethod, null, link, null);
   } else if (File.Exists(path)) File.Delete(path);
  }

  async Task ConnectBrowser() {
   try {
    Busy(true, "נפתח דפדפן Chrome — התחברו לחשבון Gemini והמתינו רגע...");
    aiOK = await Check("--wait-login");
    if (aiOK) {
     page = 2;
     Render();
     status.ForeColor = Mint;
     status.Text = "חיבור Gemini הושלם בהצלחה! אפשר להפעיל מיד.";
    } else {
     status.Text = "ההתחברות בדפדפן לא הושלמה. נסו לפתוח שוב את Chrome ולהמתין לעליית הצ'אט.";
    }
   } catch {
    status.Text = "לא ניתן לפתוח את Chrome. ודאו ש-Google Chrome מותקן או בחרו במסלול API Key.";
   } finally {
    Busy(false, status.Text);
   }
  }

  void OpenWindow() {
   Show();
   WindowState = FormWindowState.Normal;
   Activate();
  }
 }
}
