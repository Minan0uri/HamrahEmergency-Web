import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from './components/Icons';
import { storage } from './data/storage';
import {
  AccessibilityPreferences,
  EmergencyContact,
  EmergencyLocationData,
  EmergencyMessage,
  EmergencyProfile,
  EmergencyRequest,
  EmergencyRequestStatus,
  LOCATION_SOURCE_LABEL,
  REQUEST_STATUS_LABEL,
  SavedLocation,
  ScreenRoute,
} from './types/models';
import {
  buildEmergencyMessage,
  buildSmsHref,
  fetchCurrentGps,
  formatCoordinate,
  formatTimestamp,
  GpsFetchResult,
  isValidPhoneNumber,
  triggerHaptic,
} from './utils/emergency';

const MAX_ACTIVE_CONTACTS = 3;

export default function App() {
  const [contacts, setContacts] = useState<EmergencyContact[]>(() => storage.getContacts());
  const [locations, setLocations] = useState<SavedLocation[]>(() => storage.getLocations());
  const [messages, setMessages] = useState<EmergencyMessage[]>(() => storage.getMessages());
  const [requests, setRequests] = useState<EmergencyRequest[]>(() => storage.getRequests());
  const [profile, setProfile] = useState<EmergencyProfile>(() => storage.getProfile());
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(() => storage.getPrefs());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [historyStack, setHistoryStack] = useState<ScreenRoute[]>(() => [
    storage.getPrefs().onboardingCompleted ? { name: 'home' } : { name: 'onboarding' },
  ]);

  // Emergency workflow state
  const [selectedCategory, setSelectedCategory] = useState<EmergencyMessage | null>(null);
  const [editableBody, setEditableBody] = useState('');
  const [locationData, setLocationData] = useState<EmergencyLocationData>({
    latitude: null,
    longitude: null,
    accuracyMeters: null,
    source: 'NONE',
    timestamp: null,
  });
  const [isFetchingGps, setIsFetchingGps] = useState(false);
  const [gpsResult, setGpsResult] = useState<GpsFetchResult | null>(null);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [openedRecipientIds, setOpenedRecipientIds] = useState<string[]>([]);

  const currentRoute = historyStack[historyStack.length - 1];

  useEffect(() => {
    document.documentElement.style.setProperty('--font-scale', String(prefs.fontScale));
    document.documentElement.style.setProperty('--btn-scale', String(prefs.buttonScale));
    document.documentElement.setAttribute('data-high-contrast', String(prefs.highContrast));
  }, [prefs]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const activeContacts = useMemo(
    () =>
      contacts
        .filter((c) => c.isActive)
        .sort((a, b) => a.priority - b.priority)
        .slice(0, MAX_ACTIVE_CONTACTS),
    [contacts]
  );

  const configuredLocations = useMemo(
    () => locations.filter((l) => l.latitude !== null && l.longitude !== null),
    [locations]
  );

  const generatedSmsText = useMemo(
    () =>
      buildEmergencyMessage(
        selectedCategory?.titleFa ?? 'کمک فوری',
        editableBody || selectedCategory?.bodyFa || 'نیاز به کمک فوری دارم.',
        locationData,
        profile
      ),
    [selectedCategory, editableBody, locationData, profile]
  );

  const navigate = (route: ScreenRoute) => {
    triggerHaptic(prefs.vibrationEnabled);
    setHistoryStack((prev) => [...prev, route]);
    window.scrollTo(0, 0);
  };

  const replaceRoot = (route: ScreenRoute) => {
    triggerHaptic(prefs.vibrationEnabled);
    setHistoryStack([route]);
    window.scrollTo(0, 0);
  };

  const goBack = () => {
    triggerHaptic(prefs.vibrationEnabled);
    setHistoryStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ name: 'home' }]));
    window.scrollTo(0, 0);
  };

  const updatePrefs = (patch: Partial<AccessibilityPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    storage.savePrefs(next);
  };

  const startEmergencyFlow = () => {
    setSelectedCategory(null);
    setEditableBody('');
    setLocationData({
      latitude: null,
      longitude: null,
      accuracyMeters: null,
      source: 'NONE',
      timestamp: null,
    });
    setGpsResult(null);
    setActiveRequestId(null);
    setOpenedRecipientIds([]);
    navigate({ name: 'emergency_category' });
  };

  const handleFetchGps = async () => {
    setIsFetchingGps(true);
    setGpsResult(null);
    const res = await fetchCurrentGps();
    setIsFetchingGps(false);
    setGpsResult(res);
    if (res.status === 'success') {
      setLocationData({
        latitude: res.latitude,
        longitude: res.longitude,
        accuracyMeters: res.accuracyMeters,
        source: 'CURRENT_GPS',
        timestamp: res.timestamp,
      });
    }
  };

  const createEmergencyRequest = (): string => {
    const id = `req_${Date.now()}`;
    const now = Date.now();
    const newReq: EmergencyRequest = {
      id,
      categoryTitle: selectedCategory?.titleFa ?? 'کمک فوری',
      messageBody: generatedSmsText,
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      accuracyMeters: locationData.accuracyMeters,
      locationSource: locationData.source,
      locationTimestamp: locationData.timestamp,
      recipientSummary:
        activeContacts.length > 0
          ? activeContacts.map((c) => `${c.name} (${c.phoneNumber})`).join('، ')
          : 'بدون مخاطب فعال',
      status: 'PREPARED',
      createdAt: now,
      updatedAt: now,
    };
    const next = [newReq, ...requests];
    setRequests(next);
    storage.saveRequests(next);
    setActiveRequestId(id);
    setOpenedRecipientIds([]);
    return id;
  };

  const updateRequestStatus = (reqId: string, status: EmergencyRequestStatus) => {
    const next = requests.map((r) =>
      r.id === reqId ? { ...r, status, updatedAt: Date.now() } : r
    );
    setRequests(next);
    storage.saveRequests(next);
  };

  const TopBar = ({ title, canBack = true }: { title: string; canBack?: boolean }) => (
    <header className="topbar">
      {canBack && (
        <button className="icon-btn" onClick={goBack} aria-label="بازگشت">
          <AppIcon name="back" />
        </button>
      )}
      <h1 className="topbar-title">{title}</h1>
      {!isOnline && <span className="offline-pill">حالت آفلاین</span>}
    </header>
  );

  // --- SCREEN 1: ONBOARDING ---
  if (currentRoute.name === 'onboarding') {
    return (
      <div className="app-shell">
        <TopBar title="خوش آمدید به همراه اضطراری" canBack={false} />
        <main className="page">
          <div className="card card-primary">
            <div className="row">
              <AppIcon name="warning" size={34} />
              <div>
                <strong>کمک فوری بدون نیاز به صحبت کردن</strong>
                <div className="muted">
                  با چند لمس ساده، نوع خطر و موقعیت مکانی خود را از طریق پیامک برای تا ۳ مخاطب ارسال کنید.
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <strong>۱. ثبت مخاطبین اضطراری</strong>
            <span className="muted">تا ۳ نفر از افراد مورد اعتماد را فعال کنید.</span>
            <button className="btn btn-primary" onClick={() => navigate({ name: 'contacts_list' })}>
              <AppIcon name="contacts" /> تنظیم مخاطبین اضطراری
            </button>
          </div>

          <div className="card">
            <strong>۲. ثبت مکان‌های پرتردد</strong>
            <span className="muted">مختصات خانه یا محل کار را ذخیره کنید تا در نبود GPS آماده باشد.</span>
            <button className="btn btn-primary" onClick={() => navigate({ name: 'saved_locations_list' })}>
              <AppIcon name="location" /> تنظیم مکان‌های ذخیره‌شده
            </button>
          </div>

          <button
            className="btn btn-safe"
            onClick={() => {
              updatePrefs({ onboardingCompleted: true });
              replaceRoot({ name: 'home' });
            }}
          >
            <AppIcon name="check" /> ورود به برنامه
          </button>

          <button
            className="btn btn-outline"
            onClick={() => {
              updatePrefs({ onboardingCompleted: true });
              replaceRoot({ name: 'home' });
            }}
          >
            فعلاً رد کردن (بعداً تنظیم می‌کنم)
          </button>
        </main>
      </div>
    );
  }

  // --- SCREEN 2: HOME ---
  if (currentRoute.name === 'home') {
    return (
      <div className="app-shell">
        <TopBar title="همراه اضطراری" canBack={false} />
        <main className="page">
          <button
            className="btn btn-danger btn-sos"
            onClick={startEmergencyFlow}
            aria-label="درخواست کمک فوری"
          >
            <AppIcon name="warning" size={48} />
            <span>درخواست کمک فوری</span>
          </button>

          {(!prefs.simpleMode || activeContacts.length === 0) && (
            <button
              className={`card card-clickable ${activeContacts.length > 0 ? 'card-safe' : 'card-warn'}`}
              onClick={() => navigate({ name: 'contacts_list' })}
            >
              <div className="row">
                <AppIcon name={activeContacts.length > 0 ? 'check' : 'warning'} />
                <strong>
                  {activeContacts.length > 0
                    ? `${activeContacts.length} مخاطب اضطراری فعال آماده است`
                    : 'مخاطب اضطراری تنظیم نشده است (لمس کنید)'}
                </strong>
              </div>
            </button>
          )}

          {!prefs.simpleMode && (
            <button
              className="card card-clickable card-primary"
              onClick={() => navigate({ name: 'saved_locations_list' })}
            >
              <div className="row">
                <AppIcon name="location" />
                <strong>{configuredLocations.length} مکان ذخیره‌شده دارای مختصات</strong>
              </div>
            </button>
          )}

          <button className="btn btn-primary" onClick={() => navigate({ name: 'contacts_list' })}>
            <AppIcon name="contacts" /> مخاطبین اضطراری
          </button>
          <button className="btn btn-primary" onClick={() => navigate({ name: 'saved_locations_list' })}>
            <AppIcon name="location" /> مکان‌های ذخیره‌شده
          </button>
          {!prefs.simpleMode && (
            <button className="btn btn-primary" onClick={() => navigate({ name: 'emergency_history' })}>
              <AppIcon name="history" /> تاریخچه درخواست‌ها
            </button>
          )}
          <button className="btn btn-outline" onClick={() => navigate({ name: 'general_settings' })}>
            <AppIcon name="settings" /> تنظیمات و دسترس‌پذیری
          </button>
        </main>
      </div>
    );
  }

  // --- SCREEN 3: EMERGENCY CATEGORY ---
  if (currentRoute.name === 'emergency_category') {
    return (
      <div className="app-shell">
        <TopBar title="چه اتفاقی افتاده است؟" />
        <main className="page">
          {messages.map((msg) => (
            <button
              key={msg.id}
              className="card card-clickable"
              onClick={() => {
                setSelectedCategory(msg);
                setEditableBody(msg.bodyFa);
                navigate({ name: 'location_selection' });
              }}
            >
              <div className="row">
                <span style={{ color: 'var(--danger)' }}>
                  <AppIcon name={msg.iconKey} size={36} />
                </span>
                <div>
                  <strong>{msg.titleFa}</strong>
                  <div className="muted">{msg.bodyFa}</div>
                </div>
              </div>
            </button>
          ))}
        </main>
      </div>
    );
  }

  // --- SCREEN 4: LOCATION SELECTION ---
  if (currentRoute.name === 'location_selection') {
    return (
      <div className="app-shell">
        <TopBar title="انتخاب موقعیت مکانی" />
        <main className="page">
          <button className="btn btn-primary" onClick={handleFetchGps} disabled={isFetchingGps}>
            <AppIcon name="gps" />
            {isFetchingGps ? 'در حال دریافت موقعیت GPS...' : 'دریافت موقعیت فعلی (GPS)'}
          </button>

          {gpsResult && gpsResult.status !== 'success' && (
            <div className="card card-warn">
              {gpsResult.status === 'permission_denied' &&
                'مجوز دسترسی به موقعیت مکانی رد شد. می‌توانید از تنظیمات مرورگر اجازه دهید یا مکان ذخیره‌شده انتخاب کنید.'}
              {gpsResult.status === 'timeout' &&
                'دریافت GPS زمان‌بر شد (احتمالاً در فضای بسته هستید). دوباره تلاش کنید یا مکان ذخیره‌شده انتخاب کنید.'}
              {gpsResult.status === 'unavailable' &&
                'موقعیت مکانی فعلاً در دسترس نیست. از روشن بودن GPS گوشی مطمئن شوید.'}
              {gpsResult.status === 'unsupported' && 'این مرورگر از موقعیت‌یابی پشتیبانی نمی‌کند.'}
            </div>
          )}

          {gpsResult?.status === 'success' &&
            gpsResult.accuracyMeters !== null &&
            gpsResult.accuracyMeters > 50 && (
              <div className="card card-warn">
                توجه: دقت موقعیت فعلی پایین است ({Math.round(gpsResult.accuracyMeters)} متر).
              </div>
            )}

          {locationData.latitude !== null && locationData.longitude !== null && (
            <div className="card card-safe">
              <strong>موقعیت انتخاب‌شده: {LOCATION_SOURCE_LABEL[locationData.source]}</strong>
              {locationData.label && <div>نام مکان: {locationData.label}</div>}
              <div className="ltr-text">
                {formatCoordinate(locationData.latitude)}, {formatCoordinate(locationData.longitude)}
              </div>
              {locationData.timestamp && (
                <div className="muted">زمان ثبت: {formatTimestamp(locationData.timestamp)}</div>
              )}
              <button
                className="btn btn-safe"
                onClick={() => navigate({ name: 'emergency_review' })}
              >
                <AppIcon name="check" /> ادامه با این موقعیت
              </button>
            </div>
          )}

          <strong>یا انتخاب از مکان‌های ذخیره‌شده:</strong>
          {configuredLocations.length === 0 ? (
            <div className="muted">هنوز هیچ مکان ذخیره‌شده‌ای با مختصات ثبت نشده است.</div>
          ) : (
            configuredLocations.map((loc) => (
              <button
                key={loc.id}
                className="card card-clickable"
                onClick={() => {
                  setLocationData({
                    latitude: loc.latitude,
                    longitude: loc.longitude,
                    accuracyMeters: null,
                    source: 'SAVED_LOCATION',
                    timestamp: loc.updatedAt,
                    label: loc.name,
                  });
                  navigate({ name: 'emergency_review' });
                }}
              >
                <div className="row">
                  <AppIcon name="location" />
                  <div>
                    <strong>{loc.name}</strong>
                    {loc.address && <div className="muted">{loc.address}</div>}
                  </div>
                </div>
              </button>
            ))
          )}

          <button
            className="btn btn-outline"
            onClick={() => {
              setLocationData({
                latitude: null,
                longitude: null,
                accuracyMeters: null,
                source: 'NONE',
                timestamp: null,
              });
              navigate({ name: 'emergency_review' });
            }}
          >
            ادامه بدون موقعیت مکانی
          </button>
        </main>
      </div>
    );
  }

  // --- SCREEN 5: EMERGENCY REVIEW ---
  if (currentRoute.name === 'emergency_review') {
    return (
      <div className="app-shell">
        <TopBar title="بررسی و تایید پیام" />
        <main className="page">
          <div className={`card ${activeContacts.length === 0 ? 'card-danger' : 'card-primary'}`}>
            <strong>گیرندگان پیامک (تا ۳ مخاطب فعال):</strong>
            {activeContacts.length === 0 ? (
              <div>هیچ مخاطب اضطراری فعالی ثبت نشده است.</div>
            ) : (
              activeContacts.map((c, idx) => (
                <div key={c.id}>
                  {idx + 1}. {c.name} — <span className="ltr-text">{c.phoneNumber}</span>
                </div>
              ))
            )}
          </div>

          {activeContacts.length === 0 && (
            <button className="btn btn-primary" onClick={() => navigate({ name: 'contacts_list' })}>
              <AppIcon name="contacts" /> افزودن مخاطب اضطراری
            </button>
          )}

          <div className="field">
            <label htmlFor="edit-body">متن پیام (قابل ویرایش اختیاری)</label>
            <textarea
              id="edit-body"
              className="textarea"
              value={editableBody}
              onChange={(e) => setEditableBody(e.target.value)}
            />
          </div>

          <div className="card">
            <strong>متن نهایی پیامک:</strong>
            <div className="sms-preview">{generatedSmsText}</div>
          </div>

          <button
            className="btn btn-danger"
            disabled={activeContacts.length === 0}
            onClick={() => {
              createEmergencyRequest();
              navigate({ name: 'sms_workflow' });
            }}
          >
            <AppIcon name="send" /> تایید و رفتن به ارسال پیامک
          </button>
        </main>
      </div>
    );
  }

  // --- SCREEN 6: SMS WORKFLOW ---
  if (currentRoute.name === 'sms_workflow') {
    return (
      <SmsWorkflowView
        topBar={<TopBar title="ارسال پیامک اضطراری" />}
        activeContacts={activeContacts}
        smsText={generatedSmsText}
        openedRecipientIds={openedRecipientIds}
        onMarkOpened={(contactId) => {
          if (contactId && !openedRecipientIds.includes(contactId)) {
            setOpenedRecipientIds((prev) => [...prev, contactId]);
          }
          if (activeRequestId) {
            updateRequestStatus(activeRequestId, 'SMS_APP_OPENED');
          }
        }}
        onOpenStatus={() => {
          if (activeRequestId) {
            navigate({ name: 'emergency_status', requestId: activeRequestId });
          }
        }}
      />
    );
  }

  // --- SCREEN 7: EMERGENCY STATUS ---
  if (currentRoute.name === 'emergency_status') {
    const req = requests.find((r) => r.id === currentRoute.requestId);
    return (
      <div className="app-shell">
        <TopBar title="وضعیت درخواست اضطراری" />
        <main className="page">
          {!req ? (
            <div className="card">درخواست مورد نظر پیدا نشد.</div>
          ) : (
            <>
              <div className="card card-primary">
                <strong>وضعیت فعلی: {REQUEST_STATUS_LABEL[req.status]}</strong>
                <div>نوع درخواست: {req.categoryTitle}</div>
                <div>گیرندگان: {req.recipientSummary}</div>
                <div className="muted">زمان ثبت: {formatTimestamp(req.createdAt)}</div>
              </div>

              <strong>ثبت دستی وضعیت واقعی (مرورگر تایید ارسال خودکار ندارد):</strong>
              <button
                className="btn btn-primary"
                onClick={() => updateRequestStatus(req.id, 'USER_REPORTED_SENT')}
              >
                <AppIcon name="check" /> پیامک را ارسال کردم
              </button>
              <button
                className="btn btn-safe"
                onClick={() => updateRequestStatus(req.id, 'RECIPIENT_CONFIRMED')}
              >
                <AppIcon name="check" /> مخاطب دریافت پیام را تایید کرد
              </button>
              <button
                className="btn btn-safe"
                onClick={() => updateRequestStatus(req.id, 'RECIPIENT_COMING')}
              >
                <AppIcon name="check" /> مخاطب اعلام کرد در راه است
              </button>
              <button
                className="btn btn-danger"
                onClick={() => updateRequestStatus(req.id, 'FAILED')}
              >
                <AppIcon name="warning" /> ارسال ناموفق بود
              </button>
              <button className="btn btn-outline" onClick={() => replaceRoot({ name: 'home' })}>
                بازگشت به صفحه اصلی
              </button>
            </>
          )}
        </main>
      </div>
    );
  }

  // --- SCREEN 8: CONTACTS LIST ---
  if (currentRoute.name === 'contacts_list') {
    return (
      <ContactsListView
        topBar={<TopBar title={`مخاطبین اضطراری (${activeContacts.length} از ۳ فعال)`} />}
        contacts={contacts}
        onAdd={() => navigate({ name: 'contact_editor' })}
        onEdit={(id) => navigate({ name: 'contact_editor', contactId: id })}
        onUpdate={(next) => {
          setContacts(next);
          storage.saveContacts(next);
        }}
      />
    );
  }

  // --- SCREEN 9: CONTACT EDITOR ---
  if (currentRoute.name === 'contact_editor') {
    const existing = currentRoute.contactId
      ? contacts.find((c) => c.id === currentRoute.contactId)
      : undefined;
    return (
      <ContactEditorView
        topBar={<TopBar title={existing ? 'ویرایش مخاطب' : 'افزودن مخاطب اضطراری'} />}
        existing={existing}
        activeCount={activeContacts.length}
        onSave={(saved) => {
          const next = existing
            ? contacts.map((c) => (c.id === saved.id ? saved : c))
            : [...contacts, saved];
          setContacts(next);
          storage.saveContacts(next);
          goBack();
        }}
      />
    );
  }

  // --- SCREEN 10: SAVED LOCATIONS LIST ---
  if (currentRoute.name === 'saved_locations_list') {
    return (
      <div className="app-shell">
        <TopBar title="مکان‌های ذخیره‌شده" />
        <main className="page">
          <button className="btn btn-primary" onClick={() => navigate({ name: 'location_editor' })}>
            <AppIcon name="add" /> افزودن مکان جدید
          </button>
          {locations.map((loc) => (
            <div
              key={loc.id}
              className={`card ${loc.latitude !== null ? 'card-safe' : ''}`}
            >
              <div className="row-between">
                <div>
                  <strong>{loc.name}</strong>
                  {loc.latitude !== null && loc.longitude !== null ? (
                    <div className="ltr-text muted">
                      {formatCoordinate(loc.latitude)}, {formatCoordinate(loc.longitude)}
                    </div>
                  ) : (
                    <div className="muted" style={{ color: 'var(--danger)' }}>
                      مختصات هنوز ثبت نشده (ویرایش کنید)
                    </div>
                  )}
                  {loc.address && <div className="muted">{loc.address}</div>}
                </div>
                <div className="row">
                  <button
                    className="chip"
                    onClick={() => navigate({ name: 'location_editor', locationId: loc.id })}
                  >
                    ویرایش
                  </button>
                  <button
                    className="chip"
                    onClick={() => {
                      const next = locations.filter((l) => l.id !== loc.id);
                      setLocations(next);
                      storage.saveLocations(next);
                    }}
                  >
                    حذف
                  </button>
                </div>
              </div>
            </div>
          ))}
        </main>
      </div>
    );
  }

  // --- SCREEN 11: LOCATION EDITOR ---
  if (currentRoute.name === 'location_editor') {
    const existing = currentRoute.locationId
      ? locations.find((l) => l.id === currentRoute.locationId)
      : undefined;
    return (
      <LocationEditorView
        topBar={<TopBar title={existing ? 'ویرایش مکان' : 'افزودن مکان جدید'} />}
        existing={existing}
        onSave={(saved) => {
          const next = existing
            ? locations.map((l) => (l.id === saved.id ? saved : l))
            : [saved, ...locations];
          setLocations(next);
          storage.saveLocations(next);
          goBack();
        }}
      />
    );
  }

  // --- SCREEN 12: CUSTOM MESSAGES ---
  if (currentRoute.name === 'custom_messages') {
    return (
      <CustomMessagesView
        topBar={<TopBar title="پیام‌های اضطراری سفارشی" />}
        messages={messages}
        onUpdate={(next) => {
          setMessages(next);
          storage.saveMessages(next);
        }}
      />
    );
  }

  // --- SCREEN 13: ACCESSIBILITY SETTINGS ---
  if (currentRoute.name === 'accessibility_settings') {
    return (
      <div className="app-shell">
        <TopBar title="تنظیمات دسترس‌پذیری" />
        <main className="page">
          <div className="card">
            <label>اندازه متن: {Math.round(prefs.fontScale * 100)}%</label>
            <input
              type="range"
              min="0.9"
              max="1.4"
              step="0.05"
              value={prefs.fontScale}
              onChange={(e) => updatePrefs({ fontScale: parseFloat(e.target.value) })}
            />
          </div>

          <div className="card">
            <label>اندازه دکمه‌ها: {Math.round(prefs.buttonScale * 100)}%</label>
            <input
              type="range"
              min="1.0"
              max="1.35"
              step="0.05"
              value={prefs.buttonScale}
              onChange={(e) => updatePrefs({ buttonScale: parseFloat(e.target.value) })}
            />
          </div>

          <div className="card row-between">
            <span>حالت کنتراست بسیار بالا (پس‌زمینه مشکی)</span>
            <input
              type="checkbox"
              className="switch-input"
              checked={prefs.highContrast}
              onChange={(e) => updatePrefs({ highContrast: e.target.checked })}
            />
          </div>

          <div className="card row-between">
            <span>حالت ساده (عناصر بصری کمتر)</span>
            <input
              type="checkbox"
              className="switch-input"
              checked={prefs.simpleMode}
              onChange={(e) => updatePrefs({ simpleMode: e.target.checked })}
            />
          </div>

          <div className="card row-between">
            <span>بازخورد لرزشی هنگام لمس دکمه‌ها</span>
            <input
              type="checkbox"
              className="switch-input"
              checked={prefs.vibrationEnabled}
              onChange={(e) => updatePrefs({ vibrationEnabled: e.target.checked })}
            />
          </div>
        </main>
      </div>
    );
  }

  // --- SCREEN 14: EMERGENCY PROFILE ---
  if (currentRoute.name === 'emergency_profile') {
    return (
      <EmergencyProfileView
        topBar={<TopBar title="پروفایل اضطراری (اختیاری)" />}
        profile={profile}
        onSave={(next) => {
          setProfile(next);
          storage.saveProfile(next);
        }}
      />
    );
  }

  // --- SCREEN 15: VISUAL TUTORIAL ---
  if (currentRoute.name === 'visual_tutorial') {
    return (
      <div className="app-shell">
        <TopBar title="راهنمای تصویری سریع" />
        <main className="page">
          <div className="card">
            <strong>گام ۱: لمس دکمه قرمز بزرگ</strong>
            <span className="muted">در صفحه اصلی دکمه بزرگ «درخواست کمک فوری» را بزنید.</span>
          </div>
          <div className="card">
            <strong>گام ۲: انتخاب نوع خطر</strong>
            <span className="muted">یکی از ۷ کارت تصویری (پزشکی، تصادف، آتش‌سوزی و...) را انتخاب کنید.</span>
          </div>
          <div className="card">
            <strong>گام ۳: دریافت موقعیت مکانی</strong>
            <span className="muted">GPS فعلی یا یکی از مکان‌های ذخیره‌شده را انتخاب کنید.</span>
          </div>
          <div className="card">
            <strong>گام ۴: ارسال پیامک</strong>
            <span className="muted">برنامه پیامک گوشی با متن و لینک نقشه آماده باز می‌شود؛ دکمه ارسال را بزنید.</span>
          </div>
        </main>
      </div>
    );
  }

  // --- SCREEN 16: EMERGENCY HISTORY ---
  if (currentRoute.name === 'emergency_history') {
    return (
      <div className="app-shell">
        <TopBar title="تاریخچه درخواست‌ها" />
        <main className="page">
          {requests.length === 0 ? (
            <div className="card">هنوز هیچ درخواست اضطراری ثبت نشده است.</div>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="card">
                <div className="row-between">
                  <button
                    className="card-clickable"
                    style={{ border: 'none', background: 'transparent', padding: 0 }}
                    onClick={() => navigate({ name: 'emergency_status', requestId: r.id })}
                  >
                    <strong>{r.categoryTitle}</strong>
                    <div className="muted">وضعیت: {REQUEST_STATUS_LABEL[r.status]}</div>
                    <div className="muted">{formatTimestamp(r.createdAt)}</div>
                  </button>
                  <button
                    className="chip"
                    onClick={() => {
                      const next = requests.filter((item) => item.id !== r.id);
                      setRequests(next);
                      storage.saveRequests(next);
                    }}
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))
          )}
        </main>
      </div>
    );
  }

  // --- SCREEN 17: GENERAL SETTINGS ---
  if (currentRoute.name === 'general_settings') {
    const handleExport = () => {
      const blob = new Blob([storage.exportAllBackup()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'hamrah-emergency-backup.json';
      a.click();
      URL.revokeObjectURL(url);
    };

    const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && storage.importBackup(reader.result)) {
          setContacts(storage.getContacts());
          setLocations(storage.getLocations());
          setMessages(storage.getMessages());
          setRequests(storage.getRequests());
          setProfile(storage.getProfile());
          setPrefs(storage.getPrefs());
          alert('پشتیبان با موفقیت بازیابی شد.');
        } else {
          alert('فایل پشتیبان معتبر نیست.');
        }
      };
      reader.readAsText(file);
    };

    return (
      <div className="app-shell">
        <TopBar title="تنظیمات و امکانات" />
        <main className="page">
          <button className="btn btn-primary" onClick={() => navigate({ name: 'accessibility_settings' })}>
            <AppIcon name="settings" /> تنظیمات دسترس‌پذیری
          </button>
          <button className="btn btn-primary" onClick={() => navigate({ name: 'emergency_profile' })}>
            <AppIcon name="medical" /> پروفایل اضطراری (اختیاری)
          </button>
          <button className="btn btn-primary" onClick={() => navigate({ name: 'custom_messages' })}>
            <AppIcon name="sms" /> پیام‌های اضطراری سفارشی
          </button>
          <button className="btn btn-outline" onClick={() => navigate({ name: 'visual_tutorial' })}>
            <AppIcon name="info" /> راهنمای تصویری
          </button>
          <button className="btn btn-outline" onClick={() => navigate({ name: 'onboarding' })}>
            <AppIcon name="check" /> مشاهده مجدد راه‌اندازی اولیه
          </button>
          <button className="btn btn-outline" onClick={() => navigate({ name: 'about_privacy' })}>
            <AppIcon name="shield" /> درباره برنامه و حریم خصوصی
          </button>

          <div className="card">
            <strong>پشتیبان‌گیری محلی (JSON)</strong>
            <span className="muted">
              برای حفظ مخاطبین و مکان‌ها هنگام تغییر مرورگر، می‌توانید فایل پشتیبان ذخیره کنید.
            </span>
            <button className="btn btn-outline" onClick={handleExport}>
              دانلود فایل پشتیبان
            </button>
            <label className="btn btn-outline">
              بازیابی از فایل پشتیبان
              <input type="file" accept="application/json" onChange={handleImport} hidden />
            </label>
          </div>
        </main>
      </div>
    );
  }

  // --- SCREEN 18: ABOUT & PRIVACY ---
  return (
    <div className="app-shell">
      <TopBar title="درباره برنامه و حریم خصوصی" />
      <main className="page">
        <div className="card">
          <strong>حریم خصوصی ۱۰۰٪ محلی</strong>
          <span className="muted">
            تمام مخاطبین، مکان‌ها، پروفایل پزشکی و تاریخچه فقط در حافظه مرورگر شما ذخیره می‌شوند و به هیچ سروری ارسال نمی‌شوند.
          </span>
        </div>
        <div className="card">
          <strong>کارکرد آفلاین (PWA)</strong>
          <span className="muted">
            پس از اولین باز کردن روی HTTPS، اپ در حافظه گوشی ذخیره می‌شود و می‌توانید با گزینه «افزودن به صفحه اصلی» آن را مثل یک اپلیکیشن نصب کنید.
          </span>
        </div>
        <div className="card">
          <strong>شفافیت درباره ارسال پیامک</strong>
          <span className="muted">
            مرورگر پیامک را مخفیانه ارسال نمی‌کند؛ بلکه برنامه پیامک گوشی را با متن آماده باز می‌کند تا شما کنترل کامل داشته باشید.
          </span>
        </div>
      </main>
    </div>
  );
}

