package com.oarkie.pos.beta;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.widget.*;

/** Use the browser's existing origin so installing the beta doesn't fork the shop database. */
public final class RegisterActivity extends Activity {
    private int dp(int units) {
        return Math.round(getResources().getDisplayMetrics().density * units);
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.BLACK);
        ScrollView scroll = new ScrollView(this);
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(Color.WHITE);
        page.setPadding(dp(24), dp(40), dp(24), dp(24));
        scroll.addView(page);
        setContentView(scroll);
        TextView heading = new TextView(this);
        heading.setText("OarkiePOS");
        heading.setTextSize(34);
        heading.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        page.addView(heading);
        TextView intro = new TextView(this);
        intro.setText("Use the same browser as your existing register to access its saved business data.");
        intro.setPadding(0, dp(8), 0, dp(24));
        page.addView(intro);
        addRoute(page, "Open counter", "/pos.html");
        addRoute(page, "Invoice Studio", "/?view=invoices");
        addRoute(page, "Reports", "/?view=reports");
        addRoute(page, "Shared register and team", "/cloud.html");
    }
    private void addRoute(LinearLayout page, String caption, String path) {
        Button button = new Button(this);
        button.setText(caption);
        button.setAllCaps(false);
        button.setTextColor(Color.WHITE);
        button.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.BLACK));
        button.setOnClickListener(v -> {
            Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse("https://oarkieos.vercel.app" + path));
            // Custom Tabs shares cookies, IndexedDB, printing and downloads with the browser.
            Bundle extras = new Bundle();
            extras.putBinder("android.support.customtabs.extra.SESSION", null);
            view.putExtras(extras);
            view.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", Color.BLACK);
            try { startActivity(view); }
            catch (ActivityNotFoundException error) { Toast.makeText(this,"Install a browser to open the register.",Toast.LENGTH_LONG).show(); }
        });
        page.addView(button);
    }
}
