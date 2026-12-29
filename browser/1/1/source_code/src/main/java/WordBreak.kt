package hu.b6590.app

import android.icu.text.BreakIterator
import java.util.Locale

// Android ICU and DOM Range both use UTF-16 offsets.
internal class WordBreak {
    private val cache=mutableMapOf<String,BreakIterator>()
    fun offsets(text:String,tag:String):List<Int>{
        val iterator=cache.getOrPut(tag){BreakIterator.getWordInstance(Locale.forLanguageTag(tag))}
        iterator.setText(text)
        val pairs=ArrayList<Int>()
        var start=iterator.first()
        while(true){
            val end=iterator.next()
            if(end==BreakIterator.DONE)break
            if(iterator.ruleStatus>=BreakIterator.WORD_NUMBER){
                pairs.add(start)
                pairs.add(end)
            }
            start=end
        }
        return pairs
    }
}
