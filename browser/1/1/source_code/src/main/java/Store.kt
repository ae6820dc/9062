package hu.b6590.app

import android.content.Context
import android.security.keystore.*
import java.security.KeyStore
import javax.crypto.*
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONArray

enum class K(val id:String) {
    DB("042a8baf0c8d0b28d319aa62e4c5bf72"),
    KEY("35a0187cc68179462ca4b3a24b7b5f2c"),
    Tabs("47611104d91a51d9ebcf430920f9f849"),
    Marks("e6f26b9f54cc48b26e75cdd134f783a6"),
    History("3af096a2dc5b4afa69a3352f8b51f2fd"),
    Profiles("604fbadef8341945f336a94a857593cd"),
    Auto("d83bdc9fde989040fc95b41f23820422"),
    Full("32b965dbfad3685239b7d29900f88d51"),
    Language("c874c9b48663aa69cce789e45322028b"),
    Dark("4b2a9cfb2e92e6e4a7d71e5885f10d23"),
    Search("8efd69e01da3af8a9c3be2b9000e90bf"),
    Home("aa0d828875ce523cee248e23006ae4f1"),
    Font("e188cec9aa29d836e9c2d011527be306"),
    UA("9032322ad86359366acbd5cb9d0fd91e"),
    Bottom("391fbc4b6be4f92d3f56eeb89d07e634"),
    Restore("1f86b12839ef265b0a20ffb3ffd73a54"),
    JS("091c0b722dd330bc155e9c84341af174"),
    Cookies("e158b8e678983a439ddfaf1de98e3331"),
    HTTPS("d74ed442b1d0fb00543286c9329ada05"),
    DNS("52f1850a9f794c312583501d615bc40e"),
    Ads("0502cbf5f5d112972bb5fcdacd869bdd"),
    Exceptions("19690dcf517f97b41eb59c0d93cfd953"),
    Filters("e6fcfab149938d92c9d82033cdb10e8f"),
    WPM("bf5f72e58389ae5097dc4f7c4be0dfcf"),
    Speak("86764a838ffbdf83e2bb4ff9dc2612a0"),
    Rate("b05c0ec80500adb627e42018dc23d567"),
    Voice("ea5680da7ae942a4c855f45883596233"),
    Position("8f9cc7b1dff1f0caf611275d8e43f7b8"),
    Count("9a6701fbff28176f7edfa2da56313b38"),
    RestoreOnce("acf08868a7f046c39119e1107fcf841c"),
    Pin("85a217426c464fd18eccf0e1e879ccf6"),
    PinFailures("36738d70624b4f4ab931357b4f5dd320"),
    PinUntil("4720f6cddb8248f28cb70ccfff4ccde6"),
    Lock("92686ad2c1c579f99249f96ebb9514a5"),
    Clear("1699c839003e8895486a96e881cc738b"),
    Download("310e7378fa0f6902b32ea3b3debbb448"),
    Track("34c23dcbd5ad72dd7e40cd1336f49637"),
    Split("9dd8d03ca4ec1f480b586668e86fb9b0")
}

class Store(context:Context) {
    private val db=context.openOrCreateDatabase(K.DB.id,0,null).apply {
        execSQL("CREATE TABLE IF NOT EXISTS records(k TEXT PRIMARY KEY, v BLOB)")
    }
    private val key by lazy {
        KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.getKey(K.KEY.id,null)
            ?: KeyGenerator.getInstance("AES","AndroidKeyStore").apply {
                init(KeyGenParameterSpec.Builder(K.KEY.id,3).setBlockModes("GCM")
                    .setEncryptionPaddings("NoPadding").build())
            }.generateKey()
    }
    operator fun get(k:K):String = db.rawQuery("SELECT v FROM records WHERE k=?",arrayOf(k.id)).use {
        if(!it.moveToFirst()) "" else {
            val b=it.getBlob(0)
            val c=Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE,key,GCMParameterSpec(128,b,0,12))
            c.updateAAD(k.id.toByteArray())
            String(c.doFinal(b,12,b.size-12),Charsets.UTF_8)
        }
    }
    operator fun set(k:K,v:Any){
        val c=Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE,key)
        c.updateAAD(k.id.toByteArray())
        db.execSQL("REPLACE INTO records VALUES(?,?)",arrayOf(k.id,c.iv+c.doFinal(v.toString().toByteArray())))
    }
    fun restore(values:Map<K,String>,preferences:()->Unit){
        db.beginTransaction()
        try{
            values.forEach{(k,v)->this[k]=v}
            this[K.RestoreOnce]=true
            preferences()
            db.setTransactionSuccessful()
        }finally{db.endTransaction()}
    }
    fun yes(k:K,default:Boolean=false)=get(k).ifEmpty{default.toString()}.toBoolean()
    fun rows(k:K)=JSONArray(get(k).ifEmpty{"[]"}).let { a -> MutableList(a.length()){a.getJSONArray(it)} }
}
