package app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Bridges the web layer to the native App Widget. The web app calls
 * `updateData({ items })` whenever entries change; we persist the payload to
 * SharedPreferences and trigger a widget data refresh.
 */
@CapacitorPlugin(name = "UpNextWidget")
class UpNextWidgetPlugin : Plugin() {

    companion object {
        const val PREFS = "st_up_next_widget"
        const val KEY_ITEMS = "items_json"
    }

    @PluginMethod
    fun updateData(call: PluginCall) {
        val items = call.getArray("items")
        val json = items?.toString() ?: "[]"

        val ctx: Context = context.applicationContext
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_ITEMS, json)
            .apply()

        val mgr = AppWidgetManager.getInstance(ctx)
        val ids = mgr.getAppWidgetIds(
            ComponentName(ctx, UpNextWidgetProvider::class.java)
        )
        if (ids.isNotEmpty()) {
            mgr.notifyAppWidgetViewDataChanged(ids, R.id.widget_list)
        }

        // Also refresh the compact 2x1 variant if any instances exist.
        val smallIds = mgr.getAppWidgetIds(
            ComponentName(ctx, UpNextSmallWidgetProvider::class.java)
        )
        if (smallIds.isNotEmpty()) {
            val update = Intent(ctx, UpNextSmallWidgetProvider::class.java).apply {
                action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, smallIds)
            }
            ctx.sendBroadcast(update)
        }

        call.resolve(JSObject().put("count", items?.length() ?: 0))
    }
}
