package com.rakshak.emergency

import android.Manifest
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.rakshak.emergency.data.SupabaseRepository
import com.rakshak.emergency.device.DeviceServices
import com.rakshak.emergency.model.*
import com.rakshak.emergency.ui.*
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val systemDark = isSystemInDarkTheme()
            var isDark by remember { mutableStateOf(systemDark) }
            RakshakAstryxTheme(darkTheme = isDark) {
                Surface(color = MaterialTheme.colorScheme.background) {
                    RakshakAndroidRoot(
                        isDark = isDark,
                        onToggleTheme = { isDark = !isDark }
                    )
                }
            }
        }
    }
}

fun requiredRakshakPermissions(): Array<String> {
    val list = mutableListOf(
        Manifest.permission.ACCESS_FINE_LOCATION,
        Manifest.permission.ACCESS_COARSE_LOCATION,
        Manifest.permission.CAMERA,
        Manifest.permission.RECORD_AUDIO,
        Manifest.permission.READ_CONTACTS,
        Manifest.permission.READ_CALL_LOG,
        Manifest.permission.SEND_SMS,
        Manifest.permission.READ_SMS,
        Manifest.permission.CALL_PHONE,
        Manifest.permission.BODY_SENSORS
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        list.add(Manifest.permission.ACTIVITY_RECOGNITION)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        list.add(Manifest.permission.READ_MEDIA_IMAGES)
        list.add(Manifest.permission.READ_MEDIA_VIDEO)
        list.add(Manifest.permission.POST_NOTIFICATIONS)
    }
    return list.toTypedArray()
}

@Composable
fun RakshakAstryxTheme(darkTheme: Boolean, content: @Composable () -> Unit) {
    val colors = if (darkTheme) {
        darkColorScheme(
            primary = Color(0xFF60A5FA),
            onPrimary = Color(0xFF0B0E14),
            secondary = Color(0xFFFB7185),
            tertiary = Color(0xFF34D399),
            background = Color(0xFF0B0E14),
            surface = Color(0xFF131924)
        )
    } else {
        lightColorScheme(
            primary = Color(0xFF0047A9),
            onPrimary = Color.White,
            secondary = Color(0xFFB6152E),
            tertiary = Color(0xFF005934),
            background = Color(0xFFF6F8FC),
            surface = Color.White
        )
    }
    MaterialTheme(colorScheme = colors, content = content)
}

