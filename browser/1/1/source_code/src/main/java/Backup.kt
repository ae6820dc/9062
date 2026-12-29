package hu.b6590.app

import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.text.InputType
import android.view.*
import android.view.inputmethod.EditorInfo
import android.widget.*
import org.json.*
import kotlin.concurrent.thread

private val portable=K.values().filterNot{it in setOf(K.DB,K.KEY,K.RestoreOnce,K.Pin,K.PinUntil,K.PinFailures,K.Lock)}
private val options=listOf("pull","tabs")

private fun Main.snapshot():ByteArray{
    val values=JSONObject()
    for(k in portable)if(k!=K.Tabs)values.put(k.id,db[k])
    val pages=JSONArray()
    tabs.sortedBy{it==current}.filterNot{it.secret}.forEach{
        // Do not transfer Gecko session blobs: they can contain form and site state.
        pages.put(JSONArray(listOf(it.url,it.group,"")))
    }
    values.put(K.Tabs.id,pages.toString())
    val content=JSONObject().put("program",PID).put("format",1).put("records",values)
    for(key in options)content.put(key,gestures.getBoolean(key,true))
    return content.toString().toByteArray()
}

private fun Main.restorePrompt(data:ByteArray){
    val content=JSONObject(String(data,Charsets.UTF_8))
    require(content.getString("program")==PID && content.getInt("format")==1)
    val values=content.getJSONObject("records")
    val rows=portable.associateWith{values.getString(it.id).also{v->require(v.toByteArray().size<1900000)}}
    val prefs=options.associateWith{content.getBoolean(it)}
    fun count(k:K):Int{
        val array=JSONArray(rows.getValue(k).ifEmpty{"[]"})
        repeat(array.length()){i->
            val row=array.getJSONArray(i)
            val first=row.getString(0)
            if(k==K.Tabs)require((http(first)||first=="about:blank") && row.optString(2).isEmpty())
            if(k==K.Profiles)row.getString(2)
        }
        return array.length()
    }
    val marks=count(K.Marks)
    val profiles=count(K.Profiles)
    val pages=count(K.Tabs)
    count(K.History);count(K.Position)
    val summary=l("Könyvjelzők: $marks · Fülek: $pages · VPN: $profiles\n\nLecseréled a böngésző adatait és beállításait? A helyi zárolás megmarad. A böngésző újraindul.",
        "Bookmarks: $marks · Tabs: $pages · VPN: $profiles\n\nReplace browser data and settings? Your local lock stays in place. The browser will restart.")
    confirm(summary){yes->
        if(!yes || locked || restoring)return@confirm
        if(Guard.running)return@confirm toast(l("Előbb bontsd a VPN-kapcsolatot.","Disconnect VPN first."))
        val previous=options.associateWith{gestures.getBoolean(it,true)}
        fun write(flags:Map<String,Boolean>):Boolean{
            val editor=gestures.edit()
            flags.forEach{(key,value)->editor.putBoolean(key,value)}
            return editor.commit()
        }
        try{
            db.restore(rows){check(write(prefs))}
        }catch(_:Exception){
            write(previous)
            return@confirm toast(l("Sikertelen visszaállítás","Restore failed"))
        }
        restoring=true
        toast(l("Importálás kész","Import complete"))
        intent=Intent(this,Main::class.java)
        recreate()
    }
}

fun Main.transfer(importing:Boolean){
    if(transferBusy || locked)return
    if(importing && Guard.running)return toast(l("Előbb bontsd a VPN-kapcsolatot.","Disconnect VPN first."))
    fun password(uri:Uri){
        if(locked||isFinishing||isDestroyed)return
        fun field(label:String)=EditText(this).apply{
            setSingleLine()
            hint=label
            inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
            imeOptions=EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
            isSaveEnabled=false
            filterTouchesWhenObscured=true
        }
        val first=field(l("Mentési jelszó (min. 10 karakter)","Backup password (min. 10 characters)"))
        val second=field(l("Jelszó ismét","Repeat password"))
        val box=LinearLayout(this).apply{
            orientation=LinearLayout.VERTICAL
            val pad=dp(18)
            setPadding(pad,pad,pad,0)
            addView(first)
            if(!importing)addView(second)
        }
        val d=AlertDialog.Builder(this).setTitle(if(importing)l("Importálás","Import") else l("Titkosított exportálás","Encrypted export"))
            .setView(box).setPositiveButton("OK",null).setNegativeButton(android.R.string.cancel,null).create()
        d.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        d.setOnDismissListener{first.text.clear();second.text.clear();if(transferDialog===d)transferDialog=null}
        transferDialog=d
        d.show()
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
            if(locked||transferBusy)return@setOnClickListener
            if(first.length()<10 || (!importing && !android.text.TextUtils.equals(first.text,second.text))){
                first.error=l("Legalább 10 karakter, egyező jelszavak","Use matching passwords of at least 10 characters")
                return@setOnClickListener
            }
            val pass=CharArray(first.length()){first.text[it]}
            first.text.clear();second.text.clear()
            d.dismiss()
            transferBusy=true
            val bytes=try{if(importing)null else snapshot()}catch(_:Exception){
                pass.fill('0');transferBusy=false;return@setOnClickListener toast(l("Mentési hiba","Backup failed"))
            }
            toast(l("Feldolgozás…","Processing…"))
            thread{
                val result=runCatching{
                    if(bytes==null)contentResolver.openInputStream(uri)!!.use{BackupCipher.decrypt(pass,it)}
                    else{
                        val sealed=BackupCipher.encrypt(pass,bytes)
                        contentResolver.openOutputStream(uri,"wt")!!.use{it.write(sealed)}
                        null
                    }
                }
                pass.fill('0');bytes?.fill(0)
                runOnUiThread{
                    transferBusy=false
                    if(isDestroyed||isFinishing)return@runOnUiThread
                    afterUnlock{
                        try{
                            val data=result.getOrThrow()
                            if(data==null)toast(l("Exportálás kész","Export complete"))
                            else try{restorePrompt(data)}finally{data.fill(0)}
                        }catch(_:Exception){
                            toast(if(importing)l("Hibás jelszó vagy érvénytelen mentés","Wrong password or invalid backup") else l("Mentési hiba","Backup failed"))
                        }
                    }
                }
            }
        }
    }
    val msg=l("A mentés a könyvjelzőket, előzményeket, normál fülek címeit és csoportjait, olvasási adatokat, beállításokat és VPN-profilokat a privát kulcsokkal együtt tartalmazza. A PIN, a privát fülek, a webhelyadatok és a letöltött fájlok kimaradnak. Külön mentési jelszó szükséges.",
        "Includes bookmarks, history, regular tabs, reading data, settings and VPN profiles including private keys. Excludes the PIN, private tabs, site data and downloads. A separate backup password is required.")
    confirm(msg){yes->if(yes&&!locked){
        val action=if(importing)Intent.ACTION_OPEN_DOCUMENT else Intent.ACTION_CREATE_DOCUMENT
        pick(action,if(importing)"" else "6590B.backup"){u->if(u!=null)afterUnlock{password(u)}}
    }}
}
