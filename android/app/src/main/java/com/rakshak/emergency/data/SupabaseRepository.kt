package com.rakshak.emergency.data

import android.content.Context
import com.rakshak.emergency.BuildConfig
import com.rakshak.emergency.model.*
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.Auth
import io.github.jan.supabase.auth.OtpType
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.builtin.Email
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.query.Order
import io.github.jan.supabase.realtime.Realtime
import io.github.jan.supabase.storage.Storage
import io.github.jan.supabase.storage.storage
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.util.UUID
import kotlin.random.Random

@Serializable
private data class ProfileRow(
    val id: String,
    val email: String,
    val phone: String = "",
    @SerialName("full_name") val fullName: String,
    @SerialName("date_of_birth") val dateOfBirth: String? = "",
    val gender: String? = "Prefer not to say",
    val city: String = "",
    val address: String = "",
    val pincode: String? = "",
    @SerialName("blood_group") val bloodGroup: String? = "O+",
    val allergies: String? = "",
    val medications: String? = "",
    @SerialName("medical_conditions") val medicalConditions: String? = "",
    @SerialName("organ_donor") val organDonor: Boolean? = false,
    @SerialName("emergency_notes") val emergencyNotes: String? = "",
    @SerialName("password_hash") val passwordHash: String? = "",
    val role: String = "citizen"
)

@Serializable
private data class ResponderProfileCheckRow(
    val id: String,
    val role: String = "operator"
)

@Serializable
private data class TrustedContactRow(
    val id: String = UUID.randomUUID().toString(),
    @SerialName("user_id") val userId: String,
    val name: String,
    val relation: String = "Guardian",
    val phone: String,
    @SerialName("is_primary") val isPrimary: Boolean = false,
    @SerialName("notify_on_sos") val notifyOnSos: Boolean = true
)

@Serializable
private data class SosCaseRow(
    val id: String = UUID.randomUUID().toString(),
    @SerialName("case_code") val caseCode: String,
    @SerialName("user_id") val userId: String,
    @SerialName("sos_mode") val sosMode: String,
    val category: String,
    val status: String = "dispatched",
    @SerialName("location_address") val locationAddress: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
    @SerialName("accuracy_meters") val accuracyMeters: Double? = 10.0,
    val description: String? = "",
    @SerialName("quick_tags") val quickTags: List<String>? = emptyList(),
    @SerialName("responder_unit") val responderUnit: String,
    @SerialName("dispatch_center") val dispatchCenter: String,
    @SerialName("eta_minutes") val etaMinutes: Int = 4,
    @SerialName("distance_km") val distanceKm: Double = 1.2,
    @SerialName("triage_summary") val triageSummary: String,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("updated_at") val updatedAt: String? = null
)

@Serializable
private data class CaseTimelineRow(
    val id: String = UUID.randomUUID().toString(),
    @SerialName("case_id") val caseId: String,
    @SerialName("step_index") val stepIndex: Int,
    val title: String,
    val subtitle: String,
    val status: String,
    @SerialName("occurred_at") val occurredAt: String? = null
)

@Serializable
private data class CaseMediaRow(
    val id: String = UUID.randomUUID().toString(),
    @SerialName("case_id") val caseId: String,
    @SerialName("user_id") val userId: String,
    @SerialName("media_type") val mediaType: String = "image",
    @SerialName("file_name") val fileName: String,
    @SerialName("mime_type") val mimeType: String = "image/jpeg",
    @SerialName("storage_path") val storagePath: String,
    @SerialName("public_url") val publicUrl: String,
    @SerialName("duration_seconds") val durationSeconds: Int = 0
)

@Serializable
private data class SafeZoneRow(
    val id: String,
    val name: String,
    @SerialName("zone_type") val zoneType: String,
    val address: String,
    val city: String = "",
    val phone: String,
    val latitude: Double,
    val longitude: Double,
    @SerialName("open_24_7") val open247: Boolean = true,
    @SerialName("response_capacity") val responseCapacity: String = "24/7 Emergency"
)

object SupabaseRepository {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    val client: SupabaseClient by lazy {
        createSupabaseClient(
            supabaseUrl = BuildConfig.SUPABASE_URL,
            supabaseKey = BuildConfig.SUPABASE_ANON_KEY
        ) {
            install(Auth) {
                autoLoadFromStorage = true
                alwaysAutoRefresh = true
            }
            install(Postgrest)
            install(Realtime)
            install(Storage)
        }
    }

