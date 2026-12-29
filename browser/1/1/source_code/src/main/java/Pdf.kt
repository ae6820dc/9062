package hu.b6590.app

import android.os.*
import android.print.*
import java.io.*
import kotlin.concurrent.thread

class Pdf(private val input:InputStream,dir:File):PrintDocumentAdapter(){
    private val file=File.createTempFile("6590B",".pdf",dir)
    override fun onLayout(old:PrintAttributes?,new:PrintAttributes,cancel:CancellationSignal,cb:LayoutResultCallback,extras:Bundle?){
        cb.onLayoutFinished(PrintDocumentInfo.Builder("6590B.pdf").build(),true)
    }
    override fun onWrite(pages:Array<out PageRange>,out:ParcelFileDescriptor,cancel:CancellationSignal,cb:WriteResultCallback){
        thread{
            try{
                if(file.length()==0L)input.use{src->file.outputStream().use{src.copyTo(it)}}
                file.inputStream().use{src->FileOutputStream(out.fileDescriptor).use{src.copyTo(it)}}
                cb.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
            }catch(_:Exception){cb.onWriteFailed("PDF")}
        }
    }
    override fun onFinish(){input.close();file.delete()}
}
