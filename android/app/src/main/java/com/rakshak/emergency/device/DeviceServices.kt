package com.rakshak.emergency.device

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.rakshak.emergency.model.LiveLocationFix
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.util.Locale
import kotlin.coroutines.resume
import kotlin.math.roundToInt
import kotlin.math.sqrt

object DeviceServices {

    fun countGrantedManifestPermissions(context: Context, permissions: Array<String>): Int {
        return permissions.count {
            ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
        }
    }

    fun hasLocationPermission(context: Context): Boolean {
        val fine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    @SuppressLint("MissingPermission")
    suspend fun fetchLiveLocation(context: Context): LiveLocationFix {
        if (!hasLocationPermission(context)) {
            return LiveLocationFix(
                latitude = 28.6139,
                longitude = 77.2090,
                accuracyMeters = 25,
                addressLabel = "Location permission needed (tap to edit)",
                isRealGps = false
            )
        }

        val fusedFix = runCatching {
            val client = LocationServices.getFusedLocationProviderClient(context)
            suspendCancellableCoroutine<Location?> { cont ->
                val cts = CancellationTokenSource()
                client.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cts.token)
                    .addOnSuccessListener { loc ->
                        if (cont.isActive) cont.resume(loc)
                    }
                    .addOnFailureListener {
                        if (cont.isActive) cont.resume(null)
                    }
                cont.invokeOnCancellation { cts.cancel() }
            }
        }.getOrNull()

        val location = fusedFix ?: runCatching {
            val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
            lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
        }.getOrNull()

        if (location == null) {
            return LiveLocationFix(
                latitude = 28.6139,
                longitude = 77.2090,
                accuracyMeters = 30,
                addressLabel = "GPS acquiring signal · Central Sector",
                isRealGps = false
            )
        }

        val lat = (location.latitude * 100000.0).roundToInt() / 100000.0
        val lon = (location.longitude * 100000.0).roundToInt() / 100000.0
        val acc = location.accuracy.roundToInt().coerceAtLeast(1)
        val resolvedAddress = reverseGeocodeLabel(context, lat, lon)
            ?: String.format(Locale.US, "%.4f° N, %.4f° E", lat, lon)

        return LiveLocationFix(
            latitude = lat,
            longitude = lon,
            accuracyMeters = acc,
            addressLabel = resolvedAddress,
            isRealGps = true
        )
    }

    @Suppress("DEPRECATION")
    private suspend fun reverseGeocodeLabel(
        context: Context,
        lat: Double,
        lon: Double
    ): String? = withContext(Dispatchers.IO) {
        runCatching {
            if (!Geocoder.isPresent()) return@runCatching null
            val geocoder = Geocoder(context, Locale.getDefault())
            val addresses = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                suspendCancellableCoroutine { cont ->
                    geocoder.getFromLocation(lat, lon, 1) { list ->
                        if (cont.isActive) cont.resume(list)
                    }
                }
            } else {
                geocoder.getFromLocation(lat, lon, 1)
            }
            val first = addresses?.firstOrNull() ?: return@runCatching null
            listOfNotNull(
                first.subLocality ?: first.thoroughfare,
                first.locality,
                first.adminArea
            ).distinct().take(3).joinToString(", ").ifBlank { first.getAddressLine(0) }
        }.getOrNull()
    }

    fun registerGForceListener(
        context: Context,
        onReading: (gForce: Float, fallAlert: Boolean) -> Unit
    ): () -> Unit {
        val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
            ?: return {}
        val accel = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return {}

        val listener = object : SensorEventListener {
            private var lastEmit = 0L
            override fun onSensorChanged(event: SensorEvent?) {
                val values = event?.values ?: return
                val now = System.currentTimeMillis()
                if (now - lastEmit < 350L) return
                lastEmit = now
                val x = values[0]
                val y = values[1]
                val z = values[2]
                val g = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
                val rounded = (g * 100f).roundToInt() / 100f
                onReading(rounded, rounded > 2.6f)
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
        }

        sm.registerListener(listener, accel, SensorManager.SENSOR_DELAY_UI)
        return { sm.unregisterListener(listener) }
    }

    fun dialPhone(context: Context, phoneNumber: String) {
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phoneNumber")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
    }

    fun composeEmergencySms(context: Context, phoneNumbers: List<String>, message: String) {
        val targets = phoneNumbers.joinToString(",")
        val uri = Uri.parse("smsto:$targets")
        val intent = Intent(Intent.ACTION_SENDTO, uri).apply {
            putExtra("sms_body", message)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
    }

    @Suppress("DEPRECATION")
    fun sendSilentEmergencySms(context: Context, phoneNumbers: List<String>, message: String) {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            return
        }
        val smsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(android.telephony.SmsManager::class.java)
        } else {
            android.telephony.SmsManager.getDefault()
        } ?: return

        for (phone in phoneNumbers) {
            val clean = phone.trim()
            if (clean.isEmpty()) continue
            runCatching {
                val parts = smsManager.divideMessage(message)
                if (parts.size > 1) {
                    smsManager.sendMultipartTextMessage(clean, null, parts, null, null)
                } else {
                    smsManager.sendTextMessage(clean, null, message, null, null)
                }
            }
        }
    }

    fun openMaps(context: Context, latitude: Double, longitude: Double, label: String) {
        val uri = Uri.parse("geo:$latitude,$longitude?q=$latitude,$longitude(${Uri.encode(label)})")
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
    }
}