// --- Sub-views for clean state management ---

function SmsWorkflowView({
  topBar,
  activeContacts,
  smsText,
  openedRecipientIds,
  onMarkOpened,
  onOpenStatus,
}: {
  topBar: React.ReactNode;
  activeContacts: EmergencyContact[];
  smsText: string;
  openedRecipientIds: string[];
  onMarkOpened: (contactId?: string) => void;
  onOpenStatus: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(smsText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert('امکان کپی خودکار نبود؛ متن را از صفحه قبل کپی کنید.');
    }
  };

  const handleShare = async () => {
    if ('share' in navigator) {
      try {
        await navigator.share({ title: 'درخواست کمک اضطراری', text: smsText });
        onMarkOpened();
      } catch {
        // User cancelled share
      }
    }
  };

  return (
    <div className="app-shell">
      {topBar}
      <main className="page">
        <div className="card card-primary">
          با زدن دکمه زیر، برنامه پیامک گوشی با متن آماده باز می‌شود. برای ارسال نهایی، دکمه ارسال را در برنامه پیامک بزنید.
        </div>

        {activeContacts.length > 1 && (
          <a
            className="btn btn-danger"
            href={buildSmsHref(
              activeContacts.map((c) => c.phoneNumber),
              smsText
            )}
            onClick={() => onMarkOpened()}
          >
            <AppIcon name="sms" /> باز کردن پیامک برای همه ({activeContacts.length} نفر)
          </a>
        )}

        <strong>ارسال مطمئن نفر به نفر:</strong>
        {activeContacts.map((c) => {
          const opened = openedRecipientIds.includes(c.id);
          return (
            <a
              key={c.id}
              className={`btn ${opened ? 'btn-safe' : 'btn-primary'}`}
              href={buildSmsHref([c.phoneNumber], smsText)}
              onClick={() => onMarkOpened(c.id)}
            >
              <AppIcon name={opened ? 'check' : 'send'} />
              {opened ? `پیامک باز شد: ${c.name}` : `ارسال به ${c.name} (${c.phoneNumber})`}
            </a>
          );
        })}

        <button className="btn btn-outline" onClick={handleCopy}>
          <AppIcon name="copy" /> {copied ? 'متن پیامک کپی شد!' : 'کپی متن پیامک'}
        </button>

        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <button className="btn btn-outline" onClick={handleShare}>
            <AppIcon name="send" /> اشتراک‌گذاری سریع (پیام‌رسان‌ها)
          </button>
        )}

        <button className="btn btn-safe" onClick={onOpenStatus}>
          <AppIcon name="check" /> ثبت و مشاهده وضعیت درخواست
        </button>
      </main>
    </div>
  );
}

