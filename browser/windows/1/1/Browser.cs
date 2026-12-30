using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Security.Cryptography;
using System.Text.Json;
using System.Diagnostics;
using static System.Windows.Forms.Keys;

partial class Desktop
{
    const string Title = "6590B", ProgramId = "97bb028ff7352589", StorageKey = "15b4c138729784d4";
    class State
    {
        public List<string> Tabs {get;set;} = new();
        public List<string> Groups {get;set;} = new();
        public List<string> History {get;set;} = new();
        public List<string> Marks {get;set;} = new();
        public string Home {get;set;} = "about:blank";
        public string Search {get;set;} = "https://duckduckgo.com/?q=%s";
        public int Speed {get;set;} = 240;
        public Dictionary<string,List<string>> MarkFolders {get;set;} = new();
        public bool Bottom {get;set;}
        public bool Restore {get;set;} = true;
        public bool Ads {get;set;} = true;
        public bool JS {get;set;} = true;
        public bool Https {get;set;} = true;
        public bool English {get;set;} = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName!="hu";
    }
    class Page : WebView2
    {
        public string Group="";
        public bool Secret, Reading, Busy;
        public string Url = "about:blank";
    }
    readonly List<Page> pages = new();
    readonly Stack<string> closed = new();
    readonly Panel area = new(){Dock=DockStyle.Fill};
    readonly Panel bar = new(){Height=50,BackColor=Color.FromArgb(16,34,57)};
    readonly TextBox address = new(){BorderStyle=BorderStyle.None,ForeColor=Color.White,Font=new Font("Segoe UI",13)};
    readonly FlowLayoutPanel welcome = new(){FlowDirection=FlowDirection.TopDown,WrapContents=false,Size=new Size(255,330)};
    Button count, reload, play;
    Page page;
    CoreWebView2 Web => page?.CoreWebView2;
    State data = new();
    string L(string hu,string en) => data.English ? en : hu;
    string db => Path.Combine(Root,"session.bin");
    bool ready, warned;
    static bool Http(string url) => Uri.TryCreate(url,UriKind.Absolute,out var u) && u.Scheme is "http" or "https";

