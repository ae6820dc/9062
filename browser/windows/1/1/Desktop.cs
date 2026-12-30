using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

partial class Desktop : Form
{
    static readonly string Root = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "CD8000FE", ProgramId, StorageKey);
    CoreWebView2Environment engine;
    Rectangle original;
    FormWindowState previous;
    bool full, initialized;

    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        using var instance = new Mutex(true, "Local\\" + ProgramId, out bool first);
        if (first) Application.Run(new Desktop());
    }

    protected override async void OnShown(EventArgs e)
    {
        base.OnShown(e);
        try
        {
            Text = Title;
            MinimumSize = new Size(360, 320);
            Size = new Size(1080, 800);
            CenterToScreen();
            Icon = new Icon(Path.Combine(AppContext.BaseDirectory, "app.ico"));
            Directory.CreateDirectory(Root);
            engine = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Root, "Edge"));
            await Start();
            initialized=true;
        }
        catch (Exception ex)
        {
            MessageBox.Show("Az indítás sikertelen. Ellenőrizze a Microsoft Edge WebView2 Runtime telepítését.\n" + ex.Message, Title);
            Close();
        }
    }

    void Full(bool on)
    {
        if (full == on) return;
        full = on;
        if (on)
        {
            previous = WindowState;
            WindowState = FormWindowState.Normal;
            original = Bounds;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = Screen.FromControl(this).Bounds;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = original;
            WindowState = previous;
        }
        LayoutBar();
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys key)
        => Shortcut(key) || base.ProcessCmdKey(ref msg, key);

    bool Shortcut(Keys key)
    {
        if (!initialized) return false;
        if (key == Keys.F11 || (key == Keys.Escape && full))
        {
            Full(!full);
            return true;
        }
        return AppKey(key);
    }

    async Task<CoreWebView2> Init(WebView2 view, bool secret = false)
    {
        var options = engine.CreateCoreWebView2ControllerOptions();
        options.IsInPrivateModeEnabled = secret;
        options.ProfileName = secret ? "Private" : "Standard";
        await view.EnsureCoreWebView2Async(engine, options);
        var core = view.CoreWebView2;
        core.Settings.AreHostObjectsAllowed = false;
        core.ContainsFullScreenElementChanged += (_, _) => Full(core.ContainsFullScreenElement);
        core.NewWindowRequested += (_, e) => { e.Handled = true; Popup(e.Uri, secret); };
        view.KeyDown += (_, e) => { if (!e.Handled && Shortcut(e.KeyData)) e.Handled = true; };
        return core;
    }
}
