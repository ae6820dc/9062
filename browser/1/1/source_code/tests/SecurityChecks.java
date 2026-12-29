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
  var pwd="Teszthez_123456".toCharArray();
  var encrypted=b.encrypt(pwd,data);
  assert !Arrays.equals(encrypted,b.encrypt(pwd,data));
  assert Arrays.equals(data,b.decrypt(pwd,new ByteArrayInputStream(encrypted)));
  for(int i=0;i<4;i++){
   var buf=encrypted.clone();
   if(i==1)buf[buf.length-1]^=1;
   if(i==2)buf[0]^=1;
   if(i==3)buf=Arrays.copyOf(buf,30);
   try{b.decrypt(i==0?"incorrect001".toCharArray():pwd,new ByteArrayInputStream(buf));throw new AssertionError();}
   catch(Exception expected){}
  }
  System.out.println("PASS PIN, retry limits, backup roundtrip, bad password, changed bytes and truncation");
 }
}
