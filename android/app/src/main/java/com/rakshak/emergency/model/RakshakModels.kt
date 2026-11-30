package com.rakshak.emergency.model

import android.graphics.Bitmap
import kotlinx.serialization.Serializable
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

@Serializable
enum class EmergencyMode(val wireValue: String, val label: String) {
    SELF("self", "Self SOS"),
    THIRD_PERSON("third_person", "Third-Person Witness");

    companion object {
        fun fromWire(value: String): EmergencyMode =
            entries.firstOrNull { it.wireValue == value } ?: SELF
    }
}

@Serializable
enum class EmergencyCategory(
    val wireValue: String,
    val title: String,
    val subtitle: String,
    val responderTitle: String,
    val responderUnitPrefix: String,
    val dispatchCenter: String,
    val quickTags: List<String>
) {
    HUMAN(
        wireValue = "human",
        title = "Human Emergency",
        subtitle = "Medical, assault, or personal danger",
        responderTitle = "Ambulance Dispatched",
        responderUnitPrefix = "Rapid Medical Unit #A",
        dispatchCenter = "Central Dispatch Desk #4",
        quickTags = listOf("Unconscious", "Heavy Bleeding", "Severe Pain", "Breathing Trouble")
    ),
    ANIMAL(
        wireValue = "animal",
        title = "Animal & Bird Emergency",
        subtitle = "Injured wildlife, stray, or distress",
        responderTitle = "Rescue Van Dispatched",
        responderUnitPrefix = "Wildlife Rescue Unit #W",
        dispatchCenter = "Regional Animal Rescue Hub",
        quickTags = listOf("Road Injury", "Trapped Bird", "Severe Bleeding", "Dehydrated / Weak")
    ),
    FIRE(
        wireValue = "fire",
        title = "Fire & Rescue",
        subtitle = "Fire, building hazard, or trapped rescue",
        responderTitle = "Fire Tender Dispatched",
        responderUnitPrefix = "Fire & Hydraulic Unit #F",
        dispatchCenter = "Fire & Rescue Command #2",
        quickTags = listOf("Active Flames", "Heavy Smoke", "People Trapped", "Gas / Electrical Leak")
    );

    companion object {
        fun fromWire(value: String): EmergencyCategory =
            entries.firstOrNull { it.wireValue == value } ?: HUMAN
    }
}

@Serializable
enum class CaseStatus(val wireValue: String, val label: String) {
    REPORTED("reported", "Reported"),
    VERIFIED("verified", "Verified"),
    DISPATCHED("dispatched", "Dispatched"),
    ON_SCENE("on_scene", "On Scene"),
    RESOLVED("resolved", "Resolved"),
    CANCELLED("cancelled", "Cancelled");

    companion object {
        fun fromWire(value: String): CaseStatus =
            entries.firstOrNull { it.wireValue == value } ?: DISPATCHED
    }
}

@Serializable
enum class TimelineStepState(val wireValue: String) {
    COMPLETED("completed"),
    ACTIVE("active"),
    PENDING("pending");

    companion object {
        fun fromWire(value: String): TimelineStepState =
            entries.firstOrNull { it.wireValue == value } ?: PENDING
    }
}

@Serializable
data class TimelineStep(
    val stepIndex: Int,
    val title: String,
    val subtitle: String,
    val state: TimelineStepState,
    val occurredAtIso: String? = null
)

@Serializable
data class SosCase(
    val id: String,
    val caseCode: String,
    val userId: String,
    val sosMode: EmergencyMode,
    val category: EmergencyCategory,
    val status: CaseStatus,
    val locationAddress: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracyMeters: Int = 10,
    val description: String = "",
    val quickTags: List<String> = emptyList(),
    val responderUnit: String,
    val dispatchCenter: String,
    val etaMinutes: Int = 4,
    val distanceKm: Double = 1.2,
    val triageSummary: String,
    val createdAtIso: String = "",
    val updatedAtIso: String = "",
    val timeline: List<TimelineStep> = emptyList(),
    val mediaUrls: List<String> = emptyList()
)

@Serializable
data class TrustedContact(
    val id: String,
    val userId: String = "",
    val name: String,
    val relation: String,
    val phone: String,
    val isPrimary: Boolean = false
)

