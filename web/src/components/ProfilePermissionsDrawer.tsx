import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Camera,
  Check,
  KeyRound,
  LogOut,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  User,
  Vibrate,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types/rakshak';
import { changePasswordApi, deleteAccountApi } from '../services/api';
import { triggerHaptic } from '../utils/haptics';

type SettingsSection = 'profile' | 'account' | 'preferences' | 'danger';

interface ProfilePermissionsDrawerProps {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onUpdateProfile: (patch: Partial<UserProfile> & { email?: string }) => Promise<void>;
  onToggleHaptics: (enabled: boolean) => Promise<void>;
  onSignOut: () => void;
}

export function getSavedAvatar(userId: string): string | null {
  try {
    return localStorage.getItem(`rakshak_avatar_${userId}`);
  } catch {
    return null;
  }
}

export const ProfilePermissionsDrawer: React.FC<ProfilePermissionsDrawerProps> = ({
  open,
  profile,
  onClose,
  onUpdateProfile,
  onToggleHaptics,
  onSignOut,
}) => {
  const [section, setSection] = useState<SettingsSection>('profile');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => getSavedAvatar(profile.id));
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Split fullName into firstName / lastName for Instagram-style editing
  const nameParts = profile.fullName.trim().split(/\s+/);
  const [firstName, setFirstName] = useState(nameParts[0] || '');
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' '));
  const [city, setCity] = useState(profile.city || '');
  const [address, setAddress] = useState(profile.address || '');
  const [pincode, setPincode] = useState(profile.pincode || '');
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth || '');
  const [gender, setGender] = useState(profile.gender || 'Prefer not to say');

  // Account section
  const [email, setEmail] = useState(profile.email || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Feedback & loading states
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const parts = profile.fullName.trim().split(/\s+/);
    setFirstName(parts[0] || '');
    setLastName(parts.slice(1).join(' '));
    setCity(profile.city || '');
    setAddress(profile.address || '');
    setPincode(profile.pincode || '');
    setDateOfBirth(profile.dateOfBirth || '');
    setGender(profile.gender || 'Prefer not to say');
    setEmail(profile.email || '');
    setPhone(profile.phone || '');
    setAvatarUrl(getSavedAvatar(profile.id));
    setFeedback(null);
    setConfirmDeleteOpen(false);
  }, [open, profile]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    if (type === 'success') {
      window.setTimeout(() => setFeedback(null), 3000);
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showNotice('error', 'Profile photo must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      try {
        localStorage.setItem(`rakshak_avatar_${profile.id}`, dataUrl);
      } catch {
        // Ignore storage quota errors
      }
      setAvatarUrl(dataUrl);
      triggerHaptic('success');
      showNotice('success', 'Profile photo updated.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    try {
      localStorage.removeItem(`rakshak_avatar_${profile.id}`);
    } catch {
      // Ignore
    }
    setAvatarUrl(null);
    triggerHaptic('tap');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const combinedName = `${firstName.trim()} ${lastName.trim()}`.trim();
    if (combinedName.length < 2) {
      showNotice('error', 'Please enter your first name.');
      return;
    }
    setSavingProfile(true);
    setFeedback(null);
    try {
      await onUpdateProfile({
        fullName: combinedName,
        city: city.trim(),
        address: address.trim(),
        pincode: pincode.trim(),
        dateOfBirth: dateOfBirth.trim(),
        gender,
      });
      triggerHaptic('success');
      showNotice('success', 'Profile details saved.');
    } catch (err) {
      triggerHaptic('error');
      showNotice('error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim().includes('@')) {
      showNotice('error', 'Enter a valid email address.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      showNotice('error', 'Enter a valid 10-digit phone number.');
      return;
    }
    setSavingAccount(true);
    setFeedback(null);
    try {
      await onUpdateProfile({
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
      });
      triggerHaptic('success');
      showNotice('success', 'Account contact details updated.');
    } catch (err) {
      triggerHaptic('error');
      showNotice('error', err instanceof Error ? err.message : 'Unable to update account.');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      showNotice('error', 'Enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      showNotice('error', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showNotice('error', 'New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    setFeedback(null);
    try {
      await changePasswordApi(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      triggerHaptic('success');
      showNotice('success', 'Password changed successfully.');
    } catch (err) {
      triggerHaptic('error');
      showNotice('error', err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    setFeedback(null);
    try {
      await deleteAccountApi();
      try {
        localStorage.removeItem(`rakshak_avatar_${profile.id}`);
      } catch {
        // Ignore
      }
      triggerHaptic('warning');
      onSignOut();
    } catch (err) {
      triggerHaptic('error');
      showNotice('error', err instanceof Error ? err.message : 'Unable to delete account.');
      setDeletingAccount(false);
    }
  };

  const sidebarItems: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Edit Profile', icon: <User className="w-4 h-4" /> },
    { id: 'account', label: 'Account & Security', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'preferences', label: 'Preferences', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { id: 'danger', label: 'Logout & Delete', icon: <LogOut className="w-4 h-4" /> },
  ];

  const initials = profile.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Account Settings"
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-3xl h-[88vh] sm:h-[620px] bg-white dark:bg-[#131924] rounded-t-[28px] sm:rounded-[28px] border border-black/[0.08] dark:border-white/[0.10] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={profile.fullName}
                    className="w-10 h-10 rounded-full object-cover border border-black/10 dark:border-white/15"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#0047A9] dark:bg-[#2563EB] text-white text-sm font-extrabold flex items-center justify-center">
                    {initials || 'R'}
                  </div>
                )}
                <div>
                  <h2 className="text-base font-extrabold text-[#141923] dark:text-white leading-tight">
                    {profile.fullName}
                  </h2>
                  <p className="text-xs text-[#555E70] dark:text-[#94A3B8]">{profile.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="w-9 h-9 rounded-xl bg-[#ECEEF4] dark:bg-[#1B2230] flex items-center justify-center text-[#141923] dark:text-white hover:opacity-80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body: Instagram-style Sidebar + Content */}
            <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
              {/* Sidebar */}
              <aside className="sm:w-56 shrink-0 border-b sm:border-b-0 sm:border-r border-black/[0.06] dark:border-white/[0.08] p-2.5 sm:p-3 flex sm:flex-col gap-1 overflow-x-auto bg-[#F8FAFC] dark:bg-[#0F141D]">
                {sidebarItems.map((item) => {
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setSection(item.id);
                        setFeedback(null);
                      }}
                      className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#1E2736] text-[#0047A9] dark:text-[#60A5FA] shadow-xs'
                          : item.id === 'danger'
                          ? 'text-[#B6152E] dark:text-[#FB7185] hover:bg-red-500/10'
                          : 'text-[#4A5264] dark:text-[#94A3B8] hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </aside>

              {/* Main Content */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {feedback && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                      feedback.type === 'success'
                        ? 'bg-[#D1FAE5] dark:bg-[#064E3B]/50 text-[#065F46] dark:text-[#6EE7B7]'
                        : 'bg-[#FFE4E6] dark:bg-[#881337]/40 text-[#9F1239] dark:text-[#FDA4AF]'
                    }`}
                  >
                    {feedback.type === 'success' ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}

                {section === 'profile' && (
                  <form onSubmit={handleSaveProfile} className="space-y-5">
                    <div>
                      <h3 className="text-base font-bold text-[#141923] dark:text-white">
                        Edit Profile
                      </h3>
                      <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5">
                        Update your personal details and profile photo.
                      </p>
                    </div>

                    {/* Profile Photo Row */}
                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#18202C] border border-black/[0.05] dark:border-white/[0.06]">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={profile.fullName}
                          className="w-16 h-16 rounded-full object-cover border-2 border-[#0047A9]/30"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-[#0047A9] dark:bg-[#2563EB] text-white text-xl font-extrabold flex items-center justify-center shrink-0">
                          {initials || 'R'}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[#141923] dark:text-white truncate">
                          {profile.fullName}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarChange}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-lg bg-[#0047A9] dark:bg-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>Change Photo</span>
                          </button>
                          {avatarUrl && (
                            <button
                              type="button"
                              onClick={handleRemoveAvatar}
                              className="px-3 py-1.5 rounded-lg bg-black/[0.06] dark:bg-white/[0.08] text-xs font-semibold text-[#4A5264] dark:text-[#CBD5E1] cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                          First Name
                        </label>
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          required
                          className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                          Last Name
                        </label>
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                          Date of Birth
                        </label>
                        <input
                          type="date"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                          Gender
                        </label>
                        <select
                          value={gender}
                          onChange={(e) => setGender(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Non-binary">Non-binary</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                          City / Zone
                        </label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                          Pincode
                        </label>
                        <input
                          type="text"
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                        Home Address
                      </label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="h-11 px-6 rounded-xl bg-[#0047A9] dark:bg-[#2563EB] text-white text-sm font-bold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                    >
                      {savingProfile ? 'Saving...' : 'Save Profile'}
                    </button>
                  </form>
                )}

                {section === 'account' && (
                  <div className="space-y-6">
                    <form onSubmit={handleSaveAccount} className="space-y-4">
                      <div>
                        <h3 className="text-base font-bold text-[#141923] dark:text-white">
                          Contact &amp; Login Details
                        </h3>
                        <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5">
                          Manage the email address and phone number linked to your RAKSHAK account.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                            Email Address
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#4A5264] dark:text-[#94A3B8] mb-1">
                            Phone Number
                          </label>
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            required
                            className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={savingAccount}
                        className="h-10 px-5 rounded-xl bg-[#0047A9] dark:bg-[#2563EB] text-white text-xs font-bold hover:opacity-95 disabled:opacity-60 cursor-pointer"
                      >
                        {savingAccount ? 'Updating...' : 'Update Contact Info'}
                      </button>
                    </form>

                    <hr className="border-black/[0.06] dark:border-white/[0.08]" />

                    <form onSubmit={handleChangePassword} className="space-y-4">
                      <div>
                        <h3 className="text-base font-bold text-[#141923] dark:text-white">
                          Change Password
                        </h3>
                        <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5">
                          Choose a strong password of at least 6 characters.
                        </p>
                      </div>

                      <div className="space-y-3">
                        <input
                          type="password"
                          placeholder="Current Password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="password"
                            placeholder="New Password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                          />
                          <input
                            type="password"
                            placeholder="Confirm New Password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full h-11 px-3.5 rounded-xl bg-[#F6F8FC] dark:bg-[#1A2230] border border-black/[0.08] dark:border-white/[0.1] text-sm outline-none focus:border-[#0047A9]"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="h-10 px-5 rounded-xl bg-[#141923] dark:bg-white text-white dark:text-[#141923] text-xs font-bold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                      >
                        {savingPassword ? 'Changing...' : 'Update Password'}
                      </button>
                    </form>
                  </div>
                )}

                {section === 'preferences' && (
                  <div className="space-y-5">
                    <div>
                      <h3 className="text-base font-bold text-[#141923] dark:text-white">
                        App Preferences
                      </h3>
                      <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5">
                        Customize feedback and learn about native Android capabilities.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#18202C] border border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#D9E2FF] dark:bg-[#1E3A8A]/40 text-[#0047A9] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                          <Vibrate className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-[#141923] dark:text-white">
                            Tactile Haptics
                          </p>
                          <p className="text-xs text-[#555E70] dark:text-[#94A3B8]">
                            Vibrate on SOS triggers and critical confirmations
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={profile.hapticsEnabled}
                        onClick={() => onToggleHaptics(!profile.hapticsEnabled)}
                        className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer ${
                          profile.hapticsEnabled ? 'bg-[#0047A9]' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            profile.hapticsEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 flex items-start gap-3">
                      <Smartphone className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                          Access Native Features on the RAKSHAK Android App
                        </p>
                        <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                          Web browsers restrict background GPS tracking, hardware shake/fall detection, and silent SMS alerts to your Trusted Circle. Use the RAKSHAK Android app for full native emergency protection.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {section === 'danger' && (
                  <div className="space-y-5">
                    <div>
                      <h3 className="text-base font-bold text-[#141923] dark:text-white">
                        Session &amp; Account Removal
                      </h3>
                      <p className="text-xs text-[#555E70] dark:text-[#94A3B8] mt-0.5">
                        Sign out of this browser or permanently delete your RAKSHAK account.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-[#F6F8FC] dark:bg-[#18202C] border border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-[#141923] dark:text-white">Sign Out</p>
                        <p className="text-xs text-[#555E70] dark:text-[#94A3B8]">
                          Log out of RAKSHAK Web on this device.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="h-10 px-4 rounded-xl bg-[#ECEEF4] dark:bg-[#232D3F] text-[#141923] dark:text-white text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Log Out</span>
                      </button>
                    </div>

                    <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 space-y-3">
                      <div className="flex items-start gap-3">
                        <Trash2 className="w-5 h-5 text-[#B6152E] dark:text-[#FB7185] shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-[#9F1239] dark:text-[#FDA4AF]">
                            Delete Account Permanently
                          </p>
                          <p className="text-xs text-[#9F1239]/80 dark:text-[#FDA4AF]/80 mt-0.5 leading-relaxed">
                            This permanently deletes your profile, Trusted Circle contacts, and SOS case history. This action cannot be undone.
                          </p>
                        </div>
                      </div>

                      {!confirmDeleteOpen ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOpen(true)}
                          className="h-10 px-4 rounded-xl bg-[#B6152E] text-white text-xs font-bold hover:opacity-90 cursor-pointer"
                        >
                          Delete Account
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={deletingAccount}
                            onClick={handleDeleteAccount}
                            className="h-10 px-4 rounded-xl bg-[#991B1B] text-white text-xs font-extrabold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                          >
                            {deletingAccount ? 'Deleting...' : 'Yes, Permanently Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOpen(false)}
                            className="h-10 px-4 rounded-xl bg-white dark:bg-[#1E2736] text-xs font-semibold text-[#4A5264] dark:text-[#CBD5E1] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
