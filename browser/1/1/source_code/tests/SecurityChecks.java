import hu.b6590.app.*;
import java.util.Arrays;
import java.io.ByteArrayInputStream;
class SecurityChecks {
 public static void main(String[] args) throws Exception {
  var pin=PinVerifier.INSTANCE;
  char[] digits="000123".toCharArray();
  assert !pin.valid("12".toCharArray())&&!pin.valid("123f".toCharArray());
  assert !pin.valid("1234567891234".toCharArray());
  var record=pin.create(digits);
  assert !record.equals(pin.create(digits))&&pin.matches(digits,record)&&!pin.matches("1122".toCharArray(),record);
  assert pin.delayMillis(4)==0&&pin.delayMillis(5)==30000&&pin.delayMillis(30)==480000;
  var b=BackupCipher.INSTANCE;
  var data="könyvjelző és olvasási hely".getBytes("UTF-8");
  var pwd="0012".toCharArray();
  for(String value: new String[]{"0000","00123456","123456789012"}){
   char[] code=value.toCharArray();
   assert Arrays.equals(data,b.decrypt(code,new ByteArrayInputStream(b.encrypt(code,data))));
  }
  for(String value:new String[]{"","001","abcd","1234567891234"}){
   try{b.encrypt(value.toCharArray(),data);throw new AssertionError();}
   catch(IllegalArgumentException expected){}
  }
  // Generate a legacy file with the exact v1 parameters, independent of the v2 writer.
  byte[] header="6590B-BACKUP-1\n".getBytes("UTF-8");
  var oldPassword="Teszthez_123456".toCharArray();
  var salt=new byte[16];var iv=new byte[12];
  var spec=new javax.crypto.spec.PBEKeySpec(oldPassword,salt,600000,256);
  var key=javax.crypto.SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
  var aes=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
  aes.init(javax.crypto.Cipher.ENCRYPT_MODE,new javax.crypto.spec.SecretKeySpec(key,"AES"),new javax.crypto.spec.GCMParameterSpec(128,iv));
  aes.updateAAD(header);
  var stream=new java.io.ByteArrayOutputStream();
  stream.write(header);stream.write(salt);stream.write(iv);stream.write(aes.doFinal(data));
  var old=stream.toByteArray();
  assert Arrays.equals(data,b.decryptLegacy(oldPassword,new ByteArrayInputStream(old)));
  try{b.decrypt(pwd,new ByteArrayInputStream(old));throw new AssertionError();}
  catch(Exception expected){assert expected instanceof BackupCipher.LegacyPasswordRequired;}
  var encrypted=b.encrypt(pwd,data);
  assert !Arrays.equals(encrypted,b.encrypt(pwd,data));
  assert Arrays.equals(data,b.decrypt(pwd,new ByteArrayInputStream(encrypted)));
  for(int i=0;i<4;i++){
   var buf=encrypted.clone();
   if(i==1)buf[buf.length-1]^=1;
   if(i==2)buf[0]^=1;
   if(i==3)buf=Arrays.copyOf(buf,30);
   try{b.decrypt(i==0?"0013".toCharArray():pwd,new ByteArrayInputStream(buf));throw new AssertionError();}
   catch(Exception expected){}
  }
  System.out.println("PASS PIN, retry limits, PIN backup roundtrip, legacy import, bad password, changed bytes and truncation");
 }
}
