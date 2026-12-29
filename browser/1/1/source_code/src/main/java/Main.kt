package hu.b6590.app

import android.app.*
import android.app.role.RoleManager
import android.content.*
import android.content.pm.*
import android.graphics.*
import android.net.*
import android.os.*
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.view.*
import android.widget.*
import org.json.*
import org.mozilla.geckoview.*
import org.mozilla.geckoview.GeckoSession.*
import org.mozilla.geckoview.GeckoSession.PermissionDelegate.ContentPermission as CP
import java.io.*
import java.net.URL
import kotlin.concurrent.thread

const val SITE="https://ae6820dc.github.io/9062/browser/1/1/"
const val PID="2630a3b5c1157af8"
class Tab(val secret:Boolean,var url:String,var group:String){
    val s=GeckoSession(GeckoSessionSettings.Builder().usePrivateMode(secret).build())
    var port:WebExtension.Port?=null
    var back=false
    var state=""
    var readerMode=false
    var progress=0
    var loading=false
    var position=0
    var positionUrl:String?=null
    var readerRun=0L
}
class Main:Activity(){
    companion object { lateinit var engine:GeckoRuntime
        fun runtime(c:Context):GeckoRuntime{
            if(!::engine.isInitialized)engine=GeckoRuntime.create(c.applicationContext)
            return engine
        }
    }
    lateinit var db:Store
    lateinit var web:PullView
    lateinit var welcome:LinearLayout
    lateinit var bar:LinearLayout
    lateinit var address:EditText
    lateinit var number:TextView
    lateinit var vpn:TextView
    lateinit var play:TextView
    lateinit var reload:TextView
    var ext:WebExtension?=null
    var filter:WebExtension.Port?=null
    val tabs=mutableListOf<Tab>()
    val closed=mutableListOf<Pair<String,String>>()
    var current:Tab?=null
    val tab get()=current!!
    var reading=false
    var fullscreen=false
    var tts:TextToSpeech?=null
    val pinLock by lazy{PinLock(this)}
    var restoring=false
    var transferBusy=false
    var transferDialog:AlertDialog?=null
    private var deferred:(()->Unit)?=null
    fun afterUnlock(action:()->Unit){
        if(locked)deferred=action else action()
    }
    var locked=false
    fun lockNow(){
        locked=true
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        if(ready){
            if(reading)reader("stop")
            window.decorView.alpha=0f
            web.visibility=View.INVISIBLE
            current?.s?.setActive(false)
        }
    }
    private var onVerifiedTransfer:((CharArray)->Unit)?=null
    fun verifyTransfer(action:(CharArray)->Unit){
        // The system picker may have stopped this activity. The next unlock
        // then authorizes just this pending transfer, without caching the PIN.
        if(locked)onVerifiedTransfer=action else pinLock.verifyTransfer(action)
    }
    fun unlocked(pin:CharArray?=null){
        if(isFinishing||isDestroyed)return
        locked=false
        if(!ready)setup() else{
            current?.s?.setActive(true)
            web.visibility=View.VISIBLE
            window.decorView.alpha=1f
            receive()
        }
        val transfer=onVerifiedTransfer
        onVerifiedTransfer=null
        if(pin!=null)transfer?.invoke(pin)
        val next=deferred;deferred=null;next?.invoke()
    }
    var ready=false
    var pending:Intent?=null
    var perm:((Boolean)->Unit)?=null
    var fileResult:((Uri?)->Unit)?=null
    val handler=Handler(Looper.getMainLooper())
    var en=false
    fun l(hu:String,eng:String)=if(en)eng else hu
    fun toast(s:String)=Toast.makeText(this,s,Toast.LENGTH_SHORT).show()
    fun dp(n:Int)=(n*resources.displayMetrics.density).toInt()
    fun menu(title:String,items:List<String>,action:(Int)->Unit){
        AlertDialog.Builder(this).setTitle(title).setItems(items.toTypedArray()){_,i->action(i)}.show()
    }
    fun ask(title:String,value:String="",multi:Boolean=false,folders:List<String> = emptyList(),ok:(String)->Unit){
        val input=EditText(this).apply{setSingleLine(!multi);if(multi)imeOptions=0x1000000;setText(value);selectAll();maxLines=12;importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS}
        val content=if(folders.isEmpty()) input else LinearLayout(this).apply{
            orientation=LinearLayout.VERTICAL
            addView(input)
            addView(ListView(context).apply{
                adapter=ArrayAdapter(context,android.R.layout.simple_list_item_1,folders)
                setOnItemClickListener{_,_,index,_->
                    input.setText(folders[index])
                    input.setSelection(input.length())
                }
            },LinearLayout.LayoutParams(-1, minOf(dp(280),resources.displayMetrics.heightPixels/3)))
        }
        val dialog=AlertDialog.Builder(this).setTitle(title).setView(content).setPositiveButton("OK"){_,_->ok(input.text.toString().trim())}.setNegativeButton(android.R.string.cancel,null).create()
        if(multi)dialog.window?.addFlags(8192)
        dialog.show()
    }
    fun confirm(title:String,done:(Boolean)->Unit){
        AlertDialog.Builder(this).setMessage(title).setPositiveButton("OK"){_,_->done(true)}
            .setNegativeButton(android.R.string.cancel){_,_->done(false)}.setOnCancelListener{done(false)}.show()
    }
    fun job(block:()->Unit){thread {try{block()}catch(e:Exception){runOnUiThread{toast(l("Hiba","Error")+" · "+e.javaClass.simpleName)}}}}
    fun share(s:String)=startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,s),"6590B"))
    fun safe(i:Intent){runCatching{ startActivity(i) }.onFailure{toast(l("Nem támogatott","Unsupported"))}}
    // Only the immediate in-process recreation after a confirmed import
    // continues the unlocked session. Never put authorization in an Intent.
    private class Restored(val time:Long)
    override fun onRetainNonConfigurationInstance():Any? =
        if(restoring && !locked)Restored(SystemClock.elapsedRealtime()) else null
    override fun onCreate(b:Bundle?){
        db=Store(this)
        en=db.yes(K.Language)
        val dark=when(db[K.Dark]){"1"->false;"2"->true;else->resources.configuration.uiMode and 48==32}
        setTheme(if(dark)android.R.style.Theme_Material_NoActionBar else android.R.style.Theme_Material_Light_NoActionBar)
        super.onCreate(b)
        pending=intent
        val restored=lastNonConfigurationInstance as? Restored
        locked=pinLock.active && !(restored!=null && db.yes(K.RestoreOnce) &&
            SystemClock.elapsedRealtime()-restored.time in 0L..3000L)
        if(locked)window.addFlags(8192) else setup()
    }
    override fun onResume(){
        super.onResume()
        if(locked && pinLock.enabled)pinLock.unlock()
        else if(locked){
            android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("6590B")
                .setNegativeButton(l("Kilépés","Exit"),mainExecutor){_,_->finish()}.build()
                .authenticate(CancellationSignal(),mainExecutor,object:android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
                    override fun onAuthenticationSucceeded(r:android.hardware.biometrics.BiometricPrompt.AuthenticationResult){
                        unlocked()
                    }
                    override fun onAuthenticationError(code:Int,msg:CharSequence){finish()}
                })
        }
    }
    override fun onStop(){
        pinLock.dismiss()
        transferDialog?.dismiss()
        super.onStop()
        if(ready&&!restoring){
            save()
            if(pinLock.active&&!isInPictureInPictureMode&&!isFinishing)lockNow()
        }
    }
    val gestures by lazy{getSharedPreferences("gestures",MODE_PRIVATE)}
    lateinit var loadingLine:ProgressBar
    lateinit var searchRow:LinearLayout
    lateinit var resultLabel:TextView
    var query=""
    var searchId=0
    fun endSearch(){
        searchId++
        if(searchRow.visibility==View.VISIBLE)current?.s?.finder?.clear()
        query=""
        searchRow.visibility=View.GONE
    }
    fun findNext(back:Boolean){
        val id=++searchId
        val finder=tab.s.finder
        finder.displayFlags=GeckoSession.FINDER_DISPLAY_HIGHLIGHT_ALL
        finder.find(query,if(back)GeckoSession.FINDER_FIND_BACKWARDS else GeckoSession.FINDER_FIND_FORWARD).accept({r->
            if(searchId==id && r!=null)resultLabel.text="$query   "+if(r.found)"${r.current}/${r.total}" else "0/0"
        },{if(searchId==id)resultLabel.text="—"})
    }
    fun findPage(){
        ask(l("Keresés az oldalon","Find in page"),query){text->
            endSearch()
            if(text.isNotEmpty()){
                query=text
                resultLabel.text=text
                searchRow.visibility=View.VISIBLE
                findNext(false)
            }
        }
    }
    fun searchBar()=LinearLayout(this).apply{
        visibility=View.GONE
        gravity=Gravity.CENTER_VERTICAL
        setBackgroundColor(0xff102239.toInt())
        resultLabel=TextView(this@Main).apply{
            setTextColor(Color.WHITE);setSingleLine()
            ellipsize=android.text.TextUtils.TruncateAt.START
            setPadding(dp(12),0,0,0)
            setOnClickListener{findPage()}
        }
        addView(resultLabel,LinearLayout.LayoutParams(0,-2,1f))
        listOf("↑","↓","×").forEachIndexed{i,symbol->
            addView(TextView(this@Main).apply{
                text=symbol;textSize=23f;gravity=17;setTextColor(0xff74efda.toInt())
                contentDescription=listOf(l("Előző","Previous"),l("Következő","Next"),l("Bezárás","Close"))[i]
                setOnClickListener{if(i==2)endSearch() else findNext(i==0)}
            },dp(48),dp(48))
        }
    }
    fun gestureSettings(){
        val keys=listOf("pull","tabs")
        val labels=listOf(l("Lehúzásos frissítés","Pull to refresh"),l("Fülváltás a fülszámon húzva","Swipe tab counter to switch"))
        menu(l("Gesztusok","Gestures"),labels.mapIndexed{i,s->(if(gestures.getBoolean(keys[i],true))"✓ " else "○ ")+s}+
            l("Gyorsműveletek (↻ hosszan)","Quick actions (hold ↻)")){
            if(it==2)quickActions() else{
                gestures.edit().putBoolean(keys[it],!gestures.getBoolean(keys[it],true)).apply()
                gestureSettings()
            }
        }
    }
    fun quickActions(){
        menu("6590B",listOf(l("Oldal teteje","Top of page"),l("Oldal alja","Bottom of page"),
            l("Keresés az oldalon","Find in page"),l("Újratöltés gyorsítótár nélkül","Reload without cache"),
            l("URL másolása","Copy URL"),l("Megosztás","Share"),l("Gesztusok","Gestures"))){
            when(it){
                0->tab.s.panZoomController.scrollToTop()
                1->tab.s.panZoomController.scrollToBottom()
                2->findPage()
                3->tab.s.reload(GeckoSession.LOAD_FLAGS_BYPASS_CACHE)
                4->copy(tab.url)
                5->share(tab.url)
                6->gestureSettings()
            }
        }
    }
    fun setup(){
        ready=true
        runtime(this)
        policy()
        val root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL}
        root.setOnApplyWindowInsetsListener { v,i->
            v.setPadding(i.systemWindowInsetLeft,i.systemWindowInsetTop,i.systemWindowInsetRight,i.systemWindowInsetBottom)
            i
        }
        bar=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL;setBackgroundColor(0xff102239.toInt())}
        fun button(s:String,w:Int=39,action:()->Unit)=TextView(this).apply{
            text=s;textSize=if(w>40)13f else 22f;gravity=17;setTextColor(0xff74efda.toInt())
            setOnClickListener{action()};bar.addView(this,dp(w),dp(50))
        }
        button("‹"){onBackPressed()}
        reload=button("↻"){if(tab.loading)tab.s.stop() else tab.s.reload()}
        reload.setOnLongClickListener{quickActions();true}
        address=EditText(this).apply{
            setSingleLine();setTextColor(Color.WHITE);setHintTextColor(Color.LTGRAY);hint=l("Cím vagy keresés","Search or URL")
            textSize=16f;setSelectAllOnFocus(true);imeOptions=2 or 0x1000000;inputType=17
            importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO
            setOnEditorActionListener{_,_,_->navigate(text.toString());true}
        }
        bar.addView(address,LinearLayout.LayoutParams(0,dp(50),1f))
        vpn=button("VPN",51){vpnMenu()}
        number=button("1",42){tabMenu()}
        number.setOnLongClickListener{open(home());true}
        installTabSwipe()
        button("⋮"){more()}
        val frame=FrameLayout(this)
        web=PullView(this)
        web.setAutofillEnabled(true)
        frame.addView(web)
        loadingLine=ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal).apply{
            progressTintList=android.content.res.ColorStateList.valueOf(0xff16bfa3.toInt())
            visibility=View.GONE
        }
        frame.addView(loadingLine,FrameLayout.LayoutParams(-1,dp(3),Gravity.TOP))
        frame.addView(web.indicator,FrameLayout.LayoutParams(dp(42),dp(42),Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply{topMargin=dp(12)})
        welcome=LinearLayout(this).apply{
            orientation=LinearLayout.VERTICAL
            gravity=17
            addView(ImageView(this@Main).apply{setImageResource(R.mipmap.icon)},dp(88),dp(88))
            addView(TextView(this@Main).apply{text="6590B";textSize=32f;gravity=17;setPadding(0,dp(8),0,dp(24))})
            fun action(label:String,doIt:()->Unit){
                addView(Button(this@Main).apply{text=label;isAllCaps=false;setOnClickListener{doIt()}},dp(245),dp(54))
            }
            action(l("Keresés vagy webcím","Search or enter URL")){
                address.requestFocus()
                getSystemService(android.view.inputmethod.InputMethodManager::class.java).showSoftInput(address,0)
            }
            action("★  "+l("Könyvjelzők","Bookmarks")){library(K.Marks)}
            action("◈  "+l("Új privát fül","New private tab")){open(home(),true)}
        }
        frame.addView(welcome,FrameLayout.LayoutParams(-1,-1))
        play=TextView(this).apply{
            text="▶";textSize=18f;gravity=17;setTextColor(0xff102239.toInt())
            background=android.graphics.drawable.GradientDrawable().apply{shape=1;setColor(0xff52e6c6.toInt())}
            elevation=dp(5).toFloat()
            setOnClickListener{reader(if(reading)"stop" else "start")}
            setOnLongClickListener{readerMenu();true}
        }
        frame.addView(play,FrameLayout.LayoutParams(dp(48),dp(48),Gravity.END or Gravity.BOTTOM).apply{setMargins(0,0,dp(16),dp(18))})
        if(!db.yes(K.Bottom))root.addView(bar)
        searchRow=searchBar()
        root.addView(searchRow)
        root.addView(frame,LinearLayout.LayoutParams(-1,0,1f))
        if(db.yes(K.Bottom))root.addView(bar)
        setContentView(root)
        File(cacheDir,"images").listFiles()?.filter{it.lastModified()<System.currentTimeMillis()-3600000}?.forEach{it.delete()}
        tts=TextToSpeech(this){if(it==TextToSpeech.SUCCESS)voice()}
        val controller=engine.webExtensionController
        controller.ensureBuiltIn("resource://android/assets/reader/","reader@6590b.hu").accept({ e->
            if(e!=null)controller.setAllowedInPrivateBrowsing(e,true).accept({install(it?:e)},{install(e)})
        },{toast("Visual Reader · "+l("hiba","error"))})
        val once=db.yes(K.RestoreOnce)
        if(once)db[K.RestoreOnce]=false
        if(once||db.yes(K.Restore,true))db.rows(K.Tabs).forEach{ open(it.getString(0),false,it.optString(1),it.optString(2)) }
        if(once)pending=null
        receive()
        if(current==null)open(home())
        if(db.yes(K.Auto)&&!Guard.running&&db.rows(K.Profiles).isNotEmpty())connect()
        handler.post(object:Runnable{
            override fun run(){vpn.text=if(Guard.verified)"VPN ✓" else if(Guard.running)"VPN …" else "VPN";handler.postDelayed(this,1500)}
        })
    }
    fun home()=db[K.Home].ifEmpty{"about:blank"}
    override fun onNewIntent(i:Intent){super.onNewIntent(i);pending=i;if(ready&&!locked)receive()}
    fun receive(){
        val i=pending?:return
        pending=null
        val s=when(i.action){
            Intent.ACTION_SEND->i.getStringExtra(Intent.EXTRA_TEXT)
            Intent.ACTION_VIEW->i.dataString?.takeIf{http(it)}
            else->null
        }
        if(!s.isNullOrBlank())open(resolve(s))
    }
    fun http(s:String)=Uri.parse(s).scheme in listOf("https","http") && !Uri.parse(s).host.isNullOrEmpty()
    fun resolve(input:String):String{
        val s=input.trim()
        if(http(s))return s
        if(!s.contains(' ')&&s.contains('.')&&!s.contains("://"))return "https://$s"
        return db[K.Search].ifEmpty{"https://duckduckgo.com/?q=%s"}.replace("%s",Uri.encode(s))
    }
    fun navigate(s:String){
        web.requestFocus()
        getSystemService(android.view.inputmethod.InputMethodManager::class.java).hideSoftInputFromWindow(address.windowToken,0)
        tab.s.loadUri(resolve(s))
    }
    fun open(url:String,secret:Boolean=false,group:String="",state:String=""){
        if(!http(url)&&url!="about:blank")return
        val t=Tab(secret,url,group)
        tabs.add(t)
        val s=t.s
        s.settings.useTrackingProtection=db.yes(K.Track,true)
        s.settings.userAgentOverride=db[K.UA].ifBlank{null}
        s.navigationDelegate=object:NavigationDelegate{
            override fun onLocationChange(session:GeckoSession,url:String?,permissions:List<CP>,hasUserGesture:Boolean){
                if(restoring||isDestroyed)return
                if(url=="about:blank"){
                    t.url=url
                    if(t==current){welcome.visibility=0;address.setText("")}
                    return
                }
                if(url==null||!http(url))return
                if(t==current)welcome.visibility=8
                t.url=url
                // Fragment changes and history.replaceState keep the same reader alive.
                if(t==current)address.setText(url)
                if(!secret){
                    val h=db.rows(K.History)
                    if(h.lastOrNull()?.optString(0)!=url){h.add(JSONArray(listOf(url)));db[K.History]=JSONArray(h.takeLast(400))}
                    save()
                }
            }
            override fun onCanGoBack(session:GeckoSession,canGoBack:Boolean){t.back=canGoBack}
            override fun onLoadRequest(session:GeckoSession,r:NavigationDelegate.LoadRequest):GeckoResult<AllowOrDeny>?{
                if(r.target==NavigationDelegate.TARGET_WINDOW_NEW){
                    if(r.hasUserGesture&&http(r.uri))handler.post{open(r.uri,t.secret,t.group)}
                    return GeckoResult.deny()
                }
                return null
            }
        }
        s.progressDelegate=object:ProgressDelegate{
            override fun onPageStart(session:GeckoSession,url:String){t.loading=true;t.readerMode=false;t.progress=0;if(t==current){endSearch();loadingLine.progress=0;loadingLine.visibility=0;reload.text="×";if(http(url))welcome.visibility=8}}
            override fun onProgressChange(session:GeckoSession,progress:Int){
                t.progress=progress
                if(t==current)loadingLine.progress=progress
            }
            override fun onPageStop(session:GeckoSession,success:Boolean){t.loading=false;if(t==current){web.resetPull();loadingLine.visibility=8;reload.text="↻"}}
            override fun onSessionStateChange(session:GeckoSession,state:SessionState){if(!secret)t.state=state.toString().takeIf{it.length<120000}.orEmpty()}
        }
        s.contentDelegate=object:ContentDelegate{
            override fun onFullScreen(session:GeckoSession,fullScreen:Boolean){if(t==current)full(fullScreen)}
            override fun onExternalResponse(session:GeckoSession,response:WebResponse){
                response.body?.let{body->
                    val name=android.webkit.URLUtil.guessFileName(response.uri,response.headers["Content-Disposition"],response.headers["Content-Type"])
                    if(db.yes(K.Download))confirm(name){if(it)export(body,name) else body.close()} else export(body,name)
                }
            }
            override fun onContextMenu(session:GeckoSession,x:Int,y:Int,e:ContentDelegate.ContextElement){
                val url=e.linkUri?:e.srcUri?:return
                val img=e.srcUri
                val choices=mutableListOf(l("Új fül","New tab"),l("Privát fül","Private tab"),l("Másolás","Copy"),l("Megosztás","Share"))
                if(img!=null&&http(img))choices.addAll(listOf(l("Kép mentése","Save image"),l("Kép megosztása","Share image")))
                menu(url,choices){when(it){
                    0->open(url,t.secret)
                    1->open(url,true)
                    2->copy(url)
                    3->share(url)
                    4->download(img!!)
                    5->download(img!!,true)
                }}
            }
        }
        s.promptDelegate=object:PromptDelegate{
            override fun onFilePrompt(session:GeckoSession,prompt:PromptDelegate.FilePrompt):GeckoResult<PromptDelegate.PromptResponse>{
                val r=GeckoResult<PromptDelegate.PromptResponse>()
                pick { uri->r.complete(if(uri==null)prompt.dismiss() else prompt.confirm(this@Main,uri)) }
                return r
            }
        }
        s.permissionDelegate=object:PermissionDelegate{
            override fun onAndroidPermissionsRequest(session:GeckoSession,permissions:Array<String>?,callback:PermissionDelegate.Callback){
                request(permissions?:emptyArray()){if(it)callback.grant() else callback.reject()}
            }
            override fun onContentPermissionRequest(session:GeckoSession,p:CP):GeckoResult<Int>?{
                if(p.permission!=PermissionDelegate.PERMISSION_GEOLOCATION)return null
                val r=GeckoResult<Int>()
                confirm(p.uri+" · "+l("Helyadatok?","Location?")){r.complete(if(it)CP.VALUE_ALLOW else CP.VALUE_DENY)}
                return r
            }
            override fun onMediaPermissionRequest(session:GeckoSession,uri:String,video:Array<PermissionDelegate.MediaSource>?,audio:Array<PermissionDelegate.MediaSource>?,callback:PermissionDelegate.MediaCallback){
                confirm(uri+(if(video!=null)" 📷" else "")+(if(audio!=null)" 🎙" else "")){
                    if(it)callback.grant(video?.firstOrNull(),audio?.firstOrNull()) else callback.reject()
                }
            }
        }
        ext?.let{bind(t,it)}
        s.open(engine)
        select(t)
        val saved=runCatching{if(state.isNotEmpty())SessionState.fromString(state) else null}.getOrNull()
        if(saved==null)s.loadUri(url) else s.restoreState(saved)
    }
    fun select(t:Tab){
        endSearch()
        web.resetPull()
        loadingLine.progress=t.progress
        loadingLine.visibility=if(t.loading)0 else 8
        current?.let{reader("stop");it.s.setActive(false);web.releaseSession()}
        current=t
        welcome.visibility=if(t.url=="about:blank")0 else 8
        web.setSession(t.s)
        t.s.setActive(true)
        web.setAutofillEnabled(!t.secret)
        web.requestFocus()
        address.setText(if(t.url=="about:blank")"" else t.url)
        number.text=(if(t.secret)"◈ " else "")+tabs.size
        reload.text=if(t.loading)"×" else "↻"
        if(t.secret||pinLock.active)window.addFlags(8192) else window.clearFlags(8192)
    }
    fun save(){
        if(restoring||isDestroyed)return
        if(!db.yes(K.Restore,true))return
        val a=JSONArray()
        tabs.sortedBy{it==current}.filterNot{it.secret}.forEach{a.put(JSONArray(listOf(it.url,it.group,if(tabs.size<6||it==current)it.state else "")))}
        db[K.Tabs]=a
    }
    fun close(all:Boolean=false){
        endSearch()
        reader("stop")
        web.releaseSession()
        (if(all)tabs.toList() else listOf(tab)).forEach{
            if(!it.secret)closed.add(it.url to it.group)
            it.s.close();tabs.remove(it)
        }
        current=null
        tabs.lastOrNull()?.let{select(it)}?:open(home())
        save()
    }
    fun tabMenu(){
        val sorted=tabs.sortedBy{it.group}
        menu(l("Fülek","Tabs"),listOf("+ "+l("Új","New"),"◈ "+l("Privát","Private"),l("Csoport neve","Group name"),l("Aktuális bezárása","Close current"),l("Mind bezárása","Close all"),l("Visszaállítás","Reopen"))+sorted.map{
            (if(it==current)"✓ " else "")+(if(it.secret)"◈ " else "")+it.group+"  "+it.url.take(75)
        }){when(it){
            0->open(home())
            1->open(home(),true)
            2->ask(l("Csoport","Group"),tab.group){tab.group=it;save()}
            3->close()
            4->close(true)
            5->closed.removeLastOrNull()?.let{open(it.first,false,it.second)}?:toast("—")
            else->select(sorted[it-6])
        }}
    }
    fun full(on:Boolean){
        fullscreen=on
        bar.visibility=if(on)8 else 0
        play.visibility=bar.visibility
        window.decorView.systemUiVisibility=if(on)5894 else 0
    }
    override fun onBackPressed(){
        if(!ready||locked)return finish()
        when{
            searchRow.visibility==0->endSearch()
            fullscreen->{tab.s.exitFullScreen();full(false)}
            tab.back->tab.s.goBack()
            tabs.size>1->close()
            else->moveTaskToBack(true)
        }
    }
    override fun onUserLeaveHint(){
        if(ready&&!pinLock.active&&fullscreen&&packageManager.hasSystemFeature("android.software.picture_in_picture"))runCatching{enterPictureInPictureMode(PictureInPictureParams.Builder().build())}
    }
    override fun onDestroy(){
        pinLock.dismiss()
        transferDialog?.dismiss()
        handler.removeCallbacksAndMessages(null)
        tts?.shutdown()
        if(ready){web.releaseSession();tabs.forEach{it.s.close()}}
        super.onDestroy()
    }
    fun install(e:WebExtension){
        ext=e
        e.setMessageDelegate(object:WebExtension.MessageDelegate{
            override fun onConnect(port:WebExtension.Port){filter=port;filters()}
        },"filters")
        tabs.forEach{bind(it,e);if(it.url!="about:blank")it.s.reload()}
    }
    fun filters(){
        filter?.postMessage(JSONObject().put("hosts",db[K.Filters]).put("enabled",db.yes(K.Ads,true)).put("exceptions",db[K.Exceptions]))
    }
    fun bind(t:Tab,e:WebExtension){
        t.s.webExtensionController.setMessageDelegate(e,object:WebExtension.MessageDelegate{
            override fun onConnect(port:WebExtension.Port){
                if(t.port!=null && t.port!=port && t==current && reading)reader("stop")
                t.positionUrl=null
                t.port=port
                port.setDelegate(object:WebExtension.PortDelegate{
                    override fun onDisconnect(p:WebExtension.Port){
                        if(t.port!=p)return
                        t.port=null
                        t.positionUrl=null
                        if(t==current && reading && !isDestroyed)reader("stop")
                    }
                    override fun onPortMessage(message:Any,p:WebExtension.Port){
                        if(t!=current||t.port!=p||message !is JSONObject)return
                        if(message.has("run") && message.optLong("run")!=t.readerRun)return
                        when{
                            reading&&message.has("segments")->{
                                val id=message.getInt("request")
                                val batch=message.getJSONArray("segments")
                                thread{
                                    val result=runCatching{
                                        val breaker=WordBreak()
                                        val ranges=JSONArray()
                                        repeat(batch.length()){idx->
                                            val row=batch.getJSONArray(idx)
                                            ranges.put(JSONArray(breaker.offsets(row.getString(1),row.getString(0))))
                                        }
                                        ranges
                                    }.getOrNull()
                                    runOnUiThread{
                                        if(!isDestroyed && reading && t==current && t.port==p)
                                            p.postMessage(JSONObject().put("request",id).put("ranges",result?:JSONArray()))
                                    }
                                }
                            }
                            message.has("html")->export(message.getString("html").byteInputStream(),"6590B.html")
                            reading&&message.has("done")->reader("stop")
                            reading&&message.has("word")->{
                                t.position=message.getInt("i")
                                val page=message.optString("url").takeIf{http(it)}?:t.url
                                t.positionUrl=page
                                if(!t.secret){
                                    val rows=db.rows(K.Position)
                                    rows.removeAll{it.optString(0)==page}
                                    rows.add(JSONArray(listOf(page,t.position)))
                                    db[K.Position]=JSONArray(rows.takeLast(250))
                                    db[K.Count]=(db[K.Count].toLongOrNull()?:0)+1
                                }
                                if(db.yes(K.Speak))tts?.speak(message.getString("word"),TextToSpeech.QUEUE_FLUSH,null,"6590B")
                            }
                        }
                    }
                })
            }
        },"reader")
    }
    fun reader(cmd:String,restart:Boolean=false){
        if(cmd!="html"){
            reading=cmd=="start"&&tab.port!=null
            play.text=if(reading)"Ⅱ" else "▶"
            if(!reading)tts?.stop()
        }
        if(tab.port==null){if(cmd!="stop")toast(l("Az oldal nem érhető el az olvasó számára.","Reader unavailable on this page."));return}
        if(cmd=="mode")tab.readerMode=!tab.readerMode
        val samePage=tab.positionUrl?.substringBefore('#')==tab.url.substringBefore('#')
        if(cmd=="start"){
            tab.readerRun++
            if(restart)tab.position=0
            else if(!samePage)tab.position=if(tab.secret)0 else
                db.rows(K.Position).firstOrNull{it.optString(0)==tab.url}?.optInt(1)?:0
        }
        val payload=JSONObject().put("cmd",cmd).put("run",tab.readerRun)
            .put("speed",db[K.WPM].toIntOrNull()?:120).put("i",tab.position)
            .put("resume",samePage&&!restart)
        runCatching{tab.port?.postMessage(payload)}.onFailure{
            if(cmd!="html"){reading=false;play.text="▶";tts?.stop()}
        }
    }
    fun voice(){
        tts?.setSpeechRate(db[K.Rate].toFloatOrNull()?:1f)
        tts?.voices?.firstOrNull{it.name==db[K.Voice]&&!it.isNetworkConnectionRequired}?.let{tts?.voice=it}
    }
    fun readerMenu(){
        menu("Visual Reader · "+db[K.Count].ifEmpty{"0"}+" "+l("szó","words"),listOf(
            l("Olvasó mód","Reader mode"),"WPM · "+db[K.WPM].ifEmpty{"120"},flag(K.Speak)+" TTS",l("Beszédsebesség","Speech rate"),l("Hang","Voice"),l("Elejéről","Restart")
        )){when(it){
            0->reader("mode")
            1->ask("WPM ≥ 10",db[K.WPM].ifEmpty{"120"}){db[K.WPM]=(it.toIntOrNull()?:120).coerceIn(10,1200)}
            2->toggle(K.Speak)
            3->ask("0.2 – 4",db[K.Rate]){db[K.Rate]=(it.toFloatOrNull()?:1f).coerceIn(.2f,4f);voice()}
            4->{val voices=tts?.voices?.filterNot{it.isNetworkConnectionRequired}?.map{it.name}.orEmpty()
                if(voices.isEmpty())toast("—") else menu("TTS",voices){db[K.Voice]=voices[it];voice()}}
            5->{tab.position=0;db[K.Position]=JSONArray(db.rows(K.Position).filterNot{it.optString(0)==tab.url});reader("start",restart=true)}
        }}
    }
    fun policy(){
        val s=engine.settings
        s.allowInsecureConnections=if(db.yes(K.HTTPS,true))GeckoRuntimeSettings.HTTPS_ONLY else GeckoRuntimeSettings.ALLOW_ALL
        s.trustedRecursiveResolverUri="https://mozilla.cloudflare-dns.com/dns-query"
        s.setTrustedRecursiveResolverMode(if(db.yes(K.DNS))GeckoRuntimeSettings.TRR_MODE_ONLY else GeckoRuntimeSettings.TRR_MODE_DISABLED)
        s.javaScriptEnabled=db.yes(K.JS,true)
        s.automaticFontSizeAdjustment=false
        s.fontSizeFactor=db[K.Font].toFloatOrNull()?:1f
        s.contentBlocking.setAntiTracking(ContentBlocking.AntiTracking.STRICT)
        val c=if(db.yes(K.Cookies,true))ContentBlocking.CookieBehavior.ACCEPT_FIRST_PARTY else ContentBlocking.CookieBehavior.ACCEPT_ALL
        s.contentBlocking.setCookieBehavior(c).setCookieBehaviorPrivateMode(c)
        tabs.forEach{it.s.settings.useTrackingProtection=db.yes(K.Track,true)}
    }
    fun defaultOn(k:K)=k in listOf(K.Ads,K.HTTPS,K.JS,K.Track,K.Cookies,K.Restore)
    fun flag(k:K)=if(db.yes(k,defaultOn(k)))"✓ " else "○ "
    fun toggle(k:K){db[k]=!db.yes(k,defaultOn(k))}
    fun clear(){
        reader("stop")
        closed.clear()
        listOf(K.Tabs,K.Position,K.History,K.Count).forEach{db[it]=""}
        engine.storageController.clearData(StorageController.ClearFlags.ALL)
    }
    fun privacy(){
        val host=Uri.parse(tab.url).host.orEmpty()
        val exceptions=db[K.Exceptions].lines().filter{it.isNotBlank()}.toMutableSet()
        val keys=listOf(K.Ads,K.Track,K.HTTPS,K.JS,K.Cookies,K.DNS,K.Lock,K.Clear)
        val labels=listOf(l("Reklámszűrés","Block ads"),l("Követésvédelem","Tracking protection"),"HTTPS","JavaScript",l("Külső sütik tiltása","Block third-party cookies"),"DNS over HTTPS · Cloudflare",l("Biometrikus zár","Biometric lock"),l("Törlés kilépéskor","Clear on exit"))
        menu(l("Adatvédelem","Privacy"),keys.mapIndexed{i,k->flag(k)+labels[i]}+listOf(
            (if(host in exceptions)"○ " else "✓ ")+host,l("Szűrők frissítése","Update filters"),l("Gyorsítótár törlése","Clear cache"),l("Adatok és fülek törlése","Clear data and tabs"),(if(pinLock.enabled)"✓ " else "○ ")+l("PIN-zár","PIN lock")
        )){when(it){
            8->{if(!exceptions.add(host))exceptions.remove(host);db[K.Exceptions]=exceptions.joinToString("\n");filters();tab.s.reload()}
            9->job{
                val list=URL("https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts").openStream().bufferedReader().useLines{lines->lines.filter{it.startsWith("0.0.0.0 ")}.map{it.substring(8).trim().substringBefore(' ')}.filter{it.contains('.')}.take(35000).toList()}
                require(list.size>100)
                db[K.Filters]=list.joinToString("\n")
                runOnUiThread{filters();toast("✓ "+list.size)}
            }
            10->engine.storageController.clearData(StorageController.ClearFlags.ALL_CACHES)
            12->pinLock.settings()
            11->confirm(l("Törlés?","Clear?")){if(it){close(true);clear()}}
            else->{
                val k=keys[it]
                if(k==K.Lock && pinLock.enabled)toast(l("Előbb kapcsold ki a PIN-zárat.","Disable the PIN lock first."))
                else if(k==K.Lock&&!db.yes(k)&&getSystemService(android.hardware.biometrics.BiometricManager::class.java).canAuthenticate()!=0)toast(l("Nincs biometria","Biometrics unavailable"))
                else {toggle(k);filters();policy();tab.s.reload()}
            }
        }}
    }
    fun more(){
        menu("6590B",listOf(l("Előre","Forward"),l("Kezdőlap","Home"),l("Keresés az oldalon","Find in page"),
            "★ "+l("Mentés","Bookmark"),l("Könyvjelzők","Bookmarks"),l("Előzmények","History"),l("Letöltések","Downloads"),
            l("Asztali nézet","Desktop view"),l("Teljes képernyő","Fullscreen"),"Visual Reader",l("Megosztás","Share"),l("URL másolása","Copy URL"),
            "HTML","PDF",l("Nyomtatás","Print"),l("Kezdőképernyőre","Pin shortcut"),l("Adatvédelem","Privacy"),l("Beállítások","Settings"),l("Exportálás – böngészőadatok","Export browser data"),l("Importálás – böngészőadatok","Import browser data"),l("PIN-zár","PIN lock"),l("Kilépés","Exit")
        )){when(it){
            0->tab.s.goForward()
            1->tab.s.loadUri(home())
            2->findPage()
            3->{
                val folders=db.rows(K.Marks).map{it.optString(1)}.filter{it.isNotBlank()}.distinct().sorted()
                ask(l("Mappa","Folder"),folders=folders){name->
                    val rows=db.rows(K.Marks)
                    rows.add(JSONArray(listOf(tab.url,name)))
                    db[K.Marks]=JSONArray(rows)
                }
            }
            4->library(K.Marks)
            5->library(K.History)
            6->safe(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
            7->with(tab.s.settings){val desktop=userAgentMode!=GeckoSessionSettings.USER_AGENT_MODE_DESKTOP
                userAgentMode=if(desktop)GeckoSessionSettings.USER_AGENT_MODE_DESKTOP else GeckoSessionSettings.USER_AGENT_MODE_MOBILE
                viewportMode=if(desktop)GeckoSessionSettings.VIEWPORT_MODE_DESKTOP else GeckoSessionSettings.VIEWPORT_MODE_MOBILE
                tab.s.reload()}
            8->full(true)
            9->readerMenu()
            10->share(tab.url)
            11->copy(tab.url)
            12->reader("html")
            13->pdf(false)
            14->pdf(true)
            15->{
                val m=getSystemService(ShortcutManager::class.java)
                if(m.isRequestPinShortcutSupported&&http(tab.url))m.requestPinShortcut(ShortcutInfo.Builder(this,java.util.UUID.randomUUID().toString().replace("-",""))
                    .setShortLabel(Uri.parse(tab.url).host!!).setIcon(android.graphics.drawable.Icon.createWithResource(this,R.mipmap.icon))
                    .setIntent(Intent(Intent.ACTION_VIEW,Uri.parse(tab.url),this,Main::class.java)).build(),null)
                else toast("—")
            }
            16->privacy()
            17->settings()
            18->transfer(false)
            19->transfer(true)
            20->pinLock.settings()
            21->{save();if(db.yes(K.Clear))clear();finishAndRemoveTask()}
        }}
    }
    fun library(k:K){
        val a=db.rows(k)
        val rows=if(k==K.Marks)a.sortedBy{it.optString(1)} else a.reversed()
        if(rows.isEmpty())return toast(l("Üres","Empty"))
        menu("6590B",rows.map{it.optString(1)+"  "+it.optString(0)}){i->
            val row=rows[i]
            menu(row.getString(0),listOf(l("Megnyitás","Open"),l("Törlés","Delete"))){
                if(it==0)navigate(row.getString(0)) else {a.remove(row);db[k]=JSONArray(a)}
            }
        }
    }
    fun settings(){
        menu("6590B",listOf("Magyar / English",l("Téma","Theme"),l("Kereső","Search"),l("Kezdőlap","Home"),l("Betűméret","Font scale"),"User-Agent",
            flag(K.Bottom)+l("Alsó címsor","Bottom bar"),flag(K.Restore)+l("Fülek visszaállítása","Restore tabs"),
            l("Könyvjelzők exportálása","Export bookmarks"),l("Könyvjelzők importálása","Import bookmarks"),flag(K.Download)+l("Letöltés megerősítése","Confirm download"),
            l("Alapértelmezett böngésző","Default browser"),"VPN","Visual Reader",l("Frissítések","Updates"),l("Névjegy","About"),l("Alkalmazás megosztása","Share app"),l("Gesztusok","Gestures"),l("PIN-zár","PIN lock")
        )){when(it){
            0->{toggle(K.Language);en=!en;address.hint=l("Cím vagy keresés","Search or URL");settings()}
            1->menu(l("Téma","Theme"),listOf("Auto",l("Világos","Light"),l("Sötét","Dark"))){db[K.Dark]=it;save();recreate()}
            2->menu(l("Kereső","Search"),listOf("Google","Bing","DuckDuckGo","Brave",l("Egyéni","Custom"))){
                if(it==4)ask("https://…%s"){if(it.startsWith("https://")&&it.contains("%s"))db[K.Search]=it}
                else db[K.Search]="https://"+listOf("www.google.com/search","www.bing.com/search","duckduckgo.com/","search.brave.com/search")[it]+"?q=%s"
            }
            3->ask("URL",db[K.Home]){if(it.isEmpty()||http(it))db[K.Home]=it}
            4->ask("0.5 – 3",db[K.Font]){db[K.Font]=(it.toFloatOrNull()?:1f).coerceIn(.5f,3f);policy()}
            5->ask("User-Agent",db[K.UA]){ua->db[K.UA]=ua;tabs.forEach{it.s.settings.userAgentOverride=ua.ifBlank{null}};tab.s.reload()}
            6->{toggle(K.Bottom);save();recreate()}
            7->{toggle(K.Restore);db[K.Tabs]="";save()}
            8->export(db[K.Marks].ifEmpty{"[]"}.byteInputStream(),"6590B.json")
            9->pick{u->if(u!=null)job{
                val a=JSONArray(read(u))
                val rows=db.rows(K.Marks)
                repeat(a.length()){val r=a.getJSONArray(it);if(http(r.getString(0)))rows.add(r)}
                db[K.Marks]=JSONArray(rows)
                runOnUiThread{toast("✓")}
            }}
            10->toggle(K.Download)
            11->safe(getSystemService(RoleManager::class.java).createRequestRoleIntent(RoleManager.ROLE_BROWSER))
            12->vpnMenu()
            13->readerMenu()
            14->update()
            15->confirm("6590B\nProgram ID · $PID\nGeckoView · MPL 2.0\nWireGuard · Apache 2.0\n"+l("Licencek megnyitása?","Open licenses?")){if(it)open(SITE+"source_code/readme.html")}
            16->share(SITE)
            17->gestureSettings()
            18->pinLock.settings()
        }}
    }
    fun copy(s:String)=getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("6590B",s))

    fun download(url:String,send:Boolean=false){
        fun start()=job{
            val conn=URL(url).openConnection().apply{connectTimeout=12000;readTimeout=20000}
            val type=conn.contentType?.substringBefore(';')?:"image/*"
            require(type.startsWith("image/"))
            val name=android.webkit.URLUtil.guessFileName(url,null,type)
            if(send){
                val dir=File(cacheDir,"images").apply{mkdirs()}
                val f=File.createTempFile("img",".bin",dir)
                conn.getInputStream().use{src->f.outputStream().use{src.copyTo(it)}}
                val uri=androidx.core.content.FileProvider.getUriForFile(this,"$packageName.files",f)
                runOnUiThread{safe(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(type)
                    .putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),"6590B"))}
            }else{
                val body=conn.getInputStream()
                runOnUiThread{export(body,name)}
            }
        }
        if(db.yes(K.Download)&&!send)confirm(url){if(it)start()} else start()
    }
    fun downloaded(name:String){
        toast("✓ $name")
        val n=getSystemService(NotificationManager::class.java)
        n.createNotificationChannel(NotificationChannel("downloads","6590B",NotificationManager.IMPORTANCE_LOW))
        fun post(){n.notify(name.hashCode(),Notification.Builder(this,"downloads")
            .setSmallIcon(R.drawable.orbit).setContentTitle("6590B").setContentText("✓ $name").setAutoCancel(true).build())}
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)
            request(arrayOf("android.permission.POST_NOTIFICATIONS")){if(it)post()}
        else post()
    }
    fun pick(action:String=Intent.ACTION_OPEN_DOCUMENT,name:String="",cb:(Uri?)->Unit){
        if(fileResult!=null)return cb(null)
        fileResult=cb
        startActivityForResult(Intent(action).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_TITLE,name),21)
    }
    fun read(u:Uri)=contentResolver.openInputStream(u)!!.bufferedReader().use{it.readText().also{require(it.length<4000000)}}
    fun export(stream:InputStream,name:String){
        pick(Intent.ACTION_CREATE_DOCUMENT,name){u->job{
            stream.use{input->if(u!=null){contentResolver.openOutputStream(u)!!.use{input.copyTo(it)};runOnUiThread{downloaded(name)}}}
        }}
    }
    fun pdf(print:Boolean){
        tab.s.saveAsPdf().accept({input->
            if(input!=null){
                if(!print)export(input,"6590B.pdf")
                else getSystemService(android.print.PrintManager::class.java).print("6590B",Pdf(input,cacheDir),null)
            }
        },{toast("PDF ×")})
    }
    fun request(p:Array<String>,cb:(Boolean)->Unit){
        if(perm!=null)return cb(false)
        perm=cb;requestPermissions(p,22)
    }
    override fun onRequestPermissionsResult(code:Int,p:Array<out String>,results:IntArray){
        val cb=perm;perm=null;cb?.invoke(results.isNotEmpty()&&results.all{it==0})
    }
    override fun onActivityResult(code:Int,result:Int,i:Intent?){
        super.onActivityResult(code,result,i)
        if(code==21){val cb=fileResult;fileResult=null;cb?.invoke(if(result==RESULT_OK)i?.data else null)}
        if(code==23&&result==RESULT_OK)startGuard()
    }
    fun vpnMenu(){
        val rows=db.rows(K.Profiles)
        val empty=l("Nincs konfigurált VPN-szerver.","No VPN server configured.")
        val title=if(rows.isEmpty())empty else rows.first().optString(0)+" · "+Guard.status
        val items=mutableListOf(if(db.yes(K.Full))"Full VPN" else "Browser VPN",
            if(Guard.running)l("Bontás","Disconnect") else l("Kapcsolódás","Connect"),
            l("Ország","Country"),"+ "+l("Profil","Profile"),".conf","QR · "+l("képfájl","image"),
            flag(K.Auto)+l("Indításkor kapcsolódás","Connect on startup"),flag(K.Split)+"Split tunneling",
            "Android · Kill Switch",l("Publikus IP","Public IP")+" · ipify.org")
        menu(title,items+rows.map{it.optString(1)+" · "+it.getString(0)}){i->
            if(Guard.running&&i !in listOf(1,6,8,9))return@menu toast(l("Előbb bontsd a kapcsolatot.","Disconnect first."))
            when(i){
                0->{toggle(K.Full);vpnMenu()}
                1->if(Guard.running){stopService(Intent(this,Guard::class.java));Guard.status=""}else if(rows.isEmpty())toast(empty) else connect()
                2->{
                    val countries=rows.map{it.getString(1)}.distinct()
                    if(countries.isEmpty())toast(empty) else menu(l("Ország","Country"),countries){idx->
                        val group=rows.filter{it.getString(1)==countries[idx]}
                        menu(countries[idx],group.map{it.getString(0)}){choose(rows,group[it])}
                    }
                }
                3->editProfile(rows,null,"")
                4,5->pick{u->if(u!=null)job{
                    val raw=if(i==4)read(u) else decodeQr(u)
                    parseProfile(raw)
                    runOnUiThread{editProfile(rows,null,raw)}
                }}
                6->{toggle(K.Auto);vpnMenu()}
                7->{toggle(K.Split);vpnMenu()}
                8->safe(Intent(Settings.ACTION_VPN_SETTINGS))
                9->job{
                    val ip=URL("https://api64.ipify.org").readText().trim()
                    require(android.util.Patterns.IP_ADDRESS.matcher(ip).matches())
                    runOnUiThread{toast(ip)}
                }
                else->{
                    val row=rows[i-items.size]
                    menu(row.getString(0),listOf(l("Kiválasztás","Select"),l("Szerkesztés","Edit"),l("Törlés","Delete"))){
                        when(it){
                            0->choose(rows,row)
                            1->editProfile(rows,row,row.getString(2))
                            2->confirm(l("Törlés?","Delete?")){if(it){rows.remove(row);db[K.Profiles]=JSONArray(rows);vpnMenu()}}
                        }
                    }
                }
            }
        }
    }
    fun decodeQr(uri:Uri):String{
        val b=ImageDecoder.decodeBitmap(ImageDecoder.createSource(contentResolver,uri)){d,info,_->
            d.allocator=ImageDecoder.ALLOCATOR_SOFTWARE
            d.setTargetSampleSize(maxOf(1,maxOf(info.size.width,info.size.height)/1600))
        }
        val pixels=IntArray(b.width*b.height)
        b.getPixels(pixels,0,b.width,0,0,b.width,b.height)
        val src=com.google.zxing.RGBLuminanceSource(b.width,b.height,pixels)
        return com.google.zxing.qrcode.QRCodeReader().decode(com.google.zxing.BinaryBitmap(com.google.zxing.common.HybridBinarizer(src))).text
    }
    fun choose(rows:MutableList<JSONArray>,row:JSONArray){
        rows.remove(row);rows.add(0,row);db[K.Profiles]=JSONArray(rows);vpnMenu()
    }
    fun editProfile(rows:MutableList<JSONArray>,row:JSONArray?,raw:String){
        ask(l("Név","Name"),row?.optString(0)?:""){name->
            ask(l("Ország","Country"),row?.optString(1)?:""){country->
                ask("WireGuard · DNS + Address + Peer",raw,true){conf->
                    try{
                        require(name.isNotEmpty()&&country.isNotEmpty())
                        parseProfile(conf)
                        if(row!=null)rows.remove(row)
                        choose(rows,JSONArray(listOf(name,country,conf)))
                    }catch(_:Exception){toast(l("Érvénytelen profil","Invalid profile"))}
                }
            }
        }
    }
    fun connect(){
        try{
            tunnelConfig(db.rows(K.Profiles).first().getString(2),db.yes(K.Full),db.yes(K.Split),packageName)
            val intent=VpnService.prepare(this)
            if(intent!=null)startActivityForResult(intent,23) else startGuard()
        }catch(_:Exception){toast("DNS · AllowedIPs = 0.0.0.0/0, ::/0")}
    }
    fun startGuard(){
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)
            request(arrayOf("android.permission.POST_NOTIFICATIONS")){startForegroundService(Intent(this,Guard::class.java))}
        else startForegroundService(Intent(this,Guard::class.java))
    }
    fun update()=job{
        val meta=JSONObject(URL(SITE+"release.json").readText())
        val code=meta.getLong("code")
        val own=packageManager.getPackageInfo(packageName,PackageManager.GET_SIGNING_CERTIFICATES)
        if(code<=own.longVersionCode)runOnUiThread{toast(l("Naprakész","Up to date"))}
        else runOnUiThread{
            confirm(l("Frissítés letöltése?","Download update?")+" #$code"){if(it)job{
                val f=File(File(cacheDir,"updates").apply{mkdirs()},"$code.apk")
                val hash=java.security.MessageDigest.getInstance("SHA-256")
                val url=URL("https://github.com/ae6820dc/9062/releases/download/6590b-$code/browser.apk")
                java.security.DigestInputStream(url.openStream(),hash).use{input->f.outputStream().use{input.copyTo(it)}}
                require(hash.digest().joinToString(""){"%02x".format(it)}==meta.getString("sha256"))
                val apk=packageManager.getPackageArchiveInfo(f.path,PackageManager.GET_SIGNING_CERTIFICATES)!!
                require(apk.packageName==packageName&&apk.longVersionCode==code&&apk.signingInfo!!.apkContentsSigners.contentEquals(own.signingInfo!!.apkContentsSigners))
                val uri=androidx.core.content.FileProvider.getUriForFile(this,"$packageName.files",f)
                runOnUiThread{safe(Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))}
            }}
        }
    }
}