@Composable
fun RakshakAndroidRoot(isDark: Boolean, onToggleTheme: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val navController = rememberNavController()

    val permissionsArray = remember { requiredRakshakPermissions() }
    var grantedCount by remember {
        mutableIntStateOf(DeviceServices.countGrantedManifestPermissions(context, permissionsArray))
    }

    var initializingSession by remember { mutableStateOf(true) }
    var currentUser by remember { mutableStateOf<UserProfile?>(null) }
    var cases by remember { mutableStateOf<List<SosCase>>(emptyList()) }
    var contacts by remember { mutableStateOf<List<TrustedContact>>(emptyList()) }
    var safeZones by remember { mutableStateOf<List<SafeZone>>(emptyList()) }
    var liveLocation by remember { mutableStateOf<LiveLocationFix?>(null) }
    var gForce by remember { mutableFloatStateOf(1.0f) }
    var fallAlert by remember { mutableStateOf(false) }

    suspend fun loadAuthenticatedData(profile: UserProfile) {
        currentUser = profile
        contacts = runCatching { SupabaseRepository.fetchContacts(profile.id) }.getOrDefault(emptyList())
        cases = runCatching { SupabaseRepository.fetchCases(profile.id) }.getOrDefault(emptyList())
        safeZones = runCatching { SupabaseRepository.fetchSafeZones() }.getOrDefault(emptyList())
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        grantedCount = results.values.count { it }
        scope.launch {
            liveLocation = DeviceServices.fetchLiveLocation(context)
        }
    }

    LaunchedEffect(Unit) {
        if (grantedCount < permissionsArray.size) {
            permissionLauncher.launch(permissionsArray)
        }
        val restored = SupabaseRepository.restoreSessionProfile(context)
        if (restored != null) {
            loadAuthenticatedData(restored)
        }
        initializingSession = false
        liveLocation = DeviceServices.fetchLiveLocation(context)
    }

    DisposableEffect(context) {
        val unregister = DeviceServices.registerGForceListener(context) { g, alert ->
            gForce = g
            fallAlert = alert
        }
        onDispose { unregister() }
    }

    if (initializingSession) {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            CircularProgressIndicator()
            Text("Connecting to Supabase Auth...", fontWeight = FontWeight.Medium)
        }
        return
    }

    val initialDestination = remember { if (currentUser != null) "home" else "login" }

    NavHost(navController = navController, startDestination = initialDestination) {
        composable("login") {
            LoginScreen(
                isDark = isDark,
                onToggleTheme = onToggleTheme,
                onLogin = { email, password ->
                    val res = SupabaseRepository.signInWithEmail(context, email, password)
                    res.map { profile ->
                        loadAuthenticatedData(profile)
                        navController.navigate("home") {
                            popUpTo("login") { inclusive = true }
                        }
                    }
                },
                onSendPasswordReset = { email ->
                    SupabaseRepository.sendPasswordReset(email)
                },
                onNeedsVerification = { email ->
                    navController.navigate("verify/${Uri.encode(email)}")
                },
                onGoToRegister = {
                    navController.navigate("register")
                }
            )
        }

        composable("register") {
            RegistrationScreen(
                isDark = isDark,
                onToggleTheme = onToggleTheme,
                grantedPermissionsCount = grantedCount,
                totalPermissionsCount = permissionsArray.size,
                onRequestPermissions = { permissionLauncher.launch(permissionsArray) },
                onDetectGps = {
                    val fix = DeviceServices.fetchLiveLocation(context)
                    liveLocation = fix
                    fix
                },
                onBackToLogin = { navController.popBackStack() },
                onRegister = { input ->
                    val res = SupabaseRepository.signUpWithEmail(context, input)
                    res.onSuccess { outcome ->
                        when (outcome) {
                            is SignUpOutcome.Authenticated -> {
                                loadAuthenticatedData(outcome.profile)
                                navController.navigate("home") {
                                    popUpTo("login") { inclusive = true }
                                }
                            }
                            is SignUpOutcome.NeedsEmailVerification -> {
                                navController.navigate("verify/${Uri.encode(outcome.email)}")
                            }
                        }
                    }
                    res
                }
            )
        }

        composable(
            route = "verify/{email}",
            arguments = listOf(navArgument("email") { type = NavType.StringType })
        ) { backStack ->
            val email = Uri.decode(backStack.arguments?.getString("email").orEmpty())
            VerifyEmailScreen(
                email = email,
                isDark = isDark,
                onToggleTheme = onToggleTheme,
                onVerifyOtp = { e, otp ->
                    val res = SupabaseRepository.verifySignUpOtp(context, e, otp)
                    res.map { profile ->
                        loadAuthenticatedData(profile)
                        navController.navigate("home") {
                            popUpTo("login") { inclusive = true }
                        }
                    }
                },
                onResendOtp = { e -> SupabaseRepository.resendSignUpOtp(e) },
                onBackToLogin = {
                    navController.popBackStack("login", inclusive = false)
                }
            )
        }

        composable("home") {
            val activeUser = currentUser
            if (activeUser == null) {
                LaunchedEffect(Unit) {
                    navController.navigate("login") {
                        popUpTo("home") { inclusive = true }
                    }
                }
            } else {
                HomeHubScreen(
                    userProfile = activeUser,
                    supabaseStats = SupabaseStats(
                        userId = activeUser.id,
                        contactsCount = contacts.size,
                        casesCount = cases.size,
                        safeZonesCount = safeZones.size,
                        projectUrl = BuildConfig.SUPABASE_URL
                    ),
                    isDark = isDark,
                    onToggleTheme = onToggleTheme,
                    grantedPermissionsCount = grantedCount,
                    totalPermissionsCount = permissionsArray.size,
                    onRequestPermissions = { permissionLauncher.launch(permissionsArray) },
                    liveLocation = liveLocation,
                    onRefreshLocation = {
                        scope.launch {
                            liveLocation = DeviceServices.fetchLiveLocation(context)
                        }
                    },
                    gForce = gForce,
                    fallAlert = fallAlert,
                    cases = cases,
                    contacts = contacts,
                    safeZones = safeZones,
                    onStartSos = { mode ->
                        if (mode == EmergencyMode.SELF) {
                            navController.navigate("self_sos")
                        } else {
                            navController.navigate("category/${mode.wireValue}")
                        }
                    },
                    onOpenCase = { caseId ->
                        navController.navigate("tracking/$caseId")
                    },
                    onAddContact = { name, relation, phone ->
                        contacts = SupabaseRepository.addContact(activeUser.id, name, relation, phone)
                    },
                    onDeleteContact = { contactId ->
                        contacts = SupabaseRepository.deleteContact(activeUser.id, contactId)
                    },
                    onSaveMedicalProfile = { updatedProfile ->
                        currentUser = SupabaseRepository.updateProfile(updatedProfile)
                    },
                    onRefreshCloud = {
                        scope.launch {
                            SupabaseRepository.fetchProfile(activeUser.id)?.let { loadAuthenticatedData(it) }
                        }
                    },
                    onSignOut = {
                        scope.launch {
                            SupabaseRepository.signOut()
                            currentUser = null
                            cases = emptyList()
                            contacts = emptyList()
                            navController.navigate("login") {
                                popUpTo("home") { inclusive = true }
                            }
                        }
                    }
                )
            }
        }

        composable("self_sos") {
            val activeUser = currentUser
            if (activeUser == null) {
                LaunchedEffect(Unit) { navController.navigate("login") }
            } else {
                SelfSosCountdownScreen(
                    userProfile = activeUser,
                    contacts = contacts,
                    initialLocation = liveLocation,
                    onCancel = { navController.popBackStack() },
                    onAutoDispatch = { loc, audio, criticalDescription ->
                        val created = SupabaseRepository.createAndDispatchSosCase(
                            userId = activeUser.id,
                            mode = EmergencyMode.SELF,
                            category = EmergencyCategory.HUMAN,
                            locationAddress = loc.addressLabel,
                            latitude = loc.latitude,
                            longitude = loc.longitude,
                            accuracyMeters = loc.accuracyMeters,
                            description = criticalDescription,
                            quickTags = listOf("Self SOS", "Auto-Dispatched", "Unresponsive 10s"),
                            photoByteList = emptyList(),
                            audioAttachment = audio
                        )
                        cases = SupabaseRepository.fetchCases(activeUser.id)
                        created
                    },
                    onTrackCase = { caseId ->
                        navController.navigate("tracking/$caseId") {
                            popUpTo("home") { inclusive = false }
                        }
                    },
                    onReturnHome = {
                        navController.popBackStack("home", inclusive = false)
                    }
                )
            }
        }

        composable(
            route = "category/{mode}",
            arguments = listOf(navArgument("mode") { type = NavType.StringType })
        ) { backStack ->
            val mode = EmergencyMode.fromWire(backStack.arguments?.getString("mode") ?: "self")
            CategorySelectionScreen(
                mode = mode,
                liveLocation = liveLocation,
                isDark = isDark,
                onToggleTheme = onToggleTheme,
                onBack = { navController.popBackStack() },
                onSelectCategory = { category ->
                    navController.navigate("report/${mode.wireValue}/${category.wireValue}")
                }
            )
        }

        composable(
            route = "report/{mode}/{category}",
            arguments = listOf(
                navArgument("mode") { type = NavType.StringType },
                navArgument("category") { type = NavType.StringType }
            )
        ) { backStack ->
            val activeUser = currentUser
            val mode = EmergencyMode.fromWire(backStack.arguments?.getString("mode") ?: "self")
            val category = EmergencyCategory.fromWire(backStack.arguments?.getString("category") ?: "human")
            if (activeUser == null) {
                LaunchedEffect(Unit) { navController.navigate("login") }
            } else {
                ReportEmergencyScreen(
                    mode = mode,
                    category = category,
                    liveLocation = liveLocation,
                    onRefreshLocation = {
                        val fix = DeviceServices.fetchLiveLocation(context)
                        liveLocation = fix
                        fix
                    },
                    isDark = isDark,
                    onToggleTheme = onToggleTheme,
                    onBack = { navController.popBackStack() },
                    onDispatchSos = { addr, lat, lon, acc, desc, tags, photoBytes, audioAttachment ->
                        val created = SupabaseRepository.createAndDispatchSosCase(
                            userId = activeUser.id,
                            mode = mode,
                            category = category,
                            locationAddress = addr,
                            latitude = lat,
                            longitude = lon,
                            accuracyMeters = acc,
                            description = desc,
                            quickTags = tags,
                            photoByteList = photoBytes,
                            audioAttachment = audioAttachment
                        )
                        cases = SupabaseRepository.fetchCases(activeUser.id)
                        navController.navigate("submitted/${created.id}") {
                            popUpTo("home") { inclusive = false }
                        }
                    }
                )
            }
        }

        composable(
            route = "submitted/{caseId}",
            arguments = listOf(navArgument("caseId") { type = NavType.StringType })
        ) { backStack ->
            val caseId = backStack.arguments?.getString("caseId").orEmpty()
            val sosCase = cases.firstOrNull { it.id == caseId }
            if (sosCase == null) {
                LaunchedEffect(Unit) { navController.popBackStack("home", inclusive = false) }
            } else {
                SosSubmittedScreen(
                    sosCase = sosCase,
                    contacts = contacts,
                    isDark = isDark,
                    onToggleTheme = onToggleTheme,
                    onTrackCase = {
                        navController.navigate("tracking/$caseId") {
                            popUpTo("home") { inclusive = false }
                        }
                    },
                    onReturnHome = {
                        navController.popBackStack("home", inclusive = false)
                    }
                )
            }
        }

        composable(
            route = "tracking/{caseId}",
            arguments = listOf(navArgument("caseId") { type = NavType.StringType })
        ) { backStack ->
            val activeUser = currentUser
            val caseId = backStack.arguments?.getString("caseId").orEmpty()
            val sosCase = cases.firstOrNull { it.id == caseId }
            if (sosCase == null || activeUser == null) {
                LaunchedEffect(Unit) { navController.popBackStack("home", inclusive = false) }
            } else {
                CaseTrackingScreen(
                    sosCase = sosCase,
                    isDark = isDark,
                    onToggleTheme = onToggleTheme,
                    onBackHome = {
                        navController.popBackStack("home", inclusive = false)
                    },
                    onAdvanceStage = {
                        cases = SupabaseRepository.advanceCaseStage(activeUser.id, caseId)
                    },
                    onAttachPhoto = { bytes ->
                        cases = SupabaseRepository.attachPhotoToCase(activeUser.id, caseId, bytes)
                    }
                )
            }
        }
    }
}
