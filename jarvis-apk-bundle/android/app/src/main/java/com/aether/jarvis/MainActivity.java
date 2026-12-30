package com.aether.jarvis;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(JarvisDevicePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        applyWakeWordWindowFlags(getIntent());
    }

    @Override
    public void onPause() {
        dispatchAppVisibilityEvent("jarvis:background");
        super.onPause();
    }

    @Override
    public void onResume() {
        super.onResume();
        dispatchAppVisibilityEvent("jarvis:foreground");
    }

    private void dispatchAppVisibilityEvent(String eventName) {
        Bridge bridge = getBridge();
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().evaluateJavascript(
                "window.dispatchEvent(new Event('" + eventName + "'))",
                null
            );
        }
    }

    public void showOnLockScreen() {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                    android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }

        @Override
        protected void onNewIntent(android.content.Intent intent) {
            super.onNewIntent(intent);
            setIntent(intent);
            applyWakeWordWindowFlags(intent);
        }

        private void applyWakeWordWindowFlags(android.content.Intent intent) {
            if (intent != null && intent.getBooleanExtra("wake_word_activation", false)) {
                showOnLockScreen();
            }
        }
    }
}
