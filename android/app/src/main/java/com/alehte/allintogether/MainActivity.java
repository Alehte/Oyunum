package com.alehte.allintogether;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SiralamaEklenti.class);   // Play Games siralamasi (js/siralama.js); kopru kurulmadan once
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Telefonun geri tusu: oyunun geri mantigi history.pushState + popstate uzerine
        // kurulu (js/core.js). Capacitor cekirdegi geri tusunu WebView gecmisine
        // baglamaz (yalniz @capacitor/app eklentisi yapar). TWA'daki gibi: WebView
        // gecmisi varsa geri gidilir (popstate), yoksa varsayilan davranis (cikis).
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }
}