@Serializable
data class UserProfile(
    val id: String,
    val email: String,
    val phone: String = "",
    val fullName: String,
    val dateOfBirth: String = "",
    val gender: String = "Prefer not to say",
    val city: String = "",
    val address: String = "",
    val pincode: String = "",
    val bloodGroup: String = "O+",
    val allergies: String = "",
    val medications: String = "",
    val medicalConditions: String = "",
    val organDonor: Boolean = false,
    val emergencyNotes: String = ""
)

@Serializable
data class PendingOnboardingProfile(
    val fullName: String,
    val email: String,
    val phone: String,
    val dateOfBirth: String,
    val gender: String,
    val city: String,
    val address: String,
    val pincode: String,
    val bloodGroup: String,
    val allergies: String,
    val medications: String,
    val medicalConditions: String,
    val organDonor: Boolean,
    val emergencyNotes: String,
    val emergencyContactName: String,
    val emergencyContactRelation: String,
    val emergencyContactPhone: String
)

data class RegistrationInput(
    val fullName: String,
    val email: String,
    val phone: String,
    val password: String,
    val dateOfBirth: String,
    val gender: String,
    val city: String,
    val address: String,
    val pincode: String,
    val bloodGroup: String,
    val allergies: String,
    val medications: String,
    val medicalConditions: String,
    val organDonor: Boolean,
    val emergencyNotes: String,
    val emergencyContactName: String,
    val emergencyContactRelation: String,
    val emergencyContactPhone: String
)

sealed interface SignUpOutcome {
    data class Authenticated(val profile: UserProfile) : SignUpOutcome
    data class NeedsEmailVerification(val email: String) : SignUpOutcome
}

data class SupabaseStats(
    val userId: String,
    val contactsCount: Int,
    val casesCount: Int,
    val safeZonesCount: Int,
    val projectUrl: String
)

@Serializable
data class SafeZone(
    val id: String,
    val name: String,
    val zoneType: String,
    val address: String,
    val city: String = "",
    val phone: String,
    val latitude: Double,
    val longitude: Double,
    val open247: Boolean = true,
    val responseCapacity: String
)

data class ResponderNotification(
    val id: String,
    val caseId: String,
    val caseCode: String,
    val title: String,
    val message: String,
    val timestampIso: String?
)

data class LiveLocationFix(
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Int,
    val addressLabel: String,
    val isRealGps: Boolean
)

fun generateCaseCode(): String = "#RK-${Random.nextInt(10000, 99999)}"

fun nowIsoUtc(offsetMillis: Long = 0L): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    fmt.timeZone = TimeZone.getTimeZone("UTC")
    return fmt.format(Date(System.currentTimeMillis() + offsetMillis))
}

