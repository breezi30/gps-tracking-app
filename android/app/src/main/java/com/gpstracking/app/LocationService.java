package com.gpstracking.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Binder;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.gson.Gson;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class LocationService extends Service implements LocationListener {

    public static final String ACTION_START = "ACTION_START";
    public static final String ACTION_STOP = "ACTION_STOP";
    private static final String CHANNEL_ID = "location_service_channel";
    private static final int NOTIFICATION_ID = 1;
    
    // 配置参数
    private long LOCATION_INTERVAL = 5 * 60 * 1000; // 默认5分钟
    private static final float LOCATION_DISTANCE = 10f; // 10米
    
    // 动态调整参数
    private static final long MIN_INTERVAL = 30 * 1000; // 最小30秒
    private static final long MAX_INTERVAL = 15 * 60 * 1000; // 最大15分钟
    private static final float HIGH_SPEED_THRESHOLD = 10.0f; // 高速阈值（米/秒）
    private static final int LOW_BATTERY_THRESHOLD = 20; // 低电量阈值（%）
    
    private FusedLocationProviderClient fusedLocationClient;
    private LocationRequest locationRequest;
    private LocationCallback locationCallback;
    private LocationManager locationManager;
    private String deviceId;
    private OkHttpClient httpClient;
    private Gson gson;
    private Handler uploadHandler;
    private Runnable uploadRunnable;
    private Location lastLocation;
    private long lastUploadTime;
    private SharedPreferences sharedPreferences;
    private List<Map<String, Object>> locationQueue = new ArrayList<>();
    private static final int BATCH_UPLOAD_SIZE = 5; // 批量上传数量
    
    private final IBinder binder = new LocalBinder();

    public class LocalBinder extends Binder {
        LocationService getService() {
            return LocationService.this;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        sharedPreferences = getSharedPreferences("AppSettings", MODE_PRIVATE);
        
        // 加载上传频率设置
        int defaultInterval = 5; // 默认5分钟
        int intervalMinutes = sharedPreferences.getInt("uploadInterval", defaultInterval);
        LOCATION_INTERVAL = intervalMinutes * 60 * 1000;
        
        // 加载设备ID
        deviceId = sharedPreferences.getString("deviceId", null);
        if (deviceId == null) {
            deviceId = UUID.randomUUID().toString();
            SharedPreferences.Editor editor = sharedPreferences.edit();
            editor.putString("deviceId", deviceId);
            editor.apply();
        }
        
        httpClient = new OkHttpClient();
        gson = new Gson();
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this);
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        createNotificationChannel();
        
        // 初始化上传处理器
        uploadHandler = new Handler(Looper.getMainLooper());
        uploadRunnable = new Runnable() {
            @Override
            public void run() {
                if (lastLocation != null) {
                    uploadLocation(lastLocation);
                }
                uploadHandler.postDelayed(this, LOCATION_INTERVAL);
            }
        };
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return binder;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_START.equals(action)) {
                startLocationUpdates();
                startUploading();
                startForeground(NOTIFICATION_ID, createNotification());
            } else if (ACTION_STOP.equals(action)) {
                stopLocationUpdates();
                stopUploading();
                stopForeground(true);
                stopSelf();
            }
        }
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "位置追踪服务",
                    NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification createNotification() {
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_menu_compass)
                .setContentTitle("GPS定位服务")
                .setContentText("正在后台运行...")
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setOngoing(true);
        return builder.build();
    }

    private void startLocationUpdates() {
        updateLocationInterval(null); // 初始设置
        
        locationRequest = LocationRequest.create()
                .setInterval(LOCATION_INTERVAL)
                .setFastestInterval(LOCATION_INTERVAL / 2)
                .setPriority(LocationRequest.PRIORITY_BALANCED_POWER_ACCURACY)
                .setSmallestDisplacement(LOCATION_DISTANCE);

        locationCallback = new LocationCallback() {
            @Override
            public void onLocationResult(LocationResult locationResult) {
                if (locationResult != null) {
                    for (Location location : locationResult.getLocations()) {
                        handleNewLocation(location);
                        updateLocationInterval(location); // 根据位置更新频率
                    }
                }
            }
        };

        try {
            fusedLocationClient.requestLocationUpdates(locationRequest, locationCallback, Looper.getMainLooper());
        } catch (SecurityException e) {
            Log.e("LocationService", "位置权限被拒绝", e);
        }
    }
    
    private void updateLocationInterval(Location location) {
        int batteryLevel = getBatteryLevel();
        float speed = location != null ? location.getSpeed() : 0.0f;
        
        long newInterval = LOCATION_INTERVAL;
        
        // 根据速度调整
        if (speed > HIGH_SPEED_THRESHOLD) {
            // 高速移动时，增加更新频率
            newInterval = MIN_INTERVAL;
        } else if (speed == 0.0f) {
            // 静止时，减少更新频率
            newInterval = MAX_INTERVAL;
        }
        
        // 根据电池电量调整
        if (batteryLevel < LOW_BATTERY_THRESHOLD) {
            // 低电量时，减少更新频率
            newInterval = Math.max(newInterval, MAX_INTERVAL / 2);
        }
        
        // 应用新的间隔
        if (newInterval != LOCATION_INTERVAL) {
            LOCATION_INTERVAL = newInterval;
            Log.d("LocationService", "更新位置间隔: " + (LOCATION_INTERVAL / 1000) + "秒, 电池电量: " + batteryLevel + "%, 速度: " + speed + "m/s");
            
            // 重新设置位置请求
            if (locationRequest != null) {
                locationRequest.setInterval(LOCATION_INTERVAL);
                locationRequest.setFastestInterval(LOCATION_INTERVAL / 2);
                
                // 重新注册位置更新
                stopLocationUpdates();
                try {
                    fusedLocationClient.requestLocationUpdates(locationRequest, locationCallback, Looper.getMainLooper());
                } catch (SecurityException e) {
                    Log.e("LocationService", "位置权限被拒绝", e);
                }
            }
        }
    }
    
    private int getBatteryLevel() {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.LOLLIPOP) {
            android.content.IntentFilter intentFilter = new android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED);
            android.content.Intent batteryStatus = getApplicationContext().registerReceiver(null, intentFilter);
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, -1);
                if (level != -1 && scale != -1) {
                    return (int) ((level / (float) scale) * 100);
                }
            }
        } else {
            // 旧版本API
            android.os.BatteryManager batteryManager = (android.os.BatteryManager) getSystemService(BATTERY_SERVICE);
            if (batteryManager != null) {
                return batteryManager.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
            }
        }
        return 100; // 默认返回100%
    }

    private void stopLocationUpdates() {
        if (fusedLocationClient != null && locationCallback != null) {
            fusedLocationClient.removeLocationUpdates(locationCallback);
        }
    }

    private void startUploading() {
        uploadHandler.post(uploadRunnable);
    }

    private void stopUploading() {
        uploadHandler.removeCallbacks(uploadRunnable);
    }

    private void handleNewLocation(Location location) {
        lastLocation = location;
        Log.d("LocationService", "获取到新位置: " + location.getLatitude() + ", " + location.getLongitude());
        
        // 将位置数据添加到队列
        Map<String, Object> locationData = new HashMap<>();
        locationData.put("deviceId", deviceId);
        locationData.put("latitude", location.getLatitude());
        locationData.put("longitude", location.getLongitude());
        locationData.put("timestamp", System.currentTimeMillis());
        locationData.put("accuracy", location.getAccuracy());
        locationData.put("speed", location.getSpeed());
        locationData.put("altitude", location.getAltitude());
        
        locationQueue.add(locationData);
        
        // 本地加密存储
        saveLocationLocally(locationData);
        
        // 如果队列达到批量上传大小，立即上传
        if (locationQueue.size() >= BATCH_UPLOAD_SIZE) {
            uploadBatchLocations();
        }
    }
    
    private void saveLocationLocally(Map<String, Object> locationData) {
        try {
            // 加密位置数据
            String json = gson.toJson(locationData);
            String encryptedData = encrypt(json);
            
            // 存储到SharedPreferences
            SharedPreferences.Editor editor = sharedPreferences.edit();
            String key = "location_" + System.currentTimeMillis();
            editor.putString(key, encryptedData);
            editor.apply();
            
            Log.d("LocationService", "位置数据已本地加密存储");
        } catch (Exception e) {
            Log.e("LocationService", "本地存储失败: " + e.getMessage());
        }
    }

    private void uploadLocation(Location location) {
        // 直接调用批量上传
        uploadBatchLocations();
    }
    
    private static final String ENCRYPTION_KEY = "GPS1234567890ABC";
    
    private void uploadBatchLocations() {
        if (locationQueue.isEmpty()) {
            return;
        }
        
        long currentTime = System.currentTimeMillis();
        if (currentTime - lastUploadTime < LOCATION_INTERVAL && locationQueue.size() < BATCH_UPLOAD_SIZE) {
            return; // 避免频繁上传
        }
        lastUploadTime = currentTime;

        // 创建批量上传数据
        Map<String, Object> batchData = new HashMap<>();
        batchData.put("locations", locationQueue);

        String json = gson.toJson(batchData);
        
        try {
            // 加密数据
            String encryptedData = encrypt(json);
            Map<String, String> encryptedPayload = new HashMap<>();
            encryptedPayload.put("data", encryptedData);
            String encryptedJson = gson.toJson(encryptedPayload);
            
            RequestBody body = RequestBody.create(encryptedJson, MediaType.parse("application/json"));
            Request request = new Request.Builder()
                    .url("http://144.202.124.80:3000/api/locations/upload/batch")
                    .post(body)
                    .build();

            httpClient.newCall(request).enqueue(new okhttp3.Callback() {
                @Override
                public void onFailure(okhttp3.Call call, IOException e) {
                    Log.e("LocationService", "批量上传位置失败: " + e.getMessage());
                }

                @Override
                public void onResponse(okhttp3.Call call, Response response) throws IOException {
                    if (response.isSuccessful()) {
                        Log.d("LocationService", "批量位置上传成功，上传数量: " + locationQueue.size());
                        // 清空队列
                        locationQueue.clear();
                    } else {
                        Log.e("LocationService", "批量上传位置失败: " + response.code());
                    }
                }
            });
        } catch (Exception e) {
            Log.e("LocationService", "数据加密失败: " + e.getMessage());
        }
    }
    
    private String encrypt(String data) throws Exception {
        SecretKeySpec keySpec = new SecretKeySpec(ENCRYPTION_KEY.getBytes(), "AES");
        Cipher cipher = Cipher.getInstance("AES/ECB/PKCS5Padding");
        cipher.init(Cipher.ENCRYPT_MODE, keySpec);
        byte[] encrypted = cipher.doFinal(data.getBytes());
        return Base64.getEncoder().encodeToString(encrypted);
    }
    
    private String decrypt(String encryptedData) throws Exception {
        SecretKeySpec keySpec = new SecretKeySpec(ENCRYPTION_KEY.getBytes(), "AES");
        Cipher cipher = Cipher.getInstance("AES/ECB/PKCS5Padding");
        cipher.init(Cipher.DECRYPT_MODE, keySpec);
        byte[] decoded = Base64.getDecoder().decode(encryptedData);
        byte[] decrypted = cipher.doFinal(decoded);
        return new String(decrypted);
    }

    @Override
    public void onLocationChanged(Location location) {
        handleNewLocation(location);
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    @Override
    public void onProviderEnabled(String provider) {}

    @Override
    public void onProviderDisabled(String provider) {}

    @Override
    public void onDestroy() {
        stopLocationUpdates();
        stopUploading();
        super.onDestroy();
    }
}