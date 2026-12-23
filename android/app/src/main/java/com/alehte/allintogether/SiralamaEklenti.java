package com.alehte.allintogether;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.LeaderboardsClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.tasks.Task;

/**
 * Play Games Services v2 siralama koprusu (js/siralama.js). Dort yontem: durum, giris, gonder, goster.
 * Hicbir yontem hata firlatmaz: sonuc her zaman { girisli } ya da { tamam } nesnesidir.
 */
@CapacitorPlugin(name = "Siralama")
public class SiralamaEklenti extends Plugin {

    @PluginMethod
    public void durum(PluginCall call) {
        if (kapali(call, "girisli")) return;
        PlayGames.getGamesSignInClient(getActivity()).isAuthenticated().addOnCompleteListener(t -> girisYaz(call, t));
    }

    @PluginMethod
    public void giris(PluginCall call) {
        if (kapali(call, "girisli")) return;
        PlayGames.getGamesSignInClient(getActivity()).signIn().addOnCompleteListener(t -> girisYaz(call, t));
    }

    @PluginMethod
    public void gonder(PluginCall call) {
        if (kapali(call, "tamam")) return;
        String tablo = call.getString("tablo", "");
        Double puan = call.getDouble("puan", 0d);   // JS sayisi; long'a cevrilir
        if (tablo.isEmpty() || puan == null || puan <= 0) {
            yaz(call, "tamam", false);
            return;
        }
        PlayGames.getLeaderboardsClient(getActivity())
            .submitScoreImmediate(tablo, puan.longValue())
            .addOnCompleteListener(t -> yaz(call, "tamam", t.isSuccessful()));
    }

    @PluginMethod
    public void goster(PluginCall call) {
        if (kapali(call, "tamam")) return;
        String tablo = call.getString("tablo", "");
        LeaderboardsClient istemci = PlayGames.getLeaderboardsClient(getActivity());
        // Play'in kendi ekrani: gunluk / haftalik / tum zamanlar secimi icinde
        Task<Intent> niyet = tablo.isEmpty() ? istemci.getAllLeaderboardsIntent() : istemci.getLeaderboardIntent(tablo);
        niyet.addOnCompleteListener(t -> {
            if (!t.isSuccessful() || t.getResult() == null) {
                yaz(call, "tamam", false);
                return;
            }
            startActivityForResult(call, t.getResult(), "kapandi");
        });
    }

    @ActivityCallback
    private void kapandi(PluginCall call, ActivityResult sonuc) {
        if (call != null) yaz(call, "tamam", true);
    }

    private boolean kapali(PluginCall call, String alan) {
        if (OyunUygulama.siralamaHazir() && getActivity() != null) return false;
        yaz(call, alan, false);
        return true;
    }

    private void girisYaz(PluginCall call, Task<AuthenticationResult> t) {
        yaz(call, "girisli", t.isSuccessful() && t.getResult() != null && t.getResult().isAuthenticated());
    }

    private void yaz(PluginCall call, String alan, boolean deger) {
        JSObject o = new JSObject();
        o.put(alan, deger);
        call.resolve(o);
    }
}
