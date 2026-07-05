package app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONArray

/**
 * Compact 2x1 "Up Next" widget — shows only the first item, no list.
 * Tapping opens that entry via the seriestracker:// deep link.
 */
class UpNextSmallWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_up_next_small)

            val json = context.getSharedPreferences(
                UpNextWidgetPlugin.PREFS, Context.MODE_PRIVATE
            ).getString(UpNextWidgetPlugin.KEY_ITEMS, "[]") ?: "[]"
            val parsed = try { JSONArray(json) } catch (_: Exception) { JSONArray() }

            var deepLink: android.net.Uri? = null
            if (parsed.length() > 0) {
                val o = parsed.optJSONObject(0)
                if (o != null) {
                    views.setTextViewText(R.id.widget_small_title, o.optString("title"))
                    views.setTextViewText(R.id.widget_small_subtitle, o.optString("subtitle"))
                    val eid = o.optInt("id", -1)
                    if (eid > 0) deepLink = android.net.Uri.parse("seriestracker://entry/$eid")
                }
            } else {
                views.setTextViewText(R.id.widget_small_title, "Nothing up next")
                views.setTextViewText(R.id.widget_small_subtitle, "Open SeriesTracker to add titles")
            }

            val intent = Intent(Intent.ACTION_VIEW).apply {
                data = deepLink ?: android.net.Uri.parse("seriestracker://entry/")
                `package` = context.packageName
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pending = PendingIntent.getActivity(
                context, id, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_small_title, pending)
            views.setOnClickPendingIntent(R.id.widget_small_subtitle, pending)

            appWidgetManager.updateAppWidget(id, views)
        }
    }
}