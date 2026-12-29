package hu.b6590.app

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

object PinVerifier {
    fun valid(pin:CharArray)=pin.size in 4..12 && pin.all{it in '0'..'9'}
    private fun derive(pin:CharArray,salt:ByteArray):ByteArray {
        val spec=PBEKeySpec(pin,salt,210000,256)
        return try{SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded}
        finally{spec.clearPassword()}
    }
    fun create(pin:CharArray):String {
        require(valid(pin))
        val salt=ByteArray(16).also{SecureRandom().nextBytes(it)}
        return Base64.getEncoder().encodeToString(salt+derive(pin,salt))
    }
    fun matches(pin:CharArray,record:String):Boolean {
        if(!valid(pin))return false
        val bytes=Base64.getDecoder().decode(record)
        require(bytes.size==48)
        return MessageDigest.isEqual(bytes.copyOfRange(16,48),derive(pin,bytes.copyOfRange(0,16)))
    }
    fun delayMillis(attempts:Int)=if(attempts<5)0L else 30000L shl (attempts-5).coerceAtMost(4)
}