    void Save()
    {
        if (!ready) return;
        try
        {
            var normal=pages.Where(t=>data.Restore && !t.Secret).OrderByDescending(t=>t==page).ToArray();
            data.Tabs=normal.Select(t=>t.Url).ToList();
            data.Groups=normal.Select(t=>t.Group).ToList();
            var bytes = ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(data),null,DataProtectionScope.CurrentUser);
            File.WriteAllBytes(db+".new",bytes);
            File.Move(db+".new",db,true);
        }
        catch(Exception ex)
        {
            if(!warned){ warned=true; MessageBox.Show(ex.Message,Title); }
        }
    }

    async Task Start()
    {
        if(File.Exists(db))
            data=JsonSerializer.Deserialize<State>(ProtectedData.Unprotect(File.ReadAllBytes(db),null,DataProtectionScope.CurrentUser));
        Controls.Add(area);
        Controls.Add(bar);
        bar.Controls.Add(address);
        address.BackColor=bar.BackColor;
        address.PlaceholderText=L("Cím vagy keresés","Search or URL");
        address.Enter+=(_,_)=>BeginInvoke((Action)address.SelectAll);
        address.KeyDown+=(_,e)=>{if(e.KeyCode==Keys.Enter){e.SuppressKeyPress=true;Navigate(address.Text);}};
        Button Add(string label,int width,Action run)
        {
            var b=new Button{Text=label,Width=width,Height=50,FlatStyle=FlatStyle.Flat,
                Font=new Font("Segoe UI",width>40?10:17),ForeColor=Color.FromArgb(116,239,218)};
            b.FlatAppearance.BorderSize=0;
            b.Click+=(_,_)=>run();
            bar.Controls.Add(b);
            return b;
        }
        Add("‹",39,()=>Web?.GoBack());
        reload=Add("↻",39,()=>{if(page.Busy) Web.Stop(); else Web.Reload();});
        reload.MouseUp+=(_,e)=>{if(e.Button==MouseButtons.Right) More();};
        Add("VPN",51,()=>Process.Start(new ProcessStartInfo("ms-settings:network-vpn"){UseShellExecute=true}));
        count=Add("1",42,Tabs);
        count.MouseUp+=(_,e)=>{if(e.Button==MouseButtons.Right) New();};
        Add("⋮",39,More);
        bar.Resize+=(_,_)=>Arrange();
        area.Controls.Add(welcome);
        welcome.Controls.Add(new PictureBox{Width=245,Height=88,Image=new Icon(Path.Combine(AppContext.BaseDirectory,"app.ico"),128,128).ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom});
        welcome.Controls.Add(new Label{Text=Title,Font=new Font("Segoe UI",24),Width=245,Height=60,TextAlign=ContentAlignment.MiddleCenter});
        void Welcome(string name,Action action)
        {
            var button=new Button{Text=name,Width=245,Height=50};
            button.Click+=(_,_)=>action();
            welcome.Controls.Add(button);
        }
        Welcome(L("Keresés vagy webcím","Search or enter URL"),()=>address.Focus());
        Welcome("★  "+L("Könyvjelzők","Bookmarks"),ManageMarks);
        Welcome("◈  "+L("Új privát fül","New private tab"),()=>New(true));
        play=Add("▶",48,()=>Read(page.Reading?"stop":"start"));
        play.Height=48;
        play.BackColor=Color.FromArgb(82,230,198);
        play.ForeColor=bar.BackColor;
        using var shape=new System.Drawing.Drawing2D.GraphicsPath();
        shape.AddEllipse(0,0,48,48);
        play.Region=new Region(shape);
        area.Controls.Add(play);
        play.MouseUp+=(_,e)=>{if(e.Button==MouseButtons.Right) Reader();};
        area.Resize+=(_,_)=>Arrange();
        LayoutBar();
        Arrange();
        Enabled=false;
        foreach(var url in data.Tabs.DefaultIfEmpty(data.Home)) await Open(url,false,pages.Count==0);
        for(int i=0;i<Math.Min(data.Groups.Count,pages.Count);i++)pages[i].Group=data.Groups[i];
        Display();
        Enabled=ready=true;
        FormClosing+=(_,_)=>{Save();ready=false;};
    }

    void Arrange()
    {
        if(play==null || bar.Controls.Count!=6)return;
        int x=0;
        foreach(Control b in bar.Controls.Cast<Control>().Skip(1))
        {
            if(b==bar.Controls[3])x=bar.Width-132;
            b.Left=x;
            x+=b.Width;
        }
        address.SetBounds(80,11,Math.Max(20,bar.Width-216),30);
        welcome.Location=new Point((area.Width-welcome.Width)/2,Math.Max(0,(area.Height-welcome.Height)/2));
        play.Location=new Point(area.Width-64,area.Height-66);
    }
    void LayoutBar()
    {
        bar.Dock=data.Bottom?DockStyle.Bottom:DockStyle.Top;
        bar.Visible=play.Visible=!full;
    }
    void Navigate(string s)
    {
        s=s.Trim();
        if(!Http(s) && s!="about:blank")
            s=!s.Contains(' ')&&s.Contains('.')&&Http("https://"+s)?"https://"+s:data.Search.Replace("%s",Uri.EscapeDataString(s));
        if(Http(s)||s=="about:blank"){Web.Navigate(s);page.Focus();}
    }
    void Popup(string url,bool secret){if(Http(url))New(secret,url);}
    async void New(bool secret=false,string url=null)
    {
        try{await Open(url??data.Home,secret,true);Enabled=true;}
        catch(Exception ex){MessageBox.Show(ex.Message,Title);}
    }
    async Task Open(string url,bool secret,bool activate)
    {
        var t=new Page{Dock=DockStyle.Fill,Secret=secret,Url=url,Visible=false};
        area.Controls.Add(t);
        var w=await Init(t,secret);
        pages.Add(t);
        w.Settings.IsScriptEnabled=data.JS;
        w.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
        w.WebResourceRequested+=(_,e)=>{
            if(!data.Ads||e.ResourceContext==CoreWebView2WebResourceContext.Document)return;
            string host=new Uri(e.Request.Uri).Host;
            if(new[]{"doubleclick.net","googlesyndication.com","adnxs.com","googleadservices.com"}.Any(h=>host==h||host.EndsWith("."+h,StringComparison.Ordinal)))
                e.Response=engine.CreateWebResourceResponse(null,403,"Blocked","");
        };
        w.NavigationStarting+=(_,e)=>{
            if(!Http(e.Uri)&&e.Uri!="about:blank"){e.Cancel=true;return;}
            if(data.Https && e.Uri.StartsWith("http://") && !new Uri(e.Uri).IsLoopback){
                e.Cancel=true;
                var secure=new UriBuilder(e.Uri){Scheme="https"};
                if(secure.Port==80)secure.Port=-1;
                BeginInvoke((Action)(()=>{if(!t.IsDisposed)w.Navigate(secure.ToString());}));
                return;
            }
            t.Busy=true;t.Reading=false;
            if(page==t)reload.Text="×";
        };
        w.SourceChanged+=(_,_)=>{t.Url=w.Source;if(page==t)Display();Save();};
        w.NavigationCompleted+=(_,e)=>{
            t.Busy=false;
            if(!secret && e.IsSuccess && Http(t.Url)){
                data.History.Remove(t.Url);
                data.History.Insert(0,t.Url);
                if(data.History.Count>500)data.History.RemoveAt(500);
            }
            if(t==page)Display();
            Save();
        };
        w.WebMessageReceived+=(_,e)=>{if(e.WebMessageAsJson=="\"done\""){t.Reading=false;if(t==page)play.Text="▶";}};
        if(activate)SelectPage(t);
        w.Navigate(url);
        Save();
    }
    void SelectPage(Page t)
    {
        if(page!=null && page!=t){
            if(page.Reading)Read("stop");
            page.Visible=false;
        }
        page=t;
        Display();
        Save();
    }
    void Display()
    {
        bool home=page.Url=="about:blank";
        page.Visible=!home;
        welcome.Visible=home;
        play.BringToFront();
        address.Text=home?"":page.Url;
        count.Text=(page.Secret?"◈":"")+pages.Count;
        reload.Text=page.Busy?"×":"↻";
        play.Text=page.Reading?"Ⅱ":"▶";
    }
    void ClosePage()
    {
        var old=page;
        if(!old.Secret)closed.Push(old.Url);
        pages.Remove(old);
        page=null;
        old.Dispose();
        if(pages.Count==0){Save();Enabled=false;New();}else SelectPage(pages.Last());
    }
    void CloseAll()
    {
        foreach(var t in pages.Skip(1).ToArray()){
            if(!t.Secret)closed.Push(t.Url);
            pages.Remove(t);
            t.Dispose();
        }
        page=pages[0];
        ClosePage();
    }
    void MenuItems(params (string title,Action run)[] items)
    {
        var menu=new ContextMenuStrip{Font=new Font("Segoe UI",11),ShowImageMargin=false};
        foreach(var item in items)
        {
            var entry=menu.Items.Add(item.title.Replace("&","&&"));
            entry.Padding=new Padding(8);
            entry.Click+=(_,_)=>{item.run();Save();};
        }
        menu.Closed+=(_,_)=>BeginInvoke((Action)menu.Dispose);
        menu.Show(bar,new Point(bar.Width,bar.Height),data.Bottom?ToolStripDropDownDirection.AboveLeft:ToolStripDropDownDirection.BelowLeft);
    }
    void Tabs()
    {
        var items=new List<(string,Action)>{
            (L("Új fül","New tab"),()=>New()),
            (L("Új privát fül","New private tab"),()=>New(true)),
            (L("Csoport neve","Group name"),()=>page.Group=Input(L("Csoport","Group"),page.Group)),
            (L("Bezárás","Close tab"),ClosePage),
            (L("Mind bezárása","Close all"),CloseAll)};
        if(closed.Count>0)items.Add((L("Újranyitás","Reopen"),()=>New(false,closed.Pop())));
        foreach(var t in pages.OrderBy(t=>t.Group))
            items.Add(((t==page?"✓ ":"")+(t.Secret?"◈ ":"")+t.Group+" "+t.Url[..Math.Min(t.Url.Length,75)],()=>SelectPage(t)));
        MenuItems(items.ToArray());
    }
    void Library(List<string> rows)
    {
        if(rows.Count==0){MessageBox.Show(L("Üres","Empty"),Title);return;}
        MenuItems(rows.Select<string,(string,Action)>(url=>(url[..Math.Min(url.Length,90)],()=>Navigate(url))).ToArray());
    }
    void Mark()
    {
        if(!Http(page.Url))return;
        using var dialog=new Form{Text=L("Mappa","Folder"),StartPosition=FormStartPosition.CenterParent,
            FormBorderStyle=FormBorderStyle.FixedDialog,ClientSize=new Size(370,132),MinimizeBox=false,MaximizeBox=false,ShowInTaskbar=false};
        var label=new Label{Text=L("Válasszon mappát, vagy írjon be új nevet:","Choose a folder or enter a new name:"),AutoSize=true,Location=new Point(12,12)};
        var folders=new ComboBox{Location=new Point(12,40),Width=346,DropDownStyle=ComboBoxStyle.DropDown};
        folders.Items.Add("");
        folders.Items.AddRange(data.MarkFolders.Keys.OrderBy(n=>n,StringComparer.CurrentCultureIgnoreCase).Cast<object>().ToArray());
        var ok=new Button{Text=L("Mentés","Save"),DialogResult=DialogResult.OK,Location=new Point(192,84),Width=80};
        var cancel=new Button{Text=L("Mégse","Cancel"),DialogResult=DialogResult.Cancel,Location=new Point(278,84),Width=80};
        dialog.Controls.AddRange(new Control[]{label,folders,ok,cancel});
        dialog.AcceptButton=ok;dialog.CancelButton=cancel;
        if(dialog.ShowDialog(this)!=DialogResult.OK)return;
        var name=folders.Text.Trim();
        var rows=data.Marks;
        if(name.Length>0){
            if(!data.MarkFolders.TryGetValue(name,out rows)){
                rows=new List<string>();
                data.MarkFolders[name]=rows;
            }
        }
        if(!rows.Contains(page.Url))rows.Add(page.Url);
        Save();
    }
    string Input(string label,string value) => Microsoft.VisualBasic.Interaction.InputBox(label,Title,value);
    void Settings()
    {
        string Flag(bool b)=>b?"✓ ":"○ ";
        MenuItems(
            (L("Kezdőlap","Home"),()=>{var s=Input("URL",data.Home);if(Http(s)||s=="about:blank")data.Home=s;}),
            (L("Kereső","Search"),()=>{var s=Input("URL (%s)",data.Search);if(Http(s)&&s.Contains("%s"))data.Search=s;}),
            (Flag(data.Bottom)+L("Alsó címsor","Bottom bar"),()=>{data.Bottom=!data.Bottom;LayoutBar();}),
            (Flag(data.Restore)+L("Fülek visszaállítása","Restore tabs"),()=>data.Restore=!data.Restore),
            (Flag(data.Ads)+L("Reklámszűrés","Filter ads"),()=>data.Ads=!data.Ads),
            (Flag(data.Https)+"HTTPS",()=>data.Https=!data.Https),
            (Flag(data.JS)+"JavaScript",()=>{data.JS=!data.JS;foreach(var t in pages)t.CoreWebView2.Settings.IsScriptEnabled=data.JS;}),
            ("Magyar / English",()=>{data.English=!data.English;MessageBox.Show(L("Indítsa újra az alkalmazást.","Restart the application."));}),
            (L("Névjegy","About"),About),
            (L("Böngészési adatok törlése","Clear browsing data"),async ()=>{
                if(MessageBox.Show(L("Előzmények, sütik és webhelyadatok törlése?","Delete history, cookies and site data?"),Title,MessageBoxButtons.YesNo)==DialogResult.Yes){
                    data.History.Clear();closed.Clear();Save();
                    await Web.Profile.ClearBrowsingDataAsync();
                }
            }));
    }
    void ManageMarks()
    {
        var items=new List<(string,Action)>{(L("Mappa nélkül","Without folder"),()=>ManageFolder(data.Marks))};
        foreach(var folder in data.MarkFolders.OrderBy(x=>x.Key,StringComparer.CurrentCultureIgnoreCase))
            items.Add(("📁 "+folder.Key,()=>ManageFolder(folder.Value)));
        MenuItems(items.ToArray());
    }
    void ManageFolder(List<string> rows)
    {
        if(rows.Count==0){MessageBox.Show(L("Üres","Empty"),Title);return;}
        MenuItems(rows.Select<string,(string,Action)>(url=>(url[..Math.Min(url.Length,90)],()=>MenuItems(
            (L("Megnyitás","Open"),()=>Navigate(url)),
            (L("Törlés","Delete"),()=>{rows.Remove(url);Save();})))).ToArray());
    }
    void About()=>MessageBox.Show($"{Title}\nProgram ID · {ProgramId}\nStorage key · {StorageKey}\nMicrosoft Edge WebView2",L("Névjegy","About"),MessageBoxButtons.OK,MessageBoxIcon.Information);
    void More()=>MenuItems(
        (L("Előre","Forward"),()=>Web.GoForward()),
        (L("Kezdőlap","Home"),()=>Navigate(data.Home)),
        (L("Keresés az oldalon","Find in page"),()=>{page.Focus();SendKeys.Send("^f");}),
        ("★ "+L("Mentés","Bookmark"),Mark),
        (L("Könyvjelzők","Bookmarks"),ManageMarks),
        (L("Előzmények","History"),()=>Library(data.History)),
        (L("Letöltések","Downloads"),()=>Web.OpenDefaultDownloadDialog()),
        (L("Teljes képernyő","Fullscreen"),()=>Full(true)),
        ("Visual Reader",Reader),
        (L("URL másolása","Copy URL"),()=>Clipboard.SetText(page.Url)),
        ("HTML",async ()=>{
            using var file=new SaveFileDialog{Filter="HTML|*.html"};
            if(file.ShowDialog()==DialogResult.OK)
                await File.WriteAllTextAsync(file.FileName,JsonSerializer.Deserialize<string>(await Web.ExecuteScriptAsync("document.documentElement.outerHTML")));
        }),
        ("PDF",async ()=>{
            using var file=new SaveFileDialog{Filter="PDF|*.pdf"};
            if(file.ShowDialog()==DialogResult.OK && !await Web.PrintToPdfAsync(file.FileName))MessageBox.Show("PDF",Title);
        }),
        (L("Nyomtatás","Print"),()=>Web.ShowPrintUI()),
        (L("Beállítások","Settings"),Settings),
        (L("Kilépés","Exit"),Close));
    void Reader()=>MenuItems(
        ("▶ / Ⅱ",()=>Read(page.Reading?"stop":"start")),
        (L("Olvasó mód","Reader mode"),()=>Read("mode")),
        (data.Speed+" WPM",()=>{if(int.TryParse(Input("WPM",data.Speed.ToString()),out int n))data.Speed=Math.Clamp(n,30,1200);}));
    async void Read(string cmd)
    {
        if(!Http(page.Url))return;
        var t=page;
        t.Reading=cmd=="start";
        play.Text=t.Reading?"Ⅱ":"▶";
        string LoadAsset(string name)=>File.ReadAllText(Path.Combine(AppContext.BaseDirectory,name));
        string js=LoadAsset("Bridge.js").Replace("/* READER */",LoadAsset("reader/detect.js")+";\n"+LoadAsset("reader/reader.js")+";");
        try{await t.ExecuteScriptAsync(js+$"\nwindow.__visual6590('{cmd}',{data.Speed});");}
        catch(InvalidOperationException){t.Reading=false;}
    }
    bool AppKey(Keys key)
    {
        if(page==null)return false;
        switch(key)
        {
            case Keys.Control|Keys.L: address.Focus();address.SelectAll();break;
            case Keys.Control|T: New();break;
            case Keys.Control|Shift|N: New(true);break;
            case Keys.Control|W: BeginInvoke((Action)ClosePage);break;
            case Keys.Control|Tab: SelectPage(pages[(pages.IndexOf(page)+1)%pages.Count]);break;
            case Keys.Control|D: Mark();break;
            case Keys.Control|H: Library(data.History);break;
            case F5: Web.Reload();break;
            case Alt|Keys.Left: Web.GoBack();break;
            case Alt|Keys.Right: Web.GoForward();break;
            default:return false;
        }
        return true;
    }
}
