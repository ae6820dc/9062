package hu.b6590.app

import android.app.AlertDialog
import android.text.InputType
import android.view.*
import android.view.inputmethod.EditorInfo
import android.widget.*
import kotlin.concurrent.thread

class PinLock(private val main:Main){
    private val db get()=main.db
    private fun l(hu:String,en:String)=main.l(hu,en)
    val enabled get()=db[K.Pin].isNotEmpty()
    val active get()=enabled || db.yes(K.Lock)
    private var dialog:AlertDialog?=null
    private var epoch=0
    fun dismiss(){
        epoch++
        dialog?.dismiss()
        dialog=null
    }
    fun settings(){
        if(!enabled){
            if(db.yes(K.Lock))main.confirm(l("A PIN váltsa fel a biometrikus zárat?","Replace the biometric lock with a PIN?")){if(it)enroll()}
            else enroll()
            return
        }
        main.menu("PIN",listOf(l("PIN módosítása","Change PIN"),l("PIN kikapcsolása","Disable PIN"),l("Zárolás most","Lock now"))){choice->
            if(choice==2){main.lockNow();unlock()}
            else checkPin(false){
                if(choice==0)enroll()
                else {
                    db[K.Pin]=""
                    if(!main.tab.secret)main.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                    main.toast(l("PIN kikapcsolva","PIN disabled"))
                }
            }
        }
    }
    fun unlock()=prompt(false,true){main.unlocked(it)}
    fun verifyTransfer(action:(CharArray)->Unit)=prompt(false,false,action)
    private fun enroll()=prompt(true,false){}
    private fun checkPin(lock:Boolean,ok:()->Unit)=prompt(false,lock){ok()}
    private fun prompt(create:Boolean,lock:Boolean,ok:(CharArray)->Unit){
        if(main.isFinishing || main.isDestroyed || dialog!=null)return
        val token=++epoch
        fun field(label:String)=EditText(main).apply{
            hint=label
            setSingleLine()
            inputType=InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
            importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
            imeOptions=EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING or EditorInfo.IME_ACTION_DONE
            isSaveEnabled=false
            filterTouchesWhenObscured=true
        }
        val pin=field(l("PIN (4–12 számjegy)","PIN (4–12 digits)"))
        val repeat=field(l("PIN újra","Confirm PIN"))
        val info=TextView(main)
        val box=LinearLayout(main).apply{
            orientation=LinearLayout.VERTICAL
            val pad=main.dp(20)
            setPadding(pad,pad,pad,pad)
            addView(pin)
            if(create){
                addView(repeat)
                info.text=l("Elfelejtett PIN esetén csak az alkalmazás adatainak törlésével lehet újrakezdeni.","Forgetting your PIN requires clearing app data.")
            }
            addView(info)
        }
        val d=AlertDialog.Builder(main).setTitle(if(create)l("Új PIN","New PIN") else "6590B · PIN")
            .setView(box).setPositiveButton("OK",null)
            .setNegativeButton(if(lock)l("Kilépés","Exit") else l("Mégse","Cancel")){_,_->if(lock)main.finish()}
            .setCancelable(!lock).create()
        dialog=d
        d.setOnDismissListener{
            pin.text.clear();repeat.text.clear()
            if(dialog===d)dialog=null
        }
        d.window?.apply{
            addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            if(lock)setDimAmount(1f)
            setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE)
        }
        pin.requestFocus()
        d.show()
        val submit=d.getButton(AlertDialog.BUTTON_POSITIVE)
        submit.setOnClickListener{
            val left=(db[K.PinUntil].toLongOrNull()?:0L)-System.currentTimeMillis()
            if(!create && left>0){
                info.text=l("Várj még ","Try again in ")+((left+999)/1000)+" s"
                return@setOnClickListener
            }
            val chars=CharArray(pin.length()){pin.text[it]}
            if(!PinVerifier.valid(chars) || (create && (repeat.length()!=chars.size || chars.indices.any{repeat.text[it]!=chars[it]}))){
                chars.fill('0')
                info.text=l("4–12 számjegyet adj meg, megerősítéskor ugyanazt.","Enter 4–12 digits and match the confirmation.")
                return@setOnClickListener
            }
            val old=db[K.Pin]
            submit.isEnabled=false
            pin.isEnabled=false;repeat.isEnabled=false
            info.text="…"
            thread{
                val result=runCatching{
                    if(create)PinVerifier.create(chars) else if(PinVerifier.matches(chars,old))old else ""
                }
                main.runOnUiThread{
                    try{
                    if(token!=epoch || !d.isShowing || main.isDestroyed || main.isFinishing)return@runOnUiThread
                    val value=result.getOrNull()
                    if(value.isNullOrEmpty()){
                        if(value!=null){
                            val attempts=(db[K.PinFailures].toIntOrNull()?:0)+1
                            db[K.PinFailures]=attempts
                            db[K.PinUntil]=System.currentTimeMillis()+PinVerifier.delayMillis(attempts)
                        }
                        info.text=if(value==null)l("Ellenőrzési hiba","Verification error") else l("Hibás PIN","Incorrect PIN")
                        pin.text.clear();pin.isEnabled=true;repeat.isEnabled=true;submit.isEnabled=true;pin.requestFocus()
                    }else{
                        db[K.PinFailures]=0;db[K.PinUntil]=0
                        if(create){
                            db[K.Pin]=value
                            db[K.Lock]=false
                            main.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                            main.toast(l("PIN beállítva","PIN set"))
                        }
                        dialog=null
                        d.dismiss()
                        ok(chars)
                    }
                    }finally{chars.fill('0')}
                }
            }
        }
        if(create)pin.setOnEditorActionListener{_,_,_->repeat.requestFocus();true}
        (if(create)repeat else pin).setOnEditorActionListener{_,_,_->if(submit.isEnabled)submit.performClick();true}
    }
}
