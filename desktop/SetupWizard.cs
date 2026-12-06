using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MailAISetupWizard
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [STAThread]
        private static void Main()
        {
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new WizardForm());
        }
    }

    internal sealed class RoundedButton : Control
    {
        private bool _hover;
        public Color FillColor { get; set; }
        public Color HoverColor { get; set; }
        public Color BorderColor { get; set; }
        public int CornerRadius { get; set; }

        public RoundedButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            Cursor = Cursors.Hand;
            FillColor = Color.FromArgb(44, 156, 146);
            HoverColor = Color.FromArgb(54, 176, 165);
            BorderColor = Color.FromArgb(37, 88, 148);
            CornerRadius = 10;
            ForeColor = Color.FromArgb(243, 244, 246);
            Font = new Font("Segoe UI", 10.5f, FontStyle.Bold);
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; Invalidate(); base.OnMouseLeave(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            Color bg = Parent != null ? Parent.BackColor : Color.FromArgb(18, 20, 23);
            e.Graphics.Clear(bg);

            var rect = new Rectangle(1, 1, Width - 3, Height - 3);
            using (var path = WizardForm.CreateRoundPath(rect, CornerRadius))
            {
                Color c = Enabled ? (_hover ? HoverColor : FillColor) : Color.FromArgb(36, 40, 48);
                using (var br = new SolidBrush(c)) e.Graphics.FillPath(br, path);
                if (BorderColor.A > 0)
                {
                    using (var pen = new Pen(Enabled ? BorderColor : Color.FromArgb(55, 62, 74), 1.3f))
                        e.Graphics.DrawPath(pen, path);
                }
            }
            TextRenderer.DrawText(e.Graphics, Text, Font, rect, Enabled ? ForeColor : Color.FromArgb(130, 142, 158),
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.RightToLeft);
        }
    }

    internal sealed class GlowProgressBar : Control
    {
        private int _value;
        public int Value
        {
            get { return _value; }
            set { _value = Math.Max(0, Math.Min(100, value)); Invalidate(); }
        }

        public GlowProgressBar()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.UserPaint, true);
            Height = 16;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.Clear(Parent != null ? Parent.BackColor : Color.FromArgb(18, 20, 23));

            Rectangle track = new Rectangle(0, 0, Width - 1, Height - 1);
            using (var trackPath = WizardForm.CreateRoundPath(track, Height / 2))
            using (var trackBrush = new SolidBrush(Color.FromArgb(26, 29, 36)))
            using (var borderPen = new Pen(Color.FromArgb(46, 52, 62), 1f))
            {
                e.Graphics.FillPath(trackBrush, trackPath);
                e.Graphics.DrawPath(borderPen, trackPath);
            }

            if (_value > 0)
            {
                int fillW = Math.Max(Height, (int)Math.Round((Width - 2) * (_value / 100.0)));
                Rectangle fill = new Rectangle(1, 1, fillW, Height - 3);
                using (var fillPath = WizardForm.CreateRoundPath(fill, (Height - 2) / 2))
                using (var grad = new LinearGradientBrush(fill, Color.FromArgb(44, 156, 146), Color.FromArgb(37, 88, 148), 0f))
                    e.Graphics.FillPath(grad, fillPath);
            }
        }
    }

    internal sealed class WizardForm : Form
    {
        private static readonly Color BgWindow = Color.FromArgb(18, 20, 23);
        private static readonly Color BgCard = Color.FromArgb(25, 28, 34);
        private static readonly Color BorderSubtle = Color.FromArgb(44, 49, 58);
        private static readonly Color AccentTurquoise = Color.FromArgb(44, 156, 146);
        private static readonly Color AccentTurquoiseHover = Color.FromArgb(54, 176, 165);
        private static readonly Color AccentBlue = Color.FromArgb(37, 88, 148);
        private static readonly Color TextPrimary = Color.FromArgb(243, 244, 246);
        private static readonly Color TextSecondary = Color.FromArgb(156, 163, 175);

        private readonly float _dpi;
        private long _payloadOffset = -1;
        private long _payloadLength = -1;
        private string _websiteConfigB64 = "";
        private string _websiteSummary = "";
        private bool _isInstalling;

        private readonly Panel[] _pages = new Panel[4];
        private readonly Label[] _stepPills = new Label[4];

        private TextBox _txtPath;
        private CheckBox _chkStartup;
        private CheckBox _chkStartMenu;
        private CheckBox _chkDesktop;

        private GlowProgressBar _progressBar;
        private Label _lblProgressPct;
        private Label _lblProgressStatus;
        private Label _lblProgressDetail;
        private RoundedButton _btnRetry;

        public WizardForm()
        {
            using (var g = CreateGraphics()) { _dpi = g.DpiX / 96f; }
            if (_dpi < 1f) _dpi = 1f;

            AutoScaleMode = AutoScaleMode.None;
            Text = "אשף ההתקנה — YosmailAI!";
            RightToLeft = RightToLeft.Yes;
            RightToLeftLayout = false;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = Z(820, 580);
            BackColor = BgWindow;
            ForeColor = TextPrimary;
            Font = new Font("Segoe UI", 10f);

            LoadEmbeddedIcon();
            DetectEmbeddedPackage();

            BuildHeader();
            BuildPage1Welcome();
            BuildPage2Options();
            BuildPage3Progress();
            BuildPage4Finish();

            ShowStep(1);
        }

        private int S(int px) { return (int)Math.Round(px * _dpi); }
        private Point P(int x, int y) { return new Point(S(x), S(y)); }
        private Size Z(int w, int h) { return new Size(S(w), S(h)); }

        private void LoadEmbeddedIcon()
        {
            try
            {
                using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("icon.ico"))
                {
                    if (s != null) Icon = new Icon(s);
                }
            }
            catch { }
        }

        private static Image LoadEmbeddedImage(string resourceName)
        {
            try
            {
                using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
                {
                    if (s != null) return Image.FromStream(s);
                }
            }
            catch { }
            return null;
        }

        public static GraphicsPath CreateRoundPath(Rectangle bounds, int radius)
        {
            int d = radius * 2;
            var path = new GraphicsPath();
            path.AddArc(bounds.X, bounds.Y, d, d, 180, 90);
            path.AddArc(bounds.Right - d, bounds.Y, d, d, 270, 90);
            path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
            path.AddArc(bounds.X, bounds.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }

        private void DetectEmbeddedPackage()
        {
            try
            {
                string exePath = Application.ExecutablePath;
                using (var fs = new FileStream(exePath, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    long effectiveEnd = fs.Length;

                    // 1) Optional trailing website config: [jsonBytes][int32 len]["MAILAI13"]
                    if (effectiveEnd >= 12)
                    {
                        fs.Seek(effectiveEnd - 12, SeekOrigin.Begin);
                        using (var br = new BinaryReader(fs, Encoding.UTF8, true))
                        {
                            int jsonLen = br.ReadInt32();
                            string tag = Encoding.ASCII.GetString(br.ReadBytes(8));
                            if (tag == "MAILAI13" && jsonLen >= 2 && jsonLen <= 4096 && effectiveEnd >= jsonLen + 12)
                            {
                                fs.Seek(effectiveEnd - 12 - jsonLen, SeekOrigin.Begin);
                                byte[] cfgBytes = br.ReadBytes(jsonLen);
                                _websiteConfigB64 = Convert.ToBase64String(cfgBytes);
                                _websiteSummary = Encoding.UTF8.GetString(cfgBytes);
                                effectiveEnd = effectiveEnd - 12 - jsonLen;
                            }
                        }
                    }

                    // 2) Required payload zip footer before optional config: [zipBytes][uint64 zipLen]["LSTPKG01"]
                    if (effectiveEnd >= 16)
                    {
                        fs.Seek(effectiveEnd - 16, SeekOrigin.Begin);
                        byte[] footer = new byte[16];
                        fs.Read(footer, 0, 16);
                        string magic = Encoding.ASCII.GetString(footer, 8, 8);
                        if (magic == "LSTPKG01")
                        {
                            long zipLen = BitConverter.ToInt64(footer, 0);
                            if (zipLen > 0 && zipLen < effectiveEnd - 16)
                            {
                                _payloadLength = zipLen;
                                _payloadOffset = effectiveEnd - 16 - zipLen;
                            }
                        }
                    }
                }
            }
            catch { }
        }

        private Panel CreateCard(int x, int y, int w, int h)
        {
            var card = new Panel
            {
                Location = P(x, y),
                Size = Z(w, h),
                BackColor = BgCard
            };
            card.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                var r = new Rectangle(0, 0, card.Width - 1, card.Height - 1);
                using (var p = CreateRoundPath(r, S(14)))
                using (var grad = new LinearGradientBrush(r, Color.FromArgb(125, 44, 156, 146), Color.FromArgb(125, 37, 88, 148), 35f))
                using (var pen = new Pen(grad, 1.3f))
                {
                    e.Graphics.DrawPath(pen, p);
                }
            };
            return card;
        }

        private void BuildHeader()
        {
            var topBar = new Panel
            {
                Location = P(0, 0),
                Size = Z(820, 74),
                BackColor = Color.FromArgb(22, 25, 31)
            };
            topBar.Paint += (s, e) =>
            {
                using (var pen = new Pen(BorderSubtle, 1f))
                    e.Graphics.DrawLine(pen, 0, topBar.Height - 1, topBar.Width, topBar.Height - 1);
            };

            var topLogo = new PictureBox
            {
                Location = P(618, 12),
                Size = Z(176, 50),
                SizeMode = PictureBoxSizeMode.Zoom,
                BackColor = Color.Transparent,
                Image = LoadEmbeddedImage("logo.png")
            };
            topBar.Controls.Add(topLogo);

            string[] names = { "1. ברוכים הבאים", "2. תיקייה והעדפות", "3. התקנה", "4. הפעלת הבוט" };
            int pillW = 112;
            int gap = 8;
            int startX = 24;
            for (int i = 0; i < 4; i++)
            {
                int visualIdx = 3 - i;
                var lbl = new Label
                {
                    Text = names[visualIdx],
                    Font = new Font("Segoe UI", 8.5f, FontStyle.Bold),
                    Location = P(startX + i * (pillW + gap), 23),
                    Size = Z(pillW, 28),
                    TextAlign = ContentAlignment.MiddleCenter,
                    ForeColor = TextSecondary,
                    BackColor = Color.FromArgb(30, 34, 42)
                };
                _stepPills[visualIdx] = lbl;
                topBar.Controls.Add(lbl);
            }
            Controls.Add(topBar);
        }

        private void BuildPage1Welcome()
        {
            var page = new Panel { Location = P(0, 74), Size = Z(820, 506), BackColor = BgWindow };
            var heroCard = CreateCard(30, 24, 760, 384);

            var iconPic = new PictureBox
            {
                Location = P(524, 28),
                Size = Z(206, 62),
                SizeMode = PictureBoxSizeMode.Zoom,
                BackColor = Color.Transparent,
                Image = LoadEmbeddedImage("logo.png")
            };
            heroCard.Controls.Add(iconPic);

            var h1 = new Label
            {
                Text = "ברוכים הבאים ל-YosmailAI!",
                Font = new Font("Segoe UI", 16.5f, FontStyle.Bold),
                ForeColor = TextPrimary,
                Location = P(32, 32),
                Size = Z(478, 38),
                TextAlign = ContentAlignment.MiddleRight
            };
            heroCard.Controls.Add(h1);

            var sub = new Label
            {
                Text = "העוזר האישי שלך ב-Gmail מופעל ב-Gemini — רץ ישירות על המחשב שלך בבטחה.\nכל הסיסמאות והגישה ל-Google נשמרות מוצפנות אצלך במערכת בלבד.",
                Font = new Font("Segoe UI", 10f),
                ForeColor = TextSecondary,
                Location = P(32, 86),
                Size = Z(696, 48),
                TextAlign = ContentAlignment.TopRight
            };
            heroCard.Controls.Add(sub);

            bool hasPreset = !string.IsNullOrEmpty(_websiteConfigB64);
            var badge = new Label
            {
                Text = hasPreset
                    ? "זוהתה חבילה אישית מהאתר — כתובת המייל והקוד ייטענו אוטומטית בסיום"
                    : "התקנה עצמאית — תוכלו להזין מייל, קוד הפעלה וסיסמת אפליקציה ישירות באשף",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                ForeColor = AccentTurquoise,
                BackColor = Color.FromArgb(22, 25, 31),
                Location = P(32, 148),
                Size = Z(696, 36),
                TextAlign = ContentAlignment.MiddleRight,
                Padding = new Padding(0, 0, S(12), 0)
            };
            heroCard.Controls.Add(badge);

            string[] bullets =
            {
                "•  מנגנון חכם שמחבר בין Gmail ל-Gemini (בדפדפן או עם API Key לבחירתך)",
                "•  מוגן בסיסמת אפליקציה מוצפנת במחשב (DPAPI) — ללא אחסון סיסמאות בשרתים",
                "•  אפשר לבחור קוד אישי של 4 ספרות או הפעלה בלעדית ממייל מורשה",
                "•  רץ ברקע ליד השעון ויכול לעלות אוטומטית בהפעלת Windows"
            };
            var bulletsLbl = new Label
            {
                Text = string.Join("\n", bullets),
                Font = new Font("Segoe UI", 10f),
                ForeColor = Color.FromArgb(215, 222, 232),
                Location = P(32, 200),
                Size = Z(696, 150),
                TextAlign = ContentAlignment.TopRight
            };
            heroCard.Controls.Add(bulletsLbl);
            page.Controls.Add(heroCard);

            var btnNext = new RoundedButton
            {
                Text = "התחל בהתקנה  ←",
                Location = P(30, 428),
                Size = Z(210, 46),
                FillColor = AccentTurquoise,
                HoverColor = AccentTurquoiseHover
            };
            btnNext.Click += (s, e) => ShowStep(2);
            page.Controls.Add(btnNext);

            var btnCancel = new RoundedButton
            {
                Text = "ביטול",
                Location = P(254, 428),
                Size = Z(115, 46),
                FillColor = Color.FromArgb(32, 36, 44),
                HoverColor = Color.FromArgb(42, 47, 58),
                ForeColor = TextSecondary
            };
            btnCancel.Click += (s, e) => Close();
            page.Controls.Add(btnCancel);

            _pages[0] = page;
            Controls.Add(page);
        }

        private void BuildPage2Options()
        {
            var page = new Panel { Location = P(0, 74), Size = Z(820, 506), BackColor = BgWindow };

            var cardPath = CreateCard(30, 24, 760, 148);
            var lblPathTitle = new Label
            {
                Text = "תיקיית התקנה במערכת",
                Font = new Font("Segoe UI", 12f, FontStyle.Bold),
                ForeColor = TextPrimary,
                Location = P(24, 18),
                Size = Z(712, 28),
                TextAlign = ContentAlignment.MiddleRight
            };
            cardPath.Controls.Add(lblPathTitle);

            var lblPathHint = new Label
            {
                Text = "מיקום ברירת המחדל הנקי במערכת (%LOCALAPPDATA%\\YosMailAI):",
                Font = new Font("Segoe UI", 9.5f),
                ForeColor = TextSecondary,
                Location = P(24, 52),
                Size = Z(712, 22),
                TextAlign = ContentAlignment.MiddleRight
            };
            cardPath.Controls.Add(lblPathHint);

            string defaultDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "YosMailAI"
            );

            _txtPath = new TextBox
            {
                Text = defaultDir,
                RightToLeft = RightToLeft.No,
                Font = new Font("Consolas", 10f),
                BackColor = Color.FromArgb(18, 20, 24),
                ForeColor = TextPrimary,
                BorderStyle = BorderStyle.FixedSingle,
                Location = P(138, 86),
                Size = Z(598, 28)
            };
            cardPath.Controls.Add(_txtPath);

            var btnBrowse = new RoundedButton
            {
                Text = "עיון...",
                Location = P(24, 83),
                Size = Z(102, 34),
                FillColor = Color.FromArgb(32, 36, 44),
                HoverColor = Color.FromArgb(42, 47, 58),
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold)
            };
            btnBrowse.Click += (s, e) =>
            {
                using (var dlg = new FolderBrowserDialog())
                {
                    dlg.Description = "בחרו תיקייה להתקנת YosmailAI!";
                    dlg.SelectedPath = _txtPath.Text;
                    if (dlg.ShowDialog() == DialogResult.OK)
                    {
                        string chosen = dlg.SelectedPath.TrimEnd('\\');
                        if (!chosen.EndsWith("YosMailAI", StringComparison.OrdinalIgnoreCase))
                            chosen = Path.Combine(chosen, "YosMailAI");
                        _txtPath.Text = chosen;
                    }
                }
            };
            cardPath.Controls.Add(btnBrowse);
            page.Controls.Add(cardPath);

            var cardOpts = CreateCard(30, 190, 760, 218);
            var lblOptsTitle = new Label
            {
                Text = "הגדרות הפעלה וקיצורי דרך ב-Windows",
                Font = new Font("Segoe UI", 12f, FontStyle.Bold),
                ForeColor = TextPrimary,
                Location = P(24, 18),
                Size = Z(712, 28),
                TextAlign = ContentAlignment.MiddleRight
            };
            cardOpts.Controls.Add(lblOptsTitle);

            _chkStartup = new CheckBox
            {
                Text = "הפעל אוטומטית עם הפעלת Windows (מומלץ — הבוט יישאר מוכן ברקע)",
                Checked = true,
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                ForeColor = AccentTurquoise,
                Location = P(24, 62),
                Size = Z(712, 30),
                TextAlign = ContentAlignment.MiddleLeft
            };
            cardOpts.Controls.Add(_chkStartup);

            _chkStartMenu = new CheckBox
            {
                Text = "הוסף קיצורי דרך לתפריט ההתחלה (הפעלה, הגדרות והסרה מסודרת)",
                Checked = true,
                Font = new Font("Segoe UI", 10f),
                ForeColor = TextPrimary,
                Location = P(24, 106),
                Size = Z(712, 28),
                TextAlign = ContentAlignment.MiddleLeft
            };
            cardOpts.Controls.Add(_chkStartMenu);

            _chkDesktop = new CheckBox
            {
                Text = "צור קיצור דרך ל-YosmailAI! על שולחן העבודה",
                Checked = true,
                Font = new Font("Segoe UI", 10f),
                ForeColor = TextPrimary,
                Location = P(24, 148),
                Size = Z(712, 28),
                TextAlign = ContentAlignment.MiddleLeft
            };
            cardOpts.Controls.Add(_chkDesktop);

            page.Controls.Add(cardOpts);

            var btnInstall = new RoundedButton
            {
                Text = "התקן ופתח את אשף החיבור  ←",
                Location = P(30, 428),
                Size = Z(246, 46),
                FillColor = AccentTurquoise,
                HoverColor = AccentTurquoiseHover
            };
            btnInstall.Click += (s, e) => StartInstallation();
            page.Controls.Add(btnInstall);

            var btnBack = new RoundedButton
            {
                Text = "חזרה",
                Location = P(290, 428),
                Size = Z(115, 46),
                FillColor = Color.FromArgb(32, 36, 44),
                HoverColor = Color.FromArgb(42, 47, 58),
                ForeColor = TextSecondary
            };
            btnBack.Click += (s, e) => ShowStep(1);
            page.Controls.Add(btnBack);

            _pages[1] = page;
            Controls.Add(page);
        }

        private void BuildPage3Progress()
        {
            var page = new Panel { Location = P(0, 74), Size = Z(820, 506), BackColor = BgWindow };
            var card = CreateCard(30, 28, 760, 380);

            var lblTitle = new Label
            {
                Text = "מתקין את YosmailAI! במחשב שלך...",
                Font = new Font("Segoe UI", 15f, FontStyle.Bold),
                ForeColor = TextPrimary,
                Location = P(30, 30),
                Size = Z(700, 36),
                TextAlign = ContentAlignment.MiddleRight
            };
            card.Controls.Add(lblTitle);

            _lblProgressStatus = new Label
            {
                Text = "מתחיל פריסת קבצים...",
                Font = new Font("Segoe UI", 11f, FontStyle.Bold),
                ForeColor = AccentTurquoise,
                Location = P(30, 96),
                Size = Z(560, 28),
                TextAlign = ContentAlignment.MiddleRight
            };
            card.Controls.Add(_lblProgressStatus);

            _lblProgressPct = new Label
            {
                Text = "0%",
                Font = new Font("Consolas", 14f, FontStyle.Bold),
                ForeColor = TextPrimary,
                Location = P(30, 94),
                Size = Z(120, 30),
                TextAlign = ContentAlignment.MiddleLeft
            };
            card.Controls.Add(_lblProgressPct);

            _progressBar = new GlowProgressBar
            {
                Location = P(30, 140),
                Size = Z(700, 20),
                Value = 0
            };
            card.Controls.Add(_progressBar);

            _lblProgressDetail = new Label
            {
                Text = "ממתין לתחילת הפריסה...",
                Font = new Font("Segoe UI", 9.5f),
                ForeColor = TextSecondary,
                Location = P(30, 182),
                Size = Z(700, 90),
                TextAlign = ContentAlignment.TopRight
            };
            card.Controls.Add(_lblProgressDetail);

            _btnRetry = new RoundedButton
            {
                Text = "נסה שוב",
                Location = P(30, 300),
                Size = Z(160, 42),
                FillColor = AccentBlue,
                HoverColor = Color.FromArgb(48, 108, 182),
                Visible = false
            };
            _btnRetry.Click += (s, e) => StartInstallation();
            card.Controls.Add(_btnRetry);

            page.Controls.Add(card);
            _pages[2] = page;
            Controls.Add(page);
        }

        private void BuildPage4Finish()
        {
            var page = new Panel { Location = P(0, 74), Size = Z(820, 506), BackColor = BgWindow };
            var card = CreateCard(30, 28, 760, 380);

            var lblTitle = new Label
            {
                Text = "הקבצים הותקנו בהצלחה! ממשק החיבור נפתח כעת.",
                Font = new Font("Segoe UI", 16f, FontStyle.Bold),
                ForeColor = AccentTurquoise,
                Location = P(30, 32),
                Size = Z(700, 38),
                TextAlign = ContentAlignment.MiddleRight
            };
            card.Controls.Add(lblTitle);

            var lblDesc = new Label
            {
                Text = "חלון ההגדרות של YosmailAI! נפתח ממש עכשיו.\n"
                     + "שלב אחרון בחלון שנפתח: מזינים/מאשרים את מייל הבוט, שיטת ההפעלה וסיסמת האפליקציה של Google,\n"
                     + "מתחברים ל-Gemini ולוחצים 'הרץ את הבוט'.",
                Font = new Font("Segoe UI", 10.5f),
                ForeColor = TextPrimary,
                Location = P(30, 88),
                Size = Z(700, 110),
                TextAlign = ContentAlignment.TopRight
            };
            card.Controls.Add(lblDesc);

            page.Controls.Add(card);

            var btnDone = new RoundedButton
            {
                Text = "סגור אשף והמשך בממשק הבוט",
                Location = P(30, 428),
                Size = Z(260, 46),
                FillColor = AccentTurquoise,
                HoverColor = AccentTurquoiseHover
            };
            btnDone.Click += (s, e) => Close();
            page.Controls.Add(btnDone);

            _pages[3] = page;
            Controls.Add(page);
        }

        private void ShowStep(int step)
        {
            for (int i = 0; i < 4; i++)
            {
                _pages[i].Visible = (i == step - 1);
                if (i == step - 1)
                {
                    _stepPills[i].BackColor = AccentTurquoise;
                    _stepPills[i].ForeColor = Color.FromArgb(14, 18, 22);
                }
                else if (i < step - 1)
                {
                    _stepPills[i].BackColor = Color.FromArgb(32, 54, 60);
                    _stepPills[i].ForeColor = TextPrimary;
                }
                else
                {
                    _stepPills[i].BackColor = Color.FromArgb(30, 34, 42);
                    _stepPills[i].ForeColor = TextSecondary;
                }
            }
        }

        private void UpdateProgress(int pct, string status, string detail)
        {
            if (InvokeRequired)
            {
                Invoke(new Action(() => UpdateProgress(pct, status, detail)));
                return;
            }
            _progressBar.Value = pct;
            _lblProgressPct.Text = pct + "%";
            _lblProgressStatus.Text = status;
            _lblProgressDetail.Text = detail;
        }

        private void StartInstallation()
        {
            if (_isInstalling) return;
            string installDir = _txtPath.Text.Trim();
            if (string.IsNullOrEmpty(installDir))
            {
                MessageBox.Show("יש לבחור תיקיית התקנה תקינה.", "שגיאה", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            bool addStartup = _chkStartup.Checked;
            bool addStartMenu = _chkStartMenu.Checked;
            bool addDesktop = _chkDesktop.Checked;

            _isInstalling = true;
            _btnRetry.Visible = false;
            ShowStep(3);

            var worker = new Thread(() =>
            {
                try
                {
                    RunInstall(installDir, addStartup, addStartMenu, addDesktop);
                    Invoke(new Action(() =>
                    {
                        _isInstalling = false;
                        ShowStep(4);
                    }));
                }
                catch (Exception ex)
                {
                    Invoke(new Action(() =>
                    {
                        _isInstalling = false;
                        _lblProgressStatus.Text = "אירעה שגיאה במהלך ההתקנה";
                        _lblProgressDetail.Text = ex.Message;
                        _btnRetry.Visible = true;
                    }));
                }
            });
            worker.IsBackground = true;
            worker.Start();
        }

        private void RunInstall(string installDir, bool addStartup, bool addStartMenu, bool addDesktop)
        {
            if (_payloadOffset < 0 || _payloadLength <= 0)
                throw new InvalidOperationException("לא נמצאה חבילת התקנה תקינה בתוך קובץ ה-EXE.");

            UpdateProgress(5, "מכין את תיקיית היעד במערכת...", installDir);
            Directory.CreateDirectory(installDir);

            using (var fs = new FileStream(Application.ExecutablePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            using (var sub = new SubStream(fs, _payloadOffset, _payloadLength))
            using (var zip = new ZipArchive(sub, ZipArchiveMode.Read))
            {
                long totalBytes = 0;
                foreach (var entry in zip.Entries) totalBytes += Math.Max(1, entry.Length);

                long doneBytes = 0;
                byte[] buffer = new byte[1024 * 128];

                foreach (var entry in zip.Entries)
                {
                    string relPath = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                    string targetPath = Path.GetFullPath(Path.Combine(installDir, relPath));
                    if (!targetPath.StartsWith(Path.GetFullPath(installDir), StringComparison.OrdinalIgnoreCase))
                        continue;

                    if (string.IsNullOrEmpty(entry.Name))
                    {
                        Directory.CreateDirectory(targetPath);
                        continue;
                    }

                    Directory.CreateDirectory(Path.GetDirectoryName(targetPath));
                    using (var src = entry.Open())
                    using (var dst = new FileStream(targetPath, FileMode.Create, FileAccess.Write, FileShare.None))
                    {
                        int read;
                        while ((read = src.Read(buffer, 0, buffer.Length)) > 0)
                        {
                            dst.Write(buffer, 0, read);
                            doneBytes += read;
                            int pct = 8 + (int)((doneBytes * 80) / Math.Max(1, totalBytes));
                            UpdateProgress(pct, "פורס את סביבת הריצה וקובצי התוכנה...", "מעתיק: " + relPath);
                        }
                    }
                }
            }

            UpdateProgress(92, "מגדיר קיצורי דרך והפעלה במערכת Windows...", "רושם את YosmailAI! במחשב.");
            string appExe = Path.Combine(installDir, "MailAI.exe");
            string iconPath = Path.Combine(installDir, "icon.ico");

            if (addStartup)
            {
                using (var runKey = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run"))
                    runKey.SetValue("MailAI", "\"" + appExe + "\" --background");
            }

            if (addStartMenu)
            {
                string smDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "YosmailAI");
                Directory.CreateDirectory(smDir);
                CreateShortcut(Path.Combine(smDir, "YosmailAI!.lnk"), appExe, "", installDir, iconPath, "פתיחת YosmailAI! — העוזר האישי במייל");
            }

            if (addDesktop)
            {
                string desktopDir = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                CreateShortcut(Path.Combine(desktopDir, "YosmailAI!.lnk"), appExe, "", installDir, iconPath, "הפעלת YosmailAI!");
            }

            using (var uninst = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\MailAI"))
            {
                uninst.SetValue("DisplayName", "YosmailAI!");
                uninst.SetValue("DisplayVersion", "1.6.0");
                uninst.SetValue("Publisher", "Yos!");
                uninst.SetValue("DisplayIcon", iconPath);
                uninst.SetValue("InstallLocation", installDir);
                uninst.SetValue("NoModify", 1, RegistryValueKind.DWord);
                uninst.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }

            UpdateProgress(98, "מפעיל את חלון החיבור והגדרות הבוט...", appExe);
            string launchArgs = "";
            if (!string.IsNullOrEmpty(_websiteConfigB64))
                launchArgs = "--setup \"" + _websiteConfigB64 + "\"";

            Process.Start(new ProcessStartInfo
            {
                FileName = appExe,
                Arguments = launchArgs,
                WorkingDirectory = installDir,
                UseShellExecute = true
            });

            Thread.Sleep(400);
            UpdateProgress(100, "הקבצים הותקנו בהצלחה!", "YosmailAI! נפתח כעת.");
        }

        private static void CreateShortcut(string shortcutPath, string targetPath, string arguments, string workDir, string iconPath, string description)
        {
            var t = Type.GetTypeFromProgID("WScript.Shell");
            if (t == null) return;
            object shell = Activator.CreateInstance(t);
            object lnk = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
            Type lt = lnk.GetType();
            lt.InvokeMember("TargetPath", BindingFlags.SetProperty, null, lnk, new object[] { targetPath });
            lt.InvokeMember("Arguments", BindingFlags.SetProperty, null, lnk, new object[] { arguments });
            lt.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, lnk, new object[] { workDir });
            lt.InvokeMember("Description", BindingFlags.SetProperty, null, lnk, new object[] { description });
            if (File.Exists(iconPath)) lt.InvokeMember("IconLocation", BindingFlags.SetProperty, null, lnk, new object[] { iconPath + ",0" });
            lt.InvokeMember("Save", BindingFlags.InvokeMethod, null, lnk, null);
        }

        private sealed class SubStream : Stream
        {
            private readonly Stream _base;
            private readonly long _offset;
            private readonly long _length;
            private long _pos;

            public SubStream(Stream baseStream, long offset, long length)
            {
                _base = baseStream;
                _offset = offset;
                _length = length;
            }

            public override bool CanRead { get { return true; } }
            public override bool CanSeek { get { return true; } }
            public override bool CanWrite { get { return false; } }
            public override long Length { get { return _length; } }
            public override long Position
            {
                get { return _pos; }
                set { Seek(value, SeekOrigin.Begin); }
            }

            public override void Flush() { }

            public override int Read(byte[] buffer, int offset, int count)
            {
                long remaining = _length - _pos;
                if (remaining <= 0) return 0;
                if (count > remaining) count = (int)remaining;
                _base.Seek(_offset + _pos, SeekOrigin.Begin);
                int n = _base.Read(buffer, offset, count);
                _pos += n;
                return n;
            }

            public override long Seek(long offset, SeekOrigin origin)
            {
                long next = _pos;
                if (origin == SeekOrigin.Begin) next = offset;
                else if (origin == SeekOrigin.Current) next = _pos + offset;
                else if (origin == SeekOrigin.End) next = _length + offset;
                _pos = Math.Max(0, Math.Min(_length, next));
                return _pos;
            }

            public override void SetLength(long value) { throw new NotSupportedException(); }
            public override void Write(byte[] buffer, int offset, int count) { throw new NotSupportedException(); }
        }
    }
}