fun formatIsoTimeShort(iso: String?): String {
    if (iso.isNullOrBlank()) return "Pending"
    val outFmt = SimpleDateFormat("hh:mm a", Locale.getDefault())
    val patterns = listOf(
        "yyyy-MM-dd'T'HH:mm:ss.SSSSSSXXX",
        "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
        "yyyy-MM-dd'T'HH:mm:ssXXX",
        "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
        "yyyy-MM-dd'T'HH:mm:ss'Z'"
    )
    for (p in patterns) {
        runCatching {
            val inFmt = SimpleDateFormat(p, Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
            val parsed = inFmt.parse(iso)
            if (parsed != null) return outFmt.format(parsed)
        }
    }
    return iso.take(16)
}

fun buildTriageSummary(
    mode: EmergencyMode,
    category: EmergencyCategory,
    locationAddress: String,
    quickTags: List<String>,
    description: String
): String {
    val modeLabel = if (mode == EmergencyMode.SELF) {
        "Self SOS priority distress"
    } else {
        "Third-person witness report"
    }
    val tagsClause = if (quickTags.isNotEmpty()) {
        " Indicators: ${quickTags.joinToString(", ")}."
    } else ""
    val descClean = description.trim()
    val detailClause = if (descClean.isNotEmpty()) {
        " Caller notes: \"${descClean.take(140)}\"."
    } else ""
    return "$modeLabel (${category.title}) logged at $locationAddress.$tagsClause$detailClause Nearest dispatch team notified with live coordinates."
}

fun buildInitialTimeline(
    mode: EmergencyMode,
    category: EmergencyCategory,
    responderUnit: String,
    dispatchCenter: String
): List<TimelineStep> {
    val t1 = nowIsoUtc(0L)
    val t2 = nowIsoUtc(4_000L)
    val t3 = nowIsoUtc(8_000L)
    val onSceneSub = when (category) {
        EmergencyCategory.HUMAN -> "Paramedics & trauma kit deploy"
        EmergencyCategory.FIRE -> "Fire crew & containment deploy"
        EmergencyCategory.ANIMAL -> "Wildlife paramedics deploy"
    }
    val resolvedSub = when (category) {
        EmergencyCategory.HUMAN -> "Hospital handoff & medical report"
        EmergencyCategory.FIRE -> "Hazard cleared & safety audit"
        EmergencyCategory.ANIMAL -> "Animal stabilized & shelter transfer"
    }
    return listOf(
        TimelineStep(
            stepIndex = 1,
            title = "Incident Reported",
            subtitle = if (mode == EmergencyMode.SELF) "Direct Self SOS Trigger" else "Third-Person Witness Dispatch",
            state = TimelineStepState.COMPLETED,
            occurredAtIso = t1
        ),
        TimelineStep(
            stepIndex = 2,
            title = "Verified by Dispatch",
            subtitle = dispatchCenter,
            state = TimelineStepState.COMPLETED,
            occurredAtIso = t2
        ),
        TimelineStep(
            stepIndex = 3,
            title = "Responder En Route",
            subtitle = responderUnit,
            state = TimelineStepState.ACTIVE,
            occurredAtIso = t3
        ),
        TimelineStep(
            stepIndex = 4,
            title = "On Scene Arrival",
            subtitle = onSceneSub,
            state = TimelineStepState.PENDING
        ),
        TimelineStep(
            stepIndex = 5,
            title = "Case Resolved",
            subtitle = resolvedSub,
            state = TimelineStepState.PENDING
        )
    )
}

fun advanceSosCase(sosCase: SosCase): SosCase {
    val nowIso = nowIsoUtc()
    val (nextStatus, activeIdx, eta, dist) = when (sosCase.status) {
        CaseStatus.REPORTED -> Quad(CaseStatus.VERIFIED, 2, 5, 1.6)
        CaseStatus.VERIFIED -> Quad(CaseStatus.DISPATCHED, 3, 4, 1.2)
        CaseStatus.DISPATCHED -> Quad(CaseStatus.ON_SCENE, 4, 0, 0.0)
        CaseStatus.ON_SCENE -> Quad(CaseStatus.RESOLVED, 5, 0, 0.0)
        else -> Quad(sosCase.status, 5, 0, 0.0)
    }

    val updatedTimeline = sosCase.timeline.map { step ->
        when {
            nextStatus == CaseStatus.RESOLVED -> step.copy(
                state = TimelineStepState.COMPLETED,
                occurredAtIso = step.occurredAtIso ?: nowIso
            )
            step.stepIndex < activeIdx -> step.copy(
                state = TimelineStepState.COMPLETED,
                occurredAtIso = step.occurredAtIso ?: nowIso
            )
            step.stepIndex == activeIdx -> step.copy(
                state = TimelineStepState.ACTIVE,
                occurredAtIso = step.occurredAtIso ?: nowIso
            )
            else -> step.copy(state = TimelineStepState.PENDING)
        }
    }

    return sosCase.copy(
        status = nextStatus,
        etaMinutes = eta,
        distanceKm = dist,
        updatedAtIso = nowIso,
        timeline = updatedTimeline
    )
}

private data class Quad(
    val status: CaseStatus,
    val activeIdx: Int,
    val eta: Int,
    val dist: Double
)

fun haversineKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
    val r = 6371.0
    val dLat = Math.toRadians(lat2 - lat1)
    val dLon = Math.toRadians(lon2 - lon1)
    val a = sin(dLat / 2) * sin(dLat / 2) +
        cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
        sin(dLon / 2) * sin(dLon / 2)
    val c = 2 * atan2(sqrt(a), sqrt(1 - a))
    return ((r * c) * 10.0).roundToInt() / 10.0
}

fun bitmapToJpegBytes(bitmap: Bitmap): ByteArray {
    val stream = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.JPEG, 80, stream)
    return stream.toByteArray()
}
