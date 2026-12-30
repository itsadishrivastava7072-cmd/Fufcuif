package com.aether.jarvis;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;
import java.util.Locale;
import java.util.regex.Pattern;

public class JarvisWakeWordService extends Service implements RecognitionListener {
    private static final String CHANNEL_ID = "jarvis_wake_word";
    private static final int NOTIFICATION_ID = 4208;
    private static final Pattern WAKE_PHRASE = Pattern.compile("\\bhello\\s+jarvis\\b|हेलो\\s*जार्विस|हैलो\\s*जार्विस", Pattern.CASE_INSENSITIVE);
    private final Handler handler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private boolean stopping;
    private final Runnable batteryCheck = new Runnable() {
        @Override public void run() {
            if (stopping) return;
            if (batteryPercent() < 20) {
                stopSelf();
                return;
            }
            handler.postDelayed(this, 30_000L);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        Intent activity = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra("wake_word_activation", true);
        PendingIntent openApp = PendingIntent.getActivity(this, 3, activity, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle("JARVIS wake word is active")
            .setContentText("Listening for “Hello JARVIS”. Tap to stop in settings.")
            .setContentIntent(openApp)
            .setOngoing(true)
            .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED ||
            batteryPercent() < 20 || !SpeechRecognizer.isRecognitionAvailable(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        stopping = false;
        handler.removeCallbacks(batteryCheck);
        handler.postDelayed(batteryCheck, 30_000L);
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(this);
        }
        startRecognition();
        return START_NOT_STICKY;
    }

    private void startRecognition() {
        if (stopping || recognizer == null) return;
        if (batteryPercent() < 20) {
            stopSelf();
            return;
        }
        Intent request = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "hi-IN,en-IN")
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            recognizer.startListening(request);
        } catch (RuntimeException error) {
            android.util.Log.e("JarvisWakeWord", "Could not start speech recognition.", error);
            handler.postDelayed(this::startRecognition, 2_000L);
        }
    }

    private int batteryPercent() {
        BatteryManager battery = (BatteryManager) getSystemService(BATTERY_SERVICE);
        return battery == null ? 0 : battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
    }

    private void wakeActivity() {
        if (batteryPercent() < 20) {
            stopSelf();
            return;
        }
        PowerManager manager = (PowerManager) getSystemService(POWER_SERVICE);
        if (manager != null) {
            PowerManager.WakeLock lock = manager.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "jarvis:wakeWord"
            );
            lock.acquire(8_000L);
        }
        Intent activity = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("wake_word_activation", true);
        try {
            startActivity(activity);
        } catch (RuntimeException error) {
            android.util.Log.w("JarvisWakeWord", "Android prevented opening the app from the lock screen.", error);
        }
        stopSelf();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.createNotificationChannel(new NotificationChannel(
                CHANNEL_ID, "Screen-off wake word", NotificationManager.IMPORTANCE_LOW
            ));
        }
    }

    @Override public void onReadyForSpeech(android.os.Bundle params) {}
    @Override public void onBeginningOfSpeech() {}
    @Override public void onRmsChanged(float rmsdB) {}
    @Override public void onBufferReceived(byte[] buffer) {}
    @Override public void onEndOfSpeech() {}

    @Override
    public void onError(int error) {
        if (!stopping) handler.postDelayed(this::startRecognition, 700L);
    }

    @Override
    public void onResults(android.os.Bundle results) {
        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches != null && !matches.isEmpty() && WAKE_PHRASE.matcher(matches.get(0)).find()) {
            stopping = true;
            wakeActivity();
        } else if (!stopping) {
            handler.postDelayed(this::startRecognition, 350L);
        }
    }

    @Override
    public void onPartialResults(android.os.Bundle results) {
        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches != null && !matches.isEmpty() && WAKE_PHRASE.matcher(matches.get(0)).find()) {
            stopping = true;
            wakeActivity();
        }
    }

    @Override public void onEvent(int eventType, android.os.Bundle params) {}

    @Override
    public void onDestroy() {
        stopping = true;
        handler.removeCallbacksAndMessages(null);
        if (recognizer != null) {
            recognizer.cancel();
            recognizer.destroy();
            recognizer = null;
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
