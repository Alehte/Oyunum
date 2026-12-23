package com.alehte.allintogether;

import android.app.Application;
import android.util.Log;
import com.google.android.gms.games.PlayGamesSdk;

/**
 * Play Games SDK'si yalniz kimlik girilmisse baslatilir (js/siralamaAyar.js -> res/values/siralama.xml).
 * Kimlik bosken ("0") SDK hic calismaz, uygulama eskisi gibi acilir.
 */
public class OyunUygulama extends Application {

    private static boolean hazir = false;

    static boolean siralamaHazir() {
        return hazir;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (!getString(R.string.game_services_project_id).matches("\\d{6,20}")) return;
        try {
            PlayGamesSdk.initialize(this);
            hazir = true;
        } catch (RuntimeException e) {
            Log.w("Siralama", "Play Games baslatilamadi", e);
        }
    }
}
