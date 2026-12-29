import {
  AccessibilityPreferences,
  EmergencyContact,
  EmergencyMessage,
  EmergencyProfile,
  EmergencyRequest,
  SavedLocation,
} from '../types/models';

const KEYS = {
  CONTACTS: 'hamrah_contacts_v1',
  LOCATIONS: 'hamrah_locations_v1',
  MESSAGES: 'hamrah_messages_v1',
  REQUESTS: 'hamrah_requests_v1',
  PROFILE: 'hamrah_profile_v1',
  PREFS: 'hamrah_prefs_v1',
};

export const DEFAULT_PREFS: AccessibilityPreferences = {
  fontScale: 1.0,
  buttonScale: 1.0,
  highContrast: false,
  simpleMode: false,
  vibrationEnabled: true,
  onboardingCompleted: false,
};

export const DEFAULT_PROFILE: EmergencyProfile = {
  prefersWritten: true,
  usesSignLanguage: false,
  medicalNotes: '',
  allergies: '',
  emergencyInstructions: '',
  additionalInfo: '',
  includeMedicalInSms: false,
  includeAllergiesInSms: false,
  includeInstructionsInSms: false,
  includeAdditionalInSms: false,
};

export function createDefaultMessages(): EmergencyMessage[] {
  return [
    {
      id: 'msg_general',
      categoryKey: 'general',
      titleFa: 'کمک فوری',
      bodyFa: 'در شرایط اضطراری هستم و به کمک فوری نیاز دارم. لطفاً با من تماس بگیرید یا کمک بفرستید.',
      iconKey: 'warning',
      isDefault: true,
      sortOrder: 1,
    },
    {
      id: 'msg_medical',
      categoryKey: 'medical',
      titleFa: 'کمک پزشکی',
      bodyFa: 'نیاز فوری به کمک پزشکی دارم. لطفاً با اورژانس تماس بگیرید یا به موقعیت من بیایید.',
      iconKey: 'medical',
      isDefault: true,
      sortOrder: 2,
    },
    {
      id: 'msg_accident',
      categoryKey: 'accident',
      titleFa: 'تصادف',
      bodyFa: 'تصادف کرده‌ام و به کمک فوری نیاز دارم. موقعیت من در این پیام ارسال شده است.',
      iconKey: 'car',
      isDefault: true,
      sortOrder: 3,
    },
    {
      id: 'msg_env',
      categoryKey: 'environment',
      titleFa: 'آتش‌سوزی، نشت گاز یا خطر محیطی',
      bodyFa: 'در معرض خطر محیطی (آتش‌سوزی یا نشت گاز) هستم. لطفاً فوری کمک خبر کنید.',
      iconKey: 'fire',
      isDefault: true,
      sortOrder: 4,
    },
    {
      id: 'msg_unsafe',
      categoryKey: 'unsafe',
      titleFa: 'احساس خطر یا ناامنی',
      bodyFa: 'احساس ناامنی و خطر می‌کنم. لطفاً فوری پیگیری کنید یا به موقعیت من بیایید.',
      iconKey: 'shield',
      isDefault: true,
      sortOrder: 5,
    },
    {
      id: 'msg_in_person',
      categoryKey: 'in_person',
      titleFa: 'نیاز به کمک حضوری',
      bodyFa: 'به کمک حضوری شما نیاز دارم و نمی‌توانم تلفنی صحبت کنم. لطفاً به موقعیت من بیایید.',
      iconKey: 'person',
      isDefault: true,
      sortOrder: 6,
    },
    {
      id: 'msg_other',
      categoryKey: 'other',
      titleFa: 'سایر موارد',
      bodyFa: 'نیاز به کمک دارم. لطفاً پیام مرا بررسی کنید و به موقعیت من توجه کنید.',
      iconKey: 'more',
      isDefault: true,
      sortOrder: 7,
    },
  ];
}

export function createDefaultLocations(): SavedLocation[] {
  const now = Date.now();
  return [
    { id: 'loc_home', name: 'خانه', latitude: null, longitude: null, iconKey: 'home', source: 'SAVED_LOCATION', createdAt: now, updatedAt: now },
    { id: 'loc_work', name: 'محل کار یا مدرسه', latitude: null, longitude: null, iconKey: 'work', source: 'SAVED_LOCATION', createdAt: now, updatedAt: now },
    { id: 'loc_family', name: 'خانه خانواده', latitude: null, longitude: null, iconKey: 'family', source: 'SAVED_LOCATION', createdAt: now, updatedAt: now },
    { id: 'loc_hospital', name: 'بیمارستان یا مرکز درمانی', latitude: null, longitude: null, iconKey: 'hospital', source: 'SAVED_LOCATION', createdAt: now, updatedAt: now },
    { id: 'loc_other', name: 'مکان پرتردد دیگر', latitude: null, longitude: null, iconKey: 'place', source: 'SAVED_LOCATION', createdAt: now, updatedAt: now },
  ];
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors safely
  }
}

export const storage = {
  getContacts: (): EmergencyContact[] => readJson(KEYS.CONTACTS, []),
  saveContacts: (items: EmergencyContact[]) => writeJson(KEYS.CONTACTS, items),

  getLocations: (): SavedLocation[] => {
    const existing = readJson<SavedLocation[] | null>(KEYS.LOCATIONS, null);
    if (existing && existing.length > 0) return existing;
    const seeded = createDefaultLocations();
    writeJson(KEYS.LOCATIONS, seeded);
    return seeded;
  },
  saveLocations: (items: SavedLocation[]) => writeJson(KEYS.LOCATIONS, items),

  getMessages: (): EmergencyMessage[] => {
    const existing = readJson<EmergencyMessage[] | null>(KEYS.MESSAGES, null);
    if (existing && existing.length > 0) return existing;
    const seeded = createDefaultMessages();
    writeJson(KEYS.MESSAGES, seeded);
    return seeded;
  },
  saveMessages: (items: EmergencyMessage[]) => writeJson(KEYS.MESSAGES, items),

  getRequests: (): EmergencyRequest[] => readJson(KEYS.REQUESTS, []),
  saveRequests: (items: EmergencyRequest[]) => writeJson(KEYS.REQUESTS, items),

  getProfile: (): EmergencyProfile => readJson(KEYS.PROFILE, DEFAULT_PROFILE),
  saveProfile: (profile: EmergencyProfile) => writeJson(KEYS.PROFILE, profile),

  getPrefs: (): AccessibilityPreferences => readJson(KEYS.PREFS, DEFAULT_PREFS),
  savePrefs: (prefs: AccessibilityPreferences) => writeJson(KEYS.PREFS, prefs),

  exportAllBackup(): string {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: Date.now(),
        contacts: storage.getContacts(),
        locations: storage.getLocations(),
        messages: storage.getMessages(),
        requests: storage.getRequests(),
        profile: storage.getProfile(),
        prefs: storage.getPrefs(),
      },
      null,
      2
    );
  },

  importBackup(jsonText: string): boolean {
    try {
      const data = JSON.parse(jsonText);
      if (Array.isArray(data.contacts)) storage.saveContacts(data.contacts);
      if (Array.isArray(data.locations)) storage.saveLocations(data.locations);
      if (Array.isArray(data.messages)) storage.saveMessages(data.messages);
      if (Array.isArray(data.requests)) storage.saveRequests(data.requests);
      if (data.profile) storage.saveProfile({ ...DEFAULT_PROFILE, ...data.profile });
      if (data.prefs) storage.savePrefs({ ...DEFAULT_PREFS, ...data.prefs });
      return true;
    } catch {
      return false;
    }
  },
};
