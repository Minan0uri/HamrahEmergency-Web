export type LocationSource = 'CURRENT_GPS' | 'SAVED_LOCATION' | 'NONE';

export const LOCATION_SOURCE_LABEL: Record<LocationSource, string> = {
  CURRENT_GPS: 'موقعیت فعلی GPS',
  SAVED_LOCATION: 'مکان ذخیره‌شده',
  NONE: 'بدون موقعیت مکانی',
};

export type EmergencyRequestStatus =
  | 'PREPARED'
  | 'SMS_APP_OPENED'
  | 'USER_REPORTED_SENT'
  | 'RECIPIENT_CONFIRMED'
  | 'RECIPIENT_COMING'
  | 'FAILED';

export const REQUEST_STATUS_LABEL: Record<EmergencyRequestStatus, string> = {
  PREPARED: 'پیام آماده شد',
  SMS_APP_OPENED: 'برنامه پیامک باز شد',
  USER_REPORTED_SENT: 'کاربر ارسال را تایید کرد',
  RECIPIENT_CONFIRMED: 'مخاطب دریافت را تایید کرد',
  RECIPIENT_COMING: 'مخاطب اعلام کرد در راه است',
  FAILED: 'ارسال ناموفق بود',
};

export interface EmergencyContact {
  id: string;
  name: string;
  phoneNumber: string;
  priority: 1 | 2 | 3;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SavedLocation {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  address?: string;
  iconKey: string;
  source: LocationSource;
  createdAt: number;
  updatedAt: number;
}

export interface EmergencyMessage {
  id: string;
  categoryKey: string;
  titleFa: string;
  bodyFa: string;
  iconKey: string;
  isDefault: boolean;
  sortOrder: number;
}

export interface EmergencyRequest {
  id: string;
  categoryTitle: string;
  messageBody: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationSource: LocationSource;
  locationTimestamp: number | null;
  recipientSummary: string;
  status: EmergencyRequestStatus;
  createdAt: number;
  updatedAt: number;
}

export interface EmergencyProfile {
  prefersWritten: boolean;
  usesSignLanguage: boolean;
  medicalNotes: string;
  allergies: string;
  emergencyInstructions: string;
  additionalInfo: string;
  includeMedicalInSms: boolean;
  includeAllergiesInSms: boolean;
  includeInstructionsInSms: boolean;
  includeAdditionalInSms: boolean;
}

export interface AccessibilityPreferences {
  fontScale: number;
  buttonScale: number;
  highContrast: boolean;
  simpleMode: boolean;
  vibrationEnabled: boolean;
  onboardingCompleted: boolean;
}

export interface EmergencyLocationData {
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  source: LocationSource;
  timestamp: number | null;
  label?: string;
}

export type ScreenRoute =
  | { name: 'onboarding' }
  | { name: 'home' }
  | { name: 'emergency_category' }
  | { name: 'location_selection' }
  | { name: 'emergency_review' }
  | { name: 'sms_workflow' }
  | { name: 'emergency_status'; requestId: string }
  | { name: 'contacts_list' }
  | { name: 'contact_editor'; contactId?: string }
  | { name: 'saved_locations_list' }
  | { name: 'location_editor'; locationId?: string }
  | { name: 'custom_messages' }
  | { name: 'accessibility_settings' }
  | { name: 'emergency_profile' }
  | { name: 'visual_tutorial' }
  | { name: 'emergency_history' }
  | { name: 'general_settings' }
  | { name: 'about_privacy' };
