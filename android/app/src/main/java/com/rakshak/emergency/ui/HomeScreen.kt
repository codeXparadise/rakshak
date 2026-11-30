package com.rakshak.emergency.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.rakshak.emergency.R
import com.rakshak.emergency.data.SupabaseRepository
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.rakshak.emergency.device.DeviceServices
import com.rakshak.emergency.model.*
import kotlinx.coroutines.launch

enum class HomeTab(val label: String) {
    SOS("SOS"),
    CASES("Cases"),
    CIRCLE("Circle"),
    ZONES("Zones"),
    MED_ID("Med ID")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeHubScreen(
    userProfile: UserProfile,
    supabaseStats: SupabaseStats,
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    grantedPermissionsCount: Int,
    totalPermissionsCount: Int,
    onRequestPermissions: () -> Unit,
    liveLocation: LiveLocationFix?,
    onRefreshLocation: () -> Unit,
    gForce: Float,
    fallAlert: Boolean,
    cases: List<SosCase>,
    contacts: List<TrustedContact>,
    safeZones: List<SafeZone>,
    onStartSos: (EmergencyMode) -> Unit,
    onOpenCase: (String) -> Unit,
    onAddContact: suspend (name: String, relation: String, phone: String) -> Unit,
    onDeleteContact: suspend (String) -> Unit,
    onSaveMedicalProfile: suspend (UserProfile) -> Unit,
    onRefreshCloud: () -> Unit,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var selectedTab by remember { mutableStateOf(HomeTab.SOS) }
    var showAddContactDialog by remember { mutableStateOf(false) }
    var showAccountDialog by remember { mutableStateOf(false) }
    var showNotificationsDialog by remember { mutableStateOf(false) }
    var readNotifIds by remember { mutableStateOf(setOf<String>()) }
    var livePopupNotif by remember { mutableStateOf<ResponderNotification?>(null) }
    var seenNotifIds by remember { mutableStateOf<Set<String>?>(null) }

    val responderNotifications = remember(cases) {
        cases.flatMap { c ->
            c.timeline
                .filter { it.state != TimelineStepState.PENDING }
                .map { step ->
                    ResponderNotification(
                        id = "${c.id}-${step.stepIndex}-${step.state.name}",
                        caseId = c.id,
                        caseCode = c.caseCode,
                        title = "${c.caseCode} · ${step.title}",
                        message = step.subtitle,
                        timestampIso = step.occurredAtIso ?: c.updatedAtIso
                    )
                }
        }.reversed()
    }

    val unreadCount = remember(responderNotifications, readNotifIds) {
        responderNotifications.count { it.id !in readNotifIds }
    }

    LaunchedEffect(responderNotifications) {
        val currentIds = responderNotifications.map { it.id }.toSet()
        val prev = seenNotifIds
        if (prev == null) {
            seenNotifIds = currentIds
        } else {
            val newest = responderNotifications.firstOrNull { it.id !in prev && it.id !in readNotifIds }
            seenNotifIds = currentIds
            if (newest != null) {
                livePopupNotif = newest
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                kotlinx.coroutines.delay(4500L)
                if (livePopupNotif?.id == newest.id) {
                    livePopupNotif = null
                }
            }
        }
    }

    val firstName = userProfile.fullName.trim().split(Regex("\\s+")).firstOrNull().orEmpty()
        .ifBlank { "Citizen" }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Image(
                            painter = painterResource(R.drawable.rakshak_logo),
                            contentDescription = "Rakshak Logo",
                            modifier = Modifier.size(30.dp).clip(RoundedCornerShape(8.dp))
                        )
                        Column {
                            Text(
                                text = "Rakshak",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                text = "Hi, $firstName · Supabase Live",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.tertiary
                            )
                        }
                    }
                },
                actions = {
                    FilledTonalButton(
                        onClick = {
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            DeviceServices.dialPhone(context, "112")
                        },
                        colors = ButtonDefaults.filledTonalButtonColors(
                            containerColor = MaterialTheme.colorScheme.secondary.copy(alpha = 0.14f),
                            contentColor = MaterialTheme.colorScheme.secondary
                        ),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Rounded.Phone, contentDescription = "Call 112", modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("112", fontWeight = FontWeight.Bold)
                    }
                    IconButton(onClick = {
                        onRefreshCloud()
                        showNotificationsDialog = true
                    }) {
                        BadgedBox(
                            badge = {
                                if (unreadCount > 0) {
                                    Badge { Text("${unreadCount.coerceAtMost(99)}") }
                                }
                            }
                        ) {
                            Icon(Icons.Rounded.Notifications, contentDescription = "Responder Notifications")
                        }
                    }
                    IconButton(onClick = { showAccountDialog = true }) {
                        Icon(Icons.Rounded.AccountCircle, contentDescription = "Account & Supabase")
                    }
                    IconButton(onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onToggleTheme()
                    }) {
                        Icon(
                            imageVector = if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Toggle theme"
                        )
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                HomeTab.entries.forEach { tab ->
                    val icon = when (tab) {
                        HomeTab.SOS -> Icons.Rounded.Warning
                        HomeTab.CASES -> Icons.Rounded.ListAlt
                        HomeTab.CIRCLE -> Icons.Rounded.Groups
                        HomeTab.ZONES -> Icons.Rounded.LocalHospital
                        HomeTab.MED_ID -> Icons.Rounded.MedicalServices
                    }
                    NavigationBarItem(
                        selected = selectedTab == tab,
                        onClick = {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            selectedTab = tab
                        },
                        icon = { Icon(icon, contentDescription = tab.label) },
                        label = { Text(tab.label, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            AnimatedContent(
                targetState = selectedTab,
                transitionSpec = {
                    fadeIn(tween(220)) togetherWith fadeOut(tween(180))
                },
                label = "homeTabTransition"
            ) { targetTab ->
                when (targetTab) {
                    HomeTab.SOS -> SosHomeTab(
                        grantedPermissionsCount = grantedPermissionsCount,
                        totalPermissionsCount = totalPermissionsCount,
                        onRequestPermissions = onRequestPermissions,
                        liveLocation = liveLocation,
                        onRefreshLocation = onRefreshLocation,
                        gForce = gForce,
                        fallAlert = fallAlert,
                        cases = cases,
                        contacts = contacts,
                        onStartSos = onStartSos,
                        onOpenCase = onOpenCase
                    )
                    HomeTab.CASES -> CasesTab(
                        cases = cases,
                        onOpenCase = onOpenCase
                    )
                    HomeTab.CIRCLE -> TrustedCircleTab(
                        contacts = contacts,
                        liveLocation = liveLocation,
                        onShowAddDialog = { showAddContactDialog = true },
                        onDeleteContact = { id -> scope.launch { onDeleteContact(id) } }
                    )
                    HomeTab.ZONES -> SafeZonesTab(safeZones = safeZones, liveLocation = liveLocation)
                    HomeTab.MED_ID -> MedIdTab(
                        profile = userProfile,
                        onSave = onSaveMedicalProfile
                    )
                }
            }

            AnimatedVisibility(
                visible = livePopupNotif != null,
                enter = slideInVertically(initialOffsetY = { -it }) + fadeIn(tween(250)),
                exit = slideOutVertically(targetOffsetY = { -it }) + fadeOut(tween(200)),
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            ) {
                livePopupNotif?.let { popup ->
                    Card(
                        onClick = {
                            readNotifIds = readNotifIds + popup.id
                            livePopupNotif = null
                            onOpenCase(popup.caseId)
                        },
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFF141923)),
                        elevation = CardDefaults.cardElevation(defaultElevation = 8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(Color(0xFFB6152E)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Rounded.NotificationsActive, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(popup.title, color = Color.White, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(popup.message, color = Color(0xFFCBD5E1), style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                            IconButton(onClick = { livePopupNotif = null }) {
                                Icon(Icons.Rounded.Close, contentDescription = "Dismiss", tint = Color(0xFF94A3B8))
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddContactDialog) {
        AddTrustedContactDialog(
            onDismiss = { showAddContactDialog = false },
            onConfirm = { name, relation, phone ->
                scope.launch {
                    onAddContact(name, relation, phone)
                    showAddContactDialog = false
                }
            }
        )
    }

    AnimatedVisibility(
        visible = showAccountDialog,
        enter = slideInHorizontally(initialOffsetX = { it }, animationSpec = tween(280)) + fadeIn(tween(220)),
        exit = slideOutHorizontally(targetOffsetX = { it }, animationSpec = tween(240)) + fadeOut(tween(180))
    ) {
        AccountSettingsScreen(
            profile = userProfile,
            grantedPermissionsCount = grantedPermissionsCount,
            totalPermissionsCount = totalPermissionsCount,
            onRequestPermissions = onRequestPermissions,
            onSaveProfile = onSaveMedicalProfile,
            onDismiss = { showAccountDialog = false },
            onSignOut = {
                showAccountDialog = false
                onSignOut()
            }
        )
    }

    if (showNotificationsDialog) {
        AlertDialog(
            onDismissRequest = { showNotificationsDialog = false },
            title = {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Alerts & Updates", fontWeight = FontWeight.Bold)
                    if (unreadCount > 0) {
                        TextButton(onClick = {
                            readNotifIds = responderNotifications.map { it.id }.toSet()
                        }) {
                            Text("Mark all read", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            },
            text = {
                if (responderNotifications.isEmpty()) {
                    Text(
                        "No responder updates yet. Dispatch an SOS to receive live responder notifications.",
                        style = MaterialTheme.typography.bodySmall
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.heightIn(max = 320.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(responderNotifications, key = { it.id }) { notif ->
                            val isRead = notif.id in readNotifIds
                            Card(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        readNotifIds = readNotifIds + notif.id
                                        showNotificationsDialog = false
                                        onOpenCase(notif.caseId)
                                    },
                                shape = RoundedCornerShape(12.dp),
                                colors = CardDefaults.cardColors(
                                    containerColor = if (!isRead)
                                        MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                                    else
                                        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)
                                )
                            ) {
                                Row(
                                    modifier = Modifier.padding(10.dp),
                                    verticalAlignment = Alignment.Top,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    if (!isRead) {
                                        Box(
                                            modifier = Modifier
                                                .padding(top = 5.dp)
                                                .size(8.dp)
                                                .clip(CircleShape)
                                                .background(MaterialTheme.colorScheme.secondary)
                                        )
                                    }
                                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(notif.title, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge)
                                        Text(notif.message, style = MaterialTheme.typography.bodySmall)
                                        Text(
                                            formatIsoTimeShort(notif.timestampIso),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showNotificationsDialog = false }) { Text("Close") }
            }
        )
    }
}

private enum class AccountPage {
    MENU,
    PROFILE,
    ACCOUNT,
    PERMISSIONS
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AccountSettingsScreen(
    profile: UserProfile,
    grantedPermissionsCount: Int,
    totalPermissionsCount: Int,
    onRequestPermissions: () -> Unit,
    onSaveProfile: suspend (UserProfile) -> Unit,
    onDismiss: () -> Unit,
    onSignOut: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var page by remember { mutableStateOf(AccountPage.MENU) }

    val parts = remember(profile.fullName) { profile.fullName.trim().split(Regex("\\s+")) }
    var firstName by remember(profile.fullName) { mutableStateOf(parts.firstOrNull().orEmpty()) }
    var lastName by remember(profile.fullName) { mutableStateOf(parts.drop(1).joinToString(" ")) }
    var dob by remember(profile.dateOfBirth) { mutableStateOf(profile.dateOfBirth) }
    var gender by remember(profile.gender) { mutableStateOf(profile.gender) }
    var city by remember(profile.city) { mutableStateOf(profile.city) }
    var pincode by remember(profile.pincode) { mutableStateOf(profile.pincode) }
    var address by remember(profile.address) { mutableStateOf(profile.address) }

    var email by remember(profile.email) { mutableStateOf(profile.email) }
    var phone by remember(profile.phone) { mutableStateOf(profile.phone) }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }

    var saving by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var feedback by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

    val initials = remember(profile.fullName) {
        profile.fullName.trim().split(Regex("\\s+")).take(2)
            .mapNotNull { it.firstOrNull()?.uppercaseChar() }
            .joinToString("")
            .ifBlank { "R" }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = {
                        feedback = null
                        if (page == AccountPage.MENU) onDismiss() else page = AccountPage.MENU
                    }) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Text(
                        text = when (page) {
                            AccountPage.MENU -> "Profile & Settings"
                            AccountPage.PROFILE -> "Personal Information"
                            AccountPage.ACCOUNT -> "Account & Security"
                            AccountPage.PERMISSIONS -> "Device Permissions"
                        },
                        fontWeight = FontWeight.Bold
                    )
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            AnimatedVisibility(visible = feedback != null) {
                feedback?.let { (isOk, msg) ->
                    Surface(
                        color = if (isOk) Color(0xFF047857).copy(alpha = 0.14f) else MaterialTheme.colorScheme.secondary.copy(alpha = 0.14f),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 6.dp)
                    ) {
                        Text(
                            text = msg,
                            color = if (isOk) Color(0xFF047857) else MaterialTheme.colorScheme.secondary,
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }
            }

            AnimatedContent(
                targetState = page,
                transitionSpec = {
                    val forward = targetState != AccountPage.MENU
                    (slideInHorizontally(tween(240)) { if (forward) it / 3 else -it / 3 } + fadeIn(tween(220)))
                        .togetherWith(slideOutHorizontally(tween(200)) { if (forward) -it / 3 else it / 3 } + fadeOut(tween(180)))
                },
                label = "nativeAccountPage"
            ) { currentPage ->
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    when (currentPage) {
                        AccountPage.MENU -> {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(24.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().padding(22.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(76.dp)
                                                .clip(CircleShape)
                                                .background(MaterialTheme.colorScheme.primary),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                text = initials,
                                                style = MaterialTheme.typography.headlineMedium,
                                                color = Color.White,
                                                fontWeight = FontWeight.ExtraBold
                                            )
                                        }
                                        Text(
                                            text = profile.fullName,
                                            style = MaterialTheme.typography.titleLarge,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                        Text(
                                            text = "${profile.email} · ${profile.phone}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        FilledTonalButton(
                                            onClick = { page = AccountPage.PROFILE },
                                            shape = RoundedCornerShape(12.dp)
                                        ) {
                                            Icon(Icons.Rounded.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Edit Profile", fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }

                            item {
                                Text(
                                    text = "ACCOUNT SETTINGS",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 4.dp)
                                )
                            }

                            item {
                                Surface(
                                    shape = RoundedCornerShape(20.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    tonalElevation = 1.dp,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column {
                                        NativeSettingsRow(
                                            icon = Icons.Rounded.Person,
                                            iconTint = MaterialTheme.colorScheme.primary,
                                            title = "Personal Information",
                                            subtitle = "Name, DOB, gender & home address",
                                            onClick = { page = AccountPage.PROFILE }
                                        )
                                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                                        NativeSettingsRow(
                                            icon = Icons.Rounded.Security,
                                            iconTint = MaterialTheme.colorScheme.tertiary,
                                            title = "Account & Security",
                                            subtitle = "Email, phone number & password",
                                            onClick = { page = AccountPage.ACCOUNT }
                                        )
                                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                                        NativeSettingsRow(
                                            icon = Icons.Rounded.VerifiedUser,
                                            iconTint = Color(0xFF047857),
                                            title = "Device Permissions",
                                            subtitle = "$grantedPermissionsCount of $totalPermissionsCount active for SOS",
                                            onClick = { page = AccountPage.PERMISSIONS }
                                        )
                                    }
                                }
                            }

                            item {
                                Text(
                                    text = "SESSION",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 4.dp)
                                )
                            }

                            item {
                                Surface(
                                    shape = RoundedCornerShape(20.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    tonalElevation = 1.dp,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column {
                                        NativeSettingsRow(
                                            icon = Icons.AutoMirrored.Rounded.Logout,
                                            iconTint = MaterialTheme.colorScheme.primary,
                                            title = "Sign Out",
                                            subtitle = "Log out of RAKSHAK on this device",
                                            onClick = onSignOut
                                        )
                                        HorizontalDivider(modifier = Modifier.padding(horizontal = 16.dp))
                                        NativeSettingsRow(
                                            icon = Icons.Rounded.DeleteForever,
                                            iconTint = MaterialTheme.colorScheme.secondary,
                                            title = "Delete Account",
                                            subtitle = "Permanently remove profile & SOS data",
                                            titleColor = MaterialTheme.colorScheme.secondary,
                                            onClick = { showDeleteConfirm = true }
                                        )
                                    }
                                }
                            }
                        }

                        AccountPage.PROFILE -> {
                            item {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(
                                        value = firstName,
                                        onValueChange = { firstName = it },
                                        label = { Text("First Name") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(14.dp)
                                    )
                                    OutlinedTextField(
                                        value = lastName,
                                        onValueChange = { lastName = it },
                                        label = { Text("Last Name") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(14.dp)
                                    )
                                }
                            }
                            item {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(
                                        value = dob,
                                        onValueChange = { dob = it },
                                        label = { Text("DOB (YYYY-MM-DD)") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(14.dp)
                                    )
                                    OutlinedTextField(
                                        value = gender,
                                        onValueChange = { gender = it },
                                        label = { Text("Gender") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(14.dp)
                                    )
                                }
                            }
                            item {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(
                                        value = city,
                                        onValueChange = { city = it },
                                        label = { Text("City / Zone") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(14.dp)
                                    )
                                    OutlinedTextField(
                                        value = pincode,
                                        onValueChange = { pincode = it },
                                        label = { Text("Pincode") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(14.dp)
                                    )
                                }
                            }
                            item {
                                OutlinedTextField(
                                    value = address,
                                    onValueChange = { address = it },
                                    label = { Text("Home Address (Profile)") },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(14.dp)
                                )
                            }
                            item {
                                Button(
                                    onClick = {
                                        val combined = "$firstName $lastName".trim()
                                        if (combined.length < 2) {
                                            feedback = false to "Please enter your first name."
                                            return@Button
                                        }
                                        saving = true
                                        scope.launch {
                                            runCatching {
                                                onSaveProfile(
                                                    profile.copy(
                                                        fullName = combined,
                                                        dateOfBirth = dob.trim(),
                                                        gender = gender.trim(),
                                                        city = city.trim(),
                                                        pincode = pincode.trim(),
                                                        address = address.trim()
                                                    )
                                                )
                                            }.onSuccess {
                                                feedback = true to "Profile updated."
                                            }.onFailure {
                                                feedback = false to (it.message ?: "Failed to update profile.")
                                            }
                                            saving = false
                                        }
                                    },
                                    enabled = !saving,
                                    modifier = Modifier.fillMaxWidth().height(52.dp),
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    Text(if (saving) "Saving..." else "Save Changes", fontWeight = FontWeight.Bold)
                                }
                            }
                        }

                        AccountPage.ACCOUNT -> {
                            item {
                                Text("Contact Details", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                            }
                            item {
                                OutlinedTextField(
                                    value = email,
                                    onValueChange = { email = it },
                                    label = { Text("Email Address") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(14.dp)
                                )
                            }
                            item {
                                OutlinedTextField(
                                    value = phone,
                                    onValueChange = { phone = it },
                                    label = { Text("Phone Number") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(14.dp)
                                )
                            }
                            item {
                                Button(
                                    onClick = {
                                        saving = true
                                        scope.launch {
                                            runCatching {
                                                onSaveProfile(
                                                    profile.copy(
                                                        email = email.trim().lowercase(),
                                                        phone = phone.trim()
                                                    )
                                                )
                                            }.onSuccess {
                                                feedback = true to "Contact details updated."
                                            }.onFailure {
                                                feedback = false to (it.message ?: "Unable to update contact details.")
                                            }
                                            saving = false
                                        }
                                    },
                                    enabled = !saving,
                                    modifier = Modifier.fillMaxWidth().height(50.dp),
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    Text("Update Contact Info", fontWeight = FontWeight.Bold)
                                }
                            }
                            item { HorizontalDivider(modifier = Modifier.padding(vertical = 6.dp)) }
                            item {
                                Text("Change Password", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleSmall)
                            }
                            item {
                                OutlinedTextField(
                                    value = newPassword,
                                    onValueChange = { newPassword = it },
                                    label = { Text("New Password") },
                                    visualTransformation = PasswordVisualTransformation(),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(14.dp)
                                )
                            }
                            item {
                                OutlinedTextField(
                                    value = confirmPassword,
                                    onValueChange = { confirmPassword = it },
                                    label = { Text("Confirm New Password") },
                                    visualTransformation = PasswordVisualTransformation(),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(14.dp)
                                )
                            }
                            item {
                                OutlinedButton(
                                    onClick = {
                                        if (newPassword.length < 6) {
                                            feedback = false to "Password must be at least 6 characters."
                                            return@OutlinedButton
                                        }
                                        if (newPassword != confirmPassword) {
                                            feedback = false to "Passwords do not match."
                                            return@OutlinedButton
                                        }
                                        saving = true
                                        scope.launch {
                                            runCatching {
                                                SupabaseRepository.changePassword(newPassword)
                                            }.onSuccess {
                                                newPassword = ""
                                                confirmPassword = ""
                                                feedback = true to "Password updated successfully."
                                            }.onFailure {
                                                feedback = false to (it.message ?: "Failed to update password.")
                                            }
                                            saving = false
                                        }
                                    },
                                    enabled = !saving,
                                    modifier = Modifier.fillMaxWidth().height(50.dp),
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    Text("Update Password", fontWeight = FontWeight.Bold)
                                }
                            }
                        }

                        AccountPage.PERMISSIONS -> {
                            item {
                                Card(
                                    shape = RoundedCornerShape(20.dp),
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                                ) {
                                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                        Text("Android Device Permissions", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            "$grantedPermissionsCount of $totalPermissionsCount permissions active for background GPS, microphone voice SOS, camera evidence, and silent Trusted Circle SMS.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Button(
                                            onClick = onRequestPermissions,
                                            modifier = Modifier.fillMaxWidth().height(50.dp),
                                            shape = RoundedCornerShape(14.dp)
                                        ) {
                                            Text("Review / Grant Permissions", fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete Account Permanently?", fontWeight = FontWeight.Bold) },
            text = {
                Text("This permanently deletes your profile, Trusted Circle contacts, and SOS case history. This action cannot be undone.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        saving = true
                        scope.launch {
                            runCatching { SupabaseRepository.deleteAccount(profile.id) }
                                .onSuccess {
                                    showDeleteConfirm = false
                                    onSignOut()
                                }
                                .onFailure {
                                    showDeleteConfirm = false
                                    feedback = false to (it.message ?: "Failed to delete account.")
                                    saving = false
                                }
                        }
                    },
                    enabled = !saving,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF991B1B))
                ) {
                    Text(if (saving) "Deleting..." else "Delete Permanently", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun NativeSettingsRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    iconTint: Color,
    title: String,
    subtitle: String,
    titleColor: Color = MaterialTheme.colorScheme.onSurface,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(iconTint.copy(alpha = 0.12f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(20.dp))
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = titleColor)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Icon(
            Icons.AutoMirrored.Rounded.KeyboardArrowRight,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@Composable
private fun SosHomeTab(
    grantedPermissionsCount: Int,
    totalPermissionsCount: Int,
    onRequestPermissions: () -> Unit,
    liveLocation: LiveLocationFix?,
    onRefreshLocation: () -> Unit,
    gForce: Float,
    fallAlert: Boolean,
    cases: List<SosCase>,
    contacts: List<TrustedContact>,
    onStartSos: (EmergencyMode) -> Unit,
    onOpenCase: (String) -> Unit
) {
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val activeCase = cases.firstOrNull {
        it.status != CaseStatus.RESOLVED && it.status != CaseStatus.CANCELLED
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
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
                            Icon(
                                Icons.Rounded.CheckCircle,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.tertiary,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Monitoring · $grantedPermissionsCount/$totalPermissionsCount permissions",
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.tertiary,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        if (grantedPermissionsCount < totalPermissionsCount) {
                            TextButton(
                                onClick = onRequestPermissions,
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                            ) {
                                Text("Grant")
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                Icons.Rounded.LocationOn,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = liveLocation?.addressLabel ?: "Acquiring GPS...",
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        IconButton(
                            onClick = onRefreshLocation,
                            modifier = Modifier.size(28.dp)
                        ) {
                            Icon(
                                Icons.Rounded.MyLocation,
                                contentDescription = "Refresh GPS",
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            Icons.Rounded.Sensors,
                            contentDescription = null,
                            tint = if (fallAlert) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = if (fallAlert) {
                                "Impact Alert! G-Force: ${"%.2f".format(gForce)}g"
                            } else {
                                "Fall Sensor Active · ${"%.2f".format(gForce)}g"
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = if (fallAlert) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        if (activeCase != null) {
            item {
                ElevatedCard(
                    onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onOpenCase(activeCase.id)
                    },
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.elevatedCardColors(
                        containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f)
                    )
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "ACTIVE CASE · ${activeCase.caseCode}",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                text = "${activeCase.category.title} · ${activeCase.status.label}",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "${activeCase.responderUnit} · ETA ${activeCase.etaMinutes} min",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Icon(
                            Icons.AutoMirrored.Rounded.ArrowForward,
                            contentDescription = "Track Case",
                            tint = MaterialTheme.colorScheme.primary
                        )
                    }
                }
            }
        }

        item {
            ElevatedCard(
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    onStartSos(EmergencyMode.SELF)
                },
                shape = RoundedCornerShape(24.dp),
                modifier = Modifier.fillMaxWidth().height(172.dp),
                colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.fillMaxSize().padding(22.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "URGENT 112",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.secondary,
                            fontWeight = FontWeight.Bold
                        )
                        Icon(Icons.Rounded.Warning, contentDescription = null, tint = MaterialTheme.colorScheme.secondary)
                    }
                    Column {
                        Text(
                            text = "Self SOS",
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = MaterialTheme.colorScheme.secondary
                        )
                        Text(
                            text = "I need immediate emergency help · Tap to select type",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        item {
            ElevatedCard(
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    onStartSos(EmergencyMode.THIRD_PERSON)
                },
                shape = RoundedCornerShape(24.dp),
                modifier = Modifier.fillMaxWidth().height(172.dp),
                colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.fillMaxSize().padding(22.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "WITNESS DISPATCH",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.Bold
                        )
                        Icon(Icons.Rounded.Visibility, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    }
                    Column {
                        Text(
                            text = "Third-Person SOS",
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Text(
                            text = "Reporting for someone else nearby · Tap to proceed",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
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
                        val phones = contacts.map { it.phone }
                        val locText = liveLocation?.let {
                            "Location: ${it.addressLabel} (${it.latitude}, ${it.longitude})"
                        } ?: "Location unavailable"
                        DeviceServices.composeEmergencySms(
                            context,
                            phones,
                            "RAKSHAK SOS ALERT! I need immediate help. $locText"
                        )
                    },
                    modifier = Modifier.weight(1f).height(48.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Icon(Icons.Rounded.Sms, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("SMS Circle")
                }
            }
        }

        if (cases.isNotEmpty()) {
            item {
                Text(
                    text = "Recent SOS Cases",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(top = 6.dp)
                )
            }
            items(cases, key = { it.id }) { itemCase ->
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenCase(itemCase.id) },
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${itemCase.caseCode} · ${itemCase.category.title}",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "${itemCase.locationAddress} · ${formatIsoTimeShort(itemCase.createdAtIso)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        AssistChip(
                            onClick = { onOpenCase(itemCase.id) },
                            label = { Text(itemCase.status.label) }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CasesTab(
    cases: List<SosCase>,
    onOpenCase: (String) -> Unit
) {
    var searchQuery by remember { mutableStateOf("") }
    var statusFilter by remember { mutableStateOf("All") }

    val filtered = remember(searchQuery, statusFilter, cases) {
        val q = searchQuery.trim()
        cases.filter { c ->
            val isResolved = c.status == CaseStatus.RESOLVED || c.status == CaseStatus.CANCELLED
            val matchesFilter = when (statusFilter) {
                "Active" -> !isResolved
                "Resolved" -> isResolved
                else -> true
            }
            val matchesSearch = q.isEmpty() ||
                c.caseCode.contains(q, ignoreCase = true) ||
                c.locationAddress.contains(q, ignoreCase = true) ||
                c.category.wireValue.contains(q, ignoreCase = true) ||
                c.status.label.contains(q, ignoreCase = true) ||
                c.responderUnit.contains(q, ignoreCase = true)
            matchesFilter && matchesSearch
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "My SOS Cases",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold
                )
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search Case ID, Incident Address, Responder...") },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                    trailingIcon = {
                        if (searchQuery.isNotEmpty()) {
                            IconButton(onClick = { searchQuery = "" }) {
                                Icon(Icons.Rounded.Close, contentDescription = "Clear")
                            }
                        }
                    },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp)
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("All", "Active", "Resolved").forEach { filterOption ->
                        FilterChip(
                            selected = statusFilter == filterOption,
                            onClick = { statusFilter = filterOption },
                            label = { Text(filterOption, fontWeight = FontWeight.SemiBold) }
                        )
                    }
                }
            }
        }

        item {
            val borderColor = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f)
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, borderColor, RoundedCornerShape(16.dp))
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                ) {
                    Row(
                        modifier = Modifier
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f))
                            .padding(horizontal = 12.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("CASE ID", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(104.dp))
                        Text("MODE", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(96.dp))
                        Text("CATEGORY", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(92.dp))
                        Text("INCIDENT ADDRESS", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(220.dp))
                        Text("STATUS", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(110.dp))
                        Text("RESPONDER & ETA", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(150.dp))
                        Text("REPORTED", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.ExtraBold, modifier = Modifier.width(96.dp))
                    }
                    HorizontalDivider(color = borderColor)

                    if (filtered.isEmpty()) {
                        Text(
                            text = if (cases.isEmpty()) "No SOS cases found." else "No cases matching \"$searchQuery\".",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(16.dp)
                        )
                    } else {
                        filtered.forEachIndexed { idx, itemCase ->
                            val isResolved = itemCase.status == CaseStatus.RESOLVED || itemCase.status == CaseStatus.CANCELLED
                            val rowBg = if (idx % 2 == 1) {
                                MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.25f)
                            } else {
                                Color.Transparent
                            }
                            Row(
                                modifier = Modifier
                                    .background(rowBg)
                                    .clickable { onOpenCase(itemCase.id) }
                                    .padding(horizontal = 12.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = itemCase.caseCode,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.width(104.dp),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = if (itemCase.sosMode == EmergencyMode.SELF) "Self SOS" else "Third-Person",
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.width(96.dp),
                                    maxLines = 1
                                )
                                Text(
                                    text = itemCase.category.wireValue.replaceFirstChar { it.uppercase() },
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.width(92.dp),
                                    maxLines = 1
                                )
                                Text(
                                    text = itemCase.locationAddress,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier.width(220.dp).padding(end = 8.dp),
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = itemCase.status.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isResolved) Color(0xFF047857) else MaterialTheme.colorScheme.secondary,
                                    modifier = Modifier.width(110.dp),
                                    maxLines = 1
                                )
                                Text(
                                    text = "${itemCase.responderUnit} (${if (itemCase.etaMinutes > 0) "${itemCase.etaMinutes}m" else "—"})",
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.width(150.dp).padding(end = 8.dp),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = formatIsoTimeShort(itemCase.createdAtIso),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.width(96.dp),
                                    maxLines = 1
                                )
                            }
                            if (idx < filtered.lastIndex) HorizontalDivider(color = borderColor)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TrustedCircleTab(
    contacts: List<TrustedContact>,
    liveLocation: LiveLocationFix?,
    onShowAddDialog: () -> Unit,
    onDeleteContact: (String) -> Unit
) {
    val context = LocalContext.current

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "Trusted Circle",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "${contacts.size} emergency guardians synced on Supabase",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Button(onClick = onShowAddDialog, shape = RoundedCornerShape(14.dp)) {
                    Icon(Icons.Rounded.PersonAdd, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Add")
                }
            }
        }

        if (contacts.isEmpty()) {
            item {
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            Icons.Rounded.Groups,
                            contentDescription = null,
                            modifier = Modifier.size(40.dp),
                            tint = MaterialTheme.colorScheme.primary
                        )
                        Text("No Trusted Contacts Yet", fontWeight = FontWeight.Bold)
                        Text(
                            "Add family or friends to alert them with your GPS coordinates during an SOS.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        } else {
            items(contacts, key = { it.id }) { contact ->
                Card(
                    shape = RoundedCornerShape(18.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(contact.name, fontWeight = FontWeight.Bold)
                                if (contact.isPrimary) {
                                    Text(
                                        text = "PRIMARY",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            Text(
                                text = "${contact.relation} · ${contact.phone}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Row {
                            IconButton(onClick = { DeviceServices.dialPhone(context, contact.phone) }) {
                                Icon(Icons.Rounded.Phone, contentDescription = "Call", tint = MaterialTheme.colorScheme.primary)
                            }
                            IconButton(onClick = {
                                val loc = liveLocation?.addressLabel ?: "Unknown location"
                                DeviceServices.composeEmergencySms(
                                    context,
                                    listOf(contact.phone),
                                    "RAKSHAK SOS! Please reach me. Location: $loc"
                                )
                            }) {
                                Icon(Icons.Rounded.Sms, contentDescription = "SMS", tint = MaterialTheme.colorScheme.tertiary)
                            }
                            IconButton(onClick = { onDeleteContact(contact.id) }) {
                                Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.secondary)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AddTrustedContactDialog(
    onDismiss: () -> Unit,
    onConfirm: (name: String, relation: String, phone: String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var relation by remember { mutableStateOf("Family") }
    var phone by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Trusted Contact", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Full Name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = relation,
                    onValueChange = { relation = it },
                    label = { Text("Relation (e.g. Mother, Friend)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text("Phone Number") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                if (error != null) {
                    Text(
                        text = error!!,
                        color = MaterialTheme.colorScheme.secondary,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                val digits = phone.filter { it.isDigit() }
                if (name.trim().length < 2 || digits.length < 10) {
                    error = "Enter a valid name and at least 10-digit phone number."
                } else {
                    onConfirm(name.trim(), relation.trim().ifBlank { "Guardian" }, phone.trim())
                }
            }) {
                Text("Save to Supabase")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

@Composable
private fun SafeZonesTab(safeZones: List<SafeZone>, liveLocation: LiveLocationFix?) {
    val context = LocalContext.current
    var filter by remember { mutableStateOf("all") }
    val filtered = remember(filter, safeZones) {
        if (filter == "all") safeZones else safeZones.filter { it.zoneType == filter }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Nearby Safe Zones",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold
                )
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf(
                        "all" to "All",
                        "hospital" to "Hospitals",
                        "police" to "Police",
                        "fire" to "Fire",
                        "animal_rescue" to "Animal"
                    ).forEach { (key, label) ->
                        FilterChip(
                            selected = filter == key,
                            onClick = { filter = key },
                            label = { Text(label) }
                        )
                    }
                }
            }
        }

        items(filtered, key = { it.id }) { zone ->
            val distance = liveLocation?.let {
                "${haversineKm(it.latitude, it.longitude, zone.latitude, zone.longitude)} km"
            } ?: "Nearby"

            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = zone.name,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            text = if (zone.open247) "24/7" else "Open",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.tertiary,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Text(
                        text = "${zone.address} · $distance",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = zone.responseCapacity,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedButton(
                            onClick = { DeviceServices.dialPhone(context, zone.phone) },
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Rounded.Phone, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Call ${zone.phone}")
                        }
                        FilledTonalButton(
                            onClick = {
                                DeviceServices.openMaps(context, zone.latitude, zone.longitude, zone.name)
                            },
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Rounded.Navigation, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Directions")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MedIdTab(
    profile: UserProfile,
    onSave: suspend (UserProfile) -> Unit
) {
    val scope = rememberCoroutineScope()
    var fullName by remember(profile) { mutableStateOf(profile.fullName) }
    var bloodGroup by remember(profile) { mutableStateOf(profile.bloodGroup) }
    var allergies by remember(profile) { mutableStateOf(profile.allergies) }
    var medications by remember(profile) { mutableStateOf(profile.medications) }
    var conditions by remember(profile) { mutableStateOf(profile.medicalConditions) }
    var organDonor by remember(profile) { mutableStateOf(profile.organDonor) }
    var notes by remember(profile) { mutableStateOf(profile.emergencyNotes) }
    var saving by remember { mutableStateOf(false) }
    var savedBanner by remember { mutableStateOf(false) }

    val bloodGroups = listOf("O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-")

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(Icons.Rounded.Favorite, contentDescription = null, tint = MaterialTheme.colorScheme.secondary)
                Text(
                    text = "Emergency Medical ID",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.ExtraBold
                )
            }
        }

        item {
            OutlinedTextField(
                value = fullName,
                onValueChange = { fullName = it; savedBanner = false },
                label = { Text("Full Name") },
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Blood Group", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    bloodGroups.forEach { bg ->
                        FilterChip(
                            selected = bloodGroup == bg,
                            onClick = { bloodGroup = bg; savedBanner = false },
                            label = { Text(bg) }
                        )
                    }
                }
            }
        }

        item {
            OutlinedTextField(
                value = allergies,
                onValueChange = { allergies = it; savedBanner = false },
                label = { Text("Allergies") },
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            OutlinedTextField(
                value = medications,
                onValueChange = { medications = it; savedBanner = false },
                label = { Text("Current Medications") },
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            OutlinedTextField(
                value = conditions,
                onValueChange = { conditions = it; savedBanner = false },
                label = { Text("Medical Conditions") },
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            OutlinedTextField(
                value = notes,
                onValueChange = { notes = it; savedBanner = false },
                label = { Text("Emergency Notes for Paramedics") },
                minLines = 2,
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Registered Organ Donor", fontWeight = FontWeight.SemiBold)
                Switch(
                    checked = organDonor,
                    onCheckedChange = { organDonor = it; savedBanner = false }
                )
            }
        }

        item {
            Button(
                onClick = {
                    if (saving) return@Button
                    saving = true
                    scope.launch {
                        onSave(
                            profile.copy(
                                fullName = fullName.trim().ifBlank { profile.fullName },
                                bloodGroup = bloodGroup,
                                allergies = allergies.trim(),
                                medications = medications.trim(),
                                medicalConditions = conditions.trim(),
                                organDonor = organDonor,
                                emergencyNotes = notes.trim()
                            )
                        )
                        saving = false
                        savedBanner = true
                    }
                },
                enabled = !saving,
                modifier = Modifier.fillMaxWidth().height(50.dp),
                shape = RoundedCornerShape(14.dp)
            ) {
                Icon(Icons.Rounded.Check, contentDescription = null)
                Spacer(Modifier.width(8.dp))
                Text(if (saving) "Saving to Supabase..." else "Save Medical ID to Supabase", fontWeight = FontWeight.Bold)
            }
        }

        if (savedBanner) {
            item {
                Text(
                    text = "Medical ID synced to Supabase.",
                    color = MaterialTheme.colorScheme.tertiary,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }
    }
}
