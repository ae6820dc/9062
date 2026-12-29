package hu.b6590.app

import android.view.*
import android.widget.*
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.PanZoomController as Pan
import kotlin.math.abs

// Observe Gecko's gesture decision without intercepting the page's touch stream.
class PullView(private val host:Main):GeckoView(host){
    private val distance=host.dp(96)
    private val slop=ViewConfiguration.get(host).scaledTouchSlop
    private var startX=0f
    private var startY=0f
    private var generation=0
    private var allowed=false
    private var tracking=false
    private var moved=false
    private var refreshing=false
    val indicator=ProgressBar(host).apply{
        visibility=GONE
        contentDescription=host.l("Frissítés","Refresh")
        background=android.graphics.drawable.GradientDrawable().apply{
            shape=android.graphics.drawable.GradientDrawable.OVAL
            setColor(0xff102239.toInt())
        }
        indeterminateTintList=android.content.res.ColorStateList.valueOf(0xff74efda.toInt())
        val p=host.dp(8)
        setPadding(p,p,p,p)
        elevation=host.dp(4).toFloat()
    }
    private val timeout=Runnable{resetPull()}
    fun resetPull(){
        generation++
        allowed=false
        tracking=false
        refreshing=false
        indicator.removeCallbacks(timeout)
        indicator.visibility=GONE
    }
    private fun eligible()=host.current?.let{
        !it.loading && !it.readerMode && !host.reading && !host.fullscreen &&
        !host.locked && host.http(it.url) && host.gestures.getBoolean("pull",true)
    }==true

    override fun onTouchEvent(e:MotionEvent):Boolean{
        if(e.actionMasked==MotionEvent.ACTION_DOWN && !refreshing){
            resetPull()
            if(eligible() && e.getToolType(0)==MotionEvent.TOOL_TYPE_FINGER){
                tracking=true
                moved=false
                startX=e.x
                startY=e.y
                val id=generation
                onTouchEventForDetailResult(e).accept({d->
                    if(id==generation && d!=null){
                        allowed=d.handledResult()!=Pan.INPUT_RESULT_HANDLED_CONTENT &&
                            d.handledResult()!=Pan.INPUT_RESULT_IGNORED &&
                            (d.scrollableDirections() and Pan.SCROLLABLE_FLAG_TOP)==0 &&
                            (d.overscrollDirections() and Pan.OVERSCROLL_FLAG_VERTICAL)!=0
                    }
                },{if(id==generation)resetPull()})
                return true
            }
        }
        val handled=super.onTouchEvent(e)
        if(!tracking)return handled
        val dy=e.y-startY
        val dx=abs(e.x-startX)
        if(e.pointerCount!=1 || e.actionMasked==MotionEvent.ACTION_CANCEL ||
            dy < -slop || (dx>slop && dx*1.5f>dy) ||
            (!moved && e.eventTime-e.downTime>=ViewConfiguration.getLongPressTimeout())){
            resetPull()
        }else if(e.actionMasked==MotionEvent.ACTION_MOVE){
            if(dy>slop)moved=true
            if(allowed && moved){
                val fraction=(dy/distance).coerceIn(0f,1f)
                indicator.visibility=VISIBLE
                indicator.translationY=host.dp(58)*(fraction-1)
                indicator.alpha=if(fraction>=1f)1f else fraction*.65f
            }
        }else if(e.actionMasked==MotionEvent.ACTION_UP){
            if(allowed && dy>=distance && indicator.alpha==1f && indicator.visibility==VISIBLE && eligible()){
                tracking=false
                refreshing=true
                indicator.postDelayed(timeout,12000)
                host.tab.s.reload()
            }else resetPull()
        }
        return handled
    }
}

fun Main.installTabSwipe(){
    var x=0f
    var y=0f
    var active=false
    var swiped=false
    number.setOnTouchListener{v,e->
        when(e.actionMasked){
            MotionEvent.ACTION_DOWN->{
                x=e.rawX;y=e.rawY;swiped=false
                active=gestures.getBoolean("tabs",true) && tabs.size>1
            }
            MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_CANCEL->active=false
            MotionEvent.ACTION_MOVE->if(active){
                if(abs(e.rawY-y)>dp(30) || (!swiped && e.eventTime-e.downTime>=ViewConfiguration.getLongPressTimeout()))active=false
                else if(abs(e.rawX-x)>dp(16)){v.cancelLongPress();swiped=true}
            }
            MotionEvent.ACTION_UP->if(active && swiped && abs(e.rawX-x)>=dp(36)){
                val list=tabs.sortedBy{it.group}
                val step=if(e.rawX<x)1 else -1
                select(list[(list.indexOf(tab)+step+list.size)%list.size])
            }
        }
        if(swiped){v.isPressed=false;v.cancelLongPress()}
        swiped
    }
}
