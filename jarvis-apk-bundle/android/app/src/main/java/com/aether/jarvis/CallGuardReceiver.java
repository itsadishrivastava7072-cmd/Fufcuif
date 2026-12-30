package com.aether.jarvis;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.ContactsContract;
import android.telephony.TelephonyManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.core.app.NotificationCompat;
import java.util.Locale;

public class CallGuardReceiver extends BroadcastReceiver {
    private static final String CHANNEL_ID = "jarvis_call_guard";
    private static final int NOTIFICATION_ID = 4207;
    private static long lastAnnouncedAt;
    private static String lastAnnouncedNumber = "";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!TelephonyManager.ACTION_PHONE_STATE_CHANGED.equals(intent.getAction())) return;
        if (!TelephonyManager.EXTRA_STATE_RINGING.equals(intent.getStringExtra(TelephonyManager.EXTRA_STATE))) return;
        if (context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) return;
        if (!context.getSharedPreferences("jarvis_call_guard", Context.MODE_PRIVATE)
            .getBoolean("enabled", false)) return;

        String number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER);
        if (number == null) number = "";
        long now = System.currentTimeMillis();
        synchronized (CallGuardReceiver.class) {
            if (number.equals(lastAnnouncedNumber) && now - lastAnnouncedAt < 15_000L) return;
            lastAnnouncedNumber = number;
            lastAnnouncedAt = now;
        }
        String caller = lookupCaller(context, number);
        announceCaller(context, caller, number);
        showReplyDraft(context, caller, number);
    }

    private String lookupCaller(Context context, String number) {
        if (number.isEmpty() || context.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            return "";
        }
        Uri lookup = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number));
        try (Cursor cursor = context.getContentResolver().query(
            lookup,
            new String[] { ContactsContract.PhoneLookup.DISPLAY_NAME },
            null,
            null,
            null
        )) {
            return cursor != null && cursor.moveToFirst()
                ? cursor.getString(cursor.getColumnIndexOrThrow(ContactsContract.PhoneLookup.DISPLAY_NAME))
                : "";
        } catch (Exception error) {
            android.util.Log.w("JarvisCallGuard", "Could not resolve the incoming caller.", error);
            return "";
        }
    }

    private void announceCaller(Context context, String caller, String number) {
        final TextToSpeech[] speechRef = new TextToSpeech[1];
        speechRef[0] = new TextToSpeech(context.getApplicationContext(), status -> {
            TextToSpeech speech = speechRef[0];
            if (speech == null) return;
            if (status != TextToSpeech.SUCCESS) {
                speech.shutdown();
                return;
            }
            speech.setLanguage(Locale.getDefault());
            String name = caller.isEmpty() ? (number.isEmpty() ? "an unknown number" : number) : caller;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                speech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String utteranceId) {}
                    @Override public void onDone(String utteranceId) { speech.shutdown(); }
                    @Override public void onError(String utteranceId) { speech.shutdown(); }
                });
                speech.speak("Incoming call from " + name, TextToSpeech.QUEUE_FLUSH, null, "jarvis-caller");
            } else {
                speech.speak("Incoming call from " + name, TextToSpeech.QUEUE_FLUSH, null);
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(speech::shutdown, 5_000L);
            }
        });
    }

    private void showReplyDraft(Context context, String caller, String number) {
        if (number.isEmpty()) return;
        String reply = context.getSharedPreferences("jarvis_call_guard", Context.MODE_PRIVATE)
            .getString("reply", "Hi, I am currently away/busy. JARVIS assistant here — I will call you back shortly!");
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(new NotificationChannel(
                CHANNEL_ID, "Call Guard", NotificationManager.IMPORTANCE_HIGH
            ));
        }
        Intent appIntent = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openApp = PendingIntent.getActivity(context, 0, appIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent smsIntent = new Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", number, null))
            .putExtra("sms_body", reply);
        PendingIntent smsDraft = PendingIntent.getActivity(context, 1, smsIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String normalized = number.replaceAll("[^0-9]", "");
        Uri whatsappUri = Uri.parse("https://wa.me/" + Uri.encode(normalized))
            .buildUpon().appendQueryParameter("text", reply).build();
        Intent whatsappIntent = new Intent(Intent.ACTION_VIEW, whatsappUri);
        PendingIntent whatsappDraft = PendingIntent.getActivity(context, 2, whatsappIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String title = caller.isEmpty() ? "Incoming call" : "Incoming call from " + caller;
        Notification notification = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.sym_call_incoming)
            .setContentTitle(title)
            .setContentText("Choose a reply draft. Review and send it yourself.")
            .setContentIntent(openApp)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .addAction(0, "Draft SMS", smsDraft)
            .addAction(0, "Draft WhatsApp", whatsappDraft)
            .build();
        manager.notify(NOTIFICATION_ID, notification);
    }
}
