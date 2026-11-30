package com.rakshak.emergency.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaRecorder
import android.os.Build
import java.io.File
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.rakshak.emergency.device.DeviceServices
import com.rakshak.emergency.model.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.URL

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CategorySelectionScreen(
    mode: EmergencyMode,
    liveLocation: LiveLocationFix?,
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    onBack: () -> Unit,
    onSelectCategory: (EmergencyCategory) -> Unit
) {
    val haptics = LocalHapticFeedback.current

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                title = { Text("Active SOS Incident", fontWeight = FontWeight.Bold) },
                actions = {
                    IconButton(onClick = onToggleTheme) {
                        Icon(
                            if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Toggle theme"
                        )
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "PRIORITY TRIAGE · ${mode.label.uppercase()}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "Select Emergency Type",
                        style = MaterialTheme.typography.headlineMedium,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = liveLocation?.addressLabel ?: "Tap to initiate rapid dispatch",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            EmergencyCategory.entries.forEach { category ->
                item {
                    val (icon, accentColor) = when (category) {
                        EmergencyCategory.HUMAN -> Icons.Rounded.MedicalServices to MaterialTheme.colorScheme.secondary
                        EmergencyCategory.ANIMAL -> Icons.Rounded.Pets to MaterialTheme.colorScheme.tertiary
                        EmergencyCategory.FIRE -> Icons.Rounded.LocalFireDepartment to Color(0xFFEA580C)
                    }
                    ElevatedCard(
                        onClick = {
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            onSelectCategory(category)
                        },
                        shape = RoundedCornerShape(22.dp),
                        colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.surface)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(20.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(56.dp)
                                    .clip(RoundedCornerShape(16.dp))
                                    .background(accentColor.copy(alpha = 0.14f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(icon, contentDescription = null, tint = accentColor, modifier = Modifier.size(30.dp))
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = category.title,
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.ExtraBold
                                )
                                Text(
                                    text = category.subtitle,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = null, tint = accentColor)
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ReportEmergencyScreen(
    mode: EmergencyMode,
    category: EmergencyCategory,
    liveLocation: LiveLocationFix?,
    onRefreshLocation: suspend () -> LiveLocationFix,
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    onBack: () -> Unit,
    onDispatchSos: suspend (
        locationAddress: String,
        lat: Double?,
        lon: Double?,
        accuracy: Int,
        description: String,
        quickTags: List<String>,
        photoBytesList: List<ByteArray>,
        audioAttachment: Pair<ByteArray, Int>?
    ) -> Unit
) {
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    var locationAddress by remember {
        mutableStateOf(liveLocation?.addressLabel ?: "")
    }
    var currentLat by remember { mutableStateOf(liveLocation?.latitude) }
    var currentLon by remember { mutableStateOf(liveLocation?.longitude) }
    var currentAcc by remember { mutableStateOf(liveLocation?.accuracyMeters ?: 10) }
    var editingAddress by remember { mutableStateOf(liveLocation == null) }
    var refreshingGps by remember { mutableStateOf(false) }

    var selectedTags by remember { mutableStateOf(setOf<String>()) }
    var description by remember { mutableStateOf("") }
    var photoAttachments by remember { mutableStateOf(listOf<Pair<Bitmap, ByteArray>>()) }
    var isRecordingAudio by remember { mutableStateOf(false) }
    var audioRemainingSeconds by remember { mutableIntStateOf(10) }
    var recordedAudio by remember { mutableStateOf<Pair<ByteArray, Int>?>(null) }
    var audioFile by remember { mutableStateOf<File?>(null) }
    var mediaRecorder by remember { mutableStateOf<MediaRecorder?>(null) }
    var submitting by remember { mutableStateOf(false) }
    var submitError by remember { mutableStateOf<String?>(null) }

    fun stopAudioRecording() {
        runCatching {
            mediaRecorder?.stop()
            mediaRecorder?.release()
        }
        mediaRecorder = null
        isRecordingAudio = false
        val file = audioFile
        if (file != null && file.exists() && file.length() > 0L) {
            val elapsed = (10 - audioRemainingSeconds).coerceIn(1, 10)
            recordedAudio = file.readBytes() to elapsed
        }
    }

    LaunchedEffect(isRecordingAudio) {
        if (isRecordingAudio) {
            while (isRecordingAudio && audioRemainingSeconds > 0) {
                kotlinx.coroutines.delay(1000L)
                audioRemainingSeconds--
                if (audioRemainingSeconds <= 0 && isRecordingAudio) {
                    stopAudioRecording()
                }
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            runCatching {
                mediaRecorder?.stop()
                mediaRecorder?.release()
            }
        }
    }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicturePreview()
    ) { bitmap ->
        if (bitmap != null) {
            photoAttachments = photoAttachments + (bitmap to bitmapToJpegBytes(bitmap))
        }
    }

    val galleryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.openInputStream(uri)?.use { stream ->
                    BitmapFactory.decodeStream(stream)?.let { bmp ->
                        photoAttachments = photoAttachments + (bmp to bitmapToJpegBytes(bmp))
                    }
                }
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                title = { Text(category.title, fontWeight = FontWeight.Bold) },
                actions = {
                    IconButton(onClick = onToggleTheme) {
                        Icon(
                            if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Toggle theme"
                        )
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(18.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item {
                Text(
                    text = "${mode.label} · Supabase Dispatch",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold
                )
            }

            if (submitError != null) {
                item {
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondary.copy(alpha = 0.14f))
                    ) {
                        Text(
                            text = submitError!!,
                            color = MaterialTheme.colorScheme.secondary,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }
            }

            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = MaterialTheme.colorScheme.secondary)
                                Column {
                                    Text("Incident Address", fontWeight = FontWeight.Bold)
                                    Text(
                                        "Where emergency help is needed",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                FilledTonalButton(
                                    onClick = {
                                        refreshingGps = true
                                        scope.launch {
                                            val fix = onRefreshLocation()
                                            locationAddress = fix.addressLabel
                                            currentLat = fix.latitude
                                            currentLon = fix.longitude
                                            currentAcc = fix.accuracyMeters
                                            editingAddress = false
                                            refreshingGps = false
                                        }
                                    },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Icon(Icons.Rounded.MyLocation, contentDescription = "Detect Location", modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text(if (refreshingGps) "Detecting..." else "Detect", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                                }
                                IconButton(onClick = { editingAddress = !editingAddress }) {
                                    Icon(Icons.Rounded.Edit, contentDescription = "Edit incident address", modifier = Modifier.size(18.dp))
                                }
                            }
                        }

                        if (editingAddress) {
                            OutlinedTextField(
                                value = locationAddress,
                                onValueChange = { locationAddress = it },
                                label = { Text("Landmark or street address") },
                                modifier = Modifier.fillMaxWidth()
                            )
                        } else {
                            Text(
                                text = locationAddress,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Medium
                            )
                            if (currentLat != null && currentLon != null) {
                                Text(
                                    text = "GPS: ${currentLat}, ${currentLon} (±${currentAcc}m)",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Quick Situation Indicators",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        category.quickTags.forEach { tag ->
                            val selected = tag in selectedTags
                            FilterChip(
                                selected = selected,
                                onClick = {
                                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    selectedTags = if (selected) selectedTags - tag else selectedTags + tag
                                },
                                label = { Text(tag) }
                            )
                        }
                    }
                }
            }

            item {
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("What is happening? (optional)") },
                    placeholder = { Text("Add patient condition, floor/gate number, hazards...") },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp)
                )
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Visual Evidence (Uploaded to Supabase Storage)",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedButton(
                            onClick = { runCatching { cameraLauncher.launch(null) } },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Rounded.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Take Photo")
                        }
                        OutlinedButton(
                            onClick = { runCatching { galleryLauncher.launch("image/*") } },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Rounded.PhotoLibrary, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Gallery")
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedButton(
                            onClick = {
                                if (isRecordingAudio) {
                                    stopAudioRecording()
                                } else {
                                    runCatching {
                                        val outFile = File(context.cacheDir, "sos_audio_${System.currentTimeMillis()}.m4a")
                                        val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                            MediaRecorder(context)
                                        } else {
                                            @Suppress("DEPRECATION")
                                            MediaRecorder()
                                        }
                                        rec.apply {
                                            setAudioSource(MediaRecorder.AudioSource.MIC)
                                            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                                            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                                            setMaxDuration(10_000)
                                            setOutputFile(outFile.absolutePath)
                                            prepare()
                                            start()
                                        }
                                        audioFile = outFile
                                        mediaRecorder = rec
                                        audioRemainingSeconds = 10
                                        isRecordingAudio = true
                                    }.onFailure {
                                        submitError = "Microphone unavailable or permission denied."
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(
                                if (isRecordingAudio) Icons.Rounded.Stop else Icons.Rounded.Mic,
                                contentDescription = null,
                                tint = if (isRecordingAudio) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (isRecordingAudio) "Stop (${audioRemainingSeconds}s)" else "Record Audio (10s max)"
                            )
                        }
                        if (recordedAudio != null && !isRecordingAudio) {
                            AssistChip(
                                onClick = { recordedAudio = null },
                                label = { Text("Audio ${recordedAudio!!.second}s ×") }
                            )
                        }
                    }

                    if (photoAttachments.isNotEmpty()) {
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            photoAttachments.forEachIndexed { idx, (bmp, _) ->
                                Box(modifier = Modifier.size(84.dp)) {
                                    Image(
                                        bitmap = bmp.asImageBitmap(),
                                        contentDescription = "Attachment",
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(12.dp))
                                    )
                                    IconButton(
                                        onClick = {
                                            photoAttachments = photoAttachments.filterIndexed { i, _ -> i != idx }
                                        },
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .size(24.dp)
                                            .background(Color.Black.copy(alpha = 0.6f), CircleShape)
                                    ) {
                                        Icon(
                                            Icons.Rounded.Close,
                                            contentDescription = "Remove",
                                            tint = Color.White,
                                            modifier = Modifier.size(14.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            item {
                Button(
                    onClick = {
                        if (submitting) return@Button
                        if (locationAddress.trim().length < 3) {
                            submitError = "Please detect or enter the incident address where help is needed."
                            return@Button
                        }
                        submitting = true
                        submitError = null
                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                        scope.launch {
                            runCatching {
                                onDispatchSos(
                                    locationAddress.trim().ifBlank { "Current GPS Location" },
                                    currentLat,
                                    currentLon,
                                    currentAcc,
                                    description,
                                    selectedTags.toList(),
                                    photoAttachments.map { it.second },
                                    recordedAudio
                                )
                            }.onFailure { err ->
                                submitError = err.message ?: "Failed to dispatch SOS."
                            }
                            submitting = false
                        }
                    },
                    enabled = !submitting,
                    modifier = Modifier.fillMaxWidth().height(56.dp),
                    shape = RoundedCornerShape(16.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.secondary,
                        contentColor = Color.White
                    )
                ) {
                    if (submitting) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = Color.White,
                            strokeWidth = 2.dp
                        )
                        Spacer(Modifier.width(10.dp))
                        Text("DISPATCHING TO SUPABASE...", fontWeight = FontWeight.ExtraBold)
                    } else {
                        Icon(Icons.Rounded.NotificationsActive, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("DISPATCH SOS NOW", fontWeight = FontWeight.ExtraBold)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SosSubmittedScreen(
    sosCase: SosCase,
    contacts: List<TrustedContact>,
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    onTrackCase: () -> Unit,
    onReturnHome: () -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var copied by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Dispatch Confirmed", fontWeight = FontWeight.Bold) },
                actions = {
                    IconButton(onClick = onToggleTheme) {
                        Icon(
                            if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Toggle theme"
                        )
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item {
                Box(
                    modifier = Modifier
                        .size(88.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.tertiary.copy(alpha = 0.18f)),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .size(68.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.tertiary),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.Check,
                            contentDescription = "Submitted",
                            tint = Color.White,
                            modifier = Modifier.size(38.dp)
                        )
                    }
                }
            }

            item {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "Report Submitted",
                        style = MaterialTheme.typography.headlineMedium,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "Saved in Supabase & nearest dispatch team notified.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    text = "REFERENCE CODE",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = "Case ID: ${sosCase.caseCode}",
                                    style = MaterialTheme.typography.titleLarge,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                            IconButton(onClick = {
                                clipboard.setText(AnnotatedString(sosCase.caseCode))
                                copied = true
                            }) {
                                Icon(
                                    if (copied) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                                    contentDescription = "Copy Case Code",
                                    tint = if (copied) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.primary
                                )
                            }
                        }

                        HorizontalDivider()

                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(sosCase.dispatchCenter, fontWeight = FontWeight.Bold)
                            Text(
                                text = "${sosCase.responderUnit} · ETA ${sosCase.etaMinutes} min (${sosCase.distanceKm} km)",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        Text(
                            text = sosCase.triageSummary,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = { DeviceServices.dialPhone(context, "112") },
                        modifier = Modifier.weight(1f).height(48.dp),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Icon(Icons.Rounded.Phone, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Call 112")
                    }
                    OutlinedButton(
                        onClick = {
                            DeviceServices.composeEmergencySms(
                                context,
                                contacts.map { it.phone },
                                "RAKSHAK SOS ${sosCase.caseCode}: ${sosCase.category.title} at ${sosCase.locationAddress}. Responder: ${sosCase.responderUnit}."
                            )
                        },
                        modifier = Modifier.weight(1f).height(48.dp),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Icon(Icons.Rounded.Sms, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Alert Circle")
                    }
                }
            }

            item {
                Button(
                    onClick = onTrackCase,
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Text("Track Live Case", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.width(8.dp))
                    Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = null)
                }
            }

            item {
                TextButton(onClick = onReturnHome) {
                    Text("Return to RAKSHAK Hub")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CaseTrackingScreen(
    sosCase: SosCase,
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    onBackHome: () -> Unit,
    onAdvanceStage: suspend () -> Unit,
    onAttachPhoto: suspend (ByteArray) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var advancing by remember { mutableStateOf(false) }
    var uploading by remember { mutableStateOf(false) }

    val isResolved = sosCase.status == CaseStatus.RESOLVED
    val progress = when (sosCase.status) {
        CaseStatus.REPORTED -> 0.25f
        CaseStatus.VERIFIED -> 0.45f
        CaseStatus.DISPATCHED -> 0.65f
        CaseStatus.ON_SCENE -> 0.9f
        CaseStatus.RESOLVED, CaseStatus.CANCELLED -> 1f
    }

    val galleryLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.openInputStream(uri)?.use { stream ->
                    BitmapFactory.decodeStream(stream)?.let { bmp ->
                        val bytes = bitmapToJpegBytes(bmp)
                        uploading = true
                        scope.launch {
                            runCatching { onAttachPhoto(bytes) }
                            uploading = false
                        }
                    }
                }
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBackHome) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back Home")
                    }
                },
                title = { Text("Case ${sosCase.caseCode}", fontWeight = FontWeight.Bold) },
                actions = {
                    IconButton(onClick = onToggleTheme) {
                        Icon(
                            if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Toggle theme"
                        )
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(18.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        val heroText = when (sosCase.status) {
                            CaseStatus.RESOLVED -> "Case Resolved"
                            CaseStatus.ON_SCENE -> "Responders On Scene"
                            else -> sosCase.category.responderTitle
                        }
                        Text(
                            text = heroText,
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (isResolved) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.primary
                        )
                        Text(
                            text = "${sosCase.responderUnit} · ${sosCase.dispatchCenter}",
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium
                        )
                        LinearProgressIndicator(
                            progress = { progress },
                            modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(8.dp))
                        )
                        Text(
                            text = if (isResolved) {
                                "Incident closed cleanly"
                            } else if (sosCase.etaMinutes > 0) {
                                "ETA ${sosCase.etaMinutes} min · ${sosCase.distanceKm} km away"
                            } else {
                                "Unit arrived at ${sosCase.locationAddress}"
                            },
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Text("Live Dispatch Timeline", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        sosCase.timeline.forEach { step ->
                            val tint = when (step.state) {
                                TimelineStepState.COMPLETED -> MaterialTheme.colorScheme.tertiary
                                TimelineStepState.ACTIVE -> MaterialTheme.colorScheme.primary
                                TimelineStepState.PENDING -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.45f)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = when (step.state) {
                                        TimelineStepState.COMPLETED -> Icons.Rounded.CheckCircle
                                        TimelineStepState.ACTIVE, TimelineStepState.PENDING -> Icons.Rounded.Schedule
                                    },
                                    contentDescription = null,
                                    tint = tint
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(step.title, fontWeight = FontWeight.Bold)
                                    Text(
                                        text = step.subtitle,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Text(
                                    text = formatIsoTimeShort(step.occurredAtIso),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = tint
                                )
                            }
                        }
                    }
                }
            }

            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text("Triage Summary", fontWeight = FontWeight.Bold)
                        Text(
                            text = sosCase.triageSummary,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        if (sosCase.mediaUrls.isNotEmpty()) {
                            Text(
                                text = "Evidence Media (${sosCase.mediaUrls.size})",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold
                            )
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                sosCase.mediaUrls.forEach { mediaUrl ->
                                    RemoteMediaThumbnail(url = mediaUrl)
                                }
                            }
                        }
                    }
                }
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (!isResolved) {
                        Button(
                            onClick = {
                                if (advancing) return@Button
                                advancing = true
                                scope.launch {
                                    runCatching { onAdvanceStage() }
                                    advancing = false
                                }
                            },
                            enabled = !advancing,
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Text(if (advancing) "Updating Supabase..." else "Advance Responder Stage", fontWeight = FontWeight.Bold)
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedButton(
                            onClick = { galleryLauncher.launch("image/*") },
                            enabled = !uploading,
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(Icons.Rounded.PhotoLibrary, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (uploading) "Uploading..." else "Add Photo")
                        }
                        OutlinedButton(
                            onClick = { DeviceServices.dialPhone(context, "112") },
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(Icons.Rounded.Phone, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Call 112")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RemoteMediaThumbnail(url: String) {
    var bitmap by remember(url) { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(url) {
        bitmap = withContext(Dispatchers.IO) {
            runCatching {
                URL(url).openStream().use { BitmapFactory.decodeStream(it) }
            }.getOrNull()
        }
    }

    if (bitmap != null) {
        Image(
            bitmap = bitmap!!.asImageBitmap(),
            contentDescription = "Uploaded evidence",
            contentScale = ContentScale.Crop,
            modifier = Modifier.size(72.dp).clip(RoundedCornerShape(10.dp))
        )
    } else {
        Box(
            modifier = Modifier
                .size(72.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Rounded.Image, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
        }
    }
}

@Composable
fun SelfSosCountdownScreen(
    userProfile: UserProfile,
    contacts: List<TrustedContact>,
    initialLocation: LiveLocationFix?,
    onCancel: () -> Unit,
    onAutoDispatch: suspend (
        location: LiveLocationFix,
        audioAttachment: Pair<ByteArray, Int>?,
        description: String
    ) -> SosCase,
    onTrackCase: (String) -> Unit,
    onReturnHome: () -> Unit
) {
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    var secondsLeft by remember { mutableIntStateOf(10) }
    var cancelled by remember { mutableStateOf(false) }
    var dispatchTriggered by remember { mutableStateOf(false) }
    var dispatchedCase by remember { mutableStateOf<SosCase?>(null) }
    var isGreenState by remember { mutableStateOf(false) }
    var liveLoc by remember { mutableStateOf(initialLocation) }
    var audioFile by remember { mutableStateOf<File?>(null) }
    var mediaRecorder by remember { mutableStateOf<MediaRecorder?>(null) }

    fun stopAndReleaseRecorder(): Pair<ByteArray, Int>? {
        runCatching {
            mediaRecorder?.stop()
            mediaRecorder?.release()
        }
        mediaRecorder = null
        val f = audioFile
        return if (f != null && f.exists() && f.length() > 0L) {
            val bytes = f.readBytes()
            runCatching { f.delete() }
            bytes to 10
        } else {
            runCatching { f?.delete() }
            null
        }
    }

    suspend fun triggerDispatch(reasonLabel: String) {
        if (dispatchTriggered || cancelled) return
        dispatchTriggered = true
        isGreenState = true
        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
        val audio = stopAndReleaseRecorder()
        val loc = liveLoc ?: LiveLocationFix(
            latitude = 28.6139,
            longitude = 77.2090,
            accuracyMeters = 25,
            addressLabel = "Current GPS Location",
            isRealGps = false
        )
        val mapsLink = "https://maps.google.com/?q=${loc.latitude},${loc.longitude}"
        val liveLink = "https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}"
        val criticalInfo = buildString {
            append("$reasonLabel. ")
            append("Patient: ${userProfile.fullName} (${userProfile.phone}). ")
            append("Blood Group: ${userProfile.bloodGroup}. ")
            if (userProfile.allergies.isNotBlank()) append("Allergies: ${userProfile.allergies}. ")
            if (userProfile.medications.isNotBlank()) append("Meds: ${userProfile.medications}. ")
            if (userProfile.medicalConditions.isNotBlank()) append("Conditions: ${userProfile.medicalConditions}. ")
            if (userProfile.organDonor) append("Organ Donor: Yes. ")
            if (userProfile.emergencyNotes.isNotBlank()) append("Notes: ${userProfile.emergencyNotes}. ")
            append("Coordinates: ${loc.latitude}, ${loc.longitude} (±${loc.accuracyMeters}m). ")
            append("Google Maps: $mapsLink | Live Location: $liveLink")
        }

        val created = runCatching { onAutoDispatch(loc, audio, criticalInfo) }.getOrNull()
        dispatchedCase = created

        val smsText = "RAKSHAK URGENT SOS! ${userProfile.fullName} may be injured/unconscious. " +
            "Tracking: ${created?.caseCode ?: "ACTIVE"}. " +
            "Blood: ${userProfile.bloodGroup}. " +
            "Live Location: $mapsLink (${loc.addressLabel})"
        DeviceServices.sendSilentEmergencySms(context, contacts.map { it.phone }, smsText)
    }

    // Silently start 10s audio capture + fresh GPS lock immediately on screen open
    LaunchedEffect(Unit) {
        launch {
            liveLoc = runCatching { DeviceServices.fetchLiveLocation(context) }.getOrNull() ?: initialLocation
        }
        runCatching {
            val outFile = File(context.cacheDir, "self_sos_${System.currentTimeMillis()}.m4a")
            val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            rec.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setMaxDuration(10_500)
                setOutputFile(outFile.absolutePath)
                prepare()
                start()
            }
            audioFile = outFile
            mediaRecorder = rec
        }

        while (secondsLeft > 0 && !cancelled && !dispatchTriggered) {
            kotlinx.coroutines.delay(1000L)
            if (!cancelled && !dispatchTriggered) {
                secondsLeft--
            }
        }

        if (!cancelled && !dispatchTriggered) {
            triggerDispatch("AUTO SELF SOS (Unresponsive after 10s)")
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            runCatching {
                mediaRecorder?.stop()
                mediaRecorder?.release()
            }
            runCatching { audioFile?.delete() }
        }
    }

    val bgColor by animateColorAsState(
        targetValue = if (isGreenState) Color(0xFF047857) else Color(0xFFB91C1C),
        animationSpec = tween(durationMillis = 420),
        label = "selfSosBgColor"
    )
    val pulseTransition = rememberInfiniteTransition(label = "countdownPulse")
    val pulseScale by pulseTransition.animateFloat(
        initialValue = 1f,
        targetValue = 1.07f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 700),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseScale"
    )

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = bgColor
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Spacer(Modifier.height(16.dp))

            AnimatedContent(
                targetState = isGreenState,
                transitionSpec = {
                    (fadeIn(tween(300)) + scaleIn(initialScale = 0.92f, animationSpec = tween(300)))
                        .togetherWith(fadeOut(tween(200)))
                },
                label = "selfSosContent"
            ) { dispatched ->
                if (!dispatched) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(24.dp)
                    ) {
                        Text(
                            text = "SELF SOS",
                            style = MaterialTheme.typography.labelLarge,
                            color = Color.White.copy(alpha = 0.85f),
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Are you sure you want Self SOS?",
                            style = MaterialTheme.typography.headlineSmall,
                            color = Color.White,
                            fontWeight = FontWeight.Bold
                        )
                        Box(
                            modifier = Modifier
                                .size(160.dp)
                                .scale(pulseScale)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.18f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "$secondsLeft",
                                style = MaterialTheme.typography.displayLarge,
                                color = Color.White,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                } else {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(18.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(110.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.2f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Rounded.Check,
                                contentDescription = "Help Dispatched",
                                tint = Color.White,
                                modifier = Modifier.size(64.dp)
                            )
                        }
                        Text(
                            text = "Help is arriving soon!",
                            style = MaterialTheme.typography.headlineMedium,
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "Emergency responders and your Trusted Circle have been notified with your live location.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color.White.copy(alpha = 0.9f)
                        )
                        Card(
                            shape = RoundedCornerShape(18.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.16f))
                        ) {
                            Column(
                                modifier = Modifier.fillMaxWidth().padding(18.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "TRACKING ID",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White.copy(alpha = 0.8f)
                                )
                                Text(
                                    text = dispatchedCase?.caseCode ?: "Assigning...",
                                    style = MaterialTheme.typography.headlineSmall,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color.White
                                )
                                if (dispatchedCase != null) {
                                    Text(
                                        text = "${dispatchedCase!!.responderUnit} · ETA ${dispatchedCase!!.etaMinutes} min",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = Color.White.copy(alpha = 0.9f)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (!isGreenState) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Button(
                        onClick = {
                            scope.launch {
                                triggerDispatch("CONFIRMED SELF SOS (Immediate Accept)")
                            }
                        },
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                        shape = RoundedCornerShape(18.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color.White,
                            contentColor = Color(0xFFB91C1C)
                        )
                    ) {
                        Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("ACCEPT & DISPATCH NOW", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.ExtraBold)
                    }
                    OutlinedButton(
                        onClick = {
                            cancelled = true
                            stopAndReleaseRecorder()
                            onCancel()
                        },
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                        shape = RoundedCornerShape(18.dp),
                        border = BorderStroke(1.5.dp, Color.White.copy(alpha = 0.55f)),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White)
                    ) {
                        Text("CANCEL", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    }
                }
            } else {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (dispatchedCase != null) {
                        Button(
                            onClick = { onTrackCase(dispatchedCase!!.id) },
                            modifier = Modifier.fillMaxWidth().height(54.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color.White,
                                contentColor = Color(0xFF047857)
                            )
                        ) {
                            Text("Track Live Case", fontWeight = FontWeight.ExtraBold)
                        }
                    }
                    TextButton(
                        onClick = onReturnHome,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Return to Rakshak Hub", color = Color.White, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
