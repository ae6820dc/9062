package hu.b6590.app

import android.app.*
import android.content.Intent
import android.net.VpnService
import com.wireguard.android.backend.*
import com.wireguard.config.Config
import java.util.concurrent.*

fun parseProfile(raw:String):Config {
    val c=Config.parse(raw.byteInputStream())
    require(c.getInterface().addresses.isNotEmpty() && c.getInterface().dnsServers.isNotEmpty())
    require(c.peers.isNotEmpty() && c.peers.all{it.endpoint.isPresent && it.allowedIps.isNotEmpty()})
    return c
}

fun tunnelConfig(raw:String,full:Boolean,split:Boolean,pkg:String):Config {
    val c=parseProfile(raw)
    if(!split){
        val routes=c.peers.flatMap{it.allowedIps}
        require(routes.any{it.mask==0 && it.address.address.size==4} &&
                routes.any{it.mask==0 && it.address.address.size==16})
    }
    val lines=c.toWgQuickString().lines().filterNot {
        (!split || !full) && (it.startsWith("IncludedApplications") || it.startsWith("ExcludedApplications"))
    }.toMutableList()
    if(!full) lines.add(1,"IncludedApplications = $pkg")
    return parseProfile(lines.joinToString("\n"))
}

class Guard:Service(),Tunnel {
    companion object {
        @Volatile var verified=false
        @Volatile var status=""
        @Volatile var running=false
    }
    private val pool=Executors.newSingleThreadScheduledExecutor()
    private val backend by lazy { GoBackend(applicationContext) }
    private var start=0L
    private var retry=0L
    private var config:Config?=null
    private var english=false
    override fun getName()="6590B"
    override fun onStateChange(state:Tunnel.State){ if(state!=Tunnel.State.UP) verified=false }
    override fun onBind(i:Intent?)=null
    private fun note(text:String):Notification {
        val pi=PendingIntent.getActivity(this,0,Intent(this,Main::class.java),PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this,"6590B").setSmallIcon(R.drawable.orbit).setContentTitle("6590B")
            .setContentText(text).setOnlyAlertOnce(true).setContentIntent(pi).setOngoing(true).build()
    }
    override fun onCreate(){
        super.onCreate()
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel("6590B","VPN",NotificationManager.IMPORTANCE_LOW))
        startForeground(6590,note("WireGuard …"))
        running=true
        pool.scheduleWithFixedDelay({ tick() },1,3,TimeUnit.SECONDS)
    }
    override fun onStartCommand(i:Intent?,flags:Int,id:Int):Int{
        pool.execute {
            try {
                val db=Store(this)
                english=db.yes(K.Language)
                val p=db.rows(K.Profiles).first()
                config=tunnelConfig(p.getString(2),db.yes(K.Full),db.yes(K.Split),packageName)
                retry=0
                tick()
            } catch(_:Exception){ fail() }
        }
        return START_STICKY
    }
    private fun fail(){
        verified=false
        status=if(english)"VPN error" else "VPN-hiba"
        stopSelf()
    }
    private fun tick(){
        val c=config?:return
        try {
            if(VpnService.prepare(this)!=null) return fail()
            val now=System.currentTimeMillis()
            if(backend.getState(this)!=Tunnel.State.UP){
                if(now<retry)return
                retry=now+15000
                backend.setState(this,Tunnel.State.UP,c)
                start=now
            }
            val s=backend.getStatistics(this)
            verified=s.peers().isNotEmpty() && s.peers().all {
                now-(s.peer(it)?.latestHandshakeEpochMillis()?:0L) in 0..180000L
            }
            status=if(verified) "VPN ✓  ${(now-start)/1000}s  ↓${s.totalRx()} B  ↑${s.totalTx()} B"
                else if(english)"Waiting for handshake" else "Kézfogásra vár"
            getSystemService(NotificationManager::class.java).notify(6590,note(status))
        } catch(_:Exception){
            verified=false
            status=if(english)"VPN error · retrying" else "VPN-hiba · újrapróbálás"
            getSystemService(NotificationManager::class.java).notify(6590,note(status))
        }
    }
    override fun onDestroy(){
        running=false
        verified=false
        pool.execute { runCatching { backend.setState(this,Tunnel.State.DOWN,null) } }
        pool.shutdown()
        super.onDestroy()
    }
}