    private fun pendingPrefs(context: Context) =
        context.applicationContext.getSharedPreferences("rakshak_pending_onboarding", Context.MODE_PRIVATE)

    private fun savePendingOnboarding(context: Context, pending: PendingOnboardingProfile) {
        pendingPrefs(context).edit().putString("pending", json.encodeToString(pending)).apply()
    }

    private fun loadPendingOnboarding(context: Context): PendingOnboardingProfile? {
        val raw = pendingPrefs(context).getString("pending", null) ?: return null
        return runCatching { json.decodeFromString<PendingOnboardingProfile>(raw) }.getOrNull()
    }

    private fun clearPendingOnboarding(context: Context) {
        pendingPrefs(context).edit().remove("pending").apply()
    }

    private suspend fun assertCitizenOnlyAccount(userId: String, appMetadata: JsonObject?) {
        val responderRoles = setOf("operator", "supervisor", "admin", "responder")
        val appRole = appMetadata?.get("role")?.jsonPrimitive?.contentOrNull?.lowercase().orEmpty()
        if (appRole in responderRoles) {
            runCatching { client.auth.signOut() }
            throw IllegalStateException(
                "Responder/Admin accounts cannot sign in to the Citizen App. Please use the Responder Console."
            )
        }
        val responderMatches = runCatching {
            client.from("responder_profiles").select {
                filter { eq("id", userId) }
            }.decodeList<ResponderProfileCheckRow>()
        }.getOrDefault(emptyList())
        if (responderMatches.isNotEmpty()) {
            runCatching { client.auth.signOut() }
            throw IllegalStateException(
                "Responder/Admin accounts cannot sign in to the Citizen App. Please use the Responder Console."
            )
        }
    }

    suspend fun restoreSessionProfile(context: Context): UserProfile? {
        return runCatching {
            client.auth.awaitInitialization()
            val session = client.auth.currentSessionOrNull() ?: return null
            val user = session.user ?: return null
            assertCitizenOnlyAccount(user.id, user.appMetadata)
            ensureProfileExists(context, user.id, user.email.orEmpty())
        }.getOrNull()
    }

    suspend fun signInWithEmail(
        context: Context,
        email: String,
        password: String
    ): Result<UserProfile> {
        return runCatching {
            val cleanEmail = email.trim()
            client.auth.signInWith(Email) {
                this.email = cleanEmail
                this.password = password
            }
            val user = client.auth.currentUserOrNull()
                ?: error("Sign in succeeded but user session is unavailable.")
            assertCitizenOnlyAccount(user.id, user.appMetadata)
            ensureProfileExists(context, user.id, user.email ?: cleanEmail)
        }.recoverCatching { err ->
            throw IllegalStateException(friendlyAuthError(err))
        }
    }

    suspend fun signUpWithEmail(
        context: Context,
        input: RegistrationInput
    ): Result<SignUpOutcome> {
        return runCatching {
            val cleanEmail = input.email.trim()
            val pending = PendingOnboardingProfile(
                fullName = input.fullName.trim(),
                email = cleanEmail,
                phone = input.phone.trim(),
                dateOfBirth = input.dateOfBirth.trim(),
                gender = input.gender.trim(),
                city = input.city.trim(),
                address = input.address.trim(),
                pincode = input.pincode.trim(),
                bloodGroup = input.bloodGroup.ifBlank { "O+" },
                allergies = input.allergies.trim(),
                medications = input.medications.trim(),
                medicalConditions = input.medicalConditions.trim(),
                organDonor = input.organDonor,
                emergencyNotes = input.emergencyNotes.trim(),
                emergencyContactName = input.emergencyContactName.trim(),
                emergencyContactRelation = input.emergencyContactRelation.trim().ifBlank { "Family" },
                emergencyContactPhone = input.emergencyContactPhone.trim()
            )
            savePendingOnboarding(context, pending)

            client.auth.signUpWith(Email) {
                this.email = cleanEmail
                this.password = input.password
                this.data = buildJsonObject {
                    put("full_name", pending.fullName)
                    put("phone", pending.phone)
                }
            }

            val session = client.auth.currentSessionOrNull()
            if (session?.user != null) {
                assertCitizenOnlyAccount(session.user!!.id, session.user!!.appMetadata)
                val profile = flushOnboardingToDatabase(context, session.user!!.id, cleanEmail, pending)
                SignUpOutcome.Authenticated(profile)
            } else {
                SignUpOutcome.NeedsEmailVerification(cleanEmail)
            }
        }.recoverCatching { err ->
            throw IllegalStateException(friendlyAuthError(err))
        }
    }