function ContactsListView({
  topBar,
  contacts,
  onAdd,
  onEdit,
  onUpdate,
}: {
  topBar: React.ReactNode;
  contacts: EmergencyContact[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onUpdate: (next: EmergencyContact[]) => void;
}) {
  const [error, setError] = useState<string | null>(null);

  const toggleActive = (contact: EmergencyContact) => {
    const activeCount = contacts.filter((c) => c.isActive).length;
    if (!contact.isActive && activeCount >= MAX_ACTIVE_CONTACTS) {
      setError('حداکثر ۳ مخاطب اضطراری فعال می‌توان انتخاب کرد.');
      return;
    }
    setError(null);
    onUpdate(
      contacts.map((c) =>
        c.id === contact.id ? { ...c, isActive: !c.isActive, updatedAt: Date.now() } : c
      )
    );
  };

  return (
    <div className="app-shell">
      {topBar}
      <main className="page">
        <button className="btn btn-primary" onClick={onAdd}>
          <AppIcon name="add" /> افزودن مخاطب جدید
        </button>

        {error && <div className="card card-danger">{error}</div>}

        {contacts.length === 0 ? (
          <div className="card">
            هنوز مخاطب اضطراری ثبت نشده است. می‌توانید بیش از ۳ مخاطب ذخیره کنید و تا ۳ نفر را فعال نگه دارید.
          </div>
        ) : (
          contacts.map((c) => (
            <div key={c.id} className={`card ${c.isActive ? 'card-safe' : ''}`}>
              <div className="row-between">
                <div>
                  <strong>{c.name}</strong>
                  <div className="ltr-text">{c.phoneNumber}</div>
                  <div className="muted">
                    {c.isActive ? `فعال — اولویت ${c.priority}` : 'غیرفعال'}
                  </div>
                </div>
                <div className="row">
                  <input
                    type="checkbox"
                    className="switch-input"
                    checked={c.isActive}
                    onChange={() => toggleActive(c)}
                    aria-label={`فعال‌سازی ${c.name}`}
                  />
                  <button className="chip" onClick={() => onEdit(c.id)}>
                    ویرایش
                  </button>
                  <button
                    className="chip"
                    onClick={() => onUpdate(contacts.filter((x) => x.id !== c.id))}
                  >
                    حذف
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </main>
    </div>
  );
}

function ContactEditorView({
  topBar,
  existing,
  activeCount,
  onSave,
}: {
  topBar: React.ReactNode;
  existing?: EmergencyContact;
  activeCount: number;
  onSave: (contact: EmergencyContact) => void;
}) {
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phoneNumber ?? '');
  const [priority, setPriority] = useState<1 | 2 | 3>(existing?.priority ?? 1);
  const [isActive, setIsActive] = useState(existing?.isActive ?? activeCount < MAX_ACTIVE_CONTACTS);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    if (!name.trim()) {
      setError('نام مخاطب نمی‌تواند خالی باشد.');
      return;
    }
    if (!isValidPhoneNumber(phone.trim())) {
      setError('شماره تلفن معتبر نیست (مثلاً 09123456789).');
      return;
    }
    if (isActive && !existing?.isActive && activeCount >= MAX_ACTIVE_CONTACTS) {
      setError('حداکثر ۳ مخاطب اضطراری فعال می‌توان انتخاب کرد.');
      return;
    }
    const now = Date.now();
    onSave({
      id: existing?.id ?? `contact_${now}`,
      name: name.trim(),
      phoneNumber: phone.trim(),
      priority,
      isActive,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
  };

  return (
    <div className="app-shell">
      {topBar}
      <main className="page">
        {error && <div className="card card-danger">{error}</div>}
        <div className="field">
          <label>نام مخاطب</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً مادر، برادر" />
        </div>
        <div className="field">
          <label>شماره تلفن</label>
          <input
            className="input ltr-text"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="09123456789"
          />
        </div>
        <div className="field">
          <label>اولویت</label>
          <div className="chips">
            {([1, 2, 3] as const).map((p) => (
              <button
                key={p}
                className={`chip ${priority === p ? 'chip-active' : ''}`}
                onClick={() => setPriority(p)}
              >
                اولویت {p}
              </button>
            ))}
          </div>
        </div>
        <div className="card row-between">
          <span>مخاطب اضطراری فعال باشد (حداکثر ۳ نفر)</span>
          <input
            type="checkbox"
            className="switch-input"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
        </div>
        <button className="btn btn-primary" onClick={handleSubmit}>
          <AppIcon name="check" /> ذخیره مخاطب
        </button>
      </main>
    </div>
  );
}

function LocationEditorView({
  topBar,
  existing,
  onSave,
}: {
  topBar: React.ReactNode;
  existing?: SavedLocation;
  onSave: (loc: SavedLocation) => void;
}) {
  const [name, setName] = useState(existing?.name ?? '');
  const [latText, setLatText] = useState(
    existing?.latitude !== null && existing?.latitude !== undefined
      ? formatCoordinate(existing.latitude)
      : ''
  );
  const [lngText, setLngText] = useState(
    existing?.longitude !== null && existing?.longitude !== undefined
      ? formatCoordinate(existing.longitude)
      : ''
  );
  const [address, setAddress] = useState(existing?.address ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGps = async () => {
    setBusy(true);
    setError(null);
    const res = await fetchCurrentGps();
    setBusy(false);
    if (res.status === 'success') {
      setLatText(formatCoordinate(res.latitude));
      setLngText(formatCoordinate(res.longitude));
    } else {
      setError('امکان دریافت موقعیت GPS وجود نداشت. از روشن بودن GPS و مجوز مرورگر مطمئن شوید.');
    }
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      setError('نام مکان نمی‌تواند خالی باشد.');
      return;
    }
    const lat = latText.trim() ? Number(latText.trim()) : null;
    const lng = lngText.trim() ? Number(lngText.trim()) : null;
    if ((latText.trim() && Number.isNaN(lat)) || (lngText.trim() && Number.isNaN(lng))) {
      setError('فرمت مختصات معتبر نیست.');
      return;
    }
    if ((lat !== null && (lat < -90 || lat > 90)) || (lng !== null && (lng < -180 || lng > 180))) {
      setError('مختصات خارج از محدوده مجاز است.');
      return;
    }
    const now = Date.now();
    onSave({
      id: existing?.id ?? `loc_${now}`,
      name: name.trim(),
      latitude: lat,
      longitude: lng,
      address: address.trim() || undefined,
      iconKey: existing?.iconKey ?? 'place',
      source: 'SAVED_LOCATION',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
  };

  return (
    <div className="app-shell">
      {topBar}
      <main className="page">
        {error && <div className="card card-danger">{error}</div>}
        <div className="field">
          <label>نام مکان</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً خانه" />
        </div>
        <button className="btn btn-primary" onClick={handleGps} disabled={busy}>
          <AppIcon name="gps" /> {busy ? 'در حال دریافت GPS...' : 'ثبت مختصات همین مکان با GPS'}
        </button>
        <div className="field">
          <label>عرض جغرافیایی (Latitude)</label>
          <input className="input ltr-text" value={latText} onChange={(e) => setLatText(e.target.value)} placeholder="35.689200" />
        </div>
        <div className="field">
          <label>طول جغرافیایی (Longitude)</label>
          <input className="input ltr-text" value={lngText} onChange={(e) => setLngText(e.target.value)} placeholder="51.389000" />
        </div>
        <div className="field">
          <label>آدرس متنی (اختیاری)</label>
          <textarea className="textarea" value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <button className="btn btn-safe" onClick={handleSubmit}>
          <AppIcon name="check" /> ذخیره مکان
        </button>
      </main>
    </div>
  );
}

function CustomMessagesView({
  topBar,
  messages,
  onUpdate,
}: {
  topBar: React.ReactNode;
  messages: EmergencyMessage[];
  onUpdate: (next: EmergencyMessage[]) => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const addMessage = () => {
    if (!title.trim() || !body.trim()) return;
    const now = Date.now();
    onUpdate([
      ...messages,
      {
        id: `msg_${now}`,
        categoryKey: `custom_${now}`,
        titleFa: title.trim(),
        bodyFa: body.trim(),
        iconKey: 'warning',
        isDefault: false,
        sortOrder: 100,
      },
    ]);
    setTitle('');
    setBody('');
  };

  return (
    <div className="app-shell">
      {topBar}
      <main className="page">
        <div className="field">
          <label>عنوان کوتاه پیام جدید</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="field">
          <label>متن پیام اضطراری</label>
          <textarea className="textarea" value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <button className="btn btn-primary" onClick={addMessage}>
          <AppIcon name="add" /> افزودن پیام جدید
        </button>
        {messages.map((m) => (
          <div key={m.id} className="card">
            <div className="row-between">
              <div>
                <strong>{m.titleFa}</strong>
                <div className="muted">{m.bodyFa}</div>
              </div>
              {!m.isDefault && (
                <button
                  className="chip"
                  onClick={() => onUpdate(messages.filter((x) => x.id !== m.id))}
                >
                  حذف
                </button>
              )}
            </div>
          </div>
        ))}
      </main>
    </div>
  );
}

function EmergencyProfileView({
  topBar,
  profile,
  onSave,
}: {
  topBar: React.ReactNode;
  profile: EmergencyProfile;
  onSave: (next: EmergencyProfile) => void;
}) {
  const [draft, setDraft] = useState<EmergencyProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);

  return (
    <div className="app-shell">
      {topBar}
      <main className="page">
        <div className="muted">
          تمام این اطلاعات فقط روی دستگاه شما ذخیره می‌شوند و فقط مواردی که تیک بزنید در پیامک قرار می‌گیرند.
        </div>
        {savedNotice && <div className="card card-safe">پروفایل اضطراری ذخیره شد.</div>}

        <div className="card row-between">
          <span>ارتباط نوشتاری/پیامک را ترجیح می‌دهم</span>
          <input
            type="checkbox"
            className="switch-input"
            checked={draft.prefersWritten}
            onChange={(e) => setDraft({ ...draft, prefersWritten: e.target.checked })}
          />
        </div>
        <div className="card row-between">
          <span>از زبان اشاره استفاده می‌کنم</span>
          <input
            type="checkbox"
            className="switch-input"
            checked={draft.usesSignLanguage}
            onChange={(e) => setDraft({ ...draft, usesSignLanguage: e.target.checked })}
          />
        </div>

        <div className="field">
          <label>اطلاعات پزشکی (اختیاری)</label>
          <input className="input" value={draft.medicalNotes} onChange={(e) => setDraft({ ...draft, medicalNotes: e.target.value })} />
          <label className="row">
            <input type="checkbox" className="switch-input" checked={draft.includeMedicalInSms} onChange={(e) => setDraft({ ...draft, includeMedicalInSms: e.target.checked })} />
            <span>درج اطلاعات پزشکی در پیامک</span>
          </label>
        </div>

        <div className="field">
          <label>حساسیت‌ها (اختیاری)</label>
          <input className="input" value={draft.allergies} onChange={(e) => setDraft({ ...draft, allergies: e.target.value })} />
          <label className="row">
            <input type="checkbox" className="switch-input" checked={draft.includeAllergiesInSms} onChange={(e) => setDraft({ ...draft, includeAllergiesInSms: e.target.checked })} />
            <span>درج حساسیت‌ها در پیامک</span>
          </label>
        </div>

        <div className="field">
          <label>دستورالعمل اضطراری (اختیاری)</label>
          <input className="input" value={draft.emergencyInstructions} onChange={(e) => setDraft({ ...draft, emergencyInstructions: e.target.value })} />
          <label className="row">
            <input type="checkbox" className="switch-input" checked={draft.includeInstructionsInSms} onChange={(e) => setDraft({ ...draft, includeInstructionsInSms: e.target.checked })} />
            <span>درج دستورالعمل در پیامک</span>
          </label>
        </div>

        <button
          className="btn btn-safe"
          onClick={() => {
            onSave(draft);
            setSavedNotice(true);
            setTimeout(() => setSavedNotice(false), 2500);
          }}
        >
          <AppIcon name="check" /> ذخیره پروفایل اضطراری
        </button>
      </main>
    </div>
  );
}
