package hu.b6590.app

import java.security.SecureRandom
import java.io.InputStream
import java.io.ByteArrayOutputStream
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.*

object BackupCipher {
    private val legacy="6590B-BACKUP-1\n".toByteArray()
    private val current="6590B-BACKUP-2\n".toByteArray()
    class LegacyPasswordRequired:Exception()
    private const val limit=32*1024*1024
    private fun cipher(password:CharArray,salt:ByteArray,iv:ByteArray,header:ByteArray,mode:Int):Cipher{
        if(header===legacy)require(password.size>=10) else require(PinVerifier.valid(password))
        val spec=PBEKeySpec(password,salt,600000,256)
        val key=try{SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded}
            finally{spec.clearPassword()}
        return Cipher.getInstance("AES/GCM/NoPadding").apply{
            try{init(mode,SecretKeySpec(key,"AES"),GCMParameterSpec(128,iv))}
            finally{key.fill(0)}
            updateAAD(header)
        }
    }
    fun encrypt(password:CharArray,data:ByteArray):ByteArray{
        require(data.size<=limit)
        val random=SecureRandom()
        val salt=ByteArray(16).also{random.nextBytes(it)}
        val iv=ByteArray(12).also{random.nextBytes(it)}
        return current+salt+iv+cipher(password,salt,iv,current,Cipher.ENCRYPT_MODE).doFinal(data)
    }
    fun decrypt(password:CharArray,input:InputStream):ByteArray=read(password,input,false)
    fun decryptLegacy(password:CharArray,input:InputStream):ByteArray=read(password,input,true)
    private fun read(password:CharArray,input:InputStream,old:Boolean):ByteArray{
        val header=if(old)legacy else current
        val out=ByteArrayOutputStream()
        val buf=ByteArray(32768)
        while(true){
            val n=input.read(buf)
            if(n<0)break
            require(out.size()+n<=limit+header.size+44)
            out.write(buf,0,n)
        }
        val bytes=out.toByteArray()
        val h=header.size
        require(bytes.size>=h+44)
        val prefix=bytes.copyOfRange(0,h)
        if(!old && prefix.contentEquals(legacy))throw LegacyPasswordRequired()
        require(prefix.contentEquals(header))
        return cipher(password,bytes.copyOfRange(h,h+16),bytes.copyOfRange(h+16,h+28),
            header,Cipher.DECRYPT_MODE).doFinal(bytes,h+28,bytes.size-h-28)
    }
}
