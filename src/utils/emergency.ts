import {
  EmergencyLocationData,
  EmergencyProfile,
  LOCATION_SOURCE_LABEL,
} from '../types/models';

export function isValidPhoneNumber(phone: string): boolean {
  const normalized = phone.replace(/[\s-]/g, '');
  return /^(\+?[0-9]{7,15})$/.test(normalized);
}

export function formatCoordinate(val: number): string {
  return val.toFixed(6);
}

export function buildMapLink(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${formatCoordinate(lat)},${formatCoordinate(lng)}`;
}

export function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function buildEmergencyMessage(
  categoryTitle: string,
  bodyText: string,
  location: EmergencyLocationData,
  profile: EmergencyProfile
): string {
  const lines: string[] = [
    'درخواست کمک اضطراری',
    `وضعیت: ${categoryTitle}`,
    bodyText.trim(),
    '',
  ];

  if (location.latitude !== null && location.longitude !== null) {
    const sourceLabel =
      location.label && location.source === 'SAVED_LOCATION'
        ? `${LOCATION_SOURCE_LABEL[location.source]} (${location.label})`
        : LOCATION_SOURCE_LABEL[location.source];

    lines.push(`موقعیت: ${sourceLabel}`);
    lines.push(`عرض جغرافیایی: ${formatCoordinate(location.latitude)}`);
    lines.push(`طول جغرافیایی: ${formatCoordinate(location.longitude)}`);
    lines.push(`نقشه: ${buildMapLink(location.latitude, location.longitude)}`);
    if (location.accuracyMeters !== null) {
      lines.push(`دقت تقریبی: ${Math.round(location.accuracyMeters)} متر`);
    }
    if (location.timestamp !== null) {
      lines.push(`زمان ثبت موقعیت: ${formatTimestamp(location.timestamp)}`);
    }
  } else {
    lines.push('موقعیت: مختصات مکانی در دسترس نبود.');
  }

  const extras: string[] = [];
  if (profile.prefersWritten) extras.push('ترجیح ارتباطی: پیامک/نوشتاری');
  if (profile.usesSignLanguage) extras.push('کاربر از زبان اشاره استفاده می‌کند');
  if (profile.includeMedicalInSms && profile.medicalNotes.trim()) {
    extras.push(`اطلاعات پزشکی: ${profile.medicalNotes.trim()}`);
  }
  if (profile.includeAllergiesInSms && profile.allergies.trim()) {
    extras.push(`حساسیت‌ها: ${profile.allergies.trim()}`);
  }
  if (profile.includeInstructionsInSms && profile.emergencyInstructions.trim()) {
    extras.push(`دستورالعمل اضطراری: ${profile.emergencyInstructions.trim()}`);
  }
  if (profile.includeAdditionalInSms && profile.additionalInfo.trim()) {
    extras.push(`توضیحات تکمیلی: ${profile.additionalInfo.trim()}`);
  }

  if (extras.length > 0) {
    lines.push('', ...extras);
  }

  return lines.join('\n').trim();
}

export function isIosDevice(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export function buildSmsHref(phoneNumbers: string[], body: string): string {
  const cleaned = phoneNumbers.map((p) => p.replace(/\s+/g, '')).join(',');
  const sep = isIosDevice() ? '&' : '?';
  return `sms:${cleaned}${sep}body=${encodeURIComponent(body)}`;
}

export function triggerHaptic(enabled: boolean): void {
  if (enabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(25);
    } catch {
      // Ignore on unsupported browsers
    }
  }
}

export type GpsFetchResult =
  | {
      status: 'success';
      latitude: number;
      longitude: number;
      accuracyMeters: number | null;
      timestamp: number;
    }
  | { status: 'unsupported' }
  | { status: 'permission_denied' }
  | { status: 'unavailable' }
  | { status: 'timeout' };

export function fetchCurrentGps(timeoutMs = 12000): Promise<GpsFetchResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      resolve({ status: 'unsupported' });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          status: 'success',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
          timestamp: pos.timestamp || Date.now(),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) resolve({ status: 'permission_denied' });
        else if (err.code === err.TIMEOUT) resolve({ status: 'timeout' });
        else resolve({ status: 'unavailable' });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      }
    );
  });
}