    suspend fun verifySignUpOtp(
        context: Context,
        email: String,
        otpCode: String
    ): Result<UserProfile> {
        return runCatching {
            val cleanEmail = email.trim()
            client.auth.verifyEmailOtp(
                type = OtpType.Email.SIGNUP,
                email = cleanEmail,
                token = otpCode.trim()
            )
            val user = client.auth.currentUserOrNull()
                ?: error("OTP verified, please sign in with your password.")
            assertCitizenOnlyAccount(user.id, user.appMetadata)
            ensureProfileExists(context, user.id, user.email ?: cleanEmail)
        }.recoverCatching { err ->
            throw IllegalStateException(friendlyAuthError(err))
        }
    }

    suspend fun resendSignUpOtp(email: String): Result<Unit> {
        return runCatching {
            client.auth.resendEmail(OtpType.Email.SIGNUP, email.trim())
        }.recoverCatching { err ->
            throw IllegalStateException(friendlyAuthError(err))
        }
    }

    suspend fun sendPasswordReset(email: String): Result<Unit> {
        return runCatching {
            client.auth.resetPasswordForEmail(email.trim())
        }.recoverCatching { err ->
            throw IllegalStateException(friendlyAuthError(err))
        }
    }

    suspend fun signOut() {
        runCatching { client.auth.signOut() }
    }

    suspend fun changePassword(newPassword: String) {
        if (newPassword.length < 6) {
            throw IllegalArgumentException("Password must be at least 6 characters.")
        }
        client.auth.updateUser {
            password = newPassword
        }
    }

    suspend fun deleteAccount(userId: String) {
        client.from("profiles").delete {
            filter { eq("id", userId) }
        }
        runCatching { client.auth.signOut() }
    }

    private suspend fun ensureProfileExists(
        context: Context,
        userId: String,
        email: String
    ): UserProfile {
        val pending = loadPendingOnboarding(context)
        if (pending != null && pending.email.equals(email, ignoreCase = true)) {
            return flushOnboardingToDatabase(context, userId, email, pending)
        }

        val existing = fetchProfile(userId)
        if (existing != null) return existing

        val metadata = client.auth.currentUserOrNull()?.userMetadata
        val metaName = metadata?.get("full_name")?.jsonPrimitive?.contentOrNull.orEmpty()
            .ifBlank { email.substringBefore("@").ifBlank { "Citizen Responder" } }
        val metaPhone = metadata?.get("phone")?.jsonPrimitive?.contentOrNull.orEmpty()
            .ifBlank { "pending-$userId".take(20) }

        val row = ProfileRow(
            id = userId,
            email = email.ifBlank { "$userId@rakshak.local" },
            phone = metaPhone,
            fullName = metaName
        )
        client.from("profiles").upsert(row)
        return row.toDomain()
    }

    private suspend fun flushOnboardingToDatabase(
        context: Context,
        userId: String,
        email: String,
        pending: PendingOnboardingProfile
    ): UserProfile {
        val profileRow = ProfileRow(
            id = userId,
            email = email.ifBlank { pending.email },
            phone = pending.phone,
            fullName = pending.fullName,
            dateOfBirth = pending.dateOfBirth,
            gender = pending.gender,
            city = pending.city,
            address = pending.address,
            pincode = pending.pincode,
            bloodGroup = pending.bloodGroup,
            allergies = pending.allergies,
            medications = pending.medications,
            medicalConditions = pending.medicalConditions,
            organDonor = pending.organDonor,
            emergencyNotes = pending.emergencyNotes
        )
        client.from("profiles").upsert(profileRow)

        val existingContacts = fetchContacts(userId)
        if (existingContacts.isEmpty() && pending.emergencyContactName.isNotBlank()) {
            val contactRow = TrustedContactRow(
                id = UUID.randomUUID().toString(),
                userId = userId,
                name = pending.emergencyContactName,
                relation = pending.emergencyContactRelation,
                phone = pending.emergencyContactPhone,
                isPrimary = true
            )
            client.from("trusted_contacts").insert(contactRow)
        }

        clearPendingOnboarding(context)
        return fetchProfile(userId) ?: profileRow.toDomain()
    }

