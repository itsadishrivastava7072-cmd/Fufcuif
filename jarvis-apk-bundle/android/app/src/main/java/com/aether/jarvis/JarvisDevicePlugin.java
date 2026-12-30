package com.aether.jarvis;

import android.Manifest;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.database.Cursor;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.provider.AlarmClock;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import androidx.annotation.NonNull;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@CapacitorPlugin(
    name = "JarvisDevice",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS }),
        @Permission(alias = "phone_state", strings = { Manifest.permission.READ_PHONE_STATE }),
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class JarvisDevicePlugin extends Plugin {
    private static final String PROXY_HOST = "adi.adibrazilshrivastava.workers.dev";
    private static final Map<String, String> APP_PACKAGES = createAppPackages();

    private static Map<String, String> createAppPackages() {
        Map<String, String> packages = new HashMap<>();
        packages.put("youtube", "com.google.android.youtube");
        packages.put("whatsapp", "com.whatsapp");
        packages.put("instagram", "com.instagram.android");
        packages.put("chrome", "com.android.chrome");
        packages.put("spotify", "com.spotify.music");
        packages.put("maps", "com.google.android.apps.maps");
        packages.put("calculator", "com.google.android.calculator");
        packages.put("youtube_studio", "com.google.android.apps.youtube.creator");
        return packages;
    }

    @PluginMethod
    public void setCallGuard(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        if (enabled == null) {
            call.reject("Call Guard enabled must be true or false.");
            return;
        }
        if (enabled && getPermissionState("phone_state") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("phone_state", call, "callGuardPhonePermissionResult");
            return;
        }
        saveCallGuard(call, enabled);
    }

    @PermissionCallback
    private void callGuardPhonePermissionResult(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        if (getPermissionState("phone_state") != com.getcapacitor.PermissionState.GRANTED) {
            call.reject("Phone state permission is required for Call Guard.");
            return;
        }
        saveCallGuard(call, Boolean.TRUE.equals(enabled));
    }

    private void saveCallGuard(PluginCall call, boolean enabled) {
        if (enabled && getPermissionState("contacts") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "callGuardContactsPermissionResult");
            return;
        }
        persistCallGuard(call, enabled);
    }

    @PermissionCallback
    private void callGuardContactsPermissionResult(PluginCall call) {
        persistCallGuard(call, Boolean.TRUE.equals(call.getBoolean("enabled")));
    }

    private void persistCallGuard(PluginCall call, boolean enabled) {
        String reply = call.getString("reply", "Hi, I am currently away/busy. JARVIS assistant here — I will call you back shortly!");
        if (reply.length() > 500) {
            call.reject("Call Guard reply must be 500 characters or fewer.");
            return;
        }
        getContext().getSharedPreferences("jarvis_call_guard", android.content.Context.MODE_PRIVATE)
            .edit().putBoolean("enabled", enabled).putString("reply", reply).apply();
        call.resolve();
    }

    @PluginMethod
    public void startWakeWordService(PluginCall call) {
        if (getPermissionState("microphone") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "wakeWordMicrophonePermissionResult");
            return;
        }
        startWakeWordServiceAfterPermission(call);
    }

    @PluginMethod
    public void prepareWakeWordService(PluginCall call) {
        if (getPermissionState("microphone") == com.getcapacitor.PermissionState.GRANTED) {
            call.resolve();
            return;
        }
        requestPermissionForAlias("microphone", call, "prepareWakeWordPermissionResult");
    }

    @PermissionCallback
    private void prepareWakeWordPermissionResult(PluginCall call) {
        if (getPermissionState("microphone") == com.getcapacitor.PermissionState.GRANTED) {
            call.resolve();
        } else {
            call.reject("Microphone permission is required for screen-off wake word.");
        }
    }

    @PermissionCallback
    private void wakeWordMicrophonePermissionResult(PluginCall call) {
        if (getPermissionState("microphone") != com.getcapacitor.PermissionState.GRANTED) {
            call.reject("Microphone permission is required for screen-off wake word.");
            return;
        }
        startWakeWordServiceAfterPermission(call);
    }

    private void startWakeWordServiceAfterPermission(PluginCall call) {
        try {
            Intent service = new Intent(getContext(), JarvisWakeWordService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getContext().startForegroundService(service);
            else getContext().startService(service);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not start the foreground wake-word service.", error);
        }
    }

    @PluginMethod
    public void stopWakeWordService(PluginCall call) {
        try {
            getContext().stopService(new Intent(getContext(), JarvisWakeWordService.class));
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not stop the wake-word service.", error);
        }
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        String appName = call.getString("appName", "").toLowerCase(Locale.ROOT).trim();
        String query = call.getString("query", "").trim();
        String requestedPackage = call.getString("packageName");
        try {
            if (appName.equals("youtube") && !query.isEmpty()) {
                Intent search = new Intent(Intent.ACTION_VIEW, youtubeVideoUri(query));
                search.setPackage(APP_PACKAGES.get("youtube"));
                startIntentWithBrowserFallback(search);
                call.resolve();
                return;
            }

            Intent intent;
            switch (appName) {
                case "camera":
                    intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    break;
                case "gallery":
                    intent = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                    break;
                case "phone":
                    intent = new Intent(Intent.ACTION_DIAL);
                    break;
                case "settings":
                    intent = new Intent(Settings.ACTION_SETTINGS);
                    break;
                default:
                    String packageName = requestedPackage == null ? APP_PACKAGES.get(appName) : requestedPackage;
                    if (packageName != null && !APP_PACKAGES.containsValue(packageName)) {
                        call.reject("This package is not in the supported app list.");
                        return;
                    }
                    if (packageName == null) {
                        call.reject("This app is not in the supported app list.");
                        return;
                    }
                    intent = getContext().getPackageManager().getLaunchIntentForPackage(packageName);
                    if (intent == null) {
                        call.reject("That app is not installed or cannot be opened.");
                        return;
                    }
                    break;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("Android could not find an app to handle that action.", error);
        } catch (Exception error) {
            call.reject("Could not open the requested app.", error);
        }
    }

    private Uri youtubeVideoUri(String query) {
        String trimmed = query.trim();
        if (trimmed.matches("[A-Za-z0-9_-]{11}")) {
            return Uri.parse("https://www.youtube.com/watch?v=" + Uri.encode(trimmed));
        }
        Uri supplied = Uri.parse(trimmed);
        String host = supplied.getHost();
        if (host != null && (host.equalsIgnoreCase("youtu.be") || host.equalsIgnoreCase("youtube.com") ||
            host.equalsIgnoreCase("www.youtube.com") || host.equalsIgnoreCase("m.youtube.com"))) {
            String videoId = supplied.getQueryParameter("v");
            if (videoId == null && host.equalsIgnoreCase("youtu.be")) videoId = supplied.getLastPathSegment();
            if (videoId != null && videoId.matches("[A-Za-z0-9_-]{11}")) {
                return Uri.parse("https://www.youtube.com/watch?v=" + Uri.encode(videoId));
            }
        }
        return Uri.parse("https://www.youtube.com/results").buildUpon()
            .appendQueryParameter("search_query", trimmed)
            .build();
    }

    @PluginMethod
    public void nativeHttpPost(PluginCall call) {
        String urlValue = call.getString("url", "");
        String body = call.getString("body", "");
        JSObject headers = call.getObject("headers");
        final JSObject requestHeaders = headers == null ? new JSObject() : headers;
        if (body.length() > 600_000) {
            call.reject("The native request body is too large.");
            return;
        }
        try {
            URL url = new URL(urlValue);
            if (!"https".equalsIgnoreCase(url.getProtocol()) || !PROXY_HOST.equalsIgnoreCase(url.getHost())) {
                call.reject("Native HTTP is restricted to the configured JARVIS proxy.");
                return;
            }
        } catch (Exception error) {
            call.reject("The native request URL is invalid.", error);
            return;
        }
        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(urlValue).openConnection();
                connection.setRequestMethod("POST");
                connection.setConnectTimeout(12_000);
                connection.setReadTimeout(12_000);
                connection.setDoOutput(true);
                Iterator<String> headerKeys = requestHeaders.keys();
                while (headerKeys.hasNext()) {
                    String key = headerKeys.next();
                    connection.setRequestProperty(key, requestHeaders.getString(key));
                }
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                }
                int status = connection.getResponseCode();
                InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                String responseBody = "";
                if (stream != null) {
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, java.nio.charset.StandardCharsets.UTF_8))) {
                        responseBody = reader.lines().collect(Collectors.joining("\n"));
                    }
                }
                call.resolve(new JSObject().put("status", status).put("body", responseBody));
            } catch (Exception error) {
                call.reject("The native JARVIS proxy request failed.", error);
            } finally {
                if (connection != null) connection.disconnect();
            }
        }, "jarvis-native-http").start();
    }

    @PluginMethod
    public void makeCall(PluginCall call) {
        String contactName = call.getString("contactName", "").trim();
        if (contactName.isEmpty()) {
            openDialer(call, call.getString("phoneNumber", ""));
            return;
        }
        if (getPermissionState("contacts") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "makeCallContactPermissionResult");
            return;
        }
        dialContact(call);
    }

    @PermissionCallback
    private void makeCallContactPermissionResult(PluginCall call) {
        if (getPermissionState("contacts") != com.getcapacitor.PermissionState.GRANTED) {
            call.reject("Contacts permission is required to look up that contact.");
            return;
        }
        dialContact(call);
    }

    private void dialContact(PluginCall call) {
        String number = findContactNumber(call.getString("contactName", ""));
        if (number == null) {
            call.reject("No phone number was found for that contact.");
            return;
        }
        openDialer(call, number);
    }

    private void openDialer(PluginCall call, String phoneNumber) {
        String number = phoneNumber == null ? "" : phoneNumber.trim();
        if (number.isEmpty()) {
            call.reject("Provide a phone number or contact name.");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(number)))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open the phone dialer.", error);
        }
    }

    @PluginMethod
    public void sendWhatsApp(PluginCall call) {
        String contactName = call.getString("contactName", "").trim();
        if (!contactName.isEmpty() && getPermissionState("contacts") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("contacts", call, "whatsAppContactPermissionResult");
            return;
        }
        sendWhatsAppMessage(call);
    }

    @PermissionCallback
    private void whatsAppContactPermissionResult(PluginCall call) {
        if (getPermissionState("contacts") != com.getcapacitor.PermissionState.GRANTED) {
            call.reject("Contacts permission is required to look up that contact.");
            return;
        }
        sendWhatsAppMessage(call);
    }

    private void sendWhatsAppMessage(PluginCall call) {
        String number = call.getString("phoneNumber", "").trim();
        String contactName = call.getString("contactName", "").trim();
        if (number.isEmpty() && !contactName.isEmpty()) number = findContactNumber(contactName);
        if (number == null || number.isEmpty()) {
            call.reject("Provide a phone number or a contact with a saved phone number.");
            return;
        }
        String normalized = number.replaceAll("[^0-9+]", "");
        if (normalized.matches("\\d{10}")) normalized = "+91" + normalized;
        String message = call.getString("message", "");
        try {
            Uri uri = Uri.parse("https://api.whatsapp.com/send").buildUpon()
                .appendQueryParameter("phone", normalized)
                .appendQueryParameter("text", message)
                .build();
            Intent intent = new Intent(Intent.ACTION_VIEW, uri)
                .setPackage("com.whatsapp")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open WhatsApp. Check that it is installed.", error);
        }
    }

    private String findContactNumber(String contactName) {
        if (contactName == null || contactName.trim().isEmpty()) return null;
        try (Cursor cursor = getContext().getContentResolver().query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            new String[] { ContactsContract.CommonDataKinds.Phone.NUMBER, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME },
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?",
            new String[] { "%" + contactName.trim() + "%" },
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE NOCASE ASC"
        )) {
            if (cursor != null && cursor.moveToFirst()) {
                return cursor.getString(cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NUMBER));
            }
        } catch (Exception error) {
            android.util.Log.e("JarvisDevice", "Could not look up contact.", error);
        }
        return null;
    }

    @PluginMethod
    public void openYouTubeStudio(PluginCall call) {
        String section = call.getString("section", "content").toLowerCase(Locale.ROOT);
        String path;
        switch (section) {
            case "analytics": path = "/analytics"; break;
            case "comments": path = "/comments"; break;
            case "content": path = "/videos"; break;
            default:
                call.reject("YouTube Studio section must be analytics, comments, or content.");
                return;
        }
        Uri destination = Uri.parse("https://studio.youtube.com" + path);
        Intent intent = new Intent(Intent.ACTION_VIEW, destination)
            .setPackage(APP_PACKAGES.get("youtube_studio"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                intent.setPackage(null);
            }
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open YouTube Studio or its web dashboard.", error);
        }
    }

    @PluginMethod
    public void setMediaVolume(PluginCall call) {
        Integer percent = call.getInt("percent");
        if (percent == null || percent < 0 || percent > 100) {
            call.reject("Media volume must be between 0 and 100.");
            return;
        }
        AudioManager audio = (AudioManager) getContext().getSystemService(AudioManager.class);
        if (audio == null) {
            call.reject("Android audio service is unavailable.");
            return;
        }
        int max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(max * percent / 100f), 0);
        call.resolve();
    }

    @PluginMethod
    public void launchGamingMode(PluginCall call) {
        String gameName = call.getString("gameName", "freefire").toLowerCase(Locale.ROOT);
        String packageName;
        if ("freefiremax".equals(gameName) || "free fire max".equals(gameName)) {
            packageName = "com.dts.freefiremax";
        } else if ("freefire".equals(gameName) || "free fire".equals(gameName)) {
            packageName = "com.dts.freefireth";
        } else {
            call.reject("Gaming Mode currently supports Free Fire and Free Fire MAX.");
            return;
        }
        AudioManager audio = (AudioManager) getContext().getSystemService(AudioManager.class);
        if (audio != null) {
            int max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            audio.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(max * .9f), 0);
        }
        NotificationManager notifications = (NotificationManager) getContext().getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && notifications != null &&
            notifications.isNotificationPolicyAccessGranted()) {
            notifications.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
        }
        Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(packageName);
        if (launch == null) {
            call.reject("The selected Free Fire edition is not installed.");
            return;
        }
        try {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(launch);
            call.resolve(new JSObject()
                .put("volumePercent", 90)
                .put("doNotDisturbEnabled", Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
                    notifications != null && notifications.isNotificationPolicyAccessGranted()));
        } catch (Exception error) {
            call.reject("Could not launch the selected Free Fire edition.", error);
        }
    }

    @PluginMethod
    public void getDeviceStatus(PluginCall call) {
        BatteryManager battery = (BatteryManager) getContext().getSystemService(BatteryManager.class);
        int level = battery == null ? -1 : battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
        Intent batteryIntent = getContext().registerReceiver(null, new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        int status = batteryIntent == null ? -1 : batteryIntent.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL;
        ConnectivityManager connectivity = (ConnectivityManager) getContext().getSystemService(ConnectivityManager.class);
        Network network = connectivity == null ? null : connectivity.getActiveNetwork();
        NetworkCapabilities capabilities = network == null || connectivity == null ? null : connectivity.getNetworkCapabilities(network);
        boolean connected = capabilities != null && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        call.resolve(new JSObject().put("batteryPercent", level).put("charging", charging).put("networkConnected", connected));
    }

    @PluginMethod
    public void setRingerMode(PluginCall call) {
        String mode = call.getString("mode", "").toLowerCase(Locale.ROOT);
        int ringerMode;
        switch (mode) {
            case "normal": ringerMode = AudioManager.RINGER_MODE_NORMAL; break;
            case "vibrate": ringerMode = AudioManager.RINGER_MODE_VIBRATE; break;
            case "silent": ringerMode = AudioManager.RINGER_MODE_SILENT; break;
            default:
                call.reject("Ringer mode must be normal, vibrate, or silent.");
                return;
        }
        if (ringerMode == AudioManager.RINGER_MODE_SILENT) {
            NotificationManager notifications = (NotificationManager) getContext().getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && notifications != null && !notifications.isNotificationPolicyAccessGranted()) {
                call.reject("Allow JARVIS to manage Do Not Disturb access in Android settings before enabling silent mode.");
                return;
            }
        }
        try {
            AudioManager audio = (AudioManager) getContext().getSystemService(AudioManager.class);
            if (audio == null) throw new IllegalStateException("Audio service is unavailable.");
            audio.setRingerMode(ringerMode);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not change the ringer mode.", error);
        }
    }

    @PluginMethod
    public void isAccessibilityEnabled(PluginCall call) {
        String enabledServices = Settings.Secure.getString(
            getContext().getContentResolver(),
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        );
        String ownService = new ComponentName(getContext(), JarvisAccessibilityService.class).flattenToString();
        boolean enabled = enabledServices != null && enabledServices.toLowerCase(Locale.ROOT)
            .contains(ownService.toLowerCase(Locale.ROOT));
        call.resolve(new JSObject().put("enabled", enabled));
    }

    private void startIntentWithBrowserFallback(Intent intent) {
        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException error) {
            intent.setPackage(null);
            getActivity().startActivity(intent);
        }
    }

    @PluginMethod
    public void wakeAndUnlockScreen(PluginCall call) {
        PowerManager powerManager = (PowerManager) getContext().getSystemService(PowerManager.class);
        if (powerManager != null) {
            PowerManager.WakeLock wakeLock = powerManager.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "jarvis:screenWake"
            );
            wakeLock.acquire(3_000L);
        }
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).showOnLockScreen();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                KeyguardManager keyguard = (KeyguardManager) getContext().getSystemService(KeyguardManager.class);
                if (keyguard != null && keyguard.isKeyguardLocked()) {
                    keyguard.requestDismissKeyguard(getActivity(), new KeyguardManager.KeyguardDismissCallback() {
                        @Override
                        public void onDismissSucceeded() {
                            call.resolve(new JSObject().put("authenticated", true));
                        }

                        @Override
                        public void onDismissCancelled() {
                            call.resolve(new JSObject().put("authenticated", false));
                        }

                        @Override
                        public void onDismissError() {
                            call.resolve(new JSObject().put("authenticated", false));
                        }
                    });
                    return;
                }
            }
            call.resolve(new JSObject().put("authenticated", true));
        });
    }

    @PluginMethod
    public void toggleFlashlight(PluginCall call) {
        Boolean enabled = call.getBoolean("state");
        if (enabled == null) {
            call.reject("The flashlight state must be true or false.");
            return;
        }
        if (enabled && getPermissionState("camera") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("camera", call, "cameraPermissionResult");
            return;
        }
        setFlashlight(call, enabled);
    }

    @PermissionCallback
    private void cameraPermissionResult(PluginCall call) {
        if (getPermissionState("camera") != com.getcapacitor.PermissionState.GRANTED) {
            call.reject("Camera permission is required to use the flashlight.");
            return;
        }
        Boolean enabled = call.getBoolean("state");
        if (enabled == null) {
            call.reject("The flashlight state must be true or false.");
            return;
        }
        setFlashlight(call, enabled);
    }

    private void setFlashlight(PluginCall call, boolean enabled) {
        try {
            CameraManager manager = (CameraManager) getContext().getSystemService(CameraManager.class);
            if (manager == null) throw new IllegalStateException("Camera service is unavailable.");
            for (String id : manager.getCameraIdList()) {
                CameraCharacteristics characteristics = manager.getCameraCharacteristics(id);
                Boolean flash = characteristics.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer facing = characteristics.get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(flash) && (facing == null || facing == CameraCharacteristics.LENS_FACING_BACK)) {
                    manager.setTorchMode(id, enabled);
                    call.resolve();
                    return;
                }
            }
            call.reject("No compatible rear flashlight is available.");
        } catch (Exception error) {
            call.reject("Could not change flashlight state.", error);
        }
    }

    @PluginMethod
    public void setAlarm(PluginCall call) {
        Integer hour = call.getInt("hour");
        Integer minute = call.getInt("minute");
        String label = call.getString("label", "JARVIS alarm");
        if (hour == null || minute == null || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
            call.reject("Choose an alarm time between 00:00 and 23:59.");
            return;
        }
        try {
            Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, hour)
                .putExtra(AlarmClock.EXTRA_MINUTES, minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, label)
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (intent.resolveActivity(getContext().getPackageManager()) == null) {
                call.reject("No alarm-clock app is available on this device.");
                return;
            }
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not create the alarm.", error);
        }
    }

    @PluginMethod
    public void openSystemSetting(PluginCall call) {
        String setting = call.getString("setting", "").toLowerCase(Locale.ROOT);
        Intent intent;
        switch (setting) {
            case "wifi":
                intent = new Intent(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? Settings.Panel.ACTION_WIFI : Settings.ACTION_WIFI_SETTINGS);
                break;
            case "bluetooth":
                intent = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
                break;
            case "display":
                intent = new Intent(Settings.ACTION_DISPLAY_SETTINGS);
                break;
            case "app":
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
                break;
            default:
                call.reject("Unsupported system setting.");
                return;
        }
        launchSystemIntent(call, intent);
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        launchSystemIntent(call, new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
    }

    @PluginMethod
    public void performNavigation(PluginCall call) {
        String action = call.getString("action", "");
        JarvisAccessibilityService service = JarvisAccessibilityService.getInstance();
        if (service == null) {
            call.reject("Enable the optional JARVIS accessibility service in Android settings first.");
            return;
        }
        boolean handled;
        if ("home".equals(action)) {
            handled = service.navigateHome();
        } else if ("back".equals(action)) {
            handled = service.navigateBack();
        } else {
            call.reject("Unsupported navigation action.");
            return;
        }
        if (handled) call.resolve();
        else call.reject("Android did not perform that navigation action.");
    }

    private void launchSystemIntent(PluginCall call, @NonNull Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open that Android settings screen.", error);
        }
    }
}
