package com.rakshak.emergency.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.ui.res.painterResource
import com.rakshak.emergency.R
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.rakshak.emergency.model.LiveLocationFix
import com.rakshak.emergency.model.RegistrationInput
import com.rakshak.emergency.model.SignUpOutcome
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LoginScreen(
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    onLogin: suspend (email: String, password: String) -> Result<Unit>,
    onSendPasswordReset: suspend (email: String) -> Result<Unit>,
    onNeedsVerification: (email: String) -> Unit,
    onGoToRegister: () -> Unit
) {
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showVerifyShortcut by remember { mutableStateOf(false) }
    var showForgotDialog by remember { mutableStateOf(false) }
    var resetNotice by remember { mutableStateOf<String?>(null) }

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
                        Text(
                            text = "Rakshak",
                            fontWeight = FontWeight.ExtraBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                },
                actions = {
                    IconButton(onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onToggleTheme()
                    }) {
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
            verticalArrangement = Arrangement.spacedBy(18.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            item {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Image(
                        painter = painterResource(R.drawable.rakshak_logo),
                        contentDescription = "Rakshak Logo",
                        modifier = Modifier.size(84.dp).clip(RoundedCornerShape(22.dp))
                    )
                    Text(
                        text = "Rakshak",
                        style = MaterialTheme.typography.headlineLarge,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "Smart Emergency Response · Supabase Auth",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            item {
                Card(
                    shape = RoundedCornerShape(24.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = "Sign in to your shield",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Authenticated with Supabase JWT & Row-Level Security.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        if (errorMessage != null) {
                            Card(
                                shape = RoundedCornerShape(14.dp),
                                colors = CardDefaults.cardColors(
                                    containerColor = MaterialTheme.colorScheme.secondary.copy(alpha = 0.14f)
                                )
                            ) {
                                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(
                                        text = errorMessage!!,
                                        color = MaterialTheme.colorScheme.secondary,
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = FontWeight.Medium
                                    )
                                    if (showVerifyShortcut && email.contains("@")) {
                                        TextButton(
                                            onClick = { onNeedsVerification(email.trim()) },
                                            contentPadding = PaddingValues(0.dp)
                                        ) {
                                            Text("Enter Email Verification OTP")
                                        }
                                    }
                                }
                            }
                        }

                        if (resetNotice != null) {
                            Card(
                                shape = RoundedCornerShape(14.dp),
                                colors = CardDefaults.cardColors(
                                    containerColor = MaterialTheme.colorScheme.tertiary.copy(alpha = 0.14f)
                                )
                            ) {
                                Text(
                                    text = resetNotice!!,
                                    color = MaterialTheme.colorScheme.tertiary,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Medium,
                                    modifier = Modifier.padding(12.dp)
                                )
                            }
                        }

                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it; errorMessage = null; showVerifyShortcut = false },
                            label = { Text("Email Address") },
                            placeholder = { Text("you@example.com") },
                            leadingIcon = { Icon(Icons.Rounded.Email, contentDescription = null) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp)
                        )

                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it; errorMessage = null },
                            label = { Text("Password") },
                            placeholder = { Text("Enter password") },
                            leadingIcon = { Icon(Icons.Rounded.Lock, contentDescription = null) },
                            trailingIcon = {
                                IconButton(onClick = { showPassword = !showPassword }) {
                                    Icon(
                                        if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                        contentDescription = if (showPassword) "Hide password" else "Show password"
                                    )
                                }
                            },
                            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp)
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            TextButton(onClick = { showForgotDialog = true }) {
                                Text("Forgot Password?")
                            }
                        }

                        Button(
                            onClick = {
                                if (submitting) return@Button
                                val cleanEmail = email.trim()
                                if (!cleanEmail.contains("@") || password.isEmpty()) {
                                    errorMessage = "Enter a valid email address and password."
                                    return@Button
                                }
                                submitting = true
                                errorMessage = null
                                showVerifyShortcut = false
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                scope.launch {
                                    val result = onLogin(cleanEmail, password)
                                    submitting = false
                                    result.onFailure { err ->
                                        val msg = err.message ?: "Unable to sign in."
                                        errorMessage = msg
                                        if (msg.contains("not verified", ignoreCase = true) ||
                                            msg.contains("not confirmed", ignoreCase = true)
                                        ) {
                                            showVerifyShortcut = true
                                        }
                                    }
                                }
                            },
                            enabled = !submitting,
                            modifier = Modifier.fillMaxWidth().height(54.dp),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            if (submitting) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = MaterialTheme.colorScheme.onPrimary,
                                    strokeWidth = 2.dp
                                )
                                Spacer(Modifier.width(8.dp))
                                Text("Signing in...", fontWeight = FontWeight.Bold)
                            } else {
                                Text("Login", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            item {
                TextButton(
                    onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onGoToRegister()
                    }
                ) {
                    Text("New user? ")
                    Text("Register", fontWeight = FontWeight.ExtraBold)
                }
            }
        }
    }

    if (showForgotDialog) {
        var resetEmail by remember { mutableStateOf(email.trim()) }
        var sending by remember { mutableStateOf(false) }
        var resetErr by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { if (!sending) showForgotDialog = false },
            title = { Text("Reset Password", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("We'll send a password recovery email via Supabase Auth.", style = MaterialTheme.typography.bodySmall)
                    OutlinedTextField(
                        value = resetEmail,
                        onValueChange = { resetEmail = it; resetErr = null },
                        label = { Text("Registered Email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (resetErr != null) {
                        Text(resetErr!!, color = MaterialTheme.colorScheme.secondary, style = MaterialTheme.typography.bodySmall)
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = !sending,
                    onClick = {
                        if (!resetEmail.contains("@")) {
                            resetErr = "Enter a valid email address."
                            return@Button
                        }
                        sending = true
                        scope.launch {
                            val res = onSendPasswordReset(resetEmail.trim())
                            sending = false
                            res.onSuccess {
                                resetNotice = "Password reset link sent to ${resetEmail.trim()}."
                                showForgotDialog = false
                            }.onFailure {
                                resetErr = it.message ?: "Unable to send reset email."
                            }
                        }
                    }
                ) {
                    Text(if (sending) "Sending..." else "Send Link")
                }
            },
            dismissButton = {
                TextButton(enabled = !sending, onClick = { showForgotDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VerifyEmailScreen(
    email: String,
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    onVerifyOtp: suspend (email: String, otp: String) -> Result<Unit>,
    onResendOtp: suspend (email: String) -> Result<Unit>,
    onBackToLogin: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var otp by remember { mutableStateOf("") }
    var verifying by remember { mutableStateOf(false) }
    var resending by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBackToLogin) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back to Login")
                    }
                },
                title = { Text("Verify Your Email", fontWeight = FontWeight.Bold) },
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
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item {
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            Icons.Rounded.MarkEmailRead,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(40.dp)
                        )
                        Text("Check your inbox", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(
                            text = "Supabase sent a verification email / 6-digit OTP code to $email. Enter the OTP below, or click the confirmation link in your email and sign in.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        if (statusMessage != null) {
                            Text(
                                text = statusMessage!!,
                                color = if (isError) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.tertiary,
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.Medium
                            )
                        }

                        OutlinedTextField(
                            value = otp,
                            onValueChange = { otp = it; statusMessage = null },
                            label = { Text("6-Digit Email OTP") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )

                        Button(
                            onClick = {
                                if (verifying || otp.trim().length < 6) {
                                    if (otp.trim().length < 6) {
                                        isError = true
                                        statusMessage = "Enter the 6-digit verification code from your email."
                                    }
                                    return@Button
                                }
                                verifying = true
                                statusMessage = null
                                scope.launch {
                                    val res = onVerifyOtp(email, otp.trim())
                                    verifying = false
                                    res.onFailure {
                                        isError = true
                                        statusMessage = it.message ?: "Verification failed."
                                    }
                                }
                            },
                            enabled = !verifying,
                            modifier = Modifier.fillMaxWidth().height(52.dp),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Text(if (verifying) "Verifying..." else "Verify & Continue", fontWeight = FontWeight.Bold)
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            TextButton(
                                enabled = !resending,
                                onClick = {
                                    resending = true
                                    scope.launch {
                                        val res = onResendOtp(email)
                                        resending = false
                                        res.onSuccess {
                                            isError = false
                                            statusMessage = "Verification email resent to $email."
                                        }.onFailure {
                                            isError = true
                                            statusMessage = it.message ?: "Failed to resend email."
                                        }
                                    }
                                }
                            ) {
                                Text(if (resending) "Resending..." else "Resend Email")
                            }

                            TextButton(onClick = onBackToLogin) {
                                Text("Confirmed via Link? Sign In")
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RegistrationScreen(
    isDark: Boolean,
    onToggleTheme: () -> Unit,
    grantedPermissionsCount: Int,
    totalPermissionsCount: Int,
    onRequestPermissions: () -> Unit,
    onDetectGps: suspend () -> LiveLocationFix,
    onBackToLogin: () -> Unit,
    onRegister: suspend (RegistrationInput) -> Result<SignUpOutcome>
) {
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    var step by remember { mutableIntStateOf(1) }
    var fullName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var dateOfBirth by remember { mutableStateOf("") }
    var gender by remember { mutableStateOf("Prefer not to say") }

    var city by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var pincode by remember { mutableStateOf("") }
    var detectingGps by remember { mutableStateOf(false) }

    var bloodGroup by remember { mutableStateOf("O+") }
    var allergies by remember { mutableStateOf("") }
    var medications by remember { mutableStateOf("") }
    var medicalConditions by remember { mutableStateOf("") }
    var organDonor by remember { mutableStateOf(false) }
    var emergencyNotes by remember { mutableStateOf("") }
    var contactName by remember { mutableStateOf("") }
    var contactRelation by remember { mutableStateOf("Family") }
    var contactPhone by remember { mutableStateOf("") }

    var errorMessage by remember { mutableStateOf<String?>(null) }
    var submitting by remember { mutableStateOf(false) }

    val stepTitles = listOf("Identity", "Address", "Medical & Circle", "Device Access")

    fun validateCurrentStep(): Boolean {
        errorMessage = null
        when (step) {
            1 -> {
                if (fullName.trim().length < 2) {
                    errorMessage = "Enter your full name (at least 2 characters)."
                    return false
                }
                val cleanEmail = email.trim()
                if (!cleanEmail.contains("@") || !cleanEmail.contains(".")) {
                    errorMessage = "Enter a valid email address."
                    return false
                }
                val digits = phone.filter { it.isDigit() }
                if (digits.length < 10 || digits.length > 15) {
                    errorMessage = "Enter a valid 10-digit mobile number."
                    return false
                }
                if (password.length < 6) {
                    errorMessage = "Password must be at least 6 characters."
                    return false
                }
            }
            2 -> {
                if (city.trim().length < 2) {
                    errorMessage = "Enter your city or district."
                    return false
                }
                if (address.trim().length < 4) {
                    errorMessage = "Enter your street address or landmark."
                    return false
                }
            }
            3 -> {
                if (contactName.trim().length < 2) {
                    errorMessage = "Enter a primary emergency contact name."
                    return false
                }
                val cDigits = contactPhone.filter { it.isDigit() }
                if (cDigits.length < 10 || cDigits.length > 15) {
                    errorMessage = "Enter a valid 10-digit emergency contact phone."
                    return false
                }
            }
        }
        return true
    }

    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    navigationIcon = {
                        IconButton(onClick = {
                            if (step == 1) onBackToLogin() else {
                                errorMessage = null
                                step--
                            }
                        }) {
                            Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                        }
                    },
                    title = {
                        Column {
                            Text("Create RAKSHAK Profile", fontWeight = FontWeight.Bold)
                            Text(
                                text = "Step $step of 4 · ${stepTitles[step - 1]}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    },
                    actions = {
                        IconButton(onClick = onToggleTheme) {
                            Icon(
                                if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                contentDescription = "Toggle theme"
                            )
                        }
                    }
                )
                LinearProgressIndicator(
                    progress = { step / 4f },
                    modifier = Modifier.fillMaxWidth().height(4.dp)
                )
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (errorMessage != null) {
                item {
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.secondary.copy(alpha = 0.14f)
                        )
                    ) {
                        Text(
                            text = errorMessage!!,
                            color = MaterialTheme.colorScheme.secondary,
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }
            }

            when (step) {
                1 -> {
                    item {
                        Text("Citizen Identity", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    item {
                        OutlinedTextField(
                            value = fullName,
                            onValueChange = { fullName = it; errorMessage = null },
                            label = { Text("Full Name *") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it; errorMessage = null },
                            label = { Text("Email Address *") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = phone,
                            onValueChange = { phone = it; errorMessage = null },
                            label = { Text("Mobile Number *") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it; errorMessage = null },
                            label = { Text("Password (min 6 chars) *") },
                            trailingIcon = {
                                IconButton(onClick = { showPassword = !showPassword }) {
                                    Icon(
                                        if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                        contentDescription = null
                                    )
                                }
                            },
                            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = dateOfBirth,
                            onValueChange = { dateOfBirth = it },
                            label = { Text("Date of Birth (optional, e.g. 1998-05-14)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Gender", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                listOf("Female", "Male", "Other", "Prefer not to say").forEach { option ->
                                    FilterChip(
                                        selected = gender == option,
                                        onClick = { gender = option },
                                        label = { Text(option) }
                                    )
                                }
                            }
                        }
                    }
                }

                2 -> {
                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Home Location", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            FilledTonalButton(
                                onClick = {
                                    detectingGps = true
                                    scope.launch {
                                        val fix = onDetectGps()
                                        address = fix.addressLabel
                                        val parts = fix.addressLabel.split(",").map { it.trim() }
                                        if (parts.size >= 2 && city.isBlank()) {
                                            city = parts.last()
                                        }
                                        detectingGps = false
                                    }
                                }
                            ) {
                                Icon(Icons.Rounded.MyLocation, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (detectingGps) "Locating..." else "Use GPS")
                            }
                        }
                    }
                    item {
                        OutlinedTextField(
                            value = city,
                            onValueChange = { city = it; errorMessage = null },
                            label = { Text("City / District *") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = address,
                            onValueChange = { address = it; errorMessage = null },
                            label = { Text("Street Address / Landmark *") },
                            minLines = 2,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = pincode,
                            onValueChange = { pincode = it },
                            label = { Text("Postal / PIN Code (optional)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                }

                3 -> {
                    item {
                        Text("Medical ID & Primary Contact", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Blood Group", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                listOf("O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-").forEach { bg ->
                                    FilterChip(
                                        selected = bloodGroup == bg,
                                        onClick = { bloodGroup = bg },
                                        label = { Text(bg) }
                                    )
                                }
                            }
                        }
                    }
                    item {
                        OutlinedTextField(
                            value = allergies,
                            onValueChange = { allergies = it },
                            label = { Text("Allergies (optional)") },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = medications,
                            onValueChange = { medications = it },
                            label = { Text("Medications (optional)") },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = medicalConditions,
                            onValueChange = { medicalConditions = it },
                            label = { Text("Medical Conditions (optional)") },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Registered Organ Donor", fontWeight = FontWeight.SemiBold)
                            Switch(checked = organDonor, onCheckedChange = { organDonor = it })
                        }
                    }
                    item { HorizontalDivider() }
                    item {
                        Text("Primary Emergency Contact *", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    }
                    item {
                        OutlinedTextField(
                            value = contactName,
                            onValueChange = { contactName = it; errorMessage = null },
                            label = { Text("Contact Name *") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = contactRelation,
                            onValueChange = { contactRelation = it },
                            label = { Text("Relation") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = contactPhone,
                            onValueChange = { contactPhone = it; errorMessage = null },
                            label = { Text("Contact Phone *") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp)
                        )
                    }
                }

                4 -> {
                    item {
                        Text("Device Access & Cloud Sync", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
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
                                Text(
                                    text = "Android Runtime Permissions: $grantedPermissionsCount / $totalPermissionsCount granted",
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Location, Camera, Microphone, Contacts, SMS, Call, and Physical Sensors power emergency dispatch.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                OutlinedButton(
                                    onClick = onRequestPermissions,
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Grant Missing Permissions")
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
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text("Supabase Auth + Postgres Cloud", fontWeight = FontWeight.Bold)
                                Text(
                                    text = "Your account will be registered with Supabase Auth (JWT) and synced directly to Supabase Postgres with Row Level Security.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }

            item {
                Spacer(Modifier.height(4.dp))
                if (step < 4) {
                    Button(
                        onClick = {
                            if (validateCurrentStep()) {
                                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                step++
                            }
                        },
                        modifier = Modifier.fillMaxWidth().height(54.dp),
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Text("Continue", fontWeight = FontWeight.Bold)
                        Spacer(Modifier.width(8.dp))
                        Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = null)
                    }
                } else {
                    Button(
                        onClick = {
                            if (submitting) return@Button
                            submitting = true
                            errorMessage = null
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            scope.launch {
                                val res = onRegister(
                                    RegistrationInput(
                                        fullName = fullName,
                                        email = email,
                                        phone = phone,
                                        password = password,
                                        dateOfBirth = dateOfBirth,
                                        gender = gender,
                                        city = city,
                                        address = address,
                                        pincode = pincode,
                                        bloodGroup = bloodGroup,
                                        allergies = allergies,
                                        medications = medications,
                                        medicalConditions = medicalConditions,
                                        organDonor = organDonor,
                                        emergencyNotes = emergencyNotes,
                                        emergencyContactName = contactName,
                                        emergencyContactRelation = contactRelation,
                                        emergencyContactPhone = contactPhone
                                    )
                                )
                                submitting = false
                                res.onFailure { err ->
                                    errorMessage = err.message ?: "Registration failed."
                                }
                            }
                        },
                        enabled = !submitting,
                        modifier = Modifier.fillMaxWidth().height(54.dp),
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        if (submitting) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                color = MaterialTheme.colorScheme.onPrimary,
                                strokeWidth = 2.dp
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("Registering on Supabase...", fontWeight = FontWeight.Bold)
                        } else {
                            Icon(Icons.Rounded.Check, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("Create Account", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}