    suspend fun fetchProfile(userId: String): UserProfile? {
        val rows = client.from("profiles")
            .select {
                filter { eq("id", userId) }
                limit(1)
            }
            .decodeList<ProfileRow>()
        return rows.firstOrNull()?.toDomain()
    }

    suspend fun updateProfile(profile: UserProfile): UserProfile {
        val row = ProfileRow(
            id = profile.id,
            email = profile.email,
            phone = profile.phone,
            fullName = profile.fullName,
            dateOfBirth = profile.dateOfBirth,
            gender = profile.gender,
            city = profile.city,
            address = profile.address,
            pincode = profile.pincode,
            bloodGroup = profile.bloodGroup,
            allergies = profile.allergies,
            medications = profile.medications,
            medicalConditions = profile.medicalConditions,
            organDonor = profile.organDonor,
            emergencyNotes = profile.emergencyNotes
        )
        client.from("profiles").update(row) {
            filter { eq("id", profile.id) }
        }
        return fetchProfile(profile.id) ?: profile
    }

    suspend fun fetchContacts(userId: String): List<TrustedContact> {
        return client.from("trusted_contacts")
            .select {
                filter { eq("user_id", userId) }
                order("is_primary", Order.DESCENDING)
                order("created_at", Order.ASCENDING)
            }
            .decodeList<TrustedContactRow>()
            .map {
                TrustedContact(
                    id = it.id,
                    userId = it.userId,
                    name = it.name,
                    relation = it.relation,
                    phone = it.phone,
                    isPrimary = it.isPrimary
                )
            }
    }

    suspend fun addContact(
        userId: String,
        name: String,
        relation: String,
        phone: String
    ): List<TrustedContact> {
        val existing = fetchContacts(userId)
        val row = TrustedContactRow(
            id = UUID.randomUUID().toString(),
            userId = userId,
            name = name.trim(),
            relation = relation.trim().ifBlank { "Guardian" },
            phone = phone.trim(),
            isPrimary = existing.isEmpty()
        )
        client.from("trusted_contacts").insert(row)
        return fetchContacts(userId)
    }

    suspend fun deleteContact(userId: String, contactId: String): List<TrustedContact> {
        client.from("trusted_contacts").delete {
            filter {
                eq("id", contactId)
                eq("user_id", userId)
            }
        }
        return fetchContacts(userId)
    }

    suspend fun fetchCases(userId: String): List<SosCase> {
        val caseRows = client.from("sos_cases")
            .select {
                filter { eq("user_id", userId) }
                order("created_at", Order.DESCENDING)
            }
            .decodeList<SosCaseRow>()

        if (caseRows.isEmpty()) return emptyList()

        return caseRows.map { row ->
            val timelineRows = runCatching {
                client.from("case_timeline_events")
                    .select {
                        filter { eq("case_id", row.id) }
                        order("step_index", Order.ASCENDING)
                    }
                    .decodeList<CaseTimelineRow>()
            }.getOrDefault(emptyList())

            val mediaRows = runCatching {
                client.from("case_media")
                    .select {
                        filter { eq("case_id", row.id) }
                        order("created_at", Order.ASCENDING)
                    }
                    .decodeList<CaseMediaRow>()
            }.getOrDefault(emptyList())

            SosCase(
                id = row.id,
                caseCode = row.caseCode,
                userId = row.userId,
                sosMode = EmergencyMode.fromWire(row.sosMode),
                category = EmergencyCategory.fromWire(row.category),
                status = CaseStatus.fromWire(row.status),
                locationAddress = row.locationAddress,
                latitude = row.latitude,
                longitude = row.longitude,
                accuracyMeters = (row.accuracyMeters ?: 10.0).toInt(),
                description = row.description.orEmpty(),
                quickTags = row.quickTags.orEmpty(),
                responderUnit = row.responderUnit,
                dispatchCenter = row.dispatchCenter,
                etaMinutes = row.etaMinutes,
                distanceKm = row.distanceKm,
                triageSummary = row.triageSummary,
                createdAtIso = row.createdAt.orEmpty(),
                updatedAtIso = row.updatedAt.orEmpty(),
                timeline = timelineRows.map { t ->
                    TimelineStep(
                        stepIndex = t.stepIndex,
                        title = t.title,
                        subtitle = t.subtitle,
                        state = TimelineStepState.fromWire(t.status),
                        occurredAtIso = t.occurredAt
                    )
                },
                mediaUrls = mediaRows.map { it.publicUrl }
            )
        }
    }

