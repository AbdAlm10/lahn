package expo.modules.lahnnative

import android.content.ContentValues
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * Downloads YouTube's separate video/audio files in 1 MiB ranges (4 at a time),
 * merges them with Android's own MediaMuxer (no ffmpeg in the APK), and saves the
 * result to Music/Lahn or Movies/Lahn.
 */
class LahnNativeModule : Module() {
  private val pool = Executors.newFixedThreadPool(3)
  private val cancelled = ConcurrentHashMap<String, AtomicBoolean>()

  private val context get() = appContext.reactContext ?: throw IllegalStateException("no context")

  override fun definition() = ModuleDefinition {
    Name("LahnNative")
    Events("progress")

    AsyncFunction("download") { taskId: String, parts: List<Map<String, Any?>>, headers: Map<String, String>,
                                name: String, container: String, title: String, artist: String, promise: Promise ->
      val flag = AtomicBoolean(false)
      cancelled[taskId] = flag
      pool.execute {
        val work = File(context.cacheDir, "dl-$taskId").apply { mkdirs() }
        try {
          val total = parts.sumOf { (it["size"] as Number).toLong() }
          val done = AtomicLong(0)
          var lastSent = 0L
          val files = parts.mapIndexed { i, p ->
            val f = File(work, "part$i")
            fetch(p["url"] as String, (p["size"] as Number).toLong(), f, headers, flag) { n ->
              val d = done.addAndGet(n.toLong())
              val now = System.currentTimeMillis()
              if (now - lastSent > 300 || d == total) {
                lastSent = now
                sendEvent("progress", mapOf("taskId" to taskId, "done" to d.toDouble(), "total" to total.toDouble()))
              }
            }
            f
          }
          if (flag.get()) throw InterruptedException("cancelled")
          val out = File(work, "out.$container")
          mux(files, out, container)
          val uri = publish(out, name, container, title, artist)
          promise.resolve(uri)
        } catch (e: Throwable) {
          promise.reject("ERR_DOWNLOAD", if (flag.get()) "cancelled" else (e.message ?: e.toString()), e)
        } finally {
          work.deleteRecursively()
          cancelled.remove(taskId)
        }
      }
    }

    Function("cancel") { taskId: String ->
      cancelled[taskId]?.set(true)
    }
  }

  private fun fetch(url: String, size: Long, file: File, headers: Map<String, String>, stop: AtomicBoolean, onBytes: (Int) -> Unit) {
    val chunk = 1024L * 1024L
    val count = ((size + chunk - 1) / chunk).toInt()
    RandomAccessFile(file, "rw").use { it.setLength(size) }
    val next = AtomicInteger(0)
    val error = arrayOfNulls<Throwable>(1)
    val threads = (0 until minOf(4, count)).map {
      Thread {
        try {
          RandomAccessFile(file, "rw").use { raf ->
            while (!stop.get() && error[0] == null) {
              val i = next.getAndIncrement()
              if (i >= count) break
              val start = i * chunk
              val end = minOf(start + chunk, size) - 1
              val bytes = readRange(url, start, end, headers, stop)
              synchronized(raf) {
                raf.seek(start)
                raf.write(bytes)
              }
              onBytes(bytes.size)
            }
          }
        } catch (e: Throwable) {
          error[0] = e
        }
      }.apply { start() }
    }
    threads.forEach { it.join() }
    error[0]?.let { throw it }
  }

  private fun readRange(url: String, start: Long, end: Long, headers: Map<String, String>, stop: AtomicBoolean): ByteArray {
    var attempt = 0
    while (true) {
      try {
        val conn = URL("$url&range=$start-$end").openConnection() as HttpURLConnection
        conn.connectTimeout = 15000
        conn.readTimeout = 30000
        headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
        try {
          if (conn.responseCode !in 200..299) throw RuntimeException("HTTP ${conn.responseCode}")
          val bytes = conn.inputStream.use { it.readBytes() }
          if (bytes.size.toLong() != end - start + 1) throw RuntimeException("short read")
          return bytes
        } finally {
          conn.disconnect()
        }
      } catch (e: Throwable) {
        if (stop.get() || ++attempt > 4) throw e
        Thread.sleep(1000L * attempt)
      }
    }
  }

  /** Remux into a plain (non-fragmented) file, interleaving tracks by timestamp. */
  private fun mux(inputs: List<File>, out: File, container: String) {
    val format = if (container == "webm") MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM else MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4
    val muxer = MediaMuxer(out.path, format)
    val extractors = mutableListOf<Pair<MediaExtractor, Int>>()
    var maxSize = 1 shl 20
    try {
      for (f in inputs) {
        val ex = MediaExtractor()
        ex.setDataSource(f.path)
        // First video track of a video file, first audio track of an audio file.
        val track = (0 until ex.trackCount).firstOrNull {
          val mime = ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME) ?: ""
          mime.startsWith("video/") || mime.startsWith("audio/")
        } ?: throw RuntimeException("no track in ${f.name}")
        ex.selectTrack(track)
        val fmt = ex.getTrackFormat(track)
        if (fmt.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) maxSize = maxOf(maxSize, fmt.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
        extractors += ex to muxer.addTrack(fmt)
      }
      muxer.start()
      val buf = ByteBuffer.allocateDirect(maxSize)
      val info = MediaCodec.BufferInfo()
      val active = extractors.toMutableList()
      while (active.isNotEmpty()) {
        val (ex, track) = active.minBy { it.first.sampleTime }
        val n = ex.readSampleData(buf, 0)
        if (n < 0) {
          active.removeAll { it.first === ex }
          continue
        }
        info.offset = 0
        info.size = n
        info.presentationTimeUs = ex.sampleTime
        info.flags = if (ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
        muxer.writeSampleData(track, buf, info)
        ex.advance()
      }
      muxer.stop()
    } finally {
      extractors.forEach { it.first.release() }
      try { muxer.release() } catch (_: Throwable) {}
    }
  }

  private fun publish(file: File, name: String, container: String, title: String, artist: String): String {
    val audio = container == "m4a"
    val mime = when (container) { "m4a" -> "audio/mp4"; "webm" -> "video/webm"; else -> "video/mp4" }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val resolver = context.contentResolver
      val collection = if (audio) MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                       else MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, mime)
        put(MediaStore.MediaColumns.RELATIVE_PATH, (if (audio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_MOVIES) + "/Lahn")
        put(MediaStore.MediaColumns.TITLE, title)
        if (audio) put(MediaStore.Audio.Media.ARTIST, artist)
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
      val uri: Uri = resolver.insert(collection, values) ?: throw RuntimeException("can't save")
      resolver.openOutputStream(uri)!!.use { os -> file.inputStream().use { it.copyTo(os) } }
      values.clear()
      values.put(MediaStore.MediaColumns.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
      return uri.toString()
    }
    // Android 9 and older: the app's own folder, no storage permission needed.
    val dir = File(context.getExternalFilesDir(if (audio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_MOVIES), "Lahn")
    dir.mkdirs()
    val dest = File(dir, name)
    file.copyTo(dest, overwrite = true)
    return Uri.fromFile(dest).toString()
  }
}
