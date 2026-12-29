import hu.b6590.app.GuardKt;
import java.util.Base64;
import java.util.Set;

class ProfileTest {
    public static void main(String[] args) throws Exception {
        byte[] key=new byte[32];
        new java.security.SecureRandom().nextBytes(key);
        String encoded=Base64.getEncoder().encodeToString(key);
        String raw="[Interface]\nPrivateKey = "+encoded+"\nAddress = 10.1.1.1/32\nDNS = 10.0.0.1\nExcludedApplications = sample.app\n[Peer]\nPublicKey = "+encoded+"\nAllowedIPs = 0.0.0.0/0, ::/0\nEndpoint = 192.0.2.1:51820\n";
        String app="hu.b6590.app";
        var browser=GuardKt.tunnelConfig(raw,false,false,app).getInterface();
        assert browser.getIncludedApplications().equals(Set.of(app));
        assert browser.getExcludedApplications().isEmpty();
        var full=GuardKt.tunnelConfig(raw,true,false,app).getInterface();
        assert full.getIncludedApplications().isEmpty() && full.getExcludedApplications().isEmpty();
        assert GuardKt.tunnelConfig(raw,true,true,app).getInterface().getExcludedApplications().contains("sample.app");
        for(String bad:new String[]{"",raw.replace(", ::/0",""),raw.replace("DNS = 10.0.0.1","")}) {
            try {GuardKt.tunnelConfig(bad,false,false,app);throw new AssertionError();}
            catch(Exception expected){}
        }
        System.out.println("PASS browser, full, split, invalid, IPv6 and DNS requirements");
    }
}