    suspend fun createAndDispatchSosCase(
        userId: String,
        mode: EmergencyMode,
        category: EmergencyCategory,
        locationAddress: String,
        latitude: Double?,
        longitude: Double?,
        accuracyMeters: Int,
        description: String,
        quickTags: List<String>,
        photoByteList: List<ByteArray>,
        audioAttachment: Pair<ByteArray, Int>? = null
    ): SosCase {
        val caseId = UUID.randomUUID().toString()
        val caseCode = generateCaseCode()
        val responderUnit = "${category.responderUnitPrefix}${Random.nextInt(1, 9)}"
        val triage = buildTriageSummary(mode, category, locationAddress, quickTags, description)
        val timeline = buildInitialTimeline(mode, category, responderUnit, category.dispatchCenter)
        val eta = Random.nextInt(3, 7)
        val distanceKm = Random.nextInt(8, 26) / 10.0

        val caseRow = SosCaseRow(
            id = caseId,
            caseCode = caseCode,
            userId = userId,
            sosMode = mode.wireValue,
            category = category.wireValue,
            status = CaseStatus.DISPATCHED.wireValue,
            locationAddress = locationAddress.ifBlank { "Current GPS Location" },
            latitude = latitude,
            longitude = longitude,
            accuracyMeters = accuracyMeters.toDouble(),
            description = description.trim(),
            quickTags = quickTags,
            responderUnit = responderUnit,
            dispatchCenter = category.dispatchCenter,
            etaMinutes = eta,
            distanceKm = distanceKm,
            triageSummary = triage
        )
        client.from("sos_cases").insert(caseRow)

        val timelineRows = timeline.map { step ->
            CaseTimelineRow(
                id = UUID.randomUUID().toString(),
                caseId = caseId,
                stepIndex = step.stepIndex,
                title = step.title,
                subtitle = step.subtitle,
                status = step.state.wireValue,
                occurredAt = step.occurredAtIso
            )
        }
        client.from("case_timeline_events").insert(timelineRows)

        val uploadedUrls = mutableListOf<String>()
        for (bytes in photoByteList) {
            runCatching {
                uploadCasePhoto(userId, caseId, bytes)
            }.onSuccess { url ->
                uploadedUrls.add(url)
            }
        }
        if (audioAttachment != null) {
            runCatching {
                uploadCaseAudio(userId, caseId, audioAttachment.first, audioAttachment.second)
            }.onSuccess { url ->
                uploadedUrls.add(url)
            }
        }

        return fetchCases(userId).firstOrNull { it.id == caseId } ?: SosCase(
            id = caseId,
            caseCode = caseCode,
            userId = userId,
            sosMode = mode,
            category = category,
            status = CaseStatus.DISPATCHED,
            locationAddress = caseRow.locationAddress,
            latitude = latitude,
            longitude = longitude,
            accuracyMeters = accuracyMeters,
            description = caseRow.description.orEmpty(),
            quickTags = quickTags,
            responderUnit = responderUnit,
            dispatchCenter = category.dispatchCenter,
            etaMinutes = eta,
            distanceKm = distanceKm,
            triageSummary = triage,
            createdAtIso = nowIsoUtc(),
            updatedAtIso = nowIsoUtc(),
            timeline = timeline,
            mediaUrls = uploadedUrls
        )
    }

    suspend fun advanceCaseStage(userId: String, caseId: String): List<SosCase> {
        val current = fetchCases(userId).firstOrNull { it.id == caseId } ?: return fetchCases(userId)
        val advanced = advanceSosCase(current)

        client.from("sos_cases").update(
            {
                set("status", advanced.status.wireValue)
                set("eta_minutes", advanced.etaMinutes)
                set("distance_km", advanced.distanceKm)
                set("updated_at", advanced.updatedAtIso)
            }
        ) {
            filter {
                eq("id", caseId)
                eq("user_id", userId)
            }
        }

        for (step in advanced.timeline) {
            client.from("case_timeline_events").update(
                {
                    set("status", step.state.wireValue)
                    if (step.occurredAtIso != null) set("occurred_at", step.occurredAtIso)
                }
            ) {
                filter {
                    eq("case_id", caseId)
                    eq("step_index", step.stepIndex)
                }
            }
        }

        return fetchCases(userId)
    }

