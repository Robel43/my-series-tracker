package app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a

import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONArray

class UpNextRemoteViewsService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        UpNextViewsFactory(this.applicationContext)
}

class UpNextViewsFactory(private val ctx: Context) : RemoteViewsService.RemoteViewsFactory {
    private var items: List<Item> = emptyList()

    data class Item(val id: Int, val title: String, val subtitle: String)

    override fun onCreate() = load()
    override fun onDataSetChanged() = load()

    private fun load() {
        val json = ctx.getSharedPreferences(
            UpNextWidgetPlugin.PREFS, Context.MODE_PRIVATE
        ).getString(UpNextWidgetPlugin.KEY_ITEMS, "[]") ?: "[]"
        val parsed = try { JSONArray(json) } catch (_: Exception) { JSONArray() }
        val out = mutableListOf<Item>()
        for (i in 0 until parsed.length()) {
            val o = parsed.optJSONObject(i) ?: continue
            out += Item(
                id = o.optInt("id", -1),
                title = o.optString("title"),
                subtitle = o.optString("subtitle"),
            )
        }
        items = out
    }

    override fun onDestroy() { items = emptyList() }
    override fun getCount() = items.size
    override fun getViewAt(position: Int): RemoteViews {
        val item = items[position]
        val row = RemoteViews(ctx.packageName, R.layout.widget_up_next_item)
        row.setTextViewText(R.id.row_title, item.title)
        row.setTextViewText(R.id.row_subtitle, item.subtitle)
        val fill = Intent().apply {
            putExtra("entryId", item.id)
            // Deep-link URI merged into the template intent → opens the app
            // and routes to /edit/<id> via the appUrlOpen handler.
            data = android.net.Uri.parse("seriestracker://entry/${item.id}")
        }
        row.setOnClickFillInIntent(R.id.row_root, fill)
        return row
    }
    override fun getLoadingView(): RemoteViews? = null
    override fun getViewTypeCount() = 1
    override fun getItemId(position: Int) = items[position].id.toLong()
    override fun hasStableIds() = true
}
