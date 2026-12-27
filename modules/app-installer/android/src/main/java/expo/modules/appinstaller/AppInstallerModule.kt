package expo.modules.appinstaller

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.content.pm.PackageInstaller.SessionParams
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import androidx.core.net.toUri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.FileNotFoundException

class InstallException(message: String) : CodedException(message)

class AppInstallerModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AppInstaller")

    AsyncFunction("install") { uri: String, promise: Promise ->
      val installer = context.packageManager.packageInstaller
      val params = SessionParams(SessionParams.MODE_FULL_INSTALL).apply {
        setAppPackageName(context.packageName) // only ever this app
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRequireUserAction(SessionParams.USER_ACTION_NOT_REQUIRED)
      }
      val id = installer.createSession(params)
      try {
        installer.openSession(id).use { session ->
          val apk = context.contentResolver.openInputStream(uri.toUri()) ?: throw FileNotFoundException(uri)
          apk.use { from ->
            session.openWrite("app.apk", 0, -1).use { to ->
              from.copyTo(to)
              session.fsync(to)
            }
          }
          session.commit(answerTo(id, promise))
        }
      } catch (e: Exception) {
        runCatching { installer.abandonSession(id) }
        throw e
      }
    }
  }

  /** Where Android sends what happened. It can call twice: first to have its confirmation shown, then with the result. */
  private fun answerTo(id: Int, promise: Promise) = context.let { app ->
    val action = "${app.packageName}.INSTALL_$id"
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
          val ask = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent::class.java) ?: return
          app.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          return
        }
        app.unregisterReceiver(this)
        when (status) {
          PackageInstaller.STATUS_SUCCESS -> promise.resolve(true)
          PackageInstaller.STATUS_FAILURE_ABORTED -> promise.resolve(false)
          else -> promise.reject(InstallException(intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "Install failed ($status)"))
        }
      }
    }
    ContextCompat.registerReceiver(app, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
    // mutable: Android writes the result into it
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    PendingIntent.getBroadcast(app, id, Intent(action).setPackage(app.packageName), flags).intentSender
  }
}