    suspend fun attachPhotoToCase(userId: String, caseId: String, photoBytes: ByteArray): List<SosCase> {
        uploadCasePhoto(userId, caseId, photoBytes)
        return fetchCases(userId)
    }

    private suspend fun uploadCaseAudio(
        userId: String,
        caseId: String,
        bytes: ByteArray,
        durationSeconds: Int
    ): String {
        val fileName = "$caseId-${UUID.randomUUID()}.m4a"
        val storagePath = "$userId/$fileName"
        val bucket = client.storage.from("sos-media")
        bucket.upload(storagePath, bytes)
        val publicUrl = bucket.publicUrl(storagePath)

        client.from("case_media").insert(
            CaseMediaRow(
                id = UUID.randomUUID().toString(),
                caseId = caseId,
                userId = userId,
                mediaType = "audio",
                fileName = fileName,
                mimeType = "audio/mp4",
                storagePath = storagePath,
                publicUrl = publicUrl,
                durationSeconds = durationSeconds
            )
        )
        return publicUrl
    }

    private suspend fun uploadCasePhoto(userId: String, caseId: String, bytes: ByteArray): String {
        val fileName = "$caseId-${UUID.randomUUID()}.jpg"
        val storagePath = "$userId/$fileName"
        val bucket = client.storage.from("sos-media")
        bucket.upload(storagePath, bytes)
        val publicUrl = bucket.publicUrl(storagePath)

        client.from("case_media").insert(
            CaseMediaRow(
                id = UUID.randomUUID().toString(),
                caseId = caseId,
                userId = userId,
                mediaType = "image",
                fileName = fileName,
                mimeType = "image/jpeg",
                storagePath = storagePath,
                publicUrl = publicUrl
            )
        )
        return publicUrl
    }

    suspend fun fetchSafeZones(): List<SafeZone> {
        return client.from("safe_zones")
            .select { order("name", Order.ASCENDING) }
            .decodeList<SafeZoneRow>()
            .map {
                SafeZone(
                    id = it.id,
                    name = it.name,
                    zoneType = it.zoneType,
                    address = it.address,
                    city = it.city,
                    phone = it.phone,
                    latitude = it.latitude,
                    longitude = it.longitude,
                    open247 = it.open247,
                    responseCapacity = it.responseCapacity
                )
            }
    }

    private fun ProfileRow.toDomain() = UserProfile(
        id = id,
        email = email,
        phone = phone,
        fullName = fullName,
        dateOfBirth = dateOfBirth.orEmpty(),
        gender = gender.orEmpty().ifBlank { "Prefer not to say" },
        city = city,
        address = address,
        pincode = pincode.orEmpty(),
        bloodGroup = bloodGroup.orEmpty().ifBlank { "O+" },
        allergies = allergies.orEmpty(),
        medications = medications.orEmpty(),
        medicalConditions = medicalConditions.orEmpty(),
        organDonor = organDonor ?: false,
        emergencyNotes = emergencyNotes.orEmpty()
    )

    private fun friendlyAuthError(err: Throwable): String {
        val raw = err.message.orEmpty()
        return when {
            raw.contains("Invalid login credentials", ignoreCase = true) ->
                "Invalid email or password. Please check and try again."
            raw.contains("Email not confirmed", ignoreCase = true) ->
                "Email not verified yet. Please verify using the OTP sent to your email."
            raw.contains("User already registered", ignoreCase = true) ->
                "An account with this email already exists. Please sign in."
            raw.contains("Password should be at least", ignoreCase = true) ->
                "Password must be at least 6 characters."
            raw.contains("Token has expired or is invalid", ignoreCase = true) ->
                "Verification code is invalid or expired. Request a new code."
            raw.contains("Role conflict", ignoreCase = true) ||
                raw.contains("Role violation", ignoreCase = true) ->
                "Responder/Admin accounts cannot sign in or register on the Citizen App."
            raw.contains("rate limit", ignoreCase = true) ||
                raw.contains("over_email_send_rate_limit", ignoreCase = true) ->
                "Supabase email limit reached (default mailer allows 2 emails/hour). Wait a few minutes, or turn off 'Confirm email' / add custom SMTP in Supabase Auth Settings."
            raw.isBlank() -> "Authentication request failed. Check your connection."
            else -> raw.lines().firstOrNull()?.take(180) ?: raw
        }
    }
}
