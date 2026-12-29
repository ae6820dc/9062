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
    if(!importing && !pinLock.enabled){
        confirm(l("Az exportáláshoz először állíts be alkalmazás-PIN-t. Megnyitod a PIN-zárat?",
            "Set an app PIN before exporting. Open PIN lock?")){if(it)pinLock.settings()}
        return
    }
    if(importing && Guard.running)return toast(l("Előbb bontsd a VPN-kapcsolatot.","Disconnect VPN first."))
    val action=if(importing)Intent.ACTION_OPEN_DOCUMENT else Intent.ACTION_CREATE_DOCUMENT
    pick(action,if(importing)"" else "6590B.backup"){uri->
        if(uri==null)return@pick
        if(pinLock.enabled)verifyTransfer{runTransfer(uri,importing,it)}
        else afterUnlock{backupCode(uri,false)}
    }
}

// Used on a new device, for an older PIN, or for pre-PIN password backups.
private fun Main.backupCode(uri:Uri,legacy:Boolean){
    if(locked||isFinishing||isDestroyed)return
    val input=EditText(this).apply{
        setSingleLine()
        hint=if(legacy)l("Eredeti mentési jelszó","Original backup password") else l("A mentés PIN-je","Backup PIN")
        inputType=if(legacy)InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            else InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
        importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        imeOptions=EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING or EditorInfo.IME_ACTION_DONE
        isSaveEnabled=false
        filterTouchesWhenObscured=true
    }
    val d=AlertDialog.Builder(this).setTitle(if(legacy)l("Korábbi mentés","Older backup") else "6590B · PIN")
        .setView(input).setPositiveButton("OK",null).setNegativeButton(android.R.string.cancel,null).create()
    d.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    d.setOnDismissListener{input.text.clear();if(transferDialog===d)transferDialog=null}
    transferDialog=d
    d.show()
    val button=d.getButton(AlertDialog.BUTTON_POSITIVE)
    button.setOnClickListener{
        val code=CharArray(input.length()){input.text[it]}
        try{
            if(if(legacy)code.size<10 else !PinVerifier.valid(code)){
                input.error=if(legacy)l("Legalább 10 karakter","At least 10 characters") else l("4–12 számjegy","4–12 digits")
                return@setOnClickListener
            }
            input.text.clear()
            d.dismiss()
            runTransfer(uri,true,code,legacy)
        }finally{code.fill('0')}
    }
    input.setOnEditorActionListener{_,_,_->button.performClick();true}
}

private fun Main.runTransfer(uri:Uri,importing:Boolean,code:CharArray,legacy:Boolean=false){
    if(locked||transferBusy||isFinishing||isDestroyed)return
    val bytes=try{if(importing)null else snapshot()}catch(_:Exception){
        return toast(l("Mentési hiba","Backup failed"))
    }
    val pass=code.copyOf()
    transferBusy=true
    toast(l("Feldolgozás…","Processing…"))
    thread{
        val result=runCatching{
            if(bytes==null)contentResolver.openInputStream(uri)!!.use{
                if(legacy)BackupCipher.decryptLegacy(pass,it) else BackupCipher.decrypt(pass,it)
            }else{
                val sealed=BackupCipher.encrypt(pass,bytes)
                contentResolver.openOutputStream(uri,"wt")!!.use{it.write(sealed)}
                null
            }
        }
        pass.fill('0');bytes?.fill(0)
        runOnUiThread{
            transferBusy=false
            if(isDestroyed||isFinishing){
                result.getOrNull()?.fill(0)
                return@runOnUiThread
            }
            afterUnlock{
                try{
                    val data=result.getOrThrow()
                    if(data==null)toast(l("Exportálás kész","Export complete"))
                    else try{restorePrompt(data)}finally{data.fill(0)}
                }catch(_:BackupCipher.LegacyPasswordRequired){
                    backupCode(uri,true)
                }catch(_:javax.crypto.AEADBadTagException){
                    if(importing)confirm(l("Hibás kód vagy sérült mentés. Megpróbálod a mentés eredeti kódjával?",
                        "Incorrect code or damaged backup. Try the original code?")){if(it)backupCode(uri,legacy)}
                    else toast(l("Mentési hiba","Backup failed"))
                }catch(_:Exception){
                    toast(if(importing)l("Érvénytelen vagy olvashatatlan mentés","Invalid or unreadable backup") else l("Mentési hiba","Backup failed"))
                }
            }
        }
    }
}
