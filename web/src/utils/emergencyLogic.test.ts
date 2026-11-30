import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ANDROID_PERMISSIONS,
  buildInitialTimeline,
  buildTriageSummary,
  computeNextCaseStage,
  computePermissionReadiness,
  generateCaseCode,
  haversineDistanceKm,
  normalizePhoneDigits,
  phonesMatch,
  sanitizeUploadMimeType,
  validateRegistrationStep,
} from './emergencyLogic';

test('generateCaseCode produces deterministic formatted #RK-XXXXX identifiers', () => {
  const code = generateCaseCode(89241);
  assert.match(code, /^#RK-\d{5}$/);
  assert.equal(code, generateCaseCode(89241));
});

test('validateRegistrationStep enforces step 1 identity & password rules', () => {
  const emptyErrors = validateRegistrationStep(1, {});
  assert.ok(emptyErrors.fullName);
  assert.ok(emptyErrors.email);
  assert.ok(emptyErrors.phone);
  assert.ok(emptyErrors.password);

  const validErrors = validateRegistrationStep(1, {
    fullName: 'Aarav Sharma',
    email: 'aarav@example.com',
    phone: '+91 9876543210',
    password: 'securePassword123',
  });
  assert.deepEqual(validErrors, {});
});

test('validateRegistrationStep enforces step 2 address and step 3 medical/contact rules', () => {
  const step2Bad = validateRegistrationStep(2, { city: 'A', address: 'No' });
  assert.ok(step2Bad.city);
  assert.ok(step2Bad.address);

  const step2Ok = validateRegistrationStep(2, {
    city: 'New Delhi',
    address: 'Sector 14, Ring Road',
    pincode: '110014',
  });
  assert.deepEqual(step2Ok, {});

  const step3Bad = validateRegistrationStep(3, {
    bloodGroup: '',
    emergencyContactName: '',
    emergencyContactPhone: '123',
  });
  assert.ok(step3Bad.bloodGroup);
  assert.ok(step3Bad.emergencyContactName);
  assert.ok(step3Bad.emergencyContactPhone);

  const step3Ok = validateRegistrationStep(3, {
    bloodGroup: 'O+',
    emergencyContactName: 'Priya Sharma',
    emergencyContactPhone: '9811122233',
  });
  assert.deepEqual(step3Ok, {});
});

test('buildInitialTimeline generates strict 5-step protocol with active dispatch step', () => {
  const timeline = buildInitialTimeline({
    caseId: 'case-1',
    category: 'human',
    sosMode: 'self',
    responderUnit: 'Rapid Medical Unit #A-14',
    dispatchCenter: 'Central Dispatch Desk #4',
    createdAtIso: '2026-11-29T10:42:00.000Z',
  });
  assert.equal(timeline.length, 5);
  assert.equal(timeline[0].status, 'completed');
  assert.equal(timeline[1].status, 'completed');
  assert.equal(timeline[2].status, 'active');
  assert.equal(timeline[3].status, 'pending');
  assert.equal(timeline[4].status, 'pending');
});

test('buildTriageSummary incorporates real user inputs without hardcoded placeholders', () => {
  const summary = buildTriageSummary({
    sosMode: 'third_person',
    category: 'fire',
    locationAddress: 'Block C, Connaught Place',
    quickTags: ['Heavy Smoke', 'People Trapped'],
    description: 'Electrical fire on second floor stairwell',
  });
  assert.ok(summary.includes('Third-person witness report'));
  assert.ok(summary.includes('Fire & Rescue'));
  assert.ok(summary.includes('Block C, Connaught Place'));
  assert.ok(summary.includes('Heavy Smoke, People Trapped'));
  assert.ok(summary.includes('Electrical fire on second floor stairwell'));
});

test('computeNextCaseStage advances dispatched -> on_scene -> resolved cleanly', () => {
  const onScene = computeNextCaseStage('dispatched');
  assert.equal(onScene.nextStatus, 'on_scene');
  assert.equal(onScene.etaMinutes, 0);

  const resolved = computeNextCaseStage('on_scene');
  assert.equal(resolved.nextStatus, 'resolved');
  assert.equal(resolved.activeStepIndex, 5);
});

test('haversineDistanceKm calculates realistic distance between two Delhi coordinates', () => {
  const km = haversineDistanceKm(28.5355, 77.241, 28.5672, 77.21);
  assert.ok(km > 3 && km < 6);
});

test('computePermissionReadiness computes granted and required counts accurately', () => {
  const perms = DEFAULT_ANDROID_PERMISSIONS.map((p, idx) => ({
    ...p,
    granted: idx < 5,
  }));
  const readiness = computePermissionReadiness(perms);
  assert.equal(readiness.grantedCount, 5);
  assert.equal(readiness.totalCount, DEFAULT_ANDROID_PERMISSIONS.length);
  assert.ok(readiness.percent > 50);
});
